import { Suspense, useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { installTouchControls } from '@fungame/game-sdk'
import Scene from './game/Scene'
import Hud from './ui/Hud'
import Overlays from './ui/Overlays'
import { useGame } from './game/store'
import { bindInput } from './game/input'
import { useT } from './game/i18n'

export default function App() {
  const runId = useGame((state) => state.runId)
  const { locale, t } = useT()

  useEffect(() => bindInput(), [])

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
