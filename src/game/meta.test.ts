import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ECONOMY, UPGRADE_EFFECTS } from './config'
import { SAMPLE_INFO, UPGRADES, buyUpgrade, finishRun, loadMeta, newMeta, nextCost, saveMeta } from './meta'
import { createRun } from './sim'
import type { Phase, SampleKind, UpgradeId } from './types'

const ended = (phase: Phase, cargo: SampleKind[]) => Object.assign(createRun(1, newMeta()), { phase, cargo })

describe('scoring', () => {
  it('pays in full for an escape and counts the signal', () => {
    const { meta, result } = finishRun(newMeta(), ended('escaped', ['basalt', 'signal']))
    expect(result).toMatchObject({ escaped: true, credits: 340, signalRecovered: true })
    expect(meta).toMatchObject({ credits: 340, signalsFound: 1, runs: 1, escapes: 1, bestHaul: 340 })
  })
  it('pays a quarter for a loss and loses the signal', () => {
    const { meta, result } = finishRun(newMeta(), ended('lost', ['glass', 'signal']))
    expect(result).toMatchObject({ escaped: false, credits: 22, signalRecovered: false })
    expect(meta).toMatchObject({ signalsFound: 0, runs: 1, escapes: 0 })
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
    const base = createRun(1, newMeta()) as unknown as Record<string, unknown>
    for (const id of Object.keys(UPGRADES) as UpgradeId[]) {
      const meta = newMeta()
      meta.upgrades[id] = 1
      expect(createRun(1, meta)).not.toEqual(base)
    }
    const meta = newMeta()
    meta.upgrades.cargo = 3
    expect(createRun(1, meta).cargoMax).toBe(UPGRADE_EFFECTS.cargoMax[3])
  })
  it('have one-sentence blurbs', () => {
    for (const { blurb } of [...Object.values(UPGRADES), ...Object.values(SAMPLE_INFO)]) {
      expect(blurb).toMatch(/^[A-Z][^—]+\.$/)
    }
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

  it('round-trips', () => {
    const meta = { ...newMeta(), credits: 55, runs: 4, escapes: 2, signalsFound: 1 }
    meta.upgrades.drill = 2
    saveMeta(meta)
    expect(loadMeta()).toEqual(meta)
  })
  it('survives damaged, hostile, old or missing saves', () => {
    expect(loadMeta()).toEqual(newMeta())
    saveMeta(newMeta())
    const key = Object.keys(store)[0]
    for (const bad of ['{', 'null', '7', '{"version":0,"meta":{"credits":9}}', '{"version":1}']) {
      store[key] = bad
      expect(loadMeta()).toEqual(newMeta())
    }
    store[key] = '{"version":1,"meta":{"credits":-5,"signalsFound":99,"runs":"x","upgrades":{"hull":7,"drill":null,"laser":3}}}'
    const meta = loadMeta()
    expect(meta).toMatchObject({ credits: 0, signalsFound: 3, runs: 0 })
    expect(meta.upgrades).toEqual({ ...newMeta().upgrades, hull: 3 })
  })
  it('does not throw when storage is blocked', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('no') }, setItem() { throw new Error('no') } })
    expect(() => saveMeta(newMeta())).not.toThrow()
    expect(loadMeta()).toEqual(newMeta())
  })
})
