// The radio on Perch: what the crew say between runs. The list is in story order, and the first
// one that applies and has not been heard is next.
import { actOf } from '../game/regions'
import type { Meta } from '../game/types'
import type { Exchange, Line, Speaker } from './types'

interface Entry extends Exchange {
  when: (meta: Meta, heard: (id: string) => boolean) => boolean
  /** Carries the plot, so it may follow another exchange in the same visit. The rest wait for the next one. */
  now?: boolean
}

const L = (who: Speaker) => (text: string): Line => ({ who, text })
const marit = L('marit'), bo = L('bo'), noor = L('noor'), mars = L('mars')

const deaths = (m: Meta) => m.runs - m.escapes
/** Good from one act until the end of another, so an old save does not replay the whole past. */
const during = (m: Meta, from: number, to = from) => actOf(m) >= from && actOf(m) <= to

export const EXCHANGES: Entry[] = [
  // Act 1
  {
    id: 'first-run', when: (m) => m.runs === 0, now: true,
    lines: [
      bo('That\'s Kettle, in the cradle. It\'s a good rover. Please bring most of it back.'),
      marit('You get a few minutes before the hull goes. Don\'t spend all of them.'),
      noor('I want rocks. Any rocks. I\'ve been looking at clouds for a month.'),
      marit('Out, drill, back to the lander. That\'s the whole job.'),
    ],
  },
  {
    id: 'empty-rack', when: (m) => during(m, 1) && m.escapes > 0 && m.seen.length === 0,
    lines: [
      noor('The rack\'s empty.'),
      bo('Kettle came home, though.'),
      noor('I can\'t put Kettle under a microscope.'),
      bo('You\'ve never asked.'),
    ],
  },
  {
    id: 'first-home', when: (m) => m.escapes > 0 && m.signalsFound === 0 && during(m, 1),
    lines: [
      bo('It\'s got a new dent. I\'m naming that one after you.'),
      noor('There\'s a noise on the drill microphone. Tick. Then nothing for ages. Then tick.'),
      marit('That\'ll be the lander cooling down.'),
      noor('At four hundred and sixty degrees?'),
    ],
  },
  {
    id: 'first-death', when: (m) => deaths(m) > 0 && during(m, 1, 2),
    lines: [
      noor('So that was Kettle.'),
      bo('That was a Kettle. I print the frame and paint the name on. Same brush every time.'),
      marit('Nobody was hurt. It\'s why we send a rover. Go again when you\'re ready.'),
    ],
  },
  {
    id: 'signal-1', now: true, when: (m) => during(m, 1) && m.signalsFound >= 1,
    lines: [
      noor('It\'s been on my bench all night and it\'s still cold. The bench is getting cold.'),
      bo('Could it go on somebody else\'s bench?'),
      noor('It ticks every eleven seconds, more or less.'),
      marit('Eleven point two.'),
      noor('You\'ve been timing it?'),
    ],
  },
  {
    id: 'signal-2', now: true, when: (m) => during(m, 1) && m.signalsFound >= 2,
    lines: [
      noor('The new one answers the old one. Half a beat behind.'),
      bo('Like an echo.'),
      noor('An echo doesn\'t wait its turn.'),
      marit('Keep them at opposite ends of the lab, please.'),
      bo('She said please. I don\'t like that.'),
    ],
  },
  {
    id: 'signal-3', now: true, when: (m) => during(m, 2) && m.recordersFound === 0,
    lines: [
      bo('It\'s quiet in the lab. Does anybody else hate that?'),
      noor('They stopped on the same second. So did the thing at Jupiter. It\'s just sitting there.'),
      bo('Sitting there doing what?'),
      noor('If I had to guess? Listening.'),
      marit('Don\'t guess. Go to bed.'),
    ],
  },
  // Act 2
  {
    id: 'dunes-open', now: true, when: (m) => during(m, 2) && m.recordersFound === 0,
    lines: [
      noor('The ticking\'s back. It isn\'t ours. It\'s coming from the Ash Dunes.'),
      bo('There\'s nothing in the Ash Dunes.'),
      marit('Lantern is in the Ash Dunes.'),
      bo('Lantern burned up. We did it at school.'),
      marit('It came down in one piece. Its rovers had recorders. Find those.'),
    ],
  },
  {
    id: 'recorder-1', now: true, when: (m) => during(m, 2) && m.recordersFound >= 1,
    lines: [
      bo('That was Hanne Voss. I learned balloons from her book. I\'d never heard her talk.'),
      noor('They had one on a desk. Eleven years ago, and nobody told us.'),
      bo('She says four of them. A station that size takes five.'),
      marit('Four is right.'),
    ],
  },
  {
    id: 'recorder-2', now: true, when: (m) => during(m, 2) && m.recordersFound >= 2,
    lines: [
      noor('Every one that gets lifted makes the next count shorter.'),
      bo('How many have we lifted?'),
      noor('Three.'),
      bo('I was hoping you\'d round down.'),
    ],
  },
  {
    id: 'roster', when: (m, heard) => during(m, 2, 3) && m.keystonesFound === 0 && heard('recorder-2'),
    lines: [
      bo('I looked up Lantern\'s crew. I wanted to write to the engineer\'s family.'),
      bo('There are five names. One\'s crossed out, two weeks before the end.'),
      noor('Whose?'),
      bo('M. Sand.'),
      marit('This channel is open, Bo.'),
    ],
  },
  {
    id: 'recorder-3', now: true, when: (m) => during(m, 3) && m.keystonesFound === 0,
    lines: [
      bo('She was steering. All the way down, she was steering.'),
      noor('It bought eleven years. Then we turned up with a drill.'),
      bo('We didn\'t know.'),
      noor('One of us did.'),
    ],
  },
  {
    id: 'marit-tells', now: true, when: (m) => during(m, 3) && m.keystonesFound === 0,
    lines: [
      marit('I broke my wrist carrying that thing in from the airlock. They sent me home. Two weeks later there was no Lantern.'),
      marit('I took this post to make sure nobody dug.'),
      bo('We dug.'),
      marit('Lantern never found any in the plains. I thought you\'d be safe there. Then you brought one up, and I wanted to be wrong.'),
      noor('How long were you planning to want that?'),
    ],
  },
  // Act 3
  {
    id: 'highlands-open', now: true, when: (m) => during(m, 3) && m.keystonesFound === 0,
    lines: [
      noor('The Frost Highlands are ticking now. I\'ve got samples from up there that need a word with somebody.'),
      bo('Noor, tell Marit the new springs are in.'),
      marit('I can hear you, Bo.'),
      bo('Tell her I know.'),
    ],
  },
  {
    id: 'keystone-1', now: true, when: (m) => during(m, 3) && m.keystonesFound >= 1,
    lines: [
      noor('I keep saying somebody made it. Nobody made it. It grew.'),
      bo('Like a potato.'),
      noor('Like a shell.'),
      bo('I\'ve been tapping them with a spanner.'),
    ],
  },
  {
    id: 'shoreline', when: (m, heard) => during(m, 3, 4) && heard('keystone-1'),
    lines: [
      noor('Zircons that need water to form. Ripples in the rock. All of it at one height, right round the mountains.'),
      marit('A shoreline.'),
      bo('So the plains, where we\'ve been landing...'),
      noor('Two kilometres down. Kettle\'s been driving on the seabed.'),
    ],
  },
  {
    id: 'plates', when: (m, heard) => during(m, 3) && heard('marit-tells') && heard('highlands-open'),
    lines: [
      noor('Bo laid three places for dinner.'),
      bo('I miscounted.'),
      marit('It\'s all right. I ate at my desk.'),
      noor('It isn\'t all right. And it was your turn to wash up.'),
    ],
  },
  {
    id: 'keystone-2', now: true, when: (m) => during(m, 3) && m.keystonesFound >= 2,
    lines: [
      bo('The last ring. Just the one of them, doing all that.'),
      noor('The others had left. The water must have been nearly too hot to stand.'),
      bo('Did it finish?'),
      noor('It finished. It\'s the neatest one.'),
    ],
  },
  {
    id: 'truce', when: (m, heard) => during(m, 3, 4) && heard('keystone-2'),
    lines: [
      bo('Marit. What was Lantern\'s engineer like?'),
      marit('Sunil. He labelled everything. He labelled the label machine.'),
      bo('I\'d have liked him.'),
      marit('He\'d have had Kettle in pieces the first night.'),
      bo('There\'s a plate out for you. If you\'re done at your desk.'),
    ],
  },
  {
    id: 'keystone-3', now: true, when: (m) => during(m, 4),
    lines: [
      noor('It was never a warning. It\'s asking them at home if the sea\'s back.'),
      marit('Then there are three honest things to do. Say yes. Say no. Or turn off the light.'),
      bo('What if we leave it?'),
      marit('That\'s what everybody else did.'),
    ],
  },
  // Act 4
  {
    id: 'rift-open', now: true, when: (m) => during(m, 4),
    lines: [
      bo('The keystones have turned round. By themselves. I was in the room and I\'d like that written down.'),
      noor('They\'re all pointing at the bottom of the Rift. Something\'s still lit down there.'),
      marit('It\'s the hottest ground on the map. Pack for it.'),
    ],
  },
  {
    id: 'rift-night', now: true, when: (m) => during(m, 4),
    lines: [
      bo('I can\'t sleep. I\'ve greased everything twice.'),
      noor('If we tell them to come, they\'ll come. All of them. Here.'),
      bo('And if we put it out, that\'s it. Nobody\'s asking any more.'),
      marit('Hanne decided for everybody. I\'ve been angry with her for eleven years.'),
      marit('So I won\'t tell you what I think. You\'re the one who\'ll be standing there.'),
    ],
  },
  {
    id: 'rift-again', when: (m, heard) => during(m, 4) && heard('chapter-rift'),
    lines: [
      noor('It\'s closed itself up again. Still lit.'),
      bo('So it isn\'t cross.'),
      marit('Take as long as you like up here. Not down there.'),
    ],
  },
  // After
  {
    id: 'answer-1', now: true, when: (m) => m.ending === 'answer',
    lines: [
      noor('They\'ve left Jupiter. The storms have closed up behind them.'),
      bo('How long have we got?'),
      noor('Four years, if they don\'t hurry.'),
      marit('Then we have four years of work to do. Rocks, please.'),
    ],
  },
  {
    id: 'silence-1', now: true, when: (m) => m.ending === 'silence',
    lines: [
      noor('They\'re going round with the storms again. Same as before.'),
      bo('All of them?'),
      noor('One\'s stopped at the edge. It\'s facing us.'),
      marit('Leave a dish on it.'),
      bo('What for?'),
    ],
  },
  // Incidents, for visits with nothing bigger to say.
  {
    id: 'first-curio', when: (m) => m.curios.length > 0 && m.curios.length < 8,
    lines: [
      noor('That isn\'t a rock.'),
      bo('Can we keep it?'),
      noor('It\'s going on the shelf by the window. If it\'s odd and it\'s loose, bring it up.'),
    ],
  },
  {
    id: 'first-maxed', when: (m) => Object.values(m.upgrades).some((level) => level >= 3),
    lines: [
      bo('That\'s as good as I can make it. I went down last night just to look at it.'),
      noor('Are you crying?'),
      bo('It\'s the sealant.'),
    ],
  },
  {
    id: 'fifth-death', when: (m) => deaths(m) >= 5,
    lines: [
      bo('That\'s five. I\'m on my second tin of paint.'),
      marit('What do the logs say?'),
      bo('Same thing every time. One more sample, then home.'),
      marit('Try it the other way round.'),
    ],
  },
  {
    id: 'ten-runs', when: (m) => m.runs >= 10,
    lines: [
      marit('That\'s ten.'),
      bo('Ten what?'),
      marit('Descents. Most drivers ask to go home after six.'),
      noor('Was anybody going to tell our driver that?'),
    ],
  },
  {
    id: 'full-shelf', when: (m) => m.curios.length >= 16,
    lines: [
      noor('The shelf\'s full.'),
      bo('I can build another shelf.'),
      marit('No. That\'s everybody.'),
    ],
  },
  {
    id: 'answer-2', when: (m, heard) => m.ending === 'answer' && heard('answer-1'),
    lines: [
      bo('What do they eat?'),
      noor('I don\'t know.'),
      bo('I\'m only asking because we live in a balloon.'),
      marit('Earth wants to know who authorised it. I gave them my name.'),
    ],
  },
  {
    id: 'silence-2', when: (m, heard) => m.ending === 'silence' && heard('silence-1'),
    lines: [
      bo('I keep listening for the tick.'),
      noor('I counted to eleven in the shower.'),
      marit('We told them the truth. The sea isn\'t back.'),
      noor('We didn\'t tell them anything. We turned off the light.'),
      marit('Yes.'),
    ],
  },
  {
    id: 'mars', when: (_, heard) => heard('answer-2') || heard('silence-2'),
    lines: [
      mars('Perch, this is Mars relay. No need to answer tonight.'),
      mars('One of our helicopters has photographed something in a dune. It\'s smooth and round and half buried. Our geologist says it isn\'t a rock.'),
      mars('We thought the microphone had a fault. It\'s ticking.'),
      marit('Ask them how many seconds.'),
    ],
  },
]

/** The most important exchange not yet in meta.heard, or null. Marking it heard is the caller's job.
 *  With `following`, only what is worth hearing straight after another one; the rest wait for the next visit. */
export function nextExchange(meta: Meta, following = false): Exchange | null {
  const heard = (id: string) => meta.heard.includes(id)
  const found = EXCHANGES.find((e) => !heard(e.id) && (!following || e.now) && e.when(meta, heard))
  return found ? { id: found.id, lines: found.lines } : null
}

/** The last exchange heard, for a quiet visit. */
export function lastHeard(meta: Meta): Exchange | null {
  const id = [...meta.heard].reverse().find((h) => EXCHANGES.some((e) => e.id === h))
  const found = EXCHANGES.find((e) => e.id === id)
  return found ? { id: found.id, lines: found.lines } : null
}
