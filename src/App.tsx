import { Canvas, useFrame } from '@react-three/fiber'
import { advance, useApp } from './runtime'
import { Ui } from './ui/Ui'
import { World } from './world/World'

function Loop() {
  useFrame((_, delta) => advance(delta), -1)
  return null
}

export function App() {
  const runId = useApp((s) => s.runId)
  return (
    <>
      <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ fov: 58, near: 0.1, far: 600, position: [0, 5, 17] }}>
        <Loop />
        <World key={runId} />
      </Canvas>
      <Ui />
    </>
  )
}
