import {
  GAME_BRIDGE_VERSION,
  isGameEnvelope,
  type AdPlacement,
  type AdResult,
  type GameResult,
  type HostCommand,
  type HostEnvelope,
  type HostSettings,
  type Locale,
  type PlayState,
} from "@fungame/shared-types";

export interface GameHostHandlers {
  onReady?: () => void;
  onState?: (state: PlayState) => void;
  onScore?: (score: number, best?: number, extra?: Record<string, number>) => void;
  onGameOver?: (result: GameResult) => void;
  onSave?: (data: unknown) => void;
  onRequestAd?: (placement: AdPlacement) => Promise<AdResult>;
  onShare?: (payload: { score: number; extra?: Record<string, number> }) => void;
  onError?: (message: string) => void;
}

export interface GameHost {
  sendInit(settings: HostSettings, save?: unknown): void;
  sendCommand(command: HostCommand): void;
  pause(): void;
  resume(): void;
  restart(): void;
  /** 进入下一关（仅支持关卡推进的游戏响应） */
  nextLevel(): void;
  setMute(muted: boolean): void;
  /** 切换游戏内界面语言（简体中文 / English） */
  setLocale(locale: Locale): void;
  restore(data: unknown): void;
  destroy(): void;
}

/** 宿主侧控制器：绑定一个游戏 iframe，校验来源后把游戏事件分发给回调。 */
export function createGameHost(
  iframe: HTMLIFrameElement,
  gameId: string,
  handlers: GameHostHandlers,
): GameHost {
  const target = () => iframe.contentWindow;

  const sendCommand = (command: HostCommand) => {
    const win = target();
    if (!win) return;
    const envelope: HostEnvelope = {
      __fungame: GAME_BRIDGE_VERSION,
      dir: "toGame",
      command,
    };
    try {
      win.postMessage(envelope, "*");
    } catch {
      // iframe 尚未就绪时忽略
    }
  };

  const onMessage = (event: MessageEvent) => {
    if (!isGameEnvelope(event.data)) return;
    if (event.source !== target()) return;
    if (event.data.gameId !== gameId) return;
    const payload = event.data.event;
    switch (payload.type) {
      case "ready":
        handlers.onReady?.();
        break;
      case "state":
        handlers.onState?.(payload.state);
        break;
      case "score":
        handlers.onScore?.(payload.score, payload.best, payload.extra);
        break;
      case "gameOver":
        handlers.onGameOver?.(payload.result);
        break;
      case "save":
        handlers.onSave?.(payload.data);
        break;
      case "requestAd": {
        const request = handlers.onRequestAd
          ? handlers.onRequestAd(payload.placement)
          : Promise.resolve<AdResult>({ completed: false });
        request
          .catch((): AdResult => ({ completed: false }))
          .then((result) => {
            sendCommand({
              type: "adResult",
              requestId: payload.requestId,
              placement: payload.placement,
              completed: result.completed,
              rewardToken: result.rewardToken,
            });
          });
        break;
      }
      case "share":
        handlers.onShare?.(payload.payload);
        break;
      case "error":
        handlers.onError?.(payload.message);
        break;
    }
  };

  window.addEventListener("message", onMessage);

  return {
    sendInit(settings, save) {
      sendCommand({ type: "init", settings, save });
    },
    sendCommand,
    pause: () => sendCommand({ type: "pause" }),
    resume: () => sendCommand({ type: "resume" }),
    restart: () => sendCommand({ type: "restart" }),
    nextLevel: () => sendCommand({ type: "nextLevel" }),
    setMute: (muted) => sendCommand({ type: "setMute", muted }),
    setLocale: (locale) => sendCommand({ type: "setLocale", locale }),
    restore: (data) => sendCommand({ type: "restore", data }),
    destroy() {
      window.removeEventListener("message", onMessage);
    },
  };
}
