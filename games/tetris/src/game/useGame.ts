import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { attachTetrisBridge } from "../fungame";
import { TetrisEngine } from "./engine";
import { playLineClear } from "./audio";

export function useGame() {
  const [engine] = useState(() => {
    const instance = new TetrisEngine();
    instance.start();
    attachTetrisBridge(instance);
    return instance;
  });

  const state = useSyncExternalStore(engine.subscribe, engine.getSnapshot);
  const lastEffect = useRef(0);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(now - last, 120);
      last = now;
      engine.tick(dt);
      const effects = engine.getSnapshot().effects;
      const newest = effects[effects.length - 1];
      if (newest && newest.id !== lastEffect.current) {
        lastEffect.current = newest.id;
        playLineClear(newest.rows.length);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  return { state, engine };
}
