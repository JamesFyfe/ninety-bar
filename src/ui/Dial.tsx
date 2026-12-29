import { useRef } from 'react'
import { clamp, useFrameLoop, useReducedMotion } from './hooks'

export type Mood = 'ok' | 'warn' | 'dying'

const SWEEP = 128 // degrees either side of straight up
const at = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180
  return `${(60 + Math.sin(a) * r).toFixed(2)} ${(60 - Math.cos(a) * r).toFixed(2)}`
}
const arc = (from: number, to: number, r: number) =>
  `M${at(from, r)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to, r)}`
const BAND = arc(-SWEEP, SWEEP, 48)
const TICKS = Array.from({ length: 21 }, (_, i) => {
  const deg = -SWEEP + (i / 20) * SWEEP * 2
  return { major: i % 5 === 0, d: `M${at(deg, 41)}L${at(deg, i % 5 === 0 ? 33 : 37)}` }
})

/** A round pressure-gauge face. The needle runs on its own spring so it trembles with trouble. */
export function Dial({ label, value, mood, read, dangerFrom, dangerTo }: {
  label: string
  value: number
  mood: Mood
  /** live reading, 0..1 */
  read: () => number
  dangerFrom: number
  dangerTo: number
}) {
  const needle = useRef<SVGGElement>(null)
  const band = useRef<SVGPathElement>(null)
  const spring = useRef({ at: read(), v: 0 })
  const still = useReducedMotion()

  useFrameLoop((t, dt) => {
    const target = clamp(read())
    const s = spring.current
    if (still) s.at = target
    else {
      const h = Math.min(dt, 1 / 30)
      s.v += ((target - s.at) * 160 - s.v * 14) * h
      s.at += s.v * h
    }
    const shake = still ? 0 : (mood === 'dying' ? 2.6 : mood === 'warn' ? 1.1 : 0.35) * (Math.sin(t * 47) + Math.sin(t * 71 + 1)) * 0.5
    needle.current?.setAttribute('transform', `rotate(${(-SWEEP + clamp(s.at, -0.02, 1.02) * SWEEP * 2 + shake).toFixed(2)} 60 60)`)
    band.current?.setAttribute('stroke-dasharray', `${(target * 100).toFixed(1)} 200`)
  })

  const deg = (f: number) => -SWEEP + f * SWEEP * 2
  return (
    <div className={`dial ${mood}`} role="img" aria-label={`${label} ${value}`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="bezel" cx="60" cy="60" r="59" />
        <circle className="face" cx="60" cy="60" r="55.5" />
        <path className="track" d={BAND} />
        <path ref={band} className="band" d={BAND} pathLength={100} strokeDasharray="0 200" />
        <path className="danger-mark" d={arc(deg(dangerFrom), deg(dangerTo), 54)} />
        {TICKS.map((k) => <path key={k.d} className={k.major ? 'tick major' : 'tick'} d={k.d} />)}
        <g ref={needle} className="needle"><path d="M57.600 66 59 16h2l1.400 50Z" /></g>
        <circle className="hub" cx="60" cy="60" r="6" />
        <text className="dial-value" x="60" y="96" textAnchor="middle">{value}</text>
        <text className="dial-label" x="60" y="109" textAnchor="middle">{label}</text>
      </svg>
    </div>
  )
}
