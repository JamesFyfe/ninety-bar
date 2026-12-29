// Plays the whole story the way a sensible player would, and measures it. For the balance tests; not part of the game.
import { idleInput, playRun, type BotPlan } from './bot'
import { ECONOMY } from './config'
import { jobsFor } from './jobs'
import { TOOLS, buyTool, buyUpgrade, finishRun, newMeta, nextCost, toggleTool } from './meta'
import { REGIONS, STORY_KIND, actOf } from './regions'
import { createRun, stepRun } from './sim'
import type { Job, Meta, RegionId, SampleKind, ToolId, UpgradeId } from './types'

export const COMMON: Record<RegionId, SampleKind[]> = {
  plains: ['frost', 'glass', 'basalt'],
  dunes: ['sulfide', 'glass', 'basalt'],
  highlands: ['zircon', 'frost', 'sulfide'],
  rift: ['ripple', 'zircon', 'glass'],
}
/** Straight for the story find (or the heart), then whatever is near on the way home. */
export const storyPlan = (region: RegionId): BotPlan => ({
  region, want: [...(STORY_KIND[region] ? [STORY_KIND[region]] : []), ...COMMON[region]],
  maxSamples: 9, bail: 0.1, perMetre: 0, care: 1.2, heart: region === 'rift' ? 'answer' : undefined,
})
/** Fill the rack and get home with something in hand. */
export const farmPlan = (region: RegionId): BotPlan => ({
  region, want: COMMON[region], maxSamples: 9, bail: 0.1, perMetre: 0, care: 1.8,
})
/** A first evening: near rocks only, early home. */
export const CAUTIOUS: BotPlan = { want: ['basalt'], maxSamples: 2, bail: 0.4, perMetre: 0.002 }
export const GREEDY: BotPlan = { want: ['frost', 'glass'], maxSamples: 9, bail: 0.15, perMetre: 0 }

const UPGRADE_IDS = Object.keys(ECONOMY.upgradeCosts) as UpgradeId[]
const TOOL_IDS = Object.keys(TOOLS) as ToolId[]
export const averageLevel = (meta: Meta) => UPGRADE_IDS.reduce((n, id) => n + meta.upgrades[id], 0) / UPGRADE_IDS.length

/** Buys the cheapest thing it can until the money is gone. Every line and tool gets its turn. */
export function shop(meta: Meta): Meta {
  for (;;) {
    const offers = [
      ...UPGRADE_IDS.map((id) => ({ cost: nextCost(meta, id) ?? Infinity, buy: () => buyUpgrade(meta, id) })),
      ...TOOL_IDS.filter((id) => !meta.tools.includes(id) && TOOLS[id].act <= actOf(meta))
        .map((id) => ({ cost: TOOLS[id].cost, buy: () => buyTool(meta, id) })),
    ].sort((a, b) => a.cost - b.cost)
    const next = offers[0].cost < Infinity ? offers[0].buy() : meta
    if (next === meta) return meta
    meta = next
  }
}

const TOOL_TASTE: Record<RegionId, ToolId[]> = {
  plains: ['foam', 'jets'], dunes: ['foam', 'jets', 'anchor'], highlands: ['kite', 'foam', 'jets'], rift: ['foam', 'jets'],
}
export function pack(meta: Meta, region: RegionId): Meta {
  for (const id of meta.loadout) meta = toggleTool(meta, id)
  for (const id of [...TOOL_TASTE[region], ...TOOL_IDS]) if (!meta.loadout.includes(id)) meta = toggleTool(meta, id)
  return meta
}

export interface Campaign {
  meta: Meta
  /** runs flown in each act */
  runs: [number, number, number, number]
  /** progress on the first run in each act */
  entry: Meta[]
  jobsTaken: number
}

export function campaign(start: number): Campaign {
  let meta = newMeta()
  const runs: Campaign['runs'] = [0, 0, 0, 0], entry: Meta[] = []
  let failed = 2, jobsTaken = 0 // begin with a couple of careful trips
  while (!meta.ending && meta.runs < 80) {
    const act = actOf(meta) as 1 | 2 | 3 | 4
    const region = REGIONS[act - 1]
    meta = pack(meta, region)
    if (!entry[act - 1]) { entry[act - 1] = meta; if (act > 1) failed = 0 }
    // After losing a story run, earn before trying again
    const story = failed === 0
    const plan = story ? storyPlan(region) : averageLevel(meta) < 0.3 ? { ...CAUTIOUS, want: ['glass', 'basalt'] as SampleKind[], maxSamples: 3 } : farmPlan(region)
    const job = pickJob(jobsFor(meta), region, story)
    if (job) jobsTaken++
    if (job?.kind === 'bring') plan.want = story ? [plan.want[0], job.sample!, ...plan.want.slice(1)] : [job.sample!, ...plan.want]
    const before = actOf(meta), found = foundIn(meta)
    meta = finishRun(meta, playRun(start * 1009 + meta.runs * 31, meta, { ...plan, job }).state).meta
    runs[act - 1]++
    if (story) failed = foundIn(meta) > found || actOf(meta) !== before ? 0 : 1
    else failed--
    meta = shop(meta)
  }
  return { meta, runs, entry, jobsTaken }
}
const foundIn = (m: Meta) => m.signalsFound + m.recordersFound + m.keystonesFound
/** Only jobs that do not fight the plan. */
function pickJob(jobs: Job[], region: RegionId, story: boolean): Job | null {
  const fits = jobs.filter((j) => j.region === region && (story ? j.kind === 'scout' || j.kind === 'steady' || j.kind === 'bring' : true))
  return fits.sort((a, b) => b.reward - a.reward)[0] ?? null
}

// ---------------------------------------------------------------- measuring

export const SEEDS = Array.from({ length: 100 }, (_, i) => i * 7919 + 1)
export const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]

/** Progress on arriving in a region, with every upgrade line at one level. */
export function atLevel(level: number, region: RegionId = 'plains'): Meta {
  const m = newMeta(), act = REGIONS.indexOf(region)
  for (const id of UPGRADE_IDS) m.upgrades[id] = level
  if (act > 0) m.signalsFound = 3
  if (act > 1) m.recordersFound = 3
  if (act > 2) m.keystonesFound = 3
  return m
}

export function survey(meta: Meta, plan: BotPlan) {
  const runs = SEEDS.map((seed) => finishRun(meta, playRun(seed, meta, plan).state).result)
  const share = (f: (r: (typeof runs)[number]) => boolean) => Math.round(runs.filter(f).length / runs.length * 100)
  return {
    'escape %': share((r) => r.escaped),
    'story %': share((r) => r.storyFound !== null || r.ending !== null),
    'cooked %': share((r) => r.cause === 'cooked'),
    credits: Math.round(runs.reduce((n, r) => n + r.credits, 0) / runs.length),
    samples: +(runs.reduce((n, r) => n + r.samples.length, 0) / runs.length).toFixed(1),
    'surface s': Math.round(median(runs.map((r) => r.surfaceTime))),
  }
}

/** How long a parked rover lasts. */
export function idleLife(meta: Meta) {
  const times = SEEDS.map((seed) => {
    const s = createRun(seed, meta, { region: 'plains', job: null }), input = idleInput()
    while (s.phase !== 'lost') {
      input.action = s.phase === 'descent' && s.craft.altitude < 62
      stepRun(s, input, 1 / 60)
    }
    return s.surfaceTime
  })
  return { min: Math.min(...times), median: median(times), max: Math.max(...times) }
}

/** Story finds and farming runs at every upgrade level. */
export const regionTable = (region: RegionId) => Object.fromEntries([0, 1, 2, 3].flatMap((level) => [
  [`${region} ${level}, story`, survey(atLevel(level, region), storyPlan(region))],
  [`${region} ${level}, farm`, survey(atLevel(level, region), farmPlan(region))],
])) as Record<string, ReturnType<typeof survey>>

/** Many whole stories, and how each region goes for a player who has just arrived in it. */
export function storyStats(first: number, count: number) {
  const all = Array.from({ length: count }, (_, i) => campaign(first + i))
  const acts = REGIONS.map((region, act) => {
    const tries = all.flatMap(({ entry }, i) => [0, 1, 2].map((k) => {
      const { result } = finishRun(entry[act], playRun((first + i) * 613 + k * 7919, entry[act], storyPlan(region)).state)
      return result.storyFound !== null || result.ending !== null
    }))
    return {
      runs: median(all.map((c) => c.runs[act])),
      'level on arrival': +median(all.map((c) => averageLevel(c.entry[act]))).toFixed(2),
      'story % on arrival': Math.round(tries.filter(Boolean).length / tries.length * 100),
    }
  })
  const total = all.map((c) => c.meta.runs)
  return {
    all, acts, total: median(total), shortest: Math.min(...total), longest: Math.max(...total),
  }
}
