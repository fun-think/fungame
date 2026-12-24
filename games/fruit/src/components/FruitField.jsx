import { useCallback, useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import useGame from '../game/store'
import { BOMB_TYPE, FRUIT_TYPES, GRAVITY, SPAWN_Y } from '../game/config'
import { playMiss } from '../game/audio'
import { resolveFruitCollisions } from '../game/collision'
import Fruit from './Fruit'
import Half from './Half'
import Burst from './Burst'

let uid = 0

export default function FruitField() {
  const status = useGame((s) => s.status)
  const roundId = useGame((s) => s.roundId)
  const { viewport } = useThree()
  const [fruits, setFruits] = useState([])
  const [halves, setHalves] = useState([])
  const [bursts, setBursts] = useState([])
  const timer = useRef(0.7)
  const elapsed = useRef(0)

  useEffect(() => {
    setFruits([])
    setHalves([])
    setBursts([])
    timer.current = 0.7
    elapsed.current = 0
  }, [roundId])

  const addBurst = useCallback((pos, color, count, dir, spread) => {
    setBursts((prev) => [
      ...prev,
      { id: (uid += 1), pos: pos.clone(), color, count, dir, spread },
    ])
  }, [])

  const handleSliced = useCallback(
    (fruit, pos, vel, normal, knifeDir, offset) => {
      if (fruit.bomb) {
        setFruits((prev) => prev.filter((f) => f.id !== fruit.id))
        addBurst(pos, BOMB_TYPE.flesh, 24)
        useGame.getState().boom()
        return
      }

      const speed = 2 + Math.random() * 0.8
      // 刀痕偏向哪一侧，那一侧的果块就更薄，会被刀带着走
      const thinSign = offset >= 0 ? 1 : -1
      const newHalves = [1, -1].map((sign) => {
        const thin = sign === thinSign
        const push = thin ? 0.9 + Math.abs(offset) * 0.9 : 0.3
        return {
          id: (uid += 1),
          baseRadius: fruit.baseRadius,
          scale: fruit.scale,
          type: fruit.type,
          pos: pos.clone(),
          vel: vel
            .clone()
            .addScaledVector(normal, sign * speed)
            .addScaledVector(knifeDir, thin ? push : -push)
            .add(new THREE.Vector3(0, 0.6, 0)),
          normal,
          sign,
          offset,
          // 薄块顺着刀势翻得快，厚块反向缓转，比随机自转更像真被劈开
          spin: (thin ? 1 : -0.55) * (2.4 + Math.random() * 2.4),
        }
      })

      setFruits((prev) => prev.filter((f) => f.id !== fruit.id))
      setHalves((prev) => [...prev, ...newHalves])
      addBurst(pos, fruit.type.flesh, 12, normal, fruit.baseRadius * 0.55)
      useGame.getState().slice(fruit.type.points)
    },
    [addBurst]
  )

  const handleMissed = useCallback((fruit) => {
    setFruits((prev) => prev.filter((f) => f.id !== fruit.id))
    if (!fruit.bomb) {
      playMiss()
      useGame.getState().miss()
    }
  }, [])

  const removeHalf = useCallback((id) => {
    setHalves((prev) => prev.filter((h) => h.id !== id))
  }, [])

  const removeBurst = useCallback((id) => {
    setBursts((prev) => prev.filter((b) => b.id !== id))
  }, [])

  useFrame((_, rawDt) => {
    if (status !== 'playing') return
    const dt = Math.min(rawDt, 0.05)
    elapsed.current += dt
    timer.current -= dt
    if (timer.current > 0) return

    const difficulty = Math.min(elapsed.current / 50, 1)
    const halfW = Math.min(viewport.width * 0.34, 6.5)
    const bombChance = Math.min(0.05 + difficulty * 0.2, 0.26)
    const extraOne = Math.random() < 0.35 + difficulty * 0.3
    const extraTwo = Math.random() < difficulty * 0.25
    const count = 1 + (extraOne ? 1 : 0) + (extraTwo ? 1 : 0)
    const bombIndex = Math.random() < bombChance ? Math.floor(Math.random() * count) : -1

    const next = []
    const baseX = (Math.random() * 2 - 1) * halfW * 0.85
    for (let i = 0; i < count; i += 1) {
      const bomb = i === bombIndex
      const type = bomb ? BOMB_TYPE : FRUIT_TYPES[Math.floor(Math.random() * FRUIT_TYPES.length)]
      const size = 0.9 + Math.random() * 0.2
      const scale = type.scale.map((v) => v * size)
      const x = THREE.MathUtils.clamp(
        baseX + (i - (count - 1) / 2) * 1.7 + (Math.random() - 0.5) * 0.8,
        -halfW,
        halfW
      )
      const targetY = 3.2 + Math.random() * 2
      const vy = Math.sqrt(2 * GRAVITY * (targetY - SPAWN_Y))
      next.push({
        id: (uid += 1),
        bomb,
        type,
        baseRadius: type.radius,
        radius: type.radius * size * ((type.scale[0] + type.scale[1] + type.scale[2]) / 3),
        scale,
        x,
        z: (Math.random() - 0.5) * 1.4,
        vx: -x * 0.32 + (Math.random() - 0.5) * 2.2,
        vy,
        vz: (Math.random() - 0.5) * 1.2,
      })
    }

    setFruits((prev) => [...prev, ...next])
    timer.current = THREE.MathUtils.lerp(1.4, 0.62, difficulty) * (0.85 + Math.random() * 0.3)
  })

  useFrame(() => {
    if (status !== 'playing') return
    resolveFruitCollisions()
  })

  return (
    <>
      {fruits.map((f) => (
        <Fruit key={f.id} item={f} onSliced={handleSliced} onMissed={handleMissed} />
      ))}
      {halves.map((h) => (
        <Half key={h.id} item={h} onDone={removeHalf} />
      ))}
      {bursts.map((b) => (
        <Burst key={b.id} item={b} onDone={removeBurst} />
      ))}
    </>
  )
}
