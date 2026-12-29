import { useEffect, useRef, useSyncExternalStore } from 'react'
import { live, useApp } from '../runtime'
import type { GameState } from '../game/types'

/** Re-renders at the HUD rate (~12 Hz) and returns the live run. */
export function useRun(): GameState {
  useApp((s) => s.tick)
  useApp((s) => s.runId)
  return live.run
}

type FrameFn = (time: number, dt: number) => void
const frameFns = new Set<FrameFn>()
let raf = 0
let last = 0

function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  for (const fn of frameFns) fn(now / 1000, dt)
  raf = frameFns.size ? requestAnimationFrame(loop) : 0
}

export function onFrame(fn: FrameFn) {
  frameFns.add(fn)
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop) }
  return () => { frameFns.delete(fn) }
}

/** Runs every animation frame without rendering. For needles and markers driven by ref. */
export function useFrameLoop(fn: FrameFn) {
  const latest = useRef(fn)
  useEffect(() => { latest.current = fn })
  useEffect(() => onFrame((t, dt) => latest.current(t, dt)), [])
}

function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = matchMedia(query)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => matchMedia(query).matches,
  )
}

export const useReducedMotion = () => useMedia('(prefers-reduced-motion: reduce)')
export const useCoarse = () => useMedia('(pointer: coarse)')

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))

export function clockText(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
