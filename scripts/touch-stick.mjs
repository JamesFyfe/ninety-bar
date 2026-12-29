// Usage: node scripts/touch-stick.mjs   The thumb stick must never keep driving after the thumb has gone.
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const context = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })
const page = await context.newPage()
const cdp = await context.newCDPSession(page)
let failed = 0
const check = (name, ok, got) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(got)) }
const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
const drive = () => page.evaluate(() => ({ throttle: window.__nb.input.throttle, steer: window.__nb.input.steer, action: window.__nb.input.action }))
const still = (i) => i.throttle === 0 && i.steer === 0 && !i.action
await page.goto(process.env.URL ?? 'http://localhost:5317')
await page.waitForFunction(() => window.__nb)
const fresh = async () => {
  await page.evaluate(() => {
    const { useApp, live } = window.__nb
    useApp.getState().setScreen('station'); useApp.getState().startRun()
    Object.assign(live.run, { phase: 'surface', phaseTime: 5, surfaceTime: 5 }); live.run.craft.altitude = 0
    live.run.vents.length = 0
  })
  await page.waitForTimeout(400)
  const b = await page.locator('.stick').boundingBox()
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 1 }
}
const up = (p) => ({ ...p, y: p.y - 60 })
const push = async (p) => { await send('touchStart', [p]); await send('touchMove', [up(p)]); await page.waitForTimeout(60) }

let a = await fresh()
await push(a)
check('pushing the stick drives', (await drive()).throttle > 0.9, await drive())
await send('touchEnd', [])
check('letting go stops', still(await drive()), await drive())

// Phones sometimes never deliver the "finger lifted" events. Swallow them once.
a = await fresh()
await push(a)
await page.evaluate(() => {
  const names = ['pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel']
  const eat = (e) => e.stopImmediatePropagation()
  names.forEach((n) => window.addEventListener(n, eat, true))
  window.__spit = () => names.forEach((n) => window.removeEventListener(n, eat, true))
})
await send('touchEnd', [])
await page.evaluate(() => window.__spit())
await send('touchStart', [{ x: 200, y: 330, id: 2 }]); await send('touchEnd', [])
check('a lost lift is noticed at the next touch', still(await drive()), await drive())
await push({ ...a, id: 5 })
check('and the stick still answers', (await drive()).throttle > 0.9, await drive())
await send('touchEnd', [])
check('and stops again', still(await drive()), await drive())

// The stick goes away under the thumb.
a = await fresh()
await push(a)
await page.evaluate(() => { window.__nb.live.run.phase = 'ascent' })
await page.waitForTimeout(250)
await page.evaluate(() => { window.__nb.live.run.phase = 'surface' })
await send('touchEnd', [])
await page.waitForTimeout(250)
check('losing the stick mid-push stops', still(await drive()), await drive())

// Drive with one thumb while the other works the buttons, in any order.
a = await fresh()
const f = await page.locator('.pad[aria-label=Flush]').boundingBox()
const b = { x: f.x + 20, y: f.y + 20, id: 2 }
await push(a)
// touchEnd names the fingers that lift
await send('touchStart', [up(a), b]); await send('touchEnd', [b])
check('a button press leaves the stick alone', (await drive()).throttle > 0.9, await drive())
await send('touchStart', [up(a), b]); await send('touchEnd', [up(a)])
check('lifting the stick thumb first stops', still(await drive()), await drive())
await send('touchEnd', [])
await browser.close()
process.exit(failed ? 1 : 0)
