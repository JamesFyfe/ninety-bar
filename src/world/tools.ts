// What the five tools look like: foam, jets, flare, anchor and kite.
import {
  AdditiveBlending, CapsuleGeometry, ConeGeometry, CylinderGeometry, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, PointLight, Quaternion, ShaderMaterial,
  SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three'
import { groundHeight } from '../game/terrain'
import type { GameEvent } from '../game/types'
import { CARGO } from './finds'
import { at, clamp, ease, merge, rng, rod, smooth } from './geo'
import { Glow } from './glow'
import { CHIP, PUFF, SPARK } from './particles'
import type { Stage } from './stage'

const BLOBS = 30, FOAM_LIFE = 14
const v = new Vector3(), v2 = new Vector3(), q = new Quaternion(), m = new Matrix4(), Y = new Vector3(0, 1, 0)

export class Tools {
  /** in the world: flare and kite */
  group = new Group()
  /** on the rover's body: foam, flames, spikes */
  mount = new Group()
  private foam: InstancedMesh
  private foamAt: { p: Vector3; s: number; d: number }[] = []
  private foamAge = 99
  private flames: ShaderMaterial
  private jet = new Group()
  private jetPower = 0; private jetDust = 0
  private spikes: Group[] = []
  private drive = 0; private wasAnchor = false
  private flare = new Group()
  private flareGlow = new Glow('#ffd9a0', 6, 7, 0.06, 0)
  private flareOn = false; private flareAge = 0; private smoke = 0
  /** shared with lightning: one light high above the ground */
  light = new PointLight(0xffdcae, 0, 170, 1)
  private kite = new Group()
  private kiteDir = new Vector3(); private kiteAge = 99; private banked = 0
  private pods: InstancedMesh

  constructor() {
    // Foam: soft lumps that swell on the hull, then dry and shrink away.
    const r = rng(41)
    this.foam = new InstancedMesh(new SphereGeometry(1, 14, 10), new MeshStandardMaterial({ color: '#f2efe2', roughness: 0.95 }), BLOBS)
    for (let i = 0; i < BLOBS; i++) {
      const patch = i % 3, a = [2.5, 0.35, -1.9][patch] + (r() - 0.5) * 0.75, e = [0.75, 0.3, 0.55][patch] + (r() - 0.5) * 0.65
      this.foamAt.push({ p: new Vector3(Math.sin(a) * Math.cos(e) * 0.84, 1.42 + Math.sin(e) * 0.8, Math.cos(a) * Math.cos(e) * 0.87), s: 0.09 + r() * 0.13, d: r() * 0.5 })
    }
    this.foam.castShadow = true
    this.foam.frustumCulled = false
    this.foam.visible = false

    // Jets: two short blue-white flames under the rack.
    this.flames = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
      vertexShader: 'varying float vL; varying vec3 vN2, vV; uniform float uPower, uTime; void main(){ vL = position.z; vec3 p = position; p.xy *= 1. + .12 * sin(uTime * 60. + position.z * 9.); p.z *= .4 + .6 * uPower; vec4 mv = modelViewMatrix * vec4(p, 1.); vN2 = normalMatrix * normal; vV = mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vL; varying vec3 vN2, vV; uniform float uPower; void main(){ float e = abs(dot(normalize(vN2), normalize(vV))); float k = clamp(vL / 2.6, 0., 1.); vec3 c = mix(vec3(3., 4.2, 6.), vec3(4., 1.3, .25), smoothstep(.05, .6, k)); gl_FragColor = vec4(c * pow(e, 1.6) * pow(1. - k, 1.3) * uPower, 1.); }',
    })
    for (const x of [-0.42, 0.42]) {
      const f = new Mesh(at(new ConeGeometry(0.22, 2.6, 18, 8, true), [0, 0, 1.3], [Math.PI / 2, 0, 0]), this.flames)
      f.position.set(x, 0.66, 1.32)
      f.renderOrder = 6
      this.jet.add(f)
    }
    this.jet.visible = false

    // Anchor: four spikes on outriggers, driven down past the wheels.
    const steel = new MeshStandardMaterial({ color: '#5b6066', roughness: 0.4, metalness: 0.85 }), band = new MeshStandardMaterial({ color: '#d9731f', roughness: 0.5, metalness: 0.1 })
    const spike = merge([rod([0, 1.25, 0], [0, 0, 0], 0.065, 0.065, 8), at(new CylinderGeometry(0.13, 0.13, 0.06, 10), [0, 1.25, 0]), at(new ConeGeometry(0.11, 0.42, 8), [0, -0.2, 0], [Math.PI, 0, 0]), at(new CylinderGeometry(0.2, 0.2, 0.04, 12), [0, 0.1, 0])])
    const sleeve = merge([at(new CylinderGeometry(0.1, 0.1, 0.34, 10), [0, 0.74, 0])])
    for (const [x, z] of [[-1.42, -0.56], [1.42, -0.56], [-1.42, 0.58], [1.42, 0.58]]) {
      const g = new Group(), a = new Mesh(spike, steel), b = new Mesh(sleeve, band)
      a.castShadow = b.castShadow = true
      const arm = new Mesh(rod([-x * 0.62, 0.42, -z * 0.35], [0, 0.72, 0], 0.05, 0.05, 6), steel)
      g.add(a, b, arm)
      g.position.set(x, 0.55, z)
      g.rotation.set(0, 0, x * 0.12)
      g.visible = false
      this.spikes.push(g)
      this.mount.add(g)
    }
    this.mount.add(this.foam, this.jet)

    // Flare: a burning point under a small ribbed canopy.
    const canopy = new Mesh(new SphereGeometry(1.3, 18, 8, 0, 6.283, 0, 1.25), new MeshStandardMaterial({ color: '#d8c9a8', roughness: 0.8, side: 2, emissive: '#ffb060', emissiveIntensity: 0.55 }))
    canopy.position.y = 1.9
    const lines = new Mesh(merge([0, 1, 2, 3].map((i) => rod([0, 0, 0], [Math.cos(i * 1.57) * 1.2, 2.3, Math.sin(i * 1.57) * 1.2], 0.018, 0.018, 4))), steel)
    this.flare.add(canopy, lines, this.flareGlow.group)
    this.flare.visible = false

    // Kite: a pleated balloon no bigger than the rover, with the rack's tubes slung under it.
    const gore = new LatheGeometry(Array.from({ length: 15 }, (_, i) => { const t = i / 14; return new Vector2(Math.max(0.01, 0.78 * Math.pow(Math.sin(t * Math.PI), 0.8) * (0.6 + 0.4 * t)), t * 1.7) }), 32), p = gore.attributes.position
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.07 * Math.pow(Math.abs(Math.cos(a * 4)), 5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) }
    gore.computeVertexNormals()
    const bag = new Mesh(gore, new MeshStandardMaterial({ color: '#e8792a', roughness: 0.55, side: 2 }))
    bag.position.y = 1.5
    const rig = new Mesh(merge([...[0, 1, 2, 3].map((i) => rod([Math.cos(i * 1.57) * 0.34, 0.3, Math.sin(i * 1.57) * 0.18], [Math.cos(i * 1.57) * 0.2, 1.65, Math.sin(i * 1.57) * 0.2], 0.014, 0.014, 4)), at(new TorusGeometry(0.4, 0.03, 6, 20), [0, 0.28, 0], [Math.PI / 2, 0, 0], [1, 0.6, 1])]), steel)
    const podMat = new MeshStandardMaterial({ roughness: 0.35 })
    this.pods = new InstancedMesh(new CapsuleGeometry(0.088, 0.2, 5, 12), podMat, 8)
    for (let i = 0; i < 8; i++) {
      this.pods.setMatrixAt(i, m.makeTranslation(-0.33 + (i % 4) * 0.22, 0.12 - Math.floor(i / 4) * 0.3, 0))
      this.pods.setColorAt(i, CARGO.basalt)
    }
    this.pods.frustumCulled = false
    bag.castShadow = true
    this.kite.add(bag, rig, this.pods)
    this.kite.visible = false
    this.group.add(this.flare, this.kite, this.light)
  }

  event(e: GameEvent, s: Stage) {
    if (e.type === 'tool' && e.tool === 'foam') this.sprayFoam(s)
    if (e.type === 'gust' && s.run.effects.anchor > 0) s.shake(0.1)
  }

  private sprayFoam(s: Stage) {
    this.foamAge = 0
    for (let i = 0; i < 46; i++) {
      const o = this.foamAt[i % BLOBS]
      v.copy(o.p).applyMatrix4(this.mount.matrixWorld)
      v2.copy(o.p).setY(o.p.y - 1.42).normalize().transformDirection(this.mount.matrixWorld)
      const k = 1.2 + Math.random() * 2.6
      s.fx.spawn(PUFF, v.x, v.y, v.z, v2.x * k, v2.y * k + 0.6, v2.z * k, 1.1, 0.12, 0.55, 1.05, 1.04, 0.97, 0.85, 1.5, 2.4)
    }
  }

  update(s: Stage) {
    const { run, dt, fx, time } = s, live = s.mode === 'surface', body = this.mount, r = s.rover.root.position

    // foam
    this.foamAge += dt
    this.foam.visible = live && this.foamAge < FOAM_LIFE
    if (this.foam.visible) {
      for (let i = 0; i < BLOBS; i++) {
        const o = this.foamAt[i], t = this.foamAge - o.d, k = Math.max(0.001, smooth(0, 0.45, t) * (1 + 0.15 * Math.sin(Math.min(t, 3) * 3)) * (1 - smooth(FOAM_LIFE - 4, FOAM_LIFE, t + o.d)))
        this.foam.setMatrixAt(i, m.compose(o.p, q.identity(), v.set(o.s * k, o.s * k * 0.85, o.s * k)))
      }
      this.foam.instanceMatrix.needsUpdate = true
    }

    // jets
    const jet = live && run.effects.jets > 0 ? 1 : 0
    this.jetPower += (jet - this.jetPower) * ease(jet ? 18 : 9, dt)
    this.jet.visible = this.jetPower > 0.02
    this.flames.uniforms.uPower.value = this.jetPower
    this.flames.uniforms.uTime.value = time
    if (jet) {
      s.shake(dt * 2)
      for (this.jetDust += dt * 60; this.jetDust > 1; this.jetDust--) {
        v.set((Math.random() - 0.5) * 1.1, 0.5, 1.9).applyMatrix4(body.matrixWorld)
        v2.set((Math.random() - 0.5) * 0.5, 0.12, 1).transformDirection(body.matrixWorld)
        const d = s.look.dust
        if (Math.random() < 0.4) fx.spawn(SPARK, v.x, v.y, v.z, v2.x * 10, 1 + Math.random() * 2, v2.z * 10, 0.5, 0.03, 0.01, 5, 2.4, 0.6, 1, 4, 1)
        else fx.spawn(PUFF, v.x, v.y, v.z, v2.x * 6, 0.8, v2.z * 6, 1.8, 0.3, 2, d[0], d[1], d[2], 0.65, 0, 1.6)
      }
    }

    // anchor: driven home when still, dragged half-raised when the rover insists on moving
    const hold = live && run.effects.anchor > 0, moving = Math.abs(run.rover.speed) > 0.6
    if (hold && !this.wasAnchor) {
      s.shake(0.45)
      for (const g of this.spikes) { v.setFromMatrixPosition(g.matrixWorld); const y = groundHeight(v.x, v.z, s.seed); fx.burst(CHIP, 8, v.x, y + 0.1, v.z, 4, 1, 0.07, 0.06, 0.05, 0.04, 0.03, 1, 9, 0.4); fx.burst(PUFF, 4, v.x, y + 0.2, v.z, 1.8, 1.2, 0.2, 0.9, s.look.dust[0], s.look.dust[1], s.look.dust[2], 0.6) }
    }
    this.wasAnchor = hold
    this.drive += ((hold ? (moving ? 0.55 : 1) : 0) - this.drive) * ease(hold ? 20 : 6, dt)
    for (const g of this.spikes) { g.visible = this.drive > 0.02; g.children[0].position.y = 0.35 - this.drive * 0.86; g.scale.setScalar(0.5 + 0.5 * Math.min(1, this.drive * 2)) }

    // flare
    const lit = live && run.effects.flare
    if (lit && !this.flareOn) { this.flareAge = 0; this.flare.position.copy(r).setY(r.y + 2); fx.burst(SPARK, 24, r.x, s.rover.height + 2.3, r.z, 5, 0.7, 0.03, 0.01, 6, 4, 2, 1, 2, 1) }
    this.flareOn = lit
    this.flare.visible = lit
    let power = 0
    if (lit) {
      this.flareAge += dt
      const up = 1 - Math.exp(-this.flareAge * 1.5), k = ease(this.flareAge < 4 ? 0.9 : 0.2, dt)
      // hangs ahead of where the rover is going, slow to follow, so it lights the way without sitting on the lens
      const h = run.rover.heading
      this.flare.position.x += (r.x + Math.sin(h) * 30 - this.flare.position.x) * k + Math.sin(time * 0.4) * dt * 0.3
      this.flare.position.z += (r.z - Math.cos(h) * 30 - this.flare.position.z) * k
      this.flare.position.y = s.rover.height + 2 + up * 11 + Math.sin(time * 0.7) * 0.5
      this.flare.rotation.set(Math.sin(time * 0.8) * 0.12, time * 0.1, Math.cos(time * 0.6) * 0.12)
      power = Math.min(1, this.flareAge * 2) * (s.reduced ? 1 : 0.92 + 0.08 * Math.sin(time * 23) * Math.sin(time * 7.3))
      this.flareGlow.power.value = power
      for (this.smoke += dt * 9; this.smoke > 1; this.smoke--) fx.spawn(this.smoke > 1.5 ? SPARK : PUFF, this.flare.position.x, this.flare.position.y - 0.2, this.flare.position.z, (Math.random() - 0.5) * 0.6, up < 0.95 ? -5 : -0.5, (Math.random() - 0.5) * 0.6, 2.4, 0.14, 0.7, 0.75, 0.6, 0.42, 0.35, 0, 0.6)
    }

    // the high light: the flare, or lightning when it strikes
    const f = s.bolts.flash
    if (f > 0.02) { this.light.color.setRGB(0.72, 0.84, 1); this.light.position.copy(s.bolts.at).setY(s.bolts.at.y + 9); this.light.intensity = f * (s.reduced ? 90 : 190) }
    else { this.light.color.setRGB(1, 0.84, 0.62); this.light.position.copy(this.flare.position); this.light.intensity = power * 170 }

    // kite
    if (run.banked.length < this.banked || !live) this.banked = run.banked.length
    if (run.banked.length > this.banked) {
      const n = Math.min(8, run.banked.length - this.banked)
      for (let i = 0; i < n; i++) this.pods.setColorAt(i, CARGO[run.banked[this.banked + i]])
      if (this.pods.instanceColor) this.pods.instanceColor.needsUpdate = true
      this.pods.count = n
      this.banked = run.banked.length
      this.kiteAge = 0
      v.set(0, 2.1, -0.5).applyMatrix4(body.matrixWorld)
      this.kiteDir.set(0, 0, -1).transformDirection(body.matrixWorld)
      this.kite.position.copy(v)
      fx.burst(PUFF, 16, v.x, v.y, v.z, 3, 1.3, 0.2, 1.1, 0.8, 0.8, 0.78, 0.6)
    }
    this.kiteAge += dt
    this.kite.visible = this.kiteAge < 13
    if (this.kite.visible) {
      const t = this.kiteAge, gx = Math.sin(run.gust.angle) * s.gust, gz = -Math.cos(run.gust.angle) * s.gust
      this.kite.children[0].scale.set(smooth(0, 0.9, t) * 0.95 + 0.05, smooth(0, 0.6, t) * 0.9 + 0.1, smooth(0, 0.9, t) * 0.95 + 0.05)
      this.kite.position.y += dt * (smooth(0.5, 2, t) * 3.1 + smooth(2, 7, t) * 4)
      this.kite.position.x += dt * (Math.sin(t * 0.9) * 0.35 + gx * 4 + this.kiteDir.x * 1.6)
      this.kite.position.z += dt * (Math.cos(t * 0.8) * 0.35 + gz * 4 + this.kiteDir.z * 1.6)
      this.kite.quaternion.setFromAxisAngle(Y, t * 0.35)
      this.kite.rotateZ(Math.sin(t * 1.7) * 0.09 * clamp(t))
    }
  }
}
