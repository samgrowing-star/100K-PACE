import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1360, height: 880 }, offline: true })
  p.on('pageerror', (e) => console.log(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(-800))
  })
  await p.addInitScript(() => {
    const real = window.requestAnimationFrame
    window.requestAnimationFrame = (cb) => {
      window.step = cb
      return 1
    }
    window.stamp = 0
    window.frame = () => {
      stamp += 80
      step(stamp)
    }
  })
  await p.goto('file://' + process.cwd() + '/index.html')
  await p.evaluate(() => {
    const tap = (a) => document.querySelector('[data-a=' + a + ']').click()
    tap('start')
    tap('demo')
    tap('camera')
    tap('camera')
    tap('camera')
  })
  await p.waitForTimeout(650)
  await p.evaluate(() => frame())
  await p.waitForTimeout(200)
  for (let i = 0; i < 9; i++) {
    await p.evaluate(() => frame())
    await p.waitForTimeout(60)
    await p.screenshot({ path: 'phase-' + i + '.png', clip: { x: 425, y: 106, width: 510, height: 590 } })
  }
} finally {
  await b.close()
}
