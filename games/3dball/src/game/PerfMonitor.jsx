import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGame } from './store'

export default function PerfMonitor() {
  const gl = useThree((state) => state.gl)
  const frames = useRef(0)
  const last = useRef(performance.now())

  useFrame(() => {
    frames.current += 1
    const now = performance.now()
    const span = now - last.current
    if (span < 500) return
    const fps = Math.round((frames.current * 1000) / span)
    useGame.getState().setPerf(fps, gl.info.render.calls)
    frames.current = 0
    last.current = now
  })

  return null
}
