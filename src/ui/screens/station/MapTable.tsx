import { useState } from 'react'
import { REGION_RULES } from '../../../game/config'
import { SAMPLE_INFO } from '../../../game/meta'
import { actOf, isUnlocked, REGIONS, storyFoundIn } from '../../../game/regions'
import type { Meta, RegionId } from '../../../game/types'
import { useApp } from '../../../runtime'
import { REGION_INFO } from '../../../story'
import { playClick } from '../../audio'
import { SampleIcon } from '../../icons'
import { StoryCount } from '../shared'

/** The four regions as one cut through the ground, 200 wide each. */
const GROUND: Record<RegionId, string> = {
  plains: 'M0 118l38-3 30 4 44-4 40 3 48-2',
  dunes: 'M200 116q22-20 44-7t40-4q26-16 46 0t38-3q18-10 32-6',
  highlands: 'M400 96l26-6 12-22 34-3 10-19 38-4 14 14 30 2 14 16 22 4',
  rift: 'M600 78l28 6 24 22 14 38 22 34h20l20-40 16-32 24-22 32-4',
}
const HINT: Record<RegionId, string> = {
  plains: '',
  dunes: 'Bring home three signals from the Basalt Plains.',
  highlands: 'Bring home three recorders from the Ash Dunes.',
  rift: 'Bring home three keystones from the Frost Highlands.',
}
/** The place after next has no name yet: nobody on Perch has a reason to look at it. */
const nameOf = (meta: Meta, region: RegionId) => REGIONS.indexOf(region) <= actOf(meta) ? REGION_INFO[region].name : 'Not charted'

export function MapTable() {
  const { meta, setup, setSetup } = useApp()
  const [view, setView] = useState(setup.region)
  const open = isUnlocked(meta, view)
  const known = nameOf(meta, view) !== 'Not charted'
  const choose = (region: RegionId) => {
    playClick()
    setView(region)
    if (isUnlocked(meta, region)) setSetup({ region, job: setup.job?.region === region ? setup.job : null })
  }
  return (
    <div className="map">
      <svg className="section" viewBox="0 0 800 190" preserveAspectRatio="none" aria-hidden="true">
        {REGIONS.map((r, i) => (
          <g key={r} className={`${isUnlocked(meta, r) ? '' : 'locked'} ${setup.region === r ? 'going' : ''}`}>
            <path className="earth" d={`${GROUND[r]}V190H${i * 200}Z`} />
            <path className="edge" d={GROUND[r]} />
          </g>
        ))}
        {meta.heard.includes('shoreline') && <path className="waterline" d="M0 52H800" />}
        <path className="here" d={`M${REGIONS.indexOf(setup.region) * 200 + 100} 34l-11-18h22Z`} />
      </svg>
      {meta.heard.includes('shoreline') && <span className="water-label">Old waterline</span>}
      <div className="regions">
        {REGIONS.map((r) => {
          const unlocked = isUnlocked(meta, r)
          return (
            <button key={r} type="button" className={`region ${unlocked ? '' : 'locked'} ${view === r ? 'viewed' : ''}`}
              aria-pressed={setup.region === r} onClick={() => choose(r)}>
              <strong>{nameOf(meta, r)}</strong>
              <span>{!unlocked ? 'Locked' : setup.region === r ? 'Going here' : r !== 'rift' && storyFoundIn(meta, r) >= 3 ? 'All found' : 'Open'}</span>
            </button>
          )
        })}
      </div>
      <div className="region-info">
        {open ? (
          <>
            <p className="lead">{REGION_INFO[view].blurb}</p>
            <dl>
              <div><dt>Danger</dt><dd>{REGION_INFO[view].danger}</dd></div>
              <div><dt>Common</dt><dd className="kinds">{[...REGION_RULES[view].finds].reverse().map(({ kind }) => (
                <span key={kind}><SampleIcon kind={kind} size={18} />{SAMPLE_INFO[kind].name} <i>{SAMPLE_INFO[kind].value}</i></span>
              ))}</dd></div>
              <div><dt>Looking for</dt><dd><StoryCount meta={meta} region={view} /></dd></div>
            </dl>
          </>
        ) : <p className="lead">{known ? HINT[view] : 'Nobody has had a reason to look out there yet.'}</p>}
      </div>
    </div>
  )
}
