import { PHASE, useGame } from '../game/store'
import { releaseInput } from '../game/input'

export default function Overlays() {
  const phase = useGame((state) => state.phase)
  const coins = useGame((state) => state.coins)
  const elapsed = useGame((state) => state.elapsed)
  const restart = useGame((state) => state.restart)

  if (phase === PHASE.INIT) {
    return (
      <div className="overlay">
        <div className="loading">资源加载中...</div>
      </div>
    )
  }

  if (phase === PHASE.READY) {
    return <div className="hint">W/A/S/D 或摇杆开始 · Space/A 跳跃 · Shift/RT 加速</div>
  }

  if (phase === PHASE.PLAYING) return null

  return (
    <div className="overlay">
      <div className="panel">
        <h2>挑战失败</h2>
        <p className="panel-sub">小球跌入了平台间隙</p>
        <div className="panel-row">
          <span>用时</span>
          <strong>{elapsed.toFixed(2)}s</strong>
        </div>
        <div className="panel-row">
          <span>金币</span>
          <strong>{coins}</strong>
        </div>
        <button
          type="button"
          className="restart"
          onClick={() => {
            releaseInput()
            restart()
          }}
        >
          重新开始
        </button>
      </div>
    </div>
  )
}
