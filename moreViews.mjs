import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1300, height: 830 }, offline: true })
  let errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 240))
  })
  await p.addInitScript(() => {
    window.setInterval = (f) => {
      window.tick = f
    }
    window.now = 10000
    window.performance.now = () => now
    window.go = (n) => {
      while (n--) {
        now += 1000
        tick()
      }
    }
    window.tap = (a) =>
      document
        .querySelector((document.querySelector('aside').hidden ? 'main ' : 'aside ') + '[data-a=' + a + ']')
        .click()
  })
  await p.goto('file://' + process.cwd() + '/index.html')
  const ss = async (file) => {
    await p.waitForTimeout(750)
    await p.screenshot({ path: file + '.png' })
  }
  const act = (s) => p.evaluate(s)
  await act("tap('start');tap('lv-3');tap('route-1')")
  await ss('setup')
  await act("tap('demo');go(660)")
  await ss('alps')
  await act("tap('cycle');go(20)")
  await ss('clean')
  await act("tap('cycle');go(20)")
  await ss('digits')
  await act("tap('pause');tap('saveDraft')")
  await p.reload()
  await act("tap('recover');tap('restore');go(100)")
  assert.equal(await p.innerText('#m2'), '13:20')
  await act("tap('end');tap('finish')")
  await ss('report')
  await act("tap('close');tap('trends')")
  await ss('trends')
  for (let i of [2, 3, 4, 0]) {
    await act("tap('free');tap('route-" + i + "');tap('layout-1');tap('demo');go(70)")
    await ss('free' + i)
    await act("tap('end');tap('discard')")
  }
  assert.deepEqual(errors, [])
  console.log('5 routes, 3 layouts, draft/reload, final report, trends, free OK')
} finally {
  await b.close()
}
