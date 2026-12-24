export default function Scene() {
  return (
    <>
      <ambientLight intensity={0.8} />
      <hemisphereLight args={['#cfe8ff', '#2a1436', 0.7]} />
      <directionalLight position={[5, 9, 8]} intensity={2.4} color="#fff3dc" />
      <directionalLight position={[-7, 3, 5]} intensity={1.1} color="#63d8ff" />
      <pointLight position={[0, -4, 7]} intensity={40} distance={26} decay={2} color="#ff9a4d" />
    </>
  )
}
