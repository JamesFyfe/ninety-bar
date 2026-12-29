// The lander: a squat ten-sided pot ringed with five pressure tanks, on five splayed legs.
// A pleated balloon sits folded on the lid; ten drag plates lie against the shoulder.
import {
  BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, LatheGeometry, LineBasicMaterial, LineSegments, Matrix4, Mesh,
  MeshStandardMaterial, PointLight, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three'
import { groundHeight } from '../game/terrain'
import type { GameEvent } from '../game/types'
import { at, box, clamp, ease, merge, rod, smooth } from './geo'
import { Glow } from './glow'
import { CHIP, PUFF } from './particles'
import type { Stage } from './stage'

const LAMP: [number, number, number] = [0, 5.1, -1.5]
const RAMP_HALF = 1.05
/** Height of the lowered ramp's deck over the pad at (across, out) in the lander's own frame, or 0 beside it. */
export const rampDeck = (across: number, out: number) => Math.abs(across) < RAMP_HALF + 0.4 && out > 1.6 ? clamp(1.1 - (out - 1.82) * 0.458, 0, 0.75) : 0
const TIES = 10, BAG_FOOT = 5.6
const v = new Vector3(), v2 = new Vector3(), q = new Quaternion(), q2 = new Quaternion(), m = new Matrix4(), one = new Vector3(1, 1, 1), Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0)

function balloon() {
  const U = 120, V = 40, n = (U + 1) * (V + 1)
  const pos = new Float32Array(n * 3), fold = new Float32Array(n * 3), idx: number[] = []
  for (let j = 0, k = 0; j <= V; j++) for (let i = 0; i <= U; i++, k += 3) {
    const t = j / V, a = (i / U) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
    // full: a heavy teardrop with twenty gores
    const gore = 1 - 0.05 * Math.pow(Math.abs(Math.cos(a * 10)), 6) * Math.sin(t * Math.PI)
    const th = t * Math.PI, R = 4.1 * Math.pow(Math.sin(th), 0.85) * (0.62 + 0.38 * smooth(0, 0.65, t)) * gore + 0.35 * (1 - t)
    pos[k] = c * R; pos[k + 1] = BAG_FOOT + 4.4 * (1 - Math.cos(th)); pos[k + 2] = s * R
    // folded: stacked pleats like a turban
    const pl = 1 + 0.07 * Math.cos(a * 30), layer = Math.abs(Math.sin(t * Math.PI * 3))
    const r = (1.18 * Math.sqrt(Math.max(0, 1 - Math.pow(t, 3))) * (0.82 + 0.18 * layer)) * pl
    fold[k] = c * r; fold[k + 1] = 2.42 + t * 0.72; fold[k + 2] = s * r
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + 1, c = a + U + 1, d = c + 1; idx.push(a, c, b, b, c, d) }
  const g = new BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('aFold', new BufferAttribute(fold, 3))
  g.computeVertexNormals()
  return g
}

export class Lander {
  root = new Group()
  private inflate = { value: 0 }
  private wob = { value: 0 }
  private plates: InstancedMesh
  private open = -1
  private openTo = 0
  private ramp = new Group()
  private rampDown = 1
  private glow = new Glow('#ffb45a', 5, 2.2, 0.33, 34)
  private lamp: MeshStandardMaterial
  private light = new PointLight(0xffb060, 0, 26, 1.4)
  private ties: LineSegments
  private tilt = new Vector2()
  private lastX = 0; private lastZ = 0
  private squash = 0; private squashV = 0

  constructor() {
    const std = (color: string, roughness: number, metalness: number) => new MeshStandardMaterial({ color, roughness, metalness })
    const shell = std('#a88d6b', 0.55, 0.35)
    shell.flatShading = true
    const bronze = std('#7a4a26', 0.42, 0.8), dark = std('#26221f', 0.7, 0.5), tank = std('#d8c6a6', 0.38, 0.15)
    const add = (g: BufferGeometry, mat: MeshStandardMaterial, parent: Group = this.root) => { const o = new Mesh(g, mat); o.castShadow = o.receiveShadow = true; parent.add(o); return o }
    const prof = (pts: [number, number][], seg: number) => new LatheGeometry(pts.map((p) => new Vector2(...p)), seg)

    add(merge([
      prof([[0.01, 0.95], [1.35, 0.95], [1.95, 1.22], [2.05, 1.62], [1.72, 2.12], [1.34, 2.34], [0.01, 2.36]], 10),
      ...[0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * 6.283 + 0.628; return box(0.5, 0.34, 0.14, [Math.sin(a) * 1.86, 1.82, Math.cos(a) * 1.86], [-0.55, a, 0]) }),
    ]), shell)
    const tanks: BufferGeometry[] = [], legs: BufferGeometry[] = [], feet: BufferGeometry[] = [], bands: BufferGeometry[] = []
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 5, s = Math.sin(a), c = Math.cos(a) // legs straddle the ramp at +z
      const P = (r: number, y: number, o = 0): [number, number, number] => [s * r + c * o, y, c * r - s * o]
      legs.push(rod(P(1.75, 1.75), P(2.85, 0.2), 0.1, 0.075), rod(P(1.5, 1.05, 0.35), P(2.35, 0.78), 0.055), rod(P(1.5, 1.05, -0.35), P(2.35, 0.78), 0.055), at(new CylinderGeometry(0.15, 0.15, 0.5, 12), P(2.3, 0.97), [0.62 * c, 0, -0.62 * s]))
      feet.push(at(new CylinderGeometry(0.28, 0.48, 0.14, 20), P(2.85, 0.08)), at(new SphereGeometry(0.15, 12, 8), P(2.85, 0.2)))
      const b = (i / 5) * Math.PI * 2 + Math.PI, bs = Math.sin(b), bc = Math.cos(b)
      const tp: [number, number, number] = [bs * 1.98, 1.4, bc * 1.98]
      tanks.push(at(new SphereGeometry(0.52, 28, 20), tp))
      bands.push(at(new TorusGeometry(0.525, 0.03, 6, 32), tp, [0, b, 0]), at(new TorusGeometry(0.525, 0.03, 6, 32), tp, [Math.PI / 2, 0, 0]))
    }
    add(merge(tanks), tank)
    add(merge([...legs, ...bands, at(new TorusGeometry(2.02, 0.05, 8, 10), [0, 1.62, 0], [Math.PI / 2, 0, Math.PI / 10]), at(new TorusGeometry(1.36, 0.06, 8, 40), [0, 2.38, 0], [Math.PI / 2, 0, 0])]), bronze)
    add(merge([
      ...feet, at(new CylinderGeometry(1.2, 0.75, 0.3, 20), [0, 0.82, 0]),
      box(1.9, 0.86, 0.3, [0, 1.46, 1.92], [-0.05, 0, 0]), // bay mouth above the ramp
      rod([0, 1.9, -1.55], [0, 5.0, -1.5], 0.07, 0.035), rod([0.5, 2.0, -1.4], [0, 3.3, -1.52], 0.025), rod([-0.5, 2.0, -1.4], [0, 3.3, -1.52], 0.025),
      at(new CylinderGeometry(0.2, 0.2, 0.05, 14), [0, 4.94, -1.5]), at(new CylinderGeometry(0.2, 0.2, 0.05, 14), [0, 5.27, -1.5]),
    ]), dark)

    // Ramp, hinged at the bay sill.
    const slats = [box(RAMP_HALF * 2, 0.07, 2.3, [0, 0, 1.15]), box(0.1, 0.16, 2.3, [-RAMP_HALF, 0.05, 1.15]), box(0.1, 0.16, 2.3, [RAMP_HALF, 0.05, 1.15])]
    for (let i = 0; i < 9; i++) slats.push(box(RAMP_HALF * 2 - 0.1, 0.045, 0.06, [0, 0.05, 0.15 + i * 0.25]))
    add(merge(slats), bronze, this.ramp)
    this.ramp.position.set(0, 1.0, 1.82)
    this.root.add(this.ramp)

    const plate = merge([box(1.05, 0.05, 1.35, [0, 0, 0.7]), box(0.06, 0.12, 1.3, [-0.32, -0.05, 0.68]), box(0.06, 0.12, 1.3, [0.32, -0.05, 0.68])])
    this.plates = new InstancedMesh(plate, tank, 10)
    this.plates.castShadow = true
    this.plates.frustumCulled = false
    this.root.add(this.plates)

    const cloth = new MeshStandardMaterial({ color: '#c9b48c', roughness: 0.6, metalness: 0.25, side: DoubleSide, flatShading: true })
    cloth.onBeforeCompile = (sh) => {
      sh.uniforms.uInflate = this.inflate
      sh.uniforms.uWob = this.wob
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aFold; uniform float uInflate, uWob; varying float vGore;')
        .replace('#include <begin_vertex>', `
          float up = smoothstep(0., .45, uInflate), fat = smoothstep(.18, 1., uInflate);
          vec3 transformed = vec3(mix(aFold.xz, position.xz, fat), mix(aFold.y, position.y, up)).xzy;
          float ang = atan(position.z, position.x);
          float slack = up * (1. - fat);
          transformed.xz *= 1. + slack * .45 * sin(ang * 5. + position.y * 1.3 + uWob * 3.);
          transformed.xz += vec2(sin(uWob * 2.1 + position.y * .3), cos(uWob * 1.7)) * .12 * up;
          vGore = ang;`)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGore;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float gore = step(.5, fract(vGore * 5. / 6.28318));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .075, .025), gore);
          diffuseColor.rgb *= .55 + .45 * smoothstep(0., .1, abs(fract(vGore * 10. / 3.14159) - .5));`)
    }
    const bag = add(balloon(), cloth)
    bag.frustumCulled = false
    const tg = new BufferGeometry()
    tg.setAttribute('position', new BufferAttribute(new Float32Array(TIES * 6), 3))
    this.ties = new LineSegments(tg, new LineBasicMaterial({ color: '#1a1410' }))
    this.ties.frustumCulled = false
    this.root.add(this.ties)

    this.lamp = std('#fff0d0', 0.4, 0)
    this.lamp.emissive.set('#ffb45a')
    const bulb = add(merge([at(new CylinderGeometry(0.15, 0.15, 0.28, 14), LAMP)]), this.lamp)
    bulb.castShadow = false
    this.glow.group.position.set(...LAMP)
    this.light.position.set(LAMP[0], LAMP[1] - 0.6, LAMP[2] + 0.8)
    this.root.add(this.glow.group, this.light)
  }

  event(e: GameEvent, s: Stage) {
    const [dr, dg, db] = s.look.dust
    if (e.type === 'landed') {
      const n = e.hard ? 60 : 40
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283, sp = (e.hard ? 15 : 10) * (0.7 + Math.random() * 0.5)
        s.fx.spawn(PUFF, Math.cos(a) * 2.6, 0.5, Math.sin(a) * 2.6, Math.cos(a) * sp, 0.8, Math.sin(a) * sp, 2.6, 0.8, 3.1, dr, dg, db, 0.75, 0, 1.7)
      }
      if (e.hard) s.fx.burst(CHIP, 30, 0, 0.6, 0, 9, 1.8, 0.1, 0.1, 0.07, 0.045, 0.03, 1, 8, 0.5)
      this.squashV = e.hard ? -5 : -2.6
      s.shake(e.hard ? 1 : 0.55)
    } else if (e.type === 'launch') {
      for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283; s.fx.spawn(PUFF, Math.cos(a) * 2, 0.4, Math.sin(a) * 2, Math.cos(a) * 7, 0.7, Math.sin(a) * 7, 2.6, 0.7, 2.8, dr, dg, db, 0.7, 0, 1.6) }
      s.shake(0.5)
    }
  }

  update(s: Stage) {
    const { run, dt } = s, c = run.craft, air = s.mode === 'descent' || s.mode === 'ascent'
    const x = air ? c.x : 0, z = air ? c.z : 0
    const gy = groundHeight(0, 0, s.seed)
    if (dt > 0) {
      const tx = air ? clamp((x - this.lastX) / dt * 0.025, -0.3, 0.3) : 0, tz = air ? clamp((z - this.lastZ) / dt * 0.025, -0.3, 0.3) : 0
      this.tilt.x += (tx - this.tilt.x) * ease(3, dt)
      this.tilt.y += (tz - this.tilt.y) * ease(3, dt)
      this.squashV += (-this.squash * 160 - this.squashV * 13) * dt
      this.squash += this.squashV * dt
    }
    this.lastX = x; this.lastZ = z
    const sway = air ? Math.sin(s.time * 1.3) * 0.035 * clamp(s.altitude / 15) : 0
    this.root.position.set(x, gy + s.altitude + clamp(this.squash, -0.45, 0.15), z)
    this.root.rotation.set(this.tilt.y + sway, s.rampYaw, -this.tilt.x + sway * 0.7, 'YXZ')

    this.openTo = s.mode === 'descent' ? (c.braking ? 1 : 0.16) : 0
    const o = this.open < 0 ? this.openTo : this.open + (this.openTo - this.open) * ease(7, dt)
    if (Math.abs(o - this.open) > 1e-4) {
      this.open = o
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283 + 0.314
        q.setFromAxisAngle(Y, a).multiply(q2.setFromAxisAngle(X, -2.35 + o * 2.15)) // from flat on the shoulder to flung outward
        this.plates.setMatrixAt(i, m.compose(v.set(Math.sin(a) * 1.98, 1.86, Math.cos(a) * 1.98), q, one))
      }
      this.plates.instanceMatrix.needsUpdate = true
    }

    const down = air ? 0 : 1
    this.rampDown += (down - this.rampDown) * ease(down ? 9 : 5, dt)
    this.ramp.scale.z = 0.42 + 0.58 * this.rampDown // telescopes when stowed
    this.ramp.rotation.x = -1.5 + this.rampDown * (1.5 + 0.43)

    const inf = s.mode === 'ascent' ? 0.25 + 0.75 * smooth(0, 1.6, run.phaseTime) : s.mode === 'show' || s.mode === 'descent' ? 0 : run.launchCharge * 0.25
    this.inflate.value += (inf - this.inflate.value) * ease(7, dt)
    this.wob.value = s.time
    const up = smooth(0, 0.45, this.inflate.value)
    this.ties.visible = up > 0.05
    const p = this.ties.geometry.attributes.position as BufferAttribute
    for (let i = 0; i < TIES; i++) {
      const a = (i / TIES) * 6.283, r = 1.32, r2 = 0.5 + 1.5 * smooth(0.18, 1, this.inflate.value)
      p.setXYZ(i * 2, Math.cos(a) * r, 2.4, Math.sin(a) * r)
      p.setXYZ(i * 2 + 1, Math.cos(a) * r2, 2.42 + (BAG_FOOT + 0.7 - 2.42) * up, Math.sin(a) * r2)
    }
    p.needsUpdate = true

    // Beacon: a slow double beat, urgent while charging the launch.
    const rate = run.launchCharge > 0 ? 3 : 0.55, ph = (s.time * rate) % 1
    const beat = 0.3 + 0.7 * Math.max(Math.exp(-ph * 9), ph > 0.2 ? 0.8 * Math.exp(-(ph - 0.2) * 7) : 0)
    this.glow.power.value = beat * (air ? 0.5 : 1)
    this.lamp.emissiveIntensity = 1 + beat * 7
    this.light.intensity = beat * 22
    s.lampWorld.copy(v2.set(...LAMP)).applyMatrix4(this.root.matrixWorld)
  }
}
