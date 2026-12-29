import { useEffect, useRef, type ReactNode } from 'react'
import { playClick, toggleMute, useMuted } from '../audio'
import { SoundIcon } from '../icons'

/** A menu button. The primary one takes focus when its screen opens, so Enter just works. */
export function Button({ children, onClick, primary, quiet, disabled, label }: {
  children: ReactNode; onClick: () => void; primary?: boolean; quiet?: boolean; disabled?: boolean; label?: string
}) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (primary) ref.current?.focus({ preventScroll: true }) }, [primary])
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
  [['Esc'], 'Pause'],
  [['M'], 'Sound'],
]
const TOUCHES: [string[], string][] = [
  [['Stick'], 'Drive and steer'],
  [['Drill'], 'Hold to drill, launch or brake'],
  [['Repair'], 'Fix a broken part'],
  [['Flush'], 'Spend coolant to drop heat'],
  [['Drop'], 'Drop the least valuable sample'],
]
export function Controls({ touch }: { touch: boolean }) {
  return (
    <dl className="controls">
      {(touch ? TOUCHES : KEYS).map(([keys, what]) => (
        <div key={what}><dt>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt><dd>{what}</dd></div>
      ))}
    </dl>
  )
}

export function SignalCount({ found }: { found: number }) {
  return (
    <span className="signal-count" aria-label={`Signals found: ${found} of 3`}>
      <span aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className={i < found ? 'on' : ''} />)}</span>
      Signals {found} of 3
    </span>
  )
}
