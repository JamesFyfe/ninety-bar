// Plays the real game in Chrome, in real time, with real key events. Needs the dev server.
// Usage: node scripts/playthrough.mjs win|lose     (screenshots land in .shots/play-<mode>-*.png)
//   win:  brake, land, drill two near samples, repair what breaks, drive home, launch, buy an upgrade
//   lose: never brakes, then sits still with a nearly dead hull
import { chromium } from 'playwright'

const mode = process.argv[2] ?? 'win'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const problems = []
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
await page.goto(process.env.URL ?? 'http://localhost:5317')
await page.waitForFunction(() => window.__nb)
await page.waitForTimeout(1500)
const shot = (name) => page.screenshot({ path: `.shots/play-${mode}-${name}.png` })
await shot('0-title')

await page.keyboard.press('Enter')
await page.waitForFunction(() => window.__nb.useApp.getState().screen === 'playing')

await page.evaluate((mode) => {
  const { live, useApp } = window.__nb
  const down = new Set()
  const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }))
  const hold = (code, on) => {
    if (on === down.has(code)) return
    on ? down.add(code) : down.delete(code)
    send(on ? 'keydown' : 'keyup', code)
  }
  const tap = (code) => { hold(code, false); send('keydown', code); send('keyup', code) }
  const stats = (window.__play = { frames: [], log: [], broke: 0, repaired: 0 })
  let wait = 0, last = performance.now(), brokenBefore = 0, lastPhase = ''

  const tick = (now) => {
    const dt = now - last
    last = now
    const s = live.run
    if (useApp.getState().screen !== 'playing') { for (const c of [...down]) hold(c, false); return }
    stats.frames.push(dt)
    wait -= dt / 1000
    if (s.phase !== lastPhase) {
      stats.log.push(`${s.phase} hull ${s.hull.toFixed(0)} heat ${s.heat.toFixed(0)}`)
      if (s.phase === 'surface') wait = 0.6
      lastPhase = s.phase
    }
    const broken = Object.values(s.parts).filter((p) => p.broken).length
    if (broken > brokenBefore) stats.broke += broken - brokenBefore
    if (broken < brokenBefore) { stats.repaired += brokenBefore - broken; wait = 0.4 }
    brokenBefore = broken

    if (mode === 'lose') {
      if (s.phase === 'surface') s.hull = Math.min(s.hull, 5)
    } else if (s.phase === 'descent') {
      hold('Space', s.craft.altitude < 62)
      hold('KeyA', s.craft.x > 2); hold('KeyD', s.craft.x < -2)
      hold('KeyW', s.craft.z > 2); hold('KeyS', s.craft.z < -2)
    } else if (s.phase === 'surface') {
      const r = s.rover
      const target = s.cargo.length < 2
        ? s.deposits.filter((d) => !d.taken && d.kind === 'basalt')
          .sort((a, b) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z))[0]
        : null
      let act = false, w = false, back = false, left = false, right = false
      if (s.repair) {
        const { needle, zoneStart, zoneEnd } = s.repair
        if (wait <= 0 && needle > zoneStart + 0.05 && needle < zoneEnd - 0.05) { tap('Space'); wait = 0.3 }
      } else if (broken) {
        if (Math.abs(r.speed) > 1) { w = r.speed < 0; back = r.speed > 0 } else if (wait <= 0) { tap('KeyR'); wait = 0.4 }
      } else if (wait <= 0) {
        const to = target ?? { x: 0, z: 0 }
        const d = Math.hypot(to.x - r.x, to.z - r.z)
        if (target ? d < 2.6 : s.nearLander) act = true
        else {
          let turn = Math.atan2(to.x - r.x, -(to.z - r.z)) - r.heading
          turn = Math.atan2(Math.sin(turn), Math.cos(turn))
          left = turn < -0.08; right = turn > 0.08
          w = Math.abs(turn) < 1 && (d > 9 || r.speed < 3)
        }
      }
      hold('KeyW', w); hold('KeyS', back); hold('KeyA', left); hold('KeyD', right); hold('Space', act)
    } else for (const c of [...down]) hold(c, false)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}, mode)

const until = async (name, fn) => {
  try {
    await page.waitForFunction(fn, null, { timeout: 100000 })
    await shot(name)
  } catch { problems.push(`never reached: ${name}`) }
}
const phase = (p) => `window.__nb.live.run.phase === '${p}'`
if (mode === 'win') {
  await until('1-brake', 'window.__nb.live.run.craft.altitude < 40')
  await until('2-landed', `${phase('surface')} && window.__nb.live.run.surfaceTime > 1`)
  await until('3-approach', 'window.__nb.live.run.rover.speed > 5')
  await until('4-drill', 'window.__nb.live.run.rover.drilling')
  await until('5-ascent', `${phase('ascent')} && window.__nb.live.run.phaseTime > 2.5`)
} else {
  await until('1-landed', `${phase('surface')} && window.__nb.live.run.surfaceTime > 1`)
  await until('2-lost', `${phase('lost')} && window.__nb.live.run.phaseTime > 1.2`)
}
await until('6-results', "window.__nb.useApp.getState().screen === 'results'")

const report = await page.evaluate(() => {
  const { frames, log, broke, repaired } = window.__play
  const f = frames.slice(5).sort((a, b) => a - b)
  const { result, meta } = window.__nb.useApp.getState()
  return {
    log, broke, repaired, result, credits: meta.credits,
    frameMs: { median: +f[f.length >> 1].toFixed(1), p95: +f[Math.floor(f.length * 0.95)].toFixed(1), max: +f.at(-1).toFixed(1) },
  }
})
if (mode === 'win' && report.result?.escaped) {
  await page.getByRole('button', { name: 'Workshop' }).click()
  const fit = page.getByRole('button', { name: /^Fit for/ })
  if (await fit.count()) {
    await fit.first().click()
    report.upgrades = await page.evaluate(() => window.__nb.useApp.getState().meta.upgrades)
    await page.reload()
    await page.waitForFunction(() => window.__nb)
    report.savedAfterReload = await page.evaluate(() => window.__nb.useApp.getState().meta.upgrades)
  }
}
console.log(mode, JSON.stringify(report, null, 1))
console.log('problems:', problems.length ? [...new Set(problems)] : 'none')
await browser.close()
const ok = report.result && report.result.escaped === (mode === 'win') && !problems.some((p) => !p.startsWith('warning'))
process.exit(ok ? 0 : 1)
