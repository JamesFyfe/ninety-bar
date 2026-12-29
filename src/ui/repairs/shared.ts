import { useEffect, useRef } from 'react'
import { live, onGameEvent } from '../../runtime'
import type { Repair } from '../../game/types'
import { useFrameLoop } from '../hooks'

export type Kind = Repair['kind']
export type RepairOf<K extends Kind> = Extract<Repair, { kind: K }>

/** The last thing that happened, for springs and knocks. `at` is on the animation-frame clock. */
export interface Knock { at: number; hit: boolean }

/** Runs each frame with the live repair of this kind. When it has just ended nothing moves: the overlay is bowing out. */
export function useMechanism<K extends Kind>(kind: K, fn: (r: RepairOf<K>, t: number, dt: number, knock: Knock) => void) {
  const knock = useRef<Knock>({ at: -10, hit: false })
  useEffect(() => onGameEvent((e) => {
    if (e.type === 'repairHit' || e.type === 'repairMiss') knock.current = { at: performance.now() / 1000, hit: e.type === 'repairHit' }
  }), [])
  useFrameLoop((t, dt) => {
    const r = live.run.repair
    if (r?.kind === kind) fn(r as RepairOf<K>, t, dt, knock.current)
  })
}

export const move = (el: Element | null | undefined, x: number, y: number, more = '') =>
  el?.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) ${more}`)
/** Moves `from` toward `to` at a rate that does not depend on the frame rate. */
export const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt))
/** 1 just after the knock, 0 after `length` seconds. */
export const fade = (t: number, at: number, length: number) => Math.max(0, 1 - Math.max(0, t - at) / length)
