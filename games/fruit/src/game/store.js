import { create } from 'zustand'

const BEST_KEY = 'fruit-slice-best-v1'

function loadBest() {
  try {
    return Number(window.localStorage.getItem(BEST_KEY)) || 0
  } catch {
    return 0
  }
}

function persistBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value))
  } catch {
    // 本地存储不可用时忽略
  }
}

const useGame = create((set) => ({
  status: 'menu',
  score: 0,
  best: loadBest(),
  lives: 3,
  combo: 0,
  comboKey: 0,
  lastSlice: 0,
  roundId: 0,
  reason: '',

  start: () =>
    set((s) => ({
      status: 'playing',
      score: 0,
      lives: 3,
      combo: 0,
      comboKey: 0,
      lastSlice: 0,
      reason: '',
      roundId: s.roundId + 1,
    })),

  slice: (points) =>
    set((s) => {
      if (s.status !== 'playing') return s
      const now = performance.now()
      const combo = s.lastSlice > 0 && now - s.lastSlice < 900 ? s.combo + 1 : 1
      const bonus = combo > 1 ? combo - 1 : 0
      const score = s.score + points + bonus
      return {
        score,
        best: Math.max(s.best, score),
        combo,
        comboKey: combo > 1 ? s.comboKey + 1 : s.comboKey,
        lastSlice: now,
      }
    }),

  miss: () =>
    set((s) => {
      if (s.status !== 'playing') return s
      const lives = Math.max(0, s.lives - 1)
      if (lives === 0) {
        persistBest(s.best)
        return { lives, status: 'over', reason: 'miss', combo: 0, lastSlice: 0 }
      }
      return { lives, combo: 0, lastSlice: 0 }
    }),

  boom: () =>
    set((s) => {
      if (s.status !== 'playing') return s
      persistBest(s.best)
      return { status: 'over', reason: 'bomb', combo: 0, lives: 0 }
    }),
}))

export default useGame
