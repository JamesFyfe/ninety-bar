// One small drawing for each piece of the story.

/** The bearing drawn so far: marks on Venus, then a line, then where the line ends. */
function Bearing({ found }: { found: number }) {
  return (
    <svg className="art" viewBox="0 0 520 170" role="img"
      aria-label={found >= 3 ? 'Three marks on Venus form a line that ends at Jupiter' : found === 2 ? 'Two marks on Venus joined by a line' : 'One mark on Venus'}>
      <path className="a-venus" d="M0 96a92 92 0 0 1 128 74H0Z" />
      {[210, 262, 330].map((r) => <path key={r} className="a-faint" d={`M${r} 0Q${r + 34} 85 ${r} 170`} />)}
      {found >= 2 && <path className="a-dash" d={found >= 3 ? 'M34 138 424 62' : 'M34 138 178 110'} />}
      {found >= 3 && <Jupiter x={462} y={55} r={47}><ellipse className="a-thing turning" cx="452" cy="65" rx="21" ry="6.500" /></Jupiter>}
      {[[34, 138], [66, 131.800], [98, 125.500]].slice(0, found).map(([x, y]) => <circle key={x} className="a-mark" cx={x} cy={y} r="5" />)}
    </svg>
  )
}

function Jupiter({ x, y, r, children }: { x: number; y: number; r: number; children?: React.ReactNode }) {
  const band = (dy: number) => { const w = Math.sqrt(1 - dy * dy) * r; return `M${x - w} ${y + dy * r}q${w} ${r * 0.18} ${w * 2} 0` }
  return (
    <g className="a-jupiter">
      <circle cx={x} cy={y} r={r} />
      <path d={[-0.45, -0.05, 0.4].map(band).join('')} />
      {children}
    </g>
  )
}

/** A voice with a tick under it. The ticks close up from one recorder to the next, and then stop. */
function Tape({ n }: { n: number }) {
  const gap = [74, 52, 34][n - 1]
  const height = (x: number) => 5 + Math.abs(Math.sin(x * 0.043 + n) * Math.sin(x * 0.17 + n * 2)) * 40
  return (
    <svg className="art short" viewBox="0 0 520 110" role="img" aria-label="A voice on a recorder, with a tick underneath">
      <path className="a-voice" d={Array.from({ length: 64 }, (_, i) => { const x = 8 + i * 8; const h = n === 3 && x > 400 ? 1 : height(x); return `M${x} ${44 - h}V${44 + h}` }).join('')} />
      <path className="a-tick" d={Array.from({ length: 16 }, (_, i) => 12 + i * gap).filter((x) => x < (n === 3 ? 400 : 512)).map((x) => `M${x} 92v14`).join('')} />
    </svg>
  )
}

/** Growth rings, thinner toward the outside. */
function Rings({ n }: { n: number }) {
  const radii: number[] = []
  for (let r = 7, step = 11; r < 78; r += step, step = Math.max(2.4, step * 0.86)) radii.push(r)
  return (
    <svg className="art short" viewBox="0 0 520 170" role="img" aria-label="A keystone cut across, showing growth rings">
      {radii.map((r, i) => (
        <path key={r} className={`a-ring ${n === 2 && i === radii.length - 1 ? 'last' : ''}`}
          d={`M${260 - r * 1.9} 85C${260 - r * 1.9} ${85 - r * 1.25} ${260 + r * 2.2} ${85 - r * 1.1} ${260 + r * 2} 85S${260 - r * 1.8} ${85 + r * 1.2} ${260 - r * 1.9} 85Z`} />
      ))}
      {n === 3 && <><path className="a-gap" d="M424 85H520" /><circle className="a-mark" cx="260" cy="85" r="5" /></>}
    </svg>
  )
}

/** Rows of dark casings, and one that is not. */
function Wall({ lit }: { lit: boolean }) {
  return (
    <svg className="art short" viewBox="0 0 520 130" role="img" aria-label={lit ? 'Rows of dark casings in a wall, one of them lit' : 'Rows of dark casings in a wall'}>
      {Array.from({ length: 5 }, (_, row) => Array.from({ length: 21 }, (_, i) => {
        const x = 12 + i * 25 + (row % 2) * 12
        return x < 512 && <ellipse key={`${row}-${i}`} cx={x} cy={14 + row * 25} rx="8" ry="9.500" className={lit && row === 3 && i === 15 ? 'a-lit' : 'a-dark'} />
      }))}
    </svg>
  )
}

/** Jupiter, after the choice: leaving it, or all but one going round again. */
function After({ rising }: { rising: boolean }) {
  return (
    <svg className="art" viewBox="0 0 520 170" role="img" aria-label={rising ? 'Long shapes rising from Jupiter' : 'Long shapes circling Jupiter, one facing away from the rest'}>
      <Jupiter x={rising ? 400 : 260} y={rising ? 128 : 85} r={rising ? 92 : 76} />
      {rising
        ? [[300, 74, 25], [246, 92, 20], [262, 48, 21], [192, 62, 16], [140, 84, 13], [120, 44, 12], [70, 62, 9]].map(([x, y, r]) =>
          <ellipse key={x} className="a-riser" cx={x} cy={y} rx={r} ry={r * 0.3} transform={`rotate(12 ${x} ${y})`} />)
        : <>{[[222, 58], [282, 66], [240, 92], [292, 104], [236, 120]].map(([x, y]) => <ellipse key={x} className="a-thing" cx={x} cy={y} rx="17" ry="5" />)}
          <ellipse className="a-thing" cx="196" cy="92" rx="5" ry="15" /></>}
    </svg>
  )
}

export function ChapterArt({ id }: { id: string }) {
  const [kind, n] = id.split('-')
  if (kind === 'signal') return <Bearing found={Number(n)} />
  if (kind === 'recorder') return <Tape n={Number(n)} />
  if (kind === 'keystone') return <Rings n={Number(n)} />
  if (kind === 'rift') return <Wall lit />
  return <After rising={n === 'answer'} />
}
