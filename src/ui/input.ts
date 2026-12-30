// Keyboard, controller (pad.ts) and touch all write to `input`. Held fields change only on events, so scripted
// play-tests can write to `input` directly without being overwritten.
import { clearInput, input, live, useApp } from '../runtime'
import type { Dir } from '../game/types'
import { toggleMute } from './audio'
import { chooser, pickChoice } from './chooser'

const held = new Set<string>()
const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'KeyE', 'KeyR', 'KeyF', 'KeyQ', 'Digit1', 'Digit2', 'Numpad1', 'Numpad2',
])
const DIR: Record<string, Dir> = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
}
const any = (...codes: string[]) => codes.some((c) => held.has(c))

/** What the controller is holding. Written by pad.ts. */
export const padHeld = { throttle: 0, steer: 0, action: false }
const DEAD = 0.16
/** A stick at rest is never quite at zero. */
export const deadzone = (v: number) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD))
const unit = (v: number) => Math.max(-1, Math.min(1, v))

export function applyHeld() {
  input.throttle = unit((any('KeyW', 'ArrowUp') ? 1 : 0) - (any('KeyS', 'ArrowDown') ? 1 : 0) + padHeld.throttle)
  input.steer = unit((any('KeyD', 'ArrowRight') ? 1 : 0) - (any('KeyA', 'ArrowLeft') ? 1 : 0) + padHeld.steer)
  input.action = any('Space', 'KeyE') || padHeld.action
  // While the question is up, left/right and ACTION answer it. Throttle still drives, so walking away works.
  if (chooser.open) { input.steer = 0; input.action = false }
}
/** Call when the question appears or goes: a key held from before must not answer it. */
export function refreshInput() {
  held.delete('Space'); held.delete('KeyE')
  padHeld.action = false
  applyHeld()
}

function release() {
  held.clear()
  Object.assign(padHeld, { throttle: 0, steer: 0, action: false })
  chooser.held = false
  clearInput()
}

export function pause() {
  const { screen, setScreen } = useApp.getState()
  if (screen === 'playing') setScreen('paused')
}

/** ACTION or a direction, just pressed. What it means depends on what is on screen. */
export function press(act: boolean, dir?: Dir) {
  if (chooser.open) {
    if (dir === 'left') pickChoice('answer')
    if (dir === 'right') pickChoice('silence')
    if (act) chooser.held = true
  } else if (live.run.repair) {
    if (act) input.repairStrike = true
    input.repairKey = dir ?? input.repairKey
  }
}

/** What is left for menus here: leaving the pause screen, and Enter for the main button. Everything else
 *  (arrows, tabs, Escape) belongs to screens/nav.ts, which hears the keys first. */
function menuKey(e: KeyboardEvent) {
  const { screen, setScreen } = useApp.getState()
  if (screen === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) setScreen('playing')
  else if (e.code === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) {
    document.querySelector<HTMLButtonElement>('.screen [data-primary]')?.click()
  } else return
  e.preventDefault()
}

function onKeyDown(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'KeyM') { if (!e.repeat) toggleMute(); return }
  if (useApp.getState().screen !== 'playing') { if (!e.repeat) menuKey(e); return }
  if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) pause(); e.preventDefault(); return }
  if (!GAME_KEYS.has(e.code)) return
  e.preventDefault()
  if (e.repeat) return
  held.add(e.code)
  press(e.code === 'Space' || e.code === 'KeyE', DIR[e.code])
  if (e.code === 'Digit1' || e.code === 'Numpad1') input.tool = 0
  if (e.code === 'Digit2' || e.code === 'Numpad2') input.tool = 1
  if (e.code === 'KeyR') input.repairToggle = true
  if (e.code === 'KeyF') input.flush = true
  if (e.code === 'KeyQ') input.drop = true
  applyHeld()
}

function onKeyUp(e: KeyboardEvent) {
  if (!held.delete(e.code)) return
  if (!any('Space', 'KeyE')) chooser.held = false
  applyHeld()
}

export function installInput() {
  const onBlur = () => { release(); pause() }
  const onVisibility = () => { if (document.hidden) onBlur() }
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  document.addEventListener('visibilitychange', onVisibility)
  const unsubscribe = useApp.subscribe((s, prev) => { if (s.screen !== prev.screen || s.runId !== prev.runId) release() })
  return () => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onBlur)
    document.removeEventListener('visibilitychange', onVisibility)
    unsubscribe()
  }
}
