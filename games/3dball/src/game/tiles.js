import * as THREE from 'three'

export const TILE_PALETTES = [
  { light: '#ffe066', dark: '#f0a020' },
  { light: '#ff7ac0', dark: '#d81b74' },
  { light: '#7fe3ff', dark: '#1190cf' },
]

const textures = new Map()

export function getTileTexture(palette) {
  let texture = textures.get(palette.light)
  if (!texture) {
    const canvas = document.createElement('canvas')
    canvas.width = 8
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    const gradient = ctx.createLinearGradient(0, 0, 0, 128)
    gradient.addColorStop(0, palette.light)
    gradient.addColorStop(1, palette.dark)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 8, 128)
    texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    textures.set(palette.light, texture)
  }
  return texture
}

export function getTilePalette(id) {
  return TILE_PALETTES[Math.abs(id) % TILE_PALETTES.length]
}

function addRoundedRect(path, width, length, radius) {
  const halfW = width / 2
  const halfL = length / 2
  const r = Math.min(radius, Math.min(halfW, halfL))
  path.moveTo(-halfW + r, -halfL)
  path.lineTo(halfW - r, -halfL)
  path.quadraticCurveTo(halfW, -halfL, halfW, -halfL + r)
  path.lineTo(halfW, halfL - r)
  path.quadraticCurveTo(halfW, halfL, halfW - r, halfL)
  path.lineTo(-halfW + r, halfL)
  path.quadraticCurveTo(-halfW, halfL, -halfW, halfL - r)
  path.lineTo(-halfW, -halfL + r)
  path.quadraticCurveTo(-halfW, -halfL, -halfW + r, -halfL)
}

function createRoundedRectGeometry(width, length, radius) {
  const shape = new THREE.Shape()
  addRoundedRect(shape, width, length, radius)
  return new THREE.ShapeGeometry(shape, 8)
}

function createRoundedRingGeometry(width, length, radius, thickness) {
  const shape = new THREE.Shape()
  addRoundedRect(shape, width, length, radius)
  const hole = new THREE.Path()
  addRoundedRect(
    hole,
    width - thickness * 2,
    length - thickness * 2,
    Math.max(0.02, radius - thickness),
  )
  shape.holes.push(hole)
  return new THREE.ShapeGeometry(shape, 8)
}

const ringGeometries = new Map()
const glowGeometries = new Map()

export function getPlatformRingGeometry(width, length) {
  const key = `${width.toFixed(2)}_${length.toFixed(2)}`
  let geometry = ringGeometries.get(key)
  if (!geometry) {
    geometry = createRoundedRingGeometry(width, length, 0.24, 0.08)
    ringGeometries.set(key, geometry)
  }
  return geometry
}

export function getPlatformGlowGeometry(width, length) {
  const key = `${width.toFixed(2)}_${length.toFixed(2)}`
  let geometry = glowGeometries.get(key)
  if (!geometry) {
    geometry = createRoundedRectGeometry(width, length, 0.24)
    glowGeometries.set(key, geometry)
  }
  return geometry
}
