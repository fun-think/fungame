import { create } from 'zustand'

export const PHASE = {
  INIT: 'INIT',
  READY: 'READY',
  PLAYING: 'PLAYING',
  GAMEOVER: 'GAMEOVER',
}

export const useGame = create((set, get) => ({
  phase: PHASE.INIT,
  runId: 0,
  coins: 0,
  elapsed: 0,
  fps: 60,
  drawCalls: 0,

  setPhase: (phase) => set({ phase }),
  start: () => {
    if (get().phase === PHASE.READY) set({ phase: PHASE.PLAYING, elapsed: 0 })
  },
  addCoin: () => set((state) => ({ coins: state.coins + 1 })),
  addElapsed: (dt) => set((state) => ({ elapsed: state.elapsed + dt })),
  setPerf: (fps, drawCalls) => set({ fps, drawCalls }),
  gameOver: () => {
    if (get().phase === PHASE.PLAYING) set({ phase: PHASE.GAMEOVER })
  },
  restart: () =>
    set((state) => ({
      phase: PHASE.READY,
      runId: state.runId + 1,
      coins: 0,
      elapsed: 0,
    })),
}))
