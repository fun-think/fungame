const trail = []
const MAX_POINTS = 48
const SLICE_WINDOW = 90

let pressing = false

export function setPressing(value) {
  pressing = value
}

export function getTrail() {
  return trail
}

export function addPoint(x, y, pointerType) {
  if (pointerType !== 'mouse' && !pressing) return
  const now = performance.now()
  const last = trail[trail.length - 1]
  if (last && Math.hypot(x - last.x, y - last.y) < 1.5) {
    last.t = now
    return
  }
  trail.push({ x, y, t: now })
  if (trail.length > MAX_POINTS) trail.splice(0, trail.length - MAX_POINTS)
}

function closestOnSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  let t = lenSq > 0 ? ((px - x1) * dx + (py - y1) * dy) / lenSq : 0
  t = Math.max(0, Math.min(1, t))
  const cx = x1 + dx * t
  const cy = y1 + dy * t
  return { dist: Math.hypot(px - cx, py - cy), x: cx, y: cy }
}

export function checkSlice(x, y, radius) {
  const now = performance.now()
  for (let i = trail.length - 1; i > 0; i--) {
    const b = trail[i]
    if (now - b.t > SLICE_WINDOW) break
    const a = trail[i - 1]
    const hit = closestOnSegment(x, y, a.x, a.y, b.x, b.y)
    if (hit.dist <= radius) {
      return { angle: Math.atan2(b.y - a.y, b.x - a.x), x: hit.x, y: hit.y }
    }
  }
  return null
}
