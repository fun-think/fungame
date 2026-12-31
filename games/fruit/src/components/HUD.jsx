import useGame from '../game/store'
import { useT } from '../game/i18n'
import { playUi } from '../game/audio'

export default function HUD() {
  const { locale, t } = useT()
  const status = useGame((s) => s.status)
  const score = useGame((s) => s.score)
  const best = useGame((s) => s.best)
  const lives = useGame((s) => s.lives)
  const combo = useGame((s) => s.combo)
  const comboKey = useGame((s) => s.comboKey)
  const reason = useGame((s) => s.reason)
  const start = useGame((s) => s.start)

  return (
    <div className="hud">
      <div className="topbar">
        <div className="score-block">
          <span className="label">{t('hud.score')}</span>
          <span className="score">{score}</span>
        </div>
        <div className="lives">
          {[0, 1, 2].map((i) => (
            <span key={i} className={i < lives ? 'life' : 'life lost'} />
          ))}
        </div>
        <div className="best-block">
          <span className="label">{t('hud.best')}</span>
          <span className="best">{best}</span>
        </div>
      </div>

      {combo > 1 && status === 'playing' && (
        <div className="combo" key={comboKey}>
          {t('hud.combo', { combo })}
        </div>
      )}

      {status === 'menu' && (
        <div className="overlay">
          <div className="panel">
            <h1 className={`title${locale === 'en' ? ' title-en' : ''}`}>{t('brand.title')}</h1>
            <p className="subtitle">{t('brand.subtitle')}</p>
            <p className="tip">{t('menu.tipSlice')}</p>
            <p className="tip">{t('menu.tipBomb')}</p>
            <button
              className="btn"
              onClick={() => {
                playUi()
                start()
              }}
            >
              {t('menu.start')}
            </button>
          </div>
        </div>
      )}

      {status === 'over' && (
        <>
          {reason === 'bomb' && <div className="flash" />}
          <div className="overlay">
            <div className="panel">
              <h2 className="over-title">{reason === 'bomb' ? t('over.bomb') : t('over.miss')}</h2>
              <p className="final-score">{score}</p>
              <p className="tip">{t('over.best', { best })}</p>
              <button
                className="btn"
                onClick={() => {
                  playUi()
                  start()
                }}
              >
                {t('over.retry')}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
