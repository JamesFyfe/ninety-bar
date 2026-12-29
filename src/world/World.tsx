import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Mesh } from 'three'
import { groundHeight } from '../game/terrain'
import { live } from '../runtime'

// STUB: replaced by the 3D world work. Everything inside the canvas starts here.
export function World() {
  const rover = useRef<Mesh>(null)
  useFrame(({ camera }) => {
    const { rover: r, seed } = live.run
    const y = groundHeight(r.x, r.z, seed)
    rover.current?.position.set(r.x, y + 0.6, r.z)
    camera.position.set(r.x - Math.sin(r.heading) * 9, y + 5, r.z + Math.cos(r.heading) * 9)
    camera.lookAt(r.x, y + 1, r.z)
  })
  return (
    <>
      <color attach="background" args={['#c0651f']} />
      <ambientLight intensity={2} />
      <mesh ref={rover}><boxGeometry args={[1.6, 1, 2.2]} /><meshStandardMaterial color="#ddd" /></mesh>
      <gridHelper args={[260, 60]} />
    </>
  )
}
