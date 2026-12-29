// Jobs on the station board. They follow only from runs flown and story finds, so shopping never reshuffles them.
import { JOBS, REGION_RULES } from './config'
import { between, random } from './internal'
import { REGIONS, actOf } from './regions'
import type { Job, JobKind, Meta, RegionId, SampleKind } from './types'

const KINDS: JobKind[] = ['bring', 'fast', 'cool', 'steady', 'scout']
const COUNT = 3

/** The three jobs on offer now. Changes after every run, the same until then, only unlocked regions. */
export function jobsFor(meta: Meta): Job[] {
  const act = actOf(meta)
  const sim = { rng: Math.imul(meta.runs + 1, 2654435761) ^ Math.imul(act * 16 + meta.signalsFound + meta.recordersFound + meta.keystonesFound, 40503) }
  random(sim)
  const open = REGIONS.slice(0, Math.min(act, REGIONS.length))
  const kinds = [...KINDS]
  return Array.from({ length: COUNT }, (_, i) => {
    // The first is where the story is now, the others anywhere open
    const region = i === 0 ? open[open.length - 1] : open[Math.floor(random(sim) * open.length)]
    const [kind] = kinds.splice(Math.floor(random(sim) * kinds.length), 1) // never two of a kind
    return makeJob(sim, `${meta.runs}-${i}-${region}-${kind}`, kind, region)
  })
}

const round = (v: number, to: number) => Math.round(v / to) * to

function makeJob(sim: { rng: number }, id: string, kind: JobKind, region: RegionId): Job {
  const job = (target: number, ease: number, sample?: SampleKind): Job => ({
    id, kind, region, target, ...(sample && { sample }),
    // `ease` runs 0..1 from the hardest version of a job to the easiest
    reward: round(JOBS.runValue[region] * JOBS.share[kind] * (1.15 - 0.3 * ease), 5),
  })
  if (kind === 'bring') {
    const finds = REGION_RULES[region].finds
    const pick = Math.floor(random(sim) * finds.length) // listed dearest first
    const many = pick > 0 && random(sim) < (pick === 2 ? 0.6 : 0.4)
    return job(pick === 0 ? 1 : many ? 3 : 2, many || pick === 0 ? 0 : 1, finds[pick].kind)
  }
  if (kind === 'fast') { const t = round(between(sim, [55, 80]), 5); return job(t, (t - 55) / 25) }
  if (kind === 'cool') { const t = round(between(sim, [60, 75]), 5); return job(t, (t - 60) / 15) }
  if (kind === 'scout') { const t = round(between(sim, [80, 110]), 5); return job(t, (110 - t) / 30) }
  return job(2, 0.5)
}

const PLURAL: Record<SampleKind, [string, string]> = {
  basalt: ['basalt core', 'basalt cores'],
  glass: ['piece of volcanic glass', 'pieces of volcanic glass'],
  frost: ['sample of metal frost', 'samples of metal frost'],
  sulfide: ['lump of fool\'s gold', 'lumps of fool\'s gold'],
  zircon: ['zircon', 'zircons'],
  ripple: ['ripple stone', 'ripple stones'],
  signal: ['buried signal', 'buried signals'],
  recorder: ['Lantern recorder', 'Lantern recorders'],
  keystone: ['keystone', 'keystones'],
}

/** "Bring back 2 basalt cores" */
export function jobText({ kind, target, sample = 'basalt' }: Job): string {
  if (kind === 'bring') return `Bring back ${target} ${PLURAL[sample][target === 1 ? 0 : 1]}`
  if (kind === 'fast') return `Launch within ${target} seconds, with a sample aboard`
  if (kind === 'cool') return `Bring back a sample without going over ${target} heat`
  if (kind === 'steady') return `Finish ${target} repairs without a mistake and get home`
  return `Drive ${target} m from the lander and get home`
}
