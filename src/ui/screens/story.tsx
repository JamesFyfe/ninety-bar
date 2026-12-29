// What the signals say. One piece per recovery, the last one ends the story.
export const STORY: { title: string; lines: string[] }[] = [
  {
    title: 'The first signal',
    lines: [
      'It is not a rock. Under the crust there is a casing, and the casing is cold.',
      'It clicks once every eleven seconds. Slowed down, the clicks are uneven. The lab thinks it is counting.',
    ],
  },
  {
    title: 'The second signal',
    lines: [
      'Same casing, same clicks, half a beat behind the first. They are listening for each other.',
      'It was buried when Venus still had seas. Draw a line through both and it leaves the ground. It does not come back down.',
    ],
  },
  {
    title: 'The third signal',
    lines: [
      'Three signals make a bearing. It runs out past Earth, past Mars, through the belt, and stops at Jupiter.',
      'Every dish we have turned to look. Under the clouds, something wider than our world is moving. It was going round with the storms. Now it is not.',
      'That night all three signals stopped counting. They had been counting down.',
    ],
  },
]

/** The bearing drawn so far: marks on Venus, then a line, then where the line ends. */
export function Bearing({ found }: { found: number }) {
  return (
    <svg className="bearing" viewBox="0 0 520 170" role="img"
      aria-label={found >= 3 ? 'Three marks on Venus form a line that ends at Jupiter' : found === 2 ? 'Two marks on Venus joined by a line' : 'One mark on Venus'}>
      <path className="b-venus" d="M0 96a92 92 0 0 1 128 74H0Z" />
      {[210, 262, 330].map((r) => <path key={r} className="b-orbit" d={`M${r} 0Q${r + 34} 85 ${r} 170`} />)}
      {found >= 2 && <path className={`b-line ${found >= 3 ? 'full' : ''}`} d={found >= 3 ? 'M34 138 424 62' : 'M34 138 178 110'} />}
      {found >= 3 && (
        <g className="b-jupiter">
          <circle cx="462" cy="55" r="47" />
          <path d="M418 40q44 9 88 0M415 56q47 9 94 0M420 74q42 8 84 0" />
          <ellipse className="b-thing" cx="452" cy="65" rx="21" ry="6.500" />
        </g>
      )}
      {[[34, 138], [66, 131.800], [98, 125.500]].slice(0, found).map(([x, y]) => <circle key={x} className="b-mark" cx={x} cy={y} r="5" />)}
    </svg>
  )
}
