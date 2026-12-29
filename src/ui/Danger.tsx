// What the edge of the glass does when things go wrong. The centre always stays clear.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { GameState } from '../game/types'
import { onGameEvent } from '../runtime'
import { clamp } from './hooks'

function mulberry(seed: number) {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Crack { d: string; from: number; width: number; facet?: boolean }

/**
 * Impact stars around the rim: near-straight spokes, chords between them, a few facets that catch
 * light. `from` is the damage at which each piece appears.
 */
function drawCracks(seed: number, w: number, h: number): Crack[] {
  const rnd = mulberry(seed ^ 0x9e3779b9)
  const cracks: Crack[] = []
  const reach = Math.min(w, h) * 0.36
  const path = (pts: number[][]) => 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')
  // Rim positions avoid the middle of the bottom, where prompts live.
  const rim = [[0, 0.3], [1, 0.44], [0.24, 0], [1, 0.12], [0, 0.62], [0.8, 0], [0.04, 0], [1, 0.7]]
  rim.forEach(([u, v], n) => {
    const cx = u * w, cy = v * h
    const inward = Math.atan2(h / 2 - cy, w / 2 - cx)
    const start = 0.32 + n * 0.075
    const count = 6 + Math.floor(rnd() * 3)
    const spokes: number[][][] = []
    for (let i = 0; i < count; i++) {
      let angle = inward + ((i + 0.5 + (rnd() - 0.5) * 0.7) / count - 0.5) * 2.9
      const length = reach * (0.35 + rnd() * rnd() * 0.75)
      const pts = [[cx, cy]]
      for (let k = 1; k <= 4; k++) {
        const [x, y] = pts[k - 1]
        const step = (length / 4) * (0.7 + rnd() * 0.6)
        pts.push([x + Math.cos(angle) * step, y + Math.sin(angle) * step])
        angle += (rnd() - 0.5) * 0.3
      }
      spokes.push(pts)
      const from = start + rnd() * 0.16
      cracks.push({ d: path(pts), from, width: 1.7 })
      if (rnd() < 0.55) {
        const [x, y] = pts[2], a = angle + (rnd() < 0.5 ? -0.55 : 0.55), l = length * 0.35
        cracks.push({ d: path([[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]]), from: from + 0.16, width: 1 })
      }
    }
    for (let i = 1; i < count; i++) {
      for (const k of [1, 2]) {
        if (rnd() < 0.4) continue
        const a = spokes[i - 1][k], b = spokes[i][k]
        const from = start + 0.1 + k * 0.05 + rnd() * 0.1
        cracks.push({ d: path([a, b]), from, width: 1.1 })
        if (k === 1 && rnd() < 0.6) cracks.push({ d: path([[cx, cy], a, b]) + 'Z', from, width: 0, facet: true })
      }
    }
  })
  return cracks
}

function useViewport() {
  const [size, set] = useState({ w: innerWidth, h: innerHeight })
  useEffect(() => {
    const on = () => set({ w: innerWidth, h: innerHeight })
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return size
}

export function Danger({ run }: { run: GameState }) {
  const { w, h } = useViewport()
  const cracks = useMemo(() => drawCracks(run.seed, w, h), [run.seed, w, h])
  const [flash, setFlash] = useState(0)
  const lastHull = useRef(run.hull)

  useEffect(() => {
    // Steady pressure is slow; only a real knock drops the hull this much between two ticks.
    if (lastHull.current - run.hull > 1.4) setFlash((n) => n + 1)
    lastHull.current = run.hull
  })
  useEffect(() => onGameEvent((e) => { if (e.type === 'repairMiss' || (e.type === 'bolt' && e.hit)) setFlash((n) => n + 1) }), [])

  const hull = run.hull / run.maxHull
  const damage = run.phase === 'lost' ? 1.2 : 1 - hull
  const onGround = run.phase === 'surface' || run.phase === 'lost'
  const haze = onGround ? clamp((run.heat - 72) / 28) : 0
  const dying = run.phase === 'surface' && (hull <= 0.25 || run.heat >= 100)

  return (
    <div className="danger" aria-hidden="true">
      <div className="haze" style={{ opacity: dying ? haze * 0.4 : haze }} />
      {dying && <div className="dying-edge" style={{ '--dread': clamp(1 - hull * 3, 0.35, 1) } as CSSProperties} />}
      <svg className="cracks" width={w} height={h}>
        {cracks.filter((c) => damage > c.from).map((c, i) => {
          if (c.facet) return <path key={i} d={c.d} className="crack-facet" />
          const grown = clamp((damage - c.from) / 0.16, 0.25, 1)
          return (
            <g key={`${c.from}-${i}`} strokeDasharray={`${grown} 2`}>
              <path d={c.d} pathLength={1} className="crack-shade" strokeWidth={c.width + 1} transform="translate(1 1.2)" />
              <path d={c.d} pathLength={1} className="crack-light" strokeWidth={c.width} />
            </g>
          )
        })}
      </svg>
      {flash > 0 && <div key={flash} className="flash" />}
    </div>
  )
}
