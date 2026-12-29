import { useState } from 'react'
import { jobText } from '../../game/jobs'
import type { JobState } from '../../game/types'
import { live, useApp } from '../../runtime'
import { REGION_INFO } from '../../story'
import { JobIcon } from '../icons'
import { useMenuKeys } from './nav'
import { Button, Controls, MuteButton } from './shared'

function standing({ job, progress, status }: JobState): string {
  if (status === 'done') return 'Done. Get home to be paid.'
  if (status === 'failed') return 'Failed this run.'
  const n = Math.floor(progress)
  switch (job.kind) {
    case 'bring': return `${n} of ${job.target} aboard`
    case 'fast': return `${Math.max(0, job.target - n)} seconds left`
    case 'cool': return `Hottest so far: ${n}`
    case 'steady': return `${n} of ${job.target} repairs`
    case 'scout': return `Farthest so far: ${n} m`
  }
}

export function Pause({ touch }: { touch: boolean }) {
  const { setScreen, abandonRun } = useApp()
  const [leaving, setLeaving] = useState(false)
  const { job, region } = live.run
  useMenuKeys((code) => {
    if (code !== 'Escape' || !leaving) return false
    setLeaving(false)
    return true
  })
  return (
    <main className="screen paused">
      <div className="pause-panel plate">
        <h1>Paused</h1>
        <p>{REGION_INFO[region].name}. The pressure waits for you.</p>
        {job && (
          <div className={`pause-job ${job.status}`}>
            <JobIcon kind={job.job.kind} size={26} />
            <p><strong>{jobText(job.job)}</strong><span>{standing(job)}</span></p>
            <b>{job.job.reward} cr</b>
          </div>
        )}
        <div className="menu">
          <Button primary onClick={() => setScreen('playing')}>Resume</Button>
          {leaving && <p className="warn-text">The rover stays down there, with everything in the rack.</p>}
          {/* One button that changes its mind, so focus stays put and a second Enter is harmless. */}
          <Button key="leave" onClick={() => setLeaving(!leaving)}>{leaving ? 'Keep the run' : 'Abandon run'}</Button>
          {leaving && <Button onClick={abandonRun}>Leave it and go back to Perch</Button>}
          <MuteButton />
        </div>
        {!leaving && <Controls touch={touch} />}
      </div>
    </main>
  )
}
