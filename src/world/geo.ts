// Helpers for building models out of merged primitives, and one place to free them.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Euler, Matrix4, Object3D, Quaternion, Vector3,
  type Material, type Mesh, type Texture,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type V3 = [number, number, number]

/** Bake a transform into a geometry. */
export function at(g: BufferGeometry, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1) {
  const sc = typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s)
  return g.applyMatrix4(new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...r)), sc))
}

/** Tapered rod between two points. */
export function rod(a: V3, b: V3, r0: number, r1 = r0, seg = 8) {
  const A = new Vector3(...a), B = new Vector3(...b)
  const d = B.clone().sub(A), len = d.length()
  const g = new CylinderGeometry(r1, r0, len, seg)
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize())
  return g.applyMatrix4(new Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new Vector3(1, 1, 1)))
}

export const box = (w: number, h: number, d: number, p?: V3, r?: V3) => at(new BoxGeometry(w, h, d), p, r)

/** Merge parts into one non-indexed geometry with position + normal only. */
export function merge(parts: BufferGeometry[]) {
  const clean = parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k)
    if (n !== g) g.dispose()
    return n
  })
  const out = mergeGeometries(clean)
  if (!out) throw new Error('merge failed')
  clean.forEach((g) => g.dispose())
  return out
}

/** Merge parts, tagging each with a random id and its centre so shaders can move pieces apart. */
export function mergePieces(parts: BufferGeometry[], rnd: () => number) {
  const counts = parts.map((g) => (g.index ? g.index.count : g.attributes.position.count))
  const total = counts.reduce((a, b) => a + b, 0)
  const piece = new Float32Array(total * 4)
  let o = 0
  parts.forEach((g, i) => {
    g.computeBoundingBox()
    const c = g.boundingBox!.getCenter(new Vector3())
    const id = rnd()
    for (let k = 0; k < counts[i]; k++, o += 4) { piece[o] = c.x; piece[o + 1] = c.y; piece[o + 2] = c.z; piece[o + 3] = id }
  })
  const out = merge(parts)
  out.setAttribute('aPiece', new BufferAttribute(piece, 4))
  return out
}

export function rng(seed: number) {
  let a = (seed ^ 0x9e3779b9) | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function disposeTree(root: Object3D) {
  root.traverse((o) => {
    const m = o as Mesh
    if (!m.geometry?.userData.shared) m.geometry?.dispose()
    const mats = (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) as Material[]
    for (const mat of mats) {
      if (mat.userData.shared) continue
      for (const v of Object.values(mat)) if ((v as Texture | null)?.isTexture) (v as Texture).dispose()
      mat.dispose()
    }
    const d = o as Object3D & { dispose?: () => void }
    if ('isInstancedMesh' in o || 'isLight' in o) d.dispose?.()
  })
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
/** Frame-rate independent approach factor. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
