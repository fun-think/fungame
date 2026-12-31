import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { attachTetrisBridge } from "../fungame";
import { audio, type SfxName } from "./audio";
import { TetrisEngine, type Status } from "./engine";

export function useGame() {
  const [engine] = useState(() => {
    const instance = new TetrisEngine();
    instance.start();
    attachTetrisBridge(instance);
    return instance;
  });

  const state = useSyncExternalStore(engine.subscribe, engine.getSnapshot);
  const lastEffect = useRef(0);

  // 方块坠落没有菜单页，加载即进入 playing 场景；首次交互后开始播放 BGM
  useEffect(() => {
    audio.setScene("playing");
    audio.startBgm();
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const initial = engine.getSnapshot();
    let lastStatus: Status = initial.status;
    let lastLevel = initial.level;
    let lastLock = initial.lockSeq;

    const loop = (now: number) => {
      const dt = Math.min(now - last, 120);
      last = now;
      engine.tick(dt);
      const snap = engine.getSnapshot();

      const newest = snap.effects[snap.effects.length - 1];
      if (newest && newest.id !== lastEffect.current) {
        lastEffect.current = newest.id;
        const name = `clear${Math.min(Math.max(newest.rows.length, 1), 4)}` as SfxName;
        audio.sfx(name);
        audio.duck(0.8, 0.07);
      }

      if (snap.status !== lastStatus) {
        const prev = lastStatus;
        lastStatus = snap.status;
        if (snap.status === "over") {
          audio.setScene("over");
          audio.sfx("gameover");
          audio.duck(1.2, 0.05);
        } else if (snap.status === "paused") {
          audio.setScene("paused");
          audio.sfx("pause");
        } else if (snap.status === "playing") {
          audio.setScene("playing");
          audio.sfx(prev === "over" ? "start" : "ui");
        }
      }

      if (snap.level !== lastLevel) {
        if (snap.level > lastLevel) audio.sfx("levelup");
        lastLevel = snap.level;
      }

      if (snap.lockSeq !== lastLock) {
        lastLock = snap.lockSeq;
        if (snap.status === "playing") audio.sfx("lock");
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  return { state, engine };
}
