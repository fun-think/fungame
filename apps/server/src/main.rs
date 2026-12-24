//! 趣游盒子后端：axum + SQLite 骨架服务。
//! 接口与前端 `packages/services/src/http.ts` 的 `/api/v1/*` 完全对齐。
//! 鉴权：以匿名 userId 作为 Bearer token（骨架阶段的简化方案，可平滑替换为 JWT）。

use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, patch, post},
    Json, Router,
};
use chrono::{Datelike, Local, TimeZone};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    net::SocketAddr,
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex, MutexGuard,
    },
    time::{SystemTime, UNIX_EPOCH},
};
use tower_http::cors::{Any, CorsLayer};

type Db = Arc<Mutex<Connection>>;

#[derive(Clone)]
struct AppState {
    db: Db,
}

static ID_SEQ: AtomicU64 = AtomicU64::new(1);

/* ------------------------------------------------------------------ */
/* 基础工具                                                            */
/* ------------------------------------------------------------------ */

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn lock(st: &AppState) -> MutexGuard<'_, Connection> {
    st.db.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn json_error(status: StatusCode, message: &str) -> Response {
    (status, Json(json!({ "error": message }))).into_response()
}

fn internal_error<E: std::fmt::Display>(err: E) -> Response {
    json_error(StatusCode::INTERNAL_SERVER_ERROR, &format!("服务器内部错误：{err}"))
}

fn bearer(headers: &HeaderMap) -> Option<String> {
    let raw = headers.get("authorization")?.to_str().ok()?;
    let token = raw.strip_prefix("Bearer ")?.trim();
    if token.is_empty() {
        None
    } else {
        Some(token.to_string())
    }
}

/// 业务接口要求已登录（非 guest）令牌
fn require_user(headers: &HeaderMap) -> Result<String, Response> {
    match bearer(headers) {
        Some(id) if id != "guest" => Ok(id),
        _ => Err(json_error(StatusCode::UNAUTHORIZED, "缺少有效的用户令牌")),
    }
}

fn fnv1a(input: &str) -> u64 {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in input.as_bytes() {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

const CODE_ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

fn invite_code_for(seed: &str) -> String {
    let mut state = fnv1a(&format!("invite:{seed}")) | 1;
    let mut code = String::with_capacity(6);
    for _ in 0..6 {
        state ^= state << 13;
        state ^= state >> 7;
        state ^= state << 17;
        code.push(CODE_ALPHABET[(state % CODE_ALPHABET.len() as u64) as usize] as char);
    }
    code
}

fn device_suffix(device_id: &str) -> String {
    let cleaned: String = device_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect();
    if cleaned.is_empty() {
        "guest".into()
    } else {
        format!("{:06x}", fnv1a(&cleaned) & 0xffffff)
    }
}

fn default_nickname(seed: &str) -> String {
    format!("玩家{}", 1000 + (fnv1a(seed) % 9000))
}

fn avatar_color(user_id: &str) -> String {
    format!("hsl({} 70% 58%)", fnv1a(user_id) % 360)
}

fn low_better(game_id: &str) -> bool {
    matches!(game_id, "cube" | "racing")
}

fn no_score(game_id: &str) -> bool {
    matches!(game_id, "poker" | "snooker")
}

/// 排行榜统计窗口起点（毫秒时间戳）
fn period_start(period: &str) -> i64 {
    match period {
        "daily" => {
            let now = Local::now();
            now.date_naive()
                .and_hms_opt(0, 0, 0)
                .and_then(|naive| Local.from_local_datetime(&naive).single())
                .map(|dt| dt.timestamp_millis())
                .unwrap_or_else(|| now.timestamp_millis() - 86_400_000)
        }
        "weekly" => {
            let now = Local::now();
            let midnight = now.date_naive().and_hms_opt(0, 0, 0).unwrap_or_default();
            let days = now.weekday().num_days_from_monday() as i64;
            Local
                .from_local_datetime(&(midnight - chrono::Duration::days(days)))
                .single()
                .map(|dt| dt.timestamp_millis())
                .unwrap_or_else(|| now.timestamp_millis() - 7 * 86_400_000)
        }
        _ => 0,
    }
}

/* ------------------------------------------------------------------ */
/* 数据库                                                              */
/* ------------------------------------------------------------------ */

fn init_schema(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        r#"
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS users (
            user_id       TEXT PRIMARY KEY,
            device_id     TEXT UNIQUE,
            nickname      TEXT NOT NULL,
            invite_code   TEXT NOT NULL,
            created_at    INTEGER NOT NULL,
            bound         INTEGER NOT NULL DEFAULT 0,
            bests         TEXT NOT NULL DEFAULT '{}',
            recent        TEXT NOT NULL DEFAULT '[]',
            favorites     TEXT NOT NULL DEFAULT '[]',
            total_plays   INTEGER NOT NULL DEFAULT 0,
            coins         INTEGER NOT NULL DEFAULT 0,
            ads_watched   INTEGER NOT NULL DEFAULT 0,
            invites_count INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS saves (
            user_id    TEXT NOT NULL,
            game_id    TEXT NOT NULL,
            data       TEXT NOT NULL,
            revision   INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            synced_at  INTEGER,
            PRIMARY KEY (user_id, game_id)
        );

        CREATE TABLE IF NOT EXISTS scores (
            id        INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id   TEXT NOT NULL,
            game_id   TEXT NOT NULL,
            score     REAL NOT NULL,
            extra     TEXT,
            played_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_scores_game_time ON scores (game_id, played_at);
        CREATE INDEX IF NOT EXISTS idx_scores_user_game ON scores (user_id, game_id);

        CREATE TABLE IF NOT EXISTS transactions (
            id      TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            amount  INTEGER NOT NULL,
            reason  TEXT NOT NULL,
            at      INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_tx_user_time ON transactions (user_id, at);

        CREATE TABLE IF NOT EXISTS invites (
            id               INTEGER PRIMARY KEY AUTOINCREMENT,
            code             TEXT NOT NULL,
            invited_user_id  TEXT NOT NULL,
            invited_nickname TEXT NOT NULL,
            reward           INTEGER NOT NULL,
            at               INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS events (
            id      INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT,
            name    TEXT NOT NULL,
            props   TEXT,
            at      INTEGER NOT NULL
        );
        "#,
    )
}

/// 令牌携带的 userId 在库中不存在时（例如服务端重置过数据）自动补建用户行
fn ensure_user(conn: &Connection, user_id: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT OR IGNORE INTO users (user_id, device_id, nickname, invite_code, created_at)
         VALUES (?1, NULL, ?2, ?3, ?4)",
        params![
            user_id,
            default_nickname(user_id),
            invite_code_for(user_id),
            now_ms()
        ],
    )?;
    Ok(())
}

fn identity_json(conn: &Connection, user_id: &str) -> Option<Value> {
    conn.query_row(
        "SELECT user_id, nickname, invite_code, created_at, bound FROM users WHERE user_id = ?1",
        params![user_id],
        |row| {
            Ok(json!({
                "userId": row.get::<_, String>(0)?,
                "nickname": row.get::<_, String>(1)?,
                "inviteCode": row.get::<_, String>(2)?,
                "createdAt": row.get::<_, i64>(3)?,
                "bound": row.get::<_, i64>(4)? != 0,
            }))
        },
    )
    .optional()
    .ok()
    .flatten()
}

/* ------------------------------------------------------------------ */
/* 配置 / 健康检查                                                     */
/* ------------------------------------------------------------------ */

async fn health() -> Json<Value> {
    Json(json!({ "ok": true, "service": "fungame-server", "version": env!("CARGO_PKG_VERSION") }))
}

async fn get_config() -> Json<Value> {
    Json(json!({
        "featuredGameIds": ["topdown", "bird", "zombie"],
        "announcements": [{
            "id": "welcome",
            "title": "趣游盒子 0.1.0 上线",
            "body": "22 款 3D 游戏已全部接入，支持 Web、Windows 桌面与 Android。选一款开始吧！",
            "tone": "info"
        }],
        "adsEnabled": true,
        "shareRewardCoins": 50,
        "adRewardCoins": 60,
        "dailyBaseCoins": 10,
        "serverMode": "http"
    }))
}

/* ------------------------------------------------------------------ */
/* 身份                                                                */
/* ------------------------------------------------------------------ */

#[derive(Deserialize)]
struct GuestBody {
    #[serde(rename = "deviceId")]
    device_id: String,
    nickname: Option<String>,
}

async fn auth_guest(State(st): State<AppState>, Json(body): Json<GuestBody>) -> Response {
    let conn = lock(&st);
    let device_id = body.device_id.trim().to_string();
    if device_id.is_empty() {
        return json_error(StatusCode::BAD_REQUEST, "缺少 deviceId");
    }

    let existing_id: Option<String> = conn
        .query_row(
            "SELECT user_id FROM users WHERE device_id = ?1",
            params![device_id],
            |row| row.get(0),
        )
        .optional()
        .unwrap_or(None);
    if let Some(user_id) = existing_id {
        if let Some(identity) = identity_json(&conn, &user_id) {
            return Json(identity).into_response();
        }
    }

    let user_id = format!("u-{}", device_suffix(&device_id));
    let nickname = body
        .nickname
        .as_deref()
        .map(|s| s.trim().chars().take(16).collect::<String>())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| default_nickname(&device_id));
    let created_at = now_ms();
    let result = conn.execute(
        "INSERT INTO users (user_id, device_id, nickname, invite_code, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(user_id) DO UPDATE SET device_id = COALESCE(users.device_id, excluded.device_id)",
        params![user_id, device_id, nickname, invite_code_for(&device_id), created_at],
    );
    if let Err(err) = result {
        return internal_error(err);
    }
    match identity_json(&conn, &user_id) {
        Some(identity) => Json(identity).into_response(),
        None => json_error(StatusCode::INTERNAL_SERVER_ERROR, "创建游客身份失败"),
    }
}

#[derive(Deserialize)]
struct ProfileBody {
    nickname: String,
}

async fn auth_profile(
    State(st): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<ProfileBody>,
) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    if let Err(err) = ensure_user(&conn, &user_id) {
        return internal_error(err);
    }
    let current: String = conn
        .query_row(
            "SELECT nickname FROM users WHERE user_id = ?1",
            params![user_id],
            |row| row.get(0),
        )
        .unwrap_or_else(|_| "玩家".into());
    let clean: String = body.nickname.trim().chars().take(16).collect();
    let nickname = if clean.is_empty() { current } else { clean };
    if let Err(err) = conn.execute(
        "UPDATE users SET nickname = ?1 WHERE user_id = ?2",
        params![nickname, user_id],
    ) {
        return internal_error(err);
    }
    match identity_json(&conn, &user_id) {
        Some(identity) => Json(identity).into_response(),
        None => json_error(StatusCode::INTERNAL_SERVER_ERROR, "读取身份失败"),
    }
}

/* ------------------------------------------------------------------ */
/* 进度（最高分 / 最近游玩 / 收藏 / 总次数）                              */
/* ------------------------------------------------------------------ */

fn progress_json(conn: &Connection, user_id: &str) -> Value {
    let row: Option<(String, String, String, i64)> = conn
        .query_row(
            "SELECT bests, recent, favorites, total_plays FROM users WHERE user_id = ?1",
            params![user_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .optional()
        .ok()
        .flatten();
    let (bests, recent, favorites, total_plays) = row.unwrap_or_else(|| {
        ("{}".into(), "[]".into(), "[]".into(), 0)
    });
    json!({
        "bests": serde_json::from_str::<Value>(&bests).unwrap_or_else(|_| json!({})),
        "recent": serde_json::from_str::<Value>(&recent).unwrap_or_else(|_| json!([])),
        "favorites": serde_json::from_str::<Value>(&favorites).unwrap_or_else(|_| json!([])),
        "totalPlays": total_plays,
    })
}

async fn get_progress(State(st): State<AppState>, headers: HeaderMap) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    if let Err(err) = ensure_user(&conn, &user_id) {
        return internal_error(err);
    }
    Json(progress_json(&conn, &user_id)).into_response()
}

#[derive(Deserialize)]
struct ProgressDoc {
    #[serde(default = "empty_object")]
    bests: Value,
    #[serde(default = "empty_array")]
    recent: Value,
    #[serde(default = "empty_array")]
    favorites: Value,
    #[serde(rename = "totalPlays", default)]
    total_plays: i64,
}

fn empty_object() -> Value {
    json!({})
}
fn empty_array() -> Value {
    json!([])
}

async fn put_progress(
    State(st): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<ProgressDoc>,
) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    if let Err(err) = ensure_user(&conn, &user_id) {
        return internal_error(err);
    }
    let result = conn.execute(
        "UPDATE users SET bests = ?1, recent = ?2, favorites = ?3, total_plays = ?4 WHERE user_id = ?5",
        params![
            body.bests.to_string(),
            body.recent.to_string(),
            body.favorites.to_string(),
            body.total_plays,
            user_id
        ],
    );
    if let Err(err) = result {
        return internal_error(err);
    }
    Json(progress_json(&conn, &user_id)).into_response()
}

/* ------------------------------------------------------------------ */
/* 云存档                                                              */
/* ------------------------------------------------------------------ */

fn save_json(
    game_id: &str,
    data: &str,
    revision: i64,
    updated_at: i64,
    synced_at: Option<i64>,
) -> Value {
    let mut value = json!({
        "gameId": game_id,
        "data": serde_json::from_str::<Value>(data).unwrap_or(Value::Null),
        "revision": revision,
        "updatedAt": updated_at,
    });
    if let Some(at) = synced_at {
        value["syncedAt"] = json!(at);
    }
    value
}

async fn list_saves(State(st): State<AppState>, headers: HeaderMap) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    let mut stmt = match conn.prepare(
        "SELECT game_id, data, revision, updated_at, synced_at FROM saves
         WHERE user_id = ?1 ORDER BY updated_at DESC",
    ) {
        Ok(stmt) => stmt,
        Err(err) => return internal_error(err),
    };
    let rows = stmt.query_map(params![user_id], |row| {
        Ok(save_json(
            &row.get::<_, String>(0)?,
            &row.get::<_, String>(1)?,
            row.get(2)?,
            row.get(3)?,
            row.get(4)?,
        ))
    });
    let list: Vec<Value> = match rows {
        Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
        Err(err) => return internal_error(err),
    };
    Json(Value::Array(list)).into_response()
}

async fn get_save(
    State(st): State<AppState>,
    headers: HeaderMap,
    Path(game_id): Path<String>,
) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    let record: Option<Value> = conn
        .query_row(
            "SELECT game_id, data, revision, updated_at, synced_at FROM saves
             WHERE user_id = ?1 AND game_id = ?2",
            params![user_id, game_id],
            |row| {
                Ok(save_json(
                    &row.get::<_, String>(0)?,
                    &row.get::<_, String>(1)?,
                    row.get(2)?,
                    row.get(3)?,
                    row.get(4)?,
                ))
            },
        )
        .optional()
        .unwrap_or(None);
    match record {
        Some(value) => Json(value).into_response(),
        None => Json(Value::Null).into_response(),
    }
}

#[derive(Deserialize)]
struct SavePutBody {
    data: Value,
}

async fn put_save(
    State(st): State<AppState>,
    headers: HeaderMap,
    Path(game_id): Path<String>,
    Json(body): Json<SavePutBody>,
) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    if let Err(err) = ensure_user(&conn, &user_id) {
        return internal_error(err);
    }
    let now = now_ms();
    let result = conn.execute(
        "INSERT INTO saves (user_id, game_id, data, revision, updated_at)
         VALUES (?1, ?2, ?3, 1, ?4)
         ON CONFLICT(user_id, game_id)
         DO UPDATE SET data = excluded.data, revision = saves.revision + 1, updated_at = excluded.updated_at",
        params![user_id, game_id, body.data.to_string(), now],
    );
    if let Err(err) = result {
        return internal_error(err);
    }
    let record: Option<Value> = conn
        .query_row(
            "SELECT game_id, data, revision, updated_at, synced_at FROM saves
             WHERE user_id = ?1 AND game_id = ?2",
            params![user_id, game_id],
            |row| {
                Ok(save_json(
                    &row.get::<_, String>(0)?,
                    &row.get::<_, String>(1)?,
                    row.get(2)?,
                    row.get(3)?,
                    row.get(4)?,
                ))
            },
        )
        .optional()
        .unwrap_or(None);
    match record {
        Some(value) => Json(value).into_response(),
        None => json_error(StatusCode::INTERNAL_SERVER_ERROR, "写入存档失败"),
    }
}

async fn sync_saves(State(st): State<AppState>, headers: HeaderMap) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    if let Err(err) = ensure_user(&conn, &user_id) {
        return internal_error(err);
    }
    let now = now_ms();
    match conn.execute(
        "UPDATE saves SET synced_at = ?1 WHERE user_id = ?2",
        params![now, user_id],
    ) {
        Ok(synced) => Json(json!({ "synced": synced, "at": now })).into_response(),
        Err(err) => internal_error(err),
    }
}

/* ------------------------------------------------------------------ */
/* 排行榜                                                              */
/* ------------------------------------------------------------------ */

/// 返回按周期聚合的榜单行：(userId, best, updatedAt, nickname)，已按名次排序
fn board_rows(conn: &Connection, game_id: &str, start_ms: i64) -> Vec<(String, f64, i64, String)> {
    let agg = if low_better(game_id) { "MIN" } else { "MAX" };
    let sql = format!(
        "SELECT s.user_id, {agg}(s.score) AS best, MAX(s.played_at) AS at, COALESCE(u.nickname, '玩家') AS nickname
         FROM scores s LEFT JOIN users u ON u.user_id = s.user_id
         WHERE s.game_id = ?1 AND s.played_at >= ?2
         GROUP BY s.user_id"
    );
    let mut stmt = match conn.prepare(&sql) {
        Ok(stmt) => stmt,
        Err(_) => return Vec::new(),
    };
    let rows = stmt.query_map(params![game_id, start_ms], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, f64>(1)?,
            row.get::<_, i64>(2)?,
            row.get::<_, String>(3)?,
        ))
    });
    let mut out: Vec<(String, f64, i64, String)> = match rows {
        Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
        Err(_) => return Vec::new(),
    };
    out.sort_by(|a, b| {
        let primary = if low_better(game_id) {
            a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal)
        } else {
            b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal)
        };
        if primary == std::cmp::Ordering::Equal {
            b.2.cmp(&a.2)
        } else {
            primary
        }
    });
    out
}

fn board_entries(conn: &Connection, game_id: &str, start_ms: i64, me: &str) -> Vec<Value> {
    board_rows(conn, game_id, start_ms)
        .into_iter()
        .enumerate()
        .map(|(idx, (user_id, score, at, nickname))| {
            json!({
                "rank": idx + 1,
                "userId": user_id,
                "nickname": nickname,
                "score": score,
                "updatedAt": at,
                "isMe": user_id == me,
                "avatarColor": avatar_color(&user_id),
            })
        })
        .collect()
}

#[derive(Deserialize)]
struct SubmitBody {
    #[serde(rename = "gameId")]
    game_id: String,
    score: f64,
    #[allow(dead_code)]
    extra: Option<Value>,
    #[serde(rename = "playedAt")]
    played_at: Option<i64>,
}

async fn submit_score(
    State(st): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<SubmitBody>,
) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    if body.game_id.trim().is_empty()
        || no_score(&body.game_id)
        || !body.score.is_finite()
        || body.score < 0.0
    {
        return Json(json!({ "accepted": false, "rank": 0, "best": 0, "isRecord": false }))
            .into_response();
    }
    let conn = lock(&st);
    if let Err(err) = ensure_user(&conn, &user_id) {
        return internal_error(err);
    }
    let low = low_better(&body.game_id);
    let agg = if low { "MIN" } else { "MAX" };
    let prev: Option<f64> = conn
        .query_row(
            &format!(
                "SELECT {agg}(score) FROM scores WHERE user_id = ?1 AND game_id = ?2"
            ),
            params![user_id, body.game_id],
            |row| row.get::<_, Option<f64>>(0),
        )
        .optional()
        .ok()
        .flatten()
        .flatten();

    let is_record = match prev {
        None => body.score > 0.0 || low,
        Some(previous) => {
            if low {
                body.score < previous
            } else {
                body.score > previous
            }
        }
    };
    let best = match prev {
        None => body.score,
        Some(previous) => {
            if is_record {
                body.score
            } else {
                previous
            }
        }
    };
    let played_at = body.played_at.unwrap_or_else(now_ms);
    if let Err(err) = conn.execute(
        "INSERT INTO scores (user_id, game_id, score, extra, played_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            user_id,
            body.game_id,
            body.score,
            body.extra.as_ref().map(|v| v.to_string()),
            played_at
        ],
    ) {
        return internal_error(err);
    }

    let entries = board_entries(&conn, &body.game_id, 0, &user_id);
    let rank = entries
        .iter()
        .find_map(|entry| {
            let is_me = entry.get("isMe")?.as_bool()?;
            if is_me {
                entry.get("rank")?.as_i64()
            } else {
                None
            }
        })
        .unwrap_or(0);
    Json(json!({ "accepted": true, "rank": rank, "best": best, "isRecord": is_record }))
        .into_response()
}

#[derive(Deserialize)]
struct BoardQuery {
    period: Option<String>,
    limit: Option<u32>,
}

async fn board_top(
    State(st): State<AppState>,
    headers: HeaderMap,
    Path(game_id): Path<String>,
    Query(query): Query<BoardQuery>,
) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    if no_score(&game_id) {
        return Json(json!([])).into_response();
    }
    let conn = lock(&st);
    let start = period_start(query.period.as_deref().unwrap_or("all"));
    let limit = query.limit.unwrap_or(10).clamp(1, 100) as usize;
    let mut entries = board_entries(&conn, &game_id, start, &user_id);
    entries.truncate(limit);
    Json(Value::Array(entries)).into_response()
}

async fn board_me(
    State(st): State<AppState>,
    headers: HeaderMap,
    Path(game_id): Path<String>,
    Query(query): Query<BoardQuery>,
) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    if no_score(&game_id) {
        return Json(Value::Null).into_response();
    }
    let conn = lock(&st);
    let start = period_start(query.period.as_deref().unwrap_or("all"));
    let mine = board_entries(&conn, &game_id, start, &user_id)
        .into_iter()
        .find(|entry| entry.get("isMe").and_then(|v| v.as_bool()).unwrap_or(false));
    match mine {
        Some(entry) => Json(entry).into_response(),
        None => Json(Value::Null).into_response(),
    }
}

/* ------------------------------------------------------------------ */
/* 钱包 / 激励广告                                                     */
/* ------------------------------------------------------------------ */

fn wallet_account(conn: &Connection, user_id: &str) -> (i64, i64, i64) {
    conn.query_row(
        "SELECT coins, ads_watched, invites_count FROM users WHERE user_id = ?1",
        params![user_id],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
    )
    .unwrap_or((0, 0, 0))
}

fn tx_list(conn: &Connection, user_id: &str, limit: usize) -> Vec<Value> {
    let mut stmt = match conn.prepare(
        "SELECT id, amount, reason, at FROM transactions WHERE user_id = ?1
         ORDER BY at DESC, rowid DESC LIMIT ?2",
    ) {
        Ok(stmt) => stmt,
        Err(_) => return Vec::new(),
    };
    let rows = stmt.query_map(params![user_id, limit as i64], |row| {
        Ok(json!({
            "id": row.get::<_, String>(0)?,
            "amount": row.get::<_, i64>(1)?,
            "reason": row.get::<_, String>(2)?,
            "at": row.get::<_, i64>(3)?,
        }))
    });
    match rows {
        Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
        Err(_) => Vec::new(),
    }
}

fn wallet_doc(conn: &Connection, user_id: &str) -> Value {
    let (coins, ads_watched, invites) = wallet_account(conn, user_id);
    json!({
        "coins": coins,
        "adsWatched": ads_watched,
        "invites": invites,
        "transactions": tx_list(conn, user_id, 60),
    })
}

fn add_transaction(conn: &Connection, user_id: &str, amount: i64, reason: &str) {
    let id = format!(
        "tx-{}-{}",
        now_ms(),
        ID_SEQ.fetch_add(1, Ordering::Relaxed)
    );
    let _ = conn.execute(
        "INSERT INTO transactions (id, user_id, amount, reason, at) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![id, user_id, amount, reason, now_ms()],
    );
}

async fn get_wallet(State(st): State<AppState>, headers: HeaderMap) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    if let Err(err) = ensure_user(&conn, &user_id) {
        return internal_error(err);
    }
    Json(wallet_doc(&conn, &user_id)).into_response()
}

#[derive(Deserialize)]
struct GrantBody {
    amount: i64,
    reason: String,
}

async fn wallet_grant(
    State(st): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<GrantBody>,
) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    if let Err(err) = ensure_user(&conn, &user_id) {
        return internal_error(err);
    }
    let _ = conn.execute(
        "UPDATE users SET coins = MAX(0, coins + ?1) WHERE user_id = ?2",
        params![body.amount, user_id],
    );
    add_transaction(&conn, &user_id, body.amount, &body.reason);
    Json(wallet_doc(&conn, &user_id)).into_response()
}

#[derive(Deserialize)]
struct AdRewardBody {
    placement: String,
}

fn ad_reward(placement: &str) -> (i64, &'static str) {
    match placement {
        "revive" => (40, "复活一次"),
        "double" => (60, "结算金币翻倍"),
        "coins" => (60, "领取金币"),
        "unlock" => (80, "解锁皮肤"),
        "extra" => (50, "额外奖励"),
        _ => (60, "观看广告"),
    }
}

async fn ad_reward_claim(
    State(st): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<AdRewardBody>,
) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    if let Err(err) = ensure_user(&conn, &user_id) {
        return internal_error(err);
    }
    let (amount, label) = ad_reward(&body.placement);
    let _ = conn.execute(
        "UPDATE users SET ads_watched = ads_watched + 1, coins = coins + ?1 WHERE user_id = ?2",
        params![amount, user_id],
    );
    add_transaction(&conn, &user_id, amount, &format!("观看激励广告 · {label}"));
    Json(wallet_doc(&conn, &user_id)).into_response()
}

#[derive(Deserialize)]
struct TxQuery {
    limit: Option<u32>,
}

async fn wallet_transactions(
    State(st): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<TxQuery>,
) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    let limit = query.limit.unwrap_or(20).clamp(1, 200) as usize;
    Json(Value::Array(tx_list(&conn, &user_id, limit))).into_response()
}

/* ------------------------------------------------------------------ */
/* 分享有礼                                                            */
/* ------------------------------------------------------------------ */

#[derive(Deserialize)]
struct ShareEventBody {
    #[serde(rename = "gameId")]
    game_id: Option<String>,
    channel: Option<String>,
    score: Option<f64>,
}

async fn share_event(
    State(st): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<ShareEventBody>,
) -> Json<Value> {
    let user_id = bearer(&headers).unwrap_or_default();
    let conn = lock(&st);
    let _ = conn.execute(
        "INSERT INTO events (user_id, name, props, at) VALUES (?1, 'share_create', ?2, ?3)",
        params![
            user_id,
            json!({
                "gameId": body.game_id.unwrap_or_default(),
                "channel": body.channel.unwrap_or_else(|| "link".into()),
                "score": body.score,
            })
            .to_string(),
            now_ms()
        ],
    );
    Json(json!({ "ok": true }))
}

#[derive(Deserialize)]
struct ClaimInviteBody {
    code: String,
}

async fn claim_invite(
    State(st): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<ClaimInviteBody>,
) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    if let Err(err) = ensure_user(&conn, &user_id) {
        return internal_error(err);
    }
    let clean = body.code.trim().to_ascii_uppercase();
    let valid = clean.len() == 6
        && clean
            .chars()
            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit());
    if !valid {
        return Json(json!({ "ok": false, "message": "邀请码格式不正确（6 位字母数字）" }))
            .into_response();
    }
    let my_code: String = conn
        .query_row(
            "SELECT invite_code FROM users WHERE user_id = ?1",
            params![user_id],
            |row| row.get(0),
        )
        .unwrap_or_default();
    if clean == my_code {
        return Json(json!({ "ok": false, "message": "不能填写自己的邀请码" })).into_response();
    }
    let bound: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM invites WHERE invited_user_id = ?1",
            params![user_id],
            |row| row.get(0),
        )
        .unwrap_or(0);
    if bound > 0 {
        return Json(json!({ "ok": false, "message": "你已经绑定过邀请人了" })).into_response();
    }

    const REWARD: i64 = 50;
    let nickname: String = conn
        .query_row(
            "SELECT nickname FROM users WHERE user_id = ?1",
            params![user_id],
            |row| row.get(0),
        )
        .unwrap_or_else(|_| "玩家".into());
    let at = now_ms();
    let _ = conn.execute(
        "INSERT INTO invites (code, invited_user_id, invited_nickname, reward, at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![clean, user_id, nickname, REWARD, at],
    );
    let _ = conn.execute(
        "UPDATE users SET invites_count = invites_count + 1, coins = coins + ?1 WHERE user_id = ?2",
        params![REWARD, user_id],
    );
    add_transaction(&conn, &user_id, REWARD, &format!("填写邀请码 {clean}"));

    Json(json!({
        "ok": true,
        "message": format!("绑定成功，获得 {REWARD} 金币"),
        "reward": REWARD,
    }))
    .into_response()
}

async fn my_invites(State(st): State<AppState>, headers: HeaderMap) -> Response {
    let user_id = match require_user(&headers) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let conn = lock(&st);
    let my_code: String = conn
        .query_row(
            "SELECT invite_code FROM users WHERE user_id = ?1",
            params![user_id],
            |row| row.get(0),
        )
        .unwrap_or_default();
    let mut stmt = match conn.prepare(
        "SELECT code, invited_user_id, invited_nickname, reward, at FROM invites
         WHERE code = ?1 ORDER BY at DESC LIMIT 100",
    ) {
        Ok(stmt) => stmt,
        Err(err) => return internal_error(err),
    };
    let rows = stmt.query_map(params![my_code], |row| {
        Ok(json!({
            "code": row.get::<_, String>(0)?,
            "invitedUserId": row.get::<_, String>(1)?,
            "invitedNickname": row.get::<_, String>(2)?,
            "reward": row.get::<_, i64>(3)?,
            "at": row.get::<_, i64>(4)?,
        }))
    });
    let list: Vec<Value> = match rows {
        Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
        Err(err) => return internal_error(err),
    };
    Json(Value::Array(list)).into_response()
}

/* ------------------------------------------------------------------ */
/* 埋点                                                                */
/* ------------------------------------------------------------------ */

#[derive(Deserialize)]
struct EventBody {
    name: String,
    props: Option<Value>,
    at: Option<i64>,
}

async fn track_event(
    State(st): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<EventBody>,
) -> Json<Value> {
    let user_id = bearer(&headers).unwrap_or_default();
    let conn = lock(&st);
    let _ = conn.execute(
        "INSERT INTO events (user_id, name, props, at) VALUES (?1, ?2, ?3, ?4)",
        params![
            user_id,
            body.name,
            body.props.map(|v| v.to_string()),
            body.at.unwrap_or_else(now_ms)
        ],
    );
    Json(json!({ "ok": true }))
}

/* ------------------------------------------------------------------ */
/* 入口                                                                */
/* ------------------------------------------------------------------ */

#[tokio::main]
async fn main() {
    let db_path =
        std::env::var("FUNGAME_DB").unwrap_or_else(|_| "fungame.db".to_string());
    let conn = Connection::open(&db_path).expect("打开 SQLite 数据库失败");
    init_schema(&conn).expect("初始化数据库表失败");

    let state = AppState {
        db: Arc::new(Mutex::new(conn)),
    };

    let app = Router::new()
        .route("/api/v1/health", get(health))
        .route("/api/v1/config", get(get_config))
        .route("/api/v1/auth/guest", post(auth_guest))
        .route("/api/v1/auth/profile", patch(auth_profile))
        .route("/api/v1/progress", get(get_progress).put(put_progress))
        .route("/api/v1/saves", get(list_saves))
        .route("/api/v1/saves/sync", post(sync_saves))
        .route("/api/v1/saves/{game_id}", get(get_save).put(put_save))
        .route("/api/v1/leaderboard/submit", post(submit_score))
        .route("/api/v1/leaderboard/{game_id}", get(board_top))
        .route("/api/v1/leaderboard/{game_id}/me", get(board_me))
        .route("/api/v1/wallet", get(get_wallet))
        .route("/api/v1/wallet/grant", post(wallet_grant))
        .route("/api/v1/wallet/transactions", get(wallet_transactions))
        .route("/api/v1/ads/reward", post(ad_reward_claim))
        .route("/api/v1/share/event", post(share_event))
        .route("/api/v1/invites", get(my_invites))
        .route("/api/v1/invites/claim", post(claim_invite))
        .route("/api/v1/events", post(track_event))
        .layer(
            CorsLayer::new()
                .allow_origin(Any)
                .allow_methods(Any)
                .allow_headers(Any),
        )
        .with_state(state);

    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8787);
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .unwrap_or_else(|err| panic!("监听 {addr} 失败：{err}"));
    println!("[fungame-server] 已启动：http://{addr} ，数据库：{db_path}");
    axum::serve(listener, app)
        .await
        .expect("axum 服务异常退出");
}
