import { PHASE, useGame } from '../game/store'
import { audio } from '../game/audio'
import { releaseInput } from '../game/input'
import { useT } from '../game/i18n'

export default function Overlays() {
  const { t } = useT()
  const phase = useGame((state) => state.phase)
  const coins = useGame((state) => state.coins)
  const elapsed = useGame((state) => state.elapsed)
  const restart = useGame((state) => state.restart)

  if (phase === PHASE.INIT) {
    return (
      <div className="overlay">
        <div className="loading">{t('loading')}</div>
      </div>
    )
  }

  if (phase === PHASE.READY) {
    return (
      <>
        <div className="brand">
          <h1>{t('brand.title')}</h1>
          <p>{t('brand.subtitle')}</p>
        </div>
        <div className="hint">{t('ready.hint')}</div>
      </>
    )
  }

  if (phase === PHASE.PLAYING) return null

  return (
    <div className="overlay">
      <div className="panel">
        <h2>{t('over.title')}</h2>
        <p className="panel-sub">{t('over.subtitle')}</p>
        <div className="panel-row">
          <span>{t('over.time')}</span>
          <strong>{elapsed.toFixed(2)}s</strong>
        </div>
        <div className="panel-row">
          <span>{t('over.coins')}</span>
          <strong>{coins}</strong>
        </div>
        <button
          type="button"
          className="restart"
          onClick={() => {
            audio.sfx('ui')
            releaseInput()
            restart()
          }}
        >
          {t('over.restart')}
        </button>
      </div>
    </div>
  )
}
