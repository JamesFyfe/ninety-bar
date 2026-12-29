// Everything you hear, synthesised. Nothing here runs until the first user gesture.
//   voices -> world bus (faded on pause and end) -> master -> limiter -> out
//   menu clicks and endings -> stage bus -----------^
import { useSyncExternalStore } from 'react'
import { live, onGameEvent, useApp } from '../runtime'
import type { GameEvent, SampleKind } from '../game/types'
import { onFrame } from './hooks'
import { readPref, writePref } from './prefs'

const MASTER = 0.8

let muted = readPref('muted') === '1'
const muteListeners = new Set<() => void>()
export function toggleMute() {
  muted = !muted
  writePref('muted', muted ? '1' : '0')
  if (rig) rig.master.gain.setTargetAtTime(muted ? 0 : MASTER, rig.ctx.currentTime, 0.03)
  muteListeners.forEach((fn) => fn())
}
export const useMuted = () => useSyncExternalStore(
  (cb) => { muteListeners.add(cb); return () => { muteListeners.delete(cb) } },
  () => muted,
)

interface Rig {
  ctx: AudioContext
  master: GainNode
  limiter: DynamicsCompressorNode
  world: GainNode
  stage: GainNode
  noise: AudioBuffer
  wind: GainNode
  windTone: BiquadFilterNode
  motor: GainNode
  motorOsc: OscillatorNode[]
  motorTone: BiquadFilterNode
  drill: GainNode
  drillOsc: OscillatorNode
  vent: GainNode
  ventTone: BiquadFilterNode
  signal: GainNode
}
let rig: Rig | null = null

function build(): Rig {
  const ctx = new AudioContext()
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 4, ratio: 20, attack: 0.002, release: 0.18 })
  const master = new GainNode(ctx, { gain: muted ? 0 : MASTER })
  master.connect(limiter).connect(ctx.destination)
  const world = new GainNode(ctx, { gain: 0 })
  const stage = new GainNode(ctx, { gain: 1 })
  world.connect(master)
  stage.connect(master)

  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const data = noise.getChannelData(0)
  let brown = 0
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1
    brown = (brown + 0.05 * white) / 1.05
    data[i] = white * 0.35 + brown * 2.2
  }
  const loopNoise = () => {
    const src = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true })
    src.start(0, Math.random() * 2)
    return src
  }

  // Wind: thick air is a low pressure on the ears, not a whistle.
  const wind = new GainNode(ctx, { gain: 0 })
  const windTone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 240, Q: 0.8 })
  loopNoise().connect(windTone).connect(wind).connect(world)
  const sway = new OscillatorNode(ctx, { frequency: 0.09 })
  const swayDepth = new GainNode(ctx, { gain: 70 })
  sway.connect(swayDepth).connect(windTone.frequency)
  sway.start()

  const motor = new GainNode(ctx, { gain: 0 })
  const motorTone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 300, Q: 2 })
  const motorOsc = (['sawtooth', 'triangle', 'square'] as const).map((type, i) => {
    const o = new OscillatorNode(ctx, { type, frequency: 40 })
    o.connect(new GainNode(ctx, { gain: [0.4, 0.7, 0.12][i] })).connect(motorTone)
    o.start()
    return o
  })
  motorTone.connect(motor).connect(world)

  const drill = new GainNode(ctx, { gain: 0 })
  const drillOsc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 86 })
  const chop = new GainNode(ctx, { gain: 0.5 })
  const chopLfo = new OscillatorNode(ctx, { type: 'square', frequency: 23 })
  chopLfo.connect(new GainNode(ctx, { gain: 0.4 })).connect(chop.gain)
  chopLfo.start()
  drillOsc.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 420, Q: 1.2 })).connect(chop)
  loopNoise().connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1300, Q: 1.6 })).connect(new GainNode(ctx, { gain: 0.7 })).connect(chop)
  chop.connect(drill).connect(world)
  drillOsc.start()

  const vent = new GainNode(ctx, { gain: 0 })
  const ventTone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 90 })
  loopNoise().connect(ventTone).connect(vent).connect(world)

  // The signal: two tones a hair apart that never settle. Louder the closer you are.
  const signal = new GainNode(ctx, { gain: 0 })
  for (const f of [311.1, 313.4, 466.2]) {
    const o = new OscillatorNode(ctx, { type: 'sine', frequency: f })
    o.connect(new GainNode(ctx, { gain: 0.33 })).connect(signal)
    o.start()
  }
  signal.connect(world)

  return { ctx, master, limiter, world, stage, noise, wind, windTone, motor, motorOsc, motorTone, drill, drillOsc, vent, ventTone, signal }
}

interface ToneOptions { type?: OscillatorType; to?: number; at?: number; attack?: number; out?: AudioNode; cutoff?: number }
/** One enveloped oscillator note. */
function tone(freq: number, length: number, gain: number, o: ToneOptions = {}) {
  if (!rig) return
  const { ctx } = rig
  const t = ctx.currentTime + (o.at ?? 0)
  const osc = new OscillatorNode(ctx, { type: o.type ?? 'sine', frequency: freq })
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + length)
  osc.frequency.setValueAtTime(freq, t)
  const env = new GainNode(ctx, { gain: 0 })
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(gain, t + (o.attack ?? 0.006))
  env.gain.exponentialRampToValueAtTime(0.0001, t + length)
  const last = o.cutoff ? osc.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: o.cutoff })) : osc
  last.connect(env).connect(o.out ?? rig.world)
  osc.start(t)
  osc.stop(t + length + 0.05)
}

interface HissOptions { type?: BiquadFilterType; to?: number; at?: number; attack?: number; q?: number; out?: AudioNode }
/** One enveloped burst of filtered noise. */
function hiss(freq: number, length: number, gain: number, o: HissOptions = {}) {
  if (!rig) return
  const { ctx } = rig
  const t = ctx.currentTime + (o.at ?? 0)
  const src = new AudioBufferSourceNode(ctx, { buffer: rig.noise, loop: true })
  const filter = new BiquadFilterNode(ctx, { type: o.type ?? 'bandpass', frequency: freq, Q: o.q ?? 1 })
  filter.frequency.setValueAtTime(freq, t)
  if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, t + length)
  const env = new GainNode(ctx, { gain: 0 })
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(gain, t + (o.attack ?? 0.008))
  env.gain.exponentialRampToValueAtTime(0.0001, t + length)
  src.connect(filter).connect(env).connect(o.out ?? rig.world)
  src.start(t, Math.random() * 2)
  src.stop(t + length + 0.05)
}

/** Steel giving a little. `stress` 0..1 makes it lower, longer and louder. */
function groan(stress: number) {
  const base = 150 - stress * 85 + Math.random() * 25
  const length = 0.8 + stress * 1.3
  const gain = 0.07 + stress * 0.13
  tone(base, length, gain, { type: 'sawtooth', to: base * (0.72 - stress * 0.15), attack: 0.12, cutoff: 420 })
  tone(base * 2.76, length * 0.7, gain * 0.3, { type: 'triangle', to: base * 2.1, attack: 0.08 })
  if (stress > 0.45) hiss(2600, 0.09, 0.12, { at: length * 0.3, q: 4 })
}

const CHIME: Record<SampleKind, number[]> = {
  basalt: [196, 294],
  glass: [392, 587, 784],
  frost: [659, 988, 1319, 1760],
  signal: [],
  sulfide: [440, 660],
  zircon: [523, 784, 1047],
  ripple: [349, 523, 698],
  recorder: [262, 392],
  keystone: [294, 440, 587],
}
/** Four notes that refuse to resolve, each answered by a slightly wrong echo. */
function signalMotif(out?: AudioNode) {
  [233.1, 349.2, 329.6, 493.9].forEach((f, i) => {
    tone(f, 1.9, 0.14, { at: i * 0.42, attack: 0.05, out })
    tone(f * 1.013, 1.6, 0.07, { at: i * 0.42 + 0.21, attack: 0.09, out })
  })
  tone(58, 3.2, 0.22, { attack: 0.8, out })
}

export function playStoryMotif() { if (rig) signalMotif(rig.stage) }
export function playClick() { if (rig) { tone(210, 0.06, 0.12, { type: 'triangle', out: rig.stage }); hiss(1900, 0.03, 0.1, { out: rig.stage }) } }
export function playPurchase() { if (rig) for (let i = 0; i < 3; i++) { hiss(1500, 0.05, 0.2, { at: i * 0.08, out: rig.stage }); tone(130 + i * 45, 0.16, 0.16, { type: 'triangle', at: i * 0.08, out: rig.stage }) } }

function onEvent(e: GameEvent) {
  if (!rig) return
  switch (e.type) {
    case 'landed':
      tone(e.hard ? 70 : 92, 0.7, e.hard ? 0.7 : 0.35, { to: 30 })
      hiss(500, e.hard ? 0.9 : 0.5, e.hard ? 0.5 : 0.22, { type: 'lowpass', to: 90 })
      if (e.hard) groan(0.8)
      break
    case 'partBroke':
      hiss(2400, 0.18, 0.4, { to: 500 })
      tone(340, 0.5, 0.2, { type: 'square', to: 82, cutoff: 900 })
      break
    case 'repairHit':
      tone(520, 0.3, 0.26, { type: 'triangle' })
      tone(1390, 0.22, 0.12)
      hiss(3200, 0.04, 0.24)
      break
    case 'repairMiss':
      tone(98, 0.32, 0.34, { type: 'square', to: 62, cutoff: 500 })
      hiss(700, 0.2, 0.28)
      break
    case 'repaired':
      [330, 440, 660].forEach((f, i) => tone(f, 0.4, 0.18, { type: 'triangle', at: i * 0.075 }))
      break
    case 'sample':
      if (e.kind === 'signal') signalMotif()
      else CHIME[e.kind].forEach((f, i) => {
        tone(f, 0.65, 0.2, { type: 'triangle', at: i * 0.07 })
        tone(f * 2.76, 0.25, 0.045, { at: i * 0.07 })
      })
      break
    case 'cargoFull':
      tone(247, 0.14, 0.18, { type: 'triangle' })
      tone(196, 0.26, 0.18, { type: 'triangle', at: 0.13 })
      break
    case 'dropped':
      tone(210, 0.25, 0.24, { type: 'triangle', to: 90 })
      hiss(600, 0.18, 0.2, { at: 0.12 })
      break
    case 'flush':
      hiss(4200, 1.1, 0.4, { to: 500, q: 0.7, attack: 0.03 })
      tone(320, 0.7, 0.1, { to: 120 })
      break
    case 'gustWarning':
      hiss(260, 1.6, 0.4, { to: 700, attack: 1.2, q: 2.5 })
      break
    case 'gust':
      hiss(620, 2.2, 0.75, { to: 190, attack: 0.18, q: 0.9 })
      break
    case 'eruption': {
      const vent = live.run.vents.find((v) => v.id === e.ventId)
      const near = vent ? closeness(vent.x, vent.z, 70) : 0.5
      if (near > 0.02) {
        hiss(180, 1.6, 0.9 * near, { type: 'lowpass', to: 700, attack: 0.03 })
        tone(62, 0.9, 0.6 * near, { to: 28 })
      }
      break
    }
    case 'heatCritical':
      [660, 660, 660].forEach((f, i) => tone(f, 0.13, 0.17, { type: 'triangle', at: i * 0.17 }))
      break
    case 'hullCritical':
      groan(1)
      tone(110, 1.2, 0.22, { type: 'triangle', to: 78, at: 0.1 })
      break
    case 'launch':
      // A slow lift out of the murk, under everything else.
      ;[55, 82.4, 110, 164.8, 220].forEach((f, i) => tone(f, 6.5, 0.13, { type: 'triangle', to: f * 1.5, attack: 1 + i * 0.6 }))
      hiss(220, 3.5, 0.5, { to: 1600, attack: 0.6 })
      break
    case 'escaped':
      [220, 277.2, 329.6, 440].forEach((f, i) => tone(f, 2.6, 0.13, { type: 'triangle', at: i * 0.1, attack: 0.08, out: rig!.stage }))
      break
    case 'lost': {
      const out = rig.stage
      groan(1)
      hiss(3000, 0.35, 0.8, { to: 240, out })
      tone(120, 1.4, 0.8, { to: 24, out })
      for (let i = 0; i < 6; i++) hiss(900 + Math.random() * 2400, 0.07, 0.4 - i * 0.05, { at: 0.12 + i * i * 0.035, q: 5, out })
      tone(41, 2.2, 0.4, { attack: 0.2, at: 0.25, out })
      rig.world.gain.setTargetAtTime(0, rig.ctx.currentTime + 0.1, 0.25)
      break
    }
  }
}

function closeness(x: number, z: number, range: number) {
  const { rover } = live.run
  const f = Math.max(0, 1 - Math.hypot(x - rover.x, z - rover.z) / range)
  return f * f
}

let nextGroan = 4
let nextAlarm = 0

function update(_: number, dt: number) {
  if (!rig || rig.ctx.state !== 'running') return
  const { screen } = useApp.getState()
  const run = live.run
  const t = rig.ctx.currentTime
  const set = (p: AudioParam, v: number, tau = 0.08) => p.setTargetAtTime(v, t, tau)

  const audible = screen === 'playing' ? (run.phase === 'lost' ? 0 : 1) : screen === 'title' || screen === 'workshop' ? 0.35 : 0
  set(rig.world.gain, audible, audible ? 0.25 : 0.15)

  const inPlay = screen === 'playing'
  const surface = inPlay && run.phase === 'surface'
  const fall = inPlay && run.phase !== 'surface' ? Math.min(1, Math.abs(run.craft.vy) / 40) : 0
  set(rig.wind.gain, 0.34 + fall * 0.3 + (inPlay ? run.gust.strength * 0.25 : 0), 0.3)
  set(rig.windTone.frequency, 230 + fall * 420 + (inPlay ? run.gust.strength * 260 : 0) + (run.craft.braking && fall ? 250 : 0), 0.25)

  const speed = surface ? Math.abs(run.rover.speed) : 0
  const pitch = 34 + speed * 9
  rig.motorOsc.forEach((o, i) => set(o.frequency, pitch * [1, 2.01, 3.02][i] * (run.parts.motor.broken ? 0.82 + Math.random() * 0.12 : 1), 0.07))
  set(rig.motorTone.frequency, 170 + speed * 85)
  set(rig.motor.gain, surface ? 0.05 + Math.min(0.17, speed * 0.03) : 0)

  set(rig.drill.gain, surface && run.rover.drilling ? 0.3 : 0, 0.04)
  const target = run.nearDeposit === null ? undefined : run.deposits.find((d) => d.id === run.nearDeposit)
  set(rig.drillOsc.frequency, 78 + (target?.progress ?? 0) * 46)

  let rumble = 0
  let erupting = false
  if (surface) for (const v of run.vents) {
    if (v.mode === 'quiet') continue
    const level = closeness(v.x, v.z, 60) * (v.mode === 'erupting' ? 1 : 0.6)
    if (level > rumble) { rumble = level; erupting = v.mode === 'erupting' }
  }
  set(rig.vent.gain, rumble * 1.1, 0.12)
  set(rig.ventTone.frequency, erupting ? 420 : 95, 0.1)

  const buried = surface ? run.deposits.find((d) => d.kind === 'signal' && !d.taken) : undefined
  set(rig.signal.gain, buried ? closeness(buried.x, buried.z, 55) * 0.11 * (0.6 + 0.4 * Math.sin(t * 1.7)) : 0, 0.2)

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
}

function unlock() {
  rig ??= build()
  if (rig.ctx.state !== 'running' && !document.hidden) void rig.ctx.resume()
  if (import.meta.env.DEV) Object.assign(window, { __nbAudio: { rig, onEvent, groan, toggleMute } })
}

export function installAudio() {
  const stopEvents = onGameEvent(onEvent)
  const stopFrames = onFrame(update)
  const stopStore = useApp.subscribe((s, prev) => {
    if (s.runId !== prev.runId) { nextGroan = 5; nextAlarm = 0 }
  })
  // rAF stops in a hidden tab, so the last levels would hang. Suspend the whole context instead.
  const onVisibility = () => { if (rig) void (document.hidden ? rig.ctx.suspend() : rig.ctx.resume()) }
  const gestures = ['pointerdown', 'keydown'] as const
  gestures.forEach((g) => window.addEventListener(g, unlock, true))
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    stopEvents(); stopFrames(); stopStore()
    gestures.forEach((g) => window.removeEventListener(g, unlock, true))
    document.removeEventListener('visibilitychange', onVisibility)
  }
}
