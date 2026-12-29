// Everything that sounds for as long as something is true: wind, wheels, the ground, the thing under the
// rock, the five repairs, and the warm room on Perch.
import { live, useApp } from '../runtime'
import type { RegionId, StoryKind } from '../game/types'
import { isStory } from '../game/regions'
import { chooser } from './chooser'
import { isEscaping } from './labels'
import { groan, hiss, loopNoise, tone, type Synth } from './synth'

type Kind = NonNullable<typeof live.run.repair>['kind']

/** The three finds hum the same chord, each in its own body. */
const FIND_TONES: Record<StoryKind, number[]> = {
  signal: [311.1, 313.4, 466.2],
  recorder: [155.6, 157.4, 311.1],
  keystone: [207.7, 208.6, 415.3],
}
/** What the air is made of: a second layer of wind, and how much floor there is under it. */
const AIR: Record<RegionId, { wind: number; freq: number; q: number; level: number; gust: number; drone: number }> = {
  plains: { wind: 230, freq: 420, q: 1, level: 0.02, gust: 0.1, drone: 0 },
  dunes: { wind: 260, freq: 2300, q: 0.8, level: 0.1, gust: 0.42, drone: 0 }, // sand on the hull
  highlands: { wind: 330, freq: 760, q: 7, level: 0.16, gust: 0.4, drone: 0 }, // thin, nearly a whistle
  rift: { wind: 150, freq: 170, q: 3, level: 0.22, gust: 0.2, drone: 0.15 }, // a floor that hums
}
/** Two chords that lean on each other. Nothing on the ground is ever this settled. */
const HOME = [[110, 164.8, 220, 277.2, 415.3], [146.8, 185, 220, 329.6, 440]]

function buildVoices(s: Synth) {
  const { ctx, world, stage } = s
  const gain = (value = 0, out: AudioNode = world) => { const g = new GainNode(ctx, { gain: value }); g.connect(out); return g }
  const osc = (type: OscillatorType, frequency: number, out: AudioNode, level = 1) => {
    const o = new OscillatorNode(ctx, { type, frequency })
    o.connect(new GainNode(ctx, { gain: level })).connect(out)
    o.start()
    return o
  }
  const filter = (type: BiquadFilterType, frequency: number, Q: number, out: AudioNode) => {
    const f = new BiquadFilterNode(ctx, { type, frequency, Q })
    f.connect(out)
    return f
  }

  // Wind: thick air is a low pressure on the ears, not a whistle.
  const wind = gain()
  const windTone = filter('lowpass', 240, 0.8, wind)
  loopNoise(s).connect(windTone)
  const sway = new OscillatorNode(ctx, { frequency: 0.09 })
  sway.connect(new GainNode(ctx, { gain: 70 })).connect(windTone.frequency)
  const air = gain()
  const airTone = filter('bandpass', 420, 1, air)
  loopNoise(s).connect(airTone)
  sway.connect(new GainNode(ctx, { gain: 110 })).connect(airTone.frequency)
  sway.start()
  const drone = gain()
  osc('sine', 41, drone, 0.7); osc('triangle', 61.8, drone, 0.35); osc('triangle', 62.3, drone, 0.35)

  const motor = gain()
  const motorTone = filter('lowpass', 300, 2, motor)
  const motorOsc = (['sawtooth', 'triangle', 'square'] as const).map((type, i) => osc(type, 40, motorTone, [0.4, 0.7, 0.12][i]))

  const drill = gain()
  const chop = gain(0.5, drill)
  const chopLfo = new OscillatorNode(ctx, { type: 'square', frequency: 23 })
  chopLfo.connect(new GainNode(ctx, { gain: 0.4 })).connect(chop.gain)
  chopLfo.start()
  const drillOsc = osc('sawtooth', 86, filter('bandpass', 420, 1.2, chop))
  loopNoise(s).connect(filter('bandpass', 1300, 1.6, gain(0.7, chop)))

  const vent = gain()
  const ventTone = filter('lowpass', 90, 1, vent)
  loopNoise(s).connect(ventTone)

  // The find: tones a hair apart that never settle. Louder the closer you are.
  const find = gain()
  const findOsc = FIND_TONES.signal.map((f) => osc('sine', f, find, 0.33))
  // The heart: the same chord two octaves down, breathing.
  const heart = gain()
  FIND_TONES.signal.forEach((f) => osc('triangle', f / 4, heart, 0.4))

  // Repairs
  const press = gain() // seal: iron under load
  const pressTone = filter('lowpass', 300, 5, press)
  const pressOsc = [osc('sawtooth', 70, pressTone, 0.5), osc('triangle', 141, pressTone, 0.5)]
  const ring = gain() // seal: the note that says now
  osc('sine', 622, ring, 0.6); osc('sine', 933, ring, 0.3)
  const flow = gain() // cooler: the line running
  loopNoise(s).connect(filter('bandpass', 950, 1.4, flow))
  const fuse = gain() // drill: burning down
  const fuseTone = filter('bandpass', 5200, 1.2, fuse)
  loopNoise(s).connect(fuseTone)
  const station = gain() // antenna: their note, and yours beating against it
  const theirs = osc('sine', 330, station, 0.5)
  const mine = osc('triangle', 300, station, 0.4)
  const fuzz = gain()
  loopNoise(s).connect(filter('highpass', 1800, 0.7, fuzz))

  // Perch: a lamp, a hum in the floor, and a slow pair of chords.
  const home = gain(0, stage)
  const homeTone = filter('lowpass', 620, 0.4, home)
  const homeChord = HOME[0].map((f, i) => {
    const o = osc('triangle', f, homeTone, 0.26 - i * 0.03)
    osc('sine', f * 1.003, homeTone, 0.1)
    return o
  })
  loopNoise(s).connect(filter('lowpass', 180, 0.5, gain(0.22, home)))

  return {
    ctx, world, wind, windTone, air, airTone, drone, motor, motorOsc, motorTone, drill, drillOsc, vent, ventTone, find, findOsc,
    heart, press, pressTone, pressOsc, ring, flow, fuse, fuseTone, station, theirs, mine, fuzz, home, homeChord,
  }
}
let v: ReturnType<typeof buildVoices> | null = null
export function openVoices(s: Synth) { v ??= buildVoices(s) }

/** Which repair is on, or was a moment ago: the last blow lands after the simulation has moved on. */
let lastRepair: Kind | null = null
export const repairKind = () => live.run.repair?.kind ?? lastRepair

export function closeness(x: number, z: number, range: number) {
  const { rover } = live.run
  const f = Math.max(0, 1 - Math.hypot(x - rover.x, z - rover.z) / range)
  return f * f
}

let nextGroan = 4
let nextAlarm = 0
let nextTick = 0
let nextBlip = 0
let nextPulse = 0
let nextThunder = 6
let notch = 0
export function resetVoices() { nextGroan = 5; nextAlarm = nextTick = nextBlip = nextPulse = 0; nextThunder = 6; lastRepair = null }

type SetParam = (p: AudioParam, value: number, tau?: number) => void

/** Clicks as a moving part passes each of `n` notches. */
function ratchet(position: number, n: number, freq: number, level: number) {
  const at = Math.floor(position * n)
  if (at === notch) return
  notch = at
  hiss(freq, 0.025, level, { q: 5 })
}

function updateRepair(set: SetParam, dt: number, playing: boolean) {
  if (!v) return
  const r = playing ? live.run.repair : null
  if (r) lastRepair = r.kind

  const clamp = r?.kind === 'clamp' ? r : null
  const p = clamp?.pressure ?? 0
  const inside = !!clamp && clamp.pressure >= clamp.lo && clamp.pressure <= clamp.hi
  set(v.press.gain, clamp?.holding ? 0.04 + p * 0.07 : 0, 0.04)
  v.pressOsc.forEach((o, i) => set(o.frequency, (58 + p * p * 120) * (i ? 2.02 : 1) * (1 + (Math.random() - 0.5) * p * 0.06), 0.04))
  set(v.pressTone.frequency, 240 + p * 900, 0.05)
  set(v.ring.gain, inside && clamp?.holding ? 0.11 : 0, 0.015)
  if (clamp?.holding) ratchet(p, 14, 1500 + p * 1500, 0.2)

  const bleed = r?.kind === 'bleed' ? r : null
  const held = !!bleed && Math.abs(bleed.bubble - bleed.band) <= bleed.halfWidth
  set(v.flow.gain, bleed ? (held ? 0.26 : 0.04) : 0, 0.08)
  if (bleed && (nextBlip -= dt) <= 0) {
    // Round and quick while the line runs, flat and lost when it does not.
    const f = held ? 420 + bleed.progress * 420 + Math.random() * 160 : 170 + Math.random() * 60
    tone(f, held ? 0.07 : 0.13, 0.13, { to: f * (held ? 1.7 : 0.8) })
    nextBlip = held ? 0.07 + Math.random() * 0.12 : 0.24 + Math.random() * 0.2
  }

  if (r?.kind === 'timing') {
    const over = r.needle >= r.zoneStart && r.needle <= r.zoneEnd
    ratchet(r.needle, 20, over ? 3400 : 1700, over ? 0.3 : 0.15)
  }

  const teeth = r?.kind === 'teeth' ? r : null
  const left = teeth ? Math.max(0, teeth.timeLeft / teeth.timeMax) : 1
  set(v.fuse.gain, teeth ? 0.05 + (1 - left) * 0.12 : 0, 0.05)
  set(v.fuseTone.frequency, 4200 + (1 - left) * 3000, 0.1)
  if (teeth && (nextTick -= dt) <= 0) {
    tone(left < 0.35 ? 1320 : 990, 0.03, 0.1, { type: 'square', cutoff: 2400 })
    nextTick = 0.12 + left * 0.42
  }

  const tune = r?.kind === 'tune' ? r : null
  const match = tune?.match ?? 0
  set(v.station.gain, tune ? 0.1 + match * 0.06 : 0, 0.06)
  if (tune) {
    set(v.theirs.frequency, 262 + tune.target * 262, 0.03)
    set(v.mine.frequency, 262 + tune.dial * 262, 0.03)
  }
  set(v.fuzz.gain, tune ? 0.12 * (1 - match) + 0.006 : 0, 0.05)
}

export function updateVoices(dt: number) {
  if (!v) return
  const { screen } = useApp.getState()
  const run = live.run
  const t = v.ctx.currentTime
  const set: SetParam = (p, value, tau = 0.08) => { p.setTargetAtTime(value, t, tau) }

  const inPlay = screen === 'playing'
  const audible = inPlay ? (run.phase === 'lost' ? 0 : 1) : screen === 'title' ? 0.35 : screen === 'station' ? 0.1 : 0
  set(v.world.gain, audible, audible ? 0.25 : 0.15)

  const surface = inPlay && run.phase === 'surface'
  const fall = inPlay && run.phase !== 'surface' ? Math.min(1, Math.abs(run.craft.vy) / 40) : 0
  const gust = inPlay ? run.gust.strength : 0
  const place = AIR[inPlay ? run.region : 'plains']
  set(v.wind.gain, 0.34 + fall * 0.3 + gust * 0.25, 0.3)
  set(v.windTone.frequency, place.wind + fall * 420 + gust * 260 + (run.craft.braking && fall ? 250 : 0), 0.25)
  set(v.airTone.frequency, place.freq * (1 + gust * 0.35), 0.3)
  set(v.airTone.Q, place.q, 0.5)
  set(v.air.gain, surface ? place.level + gust * place.gust : 0, 0.3)
  set(v.drone.gain, surface ? place.drone + (run.quake > 0 ? 0.35 : 0) : 0, 0.3)

  const speed = surface ? Math.abs(run.rover.speed) : 0
  const pitch = 34 + speed * 9
  v.motorOsc.forEach((o, i) => set(o.frequency, pitch * [1, 2.01, 3.02][i] * (run.parts.motor.broken ? 0.82 + Math.random() * 0.12 : 1), 0.07))
  set(v.motorTone.frequency, 170 + speed * 85)
  set(v.motor.gain, surface ? 0.05 + Math.min(0.17, speed * 0.03) : 0)

  set(v.drill.gain, surface && run.rover.drilling ? 0.3 : 0, 0.04)
  const target = run.nearDeposit === null ? undefined : run.deposits.find((d) => d.id === run.nearDeposit)
  set(v.drillOsc.frequency, 78 + (target?.progress ?? 0) * 46)

  let rumble = 0
  let erupting = false
  if (surface) for (const vent of run.vents) {
    if (vent.mode === 'quiet') continue
    const level = closeness(vent.x, vent.z, 60) * (vent.mode === 'erupting' ? 1 : 0.6)
    if (level > rumble) { rumble = level; erupting = vent.mode === 'erupting' }
  }
  set(v.vent.gain, rumble * 1.1, 0.12)
  set(v.ventTone.frequency, erupting ? 420 : 95, 0.1)

  const buried = surface ? run.deposits.find((d) => isStory(d.kind) && !d.taken) : undefined
  if (buried) {
    // The recorder's tape is eleven years old and does not run true.
    const flutter = buried.kind === 'recorder' ? 1 + Math.sin(t * 5.1) * 0.012 : 1
    v.findOsc.forEach((o, i) => set(o.frequency, FIND_TONES[buried.kind as StoryKind][i] * flutter, 0.05))
  }
  set(v.find.gain, buried ? closeness(buried.x, buried.z, 55) * 0.12 * (0.6 + 0.4 * Math.sin(t * 1.7)) : 0, 0.2)

  const heart = surface ? run.heart : null
  const lit = heart && (heart.stage === 'sealed' || heart.stage === 'waiting') ? heart : null
  const beat = 0.62 + 0.38 * Math.sin(t * (lit?.stage === 'waiting' ? 3.2 : 2) )
  set(v.heart.gain, lit ? (closeness(lit.x, lit.z, 90) * 0.24 + lit.progress * 0.1 + chooser.progress * 0.12) * beat : 0, 0.12)

  updateRepair(set, dt, surface)

  const onPerch = screen === 'station'
  set(v.home.gain, onPerch ? 0.2 : 0, onPerch ? 1.2 : 0.35)
  if (onPerch) {
    const chord = HOME[Math.floor(t / 11) % 2]
    v.homeChord.forEach((o, i) => set(o.frequency, chord[i], 0.9 + i * 0.35))
  }

  if (!surface) return
  nextGroan -= dt
  const stress = 1 - run.hull / run.maxHull
  if (nextGroan <= 0) {
    if (stress > 0.08) groan(stress)
    nextGroan = (11 - stress * 9.4) * (0.75 + Math.random() * 0.5)
  }
  nextAlarm -= dt
  if (run.heat >= 82 && nextAlarm <= 0) {
    const level = Math.min(1, (run.heat - 82) / 18)
    tone(494 + level * 110, 0.14, 0.1 + level * 0.05, { type: 'triangle' })
    tone(392 + level * 80, 0.16, 0.1 + level * 0.05, { type: 'triangle', at: 0.16 })
    nextAlarm = 1.5 - level * 0.75
  }
  if (run.region === 'highlands' && (nextThunder -= dt) <= 0) {
    hiss(150, 2.6, 0.22, { type: 'lowpass', to: 55, attack: 0.3 })
    nextThunder = 7 + Math.random() * 9
  }
  if (isEscaping(run) && (nextPulse -= dt) <= 0) {
    // A drum that runs a little ahead of you, and the count above it.
    tone(74, 0.24, 0.42, { to: 38 })
    tone(74, 0.18, 0.24, { to: 40, at: 0.15 })
    tone(run.heart?.stage === 'answer' ? 698.5 : 466.2, 0.12, 0.06, { type: 'triangle', at: 0.3 })
    nextPulse = 0.72 - stress * 0.24
  }
}
