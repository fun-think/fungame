import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Group,
  Loader,
  Paper,
  Progress,
  Stack,
  Text,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconRotate,
  IconFlag,
  IconMaximize,
  IconPlayerPause,
  IconPlayerPlay,
  IconRefresh,
  IconVolume,
  IconVolumeOff,
} from "@tabler/icons-react";
import { useNavigate, useParams } from "react-router-dom";
import { createGameHost, type GameHost } from "@fungame/game-sdk";
import { formatScoreValue, getGame, isBetterScore } from "@fungame/game-registry";
import type { GameMeta, GameResult, PlayState, PosterData } from "@fungame/shared-types";
import { PosterModal } from "../components/PosterModal";
import { ResultModal, type PlayResult } from "../components/ResultModal";
import { assetUrl, platform, services } from "../lib/services";
import { useAppStore } from "../store/appStore";
import { useShareStore } from "../store/dialogStore";
import { NotFoundPage } from "./NotFoundPage";

const STATE_LABEL: Record<PlayState, string> = {
  menu: "准备中",
  playing: "游玩中",
  paused: "已暂停",
  over: "已结束",
};

/** 游戏运行页：全屏 iframe + SDK 桥 + 结算 / 广告 / 海报 / 分享 */
export function PlayPage() {
  const { id } = useParams();
  const game = getGame(id);
  if (!game) return <NotFoundPage />;
  return <PlaySession key={game.id} game={game} />;
}

function PlaySession({ game }: { game: GameMeta }) {
  const navigate = useNavigate();
  const settings = useAppStore((s) => s.settings);
  const updateSetting = useAppStore((s) => s.updateSetting);
  const refreshWallet = useAppStore((s) => s.refreshWallet);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const hostRef = useRef<GameHost | null>(null);
  const destroyedRef = useRef(false);
  const settledRef = useRef(false);
  const liveScoreRef = useRef(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const settleRef = useRef<(result: GameResult) => Promise<void>>(async () => {});

  const [runKey, setRunKey] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const [playState, setPlayState] = useState<PlayState>("menu");
  const [liveScore, setLiveScore] = useState(0);
  const [result, setResult] = useState<PlayResult | null>(null);
  const [resultOpen, setResultOpen] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [posterData, setPosterData] = useState<PosterData | null>(null);
  const [landscapeHintOpen, setLandscapeHintOpen] = useState(false);

  const hasScore = game.scoring.type !== "none";

  /* 进入游戏时记录一次游玩 */
  useEffect(() => {
    void useAppStore.getState().recordPlay(game.id);
    services.analytics.track("game_open", { gameId: game.id });
  }, [game.id]);

  /* 横屏提示 */
  useEffect(() => {
    if (game.orientation !== "landscape") return;
    const check = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 900;
      setLandscapeHintOpen(portrait && settingsRef.current.showRotateHint && window.innerWidth > 0);
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [game.orientation]);

  /* 结算：最高分、排行榜、金币奖励、海报数据 */
  const settle = useCallback(
    async (res: GameResult) => {
      if (settledRef.current) return;
      settledRef.current = true;
      const meta = game;
      const hasValue = meta.scoring.type !== "none";
      const state = useAppStore.getState();
      const prevBest = state.bests[meta.id];
      let isNewRecord = hasValue && isBetterScore(meta, res.score, prevBest);
      let best = prevBest;
      let rank: number | null = null;

      if (hasValue) {
        try {
          const submitted = await services.leaderboard.submit({
            gameId: meta.id,
            score: res.score,
            extra: res.extra,
            playedAt: Date.now(),
          });
          if (submitted.accepted) {
            if (submitted.isRecord) isNewRecord = true;
            best = submitted.best;
            rank = submitted.rank > 0 ? submitted.rank : null;
          }
        } catch (err) {
          console.error("[fungame] 提交分数失败", err);
        }
        try {
          await state.setBest(meta.id, res.score);
          const refreshed = useAppStore.getState().bests[meta.id];
          if (refreshed !== undefined) best = refreshed;
        } catch (err) {
          console.error("[fungame] 更新最高分失败", err);
        }
      }

      let baseCoins = 0;
      if (hasValue) {
        try {
          const base = state.config?.dailyBaseCoins ?? 10;
          if (base > 0) {
            await services.wallet.grant(base, `${meta.title} · 对局奖励`);
            baseCoins = base;
            await refreshWallet();
          }
        } catch (err) {
          console.error("[fungame] 发放对局金币失败", err);
        }
      }

      const finalBest = best ?? res.score;
      setLiveScore(res.score);
      setPlayState("over");
      setResult({
        key: Date.now(),
        at: Date.now(),
        gameId: meta.id,
        score: res.score,
        best: finalBest,
        isNewRecord,
        rank,
        baseCoins,
        bonusCoins: 0,
      });
      setResultOpen(true);
      services.analytics.track("game_over", { gameId: meta.id, score: res.score, record: isNewRecord });
    },
    [game, refreshWallet],
  );
  settleRef.current = settle;

  /* 绑定 iframe 与 SDK 宿主控制器 */
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    destroyedRef.current = false;
    setStatus("loading");
    setLoadTimedOut(false);
    setPlayState("menu");
    liveScoreRef.current = 0;

    const timeout = window.setTimeout(() => setLoadTimedOut(true), 15000);
    const host = createGameHost(iframe, game.id, {
      onReady: () => {
        window.clearTimeout(timeout);
        setLoadTimedOut(false);
        setStatus("ready");
        void (async () => {
          let save: unknown;
          try {
            const record = await services.saves.get(game.id);
            save = record?.data;
          } catch {
            save = undefined;
          }
          if (destroyedRef.current) return;
          hostRef.current?.sendInit(
            { muted: settingsRef.current.muted, quality: settingsRef.current.quality },
            save,
          );
        })();
      },
      onState: (state) => {
        setPlayState(state);
        if (state === "over") {
          // 兜底：部分游戏只上报状态未带结果时，使用最近一次上报分数结算
          window.setTimeout(() => {
            if (!destroyedRef.current && !settledRef.current) {
              void settleRef.current({ score: liveScoreRef.current, isRecord: false });
            }
          }, 900);
        }
      },
      onScore: (score) => {
        liveScoreRef.current = score;
        setLiveScore(score);
      },
      onGameOver: (res) => {
        void settleRef.current(res);
      },
      onSave: (data) => {
        services.saves.put(game.id, data).catch((err) => console.error("[fungame] 保存存档失败", err));
      },
      onRequestAd: async (placement) => {
        const res = await services.ads.showRewarded(placement);
        if (res.completed) {
          try {
            await services.wallet.claimAdReward(placement);
            await refreshWallet();
          } catch (err) {
            console.error("[fungame] 发放广告奖励失败", err);
          }
        }
        return res;
      },
      onShare: (payload) => {
        useShareStore.getState().open({ gameId: game.id, score: payload.score });
      },
      onError: (message) => {
        console.error("[fungame] 游戏内错误", message);
        notifications.show({ title: "游戏运行提示", message, color: "orange" });
      },
    });
    hostRef.current = host;

    return () => {
      destroyedRef.current = true;
      window.clearTimeout(timeout);
      host.destroy();
      hostRef.current = null;
    };
  }, [runKey, game.id, refreshWallet]);

  /* 静音设置同步到游戏 */
  useEffect(() => {
    hostRef.current?.setMute(settings.muted);
  }, [settings.muted]);

  const restart = useCallback(() => {
    settledRef.current = false;
    setResultOpen(false);
    setResult(null);
    setLiveScore(0);
    setPlayState("menu");
    setStatus("loading");
    setRunKey((k) => k + 1);
  }, []);

  const togglePause = () => {
    const host = hostRef.current;
    if (!host) return;
    if (playState === "paused") host.resume();
    else if (playState === "playing") host.pause();
  };

  const toggleMute = () => {
    void updateSetting("muted", !settings.muted);
  };

  const manualSettle = () => {
    if (settledRef.current) return;
    hostRef.current?.pause();
    void settle({ score: liveScoreRef.current, isRecord: false });
  };

  const claimDouble = async (): Promise<number | null> => {
    const before = useAppStore.getState().wallet.coins;
    const ad = await services.ads.showRewarded("double");
    if (!ad.completed) return null;
    const account = await services.wallet.claimAdReward("double");
    await refreshWallet();
    const gained = Math.max(0, account.coins - before);
    setResult((prev) => {
      if (!prev) return prev;
      return { ...prev, bonusCoins: gained };
    });
    return gained;
  };

  const openPoster = async () => {
    if (!result) return;
    const state = useAppStore.getState();
    const inviteCode = state.identity?.inviteCode ?? "FUNGAME";
    const share = await services.share.createShare({ gameId: game.id, score: result.score }).catch(() => null);
    setPosterData({
      gameId: game.id,
      gameTitle: game.title,
      gameSubtitle: game.subtitle,
      coverUrl: new URL(assetUrl(game.cover), window.location.href).href,
      accent: game.accent,
      accent2: game.accent2,
      score: result.score,
      scoreUnit: game.scoring.unit ?? "分",
      isRecord: result.isNewRecord,
      best: result.best,
      rank: result.rank ?? 0,
      nickname: state.identity?.nickname ?? "玩家",
      inviteCode,
      inviteUrl: share?.url ?? "",
      date: new Date().toLocaleDateString("zh-CN"),
      platform: platform.name,
    });
    setPosterOpen(true);
  };

  const iframeSrc = `${assetUrl(game.entry)}?run=${runKey}`;
  const paused = playState === "paused";

  return (
    <Box
      ref={containerRef}
      h="100dvh"
      w="100vw"
      pos="relative"
      style={{ background: "#05070d", overflow: "hidden" }}
    >
      <iframe
        key={runKey}
        ref={iframeRef}
        src={iframeSrc}
        title={game.title}
        allow="autoplay; fullscreen; gamepad"
        allowFullScreen
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          border: "none",
          background: "#05070d",
        }}
      />

      {/* 顶部悬浮控制栏 */}
      <Paper
        pos="absolute"
        top={12}
        left={12}
        right={12}
        px="sm"
        py={8}
        radius="lg"
        style={{
          background: "rgba(8,12,24,0.66)",
          backdropFilter: "blur(14px)",
          border: "1px solid rgba(255,255,255,0.08)",
          zIndex: 20,
        }}
      >
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
            <ActionIcon
              variant="subtle"
              color="gray"
              size="lg"
              radius="md"
              aria-label="返回详情"
              onClick={() => navigate(`/games/${game.id}`)}
            >
              <IconArrowLeft size={20} />
            </ActionIcon>
            <Box visibleFrom="xs" style={{ minWidth: 0 }}>
              <Text fw={800} fz="sm" lh={1.15} truncate>
                {game.title}
              </Text>
              <Text fz={10} c="dimmed" lh={1.2}>
                {STATE_LABEL[playState]}
              </Text>
            </Box>
          </Group>

          <Group gap={6} wrap="nowrap">
            {hasScore && (
              <Badge variant="light" color="violet" size="md" radius="md" ff="monospace">
                {formatScoreValue(game, liveScore)}
              </Badge>
            )}
            {game.supportsPause && (
              <Tooltip label={paused ? "继续游戏" : "暂停游戏"}>
                <ActionIcon
                  variant="light"
                  color="violet"
                  size="lg"
                  radius="md"
                  aria-label={paused ? "继续游戏" : "暂停游戏"}
                  disabled={playState !== "playing" && playState !== "paused"}
                  onClick={togglePause}
                >
                  {paused ? <IconPlayerPlay size={18} /> : <IconPlayerPause size={18} />}
                </ActionIcon>
              </Tooltip>
            )}
            <Tooltip label="重新开始">
              <ActionIcon
                variant="subtle"
                color="gray"
                size="lg"
                radius="md"
                aria-label="重新开始"
                onClick={restart}
              >
                <IconRefresh size={18} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label={settings.muted ? "取消静音" : "静音"}>
              <ActionIcon
                variant="subtle"
                color={settings.muted ? "orange" : "gray"}
                size="lg"
                radius="md"
                aria-label={settings.muted ? "取消静音" : "静音"}
                onClick={toggleMute}
              >
                {settings.muted ? <IconVolumeOff size={18} /> : <IconVolume size={18} />}
              </ActionIcon>
            </Tooltip>
            <Tooltip label="全屏">
              <ActionIcon
                variant="subtle"
                color="gray"
                size="lg"
                radius="md"
                aria-label="全屏"
                onClick={() => void platform.toggleFullscreen(containerRef.current)}
              >
                <IconMaximize size={18} />
              </ActionIcon>
            </Tooltip>
            {hasScore && (
              <Tooltip label="结束本局并结算">
                <ActionIcon
                  variant="subtle"
                  color="orange"
                  size="lg"
                  radius="md"
                  aria-label="结束本局并结算"
                  disabled={playState === "menu" || playState === "over" || resultOpen}
                  onClick={manualSettle}
                >
                  <IconFlag size={18} />
                </ActionIcon>
              </Tooltip>
            )}
          </Group>
        </Group>
      </Paper>

      {/* 加载遮罩 */}
      {status === "loading" && (
        <Box
          pos="absolute"
          inset={0}
          style={{
            zIndex: 15,
            background: "radial-gradient(circle at 50% 30%, rgba(124,58,237,0.18), #05070d 65%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Stack align="center" gap="md" maw={420} px="lg">
            <Loader type="dots" color="violet" size="xl" />
            <Text fw={800} fz="xl">
              {game.title}
            </Text>
            <Text size="sm" c="dimmed" ta="center">
              正在加载 3D 游戏资源，请稍候…
            </Text>
            <Progress value={loadTimedOut ? 100 : 55} animated={!loadTimedOut} w={260} color="violet" radius="xl" />
            {loadTimedOut && (
              <Stack align="center" gap="xs">
                <Group gap={6} c="orange.4">
                  <IconAlertTriangle size={16} />
                  <Text size="sm" c="orange.4">
                    加载时间超出预期（15 秒）
                  </Text>
                </Group>
                <Text size="xs" c="dimmed" ta="center">
                  重型 3D 游戏首次加载需要下载较多资源；如长时间无响应可尝试重新加载。
                </Text>
                <Group gap="xs">
                  <Button variant="light" leftSection={<IconRefresh size={16} />} onClick={restart}>
                    重新加载
                  </Button>
                  <Button variant="subtle" color="gray" onClick={() => setLoadTimedOut(false)}>
                    继续等待
                  </Button>
                </Group>
              </Stack>
            )}
          </Stack>
        </Box>
      )}

      {/* 横屏提示 */}
      {landscapeHintOpen && status === "ready" && (
        <Paper
          pos="absolute"
          bottom={16}
          left={16}
          right={16}
          p="sm"
          radius="lg"
          style={{
            background: "rgba(8,12,24,0.86)",
            backdropFilter: "blur(12px)",
            border: "1px solid rgba(255,255,255,0.1)",
            zIndex: 18,
          }}
        >
          <Group justify="space-between" gap="xs" wrap="nowrap">
            <Group gap="xs" wrap="nowrap">
              <IconRotate size={18} color="#b197fc" />
              <Text size="sm">建议横屏游玩《{game.title}》，体验更佳</Text>
            </Group>
            <Button size="xs" variant="light" color="gray" onClick={() => setLandscapeHintOpen(false)}>
              知道了
            </Button>
          </Group>
        </Paper>
      )}

      <ResultModal
        opened={resultOpen && Boolean(result)}
        game={game}
        result={result}
        onClose={() => setResultOpen(false)}
        onReplay={restart}
        onDetail={() => navigate(`/games/${game.id}`)}
        onPoster={() => void openPoster()}
        onShare={() => useShareStore.getState().open({ gameId: game.id, score: result?.score })}
        onClaimDouble={claimDouble}
      />

      <PosterModal opened={posterOpen} data={posterData} onClose={() => setPosterOpen(false)} />
    </Box>
  );
}