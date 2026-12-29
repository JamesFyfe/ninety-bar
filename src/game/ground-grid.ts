// Where a stock rover can drive: a coarse height grid, a round-trip reach map, and routes for the bot.
import { REACH } from './config'
import { WORLD_RADIUS, groundHeight } from './terrain'
import type { Vec2 } from './types'

const C = REACH.cell
const HALF = Math.floor((WORLD_RADIUS - 4) / C)
const N = HALF * 2 + 1
const CELLS = N * N
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
  .map(([i, k]) => ({ i, k, by: k * N + i, length: Math.hypot(i, k) * C }))

export interface Grid { heights: Float32Array }
const cellOf = (x: number, z: number) => {
  const i = Math.round(x / C) + HALF, k = Math.round(z / C) + HALF
  return i < 0 || k < 0 || i >= N || k >= N ? -1 : k * N + i
}
const centre = (cell: number): Vec2 => ({ x: ((cell % N) - HALF) * C, z: (Math.floor(cell / N) - HALF) * C })

export function buildGrid(seed: number): Grid {
  const heights = new Float32Array(CELLS)
  for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
    const x = (i - HALF) * C, z = (k - HALF) * C
    heights[k * N + i] = Math.hypot(x, z) > HALF * C ? NaN : groundHeight(x, z, seed) // NaN fails every slope test
  }
  return { heights }
}

/** True if the rover can drive from the lander to a point and back again. */
export function reachMap({ heights }: Grid): (x: number, z: number) => boolean {
  const flood = (sign: 1 | -1) => {
    const seen = new Uint8Array(CELLS), queue = new Int32Array(CELLS)
    let head = 0, tail = 0
    const home = cellOf(0, 0)
    seen[home] = 1; queue[tail++] = home
    while (head < tail) {
      const at = queue[head++]
      for (const s of STEPS) {
        const to = at + s.by
        if (to < 0 || to >= CELLS || seen[to]) continue
        const slope = sign * (heights[to] - heights[at]) / s.length
        if (slope <= REACH.climb && slope >= -REACH.descend) { seen[to] = 1; queue[tail++] = to }
      }
    }
    return seen
  }
  const out = flood(1), back = flood(-1)
  return (x, z) => { const c = cellOf(x, z); return c >= 0 && !!out[c] && !!back[c] }
}

/** A route planner toward one goal: gives a point a little way ahead of where the rover is. */
export function routeTo({ heights }: Grid, goal: Vec2, avoid: (Vec2 & { radius: number })[] = []): (from: Vec2) => Vec2 {
  const cost = new Float32Array(CELLS).fill(Infinity), next = new Int32Array(CELLS).fill(-1)
  const extra = new Uint8Array(CELLS)
  for (const v of avoid) {
    const r = v.radius + 1.5
    for (let z = -r; z <= r; z += C) for (let x = -r; x <= r; x += C) {
      const c = Math.hypot(x, z) <= r ? cellOf(v.x + x, v.z + z) : -1
      if (c >= 0) extra[c] = 1
    }
  }
  // Binary heap of [cost, cell]
  const keys: number[] = [], cells: number[] = []
  const push = (key: number, cell: number) => {
    let i = keys.length
    while (i > 0) {
      const up = (i - 1) >> 1
      if (keys[up] <= key) break
      keys[i] = keys[up]; cells[i] = cells[up]; i = up
    }
    keys[i] = key; cells[i] = cell
  }
  const pop = () => {
    const top = cells[0], key = keys.pop()!, cell = cells.pop()!
    const n = keys.length
    if (n) {
      let i = 0
      for (;;) {
        let c = i * 2 + 1
        if (c >= n) break
        if (c + 1 < n && keys[c + 1] < keys[c]) c++
        if (keys[c] >= key) break
        keys[i] = keys[c]; cells[i] = cells[c]; i = c
      }
      keys[i] = key; cells[i] = cell
    }
    return top
  }
  const start = cellOf(goal.x, goal.z)
  if (start >= 0) { cost[start] = 0; push(0, start) }
  const done = new Uint8Array(CELLS)
  // Spreads out from the goal only as far as it has been asked about
  const reach = (cell: number) => {
    while (!done[cell] && keys.length) {
      const at = pop()
      if (done[at]) continue
      done[at] = 1
      for (const s of STEPS) {
        const from = at + s.by
        if (from < 0 || from >= CELLS || done[from]) continue
        const slope = (heights[at] - heights[from]) / s.length // driving from `from` to `at`
        if (!(slope <= REACH.climb && slope >= -REACH.descend)) continue
        const c = cost[at] + s.length * (1 + Math.max(0, slope) * 2.5 + extra[from] * 3)
        if (c < cost[from]) { cost[from] = c; next[from] = at; push(c, from) }
      }
    }
    return done[cell] === 1
  }
  return (from) => {
    let cell = cellOf(from.x, from.z)
    if (cell < 0 || Math.hypot(goal.x - from.x, goal.z - from.z) < C * 2.5 || !reach(cell)) return goal
    for (let i = 0; i < 3 && next[cell] >= 0; i++) cell = next[cell]
    return cell === start ? goal : centre(cell)
  }
}
