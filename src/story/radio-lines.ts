// Everything the crew can say in your ear during a run. One line at a time, each at most once a run.
// Voss is never here: she is only ever heard on recorders.
import type { Ending, PartId, RegionId, SampleKind, ToolId } from '../game/types'
import type { Speaker } from './types'

export type Cue =
  | 'landed' | 'landedHard' | `broke:${PartId}` | 'repaired' | 'repairMiss' | `sample:${SampleKind}` | 'curio'
  | 'cargoFull' | 'dropped' | 'flush' | 'coolantLow' | `tool:${ToolId}` | 'banked' | 'gust' | 'eruption'
  | 'boltWarning' | 'boltHit' | 'quake' | 'glint' | 'glintGone' | 'jobDone' | 'jobFailed'
  | 'heatCritical' | 'hullCritical' | 'launch'
  | 'far' | 'late' | 'nearStory' | 'idle' | 'nearHeart' | 'heartOpen' | 'choice' | 'after'

export interface RadioLine {
  cue: Cue
  who: Exclude<Speaker, 'voss' | 'mars'>
  text: string
  /** 1..4, or 5 for after the ending. Left out: any time. */
  acts?: number[]
  region?: RegionId
  ending?: Ending
  /** only once this exchange has been heard on Perch */
  since?: string
  /** too light for the Rift before the choice */
  light?: true
}

type Extra = Omit<RadioLine, 'cue' | 'who' | 'text'>
const say = (who: RadioLine['who']) => (cue: Cue, text: string, extra: Extra = {}): RadioLine => ({ cue, who, text, ...extra })
const marit = say('marit'), bo = say('bo'), noor = say('noor')
const light = true as const

export const RADIO_LINES: RadioLine[] = [
  // Down
  marit('landed', 'Down. The clock\'s running.'),
  marit('landed', 'Good landing. Remember where you parked.'),
  bo('landed', 'Lovely. I\'d frame that one.', { light }),
  bo('landed', 'All four wheels on the ground. That\'s how we like them.', { light }),
  noor('landed', 'We\'re down? What does it look like? Never mind, go.', { light }),
  noor('landed', 'I can barely see your lamp. Is that all ash?', { region: 'dunes' }),
  bo('landed', 'Ash in the bearings. I\'ll be picking that out for a week.', { region: 'dunes', light }),
  noor('landed', 'See the shine on the ground? That\'s metal. It snows metal up here.', { region: 'highlands' }),
  marit('landed', 'Lower pressure up here. Watch the sky instead.', { region: 'highlands' }),
  marit('landed', 'Downhill going out. Uphill coming home. Save something for it.', { region: 'rift' }),
  bo('landed', 'Kettle\'s never been this deep. Neither have I. Off you go.', { region: 'rift' }),
  marit('landed', 'Ordinary run. I\'d forgotten we had those.', { acts: [5] }),

  marit('landedHard', 'That was hard. Fix what broke before you move.'),
  bo('landedHard', 'Ow. I felt that from up here.', { light }),
  bo('landedHard', 'It\'s fine. It\'s got a spare one of those. No, it hasn\'t.', { light }),

  // Breaking and mending
  marit('broke:seal', 'Seal\'s gone. Stop and clamp it.'),
  bo('broke:seal', 'That hiss is the outside getting in. Three bolts. Don\'t rush them.'),
  bo('broke:seal', 'Seal\'s let go. It does that when it\'s frightened.', { light }),
  marit('broke:cooler', 'You\'ve no cooling. Fix it, or flush.'),
  bo('broke:cooler', 'There\'s a bubble in the coolant line. Walk it out gently.'),
  bo('broke:cooler', 'The cooler\'s sulking. Bleed the line and it\'ll come round.', { light }),
  marit('broke:motor', 'Half speed. Work out how far home is.'),
  bo('broke:motor', 'It\'s slipped a gear. Poor thing. Three good knocks.'),
  marit('broke:drill', 'Drill\'s out. If the rack\'s good enough, come home.'),
  bo('broke:drill', 'The teeth have jumped. Read them off and put them back.'),
  marit('broke:antenna', 'Your strip\'s dark. The lander still shows.'),
  bo('broke:antenna', 'Mast\'s lost the signal. We hear you. You just can\'t see much.'),

  marit('repaired', 'Fixed. Move.'),
  bo('repaired', 'There you go, old thing.'),
  bo('repaired', 'Good hands. I\'d have sworn at it.', { light }),
  bo('repaired', 'Holding. Tell it well done.', { light }),
  noor('repaired', 'Bo\'s started breathing again.', { light }),
  bo('repairMiss', 'Never mind. That\'s only the hull.', { light }),
  marit('repairMiss', 'Slower. It\'s quicker.'),

  // Finds
  noor('sample:basalt', 'Basalt. Dull is fine. Dull pays for dinner.', { light }),
  noor('sample:basalt', 'One more for the basalt drawer. It\'s a big drawer.', { light }),
  noor('sample:glass', 'Glass. That cooled in a hurry.'),
  noor('sample:glass', 'Careful, it\'s sharper than anything Bo owns.', { light }),
  noor('sample:frost', 'Frost. That fell out of the sky, you know.'),
  noor('sample:frost', 'It\'s melting in the rack. Doesn\'t matter. I like it melted.', { light }),
  noor('sample:sulfide', 'Fool\'s gold. I\'m the fool. Bring me lots.', { light }),
  noor('sample:sulfide', 'That one smells terrible when you cut it. Good.', { light }),
  noor('sample:zircon', 'Zircon. They remember everything, those.'),
  noor('sample:zircon', 'Another one at the same height. Of course it is.', { region: 'highlands', since: 'shoreline' }),
  noor('sample:ripple', 'That\'s a ripple mark. You\'ve picked up a wave.'),
  noor('sample:ripple', 'Somebody\'s tide did that. One afternoon.'),
  marit('sample:signal', 'You have it. Now come home.'),
  bo('sample:signal', 'Rack sensor says it\'s cold. The rack sensor\'s never said that.'),
  noor('sample:signal', 'I can hear it through your microphone.'),
  marit('sample:recorder', 'That\'s one of theirs. Bring it home.'),
  bo('sample:recorder', 'It\'s still got charge. Eleven years. Good engineer.'),
  noor('sample:keystone', 'Don\'t knock it. Please don\'t knock it.'),
  marit('sample:keystone', 'That\'s worth more than the rest of the rack. Home.'),
  noor('curio', 'What\'s that? No, don\'t tell me. Bring it.', { light }),
  noor('curio', 'That isn\'t geology.'),
  bo('curio', 'Somebody\'ll have been looking for that.'),
  marit('cargoFull', 'Rack\'s full. Come home.'),
  bo('cargoFull', 'That\'s full. Kettle hasn\'t got pockets.', { light }),
  noor('cargoFull', 'Full? Drop something dull. I won\'t tell Marit.', { light }),
  noor('dropped', 'I saw that.', { light }),
  noor('dropped', 'Goodbye, rock.', { light }),
  noor('glint', 'Something\'s just opened up nearby. Fresh glass. It won\'t stay fresh.'),
  marit('glint', 'Fresh glass on the strip. Only if it\'s close.'),
  noor('glintGone', 'It\'s gone dull. It was pretty, though.', { light }),

  // Heat, hull, coolant, tools
  marit('heatCritical', 'You\'re cooking. Flush now.'),
  marit('heatCritical', 'Heat\'s critical. Nothing else matters for a minute.'),
  bo('heatCritical', 'Paint\'s coming off. That\'s heat. Do something about the heat.'),
  marit('hullCritical', 'Hull\'s nearly gone. Turn round.'),
  marit('hullCritical', 'Come home. I\'m not asking.'),
  bo('hullCritical', 'It\'s creaking. It never creaks. Come home.'),
  marit('coolantLow', 'That was your last flush.'),
  bo('coolantLow', 'Tank\'s nearly dry. After this it\'s just hot.'),
  bo('flush', 'That\'s better. I felt better, anyway.', { light }),
  marit('flush', 'Good. Now use the time.'),
  bo('tool:foam', 'Foam\'s in. It isn\'t pretty. It isn\'t meant to be.'),
  bo('tool:jets', 'Wheels are for touching the ground with. Just so you know.', { light }),
  noor('tool:flare', 'Oh, look at that. That\'s everything there is.'),
  bo('tool:anchor', 'You\'re pinned. Let it blow.'),
  marit('banked', 'Kite\'s clear. Whatever happens now, we have those.'),
  bo('banked', 'Got your parcel.', { light }),

  // The place
  marit('gust', 'Wind coming. Turn into it.'),
  bo('gust', 'Hold on to something. You\'ve no hands. Hold on anyway.', { light }),
  bo('eruption', 'That one nearly had you.'),
  marit('eruption', 'Vents. Give them room.'),
  marit('boltWarning', 'Lightning. Move.'),
  noor('boltWarning', 'It\'s picked a spot. Don\'t be on it.'),
  bo('boltHit', 'That went straight through. Check your parts.'),
  marit('boltHit', 'You were hit. Keep moving.'),
  noor('quake', 'That\'s not wind. That\'s the ground.'),
  marit('quake', 'Quake. Stay away from the vents.'),
  marit('far', 'You\'re a long way out. Count the drive back too.'),
  bo('far', 'If you break down there, I can\'t come and get you.'),
  noor('far', 'Nobody\'s ever been where you are. Nobody we know of.', { acts: [1, 2] }),
  marit('late', 'That\'s two minutes. It only gets heavier.'),
  bo('late', 'Kettle\'s starting to feel this. Finish up.'),

  // Work
  marit('jobDone', 'That\'s the job. Now get it home.'),
  bo('jobDone', 'Job done. The rest is showing off.', { light }),
  marit('jobFailed', 'Job\'s gone. The run isn\'t.'),
  marit('launch', 'Lifting. Hands off.'),
  bo('launch', 'Up you come.'),
  noor('launch', 'What did you get? No. Surprise me.', { light }),

  // Close to what you came for
  noor('nearStory', 'There. Tick. Did you hear that?', { region: 'plains' }),
  marit('nearStory', 'You\'re close to something. Be quick.', { region: 'plains' }),
  bo('nearStory', 'There\'s a rover ahead of you. It isn\'t one of mine.', { region: 'dunes' }),
  marit('nearStory', 'That\'s one of Lantern\'s. The recorder\'s in the back.', { region: 'dunes' }),
  noor('nearStory', 'Same height as the shore. It\'ll be right along here.', { region: 'highlands', since: 'shoreline' }),
  bo('nearStory', 'I\'m getting that tick through the wheels.', { region: 'highlands' }),

  // Nothing much happening
  noor('idle', 'The air down there\'s so thick the wind walks.', { acts: [1] }),
  noor('idle', 'There\'s something under the wind. Listen when you stop.', { acts: [1] }),
  bo('idle', 'Kettle likes you. It never went this well for me.', { acts: [1] }),
  bo('idle', 'I put a new washer in the left wheel. Tell me if it sings.', { acts: [1, 2] }),
  marit('idle', 'If you hear ticking, tell me. Not everyone. Me.', { acts: [1], since: 'signal-1' }),
  noor('idle', 'It ticks faster than ours did. I\'m not imagining it.', { acts: [2] }),
  bo('idle', 'Lantern used better bolts than we do. I\'ve looked it up.', { acts: [2] }),
  marit('idle', 'They\'d have landed about where you did.', { acts: [2] }),
  noor('idle', 'Everyone\'s being very polite up here today. I hate it.', { acts: [2, 3], since: 'roster' }),
  bo('idle', 'If you need Marit, ask Marit. I\'m only the engineer.', { acts: [2, 3], since: 'roster' }),
  noor('idle', 'Everything lower than you was water. All of it.', { acts: [3], region: 'highlands', since: 'shoreline' }),
  noor('idle', 'You\'re on a beach. Sorry. I keep thinking it.', { acts: [3], region: 'highlands', since: 'shoreline' }),
  bo('idle', 'What do you think it sounded like? The sea. This one.', { acts: [3, 4], since: 'shoreline' }),
  marit('idle', 'Hanne would have liked it up there.', { acts: [3], region: 'highlands' }),
  bo('idle', 'Marit fixed the kitchen tap. Didn\'t say anything. Just fixed it.', { acts: [3], since: 'plates' }),
  noor('idle', 'Look at the walls.', { acts: [4], region: 'rift' }),
  bo('idle', 'I haven\'t got a joke. I\'m just here.', { acts: [4], region: 'rift' }),
  marit('idle', 'We\'ll keep the channel clear.', { acts: [4], region: 'rift' }),
  noor('idle', 'All those lights, and one still on.', { acts: [4], region: 'rift' }),
  noor('idle', 'I\'ve left a channel open to Jupiter. It seemed rude not to.', { acts: [5], ending: 'answer' }),
  bo('idle', 'I\'ve checked the lamp. It\'s on. I check it a lot.', { acts: [5], ending: 'answer' }),
  noor('idle', 'It\'s only wind now. I keep checking.', { acts: [5], ending: 'silence' }),
  marit('idle', 'The dish says it hasn\'t moved. Still facing us.', { acts: [5], ending: 'silence' }),
  bo('idle', 'You\'d think I\'d be let off washers, after all that.', { acts: [5] }),
  marit('idle', 'Earth has more questions. I\'ve told them you\'re out.', { acts: [5] }),

  // The heart
  noor('nearHeart', 'There it is. It\'s still lit.'),
  marit('nearHeart', 'That\'s the last one. Open it when you\'re ready.'),
  marit('heartOpen', 'Nobody up here is going to tell you what to say.'),
  noor('heartOpen', 'It\'s asking. Can you hear it?'),
  noor('choice', 'They heard you.', { ending: 'answer' }),
  noor('choice', 'It\'s out.', { ending: 'silence' }),
  marit('after', 'Come home.'),
  bo('after', 'Keep going. Don\'t look at the walls.'),
]
