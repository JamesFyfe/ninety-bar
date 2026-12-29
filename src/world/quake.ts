// The ground giving way: a shudder, dust off every slope, pebbles hopping, and after the choice the canyon walls coming down.
import { Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, IcosahedronGeometry } from 'three'
import { groundHeight } from '../game/terrain'
import { CHIP, PUFF } from './particles'
import type { Look } from './look'
import type { Stage } from './stage'

const N = 26
const p = new Vector3(), q = new Quaternion(), sc = new Vector3(), axis = new Vector3(), m = new Matrix4()

export class Quake {
  group = new Group()
  private rocks: InstancedMesh
  private pos = new Float32Array(N * 3); private vel = new Float32Array(N * 3)
  private size = new Float32Array(N); private life = new Float32Array(N); private spin = new Float32Array(N)
  private next = 0; private due = 0; private dust = 0; private level = 0; private any = true

  constructor(look: Look) {
    const g = new IcosahedronGeometry(1, 1), a = g.attributes.position
    for (let i = 0; i < a.count; i++) { const k = 0.8 + 0.35 * Math.abs(Math.sin(a.getX(i) * 7.1 + a.getY(i) * 5.3 + a.getZ(i) * 3.7)); a.setXYZ(i, a.getX(i) * k, a.getY(i) * k * 0.8, a.getZ(i) * k) }
    this.rocks = new InstancedMesh(g, new MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), N)
    ;(this.rocks.material as MeshStandardMaterial).color.setRGB(look.rock[0] * 1.4, look.rock[1] * 1.4, look.rock[2] * 1.4)
    this.rocks.castShadow = true
    this.rocks.frustumCulled = false
    this.group.add(this.rocks)
  }

  /** Rocks only ever start on slopes well away from the rover, and never fall on it: it is scenery, not a hazard. */
  private drop(s: Stage) {
    const f = s.focus, a = Math.random() * 6.283, d = 14 + Math.random() * 34
    const x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d, y = groundHeight(x, z, s.seed), e = 1.5
    const gx = groundHeight(x + e, z, s.seed) - groundHeight(x - e, z, s.seed), gz = groundHeight(x, z + e, s.seed) - groundHeight(x, z - e, s.seed)
    const slope = Math.hypot(gx, gz) / (2 * e)
    if (slope < 0.3) return
    const i = this.next
    this.next = (i + 1) % N
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y + 1; this.pos[i * 3 + 2] = z
    this.vel[i * 3] = -gx * 1.4; this.vel[i * 3 + 1] = 2; this.vel[i * 3 + 2] = -gz * 1.4
    this.size[i] = 0.25 + Math.random() * Math.random() * 1.5
    this.life[i] = 4.5
    this.spin[i] = Math.random() * 6
  }

  update(s: Stage) {
    const { run, dt, fx, focus: f } = s
    const leaving = s.escaping && s.mode === 'surface'
    const on = s.mode === 'surface' && run.quake > 0 ? 1 : 0
    this.level += ((on ? 1 : leaving ? 0.45 : 0) - this.level) * Math.min(1, dt * 5)
    const k = this.level
    if (k > 0.02) {
      s.shake(dt * k * 3.1)
      const [r, g, b] = s.look.dust
      for (this.dust += dt * 60 * k; this.dust > 1; this.dust--) {
        const a = Math.random() * 6.283, d = 3 + Math.random() * 26, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d, y = groundHeight(x, z, s.seed)
        if (Math.random() < 0.45) fx.spawn(CHIP, x, y + 0.08, z, (Math.random() - 0.5) * 2, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 2, 1, 0.08, 0.08, s.look.rock[0] * 2.2, s.look.rock[1] * 2.2, s.look.rock[2] * 2.2, 1, 9, 0.3)
        else fx.spawn(PUFF, x, y + 0.2, z, (Math.random() - 0.5) * 1.5, 0.9, (Math.random() - 0.5) * 1.5, 2.6, 0.6, 3, r * 1.3, g * 1.5, b * 1.6, 0.75, 0, 0.7)
      }
      for (this.due += dt * (leaving ? 9 : 5) * k; this.due > 1; this.due--) this.drop(s)
    }
    let moving = false
    for (let i = 0; i < N; i++) {
      const j = i * 3
      if (this.life[i] > 0) {
        moving = true
        this.life[i] -= dt
        this.vel[j + 1] -= 9 * dt
        for (let c = 0; c < 3; c++) this.pos[j + c] += this.vel[j + c] * dt
        const x = this.pos[j], z = this.pos[j + 2], y = groundHeight(x, z, s.seed) + this.size[i] * 0.55
        // turn aside before reaching the rover
        const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz)
        if (d < 6) { this.vel[j] += (dx / d) * 40 * dt; this.vel[j + 2] += (dz / d) * 40 * dt }
        if (this.pos[j + 1] < y) {
          this.pos[j + 1] = y
          if (this.vel[j + 1] < -4) fx.spawn(PUFF, x, y, z, 0, 0.8, 0, 1.8, 0.4, 1.2 + this.size[i], s.look.dust[0], s.look.dust[1], s.look.dust[2], 0.5, 0, 1)
          this.vel[j + 1] *= -0.38
          const e = 0.8, drag = Math.exp(-dt * 1.4)
          this.vel[j] = (this.vel[j] - (groundHeight(x + e, z, s.seed) - groundHeight(x - e, z, s.seed)) * 9 * dt) * drag
          this.vel[j + 2] = (this.vel[j + 2] - (groundHeight(x, z + e, s.seed) - groundHeight(x, z - e, s.seed)) * 9 * dt) * drag
        }
        this.spin[i] += Math.hypot(this.vel[j], this.vel[j + 2]) * dt / Math.max(0.3, this.size[i])
      }
      const size = this.size[i] * Math.min(1, Math.max(0, this.life[i]) * 2)
      axis.set(this.vel[j + 2], 0.01, -this.vel[j]).normalize()
      this.rocks.setMatrixAt(i, m.compose(p.set(this.pos[j], this.pos[j + 1], this.pos[j + 2]), q.setFromAxisAngle(axis, this.spin[i]), sc.set(size, size, size)))
    }
    if (moving || this.any) this.rocks.instanceMatrix.needsUpdate = true
    this.rocks.visible = moving
    this.any = moving
  }
}
