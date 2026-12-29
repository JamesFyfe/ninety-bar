// The instrument: one audio graph, two ways to make a sound, and the mute switch.
//   voices -> world bus (faded on pause and end) -> master -> limiter -> out
//   menu clicks and endings -> stage bus -----------^
import { useSyncExternalStore } from 'react'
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

interface Synth {
  ctx: AudioContext
  master: GainNode
  limiter: DynamicsCompressorNode
  world: GainNode
  stage: GainNode
  noise: AudioBuffer
}
export let rig: Synth | null = null

/** Builds the graph on the first gesture. */
export function openSynth(): Synth {
  if (rig) return rig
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
  rig = { ctx, master, limiter, world, stage, noise }
  return rig
}
export function loopNoise({ ctx, noise }: Synth) {
  const src = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true })
  src.start(0, Math.random() * 2)
  return src
}
export type { Synth }

interface ToneOptions { type?: OscillatorType; to?: number; at?: number; attack?: number; out?: AudioNode; cutoff?: number }
/** One enveloped oscillator note. */
export function tone(freq: number, length: number, gain: number, o: ToneOptions = {}) {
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
export function hiss(freq: number, length: number, gain: number, o: HissOptions = {}) {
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
export function groan(stress: number) {
  const base = 150 - stress * 85 + Math.random() * 25
  const length = 0.8 + stress * 1.3
  const gain = 0.07 + stress * 0.13
  tone(base, length, gain, { type: 'sawtooth', to: base * (0.72 - stress * 0.15), attack: 0.12, cutoff: 420 })
  tone(base * 2.76, length * 0.7, gain * 0.3, { type: 'triangle', to: base * 2.1, attack: 0.08 })
  if (stress > 0.45) hiss(2600, 0.09, 0.12, { at: length * 0.3, q: 4 })
}

