// Deterministic ground height, shared by the simulation and the renderer.
export const WORLD_RADIUS = 130

function hash(ix: number, iz: number, seed: number) {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

function noise(x: number, z: number, seed: number) {
  const ix = Math.floor(x), iz = Math.floor(z)
  const fx = x - ix, fz = z - iz
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz)
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed)
  const c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/** Ground height in metres. Flat pad around the lander; rises to a wall past WORLD_RADIUS. */
export function groundHeight(x: number, z: number, seed: number): number {
  const r = Math.hypot(x, z)
  const pad = Math.min(1, Math.max(0, (r - 7) / 16))
  let h = (noise(x / 34, z / 34, seed) - 0.5) * 9
  h += (noise(x / 11, z / 11, seed + 7) - 0.5) * 2
  h += (noise(x / 3.2, z / 3.2, seed + 13) - 0.5) * 0.35
  const rim = Math.max(0, r - WORLD_RADIUS)
  return h * pad + rim * rim * 0.05
}
