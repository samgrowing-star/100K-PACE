import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
})
try {
  const p = await browser.newPage({ offline: true, viewport: { width: 1440, height: 940 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 150)))
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 150))
  })
  await p.addInitScript(() => {
    const proto = AudioContext.prototype,
      create = proto.createDynamicsCompressor,
      decode = proto.decodeAudioData
    window.decoded = 0
    window.meters = []
    proto.createDynamicsCompressor = function (...args) {
      const node = create.apply(this, args),
        a = this.createAnalyser()
      node.connect(a)
      meters.push(a)
      return node
    }
    proto.decodeAudioData = async function (...args) {
      const b = await decode.apply(this, args)
      decoded++
      return b
    }
    window.level = () => {
      const a = meters.at(-1),
        x = new Float32Array(a.fftSize)
      a.getFloatTimeDomainData(x)
      return Math.max(...x.map(Math.abs))
    }
  })
  await p.goto('file://' + process.cwd() + '/index.html')
  const click = (sel) => p.locator(sel).first().click({ timeout: 5000 })
  const tap = (a) => click('[data-a="' + a + '"]')
  const shot = async (n) => p.screenshot({ path: n + '.png' })
  const listen = async (on) =>
    p.waitForFunction(on ? () => level() > 0.0008 : () => level() < 0.00004, null, { timeout: 7000 })
  await tap('start')
  for (let i = 0; i < 5; i++) {
    await tap('route-' + i)
    await tap('soundpanel')
    await click('[data-cmd=listen]')
    await listen(true)
    if (i === 2) {
      await p.waitForTimeout(650)
      await shot('studioSound')
    }
    await click('[data-cmd=listen]')
    await listen(false)
    await tap('close')
  }
  await p.waitForFunction(() => decoded === 10, null, { timeout: 6000 })
  await tap('route-2')
  await tap('soundpanel')
  await p.locator('[data-mix=ambient]').fill('65')
  await click('[data-mode="1"]')
  await tap('close')
  await tap('demo')
  await listen(true)
  await tap('soundpanel')
  await p.waitForTimeout(1200)
  await shot('mixRide')
  assert.equal(await p.locator('#playing').innerText(), '逐浪')
  await click('[data-cmd=next]')
  assert.notEqual(await p.locator('#playing').innerText(), '逐浪')
  await p.keyboard.press('m')
  await listen(false)
  await p.keyboard.press('m')
  await listen(true)
  await p.keyboard.press('Escape')
  await tap('pause')
  await listen(false)
  await tap('resume')
  await listen(true)
  await p.setViewportSize({ width: 900, height: 620 })
  await tap('soundpanel')
  await shot('smallSound')
  await p.keyboard.press('Escape')
  await tap('end')
  await tap('discard')
  await listen(false)
  await p.reload()
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.pace).mix.ambient), 65)
  assert.deepEqual(errors, [])
  console.log(
    'All 10 local MP3s decoded, 5 audible route previews, cue switch, mode, mute/unmute, pause/resume, silence at end and local settings OK',
  )
} finally {
  await browser.close()
}
