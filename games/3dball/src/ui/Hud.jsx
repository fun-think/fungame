import { useGame } from '../game/store'
import { useT } from '../game/i18n'

function formatTime(value) {
  return value.toFixed(2).padStart(5, '0')
}

export default function Hud() {
  const { t } = useT()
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
          {t('hud.coins')}: <span key={coins} className="coin-count">{coins}</span>
        </div>
      </div>
      <div className="hud-right">{t('hud.time')}: {formatTime(elapsed)}s</div>
    </div>
  )
}
