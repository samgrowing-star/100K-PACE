import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { bikes, stickers } from './bikes.js'
import { newFuel, advance, resolve, count, defaults } from './fuel.js'
assert.equal(new Set(bikes.map((x) => x.brand)).size, 20)
assert.equal(bikes.length, 21)
assert.equal(stickers.length, 30)
assert.equal(count(defaults[0], 5400), 5)
const state = { fuel: newFuel(defaults.map((x) => ({ ...x, on: true }))), total: 1800, c: { duration: 5400 } }
assert.ok(advance(state))
assert.equal(advance(state), false)
resolve(state, 0, 'skip')
resolve(state, 1, 'later')
assert.equal(state.fuel[1].next, 1920)
assert.equal(state.fuel[0].log[0].done, false)
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 940 }, offline: true })
  const errors = []
  p.on('pageerror', (e) => {
    console.log(e.message.slice(0, 430))
    errors.push(e.message.slice(0, 430))
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      console.log(m.text().slice(0, 360))
      errors.push(m.text().slice(0, 360))
    }
  })
  await p.addInitScript(() => {
    window.setInterval = (fn) => {
      window.tick = fn
    }
    window.now = 10000
    performance.now = () => now
    window.go = (n) => {
      while (n--) {
        now += 1000
        tick()
      }
    }
    window.tap = (a) => {
      const btn = document.querySelector(
        (document.querySelector('aside').hidden ? 'main ' : 'aside ') + '[data-a="' + a + '"]',
      )
      if (!btn) throw Error(a)
      btn.click()
    }
    window.g = (a, i) => document.querySelector('[data-g="' + a + '"][data-key="' + i + '"]').click()
  })
  const act = (v) => p.evaluate(v)
  const shot = async (n, ms = 450) => {
    await p.waitForTimeout(ms)
    await p.screenshot({ path: n + '.png' })
  }
  await p.goto('file://' + process.cwd() + '/index.html')
  await act("tap('garage')")
  await shot('garage')
  for (let i = 0; i < 21; i++) {
    await act('g("bike",' + i + ')')
    await p.waitForTimeout(75)
    if ([2, 5, 8, 10].includes(i)) await shot('bike' + i, 120)
  }
  await act(
    "g('bike',5);g('tab',1);g('jersey','#214ed3');g('helmet','#ffda42');g('shoe','#ffda42');g('trim','#ffda42');g('angle',2)",
  )
  await shot('colors')
  await act(
    "g('tab',2);g('patch','bolt');g('sticker','#ffda42');g('zone','thigh');g('patch','crown');g('zone','sock');g('patch','star');g('zone','frame');g('patch','skull');",
  )
  await shot('decal')
  await act("g('zone','sock')")
  await shot('sock')
  await act("g('zone','helmet');g('patch','rocket');g('sticker','#214ed3')")
  await shot('helmet')
  await act("g('zone','back')")
  await shot('back')
  await act("g('angle',2)")
  await shot('kit26')
  await act("g('save',0)")
  await p.reload()
  assert.equal(await act('JSON.parse(localStorage.pace).kit.bike'), 5)
  await act("tap('start');tap('plan')")
  await act("document.querySelectorAll('#plan input[type=checkbox]').forEach(x=>x.click())")
  await shot('plan')

  await act(
    "document.querySelector('#applyPlan').click();tap('demo');go(897);tap('camera');tap('camera');tap('camera');go(1)",
  )
  await shot('customride', 1000)
  await act('go(2)')
  assert.equal(await p.locator('#fuel .due').count(), 1)
  await act("tap('supply-0-done');go(898);tap('pause');go(30);tap('resume');go(2)")
  await shot('due')
  assert.equal(await p.locator('#fuel .due').count(), 2)
  await act("tap('supply-0-skip');tap('supply-1-later');go(60);tap('pause');tap('saveDraft')")
  await p.reload()
  await act("tap('recover');tap('restore');go(60)")
  assert.equal(await p.locator('#fuel .due').count(), 1)
  await act("tap('supply-1-done');tap('end');tap('finish')")
  const hist = await act('JSON.parse(localStorage.pace).history[0]')
  assert.equal(hist.kit.bike, 5)
  assert.equal(hist.fuel[0].log.length, 2)
  assert.equal(hist.fuel[1].log.length, 1)
  assert.match(await p.innerText('.fuelReport'), /150 ml.*25 g/s)
  await act("tap('close')")
  await p.setViewportSize({ width: 900, height: 620 })
  await shot('smallstudiohome')
  await act("tap('garage');g('tab',2)")
  await shot('smallstudio')
  await act("tap('close');tap('start')")
  await shot('smallstart')
  assert.deepEqual(errors, [])
  console.log(
    '21 bike presets across 20 brands, 30 stickers, 5 placements, garage, colors and ride persistence OK',
  )
  console.log(
    'Hydration/carbs schedule, double alarm, pause, skip, postpone, confirm, draft reload and report OK',
  )
} finally {
  await b.close()
}
