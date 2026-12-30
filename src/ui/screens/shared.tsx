import { useEffect, useRef, type ReactNode } from 'react'
import { actOf, STORY_KIND, storyFoundIn } from '../../game/regions'
import type { Meta, RegionId } from '../../game/types'
import { ACT_TITLE } from '../../story'
import { playClick, toggleMute, useMuted } from '../audio'
import { usePadNames, type PadButton } from '../device'
import { SoundIcon } from '../icons'

/** A menu button. The primary one takes focus when its screen opens, so Enter just works. `focus` takes it without being primary. */
export function Button({ children, onClick, primary, focus, quiet, disabled, label }: {
  children: ReactNode; onClick: () => void; primary?: boolean; focus?: boolean; quiet?: boolean; disabled?: boolean; label?: string
}) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (primary || focus) ref.current?.focus({ preventScroll: true }) }, [primary, focus])
  return (
    <button ref={ref} type="button" className={`btn ${primary ? 'primary' : ''} ${quiet ? 'quiet' : ''}`} disabled={disabled}
      aria-label={label} data-primary={primary || undefined} onClick={() => { playClick(); onClick() }}>
      {children}
    </button>
  )
}

export function MuteButton() {
  const muted = useMuted()
  return (
    <button type="button" className="btn quiet mute" aria-pressed={muted} onClick={toggleMute}>
      <SoundIcon muted={muted} />{muted ? 'Sound off' : 'Sound on'}
    </button>
  )
}

const KEYS: [string[], string][] = [
  [['W', 'A', 'S', 'D'], 'Drive and steer'],
  [['Space'], 'Drill, launch, brake'],
  [['R'], 'Repair'],
  [['F'], 'Flush heat'],
  [['Q'], 'Drop a sample'],
  [['1', '2'], 'Tools'],
  [['Esc'], 'Pause'],
  [['M'], 'Sound'],
]
const PAD: [(PadButton | 'Left stick')[], string][] = [
  [['Left stick'], 'Drive and steer'],
  [['rt', 'lt'], 'Forward, reverse'],
  [['a'], 'Drill, launch, brake'],
  [['x'], 'Repair'],
  [['y'], 'Flush heat'],
  [['b'], 'Drop a sample'],
  [['lb', 'rb'], 'Tools'],
  [['start'], 'Pause'],
  [['back'], 'Sound'],
]
const TOUCHES: [string[], string][] = [
  [['Stick'], 'Drive and steer'],
  [['Drill'], 'Hold to drill, launch or brake'],
  [['Repair'], 'Fix a broken part'],
  [['Flush'], 'Spend coolant to drop heat'],
  [['Drop'], 'Drop the least valuable sample'],
]
export function Controls({ touch }: { touch: boolean }) {
  const pad = usePadNames()
  const rows = touch ? TOUCHES : pad ? PAD.map(([keys, what]): [string[], string] => [keys.map((k) => (k === 'Left stick' ? k : pad[k])), what]) : KEYS
  return (
    <dl className="controls">
      {rows.map(([keys, what]) => (
        <div key={what}><dt>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt><dd>{what}</dd></div>
      ))}
      {/* Browsers do not count a controller as the player asking for sound. */}
      {pad && navigator.userActivation?.hasBeenActive === false && <div className="sound-note">Click the page once to turn sound on</div>}
    </dl>
  )
}

export function Pips({ found, of = 3 }: { found: number; of?: number }) {
  return <span className="pips" aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} className={i < found ? 'on' : ''} />)}</span>
}

const FIND_NAME = { signal: 'Signals', recorder: 'Recorders', keystone: 'Keystones' } as const

/** How far the story has got in one region: "Recorders 1 of 3". */
export function StoryCount({ meta, region }: { meta: Meta; region: RegionId }) {
  const kind = STORY_KIND[region]
  if (!kind) return <span className="story-count">{meta.ending === 'silence' ? 'Nothing lit down there now' : 'One light, still lit'}</span>
  const found = storyFoundIn(meta, region)
  return <span className="story-count"><Pips found={found} />{FIND_NAME[kind]} {found} of 3</span>
}

/** "Act 2: The Lantern" */
export function actName(meta: Meta): string {
  const act = actOf(meta)
  return act === 5 ? 'Afterwards' : `Act ${act}: ${ACT_TITLE[act]}`
}
