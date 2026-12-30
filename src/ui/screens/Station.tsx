// Home between runs. Everything is one key or one tap from the button that starts the next descent.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { jobText } from '../../game/jobs'
import { TOOLS } from '../../game/meta'
import { useApp } from '../../runtime'
import { nextExchange, REGION_INFO } from '../../story'
import { playClick } from '../audio'
import { usePadNames, useTouch } from '../device'
import { Key } from '../Key'
import { JobIcon, ToolIcon } from '../icons'
import { TOOL_NAME } from '../labels'
import { useMenuKeys } from './nav'
import { actName, Button, MuteButton } from './shared'
import { affordable, Bench } from './station/Bench'
import { JobBoard } from './station/JobBoard'
import { Log } from './station/Log'
import { MapTable } from './station/MapTable'
import { Notes } from './station/Notes'
import { RadioRoom } from './station/RadioRoom'

const TABS = [
  ['radio', 'Radio'], ['map', 'Map'], ['jobs', 'Jobs'], ['workshop', 'Workshop'], ['notes', 'Notes'], ['log', 'Log'],
] as const
type Tab = (typeof TABS)[number][0]

/** Enter is ignored for this long after the last line, so reading fast does not launch the rover. */
const SETTLE = 450

export function Station() {
  const touch = useTouch()
  const pad = usePadNames()
  const { meta, setup, startRun, setScreen, updateMeta } = useApp()
  const [call, setCall] = useState(() => nextExchange(meta))
  const [at, setAt] = useState(0)
  const [tab, setTab] = useState<Tab>(call ? 'radio' : 'map')
  const go = useRef<HTMLButtonElement>(null)
  const settled = useRef(0)

  const finished = !!call && at >= call.lines.length - 1
  const following = finished ? nextExchange(meta, true) : null
  useEffect(() => {
    if (finished) updateMeta((m) => m.heard.includes(call.id) ? m : { ...m, heard: [...m.heard, call.id] })
  }, [finished, call, updateMeta])
  // Start on the button that goes, unless somebody is talking.
  const nothingToHear = !call || (finished && meta.heard.includes(call.id) && !following)
  useEffect(() => {
    if (!nothingToHear) return
    if (call) settled.current = performance.now() + SETTLE
    go.current?.focus({ preventScroll: true })
  }, [nothingToHear, call])

  // Changing section can remove the focused button: fall back to the one that goes.
  useEffect(() => { if (document.activeElement === document.body) go.current?.focus({ preventScroll: true }) }, [tab])

  const onNext = useCallback(() => {
    if (!finished) setAt((n) => n + 1)
    else { setCall(following); setAt(0) }
  }, [finished, following])

  const show = (next: Tab) => { playClick(); setTab(next) }
  const start = () => { playClick(); startRun() }
  useMenuKeys((code) => {
    const n = /^(?:Digit|Numpad)([1-6])$/.exec(code)
    if (n) { show(TABS[Number(n[1]) - 1][0]); return true }
    if (code === 'TabLeft' || code === 'TabRight') { // a controller's shoulder buttons
      const i = (TABS.findIndex(([id]) => id === tab) + (code === 'TabRight' ? 1 : TABS.length - 1)) % TABS.length
      show(TABS[i][0])
      document.querySelectorAll<HTMLButtonElement>('.tab')[i]?.focus({ preventScroll: true })
      return true
    }
    if (code === 'KeyG') { start(); return true }
    if (code === 'Escape') { setScreen('title'); return true }
    return (code === 'Enter' || code === 'Space') && performance.now() < settled.current
  })

  const buys = affordable(meta)
  const badge: Partial<Record<Tab, ReactNode>> = {
    radio: !nothingToHear && <i className="badge">New</i>,
    workshop: buys > 0 && <i className="badge calm" aria-label={`${buys} within reach`}>{buys}</i>,
  }
  return (
    <main className="screen station">
      <div className="station-body">
        <header>
          <h1>Perch</h1>
          <p className="act">{actName(meta)}</p>
          <p className="purse"><strong>{meta.credits}</strong> cr</p>
          <div className="station-menu"><MuteButton /><Button quiet onClick={() => setScreen('title')}>Title</Button></div>
        </header>

        <nav className="tabs" aria-label="Station">
          {pad && <kbd className="shoulder">{pad.lb}</kbd>}
          {TABS.map(([id, name], i) => (
            <button key={id} type="button" className="tab" aria-current={tab === id ? 'page' : undefined} onClick={() => show(id)}>
              {!touch && !pad && <kbd>{i + 1}</kbd>}{name}{badge[id]}
            </button>
          ))}
          {pad && <kbd className="shoulder">{pad.rb}</kbd>}
        </nav>

        <section className="panel plate" key={tab} aria-label={TABS.find(([id]) => id === tab)![1]}>
          {tab === 'radio' && <RadioRoom call={call} at={at} more={!!following} onNext={onNext} />}
          {tab === 'map' && <MapTable />}
          {tab === 'jobs' && <JobBoard />}
          {tab === 'workshop' && <Bench />}
          {tab === 'notes' && <Notes />}
          {tab === 'log' && <Log />}
        </section>

        <footer className="descent-bar plate">
          <button type="button" className="slot-button where" onClick={() => show('map')}>
            <small>Going to</small><strong>{REGION_INFO[setup.region].name}</strong>
          </button>
          <button type="button" className="slot-button what" onClick={() => show('jobs')}>
            <small>Job</small>
            <strong>{setup.job ? <><JobIcon kind={setup.job.kind} size={18} /><span>{jobText(setup.job)}</span></> : 'None'}</strong>
          </button>
          <button type="button" className="slot-button with" onClick={() => show('workshop')}>
            <small>Tools</small>
            <strong>{meta.loadout.length ? meta.loadout.map((id) => <span key={id} title={TOOLS[id].name}><ToolIcon id={id} size={22} /><span className="tool-word">{TOOL_NAME[id]}</span></span>) : 'None'}</strong>
          </button>
          <button ref={go} type="button" className="btn primary go" data-primary onClick={start}>Start descent{!touch && <Key k="G" />}</button>
        </footer>
      </div>
    </main>
  )
}
