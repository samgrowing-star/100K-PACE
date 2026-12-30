import { chromium } from 'playwright-core'
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 1440, height: 910 }, offline: true })
p.on('pageerror', console.error)
p.on('console', (m) => console.log(m.text().slice(0, 200)))
await p.addInitScript(() => {
  window.setInterval = (f) => {
    window.tick = f
  }
  window.now = 10000
  window.performance.now = () => window.now
  window.go = (n) => {
    while (n--) {
      now += 1000
      tick()
    }
  }
})
await p.goto('file://' + process.cwd() + '/index.html')
const tap = (a) =>
  p
    .locator('[data-a="' + a + '"]')
    .first()
    .click({ timeout: 3000 })
await p.waitForTimeout(300)
await p.screenshot({ path: 'wide.png' })
await tap('start')
await tap('demo')
await p.evaluate(() => go(105))
await p.waitForTimeout(1300)
await p.screenshot({ path: 'demo.png' })
await tap('data')
await p.screenshot({ path: 'data.png' })
await tap('apply')
for (let [width, height] of [
  [900, 620],
  [1024, 690],
  [1181, 791],
  [1280, 790],
  [1920, 1080],
]) {
  await p.setViewportSize({ width, height })
  await p.waitForTimeout(250)
  console.log(
    width,
    await p.evaluate(() => {
      let rect = (s) => document.querySelector(s).getBoundingClientRect()
      return [
        Math.floor(rect('.bottom').top - Math.max(rect('.leftRail').bottom, rect('.rightRail').bottom)),
        [...document.querySelectorAll('#hud *')]
          .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
          .map((el) => el.className + ' ' + el.innerText?.slice(0, 20))
          .slice(0, 10),
      ]
    }),
  )
  if (width === 900) await p.screenshot({ path: 'mini.png' })
}
await b.close()
