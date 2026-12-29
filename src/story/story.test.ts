import { describe, expect, it } from 'vitest'
import { newMeta } from '../game/meta'
import { actOf, CURIO_IDS, REGIONS } from '../game/regions'
import type { Ending, GameState, Meta, RunResult } from '../game/types'
import { ALL_CHAPTERS } from './chapters'
import { EXCHANGES } from './exchanges'
import { chapterFor, chaptersFound, createRadio, CURIOS, HEART, nextExchange, REGION_INFO, RIFT_SEEN } from './index'
import { RADIO_LINES } from './radio-lines'

const texts = [
  ...EXCHANGES.flatMap((e) => e.lines.map((l) => l.text)), ...ALL_CHAPTERS.flatMap((c) => [c.title, ...c.lines]),
  ...CURIOS.flatMap((c) => [c.name, c.text]), ...RADIO_LINES.map((l) => l.text), ...HEART.question,
  ...Object.values(HEART.choices).flatMap((c) => [c.label, c.text]), ...Object.values(REGION_INFO).flatMap((r) => [r.blurb, r.danger]),
]
const unique = (list: string[]) => expect(new Set(list).size).toBe(list.length)

describe('the writing', () => {
  it('has unique ids and never says the same thing twice', () => {
    unique(EXCHANGES.map((e) => e.id))
    unique(ALL_CHAPTERS.map((c) => c.id))
    unique(texts.filter((t) => t.length > 12))
  })
  it('describes every curio in its own region', () => {
    for (const region of REGIONS) expect(CURIOS.filter((c) => c.region === region).map((c) => c.id)).toEqual(CURIO_IDS[region])
  })
  it('uses no long dashes and fills every place', () => {
    for (const text of texts) { expect(text).not.toMatch(/[—–]/); expect(text.trim()).not.toBe('') }
  })
  it('keeps exchanges and radio lines short', () => {
    for (const e of EXCHANGES) { expect(e.lines.length).toBeGreaterThan(1); expect(e.lines.length).toBeLessThan(6) }
    for (const l of RADIO_LINES) expect(l.text.length, l.text).toBeLessThanOrEqual(72)
    expect(RADIO_LINES.length).toBeGreaterThanOrEqual(80)
  })
})

const RESULT: RunResult = {
  region: 'plains', escaped: true, cause: null, samples: [], banked: [], credits: 0, glintBonus: 0, job: null,
  storyFound: null, newCurio: null, ending: null, surfaceTime: 90,
}

function campaign(ending: Ending, finds: boolean[]) {
  let meta: Meta = newMeta()
  const order: string[] = []
  const chapters: string[] = []
  const visit = () => {
    for (let first = true; ; first = false) {
      const next = nextExchange(meta, !first)
      if (!next) return
      expect(order, `${next.id} repeated`).not.toContain(next.id)
      order.push(next.id)
      meta = { ...meta, heard: [...meta.heard, next.id] }
    }
  }
  visit()
  for (const find of finds) {
    const act = actOf(meta)
    const result = { ...RESULT, region: REGIONS[Math.min(act, 4) - 1], escaped: find }
    meta = { ...meta, runs: meta.runs + 1, escapes: meta.escapes + (find ? 1 : 0) }
    if (find) meta.seen = ['basalt']
    if (find && act === 1) { meta.signalsFound++; result.storyFound = 'signal' }
    if (find && act === 2) { meta.recordersFound++; result.storyFound = 'recorder' }
    if (find && act === 3) { meta.keystonesFound++; result.storyFound = 'keystone' }
    if (find && act === 4) { meta.ending = ending; result.ending = ending }
    const chapter = chapterFor(result, meta)
    if (chapter) {
      expect(chapters).not.toContain(chapter.id)
      chapters.push(chapter.id)
      if (chapter.id === 'rift') meta.heard = [...meta.heard, RIFT_SEEN]
    }
    visit()
  }
  return { meta, order, chapters }
}

describe('a whole campaign', () => {
  const slow = Array.from({ length: 10 }, () => [false, false, true]).flat().concat(Array(6).fill(false))
  const STORY = ['first-run', 'signal-1', 'signal-2', 'signal-3', 'dunes-open', 'recorder-1', 'recorder-2', 'roster', 'recorder-3', 'marit-tells',
    'highlands-open', 'keystone-1', 'shoreline', 'keystone-2', 'truce', 'keystone-3', 'rift-open', 'rift-night']
  for (const ending of ['answer', 'silence'] as const) {
    it(`tells every beat once and in order, ending in ${ending}`, () => {
      const { order, chapters, meta } = campaign(ending, slow)
      expect(order.filter((id) => STORY.includes(id))).toEqual(STORY)
      expect(order.slice(order.indexOf(`${ending}-1`)).filter((id) => /^(answer|silence|mars)/.test(id))).toEqual([`${ending}-1`, `${ending}-2`, 'mars'])
      expect(chapters).toHaveLength(11)
      expect(chaptersFound(meta).map((c) => c.id)).toEqual(chapters)
    })
    it(`survives a perfect player, ending in ${ending}`, () => {
      const { order } = campaign(ending, [...Array(10).fill(true), ...Array(5).fill(false)])
      expect(order.filter((id) => STORY.includes(id))).toEqual(STORY)
      expect(order).toContain('mars')
    })
  }
  it('does not replay the past to an old save', () => {
    const next = nextExchange({ ...newMeta(), signalsFound: 3, runs: 12, escapes: 12 })
    expect(next?.id).toBe('signal-3')
  })
})

const parts = () => Object.fromEntries((['seal', 'cooler', 'motor', 'drill', 'antenna'] as const).map((id) => [id, { id, broken: false }])) as GameState['parts']
const run = (over: Partial<GameState> = {}): GameState => ({
  seed: 0, region: 'plains', phase: 'surface', phaseTime: 0, surfaceTime: 0, craft: { x: 0, z: 0, altitude: 0, vy: 0, braking: false },
  rover: { x: 0, z: -9, heading: 0, speed: 0, drilling: false }, heat: 30, hull: 100, maxHull: 100, coolant: 90, maxCoolant: 100,
  parts: parts(), repair: null, deposits: [], curio: null, vents: [], bolts: [], heart: null, cargo: [], cargoMax: 3, banked: [], tools: [],
  effects: { jets: 0, anchor: 0, flare: false }, scanRange: 45, job: null, gust: { angle: 0, strength: 0, warning: false }, quake: 0,
  nearDeposit: null, nearCurio: false, nearHeart: false, nearLander: false, launchCharge: 0, lossCause: null, ...over,
})

/** A noisy four-minute run: something happens every couple of seconds. */
function listen(meta: Meta, state: GameState, eventful = true) {
  const radio = createRadio(meta)
  const said: { at: number; text: string; who: string }[] = []
  const kinds = ['gustWarning', 'quake', 'flush', 'repaired', 'cargoFull', 'heatCritical', 'hullCritical', 'glint', 'dropped', 'jobDone', 'boltWarning'] as const
  const hear = (line: ReturnType<typeof radio.tick>) => { if (line) said.push({ at: state.phaseTime, ...line }) }
  hear(radio.onEvent({ type: 'landed', hard: false }, state))
  for (let i = 1; i < 240 * 12; i++) {
    state.phaseTime = state.surfaceTime = i / 12
    if (eventful && i % 26 === 0) {
      const type = kinds[(i / 26) % kinds.length]
      hear(radio.onEvent((type === 'boltWarning' ? { type, id: 1, hit: false } : type === 'glint' ? { type, depositId: 1 }
        : type === 'dropped' ? { type, kind: 'basalt' } : type === 'repaired' ? { type, part: 'seal' } : { type }), state))
    }
    hear(radio.tick(state))
  }
  return said
}

describe('radio in the suit', () => {
  it('leaves at least twelve seconds between lines and never repeats one in a run', () => {
    for (let n = 0; n < 40; n++) {
      const said = listen(newMeta(), run())
      expect(said.length).toBeGreaterThan(2)
      unique(said.map((l) => l.text))
      for (let i = 1; i < said.length; i++) expect(said[i].at - said[i - 1].at).toBeGreaterThanOrEqual(11.99)
    }
  })
  it('rarely fills a quiet run', () => {
    for (let n = 0; n < 20; n++) expect(listen(newMeta(), run(), false).length).toBeLessThanOrEqual(7)
  })
  it('puts a breakdown before small talk, and drops it once it is mended', () => {
    const state = run()
    const radio = createRadio(newMeta(), () => 0.9)
    expect(radio.onEvent({ type: 'landed', hard: false }, state)).not.toBeNull()
    state.phaseTime = 5
    state.parts.seal.broken = true
    expect(radio.onEvent({ type: 'partBroke', part: 'seal' }, state)).toBeNull()
    radio.onEvent({ type: 'jobDone' }, state)
    state.phaseTime = 12.5
    expect(radio.tick(state)?.text).toMatch(/seal|hiss/i)

    state.phaseTime = 14
    state.parts.motor.broken = true
    radio.onEvent({ type: 'partBroke', part: 'motor' }, state)
    state.parts.motor.broken = state.parts.seal.broken = false
    state.phaseTime = 25
    expect(radio.tick(state)).toBeNull()
  })
  it('is tense in the Rift and nearly silent after the choice', () => {
    const meta = { ...newMeta(), signalsFound: 3, recordersFound: 3, keystonesFound: 3 }
    const light = new Set(RADIO_LINES.filter((l) => l.light).map((l) => l.text))
    for (let n = 0; n < 20; n++) for (const l of listen(meta, run({ region: 'rift' }))) expect(light.has(l.text), l.text).toBe(false)

    const state = run({ region: 'rift', heart: { x: 0, z: -9, stage: 'silence', progress: 1 } })
    const radio = createRadio(meta)
    const said = [radio.onEvent({ type: 'choice', choice: 'silence' }, state)?.text]
    for (let t = 1; t < 90 * 12; t++) {
      state.phaseTime = t / 12
      const line = (t % 40 ? null : radio.onEvent({ type: 'heatCritical' }, state)) ?? radio.tick(state)
      if (line) said.push(line.text)
    }
    expect(said[0]).toBe('It\'s out.')
    expect(said).toHaveLength(2)
  })
})
