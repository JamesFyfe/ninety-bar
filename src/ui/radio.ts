// The voice in the suit. It outlives the HUD (which goes away on pause), keeps lines on screen long
// enough to read, and never talks over a repair or something urgent.
import { useSyncExternalStore } from 'react'
import { live, onGameEvent, useApp } from '../runtime'
import { createRadio, type Line } from '../story'
import { playRadio } from './audio'
import { onFrame } from './hooks'
import { isChoosing } from './labels'
import { isUrgent } from './Prompt'

const PATIENCE = 8 // seconds a line may wait before it is stale
const GAP = 0.6
const readTime = (text: string) => Math.min(8, Math.max(2.6, 1.3 + text.length * 0.058))

let radio: ReturnType<typeof createRadio> | null = null
let queue: { line: Line; age: number }[] = []
let shown: Line | null = null
let left = 0
let gap = 0
const watchers = new Set<() => void>()

function show(line: Line | null) {
  if (shown === line) return
  shown = line
  watchers.forEach((fn) => fn())
}
function reset() {
  radio = createRadio(useApp.getState().meta)
  queue = []
  left = gap = 0
  show(null)
}
export function say(line: Line | null) {
  if (!line) return
  // Two waiting lines are plenty: the older one has lost its moment.
  queue = [...queue, { line, age: 0 }].slice(-2)
}
const blocked = () => !!live.run.repair || isChoosing(live.run) || isUrgent(live.run)

function update(_: number, dt: number) {
  if (useApp.getState().screen !== 'playing') return
  const busy = blocked()
  if (shown) {
    left -= dt
    if (busy) {
      // Cut off early: say it again if there was no time to read it.
      if (left > readTime(shown.text) * 0.55) queue = [{ line: shown, age: 0 }, ...queue].slice(0, 2)
      left = 0
    }
    if (left <= 0) { show(null); gap = GAP; playRadio(false) }
    return
  }
  gap -= dt
  queue = queue.filter((q) => (q.age += dt) < PATIENCE)
  if (busy || gap > 0 || !queue.length) return
  const { line } = queue.shift()!
  left = readTime(line.text)
  show(line)
  playRadio(true)
}

export const useRadioLine = () => useSyncExternalStore(
  (cb) => { watchers.add(cb); return () => { watchers.delete(cb) } },
  () => shown,
)

export function installRadio() {
  const stops = [
    onGameEvent((e) => say(radio?.onEvent(e, live.run) ?? null)),
    onFrame(update),
    useApp.subscribe((s, prev) => {
      if (s.runId !== prev.runId) reset()
      else if (s.screen !== 'playing' && s.screen !== 'paused') { queue = []; show(null) }
      if (s.tick !== prev.tick && s.screen === 'playing') say(radio?.tick(live.run) ?? null)
    }),
  ]
  if (import.meta.env.DEV) Object.assign(window, { __nbRadio: { say } })
  return () => stops.forEach((stop) => stop())
}
