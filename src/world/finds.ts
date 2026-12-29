// Shapes and materials of everything that can be drilled. Each kind has its own silhouette; pieces carry an id
// and the shader breaks them off as drilling advances. Built once and kept, so new runs and late glints cost nothing.
import { Color, CylinderGeometry, DoubleSide, Matrix4, MeshStandardMaterial, OctahedronGeometry, IcosahedronGeometry, Quaternion, BoxGeometry, Vector3, type BufferGeometry } from 'three'
import type { SampleKind } from '../game/types'
import { at, mergePieces } from './geo'

/** Kinds made of loose pieces. The story finds are models of their own. */
export type RockKind = Exclude<SampleKind, 'signal' | 'recorder' | 'keystone'>
export const ROCK_KINDS: RockKind[] = ['basalt', 'glass', 'frost', 'sulfide', 'zircon', 'ripple']

/** id over 1 marks a second material on the same mesh (the red crystals in their pale host). */
function tagged(parts: BufferGeometry[], r: () => number, second: boolean[]) {
  const counts = parts.map((g) => (g.index ? g.index.count : g.attributes.position.count))
  const out = mergePieces(parts, r), a = out.attributes.aPiece
  let o = 0
  counts.forEach((n, i) => { for (let k = 0; k < n; k++, o++) if (second[i]) a.setW(o, a.getW(o) + 1) })
  return out
}

export function rockShape(kind: RockKind, r: () => number): BufferGeometry {
  const parts: BufferGeometry[] = []
  if (kind === 'basalt') {
    // stepped organ-pipe columns
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const x = (i + (j & 1) * 0.5) * 0.47, z = j * 0.41, d = Math.hypot(x, z)
      if (d > 1.15) continue
      const h = Math.max(0.2, 1.35 - d * 0.75 + (r() - 0.5) * 0.55 + x * 0.3)
      parts.push(at(new CylinderGeometry(0.255, 0.27, h + 0.5, 6), [x, h / 2 - 0.25, z], [(r() - 0.5) * 0.05 + z * 0.1, 0, -x * 0.1]))
    }
  } else if (kind === 'glass') {
    // thick broken wedges with raked tops, a few tall, the rest snapped short
    for (let i = 0; i < 15; i++) {
      const k = i / 15, a = i * 2.4 + r() * 0.6, d = k * 0.95, h = i < 4 ? 2.3 - i * 0.32 : 0.45 + r() * 0.75, w = i < 4 ? 0.34 - i * 0.03 : 0.15 + r() * 0.13
      const g = new CylinderGeometry(w * 0.72, w, h, i % 3 === 0 ? 4 : 3, 1).toNonIndexed(), p = g.attributes.position
      const rake = 1.1 + r() * 1.3
      for (let j = 0; j < p.count; j++) if (p.getY(j) > 0) p.setY(j, p.getY(j) + p.getX(j) * rake)
      g.computeVertexNormals()
      g.scale(1, 1, 0.62)
      g.translate(0, h / 2 - 0.25, 0)
      g.rotateY(r() * 6.28)
      g.applyQuaternion(new Quaternion().setFromAxisAngle(new Vector3(Math.cos(a), 0, -Math.sin(a)), (i < 4 ? 0.12 : 0.3) + r() * 0.35))
      parts.push(at(g, [Math.sin(a) * d, 0, Math.cos(a) * d]))
    }
  } else if (kind === 'frost') {
    // a rosette of thin metal plates grown edge-on, low and wide like a desert rose
    for (let i = 0; i < 46; i++) {
      const k = i / 46, a = i * 2.39996, d = 0.05 + Math.sqrt(k) * 1.2, w = 0.5 - k * 0.2 + r() * 0.14
      const g = new CylinderGeometry(w, w * 0.86, 0.045, 7)
      g.scale(1, 1, 0.8 + r() * 0.3)
      g.rotateX(Math.PI / 2 - 0.15 - k * 0.75 + (r() - 0.5) * 0.5)
      g.rotateZ((r() - 0.5) * 0.9)
      parts.push(at(g, [Math.sin(a) * d, 0.42 - k * 0.32, Math.cos(a) * d], [0, a + (r() - 0.5) * 1.2, 0]))
    }
  } else if (kind === 'sulfide') {
    // cubes grown through one another: three big, many small
    const cube = (s: number, x: number, y: number, z: number, t: number) => parts.push(at(new BoxGeometry(s, s, s), [x, y, z], [(r() - 0.5) * t, r() * 1.5, (r() - 0.5) * t]))
    cube(1.05, -0.12, 0.42, 0, 0.35); cube(0.78, 0.6, 0.3, 0.25, 0.7); cube(0.62, 0.05, 1.12, 0.1, 0.9)
    for (let i = 0; i < 19; i++) { const a = i * 2.4, d = 0.55 + r() * 0.75, s = 0.16 + r() * 0.34; cube(s, Math.sin(a) * d, s * 0.25 + Math.max(0, 0.75 - d) * 0.9 + r() * 0.12, Math.cos(a) * d, 1.1) }
  } else if (kind === 'zircon') {
    // small deep-red double pyramids standing out of a pale split boulder
    const second: boolean[] = []
    const host = (s: [number, number, number], p: [number, number, number]) => { parts.push(at(new IcosahedronGeometry(1, 1), p, [r() * 3, r() * 3, r() * 3], s)); second.push(false) }
    host([1.15, 0.72, 0.95], [-0.35, 0.18, 0]); host([0.75, 0.62, 0.8], [0.72, 0.1, 0.25]); host([0.5, 0.36, 0.45], [0.25, 0.05, -0.95]); host([0.42, 0.3, 0.4], [-0.6, 0.02, 1.02])
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4, k = i / 17, s = 0.13 + r() * 0.13 + (i < 4 ? 0.13 : 0), n = new Vector3(Math.sin(a) * (0.3 + k), 1.1 - k * 0.6, Math.cos(a) * (0.3 + k)).normalize()
      const len = 1.5 + r() * 0.9
      const shaft = new BoxGeometry(s, s * len, s), tip = at(new OctahedronGeometry(s * 0.72, 0), [0, s * len * 0.5, 0], [0, Math.PI / 4, 0], [1, 1.35, 1])
      const m = new Matrix4().compose(new Vector3(n.x * 1.0 - 0.15, 0.2 + n.y * 0.62, n.z * 0.85), new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), n), new Vector3(1, 1, 1))
      parts.push(shaft.applyMatrix4(m), tip.applyMatrix4(m)); second.push(true, true)
    }
    return tagged(parts, r, second)
  } else {
    // a tilted slab of seabed with the tide still in it, snapped into four
    const wave = (x: number, z: number) => { const p = (z + Math.sin(x * 1.3 + 0.6) * 0.05 + 0.03 * Math.sin(x * 3.1 + z * 2.0)) * 27; return (Math.sin(p) + 0.32 * Math.sin(p * 2 + 0.8)) * 0.03 }
    const piece = (w: number, d: number, x0: number, z0: number, h: number, p: [number, number, number], rot: [number, number, number]) => {
      const g = new BoxGeometry(w, h, d, 18, 1, Math.round(d * 22)), q = g.attributes.position
      for (let i = 0; i < q.count; i++) {
        const x = q.getX(i), z = q.getZ(i), edge = 1 + 0.07 * Math.sin(z * 7 + x0 * 3) * Math.sign(x) * (Math.abs(x) > w * 0.45 ? 1 : 0)
        if (q.getY(i) > 0) q.setY(i, h / 2 + wave(x + x0, z + z0))
        q.setX(i, x * edge)
      }
      g.computeVertexNormals()
      parts.push(at(g, p, rot))
    }
    piece(1.35, 2.1, 0, 0, 0.26, [-0.55, 0.78, 0], [0.62, 0, 0.05]); piece(1.15, 1.55, 1.28, -0.2, 0.25, [0.76, 0.62, 0.06], [0.52, 0.1, -0.07])
    piece(0.95, 0.75, 0.3, 1.6, 0.22, [-0.3, 0.06, 1.35], [0.08, 0.5, 0.04]); piece(0.7, 0.8, 1.5, 1.4, 0.2, [1.05, 0.04, 1.2], [-0.05, -0.4, 0.09])
    piece(1.9, 1.5, 4, 4, 0.2, [0.1, 0.3, -0.35], [0.5, 0.06, 0])
  }
  return mergePieces(parts, r)
}

/** `hot` is 1 for a fresh glint, falling to 0 as it cools; ordinary rock leaves it at 0. */
export function rockMaterial(kind: RockKind, prog: { value: number }, hot: { value: number }, time: { value: number }) {
  const m = new MeshStandardMaterial({ side: DoubleSide })
  if (kind === 'basalt') { m.color.set('#3b2117'); m.roughness = 0.85; m.flatShading = true }
  if (kind === 'glass') { m.color.set('#141a10'); m.roughness = 0.05; m.metalness = 0.6; m.flatShading = true; m.envMapIntensity = 1.7 }
  if (kind === 'frost') { m.color.set('#dfe5ee'); m.roughness = 0.28; m.metalness = 0.8; m.envMapIntensity = 1.35; m.flatShading = true }
  if (kind === 'sulfide') { m.color.set('#d09a3c'); m.roughness = 0.24; m.metalness = 0.92; m.envMapIntensity = 1.5; m.flatShading = true }
  if (kind === 'zircon') { m.color.set('#8f7d69'); m.roughness = 0.75; m.flatShading = true }
  if (kind === 'ripple') { m.color.set('#8b8678'); m.roughness = 0.7 }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uProg = prog
    sh.uniforms.uHot = hot
    sh.uniforms.uTime = time
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aPiece; uniform float uProg; varying vec3 vP; varying float vId, vSecond;')
      .replace('#include <begin_vertex>', `
        float pid = fract(aPiece.w); vSecond = step(1., aPiece.w);
        float gone = smoothstep(pid * .8, pid * .8 + .2, uProg);
        vec2 outw = normalize(aPiece.xz + 1e-3);
        vec3 transformed = mix(position, aPiece.xyz + (position - aPiece.xyz) * .55, gone);
        transformed.xz += outw * (gone * .45 + uProg * .08);
        transformed.y -= gone * (aPiece.y + .35);
        vP = position; vId = pid;`)
    const tint = {
      basalt: 'diffuseColor.rgb *= .7 + .6 * vId; if (vTop > .8) diffuseColor.rgb = mix(vec3(.30, .125, .045), vec3(.44, .23, .07), vId);',
      glass: 'diffuseColor.rgb *= .5 + vId;',
      frost: 'diffuseColor.rgb *= (.35 + .65 * smoothstep(-.05, .75, vP.y)) * (.75 + .4 * vId);',
      // fine growth lines across every face
      sulfide: 'float st = sin((vP.y + vP.x * .3 + vId * 4.) * 90.) * smoothstep(1.4, .2, fwidth(vP.y) * 90.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .43, .10), vId * .5) * (.82 + .3 * vId + .08 * st);',
      zircon: 'diffuseColor.rgb = vSecond > .5 ? mix(vec3(.34, .008, .006), vec3(.62, .035, .015), vId) : diffuseColor.rgb * (.75 + .35 * fract(sin(dot(floor(vP * 26.), vec3(12.9, 78.2, 37.7))) * 43758.5));',
      // the crests are worn pale, the troughs hold a darker silt; the broken edge shows its layers
      ripple: 'float rk = smoothstep(-.35, .6, dot(normalize(vP - vec3(0., vP.y, 0.) + vec3(0., 1., 0.)), vec3(0., 1., 0.))); float beds = step(.5, fract(vP.y * 12.)); diffuseColor.rgb *= mix(.42 + .14 * beds, 1., smoothstep(.35, .8, vTop)) * (.8 + .2 * rk) * (.88 + .2 * vId);',
    }[kind]
    const glow = {
      basalt: '', frost: '', sulfide: '', ripple: '',
      glass: 'totalEmissiveRadiance += vec3(.36, .27, .03) * pow(clamp(1. - abs(dot(normal, normalize(vViewPosition))), 0., 1.), 2.) * smoothstep(-.1, 1.2, vP.y) * .9;',
      zircon: 'if (vSecond > .5) { float fr = 1. - abs(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance += vec3(.75, .03, .012) * (.16 + .8 * fr * fr); }',
    }[kind]
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHot, uTime; varying vec3 vP; varying float vId, vSecond;')
      .replace('#include <color_fragment>', `float vTop = abs(normalize(cross(dFdx(vP), dFdy(vP))).y);\n${tint}\ndiffuseColor.rgb *= mix(.35, 1., smoothstep(-.1, .5, vP.y));`)
      .replace('#include <roughnessmap_fragment>', kind === 'zircon' ? 'float roughnessFactor = mix(roughness, .08, vSecond);' : '#include <roughnessmap_fragment>')
      .replace('#include <emissivemap_fragment>', `${glow}
        if (uHot > 0.) { // still molten inside: white in the joints, then orange, then a dull red
          float deep = pow(1. - clamp(vP.y / 2.2, 0., 1.), 1.4), flick = .85 + .15 * sin(uTime * 7. + vId * 30.);
          vec3 heat = mix(vec3(1.1, .05, .004), vec3(4.2, 1.35, .18), smoothstep(.15, .85, uHot * (.45 + .8 * deep)));
          totalEmissiveRadiance += heat * (.25 + .9 * deep + .35 * vId) * uHot * flick;
        }`)
  }
  m.customProgramCacheKey = () => `deposit-${kind}`
  return m
}

export const DEBRIS: Record<SampleKind, [number, number, number]> = {
  basalt: [0.11, 0.05, 0.03], glass: [0.12, 0.15, 0.05], frost: [0.6, 0.6, 0.62], signal: [0.25, 0.32, 0.4], sulfide: [0.6, 0.4, 0.1],
  zircon: [0.55, 0.12, 0.07], ripple: [0.42, 0.32, 0.22], recorder: [0.45, 0.2, 0.08], keystone: [0.25, 0.32, 0.4],
}
/** What is carried in the rack. */
export const CARGO: Record<SampleKind, Color> = {
  basalt: new Color(0.42, 0.13, 0.05), glass: new Color(0.3, 0.42, 0.08), frost: new Color(0.85, 0.85, 0.88), signal: new Color(1.6, 2.6, 4.2),
  sulfide: new Color(0.85, 0.55, 0.1), zircon: new Color(0.75, 0.04, 0.03), ripple: new Color(0.62, 0.45, 0.28), recorder: new Color(2.4, 0.9, 0.15), keystone: new Color(1.2, 3, 3.6),
}
