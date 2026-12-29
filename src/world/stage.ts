// The stage owns every system in the world for one run: builds them, steps them in order, frees them.
import { DirectionalLight, Group, HalfFloatType, Vector3, WebGLRenderTarget, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import type { GameEvent, GameState } from '../game/types'
import { live, onGameEvent, useApp } from '../runtime'
import { CameraRig } from './cameraRig'
import { Deposits } from './deposits'
import { Weather } from './fields'
import { disposeTree, ease } from './geo'
import { Ground } from './ground'
import { Haze } from './haze'
import { Lander } from './lander'
import { Particles } from './particles'
import { Rocks } from './rocks'
import { RoverModel } from './rover'
import { Vents } from './vents'

export type Mode = 'show' | 'descent' | 'surface' | 'ascent'

export class Stage {
  time = 0
  dt = 0
  mode: Mode = 'show'
  run: GameState = live.run
  seed = live.run.seed
  /** metres above the pad of the craft as drawn */
  altitude = 0
  /** altitude over the height the descent began at */
  altFrac = 0
  /** smoothed gust strength 0..1 */
  gust = 0
  trauma = 0
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  /** direction the ramp faces, from the lander toward where the rover starts */
  rampAngle = 0; rampYaw = 0; rampX = 0; rampZ = 1
  /** what the camera and local effects centre on */
  focus = new Vector3()
  lampWorld = new Vector3()

  haze: Haze
  ground: Ground
  fx: Particles
  rover = new RoverModel()
  lander = new Lander()
  private group = new Group()
  private rocks: Rocks
  private deposits: Deposits
  private vents: Vents
  private weather: Weather
  private rig = new CameraRig()
  private sun = new DirectionalLight(0xffe2c0, 1.5)
  private maxAlt = 0
  private off: () => void

  constructor(private gl: WebGLRenderer, scene: Scene, public camera: PerspectiveCamera) {
    this.haze = new Haze(scene, gl)
    this.ground = new Ground(this.run, gl)
    this.weather = new Weather(this.ground.height)
    this.fx = new Particles(this.seed)
    this.rocks = new Rocks(this.run)
    this.deposits = new Deposits(this.run)
    this.vents = new Vents(this.run)
    this.aimRamp()
    // A broad, weak overhead source: just enough to seat things on the ground.
    const sh = this.sun.shadow
    this.sun.castShadow = true
    sh.mapSize.set(1536, 1536)
    sh.camera.left = sh.camera.bottom = -20
    sh.camera.right = sh.camera.top = 20
    sh.camera.near = 1
    sh.camera.far = 70
    sh.radius = 7
    sh.bias = -0.0006
    sh.normalBias = 0.05
    sh.intensity = 0.5
    this.group.add(this.ground.group, this.rocks.group, this.deposits.group, this.vents.group, this.lander.root, this.rover.root, this.weather.group, this.fx.mesh, this.sun, this.sun.target)
    scene.add(this.group)
    this.scene = scene
    this.off = onGameEvent((e) => this.event(e))
    this.update(0)
    // Draw everything once, hidden parts included, into a target like the composer's so nothing hitches mid-run.
    const rt = new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: 4 }), prev = gl.getRenderTarget()
    const shown: Object3D[] = [], culled: Object3D[] = []
    this.group.traverse((o) => {
      if (!o.visible) { shown.push(o); o.visible = true }
      if (o.frustumCulled && !this.ground.group.children.includes(o)) { culled.push(o); o.frustumCulled = false }
    })
    gl.setRenderTarget(rt)
    gl.render(scene, camera)
    gl.setRenderTarget(prev)
    for (const o of shown) o.visible = false
    for (const o of culled) o.frustumCulled = true
    rt.dispose()
  }
  private scene: Scene

  shake(v: number) { this.trauma = Math.min(1, this.trauma + v) }

  private aimRamp() {
    const { x, z } = this.run.rover
    this.rampAngle = Math.hypot(x, z) > 1 ? Math.atan2(x, z) : 0
    this.rampYaw = this.rampAngle
    this.rampX = Math.sin(this.rampAngle)
    this.rampZ = Math.cos(this.rampAngle)
  }

  private event(e: GameEvent) {
    if (e.type === 'landed') this.aimRamp()
    if (e.type === 'gust') this.shake(0.3)
    this.lander.event(e, this)
    this.rover.event(e, this)
  }

  update(delta: number) {
    const run = (this.run = live.run)
    const dt = (this.dt = Math.min(delta, 0.05))
    this.time += dt
    const { screen } = useApp.getState()
    this.mode = screen !== 'playing' && screen !== 'paused' ? 'show'
      : run.phase === 'descent' ? 'descent' : run.phase === 'ascent' || run.phase === 'escaped' ? 'ascent' : 'surface'
    const air = this.mode === 'descent' || this.mode === 'ascent'
    this.altitude = air ? Math.max(0, run.craft.altitude) : 0
    this.maxAlt = Math.max(this.maxAlt, this.mode === 'descent' ? this.altitude : 0)
    this.altFrac = this.mode === 'descent' && this.maxAlt > 0 ? this.altitude / this.maxAlt : this.mode === 'ascent' ? Math.min(0.75, this.altitude / 160) : 0
    const g = this.mode === 'surface' && !run.gust.warning ? run.gust.strength : 0
    this.gust += (g - this.gust) * ease(6, dt)
    this.trauma = Math.max(0, this.trauma - dt * (0.9 + this.trauma))
    if (this.gust > 0.1) this.shake(dt * this.gust * 1.1)
    if (this.mode === 'descent') this.shake(dt * (run.craft.braking ? 1.5 : 0.8))

    this.rover.update(this)
    this.lander.update(this)
    if (this.mode === 'surface') this.focus.copy(this.rover.root.position).setY(0)
    else this.focus.copy(this.lander.root.position)
    this.rig.update(this)
    this.haze.update(this)
    this.vents.update(this)
    this.deposits.update(this)
    this.ground.update(this)
    this.rocks.update(this)
    this.weather.update(this)
    this.fx.update(dt)

    const f = this.focus, fy = this.mode === 'surface' ? this.rover.root.children[this.rover.root.children.length - 1].position.y : f.y
    this.sun.target.position.set(f.x, fy, f.z)
    this.sun.position.set(f.x + 9, fy + 34, f.z + 6)
    this.sun.intensity = 1.5 + this.haze.flash * 0.7
  }

  dispose() {
    this.off()
    this.scene.remove(this.group, this.haze.dome)
    disposeTree(this.group)
    disposeTree(this.haze.dome)
    this.haze.dispose()
    this.ground.dispose()
    this.gl.renderLists.dispose()
  }
}
