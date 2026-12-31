import { useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import Scene from './components/Scene'
import FruitField from './components/FruitField'
import Blade from './components/Blade'
import HUD from './components/HUD'
import { addPoint, setPressing } from './game/pointer'
import { setScene, startBgm, unlockAudio } from './game/audio'
import useGame from './game/store'

const sceneFor = (status) => (status === 'menu' ? 'menu' : status === 'playing' ? 'playing' : 'over')

export default function App() {
  useEffect(() => {
    const onDown = () => {
      unlockAudio()
      setPressing(true)
    }
    const onUp = () => setPressing(false)
    const onMove = (e) => addPoint(e.clientX, e.clientY, e.pointerType)

    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('pointerleave', onUp)
    window.addEventListener('pointermove', onMove)

    // 背景音乐随游戏状态切换，首次触摸 / 按键时解锁音频
    setScene(sceneFor(useGame.getState().status))
    startBgm()
    const unsubscribe = useGame.subscribe((state, prev) => {
      if (state.status !== prev.status) setScene(sceneFor(state.status))
    })
    const unlock = () => unlockAudio()
    window.addEventListener('keydown', unlock)

    return () => {
      unsubscribe()
      window.removeEventListener('keydown', unlock)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('pointerleave', onUp)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  return (
    <div className="game">
      <Canvas
        className="scene"
        camera={{ position: [0, 2, 15], fov: 50, near: 0.1, far: 100 }}
        gl={{ antialias: true, alpha: true }}
        dpr={[1, 2]}
      >
        <Scene />
        <FruitField />
      </Canvas>
      <Blade />
      <HUD />
    </div>
  )
}
