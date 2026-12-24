import {
  GAME_BRIDGE_VERSION,
  isHostEnvelope,
  type AdPlacement,
  type AdResult,
  type GameEnvelope,
  type GameEvent,
  type GameResult,
  type HostCommand,
  type HostSettings,
  type PlayState,
} from "@fungame/shared-types";

/**
 * 游戏侧桥接接口。
 * 在 iframe（趣游盒子宿主）内运行时通过 postMessage 与宿主通信；
 * 独立运行（直接打开游戏开发服务器）时自动降级为本地 no-op / 浏览器原生交互。
 */
export interface GameBridge {
  readonly gameId: string;
  /** 是否脱离宿主独立运行 */
  readonly standalone: boolean;
  ready(): void;
  setState(state: PlayState): void;
  reportScore(score: number, best?: number, extra?: Record<string, number>): void;
  reportGameOver(result: GameResult): void;
  save(data: unknown): void;
  requestRewardedAd(placement: AdPlacement): Promise<AdResult>;
  share(payload: { score: number; extra?: Record<string, number> }): void;
  onCommand(listener: (command: HostCommand) => void): () => void;
  getSettings(): HostSettings;
  isMuted(): boolean;
}

export interface CreateGameBridgeOptions {
  onCommand?: (command: HostCommand) => void;
}

export function createGameBridge(gameId: string, options: CreateGameBridgeOptions = {}): GameBridge {
  const standalone = typeof window === "undefined" || window.parent === window;
  let settings: HostSettings = { muted: false, quality: "high" };
  const commandListeners = new Set<(command: HostCommand) => void>();
  const pendingAds = new Map<string, (result: AdResult) => void>();
  let adCounter = 0;

  const post = (event: GameEvent) => {
    if (standalone) return;
    const envelope: GameEnvelope = {
      __fungame: GAME_BRIDGE_VERSION,
      dir: "toHost",
      gameId,
      event,
    };
    try {
      window.parent.postMessage(envelope, "*");
    } catch {
      // 跨域等极端情况下静默失败，不影响游戏本身运行
    }
  };

  const dispatch = (command: HostCommand) => {
    if (command.type === "init") {
      settings = { ...settings, ...command.settings };
    } else if (command.type === "setMute") {
      settings = { ...settings, muted: command.muted };
    }
    commandListeners.forEach((listener) => {
      try {
        listener(command);
      } catch (err) {
        console.error("[fungame-sdk] command listener error", err);
      }
    });
    options.onCommand?.(command);
  };

  if (typeof window !== "undefined") {
    window.addEventListener("message", (event: MessageEvent) => {
      if (!isHostEnvelope(event.data)) return;
      if (!standalone && event.source !== window.parent) return;
      const command = event.data.command;
      if (command.type === "adResult") {
        const resolver = pendingAds.get(command.requestId);
        if (resolver) {
          pendingAds.delete(command.requestId);
          resolver({ completed: command.completed, rewardToken: command.rewardToken });
        }
      }
      dispatch(command);
    });
  }

  return {
    gameId,
    standalone,
    ready() {
      post({ type: "ready", gameId });
    },
    setState(state) {
      post({ type: "state", state });
    },
    reportScore(score, best, extra) {
      const safe = Number.isFinite(score) ? score : 0;
      post({ type: "score", score: safe, best, extra });
    },
    reportGameOver(result) {
      const safe = Number.isFinite(result.score) ? result.score : 0;
      post({ type: "gameOver", result: { ...result, score: safe } });
    },
    save(data) {
      post({ type: "save", data });
    },
    requestRewardedAd(placement) {
      if (standalone) {
        const ok = typeof window !== "undefined" && typeof window.confirm === "function"
          ? window.confirm(`[独立模式] 模拟观看激励广告：${placement}\n点击“确定”视为完整观看`)
          : true;
        return Promise.resolve({ completed: ok, rewardToken: ok ? "standalone" : undefined });
      }
      const requestId = `ad-${Date.now()}-${++adCounter}`;
      return new Promise<AdResult>((resolve) => {
        pendingAds.set(requestId, resolve);
        post({ type: "requestAd", requestId, placement });
      });
    },
    share(payload) {
      post({ type: "share", payload });
    },
    onCommand(listener) {
      commandListeners.add(listener);
      return () => commandListeners.delete(listener);
    },
    getSettings() {
      return settings;
    },
    isMuted() {
      return settings.muted;
    },
  };
}

/* ------------------------------------------------------------------ */
/* 通用 Store 绑定：一行接入任意 zustand 风格 store                        */
/* ------------------------------------------------------------------ */

export interface StateSource<S> {
  getState(): S;
  subscribe(listener: (state: S, prevState: S) => void): () => void;
}

export interface BridgeMapping<S> {
  state: (state: S) => PlayState;
  score?: (state: S) => number;
  best?: (state: S) => number | undefined;
  extra?: (state: S) => Record<string, number> | undefined;
}

export interface BindGameBridgeOptions<S> {
  mapping: BridgeMapping<S>;
  /** 处理宿主指令（pause / resume / setMute / init ...），一般调用 store 里的 action */
  onCommand?: (command: HostCommand, bridge: GameBridge, state: S) => void;
}

export interface BoundGameBridge extends GameBridge {
  /** 上报一条自定义存档（由游戏在进度变化时调用） */
  persistSave(data: unknown): void;
}

/**
 * 把 zustand store 的状态变化自动同步给宿主：
 * - 状态切换 → state 事件
 * - 分数变化 → score 事件
 * - 进入 over → gameOver 事件（自动根据开局前最高分计算 isRecord）
 */
export function bindGameBridge<S>(
  gameId: string,
  source: StateSource<S>,
  options: BindGameBridgeOptions<S>,
): BoundGameBridge {
  let baselineBest = 0;
  const bridge = createGameBridge(gameId, {});
  bridge.onCommand((command) => {
    options.onCommand?.(command, bridge, source.getState());
  });

  const snapshot = (state: S) => ({
    state: options.mapping.state(state),
    score: options.mapping.score?.(state) ?? 0,
    best: options.mapping.best?.(state),
    extra: options.mapping.extra?.(state),
  });

  let prev = snapshot(source.getState());
  baselineBest = prev.best ?? 0;
  let lastState: PlayState = prev.state;
  let lastScore = prev.score;

  const apply = (next: ReturnType<typeof snapshot>) => {
    if (next.state !== lastState) {
      if (next.state === "playing") {
        // 以开局前的历史最高作为本局新纪录基线
        baselineBest = prev.best ?? baselineBest;
        bridge.reportScore(next.score, next.best, next.extra);
        lastScore = next.score;
      }
      bridge.setState(next.state);
      if (next.state === "over") {
        if (next.score !== lastScore) {
          bridge.reportScore(next.score, next.best, next.extra);
          lastScore = next.score;
        }
        const isRecord = next.score > 0 && next.score > baselineBest;
        bridge.reportGameOver({ score: next.score, isRecord, extra: next.extra });
        if (next.best !== undefined) baselineBest = next.best;
      }
      lastState = next.state;
    } else {
      if (next.score !== lastScore) {
        bridge.reportScore(next.score, next.best, next.extra);
        lastScore = next.score;
      }
      if (next.best !== prev.best && next.state === "playing") {
        bridge.reportScore(next.score, next.best, next.extra);
      }
    }
    prev = next;
  };

  bridge.ready();
  bridge.setState(prev.state);
  if (prev.score !== 0) bridge.reportScore(prev.score, prev.best, prev.extra);

  source.subscribe((state) => {
    apply(snapshot(state));
  });

  return Object.assign(bridge, {
    persistSave(data: unknown) {
      bridge.save(data);
    },
  });
}
