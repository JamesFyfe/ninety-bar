// The bridge: one live run, stepped at a fixed rate, read by the world and the UI.
import { create } from 'zustand'
import { createRun, stepRun } from './game/sim'
import { buyUpgrade, finishRun, loadMeta, newMeta, saveMeta } from './game/meta'
import type { GameEvent, GameState, Input, Meta, RunResult, UpgradeId } from './game/types'

export type Screen = 'title' | 'playing' | 'paused' | 'results' | 'workshop'

export const input: Input = {
  throttle: 0, steer: 0, action: false,
  repairToggle: false, repairStrike: false, flush: false, drop: false,
}

/** Mutable per-frame state. Read it inside useFrame; never subscribe React to it. */
export const live: { run: GameState } = { run: createRun(1, newMeta()) }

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
  /** Bumped ~12x per second while playing so the HUD can re-read `live.run`. */
  tick: number
  runId: number
  startRun: () => void
  setScreen: (s: Screen) => void
  buy: (id: UpgradeId) => void
  resetProgress: () => void
}

export const useApp = create<AppStore>((set, get) => ({
  screen: 'title',
  meta: loadMeta(),
  result: null,
  tick: 0,
  runId: 0,
  startRun: () => {
    live.run = createRun((Math.random() * 1e9) | 0, get().meta)
    clearInput()
    acc = 0
    ended = 0
    set((s) => ({ screen: 'playing', result: null, runId: s.runId + 1 }))
  },
  setScreen: (screen) => set({ screen }),
  buy: (id) => {
    const meta = buyUpgrade(get().meta, id)
    if (meta !== get().meta) { saveMeta(meta); set({ meta }) }
  },
  resetProgress: () => { const meta = newMeta(); saveMeta(meta); set({ meta }) },
}))

export function clearInput() {
  input.throttle = 0; input.steer = 0; input.action = false
  clearEdges()
}
function clearEdges() {
  input.repairToggle = input.repairStrike = input.flush = input.drop = false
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
