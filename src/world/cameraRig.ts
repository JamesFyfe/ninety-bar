import { Vector3 } from 'three'
import { groundHeight } from '../game/terrain'
import { clamp, ease, smooth, wrapAngle } from './geo'
import type { Mode, Stage } from './stage'

const pos = new Vector3(), look = new Vector3()

const LANDER_CLEAR = 4.8 // the camera stays outside this radius of the lander where it can
const MIN_BACK = 3.2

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
  private mode: Mode | null = null

  update(s: Stage) {
    const { run, dt } = s
    if (s.mode !== this.mode) {
      // Cut in and out of the menus; glide between phases of a run.
      const cut = this.mode === null || this.mode === 'show' || s.mode === 'show'
      this.blend = cut ? 1 : 0
      this.fromPos.copy(this.at)
      this.fromAim.copy(this.aim)
      if (s.mode === 'surface') { this.yaw = run.rover.heading; this.y = groundHeight(run.rover.x, run.rover.z, s.seed); this.room = MIN_BACK }
      this.mode = s.mode
    }
    this[s.mode](s)
    const floor = groundHeight(pos.x, pos.z, s.seed) + (s.mode === 'ascent' ? 0.7 : 1.1)
    if (pos.y < floor) pos.y = floor

    this.blend = Math.min(1, this.blend + dt / 1.1)
    const k = smooth(0, 1, this.blend)
    this.at.lerpVectors(this.fromPos, pos, k)
    this.aim.lerpVectors(this.fromAim, look, k)
    if (k < 1) this.at.y = Math.max(this.at.y, groundHeight(this.at.x, this.at.z, s.seed) + 1)

    const cam = s.camera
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

  private surface(s: Stage) {
    const r = s.run.rover, dt = s.dt
    this.yaw += wrapAngle(r.heading - this.yaw) * ease(3.4, dt)
    this.y += (groundHeight(r.x, r.z, s.seed) - this.y) * ease(5, dt)
    const lost = s.run.phase === 'lost' ? smooth(0, 2.2, s.run.phaseTime) : 0
    this.near += ((r.drilling || s.run.repair ? 1 : s.run.nearDeposit !== null ? 0.45 : 0) - this.near) * ease(2.2, dt)
    // While working, slide in and to the drill side so the tool and the find are both in frame.
    const yaw = this.yaw, fx = Math.sin(yaw), fz = -Math.cos(yaw)
    const x = r.x, z = r.z
    const free = 8 - this.near * 3.4 - lost * 1.6
    // Pull in fast when the lander gets in the way, drift back out slowly.
    const room = roomBehind(x, z, fx, fz, free)
    this.room += (room - this.room) * ease(room < this.room ? 9 : 2.5, dt)
    const back = Math.min(free, this.room), squeeze = free - back
    const side = 1.3 + this.near * 3 + lost * 2
    pos.set(x - fx * back - fz * side, this.y + 4.7 - this.near * 1.6 - lost * 0.8 + squeeze * 0.35, z - fz * back + fx * side)
    // keep the line of sight over any rise between camera and rover
    const mid = groundHeight((pos.x + x) / 2, (pos.z + z) / 2, s.seed) + 0.9, line = (pos.y + this.y + 1.2) / 2
    if (line < mid) pos.y += (mid - line) * 2
    const ahead = 3.4 * (1 - this.near * 0.5) * (1 - lost)
    look.set(x + fx * ahead, this.y + 1.7, z + fz * ahead)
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
