import { useMemo } from 'react'
import { jobsFor, jobText } from '../../../game/jobs'
import { useApp } from '../../../runtime'
import { REGION_INFO } from '../../../story'
import { playClick } from '../../audio'
import { JobIcon } from '../../icons'

export function JobBoard() {
  const { meta, setup, setSetup } = useApp()
  const jobs = useMemo(() => jobsFor(meta), [meta])
  return (
    <div className="jobs">
      <p className="note">Take one, or none. It pays when you get home. New ones after every run.</p>
      <ul>
        {jobs.map((job) => {
          const taken = setup.job?.id === job.id
          return (
            <li key={job.id}>
              <button type="button" className="job-card" aria-pressed={taken}
                onClick={() => { playClick(); setSetup(taken ? { job: null } : { job, region: job.region }) }}>
                <JobIcon kind={job.kind} size={30} />
                <span className="job-what"><strong>{jobText(job)}</strong><span>{REGION_INFO[job.region].name}</span></span>
                <span className="job-pay">{job.reward} cr<small>{taken ? 'Taken' : 'Take it'}</small></span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
