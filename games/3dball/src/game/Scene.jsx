import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import * as THREE from 'three'
import CameraRig from './CameraRig'
import SpaceBackground from './SpaceBackground'
import Track from './Track'
import Player from './Player'
import Vfx from './Vfx'
import GameLogic from './GameLogic'
import PerfMonitor from './PerfMonitor'
import Boot from './Boot'
import { playerPosition } from './shared'

function SunLight() {
  const light = useRef()
  const target = useMemo(() => new THREE.Object3D(), [])

  useEffect(() => {
    if (light.current) {
      light.current.target = target
      target.updateMatrixWorld()
    }
  }, [target])

  useFrame(() => {
    const z = playerPosition.z
    light.current.position.set(20, 22, z - 10)
    target.position.set(0, 0, z)
    target.updateMatrixWorld()
  })

  return (
    <directionalLight
      ref={light}
      position={[20, 22, -12]}
      intensity={2.4}
      color="#fff4e0"
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.02}
      shadow-camera-left={-60}
      shadow-camera-right={60}
      shadow-camera-top={60}
      shadow-camera-bottom={-60}
      shadow-camera-near={1}
      shadow-camera-far={160}
    />
  )
}

export default function Scene() {
  return (
    <>
      <color attach="background" args={['#000206']} />
      <fog attach="fog" args={['#02040a', 45, 150]} />
      <SpaceBackground />

      <hemisphereLight args={['#9fd4ff', '#1b2430', 0.85]} />
      <ambientLight intensity={0.25} />
      <SunLight />

      <CameraRig />

      <Physics gravity={[0, -20, 0]} timeStep={1 / 60}>
        <Track />
        <Player />
      </Physics>

      <Vfx />
      <GameLogic />
      <PerfMonitor />
      <Boot />
    </>
  )
}
