// Usage: node scripts/ui-shots.mjs [state,state|run|all] [1280x720,390x844t|all]
// Screenshots each UI state at each size into .shots/ui-STATE-SIZE.png. A "t" suffix emulates a touch device.
// "run" is every state inside a run, "all" adds the screens around it. A page walks through many states.
// NOTCH=1 adds the safe areas of a phone with a notch and a home bar.
// PAD=1 pretends a controller is in use, so hints show its buttons.
// NO_WORLD=1 leaves the 3D world out, for when only the interface is in question.
import { chromium } from 'playwright'

// Every run state starts from a fresh run on the ground; `r` is the live run, `later` waits in milliseconds.
const RUN = (region, code) => `
  const { useApp, live, input } = window.__nb
  const full = { signalsFound: 3, recordersFound: 3, keystonesFound: 3, ending: null, tools: ['foam','jets','flare','anchor','kite'], loadout: ['foam','jets'] }
  useApp.setState((s) => ({ meta: { ...s.meta, ...full, ...(window.shotMeta ?? {}) }, setup: { region: '${region}', job: window.shotJob ?? null } }))
  window.shotMeta = window.shotJob = undefined
  useApp.getState().startRun()
  const r = live.run
  const later = (f, ms) => setTimeout(() => { if (live.run === r) f() }, ms)
  Object.assign(r, { phase: 'surface', phaseTime: 5, surfaceTime: 40 }); r.craft.altitude = 0
  r.rover.x = 18; r.rover.z = -30; r.rover.heading = 0.5; r.vents.length = 0
  ${code}`
const fix = (part, repair, extra = '') => RUN('plains', `r.heat = 58; r.hull = 71; r.parts.${part}.broken = true; r.repair = { part: '${part}', ${repair} }; ${extra}`)
const heart = (code) => RUN('rift', `r.rover.x = r.heart.x + 4; r.rover.z = r.heart.z + 2; r.hull = 62; r.heat = 55; ${code}`)
const job = (o) => `window.shotJob = { id: 'x', region: 'plains', reward: 90, ...${o} };`

const IN_RUN = {
  calm: RUN('plains', `r.rover.x = 3; r.rover.z = -9; r.rover.heading = 2.4`),
  busy: job(`{ kind: 'bring', sample: 'basalt', target: 2 }`) + RUN('dunes', `r.heat = 76; r.hull = 48; r.coolant = 61; r.surfaceTime = 72; r.cargo = ['basalt', 'glass', 'recorder']; r.parts.cooler.broken = true; r.tools[1].cooldown = 9; const d = r.deposits.find((d) => d.kind === 'sulfide'); d.x = r.rover.x + 2; d.z = r.rover.z - 1.5`),
  clamp: fix('seal', `kind: 'clamp', pressure: 0, holding: false, lo: .55, hi: .79, hits: 1, hitsNeeded: 3`, `later(() => { input.action = true }, 500)`),
  clampIn: fix('seal', `kind: 'clamp', pressure: .5, holding: true, lo: .45, hi: .95, hits: 1, hitsNeeded: 3`, `r.sim.actionLocked = false; later(() => { r.sim.actionLocked = false; r.repair.pressure = .4; input.action = true }, 500)`),
  bleed: fix('cooler', `kind: 'bleed', bubble: .5, band: .45, halfWidth: .14, progress: .45`),
  bleedOut: fix('cooler', `kind: 'bleed', bubble: .75, band: .4, halfWidth: .14, progress: .2`, `input.steer = -1`),
  timing: fix('motor', `kind: 'timing', needle: 0, zoneStart: .42, zoneEnd: .66, hits: 1, hitsNeeded: 3`),
  teeth: fix('drill', `kind: 'teeth', sequence: ['left','up','right','down','left'], at: 2, timeLeft: 4, timeMax: 6`),
  tune: fix('antenna', `kind: 'tune', dial: .3, target: .62, match: 0, progress: 0`, `input.steer = .4`),
  tuneLock: fix('antenna', `kind: 'tune', dial: .61, target: .62, match: .95, progress: .1`),
  antenna: RUN('plains', `r.parts.antenna.broken = true; r.cargo = ['glass']`),
  strip: `window.shotMeta = { signalsFound: 2 };` + job(`{ kind: 'scout', target: 80 }`) + RUN('plains', `r.scanRange = r.sim.scanBase = 110; r.rover.heading = 0; const near = (d, x, z) => { d.x = 18 + x; d.z = -30 + z }; near(r.deposits.find((d) => d.kind === 'signal'), -60, -70); near(r.curio, 9, -14); r.deposits.push({ id: 99, kind: 'glass', x: 40, z: -52, progress: 0, taken: false, expires: 24 })`),
  tools: `window.shotMeta = { loadout: ['anchor', 'kite'] };` + job(`{ kind: 'cool', target: 60 }`) + RUN('plains', `r.heat = 56; r.effects.anchor = 5; r.tools[0].cooldown = 17; r.tools[1].uses = 0`),
  jobDone: job(`{ kind: 'bring', sample: 'glass', target: 1 }`) + RUN('plains', `r.cargo = ['glass']`),
  jobFailed: job(`{ kind: 'fast', target: 30 }`) + RUN('plains', ``),
  radio: RUN('plains', `window.__nbRadio.say({ who: 'bo', text: 'That noise is new. I built that thing and I have never heard it make that noise.' })`),
  lightning: RUN('highlands', `r.bolts = [{ id: 1, x: r.rover.x + 1, z: r.rover.z, radius: 3.8, mode: 'warning', timer: 1.6 }, { id: 2, x: 5, z: -40, radius: 3.8, mode: 'warning', timer: 1.6 }]`),
  quake: RUN('plains', `r.quake = 4`),
  curio: RUN('dunes', `r.rover.x = r.curio.x + 1.5; r.rover.z = r.curio.z + 1.5`),
  opening: heart(`r.heart.progress = .3; later(() => { input.action = true }, 200)`),
  question: heart(`r.heart.stage = 'waiting'; r.heart.progress = 1`),
  escape: heart(`r.heart.stage = 'answer'; r.rover.heading = 1; r.hull = 44; window.__nbRadio.say({ who: 'marit', text: 'Come home. Now, please.' })`),
  dying: RUN('plains', `r.heat = 97; r.hull = 14; r.coolant = 11; r.surfaceTime = 118; r.cargo = ['basalt', 'glass', 'frost']; r.parts.seal.broken = true; r.parts.antenna.broken = true`),
  descent: RUN('plains', `r.phase = 'descent'; r.phaseTime = 0; r.craft.altitude = 96; r.craft.vy = -25`),
}
const RESULT = (o, meta) => `const { useApp } = window.__nb; useApp.setState((s) => ({ screen: 'results', meta: { ...s.meta, credits: 310, runs: 7, escapes: 4, ...${meta} }, result: { region: 'plains', escaped: true, cause: null, samples: [], banked: [], credits: 0, glintBonus: 0, job: null, storyFound: null, newCurio: null, ending: null, surfaceTime: 94, ...${o} } }))`
const AROUND = {
  title: `window.__nb.useApp.getState().setScreen('title')`,
  station: `const { useApp } = window.__nb; useApp.setState((s) => ({ screen: 'station', meta: { ...s.meta, credits: 310 } }))`,
  paused: RUN('plains', `r.hull = 70; later(() => useApp.getState().setScreen('paused'), 200)`),
  won: RESULT(`{ samples: ['basalt', 'basalt', 'frost'], credits: 260 }`, `{}`),
  dead: RESULT(`{ escaped: false, cause: 'cooked', samples: ['glass', 'frost', 'signal'], credits: 67 }`, `{}`),
  story: RESULT(`{ samples: ['signal', 'basalt'], credits: 340, storyFound: 'signal' }`, `{ signalsFound: 2 }`),
  ending: RESULT(`{ region: 'rift', samples: ['ripple'], credits: 660, ending: 'answer' }`, `{ ending: 'answer' }`),
}
const STATES = { ...IN_RUN, ...AROUND }
const [names = 'all', sizes = 'all'] = process.argv.slice(2)
const states = names === 'all' ? Object.keys(STATES) : names === 'run' ? Object.keys(IN_RUN) : names.split(',')
const list = sizes === 'all' ? ['1280x720', '1920x1080', '390x664t', '844x340t', '360x560t', '667x320t'] : sizes.split(',')

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const walk = async ([size, states]) => {
  const touch = size.endsWith('t')
  const [width, height] = size.replace('t', '').split('x').map(Number)
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
  const page = await context.newPage()
  let name = 'load'
  if (process.env.NOTCH) {
    const cdp = await context.newCDPSession(page), wide = width > height
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: wide ? { left: 59, right: 59, bottom: 21 } : { top: 59, bottom: 34 } })
  }
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/THREE|WebGL/.test(m.text())) console.log(name, size, `[${m.type()}]`, m.text().slice(0, 300)) })
  page.on('pageerror', (e) => console.log(name, size, '[pageerror]', e.message))
  page.on('response', (r) => { if (r.status() >= 400) console.log(name, size, r.status(), r.url()) })
  if (process.env.NO_WORLD) await page.route('**/src/world/World.tsx*', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const World = () => null' }))
  // Somebody else's edit must not reload the page halfway through.
  await page.routeWebSocket(/.*/, () => {})
  await page.goto(process.env.URL ?? 'http://localhost:5317')
  await page.waitForFunction(() => window.__nb, null, { timeout: 8000 })
  await page.waitForTimeout(500)
  if (process.env.PAD) {
    await page.evaluate(() => {
      const pad = { id: 'Xbox', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
      navigator.getGamepads = () => [pad]
      pad.buttons[13] = { pressed: true, value: 1 }
      setTimeout(() => { pad.buttons[13] = { pressed: false, value: 0 } }, 100)
    })
    await page.waitForTimeout(200)
  }
  for (name of states) {
    await page.evaluate(`(()=>{${STATES[name]}})()`)
    await page.waitForTimeout(name === 'title' ? 1500 : 720)
    await page.screenshot({ path: `.shots/ui-${name}-${size}.png` })
    // Anything that leaves the viewport, plus overlaps between HUD blocks.
    const issues = await page.evaluate(() => {
      const out = []
      const scroll = document.querySelector('.screen')
      if (scroll && getComputedStyle(scroll).overflowX !== 'hidden' && scroll.scrollWidth > scroll.clientWidth + 1) out.push('horizontal overflow')
      const blocks = [...document.querySelectorAll('.hud > *:not(.danger):not(.pads), .pads-small, .pads-main, .dpad')].map((e) => [e.className, e.getBoundingClientRect()]).filter(([, r]) => r.width)
      blocks.forEach(([n, r]) => { if (r.left < -2 || r.top < -2 || r.right > innerWidth + 2 || r.bottom > innerHeight + 2) out.push(`off-screen: ${n}`) })
      blocks.forEach(([n, a], i) => blocks.slice(i + 1).forEach(([m, b]) => {
        if (a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2) out.push(`overlap: ${n} / ${m}`)
      }))
      return out
    })
    if (issues.length) console.log(name, size, issues.join('; '))
  }
  await context.close()
}
// Three pages at a time: quicker, without starving the GPU. Each size is cut in three so no page idles at the end.
const cut = Math.ceil(states.length / 3)
const queue = list.flatMap((size) => [0, 1, 2].map((i) => [size, states.slice(i * cut, (i + 1) * cut)])).filter(([, part]) => part.length)
await Promise.all(Array.from({ length: 3 }, async () => { while (queue.length) await walk(queue.shift()) }))
await browser.close()
