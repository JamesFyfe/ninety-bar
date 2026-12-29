// Keyboard and touch both write to `input`. Held fields change only on events, so scripted
// play-tests can write to `input` directly without being overwritten.
import { clearInput, input, live, useApp } from '../runtime'
import { toggleMute } from './audio'

const held = new Set<string>()
const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'KeyE', 'KeyR', 'KeyF', 'KeyQ',
])
const any = (...codes: string[]) => codes.some((c) => held.has(c))

function applyHeld() {
  input.throttle = (any('KeyW', 'ArrowUp') ? 1 : 0) - (any('KeyS', 'ArrowDown') ? 1 : 0)
  input.steer = (any('KeyD', 'ArrowRight') ? 1 : 0) - (any('KeyA', 'ArrowLeft') ? 1 : 0)
  input.action = any('Space', 'KeyE')
}

function release() {
  held.clear()
  clearInput()
}

/** The workshop can be opened from two places; Back returns to the right one. */
let workshopFrom: 'title' | 'results' = 'title'
export function openWorkshop() {
  const { screen, setScreen } = useApp.getState()
  workshopFrom = screen === 'results' ? 'results' : 'title'
  setScreen('workshop')
}
export function closeWorkshop() { useApp.getState().setScreen(workshopFrom) }

export function pause() {
  const { screen, setScreen } = useApp.getState()
  if (screen === 'playing') setScreen('paused')
}

function menuKey(e: KeyboardEvent) {
  const { screen, setScreen } = useApp.getState()
  if (e.code === 'Escape' || (e.code === 'KeyP' && screen === 'paused')) {
    // A confirm step handles its own Escape first.
    if (e.defaultPrevented) return
    if (screen === 'paused') setScreen('playing')
    else if (screen === 'workshop') closeWorkshop()
    else return
    e.preventDefault()
    return
  }
  const focused = document.activeElement
  const onControl = focused instanceof HTMLButtonElement
  if (e.code === 'Enter' && !onControl) {
    document.querySelector<HTMLButtonElement>('.screen [data-primary]')?.click()
    e.preventDefault()
    return
  }
  const step = e.code === 'ArrowDown' || e.code === 'ArrowRight' ? 1 : e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 0
  if (!step) return
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('.screen button:not([disabled])')]
  if (!buttons.length) return
  const at = buttons.indexOf(focused as HTMLButtonElement)
  buttons[at < 0 ? 0 : (at + step + buttons.length) % buttons.length].focus()
  e.preventDefault()
}

function onKeyDown(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'KeyM') { if (!e.repeat) toggleMute(); return }
  if (useApp.getState().screen !== 'playing') { if (!e.repeat || e.code.startsWith('Arrow')) menuKey(e); return }
  if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) pause(); e.preventDefault(); return }
  if (!GAME_KEYS.has(e.code)) return
  e.preventDefault()
  if (e.repeat) return
  held.add(e.code)
  if (e.code === 'Space' && live.run.repair) input.repairStrike = true
  if (e.code === 'KeyR') input.repairToggle = true
  if (e.code === 'KeyF') input.flush = true
  if (e.code === 'KeyQ') input.drop = true
  applyHeld()
}

function onKeyUp(e: KeyboardEvent) {
  if (!held.delete(e.code)) return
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
