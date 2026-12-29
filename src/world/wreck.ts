// What is left of Lantern: bent ribs, balloon cloth and a tilted mast, half under the ash. Scenery only: the rover drives
// between the ribs, and anything it would touch bends out of its way.
import { BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { grainHeading, groundHeight } from '../game/terrain'
import type { GameState } from '../game/types'
import { at, box, merge, rng, rod } from './geo'
import { NOISE } from './glsl'
import type { Stage } from './stage'

const RIB = 7.5

export class Wreck {
  group = new Group()
  private push = { value: new Vector3() }
  private time = { value: 0 }
  private wind = { value: new Vector3() }

  constructor(run: GameState | null) {
    const seed = run?.seed ?? 1, r = rng(seed + 77)
    const metal = this.yielding(new MeshStandardMaterial({ color: '#4a3a2e', roughness: 0.62, metalness: 0.6 }), false)
    const pale = this.yielding(new MeshStandardMaterial({ color: '#8d7c66', roughness: 0.7, metalness: 0.2 }), false)
    const cloth = this.yielding(new MeshStandardMaterial({ color: '#a98c64', roughness: 0.85, side: DoubleSide }), true)
    const put = (g: BufferGeometry, m: MeshStandardMaterial) => { const o = new Mesh(g, m); o.castShadow = o.receiveShadow = true; this.group.add(o) }
    const clearAt = (x: number, z: number, d: number) => !run || (run.deposits.every((o) => Math.hypot(o.x - x, o.z - z) > d) && run.vents.every((o) => Math.hypot(o.x - x, o.z - z) > d + o.radius))

    // Two sites: the ring and gasbag, and the mast further on.
    const site = (d0: number, d1: number, gap: number): [number, number] => {
      let best: [number, number] = [0, -d0], score = -1
      for (let i = 0; i < 60; i++) {
        const a = r() * 6.283, d = d0 + r() * (d1 - d0), x = Math.sin(a) * d, z = -Math.cos(a) * d
        let near = 99
        if (run) { for (const o of run.deposits) near = Math.min(near, Math.hypot(o.x - x, o.z - z)); for (const o of run.vents) near = Math.min(near, Math.hypot(o.x - x, o.z - z) - o.radius) }
        if (near > score) { score = near; best = [x, z] }
        if (near > gap) break
      }
      return best
    }
    const [sx, sz] = site(38, 62, 15), axis = r() * 6.283, ax = Math.sin(axis), az = -Math.cos(axis)
    const world = (along: number, side: number): [number, number] => [sx + ax * along - az * side, sz + az * along + ax * side]
    const ground = (x: number, z: number) => groundHeight(x, z, seed)

    // Ribs: arches of the gondola ring, each bent its own way, the last one down.
    const ribs: BufferGeometry[] = [], crowns: [number, number, number][][] = []
    for (let i = 0; i < 6; i++) {
      const along = (i - 2.5) * 5.2, lean = (r() - 0.5) * 0.5 + i * 0.09, grow = 1 - i * 0.07, broken = i === 1 ? 0.62 : i === 5 ? 0.45 : 1
      const pts: [number, number, number][] = []
      const [bx, bz] = world(along, 0), base = ground(bx, bz)
      for (let k = 0; k <= 26; k++) {
        const t = (k / 26) * broken, a = Math.PI * t, side = Math.cos(a) * RIB * grow, y = Math.sin(a) * RIB * 0.92 * grow
        const sag = Math.sin(t * 7 + i * 2) * 0.35 * t
        const [x, z] = world(along + y * lean + sag, side)
        pts.push([x, y < 1.2 ? Math.min(base + y, ground(x, z) + y) - 0.5 * (1 - Math.min(1, y)) : base + y, z])
      }
      for (let k = 0; k < pts.length - 1; k++) {
        ribs.push(rod(pts[k], pts[k + 1], 0.15, 0.15, 6))
        const up = (p: [number, number, number]): [number, number, number] => [p[0] + ax * 0.55, p[1] + 0.1, p[2] + az * 0.55]
        ribs.push(rod(up(pts[k]), up(pts[k + 1]), 0.07, 0.07, 5))
        if (k % 2 === 0) ribs.push(rod(pts[k], up(pts[k + 1]), 0.04, 0.04, 4))
      }
      crowns.push(pts)
    }
    // stringers that still hold between neighbours
    for (const [a, b, k] of [[0, 1, 5], [2, 3, 9], [2, 3, 16], [3, 4, 13], [3, 4, 7]]) ribs.push(rod(crowns[a][k], crowns[b][k], 0.06, 0.06, 5))
    put(merge(ribs), metal)

    // Cloth: torn sheets slung between the crowns, their free edges hanging and moving in the thick air.
    const sheets: BufferGeometry[] = []
    const sheet = (a: [number, number, number][], b: [number, number, number][], k0: number, k1: number, hang: number) => {
      const U = 22, V = 26, pos: number[] = [], loose: number[] = [], idx: number[] = []
      for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
        const u = i / U, v = j / V, f = k0 + (k1 - k0) * v, q0 = Math.floor(f), q1 = Math.min(a.length - 1, q0 + 1), w = f - q0
        const p = (s: [number, number, number][], c: 0 | 1 | 2) => s[q0][c] + (s[q1][c] - s[q0][c]) * w
        const sag = Math.sin(u * Math.PI) * hang, tear = v * v
        pos.push(p(a, 0) + (p(b, 0) - p(a, 0)) * u, p(a, 1) + (p(b, 1) - p(a, 1)) * u - sag + Math.sin(u * 17 + v * 5) * 0.08, p(a, 2) + (p(b, 2) - p(a, 2)) * u)
        loose.push(Math.sin(u * Math.PI) * (0.3 + 0.7 * tear), u, v)
        if (i < U && j < V) { const k = j * (U + 1) + i; if (Math.sin(u * 23 + k0) * 0.5 + Math.sin(v * 13 + u * 4) * 0.5 < 0.74 - tear * 0.5) idx.push(k, k + U + 1, k + 1, k + 1, k + U + 1, k + U + 2) }
      }
      const g = new BufferGeometry()
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
      g.setAttribute('aLoose', new BufferAttribute(new Float32Array(loose), 3))
      g.setIndex(idx)
      g.computeVertexNormals()
      sheets.push(g)
    }
    sheet(crowns[2], crowns[3], 8, 19, 1.1); sheet(crowns[3], crowns[4], 5, 14, 1.5); sheet(crowns[1], crowns[0], 6, 13, 0.9)
    for (const g of sheets) put(g, cloth)

    // The mast: a lattice leaning over the ash with its dish still on, away from the ring.
    const [mx, mz] = site(68, 92, 12), my = ground(mx, mz), ma = r() * 6.283, L = 19
    const foot = (o: number, q: number): [number, number, number] => [mx + Math.cos(q) * o, my - 1.4, mz + Math.sin(q) * o]
    const head = (o: number, q: number): [number, number, number] => [mx + Math.sin(ma) * 11 + Math.cos(q) * o, my + L * 0.78, mz - Math.cos(ma) * 11 + Math.sin(q) * o]
    const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
    const mast: BufferGeometry[] = []
    for (let q = 0; q < 3; q++) {
      const a0 = foot(0.75, q * 2.094), a1 = head(0.35, q * 2.094), b0 = foot(0.75, (q + 1) * 2.094), b1 = head(0.35, (q + 1) * 2.094)
      mast.push(rod(a0, a1, 0.1, 0.07, 6))
      for (let k = 0; k < 12; k++) mast.push(rod(mix(a0, a1, k / 12), mix(b0, b1, (k + 1) / 12), 0.04, 0.04, 4), rod(mix(a0, a1, k / 12), mix(b0, b1, k / 12), 0.03, 0.03, 4))
    }
    const tip = head(0, 0)
    mast.push(rod(tip, [tip[0] + Math.sin(ma) * 1.2, tip[1] - 2.6, tip[2] - Math.cos(ma) * 1.2], 0.03)) // a cable, cut
    put(merge(mast), metal)
    put(merge([
      at(new SphereGeometry(1.5, 28, 8, 0, 6.283, 0, 0.95), [tip[0], tip[1] - 0.4, tip[2]], [2.2, ma, 0.5]), rod(tip, [tip[0] + 0.4, tip[1] + 1.2, tip[2] + 0.4], 0.05),
      at(new TorusGeometry(0.95, 0.09, 6, 24), [...mix(foot(0, 0), tip, 0.62)], [1.2, 0, 0.4]),
    ]), pale)

    // Lantern's gondola shells: long gone round the edges, sunk to the windows. And small litter everywhere.
    const litter: BufferGeometry[] = []
    for (let i = 0, tries = 0; i < 60 && tries < 500; tries++) {
      const near = i < 24, a = r() * 6.283, d = near ? 6 + r() * 14 : 14 + r() * 105
      const x = near ? sx + Math.cos(a) * d : Math.cos(a) * d, z = near ? sz + Math.sin(a) * d : Math.sin(a) * d
      if (Math.hypot(x, z) < 12 || Math.hypot(x, z) > 126 || !clearAt(x, z, 4)) continue
      const y = ground(x, z), k = i % 4, s = 0.6 + r() * 0.9
      const p: [number, number, number] = [x, y + 0.02, z], t: [number, number, number] = [(r() - 0.5) * 0.6, r() * 6, (r() - 0.5) * 0.6]
      litter.push(k === 0 ? box(1.5 * s, 0.06, 1.0 * s, p, t) : k === 1 ? at(new CylinderGeometry(0.42 * s, 0.42 * s, 1.3 * s, 14, 1, true, 0, 2.6), [x, y - 0.12, z], [1.45, r() * 6, 0])
        : k === 2 ? at(new TorusGeometry(0.6 * s, 0.05, 5, 22, 3.4), [x, y, z], [0.2, r() * 6, 0]) : rod([x, y - 0.2, z], [x + (r() - 0.5) * 2, y + 0.35 + r() * 0.5, z + (r() - 0.5) * 2], 0.045))
      i++
    }
    if (litter.length) put(merge(litter), pale)
    const wa = grainHeading(seed)
    this.wind.value.set(Math.sin(wa), 0, -Math.cos(wa))
    for (const o of this.group.children) o.frustumCulled = !!run
  }

  /** Ash-stained, and bends away from the rover. */
  private yielding(m: MeshStandardMaterial, cloth: boolean) {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uPush: this.push, uTime: this.time, uWind: this.wind })
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uPush, uWind; uniform float uTime; varying vec3 vWp; ${cloth ? 'attribute vec3 aLoose; varying vec2 vUvC;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          ${cloth ? 'vUvC = aLoose.yz; float fl = sin(uTime * 1.5 + position.x * .7 + position.z * .5) + .5 * sin(uTime * 2.7 + position.y * 1.7); transformed += (uWind * (.55 + .4 * fl) + vec3(0., .16 * fl, 0.)) * aLoose.x;' : ''}
          vec2 dv = transformed.xz - uPush.xz; float dl = max(length(dv), .01), low = smoothstep(3.6, 2.2, transformed.y - uPush.y);
          transformed.xz += dv / dl * max(0., 2. - dl) * low;
          vWp = transformed;`)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWp; ${cloth ? 'varying vec2 vUvC;' : ''}\n${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float gr = fbm3(vWp * .9), sp = n3(vWp * 6.);
          ${cloth ? `float hole = n2(vUvC * vec2(9., 11.)) + .4 * n2(vUvC * 31.); if (hole > 1.02) discard;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .07, .025), step(.5, fract(vUvC.x * 2.5)));` : ''}
          diffuseColor.rgb *= .5 + .7 * gr; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.045, .036, .03), smoothstep(.45, .75, gr * .7 + sp * .3) * .8);`)
    }
    m.customProgramCacheKey = () => `wreck${cloth}`
    return m
  }

  update(s: Stage) {
    if (s.rover.root.visible) this.push.value.set(s.rover.root.position.x, s.rover.height, s.rover.root.position.z)
    this.time.value = s.reduced ? s.time * 0.3 : s.time
  }
}
