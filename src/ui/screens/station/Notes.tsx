import { useState } from 'react'
import { SAMPLE_INFO } from '../../../game/meta'
import { isUnlocked, REGIONS } from '../../../game/regions'
import type { SampleKind } from '../../../game/types'
import { useApp } from '../../../runtime'
import { CURIOS, REGION_INFO } from '../../../story'
import { playClick } from '../../audio'
import { SampleIcon } from '../../icons'
import { CurioIcon } from './CurioIcon'

const KINDS: SampleKind[] = ['basalt', 'glass', 'sulfide', 'frost', 'zircon', 'ripple', 'signal', 'recorder', 'keystone']

export function Notes() {
  const meta = useApp((s) => s.meta)
  const [open, setOpen] = useState<string>(() => meta.curios.at(-1) ?? meta.seen.at(-1) ?? '')
  const curio = CURIOS.find((c) => c.id === open)
  const kind = KINDS.find((k) => k === open)
  const tile = (id: string, name: string, have: boolean, icon: React.ReactNode) => have
    ? <button key={id} type="button" className="tile" aria-pressed={open === id} aria-label={name} title={name} onClick={() => { playClick(); setOpen(id) }}>{icon}</button>
    : <span key={id} className="tile gap" role="img" aria-label="Not found yet" />
  return (
    <div className="notes">
      <div className="shelves">
        <h2>Samples <small>{KINDS.filter((k) => meta.seen.includes(k)).length} of {KINDS.length}</small></h2>
        <div className="tiles">{KINDS.map((k) => tile(k, SAMPLE_INFO[k].name, meta.seen.includes(k), <SampleIcon kind={k} size={26} />))}</div>
        <h2>The shelf by the window <small>{meta.curios.length} of {CURIOS.length}</small></h2>
        {REGIONS.map((r) => (
          <div key={r} className="shelf">
            <div className="tiles">{CURIOS.filter((c) => c.region === r).map((c) => tile(c.id, c.name, meta.curios.includes(c.id), <CurioIcon id={c.id} size={26} />))}</div>
            <span>{isUnlocked(meta, r) ? REGION_INFO[r].name : ''}</span>
          </div>
        ))}
      </div>
      <article className="page" aria-live="polite">
        {curio ? <><CurioIcon id={curio.id} size={60} /><h2>{curio.name}</h2><p>{curio.text}</p><p className="note">{REGION_INFO[curio.region].name}</p></>
          : kind ? <><SampleIcon kind={kind} size={60} /><h2>{SAMPLE_INFO[kind].name}</h2><p>{SAMPLE_INFO[kind].blurb}</p><p className="note">{SAMPLE_INFO[kind].value} credits</p></>
            : <p>Nothing here yet. Whatever you bring home gets a place.</p>}
      </article>
    </div>
  )
}
