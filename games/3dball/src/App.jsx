import { Suspense, useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { installTouchControls } from '@fungame/game-sdk'
import Scene from './game/Scene'
import Hud from './ui/Hud'
import Overlays from './ui/Overlays'
import { audio } from './game/audio'
import { PHASE, useGame } from './game/store'
import { bindInput } from './game/input'
import { useT } from './game/i18n'

export default function App() {
  const runId = useGame((state) => state.runId)
  const { locale, t } = useT()

  useEffect(() => bindInput(), [])

  // 背景音乐随阶段切换，首次按键 / 触摸时解锁音频
  useEffect(() => {
    const sceneFor = (phase) => {
      if (phase === PHASE.PLAYING) return 'playing'
      if (phase === PHASE.GAMEOVER) return 'over'
      return 'menu'
    }
    audio.setScene(sceneFor(useGame.getState().phase))
    audio.startBgm()
    const unsubscribe = useGame.subscribe((state, prev) => {
      if (state.phase === prev.phase) return
      audio.setScene(sceneFor(state.phase))
      if (state.phase === PHASE.PLAYING) audio.sfx('start')
      else if (state.phase === PHASE.GAMEOVER) {
        audio.sfx('gameover')
        audio.duck(1.2, 0.06)
      }
    })
    const unlock = () => audio.unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      unsubscribe()
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  // 触屏设备：左侧摇杆滚动，右侧跳跃 / 加速（文案随语言切换重建）
  useEffect(() => {
    const touch = installTouchControls({
      joystick: { keys: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' } },
      buttons: [
        { label: t('touch.boost'), key: 'ShiftLeft', primary: true },
        { label: t('touch.jump'), key: 'Space', size: 'lg', primary: true },
      ],
      hint: t('touch.hint'),
    })
    return () => touch?.destroy()
  }, [locale, t])

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: true }}
        camera={{ fov: 55, near: 0.1, far: 300, position: [0, 5.5, 5] }}
      >
        <Suspense fallback={null}>
          <Scene key={runId} />
        </Suspense>
        <EffectComposer>
          <Bloom luminanceThreshold={1} intensity={0.9} mipmapBlur />
        </EffectComposer>
      </Canvas>
      <Hud />
      <Overlays />
    </div>
  )
}
