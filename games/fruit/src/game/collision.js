const bodies = new Set()

export function registerFruitBody(body) {
  bodies.add(body)
  return () => bodies.delete(body)
}

function collide(a, b) {
  const dx = b.pos.x - a.pos.x
  const dy = b.pos.y - a.pos.y
  const minDist = a.radius + b.radius
  const distSq = dx * dx + dy * dy
  if (distSq >= minDist * minDist) return

  let dist = Math.sqrt(distSq)
  let nx = 1
  let ny = 0
  if (dist > 0.0001) {
    nx = dx / dist
    ny = dy / dist
  } else {
    dist = 0.0001
  }

  // 沿屏幕平面分离位置，避免水果互相穿模
  const overlap = (minDist - dist) * 0.5
  a.pos.x -= nx * overlap
  a.pos.y -= ny * overlap
  b.pos.x += nx * overlap
  b.pos.y += ny * overlap

  // 等质量弹性碰撞，交换法线方向的速度分量
  const vn = (b.vel.x - a.vel.x) * nx + (b.vel.y - a.vel.y) * ny
  if (vn >= 0) return

  const impulse = -1.85 * vn * 0.5
  a.vel.x -= nx * impulse
  a.vel.y -= ny * impulse
  b.vel.x += nx * impulse
  b.vel.y += ny * impulse
}

export function resolveFruitCollisions() {
  const list = []
  for (const body of bodies) {
    if (!body.dead) list.push(body)
  }

  for (let i = 0; i < list.length; i += 1) {
    const a = list[i]
    for (let j = i + 1; j < list.length; j += 1) {
      collide(a, list[j])
    }
    if (a.apply) a.apply()
  }
}
