// One-off sounds: what each event and each press sounds like. The lasting ones are in voices.ts and the
// instrument itself in synth.ts. Nothing here runs until the first user gesture.
import { live, onGameEvent, useApp } from '../runtime'
import type { Ending, GameEvent, SampleKind, StoryKind, ToolId } from '../game/types'
import { onFrame } from './hooks'
import { groan, hiss, openSynth, rig, tone, toggleMute } from './synth'
import { closeness, openVoices, repairKind, resetVoices, updateVoices } from './voices'

export { toggleMute, useMuted } from './synth'

const CHIME: Record<Exclude<SampleKind, StoryKind>, number[]> = {
  basalt: [196, 294],
  glass: [392, 587, 784],
  frost: [659, 988, 1319, 1760],
  sulfide: [247, 370, 311, 494], // a trick in the middle: it is only fool's gold
  zircon: [523, 784, 1047, 1568],
  ripple: [349, 440, 523, 440, 698], // in and out, like the tide that made it
}

/** Four notes that refuse to resolve. Every find answers with them, each in its own voice. */
const MOTIF = [233.1, 349.2, 329.6, 493.9]
function storyMotif(kind: StoryKind, out?: AudioNode) {
  if (kind === 'signal') MOTIF.forEach((f, i) => {
    tone(f, 1.9, 0.14, { at: i * 0.42, attack: 0.05, out })
    tone(f * 1.013, 1.6, 0.07, { at: i * 0.42 + 0.21, attack: 0.09, out })
  })
  // Through a small speaker, sagging, with the reel ticking.
  if (kind === 'recorder') {
    hiss(2600, 2.9, 0.09, { attack: 0.1, q: 0.6, out })
    MOTIF.forEach((f, i) => tone(f, 0.62, 0.13, { type: 'square', to: f * 0.955, at: 0.25 + i * 0.5, attack: 0.03, cutoff: 1100, out }))
    for (let i = 0; i < 9; i++) hiss(3400, 0.02, 0.14, { at: 0.1 + i * 0.25, q: 6, out })
  }
  // Struck stone, the same notes from the far end, and water leaving.
  if (kind === 'keystone') {
    [...MOTIF].reverse().forEach((f, i) => {
      tone(f, 1.5, 0.16, { type: 'triangle', at: i * 0.46, out })
      tone(f * 2.76, 0.4, 0.05, { at: i * 0.46, out })
      tone(f / 2, 1.8, 0.07, { at: i * 0.46 + 0.1, attack: 0.2, out })
    })
    hiss(900, 3.4, 0.13, { to: 240, attack: 1.1, q: 0.6, out })
  }
  tone(58, 3.2, 0.22, { attack: 0.8, out })
}

/** The motif at last gets its answer, or is let go. */
function endingMotif(ending: Ending, out: AudioNode) {
  if (ending === 'answer') {
    MOTIF.forEach((f, i) => tone(f, 2.4, 0.12, { at: i * 0.38, attack: 0.05, out }))
    // It lands on the note it always wanted, and more and more voices join.
    ;[116.5, 233.1, 293.7, 349.2, 466.2, 587.3, 698.5, 932.3].forEach((f, i) => tone(f, 6 - i * 0.2, 0.09, { type: i < 4 ? 'triangle' : 'sine', at: 1.6 + i * 0.24, attack: 0.5, out }))
    tone(41, 6, 0.24, { at: 1.6, attack: 1.4, out })
  } else {
    // Each time round one note fewer, until only the first is left.
    let at = 0
    for (let n = 4; n > 0; n--) {
      for (let i = 0; i < n; i++) tone(MOTIF[i], 1.5, 0.05 + n * 0.02, { at: at + i * 0.36, attack: 0.06, out })
      at += n * 0.36 + 0.45
    }
    hiss(300, 6.5, 0.08, { type: 'lowpass', to: 90, attack: 2, out })
    tone(233.1, 3.4, 0.035, { at: at + 0.5, attack: 0.8, out })
  }
}

/** For the results screen. With no argument it plays whichever find the last run brought home. */
export function playStoryMotif(kind?: StoryKind) {
  const { result } = useApp.getState()
  if (rig && !result?.ending) storyMotif(kind ?? result?.storyFound ?? 'signal', rig.stage)
}
export function playClick() { if (rig) { tone(210, 0.06, 0.12, { type: 'triangle', out: rig.stage }); hiss(1900, 0.03, 0.1, { out: rig.stage }) } }
export function playPurchase() { if (rig) for (let i = 0; i < 3; i++) { hiss(1500, 0.05, 0.2, { at: i * 0.08, out: rig.stage }); tone(130 + i * 45, 0.16, 0.16, { type: 'triangle', at: i * 0.08, out: rig.stage }) } }
/** The suit radio opening and closing. */
export function playRadio(open: boolean) {
  hiss(open ? 2700 : 1500, open ? 0.09 : 0.05, open ? 0.2 : 0.12, { q: 2.5 })
  if (open) tone(1240, 0.035, 0.06, { type: 'square', cutoff: 2600, at: 0.05 })
}
/** Moving between the two answers. The same note for both: neither is the right one. */
export function playPick() { tone(349.2, 0.3, 0.12, { type: 'triangle' }) }

const REPAIR_HIT: Record<NonNullable<ReturnType<typeof repairKind>>, () => void> = {
  // a nut biting
  clamp: () => { tone(185, 0.28, 0.34, { type: 'square', to: 150, cutoff: 900 }); tone(1110, 0.2, 0.1); hiss(2600, 0.05, 0.3, { q: 3 }) },
  // a pocket of air let go
  bleed: () => [330, 494, 740].forEach((f, i) => tone(f, 0.12, 0.16, { to: f * 1.5, at: i * 0.06 })),
  // a tooth dropping home
  timing: () => { tone(520, 0.3, 0.26, { type: 'triangle' }); tone(1390, 0.22, 0.12); hiss(3200, 0.04, 0.24); tone(120, 0.12, 0.3, { to: 70 }) },
  // each cutter a step higher than the last
  teeth: () => {
    const r = live.run.repair
    const f = [294, 330, 392, 440, 587][r?.kind === 'teeth' ? Math.max(0, r.at - 1) : 4]
    tone(f, 0.2, 0.24, { type: 'triangle' }); tone(f * 3.02, 0.1, 0.08); hiss(4200, 0.03, 0.26, { q: 3 })
  },
  // the station clearing its throat
  tune: () => { tone(660, 0.35, 0.1, { attack: 0.05 }); tone(990, 0.35, 0.07, { attack: 0.05, at: 0.05 }) },
}
const REPAIR_MISS: typeof REPAIR_HIT = {
  clamp: () => { hiss(3600, 0.35, 0.36, { to: 700, q: 2 }); tone(300, 0.3, 0.26, { type: 'sawtooth', to: 70, cutoff: 1200 }) },
  bleed: () => { tone(150, 0.3, 0.4, { to: 55 }); hiss(480, 0.3, 0.32, { to: 200 }) },
  timing: () => { tone(98, 0.32, 0.34, { type: 'square', to: 62, cutoff: 500 }); for (let i = 0; i < 4; i++) hiss(1500 - i * 200, 0.05, 0.3, { at: i * 0.045, q: 4 }) },
  teeth: () => { for (let i = 0; i < 5; i++) hiss(1900 + i * 260, 0.04, 0.26, { at: i * 0.035, q: 5 }); tone(130, 0.28, 0.3, { type: 'square', to: 80, cutoff: 600 }) },
  tune: () => hiss(3000, 0.25, 0.25),
}

const TOOL: Record<ToolId, () => void> = {
  foam: () => { hiss(2100, 1.1, 0.4, { to: 700, attack: 0.05, q: 0.8 }); for (let i = 0; i < 7; i++) tone(150 + Math.random() * 130, 0.1, 0.16, { to: 320, at: 0.12 + i * 0.12 }) },
  jets: () => { hiss(500, 1.4, 0.85, { to: 1500, attack: 0.04, q: 0.5 }); tone(82, 1.2, 0.4, { type: 'sawtooth', to: 150, cutoff: 500 }) },
  flare: () => {
    hiss(700, 0.7, 0.35, { to: 3800, attack: 0.05, q: 3 })
    tone(90, 0.4, 0.4, { to: 45, at: 0.7 })
    for (let i = 0; i < 8; i++) tone(1400 + Math.random() * 1500, 0.35, 0.045, { at: 0.75 + i * 0.1 })
  },
  anchor: () => { for (const at of [0, 0.17]) { tone(140, 0.4, 0.4, { type: 'square', to: 95, cutoff: 700, at }); hiss(1200, 0.07, 0.4, { at, q: 3 }) } tone(58, 0.8, 0.4, { at: 0.17 }) },
  kite: () => { for (let i = 0; i < 12; i++) hiss(1100 + i * 170, 0.05, 0.24, { at: i * 0.055, q: 3 }); [294, 392, 523, 698].forEach((f, i) => tone(f, 0.5, 0.12, { type: 'triangle', at: 0.3 + i * 0.13 })) },
}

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
    case 'repairHit': REPAIR_HIT[repairKind() ?? 'timing'](); break
    case 'repairMiss': REPAIR_MISS[repairKind() ?? 'timing'](); break
    case 'repaired':
      [330, 440, 660].forEach((f, i) => tone(f, 0.4, 0.18, { type: 'triangle', at: i * 0.075 }))
      break
    case 'sample':
      if (e.kind === 'signal' || e.kind === 'recorder' || e.kind === 'keystone') storyMotif(e.kind)
      else CHIME[e.kind].forEach((f, i) => {
        tone(f, 0.65, 0.2, { type: 'triangle', at: i * 0.07 })
        tone(f * 2.76, 0.25, 0.045, { at: i * 0.07 })
      })
      break
    case 'curio': // a music box with one key missing
      [784, 988, 0, 1175, 880].forEach((f, i) => { if (f) { tone(f, 0.5, 0.13, { at: i * 0.11 }); tone(f * 4, 0.12, 0.03, { at: i * 0.11 }) } })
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
    case 'tool': TOOL[e.tool](); break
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
    case 'boltWarning': // the air standing on end: ticks that crowd together until it comes
      hiss(2600, 1.6, 0.16, { to: 7000, attack: 1.3, q: 2 })
      for (let i = 0; i < 11; i++) hiss(5200, 0.018, 0.12 + i * 0.022, { at: 1.55 * (1 - (1 - i / 11) ** 1.8), q: 5 })
      tone(196, 1.6, 0.1, { to: 415, attack: 1.2, type: 'triangle' })
      break
    case 'bolt':
      hiss(5200, 0.16, e.hit ? 0.9 : 0.6, { to: 900, q: 0.5 })
      hiss(260, 1.9, e.hit ? 0.8 : 0.5, { type: 'lowpass', to: 60, attack: 0.02, at: 0.04 })
      if (e.hit) tone(110, 0.7, 0.45, { type: 'sawtooth', to: 34, cutoff: 700 })
      break
    case 'quake':
      hiss(70, 4, 0.8, { type: 'lowpass', to: 130, attack: 1 })
      tone(36, 3.8, 0.45, { attack: 0.9, to: 29 })
      for (let i = 0; i < 9; i++) hiss(300 + Math.random() * 500, 0.12, 0.22, { at: 0.9 + Math.random() * 2.4, q: 3 })
      break
    case 'glint':
      [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(f, 0.55, 0.09, { at: i * 0.06 }))
      break
    case 'glintGone':
      tone(1568, 0.5, 0.07, { to: 784 }); tone(1047, 0.5, 0.06, { to: 523, at: 0.08 })
      break
    case 'jobDone':
      [392, 494, 587, 784].forEach((f, i) => tone(f, 0.5, 0.13, { type: 'triangle', at: 0.5 + i * 0.09 }))
      break
    case 'jobFailed':
      tone(330, 0.2, 0.16, { type: 'triangle' }); tone(262, 0.4, 0.16, { type: 'triangle', at: 0.17 })
      break
    case 'heatCritical':
      [660, 660, 660].forEach((f, i) => tone(f, 0.13, 0.17, { type: 'triangle', at: i * 0.17 }))
      break
    case 'hullCritical':
      groan(1)
      tone(110, 1.2, 0.22, { type: 'triangle', to: 78, at: 0.1 })
      break
    case 'heartOpen': // the motif, all at once, from under the floor
      MOTIF.forEach((f, i) => tone(f / 2, 4, 0.13, { type: 'triangle', at: i * 0.05, attack: 0.5 }))
      tone(38, 3.2, 0.5, { attack: 0.3 })
      hiss(140, 2.4, 0.4, { type: 'lowpass', to: 500, attack: 0.6 })
      break
    case 'choice':
      if (e.choice === 'answer') [233.1, 349.2, 466.2, 698.5].forEach((f, i) => tone(f, 1.8, 0.14, { at: i * 0.06, attack: 0.03 }))
      else [466.2, 349.2, 233.1].forEach((f, i) => tone(f, 1.4, 0.14, { at: i * 0.14, to: f * 0.94, attack: 0.03 }))
      tone(48, 1.8, 0.6, { to: 27, at: 0.1 })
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

/** Browsers keep sound off until the player does something. Call when they do. */
export function unlock() {
  if (!rig) {
    // Ask iOS to route game sound through media volume, including in silent mode.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    try {
      if (session) session.type = 'playback'
    } catch {
      // Web Audio can still work when the browser disallows changing the session.
    }
  }
  const synth = openSynth()
  openVoices(synth)
  if (synth.ctx.state !== 'running' && !document.hidden) void synth.ctx.resume().catch(() => { /* Retry on the next gesture. */ })
  if (import.meta.env.DEV) Object.assign(window, { __nbAudio: { rig: synth, onEvent, groan, toggleMute, endingMotif, playStoryMotif, playRadio } })
}

export function installAudio() {
  const stopEvents = onGameEvent(onEvent)
  const stopFrames = onFrame((_, dt) => { if (rig?.ctx.state === 'running') updateVoices(dt) })
  const stopStore = useApp.subscribe((s, prev) => {
    if (s.runId !== prev.runId) resetVoices()
    if (s.screen === 'results' && prev.screen !== 'results' && s.result?.ending && rig) endingMotif(s.result.ending, rig.stage)
  })
  // rAF stops in a hidden tab, so the last levels would hang. Suspend the whole context instead.
  const onVisibility = () => { if (rig) void (document.hidden ? rig.ctx.suspend() : rig.ctx.resume()).catch(() => { /* Retry on the next gesture. */ }) }
  // Safari can require the end of a touch before allowing Web Audio to resume.
  const gestures = ['pointerdown', 'touchend', 'click', 'keydown'] as const
  gestures.forEach((g) => window.addEventListener(g, unlock, true))
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    stopEvents(); stopFrames(); stopStore()
    gestures.forEach((g) => window.removeEventListener(g, unlock, true))
    document.removeEventListener('visibilitychange', onVisibility)
  }
}
