// Game controllers. The browser only lets us look, so this looks once a frame and turns changes into the same
// things the keyboard does: `press` and held values in input.ts during a run, key events in the menus.
import { input, live, useApp } from '../runtime'
import type { Dir } from '../game/types'
import { toggleMute, unlock } from './audio'
import { chooser } from './chooser'
import { padInUse, setPadInUse, type PadButton } from './device'
import { onFrame } from './hooks'
import { applyHeld, deadzone, padHeld, pause, press } from './input'
import { focusNear, focusedButton } from './screens/nav'

const BUTTONS: PadButton[] = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start']
const WAYS: Dir[] = ['up', 'down', 'left', 'right'] // buttons 12 to 15
const ARROW: Record<Dir, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
const REPEAT_AFTER = 0.4, REPEAT_EVERY = 0.13 // seconds, moving through a menu with a way held
const SCROLL = 900 // px a second

type Name = PadButton | Dir
let before = new Set<Name>()
let index = -1 // the controller last used
let lean: Dir | null = null
let repeat: { way: Dir; wait: number } | null = null

/** The stick as one of four ways. It takes a real push to start or change one, so a sloppy diagonal is not two answers. */
function leanOf(x: number, y: number): Dir | null {
  const ax = Math.abs(x), ay = Math.abs(y)
  if (Math.max(ax, ay) < (lean ? 0.35 : 0.6)) return null
  const sideways = lean === 'left' || lean === 'right'
  const across = lean ? (sideways ? ay < ax * 1.5 : ax > ay * 1.5) : ax > ay
  return across ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down'
}

function find(): Gamepad | null {
  let pads: Gamepad[]
  try {
    pads = Array.from(navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p?.connected && p.buttons.length >= 10)
  } catch { return null } // an embedding page can forbid it
  // Pedals, wheels and the like only count when there is nothing better.
  const known = pads.filter((p) => p.mapping === 'standard')
  if (known.length) pads = known
  const used = pads.find((p) => p.buttons.some((b) => b.pressed)) ?? pads.find((p) => p.index === index) ?? pads[0]
  index = used?.index ?? -1
  return used ?? null
}

function sendKey(code: string) {
  const e = new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true })
  window.dispatchEvent(e)
  return e
}

function inRun(name: Name) {
  switch (name) {
    case 'a': padHeld.action = true; press(true); applyHeld(); break
    case 'b':
      if (live.run.repair) input.repairToggle = true
      else if (!chooser.open) input.drop = true
      break
    case 'x': input.repairToggle = true; break
    case 'y': input.flush = true; break
    case 'lb': input.tool = 0; break
    case 'rb': input.tool = 1; break
    case 'start': pause(); break
    case 'up': case 'down': case 'left': case 'right': press(false, name)
  }
}

function inMenu(name: Name) {
  // Nintendo prints A on the right-hand button, and that is the one its players press for yes.
  if (padInUse() === 'nintendo' && (name === 'a' || name === 'b')) name = name === 'a' ? 'b' : 'a'
  switch (name) {
    case 'a': {
      const button = focusedButton()
      if (!button) focusNear() // the last press took its own button away: show where we are before doing anything
      else if (!sendKey('Enter').defaultPrevented) button.click()
      break
    }
    case 'b': sendKey('Escape'); break
    case 'lb': sendKey('TabLeft'); break
    case 'rb': sendKey('TabRight'); break
    case 'start': document.querySelector<HTMLButtonElement>('.screen [data-primary]')?.click(); break
    case 'up': case 'down': case 'left': case 'right':
      sendKey(ARROW[name])
      repeat = { way: name, wait: REPEAT_AFTER }
  }
}

function scroll(by: number) {
  for (let el = focusedButton()?.parentElement ?? null; el; el = el.parentElement) if (scrollable(el)) return el.scrollBy(0, by)
  const el = [...document.querySelectorAll('.panel, .screen')].find(scrollable)
  el?.scrollBy(0, by)
}
const scrollable = (el: Element) => el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)

function poll(dt: number) {
  const pad = find()
  const down = new Set<Name>()
  let x = 0, y = 0
  if (pad) {
    x = pad.axes[0] ?? 0; y = pad.axes[1] ?? 0
    lean = leanOf(x, y)
    if (lean) down.add(lean)
    BUTTONS.forEach((name, i) => { const b = pad.buttons[i]; if (b?.pressed || (b?.value ?? 0) > 0.5) down.add(name) })
    WAYS.forEach((way, i) => { if (pad.buttons[12 + i]?.pressed) down.add(way) })
  } else lean = null
  const fresh = [...down].filter((name) => !before.has(name))
  before = down
  // Somebody is using another window. What is held now must not count as pressed when they come back.
  if (!document.hasFocus()) { repeat = null; return }

  if (pad && fresh.length) { setPadInUse(pad.id); unlock() }
  for (const name of fresh) {
    if (name === 'back') toggleMute()
    else if (useApp.getState().screen === 'playing') inRun(name)
    else inMenu(name)
  }

  if (useApp.getState().screen === 'playing') {
    repeat = null
    const value = (i: number) => pad?.buttons[i]?.value ?? 0
    const both = (v: number) => Math.max(-1, Math.min(1, v))
    const throttle = both(-deadzone(y) + deadzone(value(7)) - deadzone(value(6)) + value(12) - value(13))
    const steer = both(deadzone(x) + value(15) - value(14))
    const action = padHeld.action && down.has('a')
    // Only on a change, so keys, thumbs and scripts are left alone while the controller lies still.
    if (throttle !== padHeld.throttle || steer !== padHeld.steer || action !== padHeld.action) {
      if (!action && padHeld.action) chooser.held = false
      Object.assign(padHeld, { throttle, steer, action })
      applyHeld()
    }
    return
  }
  if (repeat && !down.has(repeat.way)) repeat = null
  if (repeat && (repeat.wait -= dt) <= 0) { repeat.wait = REPEAT_EVERY; sendKey(ARROW[repeat.way]) }
  const turn = deadzone(pad?.axes[3] ?? 0)
  if (turn) { setPadInUse(pad!.id); scroll(turn * SCROLL * dt) }
}

export function installPad() {
  const stopFrames = onFrame((_, dt) => poll(dt))
  const other = (e: Event) => { if (e.isTrusted) setPadInUse(null) } // our own key events are not a keyboard
  // Flat battery: do not leave the rover to its fate.
  const onGone = (e: GamepadEvent) => { if (padInUse() && e.gamepad.index === index) pause() }
  const others = ['keydown', 'pointerdown', 'touchstart'] as const
  others.forEach((n) => window.addEventListener(n, other, { capture: true, passive: true }))
  window.addEventListener('gamepaddisconnected', onGone)
  return () => {
    stopFrames()
    others.forEach((n) => window.removeEventListener(n, other, { capture: true }))
    window.removeEventListener('gamepaddisconnected', onGone)
  }
}
