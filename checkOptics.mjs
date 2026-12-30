import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 }, offline: true })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 260))
  })
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  await p.addInitScript(() => {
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
  await p.goto('file://' + process.cwd() + '/index.html')
  await p.evaluate(() => {
    tap('free')
    tap('route-2')
    tap('blur-0')
    tap('demo')
    for (let i = 0; i < 3; i++) tap('camera')
    for (let i = 0; i < 90; i++) {
      time += 1000
      tick()
    }
    draw(100)
  })
  await p.waitForTimeout(550)
  const sample = () =>
    p.evaluate(() => {
      draw(100)
      const canvas = document.querySelector('#world canvas'),
        tmp = document.createElement('canvas')
      tmp.width = canvas.width
      tmp.height = canvas.height
      const ctx = tmp.getContext('2d')
      ctx.drawImage(canvas, 0, 0)
      const pixels = ctx.getImageData(0, 0, tmp.width, tmp.height).data
      const detail = (x, y, w, h) => {
        let sum = 0
        for (let i = y; i < y + h; i++)
          for (let j = x; j < x + w; j++) {
            const k = 4 * (i * tmp.width + j)
            sum += Math.abs(pixels[k + 1] - pixels[k + 5])
          }
        return sum / (w * h)
      }
      return [
        JSON.parse(localStorage.pace).blur,
        detail(20, 605, 1240, 170),
        detail(610, 300, 120, 105),
        canvas.toDataURL().split(',')[1],
      ]
    })
  const scans = []
  for (let i = 0; i < 3; i++) {
    const [level, road, bike, png] = await sample()
    assert.equal(i, level)
    console.log(
      'motion blur',
      level,
      'mean horizontal contrast, road',
      road.toFixed(3),
      'rider',
      bike.toFixed(3),
    )
    writeFileSync('blur' + level + '.png', Buffer.from(png, 'base64'))
    scans.push({ road, bike })
    if (i < 2) await p.keyboard.press('b')
  }
  assert.ok(scans[2].road < scans[1].road && scans[1].road < scans[0].road)
  assert.ok(Math.abs(scans[0].bike - scans[2].bike) < 0.05 * scans[0].bike)
  await p.setViewportSize({ width: 1000, height: 700 })
  await p.evaluate(() => {
    draw(130)
    tap('pause')
    tap('resume')
    tick()
    draw(165)
    tap('end')
    tap('discard')
  })
  await p.reload()
  await p.evaluate(() => tap('start'))
  assert.ok(await p.locator('[data-a=blur-2]').evaluate((el) => el.classList.contains('on')))
  assert.deepEqual(errors, [])
  console.log('Offline blur, HUD control, resize, pause/resume and reload OK')
} finally {
  await b.close()
}
