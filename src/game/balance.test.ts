import { describe, expect, it } from 'vitest'
import { idleInput, playRun, type BotPlan } from './bot'
import { buyUpgrade, finishRun, newMeta, nextCost } from './meta'
import { createRun, stepRun } from './sim'
import type { Meta, UpgradeId } from './types'

const SEEDS = Array.from({ length: 100 }, (_, i) => i * 7919 + 1)
const IDS: UpgradeId[] = ['insulation', 'coolant', 'hull', 'motor', 'drill', 'cargo']
const atLevel = (n: number): Meta => {
  const m = newMeta()
  for (const id of IDS) m.upgrades[id] = n
  return m
}
const CAUTIOUS: BotPlan = { want: ['basalt'], maxSamples: 2, bail: 0.4, perMetre: 0.002 }
const GREEDY: BotPlan = { want: ['frost', 'glass'], maxSamples: 9, bail: 0.25, perMetre: 0 }
const SIGNAL: BotPlan = { want: ['signal', 'frost', 'glass'], maxSamples: 9, bail: 0.2, perMetre: 0.0028 }

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]

function survey(meta: Meta, plan: BotPlan) {
  const runs = SEEDS.map((seed) => finishRun(meta, playRun(seed, meta, plan).state).result)
  const share = (f: (r: (typeof runs)[number]) => boolean) => runs.filter(f).length / runs.length
  return {
    'escape %': Math.round(share((r) => r.escaped) * 100),
    'signal %': Math.round(share((r) => r.signalRecovered) * 100),
    'cooked %': Math.round(share((r) => r.cause === 'cooked') * 100),
    credits: Math.round(runs.reduce((n, r) => n + r.credits, 0) / runs.length),
    samples: +(runs.reduce((n, r) => n + r.samples.length, 0) / runs.length).toFixed(1),
    'surface s': Math.round(median(runs.map((r) => r.surfaceTime))),
  }
}

function idleLife(meta: Meta) {
  const times = SEEDS.map((seed) => {
    const s = createRun(seed, meta)
    const input = idleInput()
    while (s.phase !== 'lost') {
      input.action = s.phase === 'descent' && s.craft.altitude < 62
      stepRun(s, input, 1 / 60)
    }
    return s.surfaceTime
  })
  return { min: Math.min(...times), median: median(times), max: Math.max(...times) }
}

/** Plays the whole story, buying the cheapest upgrade it can after every run. */
function campaign(start: number) {
  let meta = newMeta()
  while (meta.signalsFound < 3 && meta.runs < 40) {
    const levels = IDS.reduce((n, id) => n + meta.upgrades[id], 0)
    const plan: BotPlan = levels < 3 ? { ...CAUTIOUS, want: ['glass', 'basalt'], maxSamples: 3 }
      : levels < 7 ? { ...SIGNAL, want: ['glass', 'frost'], bail: 0.35 } : SIGNAL
    meta = finishRun(meta, playRun(start * 1009 + meta.runs * 31, meta, plan).state).meta
    for (;;) {
      const id = [...IDS].sort((a, b) => (nextCost(meta, a) ?? 1e9) - (nextCost(meta, b) ?? 1e9))[0]
      const next = buyUpgrade(meta, id)
      if (next === meta) break
      meta = next
    }
  }
  return meta.runs
}

describe('balance', () => {
  it('matches the design targets', () => {
    const table = {
      'none, cautious': survey(atLevel(0), CAUTIOUS),
      'none, cautious, hard landing': survey(atLevel(0), { ...CAUTIOUS, brakes: false }),
      'none, greedy': survey(atLevel(0), GREEDY),
      'none, signal': survey(atLevel(0), SIGNAL),
      'mid (all 1), signal': survey(atLevel(1), SIGNAL),
      'mid (all 2), signal': survey(atLevel(2), SIGNAL),
      'max, signal': survey(atLevel(3), SIGNAL),
    }
    const idle = { none: idleLife(atLevel(0)), max: idleLife(atLevel(3)) }
    const story = Array.from({ length: 40 }, (_, i) => campaign(i + 1))
    console.table(table)
    console.table(idle)
    console.log('runs to finish the story: median', median(story), 'range', Math.min(...story), '-', Math.max(...story))

    const cheapest = Math.min(...IDS.map((id) => nextCost(newMeta(), id)!))
    expect(table['none, cautious']['escape %']).toBeGreaterThan(75)
    expect(table['none, cautious'].credits).toBeGreaterThanOrEqual(cheapest)
    expect(table['none, greedy']['escape %']).toBeLessThan(30)
    expect(table['mid (all 1), signal']['signal %']).toBeGreaterThan(20)
    expect(table['mid (all 1), signal']['signal %']).toBeLessThan(75)
    expect(table['max, signal']['signal %']).toBeGreaterThan(85)
    expect(idle.none.min).toBeGreaterThanOrEqual(60)
    expect(idle.none.max).toBeLessThanOrEqual(110)
    expect(idle.max.median).toBeGreaterThan(210)
    expect(idle.max.median).toBeLessThan(270)
    expect(median(story)).toBeGreaterThanOrEqual(8)
    expect(median(story)).toBeLessThanOrEqual(12)
  }, 120_000)
})
