// One thumb on one control. Phones can drop the "finger lifted" event (a system gesture, a second finger, an
// element that changes under the thumb), so a lift is never taken on trust: every touch event anywhere lists the
// fingers still down, and a control whose finger is not on that list lets go.
import { useEffect, useRef, type RefObject } from 'react'

export interface Thumb {
  down?: (x: number, y: number) => void
  move?: (x: number, y: number) => void
  up?: () => void
}

export function useThumb(ref: RefObject<HTMLElement | null>, thumb: Thumb) {
  const latest = useRef(thumb)
  useEffect(() => { latest.current = thumb })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let finger: number | null = null // a touch
    let mouse: number | null = null // a mouse or pen, by pointer id
    const start = (x: number, y: number) => { el.dataset.held = ''; latest.current.down?.(x, y) }
    const end = () => {
      if (finger === null && mouse === null) return
      finger = mouse = null
      delete el.dataset.held
      latest.current.up?.()
    }

    const onStart = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault() // no scrolling, zooming, selecting or long-press menus
      end() // the newest thumb wins, so the control can never go deaf
      const t = e.changedTouches[0]
      finger = t.identifier
      start(t.clientX, t.clientY)
    }
    const onAny = (e: TouchEvent) => {
      if (finger === null) return
      const t = Array.from(e.touches).find((t) => t.identifier === finger)
      if (!t) end()
      else if (e.type === 'touchmove') latest.current.move?.(t.clientX, t.clientY)
    }
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      end()
      mouse = e.pointerId
      start(e.clientX, e.clientY)
    }
    const onPointerMove = (e: PointerEvent) => {
      if (mouse !== e.pointerId) return
      if (e.buttons) latest.current.move?.(e.clientX, e.clientY)
      else end()
    }
    const onPointerUp = (e: PointerEvent) => { if (mouse === e.pointerId) end() }
    const noMenu = (e: Event) => e.preventDefault()

    const touches = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const
    for (const n of touches) window.addEventListener(n, onAny, { capture: true, passive: true })
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    window.addEventListener('blur', end)
    el.addEventListener('touchstart', onStart, { passive: false })
    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('contextmenu', noMenu)
    return () => {
      for (const n of touches) window.removeEventListener(n, onAny, { capture: true })
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      window.removeEventListener('blur', end)
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('contextmenu', noMenu)
      end() // the control is going away: let go of it
    }
  }, [ref])
}
