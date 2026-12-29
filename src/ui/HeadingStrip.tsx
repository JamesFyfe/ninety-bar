import { useEffect, useRef } from 'react'
import { live } from '../runtime'
import type { GameState } from '../game/types'
import { SAMPLE_INFO } from '../game/meta'
import { useFrameLoop } from './hooks'
import { SAMPLE_SHAPE } from './icons'

export const DEPOSIT_RANGE = 45
const TAU = Math.PI * 2
const wrap = (a: number) => a - TAU * Math.round(a / TAU)
const TICKS = Array.from({ length: 24 }, (_, i) => ({
  angle: (i / 24) * TAU,
  label: ({ 0: 'N', 6: 'E', 12: 'S', 18: 'W' } as Record<number, string>)[i],
}))

/**
 * A compass drum seen edge-on. All 360 degrees are on it: ahead is wide in the middle, behind is
 * squeezed at the ends, so the lander and nearby rocks never leave the strip.
 */
export function HeadingStrip({ run }: { run: GameState }) {
  const svg = useRef<SVGSVGElement>(null)
  const width = useRef(520)
  const ticks = useRef<(SVGGElement | null)[]>([])
  const rocks = useRef(new Map<number, SVGGElement>())
  const lander = useRef<SVGGElement>(null)
  const landerText = useRef<SVGTextElement>(null)
  const ahead = useRef<SVGTextElement>(null)

  useEffect(() => {
    const el = svg.current
    if (!el) return
    const ro = new ResizeObserver(() => { width.current = el.clientWidth })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useFrameLoop(() => {
    const { rover, deposits } = live.run
    const w = width.current
    const x = (a: number) => w / 2 + (w / 2 - 16) * Math.sin(wrap(a) / 2)
    TICKS.forEach((t, i) => {
      const a = wrap(t.angle - rover.heading)
      const g = ticks.current[i]
      g?.setAttribute('transform', `translate(${x(a).toFixed(1)} 0)`)
      g?.setAttribute('opacity', (0.35 + 0.65 * Math.cos(a / 2)).toFixed(2))
    })

    let bestAngle = 0.32
    let aheadLabel = ''
    let aheadX = 0
    for (const d of deposits) {
      const el = rocks.current.get(d.id)
      if (!el) continue
      const dist = Math.hypot(d.x - rover.x, d.z - rover.z)
      const isSignal = d.kind === 'signal'
      const visible = !d.taken && (isSignal || dist < DEPOSIT_RANGE)
      el.style.display = visible ? '' : 'none'
      if (!visible) continue
      const a = wrap(Math.atan2(d.x - rover.x, -(d.z - rover.z)) - rover.heading)
      const near = Math.max(0, 1 - dist / DEPOSIT_RANGE)
      const scale = 0.62 + near * 0.3
      el.setAttribute('transform', `translate(${x(a).toFixed(1)} 13) scale(${scale.toFixed(2)}) translate(-12 -12)`)
      el.setAttribute('opacity', isSignal && dist >= DEPOSIT_RANGE ? '0.5' : '1')
      if (Math.abs(a) < bestAngle && dist < DEPOSIT_RANGE) {
        bestAngle = Math.abs(a)
        aheadX = x(a)
        aheadLabel = `${Math.round(dist)} m`
      }
    }
    if (ahead.current) {
      ahead.current.textContent = aheadLabel
      ahead.current.setAttribute('x', (aheadX + 13).toFixed(1))
    }

    const home = Math.hypot(rover.x, rover.z)
    const a = wrap(Math.atan2(-rover.x, rover.z) - rover.heading)
    const lx = x(a)
    lander.current?.setAttribute('transform', `translate(${lx.toFixed(1)} 0)`)
    if (landerText.current) {
      landerText.current.textContent = `Lander ${Math.round(home)} m`
      const right = lx > w - 104
      landerText.current.setAttribute('text-anchor', right ? 'end' : 'start')
      landerText.current.setAttribute('x', right ? '-13' : '13')
    }
  })

  return (
    <div className="strip plate" role="img" aria-label="Heading strip: lander and nearby samples">
      <svg ref={svg} width="100%" height="58">
        <line className="strip-rule" x1="0" x2="100%" y1="36.5" y2="36.5" />
        {TICKS.map((t, i) => (
          <g key={i} ref={(el) => { ticks.current[i] = el }}>
            {t.label
              ? <text className="strip-card" y="34" textAnchor="middle">{t.label}</text>
              : <path className="strip-tick" d={i % 3 === 0 ? 'M0 25V36' : 'M0 30V36'} />}
          </g>
        ))}
        {run.deposits.map((d) => (
          <g key={`${run.seed}-${d.id}`} className={`kind-${d.kind}`} style={{ display: 'none' }}
            ref={(el) => { if (el) rocks.current.set(d.id, el); else rocks.current.delete(d.id) }}>
            <title>{SAMPLE_INFO[d.kind].name}</title>
            <circle cx="12" cy="12" r="15" fill="#17100b" />
            {SAMPLE_SHAPE[d.kind]}
          </g>
        ))}
        <text ref={ahead} className="strip-ahead" y="19" />
        <g ref={lander} className="strip-lander">
          <path d="M0 39 7 45V54H-7V45Z" />
          <text ref={landerText} x="13" y="53" />
        </g>
      </svg>
      <span className="strip-index" />
    </div>
  )
}
