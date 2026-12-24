import * as THREE from 'three'

const SIZE = 512
const TAU = Math.PI * 2

const skinCache = new Map()
const bumpCache = new Map()
const fleshCache = new Map()

let noiseTile = null

function rand(a, b) {
  return a + Math.random() * (b - a)
}

function makeCanvas() {
  const c = document.createElement('canvas')
  c.width = SIZE
  c.height = SIZE
  return c
}

function getNoiseTile() {
  if (noiseTile) return noiseTile
  const c = document.createElement('canvas')
  c.width = 160
  c.height = 160
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(160, 160)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const v = rand(112, 200)
    d[i] = v
    d[i + 1] = v
    d[i + 2] = v
    d[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  noiseTile = c
  return c
}

// 叠一层细颗粒，避免纯色塑料感
function grain(ctx, alpha) {
  const tile = getNoiseTile()
  ctx.save()
  ctx.globalCompositeOperation = 'overlay'
  ctx.globalAlpha = alpha
  for (let y = 0; y < SIZE; y += tile.height) {
    for (let x = 0; x < SIZE; x += tile.width) ctx.drawImage(tile, x, y)
  }
  ctx.restore()
}

function dot(ctx, x, y, r, color, alpha = 1) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
  ctx.globalAlpha = 1
}

function seed(ctx, x, y, w, h, angle, color) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(0, 0, w, h, 0, 0, TAU)
  ctx.fill()
  ctx.restore()
}

function wedges(ctx, c, r, count, gap, inner, outer) {
  for (let i = 0; i < count; i += 1) {
    const a0 = (i / count) * TAU + gap
    const a1 = ((i + 1) / count) * TAU - gap
    const g = ctx.createRadialGradient(c, c, r * 0.04, c, c, r)
    g.addColorStop(0, inner)
    g.addColorStop(1, outer)
    ctx.beginPath()
    ctx.moveTo(c, c)
    ctx.arc(c, c, r, a0, a1)
    ctx.closePath()
    ctx.fillStyle = g
    ctx.fill()
  }
}

// ---------- 表皮 ----------

function watermelonSkin(ctx) {
  ctx.fillStyle = '#2f7a35'
  ctx.fillRect(0, 0, SIZE, SIZE)
  const bands = 9
  for (let i = 0; i < bands; i += 1) {
    const x = (i + 0.5) * (SIZE / bands)
    ctx.strokeStyle = i % 2 === 0 ? '#1b5524' : '#57a34a'
    ctx.lineWidth = SIZE * rand(0.05, 0.08)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x, -24)
    for (let y = 0; y <= SIZE + 24; y += SIZE / 10) {
      ctx.lineTo(x + Math.sin(y * 0.019 + i * 1.7) * SIZE * 0.022, y)
    }
    ctx.stroke()
  }
  for (let i = 0; i < 90; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(6, 22), '#245f2b', 0.18)
  }
  grain(ctx, 0.22)
}

function orangeSkin(ctx) {
  ctx.fillStyle = '#e8791f'
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (let i = 0; i < 700; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(14, 40), '#f79a3c', 0.15)
  }
  for (let i = 0; i < 4200; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(0.8, 2.6), '#c25c11', 0.32)
  }
  for (let i = 0; i < 1600; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(0.8, 2.2), '#ffb260', 0.3)
  }
  grain(ctx, 0.24)
}

function appleSkin(ctx) {
  ctx.fillStyle = '#b8202c'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.lineWidth = 2
  for (let i = 0; i < 260; i += 1) {
    const x = rand(0, SIZE)
    ctx.strokeStyle = Math.random() < 0.5 ? '#8e1420' : '#e2434a'
    ctx.globalAlpha = 0.22
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + rand(-8, 8), SIZE)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  for (let i = 0; i < 900; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(0.6, 1.7), '#f3d9a2', 0.45)
  }
  for (let i = 0; i < 60; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(10, 26), '#7c0f1c', 0.16)
  }
  grain(ctx, 0.2)
}

function lemonSkin(ctx) {
  ctx.fillStyle = '#f0cb24'
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (let i = 0; i < 500; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(12, 34), '#ffe86b', 0.16)
  }
  for (let i = 0; i < 3600; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(0.8, 2.4), '#c8a414', 0.3)
  }
  for (let i = 0; i < 280; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(3, 8), '#a8bf3a', 0.12)
  }
  grain(ctx, 0.26)
}

function kiwiSkin(ctx) {
  ctx.fillStyle = '#7b5a33'
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (let i = 0; i < 5200; i += 1) {
    const x = rand(0, SIZE)
    const y = rand(0, SIZE)
    ctx.strokeStyle = Math.random() < 0.5 ? '#5c4224' : '#a07c4d'
    ctx.globalAlpha = 0.45
    ctx.lineWidth = rand(0.6, 1.8)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + rand(-4, 4), y + rand(4, 12))
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  for (let i = 0; i < 120; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(6, 16), '#4a3419', 0.2)
  }
  grain(ctx, 0.3)
}

function pearSkin(ctx) {
  ctx.fillStyle = '#a8c552'
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (let i = 0; i < 400; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(10, 30), '#c2d872', 0.16)
  }
  for (let i = 0; i < 3200; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(0.6, 2), '#7d9a35', 0.3)
  }
  for (let i = 0; i < 700; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(0.6, 1.8), '#e8f0b0', 0.3)
  }
  grain(ctx, 0.22)
}

function plumSkin(ctx) {
  ctx.fillStyle = '#5c2f6b'
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (let i = 0; i < 260; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(20, 62), '#8b5a9c', 0.14)
  }
  for (let i = 0; i < 2600; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(0.6, 2.2), '#3f1d4c', 0.26)
  }
  for (let i = 0; i < 400; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(2, 7), '#d5c4e0', 0.1)
  }
  grain(ctx, 0.2)
}

function peachSkin(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, SIZE)
  g.addColorStop(0, '#df7440')
  g.addColorStop(0.5, '#f2a871')
  g.addColorStop(1, '#e0693a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (let i = 0; i < 340; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(18, 54), '#d24f28', 0.12)
  }
  for (let i = 0; i < 4200; i += 1) {
    const x = rand(0, SIZE)
    const y = rand(0, SIZE)
    ctx.strokeStyle = '#ffd0a8'
    ctx.globalAlpha = 0.16
    ctx.lineWidth = rand(0.6, 1.4)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + rand(-3, 3), y + rand(3, 8))
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  grain(ctx, 0.2)
}

// ---------- 剖面 ----------

function watermelonFlesh(ctx) {
  const c = SIZE / 2
  const R = SIZE / 2
  ctx.fillStyle = '#2f7a35'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.fillStyle = '#eef3d6'
  ctx.beginPath()
  ctx.arc(c, c, R * 0.93, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#ea4053'
  ctx.beginPath()
  ctx.arc(c, c, R * 0.86, 0, TAU)
  ctx.fill()
  for (let i = 0; i < 260; i += 1) {
    dot(ctx, rand(0, SIZE), rand(0, SIZE), rand(4, 14), '#ff6a78', 0.16)
  }
  for (let i = 0; i < 68; i += 1) {
    const a = rand(0, TAU)
    const r = rand(R * 0.22, R * 0.8)
    seed(
      ctx,
      c + Math.cos(a) * r,
      c + Math.sin(a) * r,
      rand(4, 6),
      rand(8, 11),
      a + Math.PI / 2 + rand(-0.35, 0.35),
      '#20130f'
    )
  }
  grain(ctx, 0.16)
}

function orangeFlesh(ctx) {
  const c = SIZE / 2
  const R = SIZE / 2
  ctx.fillStyle = '#f2a233'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.fillStyle = '#f9f4e0'
  ctx.beginPath()
  ctx.arc(c, c, R * 0.95, 0, TAU)
  ctx.fill()
  wedges(ctx, c, R * 0.89, 10, 0.028, '#ffc766', '#ff9a1c')
  for (let i = 0; i < 1400; i += 1) {
    const a = rand(0, TAU)
    const r = rand(R * 0.08, R * 0.84)
    dot(ctx, c + Math.cos(a) * r, c + Math.sin(a) * r, rand(1, 3), '#ffdca0', 0.16)
  }
  ctx.fillStyle = '#f9f4e0'
  ctx.beginPath()
  ctx.arc(c, c, R * 0.05, 0, TAU)
  ctx.fill()
  grain(ctx, 0.14)
}

function lemonFlesh(ctx) {
  const c = SIZE / 2
  const R = SIZE / 2
  ctx.fillStyle = '#f0cb24'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.fillStyle = '#fdf8de'
  ctx.beginPath()
  ctx.arc(c, c, R * 0.95, 0, TAU)
  ctx.fill()
  wedges(ctx, c, R * 0.88, 9, 0.03, '#fff0a0', '#f7d433')
  for (let i = 0; i < 1200; i += 1) {
    const a = rand(0, TAU)
    const r = rand(R * 0.08, R * 0.83)
    dot(ctx, c + Math.cos(a) * r, c + Math.sin(a) * r, rand(0.8, 2.4), '#fffbc8', 0.18)
  }
  ctx.fillStyle = '#fdf8de'
  ctx.beginPath()
  ctx.arc(c, c, R * 0.05, 0, TAU)
  ctx.fill()
  grain(ctx, 0.12)
}

function appleFlesh(ctx) {
  const c = SIZE / 2
  const R = SIZE / 2
  ctx.fillStyle = '#b8202c'
  ctx.fillRect(0, 0, SIZE, SIZE)
  const g = ctx.createRadialGradient(c, c, R * 0.1, c, c, R * 0.94)
  g.addColorStop(0, '#fbf6e2')
  g.addColorStop(1, '#f0e6bf')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(c, c, R * 0.94, 0, TAU)
  ctx.fill()
  for (let i = 0; i < 520; i += 1) {
    const a = rand(0, TAU)
    const r = rand(R * 0.2, R * 0.9)
    dot(ctx, c + Math.cos(a) * r, c + Math.sin(a) * r, rand(2, 7), '#e6d8a8', 0.2)
  }
  ctx.strokeStyle = '#dfd0a0'
  ctx.lineWidth = 2
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * TAU - 1.2
    ctx.beginPath()
    ctx.moveTo(c + Math.cos(a) * R * 0.1, c + Math.sin(a) * R * 0.1)
    ctx.quadraticCurveTo(
      c + Math.cos(a + 0.4) * R * 0.24,
      c + Math.sin(a + 0.4) * R * 0.24,
      c + Math.cos(a + 0.55) * R * 0.34,
      c + Math.sin(a + 0.55) * R * 0.34
    )
    ctx.stroke()
  }
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * TAU
    seed(ctx, c + Math.cos(a) * R * 0.2, c + Math.sin(a) * R * 0.2, 4, 8, a, '#4a2c16')
  }
  grain(ctx, 0.1)
}

function kiwiFlesh(ctx) {
  const c = SIZE / 2
  const R = SIZE / 2
  ctx.fillStyle = '#7b5a33'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.fillStyle = '#93c93f'
  ctx.beginPath()
  ctx.arc(c, c, R * 0.93, 0, TAU)
  ctx.fill()
  const g = ctx.createRadialGradient(c, c, R * 0.05, c, c, R * 0.93)
  g.addColorStop(0, '#e2efac')
  g.addColorStop(0.35, '#a8d64c')
  g.addColorStop(1, '#7fb832')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(c, c, R * 0.9, 0, TAU)
  ctx.fill()
  ctx.lineWidth = 1
  for (let i = 0; i < 420; i += 1) {
    const a = rand(0, TAU)
    const r0 = rand(R * 0.12, R * 0.3)
    const r1 = r0 + rand(R * 0.2, R * 0.55)
    ctx.strokeStyle = '#e8f4bc'
    ctx.globalAlpha = 0.25
    ctx.beginPath()
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0)
    ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  ctx.fillStyle = '#f4f8dd'
  ctx.beginPath()
  ctx.arc(c, c, R * 0.13, 0, TAU)
  ctx.fill()
  for (let i = 0; i < 26; i += 1) {
    const a = (i / 26) * TAU + rand(-0.05, 0.05)
    const r = R * rand(0.42, 0.5)
    seed(ctx, c + Math.cos(a) * r, c + Math.sin(a) * r, 2.6, 5, a + Math.PI / 2, '#1a1510')
  }
  grain(ctx, 0.14)
}

function pearFlesh(ctx) {
  const c = SIZE / 2
  const R = SIZE / 2
  ctx.fillStyle = '#a8c552'
  ctx.fillRect(0, 0, SIZE, SIZE)
  const g = ctx.createRadialGradient(c, c, R * 0.1, c, c, R * 0.93)
  g.addColorStop(0, '#fbf8e6')
  g.addColorStop(1, '#f1ecc9')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(c, c, R * 0.93, 0, TAU)
  ctx.fill()
  for (let i = 0; i < 600; i += 1) {
    const a = rand(0, TAU)
    const r = rand(R * 0.15, R * 0.9)
    dot(ctx, c + Math.cos(a) * r, c + Math.sin(a) * r, rand(1, 4), '#e4dcb0', 0.24)
  }
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * TAU + 0.4
    seed(ctx, c + Math.cos(a) * R * 0.17, c + Math.sin(a) * R * 0.17, 3.5, 7, a, '#4d331a')
  }
  grain(ctx, 0.1)
}

function plumFlesh(ctx) {
  const c = SIZE / 2
  const R = SIZE / 2
  ctx.fillStyle = '#5c2f6b'
  ctx.fillRect(0, 0, SIZE, SIZE)
  const g = ctx.createRadialGradient(c, c, R * 0.2, c, c, R * 0.94)
  g.addColorStop(0, '#f6b07a')
  g.addColorStop(0.45, '#ef8a76')
  g.addColorStop(1, '#e05c6e')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(c, c, R * 0.94, 0, TAU)
  ctx.fill()
  for (let i = 0; i < 700; i += 1) {
    const a = rand(0, TAU)
    const r = rand(R * 0.25, R * 0.9)
    dot(ctx, c + Math.cos(a) * r, c + Math.sin(a) * r, rand(2, 6), '#ffc9a0', 0.16)
  }
  const pit = ctx.createRadialGradient(c - R * 0.05, c - R * 0.05, R * 0.02, c, c, R * 0.24)
  pit.addColorStop(0, '#a9754a')
  pit.addColorStop(1, '#7c4f2e')
  ctx.fillStyle = pit
  ctx.beginPath()
  ctx.ellipse(c, c, R * 0.24, R * 0.2, 0.3, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = '#6a4227'
  ctx.lineWidth = 2
  for (let i = 0; i < 12; i += 1) {
    const a = rand(0, TAU)
    ctx.beginPath()
    ctx.moveTo(c, c)
    ctx.lineTo(c + Math.cos(a) * R * rand(0.1, 0.22), c + Math.sin(a) * R * rand(0.1, 0.18))
    ctx.stroke()
  }
  grain(ctx, 0.12)
}

function peachFlesh(ctx) {
  const c = SIZE / 2
  const R = SIZE / 2
  ctx.fillStyle = '#df7440'
  ctx.fillRect(0, 0, SIZE, SIZE)
  const g = ctx.createRadialGradient(c, c, R * 0.1, c, c, R * 0.94)
  g.addColorStop(0, '#ffd79a')
  g.addColorStop(0.55, '#ffb15a')
  g.addColorStop(1, '#f58025')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(c, c, R * 0.94, 0, TAU)
  ctx.fill()
  ctx.lineWidth = 4
  for (let i = 0; i < 90; i += 1) {
    const a = rand(0, TAU)
    const r0 = rand(R * 0.14, R * 0.55)
    ctx.strokeStyle = '#e8471f'
    ctx.globalAlpha = 0.14
    ctx.beginPath()
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0)
    ctx.lineTo(c + Math.cos(a) * (r0 + rand(R * 0.1, R * 0.3)), c + Math.sin(a) * (r0 + rand(R * 0.1, R * 0.3)))
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  const pit = ctx.createRadialGradient(c, c, R * 0.02, c, c, R * 0.22)
  pit.addColorStop(0, '#8c5c34')
  pit.addColorStop(1, '#6b4223')
  ctx.fillStyle = pit
  ctx.beginPath()
  ctx.arc(c, c, R * 0.2, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = '#5a3619'
  ctx.lineWidth = 2
  for (let i = 0; i < 18; i += 1) {
    const a = rand(0, TAU)
    ctx.beginPath()
    ctx.moveTo(c, c)
    ctx.lineTo(c + Math.cos(a) * R * rand(0.08, 0.19), c + Math.sin(a) * R * rand(0.08, 0.19))
    ctx.stroke()
  }
  grain(ctx, 0.1)
}

const SKIN_PAINTERS = {
  watermelon: watermelonSkin,
  orange: orangeSkin,
  apple: appleSkin,
  lemon: lemonSkin,
  kiwi: kiwiSkin,
  pear: pearSkin,
  plum: plumSkin,
  peach: peachSkin,
}

const FLESH_PAINTERS = {
  watermelon: watermelonFlesh,
  orange: orangeFlesh,
  apple: appleFlesh,
  lemon: lemonFlesh,
  kiwi: kiwiFlesh,
  pear: pearFlesh,
  plum: plumFlesh,
  peach: peachFlesh,
}

export function getSkinTexture(type) {
  const key = type.pattern
  if (skinCache.has(key)) return skinCache.get(key)
  const c = makeCanvas()
  const ctx = c.getContext('2d')
  const paint = SKIN_PAINTERS[key]
  if (paint) paint(ctx)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.anisotropy = 4
  skinCache.set(key, tex)
  return tex
}

export function getSkinBump(type) {
  const key = type.pattern
  if (bumpCache.has(key)) return bumpCache.get(key)
  const c = makeCanvas()
  const ctx = c.getContext('2d')
  ctx.filter = 'grayscale(1) contrast(1.3)'
  ctx.drawImage(getSkinTexture(type).image, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.anisotropy = 4
  bumpCache.set(key, tex)
  return tex
}

export function getFleshTexture(type) {
  const key = type.pattern
  if (fleshCache.has(key)) return fleshCache.get(key)
  const c = makeCanvas()
  const ctx = c.getContext('2d')
  const paint = FLESH_PAINTERS[key]
  if (paint) paint(ctx)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  fleshCache.set(key, tex)
  return tex
}
