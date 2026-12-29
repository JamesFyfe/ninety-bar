import { useState } from 'react'
import { useApp } from '../../../runtime'
import { ACT_TITLE, chaptersFound } from '../../../story'
import { playClick } from '../../audio'
import { ChapterArt } from '../art'

const PER_ACT = { 1: 3, 2: 3, 3: 3, 4: 2 } as const

export function Log() {
  const meta = useApp((s) => s.meta)
  const chapters = chaptersFound(meta)
  const [open, setOpen] = useState(chapters.at(-1)?.id)
  const chapter = chapters.find((c) => c.id === open)
  const reached = chapters.at(-1)?.act ?? 1
  if (!chapter) return <p className="note">Nothing in the log yet. Something on the Basalt Plains is making a noise.</p>
  return (
    <div className="log">
      <nav aria-label="Chapters">
        {([1, 2, 3, 4] as const).filter((act) => act <= reached).map((act) => {
          const found = chapters.filter((c) => c.act === act)
          return (
            <section key={act}>
              <h2>{ACT_TITLE[act]}</h2>
              {found.map((c) => <button key={c.id} type="button" className="chapter-link" aria-pressed={c.id === open} onClick={() => { playClick(); setOpen(c.id) }}>{c.title}</button>)}
              {Array.from({ length: PER_ACT[act] - found.length }, (_, i) => <span key={i} className="chapter-gap" role="img" aria-label="Not found yet" />)}
            </section>
          )
        })}
      </nav>
      <article className="page chapter" key={chapter.id}>
        <h2>{chapter.title}</h2>
        <ChapterArt id={chapter.id} />
        {chapter.lines.map((l) => <p key={l}>{l}</p>)}
      </article>
    </div>
  )
}
