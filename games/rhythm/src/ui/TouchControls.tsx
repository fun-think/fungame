/** 触屏 / 鼠标操作区：四轨透明点按区（支持按住拖动滑过轨道）+ 右下角星拍按钮。 */
import { useRef } from "react";
import { LANE_COLORS } from "../game/constants";
import { useT } from "../game/i18n";
import { pressLane, pressStar, releaseLane } from "../game/session";
import { useGameStore } from "../game/store";
import { StarIcon } from "./icons";

function laneFromX(clientX: number, rect: DOMRect): number {
  const k = (clientX - rect.left) / Math.max(1, rect.width);
  return Math.max(0, Math.min(3, Math.floor(k * 4)));
}

export function TouchControls() {
  const { t } = useT();
  const phase = useGameStore((s) => s.phase);
  const laneMask = useGameStore((s) => s.laneMask);
  const ref = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, number>());

  if (phase !== "playing" && phase !== "countdown") return null;
  const active = phase === "playing";

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    e.preventDefault();
    const rect = el.getBoundingClientRect();
    const lane = laneFromX(e.clientX, rect);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    pointers.current.set(e.pointerId, lane);
    if (active) pressLane(lane);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const prev = pointers.current.get(e.pointerId);
    if (prev === undefined) return;
    const rect = el.getBoundingClientRect();
    const lane = laneFromX(e.clientX, rect);
    if (lane === prev) return;
    if (active) {
      releaseLane(prev);
      pressLane(lane);
    }
    pointers.current.set(e.pointerId, lane);
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId);
    if (prev === undefined) return;
    pointers.current.delete(e.pointerId);
    if (active) releaseLane(prev);
  };

  return (
    <>
      <div
        ref={ref}
        className={`lane-zones ${active ? "" : "disabled"}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onLostPointerCapture={onUp}
        aria-hidden="true"
      >
        {LANE_COLORS.map((c, l) => (
          <div key={l} className={`lane-zone ${laneMask[l] ? "down" : ""}`} style={{ ["--lc" as string]: c }} />
        ))}
      </div>
      <button
        className={`star-btn ${active ? "" : "disabled"}`}
        onPointerDown={(e) => {
          e.preventDefault();
          if (active) pressStar();
        }}
        aria-label={t("starButton.aria")}
      >
        <StarIcon />
        <span>{t("starButton.label")}</span>
        <em>SPACE</em>
      </button>
    </>
  );
}
