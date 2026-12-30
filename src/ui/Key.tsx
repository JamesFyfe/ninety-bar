import { PAD_FOR, usePadNames } from './device'

/** A key to press, drawn as whatever the player is holding: the key, the controller button, or the thumb pad's word. */
export function Key({ k, t, touch }: { k: string; t?: string; touch?: boolean }) {
  const pad = usePadNames()
  return <kbd>{touch ? t ?? k : pad && PAD_FOR[k] ? pad[PAD_FOR[k]] : k}</kbd>
}
