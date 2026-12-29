import { describe, expect, it } from 'vitest'
import { JOBS, REGION_RULES, TOOL_EFFECTS, TOOL_RULES } from './config'
import { jobText, jobsFor } from './jobs'
import { finishRun, newMeta } from './meta'
import { actOf, isUnlocked } from './regions'
import { calm, find, goTo, hyp, launch, run, sim, start, tap, types } from './testkit'
import type { GameState, Job, Meta, ToolId } from './types'

const carrying = (...ids: ToolId[]): Meta => ({ ...newMeta(), tools: ids, loadout: ids })
const kit = (...ids: ToolId[]) => calm({ meta: carrying(...ids) })

describe('tools', () => {
  it('come from the loadout: owned, at most two, none twice', () => {
    expect(start(1, carrying('kite', 'foam')).tools).toEqual([
      { id: 'kite', uses: 1, cooldown: 0 }, { id: 'foam', uses: 1, cooldown: 0 }])
    expect(start(1).tools).toEqual([])
    const odd = { ...newMeta(), tools: ['foam', 'jets', 'flare'], loadout: ['foam', 'foam', 'kite', 'jets', 'flare'] } as Meta
    expect(start(1, odd).tools.map((t) => t.id)).toEqual(['foam', 'jets'])
  })
  it('do nothing from an empty slot', () => {
    const s = kit('jets')
    expect(tap(s, { tool: 1 })).toEqual([])
    expect(tap(calm(), { tool: 0 })).toEqual([])
  })
  it('foam restores 25 hull once, never past the top, and is not wasted on a sound hull', () => {
    const s = kit('foam')
    s.hull = s.maxHull
    expect(tap(s, { tool: 0 })).toEqual([])
    s.hull = 40
    expect(tap(s, { tool: 0 })).toEqual([{ type: 'tool', tool: 'foam' }])
    expect(s.hull).toBeCloseTo(40 + TOOL_EFFECTS.foamHull, 0)
    expect(s.tools[0].uses).toBe(0)
    expect(tap(s, { tool: 0 })).toEqual([])
    const nearly = kit('foam')
    nearly.hull = nearly.maxHull - 3
    tap(nearly, { tool: 0 })
    expect(nearly.hull).toBeLessThanOrEqual(nearly.maxHull)
  })
  it('foam lets the hull alarm sound again', () => {
    const s = kit('foam')
    s.hull = 29
    expect(types(tap(s))).toEqual(['hullCritical'])
    tap(s, { tool: 0 })
    s.hull = 29
    expect(types(tap(s))).toEqual(['hullCritical'])
  })
  it('jets throw the rover forward for 1.2 s, then cool down for 14', () => {
    const s = kit('jets'), plain = calm()
    expect(types(tap(s, { tool: 0, throttle: 1 }))).toEqual(['tool'])
    run(s, 1.1, { throttle: 1 }); run(plain, 1.1, { throttle: 1 })
    expect(s.rover.speed).toBeGreaterThan(plain.rover.speed * 1.8)
    expect(hyp(s.rover)).toBeGreaterThan(hyp(plain.rover) + 5)
    run(s, 0.2)
    expect(s.effects.jets).toBe(0)
    expect(tap(s, { tool: 0 })).toEqual([])
    run(s, TOOL_RULES.jets.cooldown - 1.2)
    expect(types(tap(s, { tool: 0 }))).toContain('tool')
    // Not in the middle of a repair
    const busy = kit('jets')
    busy.parts.motor.broken = true
    tap(busy, { repairToggle: true })
    expect(tap(busy, { tool: 0 })).toEqual([])
  })
  it('the flare shows the whole map for the rest of the run', () => {
    const s = kit('flare')
    tap(s, { tool: 0 })
    expect(s.effects.flare).toBe(true)
    run(s, 30)
    for (const d of s.deposits) expect(s.scanRange).toBeGreaterThan(hyp(d, s.rover))
    expect(tap(s, { tool: 0 })).toEqual([])
  })
  it('the anchor shrugs off gusts for 8 s, ready again after 20', () => {
    const slide = (use: boolean) => {
      const s = kit('anchor')
      if (use) tap(s, { tool: 0 })
      sim(s).gustTimer = 0.01
      const at = { ...s.rover }
      run(s, 4)
      return { s, moved: hyp(s.rover, at) }
    }
    expect(slide(false).moved).toBeGreaterThan(0.5)
    const { s, moved } = slide(true)
    expect(moved).toBeLessThan(0.01)
    expect(s.effects.anchor).toBeGreaterThan(3.9)
    run(s, 4.1)
    expect(s.effects.anchor).toBe(0)
    expect(tap(s, { tool: 0 })).toEqual([])
    run(s, TOOL_RULES.anchor.cooldown - 8)
    expect(types(tap(s, { tool: 0 }))).toContain('tool')
  })
  it('the kite banks the whole rack, story find included, and frees it', () => {
    const s = kit('kite')
    expect(tap(s, { tool: 0 })).toEqual([]) // nothing aboard, nothing used
    s.cargo = ['signal', 'frost', 'basalt']
    expect(tap(s, { tool: 0 })).toEqual([{ type: 'tool', tool: 'kite' }, { type: 'banked', count: 3 }])
    expect(s.cargo).toEqual([])
    expect(s.banked).toEqual(['signal', 'frost', 'basalt'])
    s.cargo = ['glass']
    s.hull = 0.001
    tap(s)
    const { meta, result } = finishRun(newMeta(), s)
    expect(result).toMatchObject({ escaped: false, storyFound: 'signal', samples: ['glass'], banked: ['signal', 'frost', 'basalt'] })
    expect(result.credits).toBe(300 + 180 + 40 + 22)
    expect(meta).toMatchObject({ signalsFound: 1, escapes: 0, seen: ['signal', 'frost', 'basalt'] })
  })
})

describe('the job board', () => {
  const at = (runs: number, act = 1): Meta => ({
    ...newMeta(), runs, signalsFound: act > 1 ? 3 : 0, recordersFound: act > 2 ? 3 : 0, keystonesFound: act > 3 ? 3 : 0,
  })
  it('offers three different, achievable jobs in open regions, the same until the next run', () => {
    const boards = new Set<string>(), kinds = new Set<string>(), regions = new Set<string>()
    for (let act = 1; act <= 4; act++) for (let runs = 0; runs < 200; runs++) {
      const meta = at(runs, act)
      const jobs = jobsFor(meta)
      expect(jobs).toHaveLength(3)
      expect(new Set(jobs.map((j) => j.id)).size).toBe(3)
      expect(new Set(jobs.map((j) => j.kind)).size).toBe(3)
      expect(jobsFor({ ...meta, credits: 999, upgrades: { ...meta.upgrades, hull: 2 }, heard: ['x'] })).toEqual(jobs)
      expect(jobs[0].region).toBe(['plains', 'dunes', 'highlands', 'rift'][actOf(meta) - 1])
      for (const j of jobs) {
        kinds.add(j.kind); regions.add(j.region)
        expect(isUnlocked(meta, j.region)).toBe(true)
        const share = j.reward / JOBS.runValue[j.region]
        expect(share).toBeGreaterThanOrEqual(0.28)
        expect(share).toBeLessThanOrEqual(0.65)
        if (j.kind === 'bring') {
          expect(j.target).toBeLessThanOrEqual(3) // the stock rack
          expect(REGION_RULES[j.region].finds.find((f) => f.kind === j.sample)!.count).toBeGreaterThanOrEqual(j.target)
        } else expect(j.sample).toBeUndefined()
        expect(jobText(j)).toMatch(/^[A-Z][^—.]+$/)
        expect(jobText(j)).not.toMatch(/undefined|NaN/)
      }
      boards.add(jobs.map(jobText).join())
    }
    expect(boards.size).toBeGreaterThan(300)
    expect([kinds.size, regions.size]).toEqual([5, 4])
  })
  it('speaks plainly', () => {
    const job = (j: Partial<Job>) => jobText({ id: '', region: 'plains', reward: 1, target: 2, kind: 'bring', ...j })
    expect(job({ sample: 'zircon' })).toBe('Bring back 2 zircons')
    expect(job({ sample: 'basalt', target: 1 })).toBe('Bring back 1 basalt core')
    expect(job({ kind: 'fast', target: 60 })).toBe('Launch within 60 seconds, with a sample aboard')
  })
})

describe('a job in hand', () => {
  const take = (kind: Job['kind'], target: number, more: Partial<Job> = {}, meta = newMeta()) =>
    calm({ meta, job: { id: 'j', kind, region: 'plains', target, reward: 100, ...more } })
  const news = (s: GameState, act: () => ReturnType<typeof tap>) => types(act()).filter((t) => t.startsWith('job'))
  const paid = (s: GameState) => { run(s, 6); return finishRun(newMeta(), s) }

  it('bring counts the rack and the kite, and dropping undoes it', () => {
    const s = take('bring', 2, { sample: 'basalt' }, carrying('kite'))
    s.cargo = ['basalt', 'glass']
    tap(s)
    expect(s.job).toMatchObject({ progress: 1, status: 'open' })
    tap(s, { tool: 0 })
    s.cargo = ['basalt']
    expect(news(s, () => tap(s))).toEqual(['jobDone'])
    expect(news(s, () => launch(s))).toEqual([])
    const { meta, result } = paid(s)
    expect(result.credits).toBe(40 + 90 + 40 + 100)
    expect(meta.jobsDone).toBe(1)

    const dropped = take('bring', 1, { sample: 'basalt' })
    dropped.cargo = ['basalt']
    tap(dropped)
    tap(dropped, { drop: true })
    expect(news(dropped, () => launch(dropped))).toEqual(['jobFailed'])
    expect(paid(dropped).result.credits).toBe(0)
  })
  it('fast needs a sample aboard and the clock', () => {
    const s = take('fast', 60)
    s.cargo = ['glass']
    expect(news(s, () => launch(s))).toEqual(['jobDone'])
    const empty = take('fast', 60)
    expect(news(empty, () => launch(empty))).toEqual(['jobFailed'])
    const slow = take('fast', 5)
    expect(news(slow, () => run(slow, 6))).toEqual(['jobFailed'])
    slow.cargo = ['glass']
    expect(news(slow, () => launch(slow))).toEqual([])
    expect(paid(slow).result.credits).toBe(90)
  })
  it('cool tracks the highest heat', () => {
    const s = take('cool', 60)
    s.heat = 50
    tap(s)
    s.heat = 30
    tap(s)
    expect(s.job!.progress).toBeCloseTo(50, 0)
    s.heat = 61
    expect(news(s, () => tap(s))).toEqual(['jobFailed'])
  })
  it('steady wants two repairs and no mistake, even afterwards', () => {
    const fix = (s: GameState, clean: boolean) => {
      s.parts.drill.broken = true
      tap(s, { repairToggle: true })
      const r = s.repair!
      if (r.kind !== 'teeth') throw new Error('expected teeth')
      const events = clean ? [] : tap(s, { repairKey: r.sequence[0] === 'up' ? 'down' : 'up' })
      for (const key of r.sequence) events.push(...tap(s, { repairKey: key }))
      return events
    }
    const s = take('steady', 2)
    expect(news(s, () => fix(s, true))).toEqual([])
    expect(news(s, () => fix(s, true))).toEqual(['jobDone'])
    expect(news(s, () => fix(s, false))).toEqual(['jobFailed'])
    expect(news(s, () => launch(s))).toEqual([])
  })
  it('scout remembers the farthest point', () => {
    const s = take('scout', 80)
    goTo(s, { x: 79, z: 0 })
    expect(s.job!.status).toBe('open')
    expect(news(s, () => { s.rover.x = 81; return tap(s) })).toEqual(['jobDone'])
    expect(news(s, () => launch(s))).toEqual([])
    expect(paid(s).result.credits).toBe(100)
  })
  it('pays nothing when the rover is lost, and says so once', () => {
    const s = take('scout', 20)
    goTo(s, find(s, 'frost'))
    expect(s.job!.status).toBe('done')
    s.hull = 0.001
    expect(news(s, () => run(s, 1))).toEqual(['jobFailed'])
    const { meta, result } = finishRun(newMeta(), s)
    expect([meta.jobsDone, result.credits]).toEqual([0, 0])
  })
})
