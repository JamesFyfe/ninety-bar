import type { CSSProperties } from 'react'
import { live, useApp } from '../runtime'
import type { GameState } from '../game/types'
import { SAMPLE_INFO } from '../game/meta'
import { Danger } from './Danger'
import { DescentHud } from './DescentHud'
import { EscapeBanner, Question } from './Heart'
import { JobLine } from './JobLine'
import { Dial, type Mood } from './Dial'
import { HeadingStrip } from './HeadingStrip'
import { clockText, useCoarse, useRun } from './hooks'
import { PartIcon, PauseIcon, SampleIcon } from './icons'
import { pause } from './input'
import { CAST } from '../story'
import { FLUSH_COST, isChoosing, isEscaping, PART_NAME, PART_ORDER } from './labels'
import { Prompt } from './Prompt'
import { useRadioLine } from './radio'
import { RepairStage } from './RepairOverlay'
import { ToolSlots } from './Tools'
import { Touch } from './Touch'

const heatMood = (heat: number): Mood => (heat >= 92 ? 'dying' : heat >= 70 ? 'warn' : 'ok')
const hullMood = (f: number): Mood => (f <= 0.25 ? 'dying' : f <= 0.5 ? 'warn' : 'ok')

export function Hud({ touch }: { touch: boolean }) {
  const run = useRun()
  const small = useCoarse() // laid out for a phone or tablet, even while its thumb controls are away
  const runId = useApp((s) => s.runId)
  const choosing = isChoosing(run)
  const state = `${run.repair ? 'repairing' : ''} ${choosing ? 'choosing' : ''} ${isEscaping(run) ? 'escaping' : ''} ${run.quake > 0 ? 'quaking' : ''}`
  return (
    <div className={`hud ${small ? 'touch' : ''} phase-${run.phase} ${state}`}>
      <Danger key={runId} run={run} />
      {run.phase === 'descent' && <DescentHud run={run} />}
      {run.phase === 'surface' && <Surface run={run} small={small} />}
      {run.phase === 'ascent' && <p className="ending plate">Lifting off</p>}
      {run.phase === 'escaped' && <p className="ending plate">Clear of the clouds</p>}
      {run.phase === 'lost' && <p className="ending plate lost">{run.lossCause === 'cooked' ? 'Cooked' : 'Crushed'}</p>}
      <RepairStage key={`r${runId}`} run={run} touch={touch} />
      {choosing && <Question touch={touch} />}
      <Radio />
      <Prompt key={`p${runId}`} run={run} touch={touch} />
      {touch && <Touch run={run} />}
      {small && !touch && run.phase === 'surface' && !choosing && run.tools.length > 0 && <div className="tools-corner"><ToolSlots run={run} /></div>}
      {touch && run.phase !== 'lost' && run.phase !== 'escaped' && <button className="pause-button plate" onClick={pause} aria-label="Pause"><PauseIcon /></button>}
    </div>
  )
}

function Radio() {
  const line = useRadioLine()
  if (!line) return null
  return (
    <p className="radio plate" key={line.text} role="status">
      <span className="radio-who">{CAST[line.who].name}</span> {line.text}
    </p>
  )
}

function Surface({ run, small }: { run: GameState; small: boolean }) {
  const hull = run.hull / run.maxHull
  return (
    <>
      <HeadingStrip run={run} />
      <div className="clock plate">
        <span className="clock-label">Surface</span>
        <span className="clock-time">{clockText(run.surfaceTime)}</span>
      </div>
      <Rack run={run} />
      <JobLine run={run} />
      {isEscaping(run) && <EscapeBanner run={run} />}
      <div className="cluster left">
        <Dial label="Hull" value={Math.ceil(run.hull)} mood={hullMood(hull)} read={() => live.run.hull / live.run.maxHull} dangerFrom={0} dangerTo={0.25} />
        <ul className="parts" aria-label="Parts">
          {PART_ORDER.map((id) => {
            const broken = run.parts[id].broken
            return (
              <li key={id} className={`part ${broken ? 'broken' : ''}`}>
                <PartIcon id={id} />
                <span className="part-name">{PART_NAME[id]}</span>
                <span className="part-state">{broken ? 'Broken' : 'OK'}</span>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="cluster right">
        {!small && <ToolSlots run={run} />}
        <Coolant value={run.coolant} max={run.maxCoolant} />
        <Dial label="Heat" value={Math.round(run.heat)} mood={heatMood(run.heat)} read={() => live.run.heat / 100} dangerFrom={0.92} dangerTo={1} />
      </div>
    </>
  )
}

function Coolant({ value, max }: { value: number; max: number }) {
  const canFlush = value >= FLUSH_COST
  const level = value / max
  const cost = FLUSH_COST / max
  const ticks = Array.from({ length: Math.floor(max / FLUSH_COST) }, (_, i) => ((i + 1) * FLUSH_COST) / max).filter((f) => f < 0.99)
  // The hatched part is what the next flush would take.
  const style = { '--level': level, '--cost': Math.min(level, cost) } as CSSProperties
  return (
    <div className={`coolant plate ${canFlush ? '' : 'short'}`} role="img" aria-label={`Coolant ${Math.round(value)} of ${max}. A flush costs ${FLUSH_COST}.`}>
      <div className="tube" style={style}>
        <span className="fluid" />
        {canFlush && <span className="flush-cost" />}
        {ticks.map((f) => <i key={f} style={{ bottom: `${f * 100}%` }} />)}
      </div>
      <span className="coolant-value">{Math.round(value)}</span>
      <span className="coolant-label">Coolant</span>
    </div>
  )
}

function Rack({ run }: { run: GameState }) {
  const full = run.cargo.length >= run.cargoMax
  return (
    <div className={`rack plate ${full ? 'full' : ''}`} role="img"
      aria-label={`Rack ${run.cargo.length} of ${run.cargoMax}: ${run.cargo.map((k) => SAMPLE_INFO[k].name).join(', ') || 'empty'}`}>
      <span className="rack-label">{full ? 'Full' : 'Rack'}</span>
      {Array.from({ length: run.cargoMax }, (_, i) => (
        <span key={i} className={`slot ${run.cargo[i] ?? 'empty'}`}>{run.cargo[i] && <SampleIcon kind={run.cargo[i]} />}</span>
      ))}
    </div>
  )
}
