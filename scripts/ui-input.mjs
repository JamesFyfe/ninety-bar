// Usage: node scripts/ui-input.mjs   Drives the real UI with real key, touch and focus events.
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
let failed = 0
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail)) }
const open = async (options) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...options })
  const page = await context.newPage()
  page.on('pageerror', (e) => check('no page errors', false, e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/THREE|WebGL/.test(m.text())) check('no console errors', false, m.text()) })
  await page.goto(process.env.URL ?? 'http://localhost:5317')
  await page.waitForFunction(() => window.__nb)
  await page.waitForTimeout(600)
  // Record edge inputs, which the runtime clears within a frame.
  await page.evaluate(() => {
    window.edges = []
    for (const k of ['repairToggle', 'repairStrike', 'flush', 'drop']) {
      let v = false
      Object.defineProperty(window.__nb.input, k, { get: () => v, set: (n) => { if (n && !v) window.edges.push(k); v = n } })
    }
  })
  return page
}
const get = (page, js) => page.evaluate(js)
const screen = (page) => get(page, `window.__nb.useApp.getState().screen`)
// Edges are consumed by the next sim step; a busy GPU can make that slow.
const step = (page) => page.evaluate(() => new Promise((done) => { const t = window.__nb.live.run.phaseTime; const id = setInterval(() => { if (window.__nb.live.run.phaseTime > t + 0.03) { clearInterval(id); done() } }, 10) }))
const toSurface = (page) => get(page, `(()=>{const r=window.__nb.live.run;r.phase='surface';r.craft.altitude=0;r.surfaceTime=1})()`)

async function keyboard() {
  const page = await open()
  const k = page.keyboard
  await k.press('Enter')
  check('Enter starts', await screen(page) === 'playing')
  await toSurface(page)
  await k.down('w'); await k.down('ArrowRight'); await k.down('Space')
  let i = await get(page, `({...window.__nb.input})`)
  check('held keys', i.throttle === 1 && i.steer === 1 && i.action === true, i)
  await k.up('w'); await k.up('Space')
  i = await get(page, `({...window.__nb.input})`)
  check('release keys', i.throttle === 0 && i.steer === 1 && !i.action, i)
  await k.press('f'); await k.press('q'); await k.press('r')
  await step(page)
  await k.down('f'); await step(page); await k.down('f'); await k.up('f')
  check('edges, repeats ignored', (await get(page, `window.edges.join()`)) === 'flush,drop,repairToggle,flush', await get(page, `window.edges`))
  await step(page)
  await get(page, `(()=>{const r=window.__nb.live.run;r.rover.speed=0;r.parts.seal.broken=true;window.edges=[]})()`)
  await k.press('r'); await step(page); await page.waitForTimeout(150)
  check('R opens repair', await get(page, `!!window.__nb.live.run.repair`) && await page.locator('.repair').count() === 1)
  await k.press('Space'); await step(page)
  check('Space strikes', (await get(page, `window.edges.join()`)) === 'repairToggle,repairStrike', await get(page, `window.edges`))
  await k.press('Escape')
  check('Esc pauses and clears input', await screen(page) === 'paused' && await get(page, `window.__nb.input.steer`) === 0)
  await k.press('Escape')
  check('Esc resumes', await screen(page) === 'playing')
  await k.press('p'); await k.press('Enter')
  check('P pauses, Enter resumes', await screen(page) === 'playing')
  await get(page, `window.dispatchEvent(new Event('blur'))`)
  check('blur pauses', await screen(page) === 'paused')
  await k.press('m')
  check('M mutes and is remembered', await get(page, `localStorage.getItem('ninety-bar.muted')`) === '1')
  await k.press('m')
  await k.press('ArrowDown'); await k.press('Enter')
  check('arrows reach Abandon', await page.getByText('Quit to title').count() === 1)
  await page.getByText('Quit to title').click()
  check('back at title', await screen(page) === 'title')
  await get(page, `window.__nb.useApp.setState((s)=>({meta:{...s.meta,credits:500,runs:2}}))`)
  await page.getByText('Workshop').click()
  await page.getByRole('button', { name: /Fit Drill head/ }).click()
  check('buying works', await get(page, `window.__nb.useApp.getState().meta.upgrades.drill`) === 1)
  await k.press('Escape')
  check('Esc leaves workshop', await screen(page) === 'title')
  await page.getByText('Reset progress').click()
  check('reset waits for confirm', await get(page, `window.__nb.useApp.getState().meta.upgrades.drill`) === 1)
  await page.getByRole('button', { name: 'Erase' }).click()
  check('reset clears', await get(page, `window.__nb.useApp.getState().meta.upgrades.drill`) === 0)
  await page.context().close()
}

async function touch() {
  const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await page.getByText('Start descent').tap()
  await toSurface(page)
  await page.waitForTimeout(200)
  const small = await page.$$eval('.hud button, .stick', (els) => els.filter((e) => e.offsetWidth < 48 || e.offsetHeight < 48).length)
  check('touch targets at least 48 px', small === 0, small)
  const cdp = await page.context().newCDPSession(page)
  const box = await page.locator('.stick').boundingBox()
  const main = await page.locator('.pad.main').boundingBox()
  const a = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }
  const b = { x: main.x + 40, y: main.y + 40, id: 2 }
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  await send('touchStart', [a])
  await send('touchMove', [{ ...a, y: a.y - 60 }])
  await send('touchStart', [{ ...a, y: a.y - 60 }, b])
  let i = await get(page, `({...window.__nb.input})`)
  check('stick and action together', i.throttle > 0.9 && Math.abs(i.steer) < 0.05 && i.action, i)
  await send('touchEnd', [])
  i = await get(page, `({...window.__nb.input})`)
  check('lifting releases both', i.throttle === 0 && !i.action, i)
  await page.locator('.pads-small .pad').nth(1).tap()
  check('flush button', (await get(page, `window.edges.join()`)) === 'flush')
  await page.getByRole('button', { name: 'Pause' }).tap()
  check('pause button', await screen(page) === 'paused')
  await page.context().close()
}

async function sound() {
  const page = await open()
  await page.keyboard.press('Enter')
  await toSurface(page)
  await page.waitForFunction(() => window.__nbAudio?.rig.ctx.state === 'running', null, { timeout: 5000 })
  const rows = await page.evaluate(async () => {
    const { rig, onEvent } = window.__nbAudio
    const { live, input, useApp } = window.__nb
    // Tap after the limiter; peak tells us about clipping, RMS about loudness.
    const tap = new AnalyserNode(rig.ctx, { fftSize: 8192 })
    rig.limiter.connect(tap)
    const buf = new Float32Array(8192)
    const measure = async (ms) => {
      let peak = 0, sum = 0, n = 0
      const end = performance.now() + ms
      while (performance.now() < end) {
        await new Promise((r) => setTimeout(r, 90))
        tap.getFloatTimeDomainData(buf)
        for (const v of buf) { peak = Math.max(peak, Math.abs(v)); sum += v * v; n++ }
      }
      return [+peak.toFixed(3), +Math.sqrt(sum / n).toFixed(4)]
    }
    const out = {}
    live.run.vents.length = 0
    const hold = setInterval(() => { const r = live.run; r.hull = r.maxHull; if (r.phase === 'surface') r.heat = 20 }, 50)
    await new Promise((r) => setTimeout(r, 900))
    out.idle = await measure(700)
    input.throttle = 1; await new Promise((r) => setTimeout(r, 900)); out.driving = await measure(600); input.throttle = 0
    const events = [
      { type: 'landed', hard: true }, { type: 'partBroke', part: 'seal' }, { type: 'repairHit' }, { type: 'repairMiss' },
      { type: 'sample', kind: 'basalt' }, { type: 'sample', kind: 'frost' }, { type: 'sample', kind: 'signal' }, { type: 'flush' },
      { type: 'gust' }, { type: 'heatCritical' }, { type: 'hullCritical' }, { type: 'launch' }, { type: 'escaped' }, { type: 'lost', cause: 'crushed' },
    ]
    for (const e of events) { onEvent(e); out[e.type + (e.kind ?? '')] = await measure(700); await new Promise((r) => setTimeout(r, 400)) }
    useApp.getState().setScreen('paused')
    await new Promise((r) => setTimeout(r, 2600))
    out.paused = await measure(400)
    clearInterval(hold)
    return out
  })
  console.table(Object.fromEntries(Object.entries(rows).map(([k, [peak, rms]]) => [k, { peak, rms }])))
  check('nothing clips', Object.values(rows).every(([p]) => p < 1), rows)
  check('every event is audible', Object.entries(rows).every(([k, [p]]) => k === 'paused' || p > 0.02))
  check('pause is silent', rows.paused[0] < 0.005, rows.paused)
  await page.context().close()
}
await Promise.all([keyboard(), touch(), sound()])
await browser.close()
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
