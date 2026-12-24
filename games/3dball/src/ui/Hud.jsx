import { useGame } from '../game/store'

function formatTime(value) {
  return value.toFixed(2).padStart(5, '0')
}

export default function Hud() {
  const coins = useGame((state) => state.coins)
  const elapsed = useGame((state) => state.elapsed)
  const fps = useGame((state) => state.fps)
  const drawCalls = useGame((state) => state.drawCalls)

  return (
    <div className="hud">
      <div className="hud-left">
        <div className="hud-perf">
          FPS: {fps} | DC: {drawCalls}
        </div>
        <div className="hud-coins">
          Coins: <span key={coins} className="coin-count">{coins}</span>
        </div>
      </div>
      <div className="hud-right">Time: {formatTime(elapsed)}s</div>
    </div>
  )
}
