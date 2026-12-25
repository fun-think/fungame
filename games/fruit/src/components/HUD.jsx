import useGame from '../game/store'

export default function HUD() {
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
          <span className="label">SCORE</span>
          <span className="score">{score}</span>
        </div>
        <div className="lives">
          {[0, 1, 2].map((i) => (
            <span key={i} className={i < lives ? 'life' : 'life lost'} />
          ))}
        </div>
        <div className="best-block">
          <span className="label">BEST</span>
          <span className="best">{best}</span>
        </div>
      </div>

      {combo > 1 && status === 'playing' && (
        <div className="combo" key={comboKey}>
          连击 x{combo}
        </div>
      )}

      {status === 'menu' && (
        <div className="overlay">
          <div className="panel">
            <p className="subtitle">FRUIT SLICE</p>
            <h1 className="title">水果切切乐</h1>
            <p className="tip">滑动鼠标或手指切开水果，连续切割可获得连击加分</p>
            <p className="tip">每一个炸弹都会结束游戏，别忘了躲开它</p>
            <button className="btn" onClick={start}>
              开始游戏
            </button>
          </div>
        </div>
      )}

      {status === 'over' && (
        <>
          {reason === 'bomb' && <div className="flash" />}
          <div className="overlay">
            <div className="panel">
              <h2 className="over-title">{reason === 'bomb' ? '炸弹爆炸了' : '水果溜走了'}</h2>
              <p className="final-score">{score}</p>
              <p className="tip">最高分 {best}</p>
              <button className="btn" onClick={start}>
                再来一局
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
