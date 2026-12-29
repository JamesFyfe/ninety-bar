// The stage owns every system in the world for one run: builds them, steps them in order, frees them.
import { DirectionalLight, Group, PointLight, Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { regionOf } from '../game/regions'
import type { GameEvent, GameState } from '../game/types'
import { live, onGameEvent, useApp } from '../runtime'
import { Bolts } from './bolts'
import { CameraRig } from './cameraRig'
import { Deposits } from './deposits'
import { Weather } from './fields'
import { disposeTree, ease } from './geo'
import { Ground } from './ground'
import { Haze } from './haze'
import { grownClear } from './grown'
import { Heart } from './heart'
import type { Kit } from './kit'
import { Lander } from './lander'
import { LOOKS, type Look } from './look'
import { Particles } from './particles'
import { Quake } from './quake'
import { Rocks } from './rocks'
import { RoverModel } from './rover'
import { Tools } from './tools'
import { Vents } from './vents'
import { Wreck } from './wreck'

export type Mode = 'show' | 'station' | 'descent' | 'surface' | 'ascent'

export class Stage {
  time = 0
  dt = 0
  mode: Mode = 'show'
  run: GameState = live.run
  seed = live.run.seed
  region = regionOf(live.run.seed)
  look: Look = LOOKS[this.region]
  /** metres above the pad of the craft as drawn */
  altitude = 0
  /** altitude over the height the descent began at */
  altFrac = 0
  /** smoothed gust strength 0..1 */
  gust = 0
  trauma = 0
  /** the choice has been made and the canyon is coming apart */
  escaping = false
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
  tools = new Tools()
  bolts = new Bolts()
  heart: Heart | null = null
  private wreck: Wreck | null = null
  private quake = new Quake(this.look)
  /** the one light that story finds, oddities and the heart take turns with */
  private hero = new PointLight(0x9fd2ff, 0, 34, 1.2)
  private group = new Group()
  private rocks: Rocks
  private deposits: Deposits
  private vents: Vents
  private weather: Weather
  private rig = new CameraRig()
  private sun = new DirectionalLight(0xffe2c0, 1.5)
  private maxAlt = 0
  private off: () => void

  constructor(private gl: WebGLRenderer, private scene: Scene, public camera: PerspectiveCamera, public kit: Kit) {
    this.haze = new Haze(scene)
    this.ground = new Ground(this.run, kit.ground)
    this.weather = new Weather(this.ground.height, this.look, this.seed)
    this.fx = new Particles(this.seed)
    this.rocks = new Rocks(this.run)
    this.deposits = new Deposits(this.run, kit)
    this.vents = new Vents(this.run)
    if (this.region === 'dunes') this.group.add((this.wreck = new Wreck(this.run)).group)
    if (this.region === 'rift') this.group.add((this.heart = new Heart()).group)
    this.rover.body.add(this.tools.mount)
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
    this.group.add(this.ground.group, this.rocks.group, this.deposits.group, this.vents.group, this.lander.root, this.rover.root, this.weather.group, this.fx.mesh, this.tools.group, this.bolts.group, this.quake.group, this.hero, this.sun, this.sun.target)
    scene.add(this.group)
    this.off = onGameEvent((e) => this.event(e))
    this.update(0)
    // Draw everything once, hidden parts included, so nothing hitches mid-run.
    kit.draw(scene, camera, this.group, this.ground.group)
  }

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
    this.tools.event(e, this)
    this.rover.event(e, this)
  }

  update(delta: number) {
    const run = (this.run = live.run)
    const dt = (this.dt = Math.min(delta, 0.05))
    this.time += dt
    const { screen } = useApp.getState()
    if (screen === 'station') { this.atStation(dt); return }
    if (this.mode === 'station') this.kit.perch.group.removeFromParent()
    this.group.visible = this.haze.dome.visible = true
    this.scene.environment = this.kit.env(this.region)
    this.scene.environmentIntensity = this.look.envPower
    this.escaping = run.heart?.stage === 'answer' || run.heart?.stage === 'silence'
    this.mode = screen !== 'playing' && screen !== 'paused' ? 'show'
      : run.phase === 'descent' ? 'descent' : run.phase === 'ascent' || run.phase === 'escaped' ? 'ascent' : 'surface'
    // Land that is still being built is hidden by cloud until the last third of the fall.
    this.ground.work(this.mode === 'descent' && run.craft.altitude > 120 ? 3 : 1e9)
    const air = this.mode === 'descent' || this.mode === 'ascent'
    this.altitude = air ? Math.max(0, run.craft.altitude) : 0
    this.maxAlt = Math.max(this.maxAlt, this.mode === 'descent' ? this.altitude : 0)
    this.altFrac = this.mode === 'descent' && this.maxAlt > 0 ? this.altitude / this.maxAlt : this.mode === 'ascent' ? Math.min(0.75, this.altitude / 160) : 0
    const g = this.mode === 'surface' && !run.gust.warning ? run.gust.strength : 0
    this.gust += (g - this.gust) * ease(6, dt)
    this.trauma = Math.max(0, this.trauma - dt * (0.9 + this.trauma))
    if (this.gust > 0.1) this.shake(dt * this.gust * (run.effects.anchor > 0 ? 0.4 : 1.1))
    if (this.mode === 'descent') this.shake(dt * (run.craft.braking ? 1.5 : 0.8))

    this.rover.update(this)
    this.lander.update(this)
    this.tools.update(this)
    if (this.mode === 'surface') this.focus.copy(this.rover.root.position).setY(0)
    else this.focus.copy(this.lander.root.position)
    this.rig.update(this)
    if (this.mode === 'surface') grownClear.value.copy(this.focus).setY(this.rover.height + 1.2).applyMatrix4(this.camera.matrixWorldInverse)
    else grownClear.value.set(0, 0, 0)
    this.haze.update(this)
    this.vents.update(this)
    this.bolts.update(this)
    this.deposits.update(this)
    this.heart?.update(this)
    this.quake.update(this)
    this.wreck?.update(this)
    this.ground.update(this)
    this.rocks.update(this)
    this.weather.update(this)
    this.fx.update(dt)

    const f = this.focus, fy = this.mode === 'surface' ? this.rover.height : f.y
    this.sun.target.position.set(f.x, fy, f.z)
    this.sun.position.set(f.x + 9, fy + 34, f.z + 6)
    this.sun.color.copy(this.look.sun)
    this.sun.intensity = this.look.sunPower + this.haze.flash * 0.7 + this.bolts.flash * (this.reduced ? 0.15 : 0.55)
    this.lightHero()
    if (this.mode === 'show' && !this.kit.warm) this.kit.prepare(this.scene, this.camera, this.group)
  }

  /** The heart if there is one, else the nearest story find. */
  private lightHero() {
    const h = this.run.heart, l = this.hero
    l.intensity = 0
    if (h && this.heart) {
      const o = this.heart, d = Math.hypot(h.x - this.focus.x, h.z - this.focus.z)
      if (d > 80) return
      if (h.stage === 'answer') l.color.setRGB(1, 0.8, 0.5); else l.color.setRGB(0.5, 0.78, 1)
      l.position.copy(o.group.position)
      l.position.y += o.y + 1.5
      l.distance = 60
      l.intensity = o.bright * 55
      return
    }
    for (const d of this.run.deposits) if (!d.taken && (d.kind === 'signal' || d.kind === 'recorder' || d.kind === 'keystone')) {
      if (Math.hypot(d.x - this.focus.x, d.z - this.focus.z) > 60) continue
      const g = this.deposits.power(d.id)
      if (d.kind === 'recorder') l.color.setRGB(1, 0.55, 0.18); else l.color.setRGB(0.5, 0.78, 1)
      l.position.set(d.x + 0.4, this.deposits.height(d.id) + 2.6, d.z + 1.3)
      l.distance = 26
      l.intensity = g * 14
      return
    }
  }

  /** The station screens: no surface at all, just Perch in its clouds. */
  private atStation(dt: number) {
    const { perch } = this.kit
    if (this.mode !== 'station') {
      this.mode = 'station'
      this.group.visible = this.haze.dome.visible = false
      this.scene.add(perch.group)
    }
    this.scene.environment = perch.env
    this.scene.environmentIntensity = 1
    perch.update(dt, this.camera, this.reduced)
  }

  /** Leave the scene at once; `dispose` follows when the next stage has taken over the shaders. */
  detach() {
    this.off()
    this.scene.remove(this.group, this.haze.dome)
    if (this.mode === 'station') this.kit.perch.group.removeFromParent()
  }

  dispose() {
    disposeTree(this.group)
    disposeTree(this.haze.dome)
    this.haze.dispose()
    this.ground.dispose()
    this.gl.renderLists.dispose()
  }
}
