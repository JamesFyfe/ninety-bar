import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { PerspectiveCamera } from 'three'
import { holdKit, releaseKit } from './kit'
import { Post } from './Post'
import { Stage } from './stage'

/** Everything inside the canvas. Remounted for each run; the Stage reads `live.run` every frame. */
export function World() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const stage = useRef<Stage | null>(null)
  useEffect(() => {
    const s = new Stage(gl, scene, camera as PerspectiveCamera, holdKit(gl))
    stage.current = s
    // A handle for art checks in dev builds.
    if (import.meta.env.DEV) Object.assign(window, { __nbStage: s })
    return () => { stage.current = null; s.detach(); releaseKit(); setTimeout(() => s.dispose(), 1500) }
  }, [gl, scene, camera])
  // After the sim step (-1), before the composer renders (1).
  useFrame((_, delta) => stage.current?.update(delta), -0.5)
  return <Post />
}
