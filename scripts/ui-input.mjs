// Usage: node scripts/ui-input.mjs   Drives the real UI with real key, touch and focus events, and a pretend controller.
// Name one or more groups (controller,games,sound,touch,keyboard) to run only those.
// NO_WORLD=1 leaves the 3D world out.
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
let failed = 0
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail)) }
const open = async (options) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...options })
  const page = await context.newPage()
  page.on('pageerror', (e) => check('no page errors', false, e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/THREE|WebGL/.test(m.text())) check('no console errors', false, m.text()) })
  if (process.env.NO_WORLD) await page.route('**/src/world/World.tsx*', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const World = () => null' }))
  await page.routeWebSocket(/.*/, () => {}) // somebody else's edit must not reload the page halfway through
  await page.goto(process.env.URL ?? 'http://localhost:5317')
  await page.waitForFunction(() => window.__nb, null, { timeout: 8000 })
  await page.waitForTimeout(600)
  // Record edge inputs, which the runtime clears within a frame.
  await page.evaluate(() => {
    window.edges = []
    for (const k of ['repairToggle', 'repairStrike', 'flush', 'drop']) {
      let v = false
      Object.defineProperty(window.__nb.input, k, { get: () => v, set: (n) => { if (n && !v) window.edges.push(k); v = n } })
    }
    for (const k of ['repairKey', 'tool', 'choice']) {
      let v = null
      Object.defineProperty(window.__nb.input, k, { get: () => v, set: (n) => { if (n !== null && n !== v) window.edges.push(k + ':' + n); v = n } })
    }
  })
  return page
}
const get = (page, js) => page.evaluate(js)
const screen = (page) => get(page, `window.__nb.useApp.getState().screen`)
// Edges are consumed by the next sim step; a busy GPU can make that slow.
const step = (page) => page.evaluate(() => new Promise((done) => { const t = window.__nb.live.run.phaseTime, late = performance.now() + 3000; const id = setInterval(() => { if (window.__nb.live.run.phaseTime > t + 0.03 || performance.now() > late) { clearInterval(id); done() } }, 10) }))
/** A fresh run on the ground with both tools aboard, nothing going wrong by itself, then `code` with r as the run. */
const ground = async (page, region = 'plains', code = '') => {
  await page.evaluate(`(()=>{const {useApp,live}=window.__nb;
    useApp.setState((s)=>({meta:{...s.meta,signalsFound:3,recordersFound:3,keystonesFound:3,ending:null,tools:['jets','flare'],loadout:['jets','flare']},setup:{region:'${region}',job:null}}));
    useApp.getState().startRun(); const r=live.run; r.phase='surface'; r.craft.altitude=0; r.surfaceTime=1; r.vents.length=0; r.sim.breakTimer=1e6; r.sim.quakeAt=-1; r.sim.glintAt=-1; window.edges=[];${code}})()`)
  await page.waitForTimeout(150)
}
const until = (page, js, ms = 6000) => page.waitForFunction(js, null, { timeout: ms, polling: 16 }).then(() => true, () => false)
const breakPart = (page, part) => ground(page, 'plains', `r.parts.${part}.broken=true;r.rover.speed=0;`)
const edges = (page) => get(page, `window.edges.join()`)
const toSurface = (page) => get(page, `(()=>{const r=window.__nb.live.run;r.phase='surface';r.craft.altitude=0;r.surfaceTime=1})()`)

async function keyboard() {
  const page = await open()
  const k = page.keyboard
  await k.press('Enter')
  check('Enter goes to the station', await screen(page) === 'station')
  await page.waitForTimeout(200)
  await k.press('g')
  check('G starts the run', await screen(page) === 'playing')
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
  await page.getByRole('button', { name: /Leave|Abandon/ }).first().click()
  await page.getByRole('button', { name: /Leave it/ }).click()
  check('leaving goes back to the station', await screen(page) === 'station')
  await get(page, `window.__nb.useApp.setState((s)=>({meta:{...s.meta,credits:500,runs:2,upgrades:{...s.meta.upgrades,drill:1}}}))`)
  await k.press('Escape')
  check('Esc leaves the station', await screen(page) === 'title')
  await page.getByText('Reset progress').click()
  check('reset waits for confirm', await get(page, `window.__nb.useApp.getState().meta.upgrades.drill`) === 1)
  await page.getByRole('button', { name: 'Erase' }).click()
  check('reset clears', await get(page, `window.__nb.useApp.getState().meta.upgrades.drill`) === 0)
  await page.context().close()
}

/** Every repair, the tools and the heart, played through with the keyboard the way a person would. */
async function games() {
  const page = await open()
  const k = page.keyboard
  const fixed = (part) => until(page, `!window.__nb.live.run.parts.${part}.broken`, 2500)
  const start = async (part, cls) => {
    await breakPart(page, part)
    await k.press('r')
    check(`${part}: its own mechanism`, await until(page, `!!document.querySelector('.fix-${cls}')`, 1500))
  }

  await start('seal', 'clamp')
  for (let i = 0; i < 6 && await get(page, `!!window.__nb.live.run.repair`); i++) {
    await k.down('Space')
    await until(page, `(()=>{const r=window.__nb.live.run.repair;return !r||r.pressure>=r.lo+.04})()`, 3000)
    await k.up('Space')
    await page.waitForTimeout(280)
  }
  check('seal: held Space clamps three bolts', await fixed('seal'))

  for (const [part, cls, want] of [['cooler', 'bleed', 'r.band-r.bubble'], ['antenna', 'tune', 'r.target-r.dial']]) {
    await start(part, cls)
    let key = null
    const end = Date.now() + 12000
    while (Date.now() < end) {
      const gap = await get(page, `(()=>{const r=window.__nb.live.run.repair;return r?${want}:null})()`)
      if (gap === null) break
      const next = gap > 0.04 ? 'ArrowRight' : gap < -0.04 ? 'a' : null
      if (next !== key) { if (key) await k.up(key); if (next) await k.down(next); key = next }
      await page.waitForTimeout(16)
    }
    if (key) await k.up(key)
    check(`${part}: steering keys finish it`, await fixed(part))
  }

  await start('motor', 'timing')
  for (let i = 0; i < 6 && await get(page, `!!window.__nb.live.run.repair`); i++) {
    await until(page, `(()=>{const r=window.__nb.live.run.repair;return !r||(r.needle>r.zoneStart+.03&&r.needle<r.zoneStart+.15)})()`)
    await k.press('Space')
    await page.waitForTimeout(80)
  }
  check('motor: Space strikes', await fixed('motor'))

  await start('drill', 'teeth')
  await get(page, `window.edges=[]`)
  const row = await get(page, `window.__nb.live.run.repair.sequence`)
  const keys = { up: ['ArrowUp', 'w'], down: ['ArrowDown', 's'], left: ['ArrowLeft', 'a'], right: ['ArrowRight', 'd'] }
  for (let i = 0; i < row.length; i++) { await k.press(keys[row[i]][i % 2]); await step(page) }
  check('drill: arrows and WASD answer the teeth', await fixed('drill') && (await edges(page)) === row.map((d) => `repairKey:${d}`).join(), await edges(page))

  await ground(page)
  check('two tool slots', await page.locator('.tool').count() === 2)
  await k.press('1'); await step(page); await k.press('2'); await step(page); await k.press('ArrowUp'); await step(page)
  check('1 and 2 use tools, arrows alone answer nothing', (await edges(page)) === 'tool:0,tool:1', await edges(page))

  await ground(page, 'plains', `r.parts.antenna.broken=true;`)
  await page.waitForTimeout(150)
  check('dark strip shows only the lander', await page.locator('.strip.dark').count() === 1
    && await get(page, `[...document.querySelectorAll('.strip g[class^=kind-], .strip-curio, .strip-heart')].every((e)=>e.style.display==='none')`))

  // The heart: a key held from opening it must not answer, a tap must not answer, a hold does.
  await ground(page, 'rift', `r.rover.x=r.heart.x+4;r.rover.z=r.heart.z;r.heart.progress=.97;`)
  await k.down('Space')
  check('heart opens to a question', await until(page, `!!document.querySelector('.question')`, 3000))
  await page.waitForTimeout(1300)
  check('nothing picked for you', await page.locator('.answer.picked').count() === 0 && await get(page, `window.__nb.live.run.heart.stage`) === 'waiting')
  await k.up('Space')
  await k.press('ArrowRight'); await k.press('Space'); await page.waitForTimeout(200)
  check('a tap does not decide', await page.locator('.answer.picked').count() === 1 && await get(page, `window.__nb.live.run.heart.stage`) === 'waiting')
  await k.press('ArrowLeft'); await k.down('Space')
  check('left and a hold answers', await until(page, `window.__nb.live.run.heart.stage==='answer'`, 2500))
  await k.up('Space')
  check('then the run home', await until(page, `!!document.querySelector('.escape')&&!document.querySelector('.question')`, 1500))

  // Radio: waits for a repair, survives a pause, goes away again.
  await breakPart(page, 'motor')
  await k.press('r'); await page.waitForTimeout(150)
  await get(page, `window.__nbRadio.say({who:'bo',text:'Test line.'})`)
  await page.waitForTimeout(400)
  check('radio keeps quiet during a repair', await page.locator('.radio').count() === 0)
  await k.press('r')
  check('and speaks after it', await until(page, `!!document.querySelector('.radio')`, 2500))
  await k.press('p'); await page.waitForTimeout(100); await k.press('p')
  check('radio survives a pause', await until(page, `!!document.querySelector('.radio')`, 500))
  check('and leaves', await until(page, `!document.querySelector('.radio')||!/Test line/.test(document.querySelector('.radio').textContent)`, 5000))
  await page.context().close()
}

async function touch() {
  const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await ground(page, 'plains', `const d=r.deposits.find((d)=>d.kind==='basalt'); d.x=r.rover.x+2; d.z=r.rover.z`) // something to drill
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
  check('flush button', (await edges(page)) === 'flush')
  await page.locator('.tool-pad').first().tap(); await page.locator('.tool-pad').nth(1).tap()
  check('tool buttons', (await edges(page)) === 'flush,tool:0,tool:1', await edges(page))

  const sizes = () => page.$$eval('.hud button, .stick', (els) => els.filter((e) => e.offsetWidth && (e.offsetWidth < 48 || e.offsetHeight < 48)).map((e) => e.className))
  await breakPart(page, 'drill')
  await page.locator('.pads-small .pad').first().tap()
  check('four direction pads', await until(page, `document.querySelectorAll('.dir').length===4`, 1500) && !(await sizes()).length, await sizes())
  for (const d of await get(page, `window.__nb.live.run.repair.sequence`)) { await page.locator(`.dir.${d}`).tap(); await step(page) }
  check('teeth by thumb', await until(page, `!window.__nb.live.run.parts.drill.broken`, 1500))

  await breakPart(page, 'seal')
  await page.locator('.pads-small .pad').first().tap()
  await until(page, `!!document.querySelector('.fix-clamp')`, 1500)
  const big = await page.locator('.pad.main').boundingBox()
  await send('touchStart', [{ x: big.x + 40, y: big.y + 40, id: 3 }])
  await until(page, `(()=>{const r=window.__nb.live.run.repair;return r.pressure>=r.lo+.04})()`, 3000)
  await send('touchEnd', [])
  check('clamp by thumb', await until(page, `window.__nb.live.run.repair?.hits===1`, 1000))

  await breakPart(page, 'antenna')
  await page.locator('.pads-small .pad').first().tap()
  await until(page, `!!document.querySelector('.stick.dial')`, 1500)
  const from = await get(page, `window.__nb.live.run.repair.dial`)
  await send('touchStart', [a]); await send('touchMove', [{ ...a, x: a.x + 45 }]); await page.waitForTimeout(400); await send('touchEnd', [])
  check('stick turns the dial', await get(page, `window.__nb.live.run.repair.dial`) > from + 0.05)

  await ground(page, 'rift', `r.rover.x=r.heart.x+4;r.rover.z=r.heart.z;r.heart.stage='waiting';`)
  const second = await page.locator('.answer').nth(1).boundingBox()
  await page.locator('.answer').first().tap(); await page.waitForTimeout(150)
  check('touching an answer is not enough', await get(page, `window.__nb.live.run.heart.stage`) === 'waiting')
  await send('touchStart', [{ x: second.x + 50, y: second.y + 50, id: 4 }])
  check('holding it is', await until(page, `window.__nb.live.run.heart.stage==='silence'`, 2500))
  await send('touchEnd', [])
  await page.getByRole('button', { name: 'Pause' }).tap()
  check('pause button', await screen(page) === 'paused')
  await page.context().close()
}

/** A controller as the browser would report it. `pad(code)` changes it, with b(n, on) for buttons and a for the axes. */
async function controller() {
  const page = await open()
  const pad = (code) => page.evaluate(`(()=>{const p=window.pad??={id:'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
    navigator.getGamepads=()=>[p];const a=p.axes,b=(n,on)=>{p.buttons[n]={pressed:!!on,value:+on}};${code}})()`)
  const frames = () => page.waitForTimeout(70)
  const tap = async (n) => { await pad(`b(${n},1)`); await frames(); await pad(`b(${n},0)`); await frames() }
  const [A, B, X, Y, LB, RB, LT, RT, BACK, START] = Array.from({ length: 10 }, (_, i) => i), WAY = { up: 12, down: 13, left: 14, right: 15 }
  const now = () => get(page, `({...window.__nb.input})`)
  const focus = () => get(page, `document.activeElement.textContent`)

  await pad(``)
  check('a controller lying still changes nothing', !(await page.locator('.with-pad').count()))
  await tap(WAY.down)
  check('d-pad moves focus and shows it', /Sound/.test(await focus()) && await get(page, `getComputedStyle(document.activeElement).outlineStyle`) === 'solid', await focus())
  check('controls name the buttons', /RT.*LT/.test(await page.locator('.controls').textContent()))
  await tap(WAY.up); await tap(A)
  check('A goes to the station', await screen(page) === 'station')
  await get(page, `window.__nb.useApp.setState((s)=>({meta:{...s.meta,credits:130}}))`)
  await page.waitForTimeout(500)
  const tab = () => page.locator('.tab[aria-current]').textContent()
  const first = await tab()
  await tap(RB)
  check('RB turns the page', await tab() !== first && await focus() === await tab(), await tab())
  await tap(LB)
  check('LB turns it back', await tab() === first)
  for (let i = 0; i < 6 && !/Workshop/.test(await tab()); i++) await tap(RB)
  // Spend down to where the button under focus goes dead, then keep pressing.
  await page.locator('.buy:not([disabled])').first().focus({ timeout: 3000 })
  for (let i = 0; i < 3; i++) await tap(A)
  check('buying the last thing in reach does not launch the rover', await screen(page) === 'station' && await get(page, `window.__nb.useApp.getState().meta.credits`) < 130, await screen(page))
  await pad(`a[3]=1`); await page.waitForTimeout(500); await pad(`a[3]=0`)
  check('right stick scrolls', await page.locator('.panel').evaluate((e) => e.scrollTop) > 50)
  await tap(B)
  check('B goes back', await screen(page) === 'title')
  await tap(START); await tap(START)
  check('Menu presses the main button', await screen(page) === 'playing')

  await ground(page)
  await pad(`a[0]=.05;a[1]=-.1`); await frames()
  let i = await now()
  check('dead zone', i.throttle === 0 && i.steer === 0, i)
  await pad(`a[0]=.6;a[1]=-1;b(0,1)`); await frames()
  i = await now()
  check('stick and A', i.throttle === 1 && i.steer > 0.4 && i.steer < 0.6 && i.action, i)
  await pad(`a[0]=0;a[1]=0;b(0,0);b(6,.5)`); await frames()
  i = await now()
  check('left trigger reverses gently', i.throttle < -0.3 && i.throttle > -0.5 && !i.action, i)
  await pad(`b(6,0)`); await get(page, `window.edges=[]`)
  for (const n of [Y, B, X, LB, RB]) await tap(n)
  check('face and shoulder buttons', await edges(page) === 'flush,drop,repairToggle,tool:0,tool:1', await edges(page))
  await pad(`a[1]=-1;b(0,1)`); await frames(); await tap(START)
  check('Menu pauses and lets go', await screen(page) === 'paused' && (await now()).throttle === 0)
  check('a stick held from driving does not move focus', await focus() === 'Resume', await focus())
  await tap(B); await frames()
  i = await now()
  check('B resumes; the stick counts at once, a held A does not', await screen(page) === 'playing' && i.throttle === 1 && !i.action, i)
  await pad(`a[1]=0;b(0,0)`); await frames()
  await page.keyboard.down('w'); await frames()
  check('keys take over', (await now()).throttle === 1 && !(await page.locator('.with-pad').count()))
  await page.keyboard.up('w')

  const start = async (part, cls) => {
    await breakPart(page, part)
    await tap(X)
    check(`${part}: X opens it`, await until(page, `!!document.querySelector('.fix-${cls}')`, 1500))
  }
  const fixed = (part) => until(page, `!window.__nb.live.run.parts.${part}.broken`, 2500)
  const mending = () => get(page, `!!window.__nb.live.run.repair`)
  await start('motor', 'timing')
  check('help names A', /A/.test(await page.locator('.repair-how kbd').textContent()))
  for (let n = 0; n < 6 && await mending(); n++) {
    await until(page, `(()=>{const r=window.__nb.live.run.repair;return !r||(r.needle>r.zoneStart+.03&&r.needle<r.zoneStart+.13)})()`)
    await tap(A)
  }
  check('motor: A strikes', await fixed('motor'))
  await start('seal', 'clamp')
  for (let n = 0; n < 6 && await mending(); n++) {
    await pad(`b(0,1)`); await until(page, `(()=>{const r=window.__nb.live.run.repair;return !r||r.pressure>=r.lo+.04})()`, 3000)
    await pad(`b(0,0)`); await page.waitForTimeout(280)
  }
  check('seal: held A clamps', await fixed('seal'))
  for (const [part, cls, want] of [['cooler', 'bleed', 'r.band-r.bubble'], ['antenna', 'tune', 'r.target-r.dial']]) {
    await start(part, cls)
    for (const end = Date.now() + 12000; Date.now() < end && await mending();) {
      await pad(`const r=window.__nb.live.run.repair;const g=r?${want}:0;a[0]=Math.abs(g)<.03?0:Math.max(-1,Math.min(1,g*9))`)
      await page.waitForTimeout(16)
    }
    await pad(`a[0]=0`)
    check(`${part}: the stick finishes it`, await fixed(part))
  }
  await start('drill', 'teeth')
  const row = await get(page, `window.edges=[],window.__nb.live.run.repair.sequence`)
  const lean = { up: 'a[1]=-1', down: 'a[1]=1', left: 'a[0]=-1', right: 'a[0]=1' }
  for (let n = 0; n < row.length; n++) {
    if (n % 2) { await tap(WAY[row[n]]); continue }
    await pad(`${lean[row[n]]}`); await frames(); await pad(`a[0]=a[1]=0`); await frames()
  }
  check('drill: d-pad and stick answer once each', await fixed('drill') && await edges(page) === row.map((d) => `repairKey:${d}`).join(), await edges(page))
  await start('motor', 'timing')
  await get(page, `window.edges=[]`); await tap(B)
  check('B leaves a repair and drops nothing', !await mending() && await edges(page) === 'repairToggle', await edges(page))

  await ground(page, 'rift', `r.rover.x=r.heart.x+4;r.rover.z=r.heart.z;r.heart.progress=.97;`)
  await pad(`b(0,1)`)
  check('heart opens to a question', await until(page, `!!document.querySelector('.question')`, 3000))
  await page.waitForTimeout(1200); await tap(WAY.right); await page.waitForTimeout(1200)
  check('the A that opened it does not answer it', await get(page, `window.__nb.live.run.heart.stage`) === 'waiting')
  await pad(`b(0,0)`); await frames(); await tap(WAY.left); await pad(`b(0,1)`)
  check('left and a hold answers', await until(page, `window.__nb.live.run.heart.stage==='answer'`, 2500))
  await pad(`b(0,0)`)

  await pad(`p.id='DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'`)
  await page.keyboard.press('Shift'); await tap(START)
  check('PlayStation names', /Options/.test(await page.locator('.controls').textContent()))
  await tap(START)
  await get(page, `window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'),{gamepad:window.pad}))`)
  check('losing the controller pauses', await screen(page) === 'paused')
  await page.context().close()

  // A phone with a controller: the thumb controls get out of the way and come back.
  const phone = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })
  await ground(phone)
  await phone.evaluate(() => { window.pad = { id: 'x', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.pad]; window.pad.axes[1] = -1 })
  await phone.waitForTimeout(250)
  check('thumb stick hides and the controller still drives', await phone.locator('.stick').count() === 0 && await get(phone, `window.__nb.input.throttle`) === 1)
  await phone.evaluate(() => { window.pad.axes[1] = 0 }); await phone.waitForTimeout(100)
  await phone.touchscreen.tap(400, 200); await phone.waitForTimeout(150)
  check('a touch brings it back', await phone.locator('.stick').count() === 1)
  await phone.context().close()
}

async function sound() {
  const page = await open()
  await ground(page)
  await page.keyboard.press('ArrowUp')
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
    const E = (type, o) => ({ type, ...o })
    const events = [
      E('landed', { hard: true }), E('partBroke', { part: 'seal' }), E('flush'), E('gust'), E('boltWarning', { id: 1, hit: false }), E('bolt', { id: 1, hit: true }), E('quake'), E('glint', { depositId: 1 }), E('glintGone', { depositId: 1 }),
      ...['basalt', 'frost', 'sulfide', 'zircon', 'ripple', 'signal', 'recorder', 'keystone'].map((kind) => E('sample', { kind })), E('curio', { id: 'glove' }),
      ...['foam', 'jets', 'flare', 'anchor', 'kite'].map((tool) => E('tool', { tool })), E('jobDone'), E('jobFailed'), E('heartOpen'), E('choice', { choice: 'answer' }), E('choice', { choice: 'silence' }),
      E('heatCritical'), E('hullCritical'), E('launch'), E('escaped'),
    ]
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))
    for (const e of events) { onEvent(e); out[e.type + (e.kind ?? e.tool ?? e.choice ?? '')] = await measure(450); await wait(120) }
    // Each repair, held in the state that makes the most noise, with a hit and a miss on top.
    const r = live.run
    const games = {
      clamp: { part: 'seal', pressure: 0.6, holding: true, lo: 0.5, hi: 0.9, hits: 0, hitsNeeded: 3 },
      bleed: { part: 'cooler', bubble: 0.5, band: 0.5, halfWidth: 0.4, progress: 0.2 },
      timing: { part: 'motor', needle: 0, zoneStart: 0.4, zoneEnd: 0.64, hits: 0, hitsNeeded: 3 },
      teeth: { part: 'drill', sequence: ['up', 'up', 'up', 'up', 'up'], at: 1, timeLeft: 5, timeMax: 6 },
      tune: { part: 'antenna', dial: 0.3, target: 0.8, match: 0, progress: 0 },
    }
    for (const [kind, game] of Object.entries(games)) {
      r.phase = 'surface'
      const keep = setInterval(() => { r.repair = { kind, ...game } }, 8)
      await wait(150)
      out[`${kind} loop`] = await measure(300)
      onEvent(E('repairHit')); await wait(150); onEvent(E('repairMiss'))
      out[`${kind} hit+miss`] = await measure(350)
      clearInterval(keep); r.repair = null
    }
    onEvent(E('lost', { cause: 'crushed' })); out.lost = await measure(600)
    clearInterval(hold)
    useApp.getState().setScreen('paused')
    await wait(1500)
    out.paused = await measure(300)
    useApp.setState({ screen: 'station' }); await wait(1500); out.station = await measure(500)
    window.__nbAudio.toggleMute(); await wait(400); out.muted = await measure(300); window.__nbAudio.toggleMute()
    return out
  })
  if (process.env.LEVELS) console.table(Object.fromEntries(Object.entries(rows).map(([k, [peak, rms]]) => [k, { peak, rms }])))
  check('nothing clips', Object.values(rows).every(([p]) => p < 1), Object.entries(rows).filter(([, [p]]) => p >= 1))
  const quiet = Object.entries(rows).filter(([k, [p]]) => !['paused', 'muted'].includes(k) && p <= 0.02)
  check('everything is audible', !quiet.length, quiet)
  check('pause and mute are silent', rows.paused[0] < 0.005 && rows.muted[0] < 0.005, [rows.paused, rows.muted])
  await page.context().close()
}
// Three pages at a time.
const jobs = [controller, games, sound, touch, keyboard].filter((job) => !process.argv[2] || process.argv[2].split(',').includes(job.name))
await Promise.all(Array.from({ length: 3 }, async () => {
  while (jobs.length) { const job = jobs.shift(); await job().catch((e) => check(`${job.name} ran to the end`, false, e.message.slice(0, 300))) }
}))
await browser.close()
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
