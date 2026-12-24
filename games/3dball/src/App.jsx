import { Suspense, useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import Scene from './game/Scene'
import Hud from './ui/Hud'
import Overlays from './ui/Overlays'
import { useGame } from './game/store'
import { bindInput } from './game/input'

export default function App() {
  const runId = useGame((state) => state.runId)

  useEffect(() => bindInput(), [])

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
