// Everything lying about to be picked up: rocks, glints, story finds and the run's one odd thing.
// Follows run.deposits as it changes, because a glint can appear in the middle of a run.
import {
  Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3,
  type BufferGeometry,
} from 'three'
import { groundHeight } from '../game/terrain'
import type { Curio, Deposit, GameState } from '../game/types'
import { curioModel } from './curios'
import { DEBRIS, rockMaterial, rockShape, type RockKind } from './finds'
import { at, box, clamp, disposeTree, ease, merge, rng, rod, smooth } from './geo'
import { Glow } from './glow'
import { grownMaterial, grownUniforms, keystoneShape, mouth, type GrownUniforms } from './grown'
import type { Kit } from './kit'
import { CHIP, PUFF, SPARK } from './particles'
import type { Stage } from './stage'

interface Item {
  d: Deposit; root: Group; prog: { value: number }; hot: { value: number }; gone: boolean; cooled: number
  glow?: Glow; tick?: (it: Item, s: Stage) => void
}
const END_TILT = mouth.turn - Math.PI / 2
const GLINT_LIFE = 25 // seconds a glint lasts, for the fade only
const n = new Vector3(), up = new Vector3(0, 1, 0), q = new Quaternion()

function seat(o: Group, x: number, z: number, seed: number, turn: number, follow = 1) {
  const e = 0.9
  n.set(groundHeight(x - e, z, seed) - groundHeight(x + e, z, seed), 2 * e, groundHeight(x, z - e, seed) - groundHeight(x, z + e, seed)).normalize().lerp(up, 1 - follow).normalize()
  o.position.set(x, groundHeight(x, z, seed), z)
  o.quaternion.setFromUnitVectors(up, n).multiply(q.setFromAxisAngle(up, turn))
}

export class Deposits {
  group = new Group()
  private items: Item[] = []
  private byId = new Map<number, Item>()
  private time = { value: 0 }
  private curio: { c: Curio; root: Group; glow: Glow; gone: boolean } | null = null

  constructor(private run: GameState, private kit: Kit) { this.sync(run) }

  private sync(run: GameState) {
    for (const d of run.deposits) if (!this.byId.has(d.id)) this.add(d)
    if (run.curio && this.curio?.c.id !== run.curio.id) this.addCurio(run.curio)
  }

  add(d: Deposit) {
    const root = new Group(), it: Item = { d, root, prog: { value: 0 }, hot: { value: 0 }, gone: d.taken, cooled: 0 }
    seat(root, d.x, d.z, this.run.seed, d.id * 2.1, d.kind === 'keystone' ? 0.4 : 1)
    if (d.kind === 'signal') this.signal(it)
    else if (d.kind === 'recorder') this.recorder(it)
    else if (d.kind === 'keystone') this.keystone(it)
    else {
      const kind: RockKind = d.kind
      const m = new Mesh(this.kit.geometry(kind, () => rockShape(kind, rng(kind.length * 97))), rockMaterial(kind, it.prog, it.hot, this.time))
      m.castShadow = true
      root.add(m)
      if (d.expires !== null) {
        it.glow = new Glow('#ff7a1e', 3.6, 3.2, 0.25, 24)
        it.glow.group.position.y = 0.9
        root.add(it.glow.group)
      }
    }
    this.group.add(root)
    this.items.push(it)
    this.byId.set(d.id, it)
    return it
  }

  addCurio(c: Curio) {
    if (this.curio) { this.group.remove(this.curio.root); disposeTree(this.curio.root) }
    const root = new Group()
    seat(root, c.x, c.z, this.run.seed, 0.6 + (c.x + c.z) * 3)
    root.add(curioModel(c.id))
    const glow = new Glow('#ffe2b0', 1.5, 1.25, 0.35, 7)
    glow.group.position.y = 0.55
    root.add(glow.group)
    this.group.add(root)
    this.curio = { c, root, glow, gone: c.taken }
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
    const glow = (it.glow = new Glow('#7cc2ff', 3.4, 3.4, 0.2, 26))
    glow.group.position.y = 1.3
    it.root.add(shell, glow.group)
    it.tick = (_, s) => {
      const pulse = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(s.time * 1.9), 3) + (Math.sin(s.time * 0.63) > 0.92 ? 0.3 : 0)
      const p = it.prog.value
      glow.power.value = pulse * (0.8 + p * 1.6)
      slit.emissiveIntensity = 1.2 + pulse * 2.6 + p * 5
      a.position.z = 0.02 + p * 0.32
      b.position.z = -0.02 - p * 0.32
      ring.rotation.x = p * 1.2
      it.root.scale.setScalar(1 - clamp((p - 0.85) / 0.15) * 0.25)
    }
  }

  /** The keystone: same dark shell, but curled and ringed like something that lived. */
  private keystone(it: Item) {
    const u: GrownUniforms = grownUniforms()
    const body = new Mesh(this.kit.geometry('keystone', () => keystoneShape(27)), grownMaterial(u, 27))
    body.castShadow = true
    const lens = new MeshStandardMaterial({ color: '#000000', emissive: new Color(0.55, 0.8, 1) })
    const eye = new Mesh(at(new SphereGeometry(1, 32, 16), [mouth.x, mouth.y, 0], [0, 0, END_TILT], [0.38, 0.12, 0.5]), lens)
    const tilt = new Group()
    tilt.add(body, eye)
    tilt.rotation.set(0.12, 0.5, -0.2)
    tilt.scale.setScalar(1.25)
    tilt.position.y = -0.4
    const glow = (it.glow = new Glow('#7cc2ff', 2.2, 1.9, 0.2, 26))
    glow.group.position.set(mouth.x, mouth.y, 0)
    tilt.add(glow.group)
    it.root.add(tilt)
    it.tick = (_, s) => {
      const p = it.prog.value, beat = Math.pow(0.5 + 0.5 * Math.sin(s.time * 2), 3)
      u.uTime.value = s.time * (1 + p)
      u.uGlow.value = 2.2 + p * 3
      lens.emissiveIntensity = 1 + beat * 2 + p * 5
      glow.power.value = 0.4 + beat * 0.6 + p
      tilt.rotation.z = -0.2 + p * 0.2 // drawn upright as it comes loose
      tilt.position.y = -0.4 + p * 0.6
    }
  }

  /** One of Lantern's rovers: an upright drum on two tall wheels and a tail skid, eleven years in the ash. */
  private recorder(it: Item) {
    const std = (color: string, roughness: number, metalness: number) => new MeshStandardMaterial({ color, roughness, metalness })
    const paint = std('#8a4b2a', 0.7, 0.15), bare = std('#3c3733', 0.6, 0.6), dark = std('#171412', 0.8, 0.3), ash = std('#241e1a', 1, 0)
    const add = (g: BufferGeometry, m: MeshStandardMaterial, parent: Group) => { const o = new Mesh(g, m); o.castShadow = o.receiveShadow = true; parent.add(o); return o }
    const hull = new Group()
    // body: a riveted drum lying across, with a cab stepped up at one end
    add(merge([
      at(new CylinderGeometry(0.72, 0.72, 1.9, 9), [0, 0.95, 0], [0, 0, Math.PI / 2]), box(0.75, 0.62, 0.95, [0.42, 1.72, 0.02]),
      box(1.2, 0.14, 1.5, [0, 0.5, 0.75], [0.16, 0, 0]),
    ]), paint, hull)
    const wheel = (x: number, tilt: number) => {
      const w: BufferGeometry[] = [at(new TorusGeometry(0.98, 0.09, 6, 30), [0, 0, 0], [0, Math.PI / 2, 0]), at(new CylinderGeometry(0.16, 0.16, 0.3, 10), [0, 0, 0], [0, 0, Math.PI / 2])]
      for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; w.push(rod([0, 0, 0], [0, Math.cos(a) * 0.98, Math.sin(a) * 0.98], 0.028, 0.02, 5)) }
      for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; w.push(box(0.36, 0.04, 0.12, [0, Math.cos(a) * 1.06, Math.sin(a) * 1.06], [a, 0, 0])) }
      return at(merge(w), [x, 0.9, 0], [0, tilt, tilt * 0.8])
    }
    add(merge([
      wheel(-1.28, 0), wheel(1.42, 0.22),
      rod([0, 0.6, 0.7], [0, 0.15, 2.1], 0.09, 0.06), box(0.5, 0.06, 0.6, [0, 0.12, 2.15]), // tail skid
      at(new TorusGeometry(0.735, 0.03, 5, 9), [-0.5, 0.95, 0], [0, Math.PI / 2, 0]), at(new TorusGeometry(0.735, 0.03, 5, 9), [0.05, 0.95, 0], [0, Math.PI / 2, 0]),
      rod([-0.55, 1.5, 0.2], [-0.95, 3.0, 0.65], 0.035, 0.02), at(new CylinderGeometry(0.42, 0.08, 0.16, 12, 1, true), [-1.02, 3.1, 0.72], [0.9, 0, 0.5]), // bent mast and dish
    ]), bare, hull)
    add(merge([
      at(new CylinderGeometry(0.17, 0.17, 0.06, 16), [0.42, 1.76, -0.47], [Math.PI / 2, 0, 0]), box(0.52, 0.2, 0.05, [0.42, 1.98, -0.46]), box(0.62, 0.42, 0.1, [-0.42, 1.12, -0.68]),
    ]), dark, hull)
    bare.side = DoubleSide
    // the recorder itself: an orange box that slides out of the bay
    const tape = new Group()
    add(merge([box(0.5, 0.32, 0.44), box(0.3, 0.05, 0.08, [0, 0.2, 0.0])]), std('#e0641a', 0.45, 0.1), tape)
    add(merge([at(new CylinderGeometry(0.085, 0.085, 0.03, 16), [-0.12, 0.02, -0.225], [Math.PI / 2, 0, 0]), at(new CylinderGeometry(0.085, 0.085, 0.03, 16), [0.12, 0.02, -0.225], [Math.PI / 2, 0, 0])]), dark, tape)
    tape.position.set(-0.42, 1.12, -0.5)
    hull.add(tape)
    const lamp = std('#40240a', 0.4, 0)
    lamp.emissive.set('#ff9a2a')
    add(merge([at(new CylinderGeometry(0.07, 0.09, 0.2, 12), [0.62, 2.13, 0.2])]), lamp, hull).castShadow = false
    hull.rotation.set(-0.1, 0, 0.23)
    hull.position.y = -0.36
    // ash drifted up against it
    const drift = add(merge([at(new SphereGeometry(1, 24, 10), [1.0, -0.12, 0.35], [0, 0.3, 0], [1.7, 0.72, 1.5]), at(new SphereGeometry(1, 20, 8), [-1.3, -0.1, 0.9], [0, -0.4, 0], [1.3, 0.38, 1.1])]), ash, it.root)
    drift.castShadow = false
    const glow = (it.glow = new Glow('#ff9a2a', 5, 2, 0.25, 22))
    glow.group.position.set(0.3, 1.95, 0.2)
    it.root.add(hull, glow.group)
    it.tick = (_, s) => {
      const p = it.prog.value, t = (s.time * 0.8) % 1, on = Math.exp(-t * 7) + (t > 0.25 ? 0.5 * Math.exp(-(t - 0.25) * 9) : 0)
      lamp.emissiveIntensity = 0.3 + on * 9
      glow.power.value = 0.12 + on * 1.1
      tape.position.z = -0.5 - smooth(0.15, 0.95, p) * 0.62
      hull.rotation.x = -0.1 + (s.run.rover.drilling && s.run.nearDeposit === it.d.id && !s.reduced ? Math.sin(s.time * 43) * 0.006 : 0)
    }
  }

  power(id: number) { return this.byId.get(id)?.glow?.power.value ?? 0 }
  height(id: number) { return this.byId.get(id)?.root.position.y ?? 0 }

  update(s: Stage) {
    this.time.value = s.time
    this.sync(s.run)
    for (const it of this.items) {
      const { d, root } = it
      it.prog.value += (d.progress - it.prog.value) * ease(9, s.dt)
      const glint = d.expires !== null
      if (d.taken && !it.gone) {
        const y = root.position.y + 0.6
        if (glint && d.expires! <= 0.05 && d.progress < 1) {
          s.fx.burst(PUFF, 12, d.x, y, d.z, 1.4, 2.2, 0.3, 1.5, 0.34, 0.3, 0.28, 0.55, -0.6) // cooled: gone dull and cracked, not collected
        } else {
          const [r, g, b] = DEBRIS[d.kind], [dr, dg, db] = s.look.dust
          s.fx.burst(CHIP, 30, d.x, y, d.z, 6, 1.7, 0.11, 0.09, r, g, b, 1, 8, 0.5)
          s.fx.burst(PUFF, 14, d.x, y, d.z, 3, 1.6, 0.4, 1.7, dr * 0.8 + r * 0.3, dg * 0.9 + g * 0.3, db + b * 0.3, 0.6)
          s.shake(0.2)
        }
      }
      it.gone = d.taken
      root.visible = !d.taken
      if (!root.visible) continue
      if (glint) {
        // bright at first, a steady fall, and a nervous flicker near the end
        const k = clamp(d.expires! / GLINT_LIFE), last = d.expires! < 6 && !s.reduced ? 0.75 + 0.25 * Math.sin(s.time * 13) : 1
        it.hot.value = (0.12 + 0.88 * Math.pow(k, 0.7)) * last
        if (it.glow) it.glow.power.value = it.hot.value * 1.15
        if (Math.random() < s.dt * 14 * k) s.fx.spawn(SPARK, d.x, root.position.y + 0.8, d.z, (Math.random() - 0.5) * 2, 2 + Math.random() * 3, (Math.random() - 0.5) * 2, 1, 0.03, 0.01, 5, 1.6, 0.3, 1, 3, 0.8)
      }
      it.tick?.(it, s)
    }
    const c = this.curio
    if (c) {
      if (c.c.taken && !c.gone) {
        s.fx.burst(SPARK, 16, c.c.x, c.root.position.y + 0.5, c.c.z, 2.6, 0.9, 0.018, 0.006, 3, 2.4, 1.5, 1, 1.5, 1.6)
        s.fx.burst(PUFF, 6, c.c.x, c.root.position.y + 0.3, c.c.z, 1.6, 1.2, 0.2, 0.9, s.look.dust[0], s.look.dust[1], s.look.dust[2], 0.5)
      }
      c.gone = c.c.taken
      c.root.visible = !c.c.taken
      const tw = Math.pow(0.5 + 0.5 * Math.sin(s.time * 2.3), 6)
      c.glow.power.value = 0.3 + 0.7 * tw
    }
  }
}

/** One of each, so every shader exists before the first run needs it. */
export function sampler(kit: Kit) {
  const run = { seed: 0, deposits: [], curio: null } as unknown as GameState, all = new Deposits(run, kit)
  const kinds = ['basalt', 'glass', 'frost', 'sulfide', 'zircon', 'ripple', 'signal', 'recorder', 'keystone'] as const
  kinds.forEach((kind, i) => all.add({ id: i, kind, x: 0, z: 0, progress: 0, taken: false, expires: i ? null : 1 }))
  all.addCurio({ id: 'chess-piece', x: 0, z: 0, taken: false })
  return all.group
}
