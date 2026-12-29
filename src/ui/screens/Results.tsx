import { useEffect } from 'react'
import { nextCost, SAMPLE_INFO, UPGRADES } from '../../game/meta'
import type { Meta, RunResult, SampleKind, UpgradeId } from '../../game/types'
import { useApp } from '../../runtime'
import { playStoryMotif } from '../audio'
import { clockText } from '../hooks'
import { SampleIcon } from '../icons'
import { openWorkshop } from '../input'
import { Bearing, STORY } from './story'
import { Button, SignalCount } from './shared'

const KINDS: SampleKind[] = ['signal', 'frost', 'glass', 'basalt']

const LOSS = {
  crushed: { title: 'Crushed', text: 'The hull gave way. The outside came in all at once.' },
  cooked: { title: 'Cooked', text: 'Heat reached the limit and the hull went soft.' },
  impact: { title: 'Broken on landing', text: 'The lander hit the ground faster than it could take.' },
} as const

function affordable(meta: Meta): UpgradeId | undefined {
  return (Object.keys(UPGRADES) as UpgradeId[])
    .filter((id) => { const c = nextCost(meta, id); return c !== null && c <= meta.credits })
    .sort((a, b) => nextCost(meta, b)! - nextCost(meta, a)!)[0]
}

function advice(result: RunResult, meta: Meta): string {
  const buy = affordable(meta)
  if (buy) return `Next upgrade within reach: ${UPGRADES[buy].name.toLowerCase()}.`
  if (result.cause === 'cooked') return 'Next time, flush before the heat dial turns red.'
  if (result.cause === 'crushed') return 'Next time, fix a broken seal first and turn back with half a hull.'
  if (result.escaped && result.samples.length === 0) return 'An empty rack pays nothing. Basalt lies close to the lander.'
  if (meta.signalsFound < 3) return 'Something is ticking far from the lander. Look for the faint mark on the strip.'
  return 'Better rocks lie farther out. Go and see.'
}

export function Results() {
  const { result, meta, startRun, setScreen } = useApp()
  const story = result?.storyFound === 'signal' ? STORY[meta.signalsFound - 1] : undefined
  useEffect(() => { if (story) playStoryMotif() }, [story])
  if (!result) return null

  const lines = KINDS.map((kind) => ({ kind, n: result.samples.filter((k) => k === kind).length })).filter((l) => l.n > 0)
  const full = lines.reduce((sum, l) => sum + l.n * SAMPLE_INFO[l.kind].value, 0)
  const gap = result.credits - full
  const loss = result.escaped ? null : LOSS[result.cause ?? 'crushed']
  const shopFirst = affordable(meta) !== undefined

  return (
    <main className={`screen results ${story ? 'with-story' : ''}`}>
      <div className="results-body">
        <section className="outcome">
          <h1>{loss ? loss.title : 'You made it out'}</h1>
          <p>{loss ? loss.text : result.samples.length ? 'The balloon held. The samples are aboard.' : 'The balloon held. The rack is empty.'}</p>
          <p className="outcome-time">{clockText(result.surfaceTime)} on the surface</p>
        </section>

        <section className="tally plate">
          <h2>{loss ? 'What was in the rack' : 'What you brought back'}</h2>
          <table>
            <tbody>
              {lines.map(({ kind, n }) => (
                <tr key={kind}>
                  <th scope="row"><SampleIcon kind={kind} />{SAMPLE_INFO[kind].name}{n > 1 && <span className="times"> × {n}</span>}</th>
                  <td>{n * SAMPLE_INFO[kind].value}</td>
                </tr>
              ))}
              {!lines.length && <tr><th scope="row">No samples</th><td>0</td></tr>}
              {gap !== 0 && <tr className="gap"><th scope="row">{loss ? 'Lost with the rover, telemetry pays a quarter' : 'Adjustment'}</th><td>{gap < 0 ? `−${-gap}` : `+${gap}`}</td></tr>}
            </tbody>
            <tfoot><tr><th scope="row">Credits earned</th><td>{result.credits}</td></tr></tfoot>
          </table>
          <p className="balance">Balance {meta.credits} cr <SignalCount found={meta.signalsFound} /></p>
        </section>

        {story && (
          <section className="story plate">
            <h2>{story.title}</h2>
            <Bearing found={meta.signalsFound} />
            {story.lines.map((l) => <p key={l}>{l}</p>)}
          </section>
        )}

        <section className="next">
          <p>{advice(result, meta)}</p>
          <div className="menu row">
            <Button primary={shopFirst} onClick={openWorkshop}>Workshop</Button>
            <Button primary={!shopFirst} onClick={startRun}>Go again</Button>
            <Button quiet onClick={() => setScreen('title')}>Title</Button>
          </div>
        </section>
      </div>
    </main>
  )
}
