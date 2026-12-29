// Scattered basalt. The simulation has no obstacles, so rocks are low and crumble flat as the rover rolls over them;
// only the ones past the rim are big.
import { Color, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry } from 'three'
import { groundHeight, WORLD_RADIUS } from '../game/terrain'
import { drawnHeight } from './ground'
import { regionOf } from '../game/regions'
import { LOOKS } from './look'
import type { GameState } from '../game/types'
import { rng } from './geo'
import type { Stage } from './stage'

function rock(seed: number, flat: number, cuts: number): BufferGeometry {
  // A sphere sliced by random planes gives clean fractured faces rather than lumps.
  const r = rng(seed), g = new IcosahedronGeometry(1, 3), p = g.attributes.position
  const planes: [Vector3, number][] = [[new Vector3(0.1, 1, 0.05).normalize(), flat]]
  for (let i = 0; i < cuts; i++) planes.push([new Vector3(r() * 2 - 1, r() * 1.3 - 0.5, r() * 2 - 1).normalize(), 0.45 + r() * 0.4])
  const v = new Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    for (const [n, d] of planes) { const k = v.dot(n) - d; if (k > 0) v.addScaledVector(n, -k) }
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

export class Rocks {
  group = new Group()
  private mat = new MeshStandardMaterial({ roughness: 0.88, flatShading: true })
  private push = { value: new Vector3() }

  constructor(run: GameState) {
    const rnd = rng(run.seed), region = regionOf(run.seed), [cr, cg, cb] = LOOKS[region].rock
    const share = region === 'dunes' ? 0.22 : region === 'highlands' ? 1 : 0.85
    this.mat.onBeforeCompile = (sh) => {
      sh.uniforms.uPush = this.push
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uPush; varying float vUp; varying vec3 vRock;')
        .replace('#include <begin_vertex>', `
          vec3 transformed = position;
          vec3 org = instanceMatrix[3].xyz;
          float keep = mix(.12, 1., smoothstep(1.1, 2.3, distance(org.xz, uPush.xz)));
          vRock = org + position * 2.; vUp = position.y;`)
        .replace('#include <project_vertex>', `
          vec4 mvPosition = instanceMatrix * vec4(transformed, 1.);
          mvPosition.y = org.y + (mvPosition.y - org.y) * keep - (1. - keep) * .12;
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vUp; varying vec3 vRock;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.22, 1.12, smoothstep(-.35, .55, vUp));')
    }
    const m = new Matrix4(), q = new Quaternion(), e = new Vector3(), p = new Vector3(), sc = new Vector3(), up = new Vector3(0, 1, 0), c = new Color()
    const clear = (x: number, z: number, size: number) => {
      if (Math.hypot(x, z) < 10 + size) return false
      for (const d of run.deposits) if (Math.hypot(d.x - x, d.z - z) < 3.2 + size) return false
      for (const v of run.vents) if (Math.hypot(v.x - x, v.z - z) < v.radius + 0.8 + size) return false
      return true
    }
    // Clusters, so there is open ground to drive on and texture beside it.
    const hubs = Array.from({ length: 150 }, () => { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * WORLD_RADIUS; return [Math.cos(a) * d, Math.sin(a) * d] })
    const kinds: [BufferGeometry, number, (r: number) => [number, number, number]][] = [
      [rock(1, 0.55, 7), 620, (r) => { const s = 0.1 + r * r * 0.55; return [s, s * 0.85, s] }],
      [rock(2, 0.3, 9), 520, (r) => { const s = 0.12 + r * r * 0.7; return [s * 1.2, s * 0.7, s] }],
      [rock(5, 0.16, 6), 260, (r) => { const s = 0.5 + r * 1.3; return [s, s * 0.55, s * 0.8] }], // slabs
    ]
    for (const [g, full, size] of kinds) {
      const n = Math.floor(full * share)
      const im = new InstancedMesh(g, this.mat, n)
      let i = 0
      for (let tries = 0; i < n && tries < n * 6; tries++) {
        const h = hubs[(rnd() * hubs.length) | 0], spread = 2 + rnd() * 9, a = rnd() * 6.283
        const x = h[0] + Math.cos(a) * spread * rnd(), z = h[1] + Math.sin(a) * spread * rnd()
        const s = size(rnd())
        if (!clear(x, z, s[0])) continue
        e.set((rnd() - 0.5) * 0.5, 1, (rnd() - 0.5) * 0.5).normalize()
        q.setFromUnitVectors(up, e).multiply(new Quaternion().setFromAxisAngle(up, rnd() * 6.283))
        im.setMatrixAt(i, m.compose(p.set(x, groundHeight(x, z, run.seed) - s[1] * 0.12, z), q, sc.set(...s)))
        const b = 0.7 + rnd() * 0.7
        im.setColorAt(i++, c.setRGB(cr * b, cg * b, cb * b))
      }
      im.count = i
      im.castShadow = im.receiveShadow = true
      im.frustumCulled = false
      this.group.add(im)
    }
    // The rim: great broken slabs standing in the murk.
    const rim = new InstancedMesh(rock(9, 0.6, 8), this.mat, 130)
    for (let i = 0; i < 130; i++) {
      const a = (i / 130) * 6.283 + rnd() * 0.05, d = WORLD_RADIUS + 5 + rnd() * 11, x = Math.cos(a) * d, z = Math.sin(a) * d
      const s = 1.6 + rnd() * rnd() * 5
      e.set((rnd() - 0.5) * 0.9, 1, (rnd() - 0.5) * 0.9).normalize()
      q.setFromUnitVectors(up, e).multiply(new Quaternion().setFromAxisAngle(up, rnd() * 6.283))
      rim.setMatrixAt(i, m.compose(p.set(x, drawnHeight(x, z, run.seed) + s * 0.1, z), q, sc.set(s * 0.7, s * 1.5, s)))
      const b = 0.6 + rnd() * 0.5
      rim.setColorAt(i, c.setRGB(cr * b, cg * b, cb * b))
    }
    rim.frustumCulled = false
    this.group.add(rim)
  }

  update(s: Stage) { this.push.value.copy(s.rover.root.visible ? s.rover.root.position : s.focus) }
}
