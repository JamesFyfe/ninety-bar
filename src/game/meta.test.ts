import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ECONOMY, UPGRADE_EFFECTS } from './config'
import {
  SAMPLE_INFO, TOOLS, UPGRADES, buyTool, buyUpgrade, finishRun, loadMeta, newMeta, nextCost, saveMeta, toggleTool,
} from './meta'
import { start } from './testkit'
import type { GameState, Meta, Phase, RegionId, SampleKind, UpgradeId } from './types'

const ended = (phase: Phase, cargo: SampleKind[], region: RegionId = 'plains', more: Partial<GameState> = {}) =>
  Object.assign(start(1, newMeta(), region), { phase, cargo, ...more })

describe('scoring', () => {
  it('pays in full for an escape and counts the signal', () => {
    const { meta, result } = finishRun(newMeta(), ended('escaped', ['basalt', 'signal']))
    expect(result).toMatchObject({ escaped: true, credits: 340, storyFound: 'signal', region: 'plains' })
    expect(meta).toMatchObject({ credits: 340, signalsFound: 1, runs: 1, escapes: 1, bestHaul: 340, seen: ['basalt', 'signal'] })
  })
  it('pays a quarter for a loss and loses the signal', () => {
    const { meta, result } = finishRun(newMeta(), ended('lost', ['glass', 'signal']))
    expect(result).toMatchObject({ escaped: false, credits: 22, storyFound: null })
    expect(meta).toMatchObject({ signalsFound: 0, runs: 1, escapes: 0, seen: [] })
  })
  it('counts each region\'s own story find, and never past three', () => {
    expect(finishRun(newMeta(), ended('escaped', ['recorder'], 'dunes')).meta.recordersFound).toBe(1)
    expect(finishRun(newMeta(), ended('escaped', ['keystone'], 'highlands')).meta.keystonesFound).toBe(1)
    const full = { ...newMeta(), signalsFound: 3 }
    const { meta, result } = finishRun(full, ended('escaped', ['signal']))
    expect([meta.signalsFound, result.storyFound]).toEqual([3, null])
  })
  it('keeps a curio either way, once', () => {
    const curio = { id: 'melted-coin', x: 0, z: 0, taken: true }
    for (const phase of ['escaped', 'lost'] as const) {
      const { meta, result } = finishRun(newMeta(), ended(phase, [], 'plains', { curio }))
      expect([meta.curios, result.newCurio]).toEqual([['melted-coin'], 'melted-coin'])
      const again = finishRun(meta, ended(phase, [], 'plains', { curio }))
      expect([again.meta.curios, again.result.newCurio]).toEqual([['melted-coin'], null])
    }
    expect(finishRun(newMeta(), ended('escaped', [], 'plains', { curio: { ...curio, taken: false } })).meta.curios).toEqual([])
  })
  it('does not change the old meta', () => {
    const before = newMeta(), copy = structuredClone(before)
    finishRun(before, ended('escaped', ['basalt', 'signal']))
    expect(before).toEqual(copy)
  })
})

describe('tools', () => {
  const rich = (more: Partial<Meta> = {}): Meta => ({ ...newMeta(), credits: 5000, ...more })
  it('are bought once, for money, in their act, and fill free slots', () => {
    const poor = newMeta()
    expect(buyTool(poor, 'foam')).toBe(poor)
    const early = rich()
    expect(buyTool(early, 'kite')).toBe(early)
    let meta = buyTool(rich({ signalsFound: 3, recordersFound: 3 }), 'kite')
    expect(meta).toMatchObject({ credits: 5000 - TOOLS.kite.cost, tools: ['kite'], loadout: ['kite'] })
    expect(buyTool(meta, 'kite')).toBe(meta)
    meta = buyTool(buyTool(meta, 'foam'), 'jets')
    expect(meta.tools).toEqual(['kite', 'foam', 'jets'])
    expect(meta.loadout).toEqual(['kite', 'foam'])
  })
  it('go in and out of two slots', () => {
    const meta = rich({ tools: ['foam', 'jets', 'flare'], loadout: ['foam', 'jets'] })
    expect(toggleTool(meta, 'flare')).toBe(meta) // both slots taken
    expect(toggleTool(meta, 'kite')).toBe(meta) // not owned
    const one = toggleTool(meta, 'foam')
    expect(one.loadout).toEqual(['jets'])
    expect(toggleTool(one, 'flare').loadout).toEqual(['jets', 'flare'])
  })
})

describe('upgrades', () => {
  it('can be bought to level 3, never beyond, never on credit, without touching the old meta', () => {
    const poor = newMeta()
    expect(buyUpgrade(poor, 'hull')).toBe(poor)
    let meta = { ...newMeta(), credits: 1e6 }
    const first = meta
    for (let i = 0; i < 3; i++) meta = buyUpgrade(meta, 'hull')
    expect(meta.upgrades.hull).toBe(3)
    expect(first.upgrades.hull).toBe(0)
    expect(meta.credits).toBe(1e6 - ECONOMY.upgradeCosts.hull.reduce((a, b) => a + b))
    expect(nextCost(meta, 'hull')).toBeNull()
    expect(buyUpgrade(meta, 'hull')).toBe(meta)
  })
  it('change the run they are bought for', () => {
    const base = start(1)
    for (const id of Object.keys(UPGRADES) as UpgradeId[]) {
      const meta = newMeta()
      meta.upgrades[id] = 1
      expect(start(1, meta)).not.toEqual(base)
    }
    const meta = newMeta()
    meta.upgrades.cargo = 3
    expect(start(1, meta).cargoMax).toBe(UPGRADE_EFFECTS.cargoMax[3])
  })
  it('have one-sentence blurbs', () => {
    for (const { blurb } of [...Object.values(UPGRADES), ...Object.values(SAMPLE_INFO), ...Object.values(TOOLS)]) {
      expect(blurb).toMatch(/^[A-Z][^—]+\.$/)
    }
    // The shop highlights the level in these
    for (const { blurb } of Object.values(UPGRADES)) expect(blurb).toMatch(/\d+%? \/ \d+%? \/ \d+%?/)
  })
})

describe('saving', () => {
  let store: Record<string, string>
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => { store[k] = v },
    })
  })
  afterEach(() => { vi.unstubAllGlobals() })

  const KEY = 'ninety-bar/save-2', OLD = 'ninety-bar/save'
  it('round-trips everything', () => {
    const meta: Meta = {
      ...newMeta(), credits: 55, runs: 24, escapes: 12, jobsDone: 5, bestHaul: 900,
      signalsFound: 3, recordersFound: 3, keystonesFound: 3, ending: 'silence',
      tools: ['foam', 'kite', 'jets'], loadout: ['kite', 'foam'], curios: ['tooth', 'melted-coin'],
      seen: ['basalt', 'keystone'], heard: ['act1-start', 'x'],
    }
    meta.upgrades.drill = 2
    saveMeta(meta)
    expect(Object.keys(store)).toEqual([KEY])
    expect(loadMeta()).toEqual(meta)
  })
  it('carries a first-release save over and never writes its key', () => {
    const v1 = JSON.stringify({ version: 1, meta: {
      credits: 410, signalsFound: 2, runs: 9, escapes: 6, bestHaul: 500,
      upgrades: { insulation: 1, coolant: 2, hull: 1, motor: 0, drill: 3, cargo: 1 },
    } })
    store[OLD] = v1
    const meta = loadMeta()
    expect(meta).toEqual({
      ...newMeta(), credits: 410, signalsFound: 2, runs: 9, escapes: 6, bestHaul: 500,
      upgrades: { ...newMeta().upgrades, insulation: 1, coolant: 2, hull: 1, drill: 3, cargo: 1 },
    })
    saveMeta({ ...meta, credits: 1 })
    expect(store[OLD]).toBe(v1)
    expect(loadMeta().credits).toBe(1)
    store[KEY] = '{broken' // better the old progress than none
    expect(loadMeta().credits).toBe(410)
  })
  it('survives damaged, hostile or missing saves', () => {
    expect(loadMeta()).toEqual(newMeta())
    for (const bad of ['{', 'null', '7', '[]', '{"version":0,"meta":{"credits":9}}', '{"version":3,"meta":{"credits":9}}', '{"version":2}']) {
      store[KEY] = bad
      expect(loadMeta()).toEqual(newMeta())
    }
    store[KEY] = JSON.stringify({ version: 2, meta: {
      credits: -5, signalsFound: 99, recordersFound: 1.7, keystonesFound: 3, ending: 'answer', runs: 'x', escapes: 4, jobsDone: 9,
      upgrades: { hull: 7, drill: null, laser: 3 },
      tools: ['foam', 'foam', 'laser', 4, 'jets', 'flare'], loadout: ['kite', 'jets', 'foam', 'flare', '__proto__'],
      curios: ['tooth', 'tooth', 'crown', {}], seen: ['basalt', 'gold', null], heard: ['a', 'a', 3, 'y'.repeat(500)],
    } })
    expect(loadMeta()).toEqual({
      ...newMeta(), signalsFound: 3, recordersFound: 1, // no keystones or ending before the recorders are in
      upgrades: { ...newMeta().upgrades, hull: 3 },
      tools: ['foam', 'jets', 'flare'], loadout: ['jets', 'foam'], curios: ['tooth'], seen: ['basalt'], heard: ['a'],
    })
    for (const junk of [7, 'x', { a: 1 }, null]) {
      store[KEY] = JSON.stringify({ version: 2, meta: { upgrades: junk, tools: junk, loadout: junk, curios: junk, seen: junk, heard: junk } })
      expect(loadMeta()).toEqual(newMeta())
    }
  })
  it('does not throw when storage is blocked', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('no') }, setItem() { throw new Error('no') } })
    expect(() => saveMeta(newMeta())).not.toThrow()
    expect(loadMeta()).toEqual(newMeta())
  })
})

describe('glint bonus', () => {
  it('is reported on its own, and credits always add up', () => {
    for (const phase of ['escaped', 'lost'] as Phase[]) {
      const plain = finishRun(newMeta(), ended(phase, ['glass', 'basalt'])).result
      const hot = ended(phase, ['glass', 'basalt'])
      Object.assign((hot as unknown as { sim: { glint: unknown } }).sim, { glint: 'cargo' })
      const { result } = finishRun(newMeta(), hot)
      expect(plain.glintBonus).toBe(0)
      expect(result.glintBonus).toBeGreaterThan(0)
      expect(result.credits - result.glintBonus).toBe(plain.credits)
    }
  })
})
