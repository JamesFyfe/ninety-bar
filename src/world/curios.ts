// Sixteen odd things. Small, drawn a little larger than life so they read from the chase camera.
import { BufferGeometry, CapsuleGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, LatheGeometry, Mesh, MeshStandardMaterial, OctahedronGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three'
import { at, box, merge, rod } from './geo'

type Part = [BufferGeometry[], string, number, number, string?] // geometry, colour, roughness, metalness, glow
const lathe = (pts: [number, number][], seg = 28) => new LatheGeometry(pts.map((p) => new Vector2(...p)), seg)
const ball = (r: number, p: [number, number, number], s: [number, number, number] = [1, 1, 1]) => at(new SphereGeometry(r, 24, 16), p, [0, 0, 0], s)
const slice = Math.PI / 2

const MODELS: Record<string, () => Part[]> = {
  // Plains
  'probe-lens': () => [
    [[at(new TorusGeometry(0.34, 0.06, 10, 36), [0, 0.42, 0], [0.35, 0, 0]), at(new CylinderGeometry(0.4, 0.4, 0.12, 28, 1, true), [0, 0.42, -0.05], [slice + 0.35, 0, 0])], '#8d8578', 0.35, 0.9],
    [[ball(0.33, [0, 0.42, 0], [1, 1, 0.34])], '#1a2a33', 0.03, 0.2, '#16384a'],
  ],
  'melted-coin': () => [[[at(new CylinderGeometry(0.42, 0.46, 0.07, 30), [0, 0.3, 0], [1.05, 0, 0.2]), ball(0.16, [0.28, 0.08, 0.12], [1.3, 0.5, 1]), at(new TorusGeometry(0.3, 0.025, 6, 30), [0, 0.33, 0.03], [1.05 + slice, 0, 0.2])], '#c98f3c', 0.28, 0.95]],
  'round-stone': () => [[[ball(0.42, [0, 0.34, 0], [1, 0.86, 0.96])], '#8c8378', 0.35, 0], [[at(new TorusGeometry(0.405, 0.022, 6, 48), [0, 0.36, 0], [slice + 0.3, 0.2, 0], [1, 0.97, 1])], '#e9dfcb', 0.5, 0]],
  'old-parachute-ring': () => [
    [[at(new TorusGeometry(0.44, 0.055, 10, 40), [0, 0.42, 0], [0.5, 0.3, 0])], '#a9a297', 0.3, 0.95],
    [[0, 1, 2, 3].map((i) => box(0.16, 0.5 + i * 0.12, 0.02, [-0.3 + i * 0.2, 0.12, 0.35 + i * 0.05], [1.25, i * 0.3 - 0.4, 0.1])), '#c2542a', 0.9, 0],
  ],
  // Dunes
  'chess-piece': () => [[[at(lathe([[0.01, 0], [0.26, 0], [0.27, 0.07], [0.2, 0.12], [0.11, 0.3], [0.1, 0.55], [0.17, 0.6], [0.1, 0.64], [0.01, 0.66]]), [0, 0.02, 0], [0.12, 0, 0.2]), at(new SphereGeometry(0.15, 20, 14), [-0.15, 0.78, 0.08])], '#e8dcc0', 0.35, 0]],
  'lantern-mug': () => [
    [[at(lathe([[0.01, 0.04], [0.26, 0.04], [0.29, 0.1], [0.29, 0.6], [0.26, 0.6], [0.25, 0.12], [0.01, 0.1]]), [0, 0.04, 0], [0.1, 0, -0.25]), at(new TorusGeometry(0.15, 0.04, 8, 20), [-0.28, 0.44, 0], [0, 0, 0.2])], '#d9cdb6', 0.3, 0.05],
    [[at(new CylinderGeometry(0.295, 0.295, 0.09, 28, 1, true), [0.09, 0.4, 0.04], [0.1, 0, -0.25])], '#d9731f', 0.4, 0.05],
  ],
  glove: () => [
    [[at(new CapsuleGeometry(0.2, 0.18, 6, 16), [0, 0.28, 0], [0.3, 0, 0], [1.1, 1, 0.6]), ...[0, 1, 2, 3].map((i) => at(new CapsuleGeometry(0.055, 0.2 + (i % 3) * 0.04, 4, 10), [-0.17 + i * 0.115, 0.6 - Math.abs(i - 1.4) * 0.03, 0.1 + i * 0.02], [0.45 + i * 0.12, 0, (1.5 - i) * 0.1])), at(new CapsuleGeometry(0.06, 0.16, 4, 10), [0.28, 0.36, 0.08], [0.3, 0, -0.8])], '#b9ab95', 0.8, 0],
    [[at(new TorusGeometry(0.2, 0.05, 8, 24), [0, 0.08, -0.06], [slice + 0.3, 0, 0], [1.1, 0.7, 1])], '#c2542a', 0.5, 0.3],
  ],
  'birthday-tape': () => [
    [[box(0.8, 0.1, 0.5, [0, 0.3, 0], [0.95, 0.2, 0])], '#2d3a40', 0.4, 0.1],
    [[at(new TorusGeometry(0.1, 0.03, 6, 18), [-0.18, 0.36, 0.08], [0.95 - slice, 0.2, 0]), at(new TorusGeometry(0.1, 0.03, 6, 18), [0.18, 0.36, 0.0], [0.95 - slice, 0.2, 0]), box(0.68, 0.02, 0.12, [0.0, 0.47, -0.08], [0.95, 0.2, 0])], '#f0c04a', 0.5, 0],
    [[rod([0.3, 0.1, 0.2], [0.55, 0.05, 0.5], 0.02), rod([0.55, 0.05, 0.5], [0.35, 0.04, 0.72], 0.02), rod([0.35, 0.04, 0.72], [0.7, 0.05, 0.85], 0.02)], '#5a3018', 0.3, 0.3],
  ],
  // Highlands
  'tide-stone': () => [
    [[at(new SphereGeometry(0.44, 28, 18), [0, 0.24, 0], [0, 0, 0], [1, 0.55, 0.8])], '#5e6d73', 0.25, 0.1],
    [[0, 1, 2].map((i) => { const y = 0.06 + i * 0.065, r = 0.44 * Math.sqrt(1 - (y / 0.242) ** 2); return at(new TorusGeometry(r, 0.013, 5, 44), [0, 0.24 + y, 0], [slice, 0, 0], [1, 0.8, 1]) }), '#dfe7e6', 0.4, 0],
  ],
  tooth: () => [[[at(tusk(), [0, 0, 0])], '#e6dcc6', 0.28, 0]],
  'mirror-frost': () => [[[at(new CylinderGeometry(0.46, 0.46, 0.03, 7), [0, 0.42, 0], [1.25, 0, 0.15]), at(new CylinderGeometry(0.24, 0.24, 0.03, 6), [0.36, 0.2, 0.12], [1.1, 0.7, 0]), at(new CylinderGeometry(0.2, 0.2, 0.03, 6), [-0.34, 0.16, 0.16], [1.0, -0.6, 0])], '#f3f7fb', 0.02, 1]],
  'survey-stake': () => [
    [[rod([0, -0.1, 0], [0.16, 1.25, 0], 0.035, 0.03)], '#b8b3a8', 0.4, 0.8],
    [[box(0.4, 0.24, 0.02, [0.36, 1.08, 0], [0, 0.2, -0.12]), box(0.1, 0.1, 0.1, [0.05, 0.35, 0])], '#e0641a', 0.7, 0],
  ],
  // Rift
  'voss-tag': () => [
    [[at(new CylinderGeometry(0.2, 0.2, 0.04, 24), [-0.16, 0.34, 0], [1.1, 0, 0.1]), at(new CylinderGeometry(0.2, 0.2, 0.04, 24), [0.16, 0.34, 0], [1.1, 0, 0.1]), box(0.32, 0.4, 0.04, [0, 0.34, 0], [1.1 - slice, 0, 0.1])], '#c9c4ba', 0.22, 0.95],
    [Array.from({ length: 13 }, (_, i) => at(new SphereGeometry(0.032, 8, 6), [0.34 + Math.sin(i * 0.5) * 0.26, 0.3 - i * 0.02, 0.05 + i * 0.045])), '#8d8578', 0.3, 0.95],
  ],
  'small-casing': () => [
    [[at(new SphereGeometry(0.34, 32, 20), [0, 0.32, 0], [0.2, 0, 0.35], [1, 1.25, 0.6]), at(new TorusGeometry(0.5, 0.025, 8, 48), [0, 0.32, 0], [0.2, 0.5, 0.35])], '#0b1016', 0.2, 0.4],
    [[at(new TorusGeometry(0.345, 0.014, 6, 48), [0, 0.32, 0], [0.2, 0, 0.35], [1, 1.25, 1])], '#05080a', 0.3, 0, '#8ccaff'],
  ],
  'warm-stone': () => [[[at(new IcosahedronGeometry(0.42, 2), [0, 0.28, 0], [0, 0, 0], [1.05, 0.72, 0.9])], '#4a1c10', 0.5, 0, '#5a1504']],
  'fourth-chair': () => [
    [[box(0.62, 0.05, 0.56, [0, 0.52, 0]), box(0.62, 0.5, 0.05, [0, 0.98, 0.29], [-0.15, 0, 0])].map((g) => at(g, [0, -0.05, 0], [0.08, 0, 0.16])), '#c2542a', 0.7, 0.05],
    [[rod([-0.27, 0.52, -0.24], [-0.3, 0, -0.28], 0.025), rod([0.27, 0.52, -0.24], [0.3, 0, -0.28], 0.025), rod([-0.27, 0.8, 0.27], [-0.3, 0, 0.32], 0.025), rod([0.27, 0.8, 0.27], [0.3, 0, 0.32], 0.025)].map((g) => at(g, [0, -0.05, 0], [0.08, 0, 0.16])), '#b8b3a8', 0.35, 0.9],
  ],
}

function tusk() {
  const g = new CylinderGeometry(0.012, 0.2, 1.1, 18, 18), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const k = (p.getY(i) + 0.55) / 1.1; p.setXYZ(i, p.getX(i) + k * k * 0.5 - 0.2, 0.02 + Math.sin(k * 1.35) * 0.72, p.getZ(i) * 0.7) }
  g.computeVertexNormals()
  return g
}

export function curioModel(id: string) {
  const g = new Group()
  const parts = MODELS[id]?.() ?? ([[[new OctahedronGeometry(0.4, 0).translate(0, 0.4, 0)], '#cbbf9f', 0.3, 0.4]] as Part[])
  for (const [geo, color, roughness, metalness, glow] of parts) {
    const m = new MeshStandardMaterial({ color, roughness, metalness, side: DoubleSide })
    if (glow) { m.emissive.set(glow); m.emissiveIntensity = 2 }
    const o = new Mesh(merge(geo), m)
    o.castShadow = true
    g.add(o)
  }
  g.scale.setScalar(1.25)
  return g
}
