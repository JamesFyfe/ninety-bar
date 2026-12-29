// Things worth keeping between runs: baked textures, image light, shared shapes, the station, and one of every material
// so no shader is ever thrown away and compiled again. Freed a moment after the last World unmounts.
import { Group, HalfFloatType, WebGLRenderTarget, type BufferGeometry, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import type { RegionId } from '../game/types'
import { Bolts } from './bolts'
import { sampler } from './deposits'
import { disposeTree } from './geo'
import { bakeGround } from './ground'
import { bakeEnv } from './haze'
import { Heart } from './heart'
import { LOOKS } from './look'
import { Perch } from './perch'
import { Wreck } from './wreck'

export class Kit {
  ground: ReturnType<typeof bakeGround>
  private envs = new Map<RegionId, WebGLRenderTarget>()
  private shapes = new Map<string, BufferGeometry>()
  private samples: Group | null = null
  private station: Perch | null = null
  private wait = 0
  warm = false

  constructor(private gl: WebGLRenderer) { this.ground = bakeGround(gl) }

  env(region: RegionId) {
    let e = this.envs.get(region)
    if (!e) this.envs.set(region, (e = bakeEnv(this.gl, LOOKS[region].env)))
    return e.texture
  }
  geometry(key: string, make: () => BufferGeometry) {
    let g = this.shapes.get(key)
    if (!g) { g = make(); g.userData.shared = true; this.shapes.set(key, g) }
    return g
  }
  get perch() { return (this.station ??= new Perch(this.gl)) }

  /** Draws `root` once with everything in it shown, into a target like the composer's, so nothing hitches later. */
  draw(scene: Scene, camera: PerspectiveCamera, root: Object3D, skip?: Object3D) {
    const { gl } = this
    const rt = new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: 4 }), prev = gl.getRenderTarget()
    const shown: Object3D[] = [], culled: Object3D[] = []
    root.traverse((o) => {
      if (!o.visible) { shown.push(o); o.visible = true }
      if (o.frustumCulled && o.parent !== skip) { culled.push(o); o.frustumCulled = false }
    })
    gl.setRenderTarget(rt)
    gl.render(scene, camera)
    gl.setRenderTarget(prev)
    for (const o of shown) o.visible = false
    for (const o of culled) o.frustumCulled = true
    rt.dispose()
  }

  /** On the title screen, a little after the first picture: prepare what later regions need. One step per call. */
  prepare(scene: Scene, camera: PerspectiveCamera, root: Group) {
    if (this.warm || ++this.wait < 20) return
    if (!this.samples) {
      const g = (this.samples = new Group())
      g.add(sampler(this), new Heart().group, new Bolts().group, new Wreck(null).group)
      root.add(g)
      const rt = new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: 4 }), prev = this.gl.getRenderTarget()
      g.traverse((o) => { o.visible = true })
      this.gl.setRenderTarget(rt)
      void this.gl.compileAsync(g, camera, scene).catch(() => undefined).then(() => { this.wait = 1000 })
      this.gl.setRenderTarget(prev)
      rt.dispose()
      g.removeFromParent()
      this.wait = -1e9
    } else if (this.wait < 1010) {
      root.add(this.samples)
      this.draw(scene, camera, this.samples)
      this.samples.removeFromParent()
      this.wait = 1010
    } else if (this.wait < 1030) return
    else if (this.envs.size < 4) for (const r of ['dunes', 'highlands', 'rift', 'plains'] as const) { if (!this.envs.has(r)) { this.env(r); break } }
    else { this.perch.warm(this); this.warm = true }
  }

  dispose() {
    this.ground.relief.dispose()
    this.ground.info.dispose()
    for (const e of this.envs.values()) e.dispose()
    if (this.samples) disposeTree(this.samples)
    for (const g of this.shapes.values()) g.dispose()
    this.station?.dispose()
  }
}

let kit: Kit | null = null, owner: WebGLRenderer | null = null, users = 0
export function holdKit(gl: WebGLRenderer) {
  if (!kit || owner !== gl) { kit?.dispose(); kit = new Kit(gl); owner = gl }
  users++
  return kit
}
export function releaseKit() {
  users--
  setTimeout(() => { if (users === 0 && kit) { kit.dispose(); kit = null; owner = null } }, 3000)
}
