import { Vector3, type PerspectiveCamera } from 'three'
import { groundHeight } from '../game/terrain'
import { clamp, ease, smooth, wrapAngle } from './geo'
import type { Mode, Stage } from './stage'

const pos = new Vector3(), look = new Vector3(), v = new Vector3()

const LANDER_CLEAR = 4.8 // the camera stays outside this radius of the lander where it can
const MIN_BACK = 3.2
const HEART_CLEAR = 8 // it goes round the heart, never through it

/** How far behind (x, z) the camera can sit, looking along (fx, fz), before it enters the lander. */
function roomBehind(x: number, z: number, fx: number, fz: number, wanted: number) {
  const toward = x * fx + z * fz // > 0 when the lander is behind the rover
  const outside = x * x + z * z - LANDER_CLEAR * LANDER_CLEAR
  if (toward <= 0) return wanted
  if (outside <= 0) return MIN_BACK
  const disc = toward * toward - outside
  return disc <= 0 ? wanted : clamp(toward - Math.sqrt(disc), MIN_BACK, wanted)
}

export class CameraRig {
  private at = new Vector3()
  private aim = new Vector3()
  private fromPos = new Vector3()
  private fromAim = new Vector3()
  private blend = 1
  private yaw = 0
  private y = 0
  private near = 0
  private room = 8
  private swing = 0; private lift = 0; private awe = 0
  private mode: Mode | null = null
  private up = 0; private framed = 0

  update(s: Stage) {
    const { run, dt } = s
    if (s.mode !== this.mode) {
      // Cut in and out of the menus; glide between phases of a run.
      const cut = this.mode === null || this.mode === 'show' || s.mode === 'show'
      this.blend = cut ? 1 : 0
      this.fromPos.copy(this.at)
      this.fromAim.copy(this.aim)
      if (s.mode === 'surface') { this.yaw = run.rover.heading; this.y = groundHeight(run.rover.x, run.rover.z, s.seed); this.room = MIN_BACK; this.swing = this.lift = this.awe = 0 }
      this.mode = s.mode
    }
    if (s.mode !== 'station') this[s.mode](s)
    const floor = groundHeight(pos.x, pos.z, s.seed) + (s.mode === 'ascent' ? 0.7 : 1.1)
    if (pos.y < floor) pos.y = floor

    this.blend = Math.min(1, this.blend + dt / 1.1)
    const k = smooth(0, 1, this.blend)
    this.at.lerpVectors(this.fromPos, pos, k)
    this.aim.lerpVectors(this.fromAim, look, k)
    if (k < 1) this.at.y = Math.max(this.at.y, groundHeight(this.at.x, this.at.z, s.seed) + 1)

    const cam = s.camera
    this.frame(cam, s.mode === 'surface')
    cam.position.copy(this.at)
    cam.up.set(0, 1, 0)
    cam.lookAt(this.aim)
    if (!s.reduced && s.trauma > 0.001) {
      const a = s.trauma * s.trauma, t = s.time
      cam.position.x += Math.sin(t * 47.3) * 0.16 * a
      cam.position.y += Math.sin(t * 53.9 + 1.3) * 0.16 * a
      cam.rotateZ(Math.sin(t * 38.1 + 4) * 0.02 * a)
      cam.rotateX(Math.sin(t * 43.7 + 2) * 0.014 * a)
    }
    cam.updateMatrixWorld()
  }

  /** Tall screens see wider, and small ones lift the picture so the rover stands clear of the thumb controls. */
  private frame(cam: PerspectiveCamera, driving: boolean) {
    const tall = clamp((1.3 - cam.aspect) / 0.75), touch = driving && matchMedia('(pointer: coarse)').matches
    const fov = 58 + tall * 12, up = touch ? (cam.aspect < 1 ? 0.09 : 0.04) : 0
    this.up += (up - this.up) * 0.08
    if (Math.abs(up - this.up) < 0.001) this.up = up
    if (cam.fov === fov && this.framed === this.up + cam.aspect) return
    cam.fov = fov
    this.framed = this.up + cam.aspect
    if (this.up) cam.setViewOffset(1000 * cam.aspect, 1000, 0, 1000 * this.up, 1000 * cam.aspect, 1000)
    else { cam.clearViewOffset(); cam.updateProjectionMatrix() }
  }

  private surface(s: Stage) {
    const { run, dt, seed, rover } = s, r = run.rover, x = rover.x, z = rover.z
    this.yaw += wrapAngle(r.heading - this.yaw) * ease(3.4, dt)
    const gy = groundHeight(x, z, seed)
    this.y += (gy - this.y) * ease(5, dt)
    const lost = run.phase === 'lost' ? smooth(0, 2.2, run.phaseTime) : 0
    this.near += ((r.drilling || run.repair ? 1 : run.nearDeposit !== null ? 0.45 : 0) - this.near) * ease(2.2, dt)
    // Step back and look up at the heart.
    const h = run.heart, hd = h ? Math.hypot(h.x - x, h.z - z) : 99
    const calm = h?.stage === 'sealed' || h?.stage === 'waiting' // after that, look where you are going
    this.awe += ((calm && hd < 26 ? 1 - smooth(14, 26, hd) : 0) - this.awe) * ease(1.4, dt)
    const near = this.near * (1 - this.awe)
    const free = 8 - near * 3.4 - lost * 1.6 + this.awe * 2.5, tall = 4.7 - near * 1.6 - lost * 0.8 + this.awe * 0.3

    // Where the ground behind climbs, a camera that only rises ends up looking straight down. So look for a place to
    // stand: swing round the rover, and come closer, until the sight line is shallow again.
    let best = 0, bestCost = Infinity, bestBack = free
    for (let i = -5; i <= 5; i++) {
      const o = i * 0.3, a = this.yaw + o, fx = Math.sin(a), fz = -Math.cos(a), reach = roomBehind(x, z, fx, fz, free)
      for (let k = 0; k < 3; k++) {
        const back = Math.max(MIN_BACK, reach * (1 - k * 0.24))
        const cx = x - fx * back, cz = z - fz * back
        const need = Math.max(gy + tall, groundHeight(cx, cz, seed) + 1.3, 2 * groundHeight((cx + x) / 2, (cz + z) / 2, seed) - gy + 0.7)
        const steep = Math.max(0, Math.atan2(need - gy - 1.2, back) - 0.5)
        const cost = steep * steep * 9 + o * o * 0.22 + k * 0.09 + Math.abs(o - this.swing) * 0.07 + (reach < free - 0.5 ? 0.04 * (free - reach) : 0)
          + (hd < 24 ? 0.12 * Math.max(0, HEART_CLEAR - Math.hypot(cx - h!.x, cz - h!.z)) ** 2 : 0)
        if (cost < bestCost) { bestCost = cost; best = o; bestBack = back }
      }
    }
    this.swing += (best - this.swing) * ease(hd < 18 ? 4 : 1.7, dt)
    const yaw = this.yaw + this.swing, fx = Math.sin(yaw), fz = -Math.cos(yaw)
    // Pull in fast when something gets in the way, drift back out slowly.
    const room = Math.min(roomBehind(x, z, fx, fz, free), bestBack)
    this.room += (room - this.room) * ease(room < this.room ? 9 : 2.5, dt)
    const back = Math.min(free, this.room), squeeze = free - back
    // While working, slide in and to the drill side so the tool and the find are both in frame.
    const side = (1.3 + near * 3 + lost * 2) * (1 - Math.min(1, Math.abs(this.swing) * 0.7))
    pos.set(x - fx * back - fz * side, this.y + tall + squeeze * 0.12, z - fz * back + fx * side)
    if (h && hd < 24) {
      const ox = pos.x - h.x, oz = pos.z - h.z, d = Math.hypot(ox, oz) || 1, out = Math.max(1, (HEART_CLEAR - 1) / d)
      pos.x = h.x + ox * out; pos.z = h.z + oz * out
    }
    // keep the line of sight over any rise between camera and rover
    const mid = groundHeight((pos.x + x) / 2, (pos.z + z) / 2, seed) + 0.9, line = (pos.y + this.y + 1.2) / 2
    if (line < mid) pos.y += (mid - line) * 2
    pos.y = Math.max(pos.y, groundHeight(pos.x, pos.z, seed) + 1.1)
    // Aim ahead along the ground's own slope, never so far down that the horizon leaves the frame.
    const ahead = 3.4 * (1 - near * 0.5) * (1 - lost), hx = Math.sin(this.yaw + this.swing * 0.6), hz = -Math.cos(this.yaw + this.swing * 0.6)
    const rise = clamp(groundHeight(x + hx * 7, z + hz * 7, seed) - gy, -1.5, 5) * 0.3
    look.set(x + hx * ahead, this.y + 1.7 + rise, z + hz * ahead)
    if (this.awe > 0.01 && h && s.heart) { v.set(h.x, s.heart.group.position.y + 5, h.z); look.lerp(v, this.awe * 0.36) }
    const flat = Math.hypot(look.x - pos.x, look.z - pos.z), least = pos.y - flat * 0.42 // 23 degrees down at most
    this.lift += (Math.max(0, least - look.y) * (1 - near * 0.5) - this.lift) * ease(6, dt)
    look.y += this.lift
  }

  private descent(s: Stage) {
    const f = s.altFrac, l = s.lander.root.position, a = 0.75 + s.time * 0.05
    const low = 1 - smooth(20, 160, s.altitude)
    const d = 13.5 - low * 1.5, h = 2.2 + low * 5.2 + f * 0.6
    pos.set(l.x + Math.sin(a) * d, l.y + h, l.z + Math.cos(a) * d)
    look.set(l.x, l.y + 1.9 - low * 1.2, l.z)
  }

  private ascent(s: Stage) {
    const l = s.lander.root.position, t = s.run.phaseTime
    const a = s.rampAngle + 0.7, lag = clamp(s.altitude * 0.62, 0, 40)
    pos.set(l.x + Math.sin(a) * 14.5, 1.1 + (l.y - s.altitude) + (s.altitude - lag), l.z + Math.cos(a) * 14.5)
    look.set(l.x, l.y + 3 + Math.min(4, t * 1.5), l.z)
  }

  private show(s: Stage) {
    const a = s.rampAngle + 0.85 + s.time * (s.reduced ? 0.012 : 0.04)
    pos.set(Math.sin(a) * 14.5, 2.9 + Math.sin(s.time * 0.09) * 0.7, Math.cos(a) * 14.5)
    look.set(0, 2.6, 0)
  }
}
