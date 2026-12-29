import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { BlendFunction, Effect, ToneMappingMode } from 'postprocessing'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { Uniform } from 'three'
import { live, useApp } from '../runtime'

// Heat shimmer, vignette and grain in one pass.
class Air extends Effect {
  constructor() {
    super('Air', /* glsl */ `
      uniform float uShimmer;
      void mainUv(inout vec2 uv) {
        float band = smoothstep(.12, .42, uv.y) * smoothstep(.95, .5, uv.y);
        uv.x += (sin(uv.y * 90. - time * 5.) + sin(uv.y * 53. + uv.x * 30. - time * 3.1)) * .00017 * band * uShimmer;
      }
      void mainImage(const in vec4 c, const in vec2 uv, out vec4 o) {
        vec2 q = uv - .5;
        float v = 1. - smoothstep(.35, .95, length(q * vec2(1., .92))) * .55;
        float g = fract(sin(dot(uv * resolution + fract(time) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5;
        o = vec4(c.rgb * v + g * .022, c.a);
      }`, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['uShimmer', new Uniform(1)]]) })
  }
}

export function Post() {
  const air = useMemo(() => new Air(), [])
  useEffect(() => () => air.dispose(), [air])
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  useFrame(() => {
    const hot = useApp.getState().screen === 'playing' ? Math.max(0, live.run.heat - 40) / 60 : 0
    air.uniforms.get('uShimmer')!.value = reduced || useApp.getState().screen === 'station' ? 0 : 1 + hot * 2
  })
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={0.4} luminanceThreshold={1.15} luminanceSmoothing={0.3} radius={0.6} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <primitive object={air} />
    </EffectComposer>
  )
}
