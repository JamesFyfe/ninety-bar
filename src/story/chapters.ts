// The pieces of the story that finds open. Recorders are Voss speaking; the rest is the station's log.
import { storyFoundIn } from '../game/regions'
import type { Ending, Meta, RunResult, StoryKind } from '../game/types'
import type { Chapter } from './types'

const FINDS: Record<StoryKind, Chapter[]> = {
  signal: [
    {
      id: 'signal-1', act: 1, title: 'Something ticking',
      lines: [
        'Under the crust there is a casing about the size of a bucket. The ground around it would melt lead. The casing is cold.',
        'It clicks roughly once every eleven seconds. Slowed down, the gaps are uneven. Noor thinks it is counting.',
        'There are no tool marks on it. There is no lid.',
      ],
    },
    {
      id: 'signal-2', act: 1, title: 'Half a beat behind',
      lines: [
        'The same casing and the same click, half a beat behind the first. Put them in one room and they fall into step.',
        'The rock around this one set seven hundred million years ago. The casing was there before the rock.',
        'Draw a line through both and it leaves the ground at a low angle. It does not come back down.',
      ],
    },
    {
      id: 'signal-3', act: 1, title: 'The bearing',
      lines: [
        'Three make a bearing. It runs out past Earth, past Mars, through the belt, and ends at Jupiter.',
        'Every dish that could turn has turned. Under the clouds, something wider than a world is going round with the storms. At 03:12, station time, it stops.',
        'At 03:12 the three signals stop too. They had been counting down.',
        'Whoever they were counting for, it was not us.',
      ],
    },
  ],
  recorder: [
    {
      id: 'recorder-1', act: 2, title: 'Day 228',
      lines: [
        '“Lantern, day two hundred and twenty-eight. Hanne Voss. There are four of us now.',
        'The thing Piet\'s rover dug up is still ticking. It has already broken one wrist. I asked for it to be put somewhere safe, so it is on my desk.',
        'It is cold and it is very patient. Odile says it is the best thing she has ever seen. I would like it on record that I do not like it.”',
      ],
    },
    {
      id: 'recorder-2', act: 2, title: 'Day 234',
      lines: [
        '“Day two hundred and thirty-four. We timed the count before we lifted it, and again after. It is shorter. Sunil has checked four times. He was hoping it was the clock.',
        'We put it back in its hole. The count did not get longer again.',
        'Odile has the big dish on Jupiter, where it points. Something there has begun to turn round. It is taking its time. It is very large.',
        'Nobody is to lift another one.”',
      ],
    },
    {
      id: 'recorder-3', act: 2, title: 'Day 241',
      lines: [
        '“Day two hundred and forty-one. They go quiet under metal. Park a rover on one and it slows down. A station would stop it. We have one station.',
        'I offered the others the relief flight. Odile asked me what was for dinner. So that is four.',
        'We let go of the balloon at six. Sunil says it will be a good landing, considering. If you can hear this, please don\'t dig.”',
        'It was quiet for eleven years. Then Kettle drilled out the first signal.',
      ],
    },
  ],
  keystone: [
    {
      id: 'keystone-1', act: 3, title: 'Rings',
      lines: [
        'Cut across, the keystone has rings. Thin for the cold season, thick for the warm one.',
        'Nobody built it. Something alive put it down a layer at a time, the way a snail makes a shell.',
        'The three signals have rings too. We had been looking for screws.',
      ],
    },
    {
      id: 'keystone-2', act: 3, title: 'Thinner each year',
      lines: [
        'Every ring holds a trace of the water it grew in. The first grew in a cool sea. Each one after that grew in a warmer one.',
        'The early rings are the work of hundreds. Later it is dozens. They were leaving, a few each season, for the only place deep and heavy enough to hold them.',
        'The last ring was made by one.',
      ],
    },
    {
      id: 'keystone-3', act: 3, title: 'The gap at the end',
      lines: [
        'After every count there is a gap, always the same length. We had been trimming it off the recordings.',
        'It is there for somebody at home to say something. The light would pass it on to Jupiter, to the ones who left.',
        'Nobody has filled it for seven hundred million years. All this time they have only been asking if they can come home.',
      ],
    },
  ],
}

const RIFT: Chapter = {
  id: 'rift', act: 4, title: 'The first light',
  lines: [
    'The walls of the Rift are full of casings. They stand in rows, as high as the lamp reaches. All of them are dark.',
    'This is where they left from. Each of them put a light in the wall on the way out, and since then the lights have gone out one at a time.',
    'At the far end there is one still going. It is the oldest. It has been doing the asking for all of them.',
  ],
}

const ENDINGS: Record<Ending, Chapter> = {
  answer: {
    id: 'ending-answer', act: 4, title: 'Come to the clouds',
    lines: [
      'You tell it the truth first. The sea is gone. The ground would kill them. Then you tell it about the clouds, where the air is kind, and the small white station that hangs there.',
      'At Jupiter they rise, one after another, up through storms that have covered them since before there were trees.',
      'It might be the biggest mistake anybody ever made. Bo has hung a lamp on the outside of Perch.',
    ],
  },
  silence: {
    id: 'ending-silence', act: 4, title: 'The light out',
    lines: [
      'It does not need breaking. You cover it, and it slows, and you stay until it is dark. The last count stops partway.',
      'At Jupiter they hold still for almost an hour. Then they go back to circling the storms. They can stop waiting.',
      'All except one. It is still facing this way.',
    ],
  },
}

/** Results marks this in `meta.heard` once the first look at the Rift has been shown. */
export const RIFT_SEEN = 'chapter-rift'

/** The chapter a finished run opened, if it brought a story find home or ended the story. */
export function chapterFor(result: RunResult, meta: Meta): Chapter | null {
  if (result.ending) return ENDINGS[result.ending]
  if (result.storyFound) return FINDS[result.storyFound][storyFoundIn(meta, result.region) - 1] ?? null
  if (result.region === 'rift' && !meta.ending && !meta.heard.includes(RIFT_SEEN)) return RIFT
  return null
}

/** Every chapter opened so far, oldest first, for the log. */
export function chaptersFound(meta: Meta): Chapter[] {
  return [
    ...FINDS.signal.slice(0, meta.signalsFound),
    ...FINDS.recorder.slice(0, meta.recordersFound),
    ...FINDS.keystone.slice(0, meta.keystonesFound),
    ...(meta.ending || meta.heard.includes(RIFT_SEEN) ? [RIFT] : []),
    ...(meta.ending ? [ENDINGS[meta.ending]] : []),
  ]
}

export const ALL_CHAPTERS: Chapter[] = [...Object.values(FINDS).flat(), RIFT, ...Object.values(ENDINGS)]
