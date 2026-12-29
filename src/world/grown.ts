// The family that was grown, not built: signal, keystones and the heart share this dark shell.
// Growth is an attribute running from the oldest part (0) to the lip (1); rings and light follow it.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, MeshStandardMaterial, Vector3, type IUniform } from 'three'

export interface GrownUniforms { [k: string]: IUniform; uGlow: { value: number }; uTime: { value: number }; uTint: { value: Color } }
export const grownUniforms = (): GrownUniforms => ({ uGlow: { value: 1 }, uTime: { value: 0 }, uTint: { value: new Color(0.35, 0.72, 1.25) } })

/** The rover in view space, so grown things between it and the camera can thin out. Zero: nothing to keep clear. */
export const grownClear = { value: new Vector3() }

export function grownMaterial(u: GrownUniforms, rings: number) {
  const m = new MeshStandardMaterial({ color: '#0b1016', roughness: 0.24, metalness: 0.35, envMapIntensity: 1.05, side: DoubleSide })
  const uRings = { value: rings }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uRings, uClear: grownClear })
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGrow; varying float vGrow; varying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrow = aGrow; vObj = position;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow, uTime, uRings; uniform vec3 uTint, uClear; varying float vGrow; varying vec3 vObj;')
      .replace('#include <color_fragment>', `
        float reach = dot(uClear, uClear);
        if (reach > .01) { // a soft hole along the line from the camera to the rover
          float along = dot(-vViewPosition, uClear) / reach, off = length(-vViewPosition - uClear * along);
          float hide = (1. - smoothstep(1.3, 2.9, off)) * (1. - smoothstep(.86, .97, along));
          hide = max(hide, 1. - smoothstep(2., 4., length(vViewPosition)));
          if (hide > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) + .02) discard;
        }
        float ringAt = (uRings > 25. ? vGrow : pow(clamp(vGrow, 0., 1.), .8)) * uRings, ring = fract(ringAt), id = floor(ringAt);
        float px = fwidth(ringAt), own = fract(sin(id * 47.3 + 2.) * 917.3), thin = smoothstep(.045 + px, .01, min(ring, 1. - ring)) * smoothstep(1.2, .3, px);
        float broken = .5 + .5 * sin(vObj.x * 1.7 + id * 2.3) * sin(vObj.z * 1.3 + vObj.y * .4 + id * 1.1); // the light has gaps, as if some of it had died
        float shade = fract(sin(id * 91.7) * 437.5);
        diffuseColor.rgb = mix(vec3(.010, .014, .020), vec3(.042, .052, .062), shade * .7 + ring * .3);
        float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        diffuseColor.rgb += mix(vec3(.05, .012, .035), vec3(.0, .06, .055), facing) * (1. - facing) * 1.3; // mother of pearl at grazing angles
        diffuseColor.rgb *= 1. - .8 * thin;`)
      .replace('#include <emissivemap_fragment>', `
        float wave = .25 + 1.6 * pow(.5 + .5 * sin(vGrow * 9. - uTime * 2.), 5.);
        totalEmissiveRadiance += uTint * thin * wave * uGlow * (.12 + 1.1 * own * own) * (.1 + 1.3 * broken * broken);`)
  }
  m.customProgramCacheKey = () => 'grown'
  return m
}

type P = [number, number, number]
/** A surface from a function of (around 0..1, growth 0..1). */
export function shell(nu: number, nv: number, f: (u: number, v: number) => P) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), grow = new Float32Array((nu + 1) * (nv + 1)), idx: number[] = []
  let k = 0
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
    const p = f(i / nu, j / nv)
    pos[k * 3] = p[0]; pos[k * 3 + 1] = p[1]; pos[k * 3 + 2] = p[2]
    grow[k] = j / nv
    if (i < nu && j < nv) { const a = k, b = k + 1, c = k + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d) }
  }
  const g = new BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('aGrow', new BufferAttribute(grow, 1))
  g.computeVertexNormals()
  // close the seam where the surface wraps
  const n = g.attributes.normal
  const a = f(0, 0.5), b = f(1, 0.5)
  if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-4) for (let j = 0; j <= nv; j++) {
    const p = j * (nu + 1), q = p + nu
    const x = n.getX(p) + n.getX(q), y = n.getY(p) + n.getY(q), z = n.getZ(p) + n.getZ(q), l = Math.hypot(x, y, z) || 1
    n.setXYZ(p, x / l, y / l, z / l); n.setXYZ(q, x / l, y / l, z / l)
  }
  return g
}

/** Stepped like growth lines on a shell: swells, then nips in. */
const ridge = (v: number, rings: number) => { const r = Math.pow(v, 0.8) * rings; return 1 + 0.055 * Math.pow(r - Math.floor(r), 1.5) }

/** The keystone: a squared horn grown round on itself, one ring at a time, widening to a lit mouth. */
const COIL = 3.35 * Math.PI, END = 0.62 * Math.PI
export const mouth = { x: Math.cos(END) * 1.02, y: 1.02 + Math.sin(END) * 1.02, turn: END + Math.PI / 2 }
export function keystoneShape(rings: number) {
  return shell(40, 260, (u, v) => {
    const a = u * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), back = COIL * (1 - v), R = 1.02 * Math.exp(-0.17 * back), th = END - back
    const step = 1 + 0.13 * Math.pow((v * rings) % 1, 1.7), lip = v > 0.985 ? 1.1 : 1
    const sq = Math.pow(Math.pow(Math.abs(c), 3) + Math.pow(Math.abs(s), 3), -1 / 3)
    const w = R * 0.4 * step * lip * sq, d = (0.08 + R * 0.5) * step * lip * sq
    return [Math.cos(th) * (R + c * w), 1.02 + Math.sin(th) * (R + c * w), s * d]
  })
}

/** One valve of the heart: a tall plate that curves over to meet its neighbours at the tip. Base at the origin, +z out. */
export function valveShape(rings: number, height: number, half: number) {
  return shell(36, 120, (u, v) => {
    const a = u * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
    const belly = Math.sin(Math.pow(v, 0.72) * Math.PI) // swells low, closes to a point
    const w = (half * (0.62 + 0.75 * belly) * (1 - Math.pow(v, 5)) * (v < 0.9 ? 1 : 1)) * ridge(v, rings)
    const t = (0.16 + 0.34 * belly) * ridge(v, rings) * (1 - 0.7 * v)
    const out = 1.35 * belly - 2.75 * Math.pow(v, 2.6)
    const bend = -0.16 * Math.pow(c, 2) * w // curls round the middle like a petal
    const twist = Math.sin(v * 3.1) * 0.35 * v
    return [c * w + twist, v * height, out + bend + s * t]
  })
}

/** A broken ring standing in the ground: tapers at both ends. */
export function arcShape(R: number, thick: number, from: number, to: number, rings: number) {
  return shell(20, 150, (u, v) => {
    const a = from + (to - from) * v, b = u * Math.PI * 2
    const t = thick * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.94 + 0.03)), 0.5) * (1 + 0.09 * Math.pow((v * rings) % 1, 1.5))
    const r = R + Math.cos(b) * t
    return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(b) * t * 0.62 + Math.sin(a * 2.3) * R * 0.045]
  })
}
