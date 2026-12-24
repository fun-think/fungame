import { useEffect, useRef } from 'react'
import { getTrail } from '../game/pointer'

const LIFE = 170
const MAX_WIDTH = 13

export default function Blade() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    let raf = 0
    let dpr = 1

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(window.innerWidth * dpr)
      canvas.height = Math.floor(window.innerHeight * dpr)
      canvas.style.width = `${window.innerWidth}px`
      canvas.style.height = `${window.innerHeight}px`
    }
    resize()
    window.addEventListener('resize', resize)

    const loop = () => {
      raf = requestAnimationFrame(loop)
      const now = performance.now()
      const pts = getTrail()
      while (pts.length && now - pts[0].t > LIFE) pts.shift()

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
      if (pts.length < 2) return

      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      for (let i = 1; i < pts.length; i += 1) {
        const a = pts[i - 1]
        const b = pts[i]
        const age = Math.max(0, 1 - (now - b.t) / LIFE)
        const k = i / pts.length
        const width = (1.5 + MAX_WIDTH * k * k) * age
        if (width < 0.4) continue

        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)

        ctx.strokeStyle = `rgba(120, 232, 255, ${0.3 * age * k})`
        ctx.lineWidth = width * 2.1
        ctx.stroke()

        ctx.strokeStyle = `rgba(255, 255, 255, ${0.9 * age * k})`
        ctx.lineWidth = width * 0.75
        ctx.stroke()
      }
    }

    loop()

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return <canvas ref={canvasRef} className="blade" />
}
