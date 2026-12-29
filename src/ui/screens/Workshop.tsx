import { Fragment } from 'react'
import { nextCost, UPGRADES } from '../../game/meta'
import type { UpgradeId } from '../../game/types'
import { useApp } from '../../runtime'
import { playPurchase } from '../audio'
import { closeWorkshop } from '../input'
import { Button } from './shared'

const IDS: UpgradeId[] = ['insulation', 'coolant', 'hull', 'motor', 'drill', 'cargo']

/** Blurbs carry effects as "a / b / c", one per level. Pick out the one the next purchase buys. */
function Blurb({ text, level }: { text: string; level: number }) {
  return (
    <p>{text.split(/(\S+ \/ \S+ \/ [\d.]*\d%?)/).map((part, i) => i % 2 === 0 ? part : (
      <span key={i} className="effects">{part.split(' / ').map((v, n) => (
        <Fragment key={n}>{n > 0 && ' / '}{n === Math.min(level, 2) ? <b>{v}</b> : v}</Fragment>
      ))}</span>
    ))}</p>
  )
}

export function Workshop() {
  const { meta, buy, startRun } = useApp()
  return (
    <main className="screen workshop">
      <header>
        <h1>Workshop</h1>
        <p className="purse"><strong>{meta.credits}</strong> credits</p>
      </header>
      <ul className="upgrades">
        {IDS.map((id) => {
          const cost = nextCost(meta, id)
          const level = meta.upgrades[id]
          const short = cost === null ? 0 : cost - meta.credits
          const { name, blurb } = UPGRADES[id]
          return (
            <li key={id} className={`upgrade plate ${cost !== null && short <= 0 ? 'can' : ''}`}>
              <div className="upgrade-head">
                <h2>{name}</h2>
                <span className="level" role="img" aria-label={`Level ${level} of 3`}>
                  {[0, 1, 2].map((i) => <i key={i} className={i < level ? 'on' : ''} />)}
                </span>
              </div>
              <Blurb text={blurb} level={level} />
              {cost === null
                ? <span className="fitted">Fully fitted</span>
                : <button type="button" className="btn buy" disabled={short > 0} aria-label={`Fit ${name} level ${level + 1} for ${cost} credits`}
                    onClick={() => { buy(id); playPurchase() }}>
                    {short > 0 ? <>{cost} cr <span className="btn-note">{short} short</span></> : <>Fit for {cost} cr</>}
                  </button>}
            </li>
          )
        })}
      </ul>
      <footer className="menu row">
        <Button primary onClick={startRun}>Start descent</Button>
        <Button onClick={closeWorkshop}>Back</Button>
      </footer>
    </main>
  )
}
