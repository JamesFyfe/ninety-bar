// Moving around the menus with the keyboard. These listeners run before the general ones in ui/input.ts.
import { useEffect, useRef } from 'react'

type Way = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'
const isWay = (code: string): code is Way => code.startsWith('Arrow')

/** Moves focus to the nearest button that way on the page, so arrows follow what you see. */
function moveFocus(way: Way) {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('.screen button:not([disabled])')].filter((b) => b.offsetParent)
  const from = document.activeElement
  if (!(from instanceof HTMLButtonElement) || !buttons.includes(from)) { (buttons.find((b) => b.dataset.primary) ?? buttons[0])?.focus(); return }
  const a = from.getBoundingClientRect()
  const sideways = way === 'ArrowLeft' || way === 'ArrowRight'
  const sign = way === 'ArrowDown' || way === 'ArrowRight' ? 1 : -1
  let best: HTMLButtonElement | null = null
  let bestScore = Infinity
  for (const b of buttons) {
    if (b === from) continue
    const r = b.getBoundingClientRect()
    const along = sideways ? sign * (r.left + r.width / 2 - a.left - a.width / 2) : sign * (r.top + r.height / 2 - a.top - a.height / 2)
    if (along < 4) continue
    // How far the two miss each other sideways: nothing if they overlap
    const across = sideways ? Math.max(0, r.top - a.bottom, a.top - r.bottom) : Math.max(0, r.left - a.right, a.left - r.right)
    const middle = sideways ? Math.abs(r.top - a.top) : Math.abs(r.left - a.left)
    const score = along + across * 3 + middle * 0.15
    if (score < bestScore) { bestScore = score; best = b }
  }
  best?.focus()
  best?.scrollIntoView({ block: 'nearest' })
}

/** Arrow keys move between buttons; `onKey` sees every other key first and returns true if it used it. */
export function useMenuKeys(onKey?: (code: string, e: KeyboardEvent) => boolean) {
  const latest = useRef(onKey)
  useEffect(() => { latest.current = onKey })
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (isWay(e.code)) moveFocus(e.code)
      else if (!latest.current?.(e.code, e)) return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', down, true)
    return () => window.removeEventListener('keydown', down, true)
  }, [])
}
