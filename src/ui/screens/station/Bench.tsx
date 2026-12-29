import { Fragment } from 'react'
import { buyTool, LOADOUT_SLOTS, nextCost, toggleTool, TOOLS, UPGRADES } from '../../../game/meta'
import { actOf } from '../../../game/regions'
import type { Meta, ToolId, UpgradeId } from '../../../game/types'
import { useApp } from '../../../runtime'
import { playClick, playPurchase } from '../../audio'
import { ToolIcon } from '../../icons'

const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[]
const TOOL_IDS = Object.keys(TOOLS) as ToolId[]

/** How many things could be bought now, for the tab. */
export const affordable = (meta: Meta) =>
  UPGRADE_IDS.filter((id) => { const c = nextCost(meta, id); return c !== null && c <= meta.credits }).length
  + TOOL_IDS.filter((id) => !meta.tools.includes(id) && TOOLS[id].act <= actOf(meta) && TOOLS[id].cost <= meta.credits).length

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

function Price({ cost, meta, label, onBuy }: { cost: number; meta: Meta; label: string; onBuy: () => void }) {
  const short = cost - meta.credits
  return (
    <button type="button" className="btn buy" disabled={short > 0} aria-label={`${label} for ${cost} credits`} onClick={() => { onBuy(); playPurchase() }}>
      {cost} cr{short > 0 && <span className="btn-note">{short} short</span>}
    </button>
  )
}

export function Bench() {
  const { meta, buy, updateMeta } = useApp()
  const act = actOf(meta)
  const full = meta.loadout.length >= LOADOUT_SLOTS
  return (
    <div className="bench">
      <h2>Kettle</h2>
      <ul>
        {UPGRADE_IDS.map((id) => {
          const cost = nextCost(meta, id)
          const level = meta.upgrades[id]
          const { name, blurb } = UPGRADES[id]
          return (
            <li key={id} className="item">
              <h3>{name}
                <span className="level" role="img" aria-label={`Level ${level} of 3`}>{[0, 1, 2].map((i) => <i key={i} className={i < level ? 'on' : ''} />)}</span>
              </h3>
              <Blurb text={blurb} level={level} />
              {cost === null ? <span className="fitted">Fully fitted</span>
                : <Price cost={cost} meta={meta} label={`Fit ${name} level ${level + 1}`} onBuy={() => buy(id)} />}
            </li>
          )
        })}
      </ul>
      <h2>Tools <small>Carrying {meta.loadout.length} of {LOADOUT_SLOTS}</small></h2>
      <ul>
        {TOOL_IDS.map((id) => {
          const { name, blurb, cost, act: from } = TOOLS[id]
          const owned = meta.tools.includes(id)
          const carried = meta.loadout.includes(id)
          return (
            <li key={id} className={`item ${carried ? 'carried' : ''}`}>
              <h3><ToolIcon id={id} size={20} />{name}</h3>
              {from > act && !owned ? <p>Bo is still working on this one.</p> : <p>{blurb}</p>}
              {owned
                ? <button type="button" className="btn carry" aria-pressed={carried} disabled={!carried && full} aria-label={`Carry ${name}`}
                    onClick={() => { playClick(); updateMeta((m) => toggleTool(m, id)) }}>{carried ? 'Carrying' : full ? 'Slots full' : 'Carry'}</button>
                : from <= act && <Price cost={cost} meta={meta} label={`Buy ${name}`} onBuy={() => updateMeta((m) => buyTool(m, id))} />}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
