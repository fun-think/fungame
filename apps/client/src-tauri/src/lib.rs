use base64::Engine as _;
use serde::Serialize;
use std::fs;
use tauri::Manager;

#[derive(Serialize)]
struct PlatformInfo {
    os: String,
    arch: String,
    version: String,
}

/// 供前端 @fungame/platform 的 TauriPlatformAdapter 调用
#[tauri::command]
fn platform_info() -> PlatformInfo {
    PlatformInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
    }
}

/// 把成绩海报（base64 图片）保存到系统图片目录下的 FunGame 文件夹，返回完整路径
#[tauri::command]
fn save_poster(
    app: tauri::AppHandle,
    filename: String,
    data_base64: String,
) -> Result<String, String> {
    let payload = data_base64
        .split_once(',')
        .map(|(_, rest)| rest)
        .unwrap_or(&data_base64);
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(payload.trim())
        .map_err(|err| format!("解码图片失败：{err}"))?;

    let safe_name: String = filename
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let safe_name = if safe_name.is_empty() {
        format!("poster-{}.png", std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0))
    } else {
        safe_name
    };

    let dir = app
        .path()
        .picture_dir()
        .map(|dir| dir.join("FunGame"))
        .unwrap_or_else(|_| std::env::temp_dir().join("FunGame"));
    fs::create_dir_all(&dir).map_err(|err| format!("创建目录失败：{err}"))?;
    let path = dir.join(safe_name);
    fs::write(&path, bytes).map_err(|err| format!("写入文件失败：{err}"))?;
    Ok(path.to_string_lossy().to_string())
}

/// 用系统默认浏览器打开外部链接（仅允许 http/https）
#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return Err("只允许打开 http/https 链接".into());
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &url])
            .spawn()
            .map_err(|err| err.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|err| err.to_string())?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(|err| err.to_string())?;
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![platform_info, save_poster, open_external])
        .run(tauri::generate_context!())
        .expect("运行趣游盒子桌面端失败");
}
