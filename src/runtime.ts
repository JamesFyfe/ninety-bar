// The bridge: one live run, stepped at a fixed rate, read by the world and the UI.
import { create } from 'zustand'
import { createRun, stepRun } from './game/sim'
import { buyUpgrade, finishRun, loadMeta, newMeta, saveMeta } from './game/meta'
import { isUnlocked } from './game/regions'
import type { GameEvent, GameState, Input, Meta, RunResult, RunSetup, UpgradeId } from './game/types'

/** 'workshop' is the old standalone shop; it lives on the station now and goes away once nothing uses it. */
export type Screen = 'title' | 'station' | 'playing' | 'paused' | 'results' | 'workshop'

export const input: Input = {
  throttle: 0, steer: 0, action: false,
  repairToggle: false, repairStrike: false, repairKey: null, flush: false, drop: false,
  tool: null, choice: null,
}

/** Mutable per-frame state. Read it inside useFrame; never subscribe React to it. */
export const live: { run: GameState } = { run: createRun(1, newMeta(), { region: 'plains', job: null }) }

type Listener = (e: GameEvent) => void
const listeners = new Set<Listener>()
export function onGameEvent(fn: Listener) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

interface AppStore {
  screen: Screen
  meta: Meta
  result: RunResult | null
  /** Where the next run goes and what it was asked to do. Chosen on the station. */
  setup: RunSetup
  /** Bumped ~12x per second while playing so the HUD can re-read `live.run`. */
  tick: number
  runId: number
  startRun: () => void
  /** Leaves the rover down there. Counts, and pays, as a lost run. */
  abandonRun: () => void
  setScreen: (s: Screen) => void
  setSetup: (s: Partial<RunSetup>) => void
  /** Changes progress and saves it. Return the same object for "no change". */
  updateMeta: (fn: (meta: Meta) => Meta) => void
  buy: (id: UpgradeId) => void
  resetProgress: () => void
}

const HOME: RunSetup = { region: 'plains', job: null }

export const useApp = create<AppStore>((set, get) => ({
  screen: 'title',
  meta: loadMeta(),
  result: null,
  setup: HOME,
  tick: 0,
  runId: 0,
  startRun: () => {
    const { meta, setup } = get()
    const region = isUnlocked(meta, setup.region) ? setup.region : 'plains'
    const job = setup.job?.region === region ? setup.job : null
    live.run = createRun((Math.random() * 1e9) | 0, meta, { region, job })
    clearInput()
    acc = 0
    ended = 0
    // A job is taken once; the place is remembered.
    set((s) => ({ screen: 'playing', result: null, runId: s.runId + 1, setup: { region, job: null } }))
  },
  abandonRun: () => {
    const { phase } = live.run
    if (phase !== 'escaped' && phase !== 'lost') Object.assign(live.run, { phase: 'lost', phaseTime: 0, lossCause: 'crushed' })
    const { meta } = finishRun(get().meta, live.run)
    saveMeta(meta)
    set({ meta, result: null, screen: 'station' })
  },
  setScreen: (screen) => set({ screen }),
  setSetup: (setup) => set((s) => ({ setup: { ...s.setup, ...setup } })),
  updateMeta: (fn) => {
    const meta = fn(get().meta)
    if (meta !== get().meta) { saveMeta(meta); set({ meta }) }
  },
  buy: (id) => get().updateMeta((meta) => buyUpgrade(meta, id)),
  resetProgress: () => { const meta = newMeta(); saveMeta(meta); set({ meta, setup: HOME }) },
}))

export function clearInput() {
  input.throttle = 0; input.steer = 0; input.action = false
  clearEdges()
}
function clearEdges() {
  input.repairToggle = input.repairStrike = input.flush = input.drop = false
  input.repairKey = input.tool = input.choice = null
}

const STEP = 1 / 60
const END_DELAY = 2.2 // seconds to watch the ending before the results screen
let acc = 0
let hudTimer = 0
let ended = 0

/** Called once per rendered frame by the canvas. */
export function advance(delta: number) {
  if (useApp.getState().screen !== 'playing') return
  acc += Math.min(delta, 0.1)
  while (acc >= STEP) {
    acc -= STEP
    const events = stepRun(live.run, input, STEP)
    clearEdges()
    for (const e of events) for (const fn of listeners) fn(e)
  }
  hudTimer += delta
  if (hudTimer > 1 / 12) { hudTimer = 0; useApp.setState((s) => ({ tick: s.tick + 1 })) }

  const { phase } = live.run
  if (phase === 'escaped' || phase === 'lost') {
    ended += delta
    if (ended >= END_DELAY) {
      const { meta, result } = finishRun(useApp.getState().meta, live.run)
      saveMeta(meta)
      useApp.setState({ meta, result, screen: 'results' })
    }
  }
}

// Handles for automated play-testing in dev builds.
if (import.meta.env.DEV) Object.assign(window, { __nb: { live, input, useApp } })
