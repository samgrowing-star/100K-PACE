import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
const errors = []
const shots = [
  [2, 68, 0, 1],
  [2, 88, 5, 2],
  [3, 69, 3, 1],
  [3, 71, 0, 2],
  [0, 99, 5, 1],
]
mkdirSync('frames', { recursive: true })
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, offline: true })
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 360)))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 360))
  })
  await p.addInitScript(() => {
    localStorage.removeItem('paceDraft')
    window.requestAnimationFrame = (cb) => {
      window.draw = cb
      return 1
    }
    window.setInterval = (cb) => {
      window.tick = cb
      return 1
    }
    window.time = 10000
    performance.now = () => time
    window.tap = (a) =>
      document
        .querySelector((document.querySelector('aside').hidden ? 'main ' : 'aside ') + '[data-a=' + a + ']')
        .click()
  })
  let frame = 0
  for (const [route, seconds, cam, blur] of shots) {
    await p.goto('file://' + process.cwd() + '/index.html')
    await p.evaluate(
      ([r, s, c, b]) => {
        tap('free')
        tap('route-' + r)
        tap('blur-' + b)
        tap('demo')
        for (let i = 0; i < c; i++) tap('camera')
        for (let i = 0; i < s; i++) {
          time += 1000
          tick()
        }
        draw(200)
      },
      [route, seconds, cam, blur],
    )
    await p.waitForTimeout(450)
    for (let i = -12; i < 72; i++) {
      const data = await p.evaluate((n) => {
        time += 1000 / 30
        tick()
        draw(200 + ((n + 13) * 1000) / 30)
        if (n >= 0)
          return document.querySelector('#world canvas').toDataURL('image/jpeg', 0.975).split(',')[1]
      }, i)
      if (i >= 0)
        writeFileSync('frames/' + String(frame++).padStart(4, '0') + '.jpg', Buffer.from(data, 'base64'))
      if (i % 24 === 0) console.log(frame, Date.now())
    }
    assert.deepEqual(errors, [])
  }
} finally {
  await b.close()
}
