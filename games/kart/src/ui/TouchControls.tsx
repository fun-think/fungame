/** 触屏操控：左侧转向双键，右侧漂移（特技）/ 道具 / 油门 / 刹车；全部为 pointer capture 按住式。 */
import { useCallback, useState } from "react";
import { useT } from "../game/i18n";
import { input } from "../game/input";
import { useGame } from "../game/store";

function HoldButton({
  className,
  onDown,
  onUp,
  children,
  ariaLabel,
}: {
  className: string;
  onDown: () => void;
  onUp: () => void;
  children: React.ReactNode;
  ariaLabel: string;
}) {
  const [pressed, setPressed] = useState(false);
  const down = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      setPressed(true);
      onDown();
    },
    [onDown],
  );
  const up = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      setPressed(false);
      onUp();
    },
    [onUp],
  );
  return (
    <button
      type="button"
      className={`tbtn ${className} ${pressed ? "is-down" : ""}`}
      aria-label={ariaLabel}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={() => {
        setPressed(false);
        onUp();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

export function TouchControls() {
  const { t } = useT();
  const isTouch = useGame((s) => s.isTouch);
  const phase = useGame((s) => s.phase);
  const screen = useGame((s) => s.screen);
  if (!isTouch || phase !== "playing" || (screen !== "racing" && screen !== "countdown")) return null;

  return (
    <div className="touch-ui" aria-hidden="false">
      <div className="touch-steer">
        <HoldButton className="tbtn--steer tbtn--left" ariaLabel={t("touch.left")} onDown={() => { input.touchSteer = -1; }} onUp={() => { if (input.touchSteer < 0) input.touchSteer = 0; }}>
          <svg viewBox="0 0 48 48" width="34" height="34"><path d="M30 8 12 24l18 16Z" fill="currentColor" /></svg>
        </HoldButton>
        <HoldButton className="tbtn--steer tbtn--right" ariaLabel={t("touch.right")} onDown={() => { input.touchSteer = 1; }} onUp={() => { if (input.touchSteer > 0) input.touchSteer = 0; }}>
          <svg viewBox="0 0 48 48" width="34" height="34"><path d="M18 8 36 24 18 40Z" fill="currentColor" /></svg>
        </HoldButton>
      </div>
      <div className="touch-actions">
        <div className="touch-col touch-col--small">
          <HoldButton className="tbtn--gas" ariaLabel={t("touch.gas")} onDown={() => { input.touchGas = true; }} onUp={() => { input.touchGas = false; }}>
            <b>{t("touch.gas")}</b>
          </HoldButton>
          <HoldButton className="tbtn--brake" ariaLabel={t("touch.brake")} onDown={() => { input.touchBrake = true; }} onUp={() => { input.touchBrake = false; }}>
            <b>{t("touch.brake")}</b>
          </HoldButton>
        </div>
        <div className="touch-col">
          <HoldButton
            className="tbtn--item"
            ariaLabel={t("touch.itemAria")}
            onDown={() => { input.touchItemEdge = true; }}
            onUp={() => {}}
          >
            <b>{t("touch.item")}</b>
          </HoldButton>
          <HoldButton
            className="tbtn--drift"
            ariaLabel={t("touch.driftAria")}
            onDown={() => {
              input.touchDriftEdge = true;
              input.touchDrift = true;
            }}
            onUp={() => {
              input.touchDrift = false;
            }}
          >
            <b>{t("touch.drift")}</b>
            <small>{t("touch.trick")}</small>
          </HoldButton>
        </div>
      </div>
    </div>
  );
}

export default TouchControls;
