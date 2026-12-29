import { useEffect, useMemo } from 'react'
import { jobText } from '../../game/jobs'
import { SAMPLE_INFO } from '../../game/meta'
import { actOf, REGIONS, STORY_KIND } from '../../game/regions'
import type { Meta, RunResult, SampleKind } from '../../game/types'
import { useApp } from '../../runtime'
import { chapterFor, CURIOS, REGION_INFO, RIFT_SEEN } from '../../story'
import { playStoryMotif } from '../audio'
import { clockText } from '../hooks'
import { JobIcon, SampleIcon } from '../icons'
import { ChapterArt } from './art'
import { useMenuKeys } from './nav'
import { Button, StoryCount } from './shared'
import { CurioIcon } from './station/CurioIcon'

const LOSS = {
  crushed: { title: 'Crushed', text: 'The hull gave way. The outside came in all at once.' },
  cooked: { title: 'Cooked', text: 'Heat reached the limit and the hull went soft.' },
  impact: { title: 'Broken on landing', text: 'The lander hit the ground faster than it could take.' },
} as const

const count = (kinds: SampleKind[]) => [...new Set(kinds)]
  .sort((a, b) => SAMPLE_INFO[b].value - SAMPLE_INFO[a].value)
  .map((kind) => ({ kind, n: kinds.filter((k) => k === kind).length }))
const worth = (kinds: SampleKind[]) => kinds.reduce((sum, k) => sum + SAMPLE_INFO[k].value, 0)

function advice(result: RunResult, meta: Meta): string | null {
  if (result.cause === 'cooked') return 'Next time, flush before the heat dial turns red.'
  if (result.cause === 'crushed') return 'Next time, fix a broken seal first and turn back with half a hull.'
  if (result.cause === 'impact') return 'Next time, hold the brake for the last stretch.'
  if (result.escaped && !result.samples.length && !result.banked.length) return 'An empty rack pays nothing. The nearest rocks are close to the lander.'
  const kind = STORY_KIND[result.region]
  if (!result.storyFound && kind && actOf(meta) === REGIONS.indexOf(result.region) + 1) return `The ${kind} is still out there, far from the lander. Look for the faint mark on the strip.`
  return null
}

function Rows({ kinds }: { kinds: SampleKind[] }) {
  return count(kinds).map(({ kind, n }) => (
    <tr key={kind}>
      <th scope="row"><SampleIcon kind={kind} />{SAMPLE_INFO[kind].name}{n > 1 && <span className="times"> × {n}</span>}</th>
      <td>{n * SAMPLE_INFO[kind].value}</td>
    </tr>
  ))
}

export function Results() {
  const { result, meta, setScreen, setSetup, updateMeta } = useApp()
  useMenuKeys()
  // Worked out once per result: marking the Rift as seen must not make its page vanish.
  const chapter = useMemo(() => result && chapterFor(result, useApp.getState().meta), [result])
  useEffect(() => {
    if (chapter) playStoryMotif()
    if (chapter?.id === 'rift') updateMeta((m) => m.heard.includes(RIFT_SEEN) ? m : { ...m, heard: [...m.heard, RIFT_SEEN] })
  }, [chapter, updateMeta])
  if (!result) return null

  const { samples, banked, job, escaped } = result
  const paid = escaped && job?.status === 'done' ? job.job.reward : 0
  const gap = result.credits - result.glintBonus - worth(samples) - worth(banked) - paid
  const loss = escaped ? null : LOSS[result.cause ?? 'crushed']
  const curio = CURIOS.find((c) => c.id === result.newCurio)
  const tip = chapter ? null : advice(result, meta)

  const home = () => {
    // The find that opens a region points the next run at it.
    const next = REGIONS[REGIONS.indexOf(result.region) + 1]
    if (result.storyFound && next && actOf(meta) === REGIONS.indexOf(next) + 1) setSetup({ region: next, job: null })
    setScreen('station')
  }
  return (
    <main className={`screen results ${chapter ? 'with-story' : ''}`}>
      <div className="results-body">
        <section className="outcome">
          <h1>{loss ? loss.title : 'You made it out'}</h1>
          <p>{loss ? loss.text : samples.length ? 'The balloon held. The samples are aboard.' : banked.length ? 'The balloon held. The kite got there first.' : 'The balloon held. The rack is empty.'}</p>
          <p className="outcome-time">{REGION_INFO[result.region].name}, {clockText(result.surfaceTime)} on the surface</p>
        </section>

        <section className="tally plate">
          <table>
            {banked.length > 0 && <tbody><tr className="group"><th colSpan={2}>Sent up by kite</th></tr><Rows kinds={banked} /></tbody>}
            <tbody>
              <tr className="group"><th colSpan={2}>{loss ? 'Left in the rack' : 'In the rack'}</th></tr>
              <Rows kinds={samples} />
              {!samples.length && <tr><th scope="row">Nothing</th><td>0</td></tr>}
              {result.glintBonus > 0 && <tr className="gap"><th scope="row">Fresh glass, sold hot</th><td>+{result.glintBonus}</td></tr>}
              {gap < 0 && <tr className="gap"><th scope="row">Lost with the rover. Telemetry pays a quarter</th><td>−{-gap}</td></tr>}
            </tbody>
            {job && (
              <tbody>
                <tr className={paid ? '' : 'gap'}><th scope="row"><JobIcon kind={job.job.kind} /><span>{jobText(job.job)}{!paid && <em> Not done</em>}</span></th><td>{paid}</td></tr>
              </tbody>
            )}
            <tfoot><tr><th scope="row">Earned</th><td>{result.credits} cr</td></tr></tfoot>
          </table>
          <p className="balance"><span>Balance {meta.credits} cr</span><StoryCount meta={meta} region={result.region} /></p>
        </section>

        {(curio || tip) && (
          <section className="extra">
            {curio && <div className="found"><CurioIcon id={curio.id} size={44} /><p><strong>{curio.name}</strong>{curio.text}</p></div>}
            {tip && <p>{tip}</p>}
          </section>
        )}

        {chapter && (
          <section className="story plate">
            <h2>{chapter.title}</h2>
            <ChapterArt id={chapter.id} />
            {chapter.lines.map((l) => <p key={l}>{l}</p>)}
          </section>
        )}

        <div className="next menu row">
          <Button primary onClick={home}>Back to Perch</Button>
          <Button quiet onClick={() => setScreen('title')}>Title</Button>
        </div>
      </div>
    </main>
  )
}
