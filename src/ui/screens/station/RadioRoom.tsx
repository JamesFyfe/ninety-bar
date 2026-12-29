import { useEffect, useRef } from 'react'
import { useApp } from '../../../runtime'
import { CAST, lastHeard, type Exchange } from '../../../story'
import { playClick } from '../../audio'

/** One exchange, a line at a time. Lines stay up, so nobody has to read at the crew's pace. */
export function RadioRoom({ call, at, more, onNext }: { call: Exchange | null; at: number; more: boolean; onNext: () => void }) {
  const meta = useApp((s) => s.meta)
  const button = useRef<HTMLButtonElement>(null)
  const end = useRef<HTMLLIElement>(null)
  const talking = !!call && at < call.lines.length - 1
  useEffect(() => { button.current?.focus({ preventScroll: true }) }, [call])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [at, call])
  const old = call ? null : lastHeard(meta)
  const lines = call ? call.lines.slice(0, at + 1) : old?.lines ?? []
  return (
    <div className="radio-room">
      {!call && <p className="note">{old ? 'Nothing new. This was the last thing said.' : 'Nothing on the radio.'}</p>}
      <ol className={`talk ${old ? 'old' : ''}`} aria-live="polite">
        {lines.map((l, i) => (
          <li key={`${call?.id}-${i}`} ref={i === lines.length - 1 ? end : undefined}>
            <b>{CAST[l.who].name}</b><p>{l.text}</p>
          </li>
        ))}
      </ol>
      {(talking || more) && (
        <button ref={button} type="button" className="btn listen" onClick={() => { playClick(); onNext() }}>
          {talking ? 'Go on' : 'There\'s more'}
          <span className="btn-note">{talking ? `${at + 1} of ${call.lines.length}` : 'new call'}</span>
        </button>
      )}
    </div>
  )
}
