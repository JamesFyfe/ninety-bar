// Plays the real game in Chrome with real key events, from the title to the results and back to Perch.
// The judgement comes from src/game/bot.ts; everything it decides goes through the keyboard.
// Usage: node scripts/playthrough.mjs <plains|dunes|highlands|rift|lose> [level 0-3] [answer|silence]
// Needs the dev server. Screenshots land in .shots/play-<mode>-*.png. Runs at twice normal speed.
import { chromium } from 'playwright'

const [mode = 'plains', levelArg = '3', answer = 'answer'] = process.argv.slice(2)
const region = mode === 'lose' ? 'plains' : mode
const level = mode === 'lose' ? 0 : Number(levelArg)
const act = ['plains', 'dunes', 'highlands', 'rift'].indexOf(region)
const tag = region === 'rift' ? `${mode}-${answer}` : mode

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const problems = []
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text().slice(0, 200)}`) })
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
await page.goto(process.env.URL ?? 'http://localhost:5317')
await page.waitForFunction(() => window.__nb)

// Progress as it would stand on reaching this region
await page.evaluate(([act, level]) => {
  window.__nb.useApp.getState().updateMeta((m) => ({
    ...m,
    upgrades: Object.fromEntries(Object.keys(m.upgrades).map((id) => [id, level])),
    signalsFound: act > 0 ? 3 : 0, recordersFound: act > 1 ? 3 : 0, keystonesFound: act > 2 ? 3 : 0,
    tools: level ? ['foam', 'jets'] : [], loadout: level ? ['foam', 'jets'] : [], runs: act * 6, escapes: act * 5,
  }))
}, [act, level])
await page.waitForTimeout(1500)
const shot = (name) => page.screenshot({ path: `.shots/play-${tag}-${name}.png` })
const screen = () => page.evaluate(() => window.__nb.useApp.getState().screen)

await page.keyboard.press('Enter')
await page.waitForFunction(() => window.__nb.useApp.getState().screen === 'station')
await page.waitForTimeout(700)
await shot('0-station')
await page.evaluate((region) => window.__nb.useApp.getState().setSetup({ region }), region)
await page.keyboard.press('g')
await page.waitForFunction(() => window.__nb.useApp.getState().screen === 'playing', null, { timeout: 8000 })

await page.evaluate(async ([mode, region, answer]) => {
  const { makePlayer } = await import('/src/game/bot.ts')
  const { storyPlan } = await import('/src/game/campaign.ts')
  const { live, useApp, onGameEvent, dev } = window.__nb
  dev.speed = 2
  const plan = { ...storyPlan(region), heart: region === 'rift' ? answer : undefined, brakes: mode !== 'lose' }
  const player = makePlayer(live.run, plan, 7)
  const seen = (window.__play = { frames: [], events: {}, repairs: [], radio: [], phases: [] })

  const down = new Set()
  const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }))
  const hold = (code, on) => {
    if (on === down.has(code)) return
    on ? down.add(code) : down.delete(code)
    send(on ? 'keydown' : 'keyup', code)
  }
  const tap = (code) => { hold(code, false); send('keydown', code); send('keyup', code) }
  // Part throttle becomes a stutter of the key, as a person would do it
  const duty = { t: 0, s: 0 }
  const axis = (name, v, plus, minus) => {
    duty[name] += Math.abs(v)
    const on = duty[name] >= 1 || Math.abs(v) > 0.95
    if (on) duty[name] = Math.max(0, duty[name] - 1)
    hold(plus, on && v > 0); hold(minus, on && v < 0)
  }
  onGameEvent((e) => { seen.events[e.type] = (seen.events[e.type] ?? 0) + 1; player.react(e) })

  let last = performance.now(), choosing = 0
  const tick = (now) => {
    seen.frames.push(now - last); last = now
    const s = live.run
    if (useApp.getState().screen !== 'playing') { for (const c of [...down]) hold(c, false); return }
    if (seen.phases.at(-1)?.phase !== s.phase) seen.phases.push({ phase: s.phase, hull: Math.round(s.hull), heat: Math.round(s.heat) })
    if (s.repair && !seen.repairs.includes(s.repair.kind)) seen.repairs.push(s.repair.kind)
    const line = document.querySelector('.radio')?.textContent
    if (line && seen.radio.at(-1) !== line) seen.radio.push(line)
    if (mode === 'lose' && s.phase === 'surface') s.hull = Math.min(s.hull, 6)

    // One decision per simulation step, two steps a frame
    const a = player.decide(), b = player.decide()
    if (mode === 'lose' && s.phase === 'surface') {
      for (const c of [...down]) hold(c, false) // sits there and takes it
    } else if (s.heart?.stage === 'waiting' && s.nearHeart) {
      // The question is on screen: read it, lean to a side, hold until it takes
      for (const c of ['KeyW', 'KeyS']) hold(c, false)
      choosing += 1
      hold(answer === 'answer' ? 'KeyA' : 'KeyD', choosing > 60 && choosing < 75)
      hold('Space', choosing > 85)
    } else {
      if (choosing) { choosing = 0; for (const c of [...down]) hold(c, false) }
      axis('t', b.throttle, 'KeyW', 'KeyS')
      axis('s', b.steer, 'KeyD', 'KeyA')
      if (a.repairStrike || b.repairStrike) tap('Space')
      else hold('Space', b.action)
      if (a.repairToggle || b.repairToggle) tap('KeyR')
      const dir = a.repairKey ?? b.repairKey
      if (dir) tap({ up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }[dir])
      if (a.flush || b.flush) tap('KeyF')
      const tool = a.tool ?? b.tool
      if (tool !== null) tap(`Digit${tool + 1}`)
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}, [mode, region, answer])

// Pictures of the moments that matter, whenever they come
const wanted = {
  '1-brake': "r.phase === 'descent' && r.craft.altitude < 40",
  '2-drive': "r.phase === 'surface' && r.surfaceTime > 5 && Math.abs(r.rover.speed) > 4",
  '3-drill': 'r.rover.drilling',
  '4-seal': "r.repair?.part === 'seal'",
  '4-cooler': "r.repair?.part === 'cooler'",
  '4-motor': "r.repair?.part === 'motor'",
  '4-drill': "r.repair?.part === 'drill'",
  '4-antenna': "r.repair?.part === 'antenna'",
  '6-heart': "r.heart?.stage === 'waiting' && r.nearHeart",
  '7-escape': "['answer', 'silence'].includes(r.heart?.stage) && r.phase === 'surface' && r.rover.speed > 4",
  '7-turn': "['answer', 'silence'].includes(r.heart?.stage) && r.phase === 'surface' && r.rover.speed > 1",
  '7-away': "['answer', 'silence'].includes(r.heart?.stage) && r.phase === 'surface' && Math.hypot(r.rover.x - r.heart.x, r.rover.z - r.heart.z) > 9",
  '7-falling': "['answer', 'silence'].includes(r.heart?.stage) && r.phase === 'surface' && Math.hypot(r.rover.x, r.rover.z) < 70",
  '7-nearly': "['answer', 'silence'].includes(r.heart?.stage) && r.phase === 'surface' && Math.hypot(r.rover.x, r.rover.z) < 35",
  '8-ascent': "r.phase === 'ascent' && r.phaseTime > 2.5",
  '8-lost': "r.phase === 'lost' && r.phaseTime > 1",
}
const taken = []
const deadline = Date.now() + 200000
while (Date.now() < deadline && ['playing', 'paused'].includes(await screen())) {
  const now = await page.evaluate((tests) => {
    const r = window.__nb.live.run
    return Object.keys(tests).filter((k) => new Function('r', `return ${tests[k]}`)(r))
  }, wanted)
  for (const name of now) if (!taken.includes(name)) { taken.push(name); await shot(name) }
  await page.waitForTimeout(120)
}
if (await screen() !== 'results') problems.push(`never reached results, stuck on ${await screen()}`)
await page.waitForTimeout(700)
await shot('9-results')
const report = await page.evaluate(() => {
  const { frames, ...rest } = window.__play
  const f = frames.slice(10).sort((a, b) => a - b)
  const { result, meta } = window.__nb.useApp.getState()
  return {
    ...rest, result, ending: meta.ending,
    frameMs: { median: +f[f.length >> 1].toFixed(1), p95: +f[Math.floor(f.length * 0.95)].toFixed(1), max: +f.at(-1).toFixed(1) },
  }
})
// And home again
await page.keyboard.press('Enter')
await page.waitForTimeout(900)
if (await screen() !== 'station') problems.push(`Enter on results led to ${await screen()}`)
await shot('10-home')
console.log(tag, `level ${level}`, JSON.stringify(report))
console.log('pictures:', taken.join(', '))
const real = [...new Set(problems)].filter((p) => !p.includes('THREE.Clock'))
console.log('problems:', real.length ? real : 'none')
await browser.close()
process.exit(real.length ? 1 : 0)
