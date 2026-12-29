// Usage: node scripts/ui-shots.mjs [state,state|all] [1280x720,390x844t|all]
// Screenshots each UI state at each size into .shots/. A "t" suffix emulates a touch device.
import { chromium } from 'playwright'

const SURFACE = `const {useApp,live}=window.__nb; const g=(f)=>{const r=live.run; Object.assign(r,{phase:'surface',phaseTime:5}); r.craft.altitude=0; r.rover.x=18; r.rover.z=-30; r.rover.heading=0.5; f(r)}; useApp.getState().startRun();`
const META = `const {useApp}=window.__nb; const m=(o)=>({credits:310,upgrades:{insulation:1,coolant:0,hull:2,motor:0,drill:3,cargo:0},signalsFound:0,runs:7,escapes:4,bestHaul:520,...o});`
const result = (o, meta) => `${META} useApp.setState({screen:'results',meta:m(${meta}),result:{escaped:true,cause:null,samples:[],credits:0,signalRecovered:false,surfaceTime:94,...${o}}})`
const STATES = {
  title: ``,
  titlePlayed: `${META} useApp.setState({meta:m({signalsFound:2})})`,
  titleReset: `${META} useApp.setState({meta:m({signalsFound:2})}); setTimeout(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Reset')).click(),200)`,
  descent: `window.__nb.useApp.getState().startRun()`,
  brake: `window.__nb.useApp.getState().startRun(); window.__nb.live.run.craft.altitude=96`,
  calm: `${SURFACE} g(r=>{r.rover.x=3;r.rover.z=-9;r.rover.heading=2.4})`,
  busy: `${SURFACE} g(r=>{r.heat=76;r.hull=48;r.coolant=61;r.surfaceTime=72;r.cargo=['basalt','glass','signal'];r.parts.cooler.broken=true;const d=r.deposits.find(d=>d.kind==='frost');d.x=r.rover.x+2;d.z=r.rover.z-1.5})`,
  drill: `${SURFACE} g(r=>{r.surfaceTime=30;r.cargo=['frost'];const d=r.deposits.find(d=>d.kind==='glass');d.x=r.rover.x+1;d.z=r.rover.z-2;d.progress=.4;setTimeout(()=>window.__nb.input.action=true,100)})`,
  repair: `${SURFACE} g(r=>{r.heat=64;r.hull=60;r.surfaceTime=40;r.parts.seal.broken=true;r.parts.motor.broken=true;r.rover.speed=0;r.repair={part:'seal',needle:.2,zoneStart:.5,zoneEnd:.74,hits:1,hitsNeeded:3}})`,
  dying: `${SURFACE} g(r=>{r.heat=97;r.hull=14;r.coolant=11;r.surfaceTime=118;r.cargo=['basalt','glass','frost'];r.parts.seal.broken=true;r.parts.drill.broken=true})`,
  launch: `${SURFACE} g(r=>{r.rover.x=0;r.rover.z=-6;r.hull=30;r.surfaceTime=88;r.cargo=['frost','frost'];setTimeout(()=>window.__nb.input.action=true,100)})`,
  lost: `${SURFACE} g(r=>{r.surfaceTime=88;r.hull=0.001})`,
  paused: `${SURFACE} g(r=>{r.hull=70}); setTimeout(()=>useApp.getState().setScreen('paused'),200)`,
  won: result(`{samples:['basalt','basalt','frost'],credits:260}`, `{}`),
  dead: result(`{escaped:false,cause:'cooked',samples:['glass','frost','signal'],credits:67}`, `{credits:12}`),
  story1: result(`{samples:['signal','basalt'],credits:340,signalRecovered:true}`, `{signalsFound:1}`),
  story2: result(`{samples:['signal','basalt'],credits:340,signalRecovered:true}`, `{signalsFound:2}`),
  ending: result(`{samples:['signal','frost','frost'],credits:660,signalRecovered:true}`, `{signalsFound:3}`),
  workshop: `${META} useApp.setState({screen:'workshop',meta:m({})})`,
}
const [names = 'all', sizes = 'all'] = process.argv.slice(2)
const states = names === 'all' ? Object.keys(STATES) : names.split(',')
const list = sizes === 'all' ? ['1280x720', '1920x1080', '390x844t', '844x390t'] : sizes.split(',')

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
// A few pages at a time: quicker, without starving the GPU.
const POOL = 3
for (const size of list) {
  const touch = size.endsWith('t')
  const [width, height] = size.replace('t', '').split('x').map(Number)
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
  const queue = [...states]
  const shoot = async (name) => {
    const page = await context.newPage()
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/THREE|WebGL/.test(m.text())) console.log(name, size, `[${m.type()}]`, m.text().slice(0, 200)) })
    page.on('pageerror', (e) => console.log(name, size, '[pageerror]', e.message))
    page.on('response', (r) => { if (r.status() >= 400) console.log(name, size, r.status(), r.url()) })
    await page.goto(process.env.URL ?? 'http://localhost:5317')
    await page.waitForFunction(() => window.__nb)
    await page.waitForTimeout(500)
    await page.evaluate(`(()=>{${STATES[name]}})()`)
    await page.waitForTimeout(name === 'title' ? 2500 : 900)
    await page.screenshot({ path: `.shots/ui-${name}-${size}.png` })
    // Anything interactive or textual that leaves the viewport, plus overlaps between HUD blocks.
    const issues = await page.evaluate(() => {
      const out = []
      const scroll = document.querySelector('.screen')
      if (scroll && getComputedStyle(scroll).overflowX !== 'hidden' && scroll.scrollWidth > scroll.clientWidth + 1) out.push('horizontal overflow')
      const blocks = [...document.querySelectorAll('.hud > *:not(.danger):not(.pads), .pads-small, .pad.main')].map((e) => [e.className, e.getBoundingClientRect()])
      blocks.forEach(([n, r]) => { if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`off-screen: ${n}`) })
      blocks.forEach(([n, a], i) => blocks.slice(i + 1).forEach(([m, b]) => {
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`overlap: ${n} / ${m}`)
      }))
      return out
    })
    if (issues.length) console.log(name, size, issues.join('; '))
    await page.close()
  }
  await Promise.all(Array.from({ length: POOL }, async () => { while (queue.length) await shoot(queue.shift()) }))
  await context.close()
}
await browser.close()
