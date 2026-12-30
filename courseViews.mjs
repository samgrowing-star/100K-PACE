import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await b.newPage({ viewport: { width: 1410, height: 940 }, offline: true })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('file://' + process.cwd() + '/index.html')
  const shot = async (name, fullPage = false) => {
    await p.waitForTimeout(230)
    await p.screenshot({ path: name + '.png', fullPage })
  }
  const tap = (a) =>
    p
      .locator('[data-a="' + a + '"]')
      .first()
      .click()

  await shot('long-home', true)
  await tap('ftpTest')
  await shot('long-ftp')
  await tap('close')
  await tap('minutes-120')
  await tap('start')
  await shot('long-start')
  await p.locator('aside [data-a=minutes-105]').click()
  await tap('close')
  await p.reload()
  console.log(await p.innerText('#hero'), await p.innerText('#plans .on'))
  assert.equal(await p.innerText('#plans .on'), '105 分钟')
  assert.equal(await p.innerText('#hero .stats b'), '105')
  for (let [width, height] of [
    [900, 620],
    [1024, 690],
    [1181, 791],
    [1440, 900],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height })
    const v = await p.evaluate(() => ({
      body: document.body.scrollWidth,
      filters: document.querySelector('#filters').getBoundingClientRect().right,
    }))
    console.log(width, v)
    assert.ok(v.filters <= width)
    if (width === 900) await shot('long-small')
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
