import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage({
    viewport: { width: 1520, height: 948 },
    deviceScaleFactor: 1.25,
    offline: true,
  })
  let errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300))
    if (m.type() === 'warning') console.log(m.text().slice(0, 180))
  })
  await p.goto('file://' + process.cwd() + '/index.html')
  const shot = async (name) => {
    await p.waitForTimeout(950)
    await p.screenshot({ path: name + '.png' })
  }
  const tap = (a) =>
    p
      .locator('[data-a="' + a + '"]')
      .first()
      .click()
  await shot('kit-top')
  await tap('start')
  await shot('kit-setup')
  await tap('demo')
  await shot('kit-ride')
  for (let i = 1; i <= 5; i++) {
    await p.keyboard.press('c')
    await p.waitForTimeout(360)
    if (i > 2) {
      await p
        .locator('#toast')
        .waitFor({ state: 'hidden', timeout: 5500 })
        .catch(() => {})
      await shot('kit-' + i)
    }
  }
  assert.deepEqual(errors, [])
  console.log('Offline gear and 6 views OK')
} finally {
  await browser.close()
}
