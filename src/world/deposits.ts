// Four finds, four silhouettes. Pieces carry an id; the shader breaks them off as drilling advances.
import {
  Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3,
  type BufferGeometry,
} from 'three'
import { groundHeight } from '../game/terrain'
import type { Deposit, GameState, SampleKind } from '../game/types'
import { at, clamp, ease, mergePieces, rng } from './geo'
import { Glow } from './glow'
import { CHIP, PUFF } from './particles'
import type { Stage } from './stage'

function shape(kind: SampleKind, r: () => number): BufferGeometry {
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
  }
  return mergePieces(parts, r)
}

const DEBRIS: Record<SampleKind, [number, number, number]> = { basalt: [0.11, 0.05, 0.03], glass: [0.12, 0.15, 0.05], frost: [0.6, 0.6, 0.62], signal: [0.25, 0.32, 0.4], sulfide: [0.4, 0.3, 0.08], zircon: [0.5, 0.2, 0.1], ripple: [0.35, 0.3, 0.25], recorder: [0.3, 0.3, 0.3], keystone: [0.25, 0.32, 0.4] }

function material(kind: SampleKind, prog: { value: number }) {
  const m = new MeshStandardMaterial({ side: DoubleSide })
  if (kind === 'basalt') { m.color.set('#3b2117'); m.roughness = 0.85; m.flatShading = true }
  if (kind === 'glass') { m.color.set('#141a10'); m.roughness = 0.05; m.metalness = 0.6; m.flatShading = true; m.envMapIntensity = 1.7 }
  if (kind === 'frost') { m.color.set('#dfe5ee'); m.roughness = 0.28; m.metalness = 0.8; m.envMapIntensity = 1.35; m.flatShading = true }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uProg = prog
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aPiece; uniform float uProg; varying vec3 vP; varying float vId;')
      .replace('#include <begin_vertex>', `
        float gone = smoothstep(aPiece.w * .8, aPiece.w * .8 + .2, uProg);
        vec2 outw = normalize(aPiece.xz + 1e-3);
        vec3 transformed = mix(position, aPiece.xyz + (position - aPiece.xyz) * .55, gone);
        transformed.xz += outw * (gone * .45 + uProg * .08);
        transformed.y -= gone * (aPiece.y + .35);
        vP = position; vId = aPiece.w;`)
    const tint = kind === 'basalt'
      ? 'diffuseColor.rgb *= .7 + .6 * vId; if (vTop > .8) diffuseColor.rgb = mix(vec3(.30, .125, .045), vec3(.44, .23, .07), vId);'
      : kind === 'glass' ? 'diffuseColor.rgb *= .5 + vId;'
        : 'diffuseColor.rgb *= (.35 + .65 * smoothstep(-.05, .75, vP.y)) * (.75 + .4 * vId);'
    const glow = kind === 'glass' ? 'totalEmissiveRadiance += vec3(.36, .27, .03) * pow(clamp(1. - abs(dot(normal, normalize(vViewPosition))), 0., 1.), 2.) * smoothstep(-.1, 1.2, vP.y) * .9;' : ''
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vP; varying float vId;')
      .replace('#include <color_fragment>', `float vTop = normalize(cross(dFdx(vP), dFdy(vP))).y; vTop = abs(vTop);\n${tint}\ndiffuseColor.rgb *= mix(.35, 1., smoothstep(-.1, .5, vP.y));`)
      .replace('#include <emissivemap_fragment>', glow)
  }
  m.customProgramCacheKey = () => `deposit-${kind}`
  return m
}

interface Item { d: Deposit; root: Group; prog: { value: number }; gone: boolean; glow?: Glow; slit?: MeshStandardMaterial; shell?: Group }

export class Deposits {
  group = new Group()
  private items: Item[] = []

  constructor(run: GameState) {
    const geos = new Map<SampleKind, BufferGeometry>(), n = new Vector3(), up = new Vector3(0, 1, 0)
    for (const d of run.deposits) {
      const root = new Group(), prog = { value: 0 }, item: Item = { d, root, prog, gone: false }
      const y = groundHeight(d.x, d.z, run.seed), e = 0.9
      n.set(groundHeight(d.x - e, d.z, run.seed) - groundHeight(d.x + e, d.z, run.seed), 2 * e, groundHeight(d.x, d.z - e, run.seed) - groundHeight(d.x, d.z + e, run.seed)).normalize()
      root.position.set(d.x, y, d.z)
      root.quaternion.setFromUnitVectors(up, n).multiply(new Quaternion().setFromAxisAngle(up, d.id * 2.1))
      if (d.kind === 'signal') this.signal(item)
      else {
        if (!geos.has(d.kind)) geos.set(d.kind, shape(d.kind, rng(d.kind.length * 97)))
        const m = new Mesh(geos.get(d.kind), material(d.kind, prog))
        m.castShadow = true
        root.add(m)
      }
      this.group.add(root)
      this.items.push(item)
    }
  }

  /** A half-buried smooth lens inside a perfect ring: nothing here erodes like that. */
  private signal(it: Item) {
    const shell = new Group()
    const skin = new MeshStandardMaterial({ color: '#0a0e13', roughness: 0.2, metalness: 0.35, envMapIntensity: 0.9, side: DoubleSide })
    const slit = new MeshStandardMaterial({ color: '#000000', emissive: new Color(0.55, 0.8, 1) })
    const half = (s: number) => { const g = new SphereGeometry(1.15, 56, 28, 0, Math.PI); g.scale(1, 1.25, 0.62); if (s < 0) g.rotateY(Math.PI); return g }
    const a = new Mesh(half(1), skin), b = new Mesh(half(-1), skin)
    const core = new Mesh(at(new SphereGeometry(1.1, 40, 24), [0, 0, 0], [0, 0, 0], [1.02, 1.27, 0.2]), slit)
    const ring = new Mesh(new TorusGeometry(1.95, 0.075, 12, 96), skin)
    ring.rotation.y = 0.5
    const inlay = new Mesh(new TorusGeometry(1.95, 0.018, 6, 96), slit)
    inlay.position.z = 0.07
    ring.add(inlay)
    for (const m of [a, b, ring]) m.castShadow = true
    shell.add(a, b, core, ring)
    shell.position.y = 0.25
    shell.rotation.set(0.22, 0, 0.35)
    it.shell = shell
    it.slit = slit
    it.glow = new Glow('#7cc2ff', 3.4, 3.4, 0.2, 26)
    it.glow.group.position.y = 1.3
    it.root.add(shell, it.glow.group)
  }

  update(s: Stage) {
    for (const it of this.items) {
      const { d, root } = it
      it.prog.value += (d.progress - it.prog.value) * ease(9, s.dt)
      if (d.taken && !it.gone) {
        const [r, g, b] = DEBRIS[d.kind], y = root.position.y + 0.6
        s.fx.burst(CHIP, 30, d.x, y, d.z, 6, 1.7, 0.11, 0.09, r, g, b, 1, 8, 0.5)
        s.fx.burst(PUFF, 14, d.x, y, d.z, 3, 1.6, 0.4, 1.7, 0.5 + r * 0.3, 0.27 + g * 0.3, 0.11 + b * 0.3, 0.6)
        s.shake(0.2)
      }
      it.gone = d.taken
      root.visible = !d.taken
      if (!root.visible) continue
      if (it.glow && it.shell && it.slit) {
        const pulse = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(s.time * 1.9), 3) + (Math.sin(s.time * 0.63) > 0.92 ? 0.3 : 0)
        const p = it.prog.value
        it.glow.power.value = pulse * (0.8 + p * 1.6)
        it.slit.emissiveIntensity = 1.2 + pulse * 2.6 + p * 5
        it.shell.children[0].position.z = 0.02 + p * 0.32
        it.shell.children[1].position.z = -0.02 - p * 0.32
        it.shell.children[3].rotation.x = p * 1.2
        root.scale.setScalar(1 - clamp((p - 0.85) / 0.15) * 0.25)
      }
    }
  }
}
