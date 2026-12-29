import { useEffect, useRef } from 'react'
import { live } from '../runtime'
import type { GameState } from '../game/types'
import { SAMPLE_INFO } from '../game/meta'
import { isStory } from '../game/regions'
import { useFrameLoop } from './hooks'
import { BOLT_SHAPE, CURIO_SHAPE, HEART_SHAPE, SAMPLE_SHAPE } from './icons'

/** Curios are small: the antenna only picks them up close by. */
const CURIO_RANGE = 25
const BOLTS = 4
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
  const curio = useRef<SVGGElement>(null)
  const heart = useRef<SVGGElement>(null)
  const heartText = useRef<SVGTextElement>(null)
  const bolts = useRef<(SVGGElement | null)[]>([])
  const dark = run.parts.antenna.broken

  useEffect(() => {
    const el = svg.current
    if (!el) return
    const ro = new ResizeObserver(() => { width.current = el.clientWidth })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useFrameLoop((t) => {
    const { rover, deposits } = live.run
    const w = width.current
    const deaf = live.run.parts.antenna.broken
    const range = deaf ? 0 : live.run.scanRange
    const place = (el: SVGGElement | null, p: { x: number; z: number } | null | undefined, reach: number, scale: number) => {
      if (!el) return 0
      const dist = p ? Math.hypot(p.x - rover.x, p.z - rover.z) : Infinity
      const visible = !!p && !deaf && dist <= reach
      el.style.display = visible ? '' : 'none'
      if (visible) el.setAttribute('transform', `translate(${x(Math.atan2(p.x - rover.x, -(p.z - rover.z)) - rover.heading).toFixed(1)} 13) scale(${scale}) translate(-12 -12)`)
      return dist
    }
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
      const story = isStory(d.kind)
      const glint = d.expires !== null
      const visible = !d.taken && !deaf && (story || glint || dist < range)
      el.style.display = visible ? '' : 'none'
      if (!visible) continue
      const a = wrap(Math.atan2(d.x - rover.x, -(d.z - rover.z)) - rover.heading)
      const near = Math.max(0, 1 - dist / Math.max(1, Math.min(range, 80)))
      const scale = 0.6 + near * 0.32 + (glint ? 0.14 + 0.1 * Math.sin(t * 11) : 0)
      el.setAttribute('transform', `translate(${x(a).toFixed(1)} 13) scale(${scale.toFixed(2)}) translate(-12 -12)`)
      el.setAttribute('opacity', glint ? (Math.sin(t * 11) > -0.4 ? '1' : '0.25') : story && dist >= range ? '0.5' : dist > 80 ? '0.7' : '1')
      if (Math.abs(a) < bestAngle && (dist < range || glint)) {
        bestAngle = Math.abs(a)
        aheadX = x(a)
        aheadLabel = `${Math.round(dist)} m`
      }
    }
    if (ahead.current) {
      ahead.current.textContent = aheadLabel
      ahead.current.setAttribute('x', (aheadX + 13).toFixed(1))
    }

    place(curio.current, live.run.curio?.taken ? null : live.run.curio, CURIO_RANGE, 0.85)
    const toHeart = place(heart.current, live.run.heart?.stage === 'sealed' || live.run.heart?.stage === 'waiting' ? live.run.heart : null, Infinity, 0.95 + 0.06 * Math.sin(t * 2.2))
    if (heartText.current) heartText.current.textContent = Number.isFinite(toHeart) && toHeart > 12 ? `${Math.round(toHeart)}` : ''
    bolts.current.forEach((el, i) => place(el, live.run.bolts[i], Infinity, Math.sin(t * 26) > 0 ? 0.95 : 0.7))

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
    <div className={`strip plate ${dark ? 'dark' : ''}`} role="img" aria-label="Heading strip: lander and nearby samples">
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
          <g key={`${run.seed}-${d.id}`} className={`kind-${d.kind} ${d.expires === null ? '' : 'glint'}`} style={{ display: 'none' }}
            ref={(el) => { if (el) rocks.current.set(d.id, el); else rocks.current.delete(d.id) }}>
            <title>{SAMPLE_INFO[d.kind].name}</title>
            <circle cx="12" cy="12" r="15" fill="#17100b" />
            {SAMPLE_SHAPE[d.kind]}
          </g>
        ))}
        <g ref={curio} className="strip-curio" style={{ display: 'none' }}><circle cx="12" cy="12" r="15" fill="#17100b" />{CURIO_SHAPE}</g>
        <g ref={heart} className="strip-heart" style={{ display: 'none' }}><circle cx="12" cy="12" r="15" fill="#17100b" />{HEART_SHAPE}<text ref={heartText} x="28" y="18" /></g>
        {Array.from({ length: BOLTS }, (_, i) => <g key={i} ref={(el) => { bolts.current[i] = el }} className="strip-bolt" style={{ display: 'none' }}><circle cx="12" cy="12" r="15" fill="#17100b" />{BOLT_SHAPE}</g>)}
        <text ref={ahead} className="strip-ahead" y="19" />
        <g ref={lander} className="strip-lander">
          <path d="M0 39 7 45V54H-7V45Z" />
          <text ref={landerText} x="13" y="53" />
        </g>
      </svg>
      {dark && <span className="strip-lost">No antenna</span>}
      <span className="strip-index" />
    </div>
  )
}
