// Usage: node scripts/shot.mjs <out.png> [setup-js] [waitMs] [WxH]
// Opens the dev server (URL env, default http://localhost:5317), runs setup-js in the page, screenshots.
import { chromium } from 'playwright'

const [out = '.shots/shot.png', js = '', wait = '1500', size = '1280x720'] = process.argv.slice(2)
const [width, height] = size.split('x').map(Number)
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width, height } })
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) console.log(`[${m.type()}]`, m.text())
})
page.on('pageerror', (e) => console.log('[pageerror]', e.message))
await page.goto(process.env.URL ?? 'http://localhost:5317')
await page.waitForFunction(() => window.__nb)
if (js) console.log('result:', await page.evaluate(js))
await page.waitForTimeout(Number(wait))
await page.screenshot({ path: out })
await browser.close()
