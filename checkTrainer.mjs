import assert from 'node:assert/strict'
import { TrainerData } from './trainer.js'
import { command, feature } from './rideMath.js'
import { chromium } from 'playwright-core'
const trainer = new TrainerData()
trainer.ingest('2A5B', [3, 0, 0, 0, 0, 0, 0, 255, 255, 0, 254], 0)
trainer.ingest('2A5B', [2, 0, 0, 0, 2], 1000)
trainer.ingest('2AD2', [0, 0, 184, 11], 1000)
trainer.ingest('2A63', [32, 0, 202, 0, 7, 0, 1, 0], 1100)
assert.equal(trainer.select(1100).rpm.value, 60)
assert.equal(trainer.select(1100).speed.value, 30)
assert.equal(trainer.select(1100).w.value, 202)
trainer.ingest('2AD2', [65, 0, 211, 0], 1300)
trainer.ingest('2AD2', [64, 0, 3], 1400)
trainer.ingest('2A63', [0, 0, 230, 0], 1800)
assert.equal(trainer.select(2000).w.value, 211)
assert.equal(trainer.select(3400).w.value, 230)
trainer.restrict(['2AD2'])
assert.equal(trainer.select(3500).rpm, undefined)
trainer.ingest('2AD2', [68, 0, 184, 11, 0, 0, 0, 0], 3600)
trainer.ingest('2A63', [0, 0, 240, 0], 3800)
assert.equal(trainer.select(3800).w.value, 0)
assert.throws(() => command('brake', 500, { lo: 0, hi: 500, step: 1 }, true))
assert.deepEqual(feature([0, 0, 0, 0, 12, 32, 0, 0]), { erg: true, sim: true, brake: true })
console.log(
  'CPS+CSC crank isolation, CSC rollover, FTMS split/truncated fields, priority, fallback and valid zero OK',
)
const b = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await b.newPage({ viewport: { width: 1360, height: 850 }, offline: true })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() => {
    window.webkit = {
      messageHandlers: {
        pace: {
          postMessage(m) {
            messages.push(m)
          },
        },
      },
    }
    window.messages = []
    window.writes = () => messages.filter((x) => x.op === 'write').map((x) => x.bytes)
    window.setInterval = (cb) => {
      window.tick = cb
      return 1
    }
    window.t = 10000
    performance.now = () => t
    window.tap = (a) =>
      document
        .querySelector((document.querySelector('aside').hidden ? 'main ' : 'aside ') + '[data-a="' + a + '"]')
        .click()
    window.data = (key, bytes) => ble('data', { key, bytes })
    window.reply = (c, r = 1) => data('2AD9', [128, c, r])
    window.list = () => {
      ble('found', { id: 'cps-2233', name: '功率设备 · 模拟', profiles: ['CPS'] })
      ble('found', { id: 'mixed-7788', name: '智能骑行台 · 模拟', profiles: ['FTMS', 'CPS', 'CSC'] })
      ble('found', { id: 'other-9900', name: '智能单车 · 模拟', profiles: ['FTMS'] })
    }
  })
  const act = (v) => p.evaluate(v)
  await p.goto('file://' + process.cwd() + '/index.html')
  await act("tap('devices');tap('expanded')")
  assert.equal(await act('messages.at(-1).expanded'), true)
  await act("tap('rescan');list()")
  assert.ok((await p.locator('#results button').last().innerText()).includes('CPS'))
  await p.screenshot({ path: 'trainer-scan.png' })
  await act(
    "tap('connect-cps-2233');ble('ready',{name:'功率设备 · 模拟',can:false,ftms:false,streams:['2A63']});data('2A63',[0,0,225,0]);tap('close');tap('start')",
  )
  assert.equal(await p.locator('[data-a=control-erg]').isDisabled(), true)
  await act("tap('layout-2');tap('real');tick();tap('end');tap('discard')")
  assert.deepEqual(await act('writes()'), [])
  await act(
    "ble('lost',{msg:'断开'});tap('devices');list();tap('connect-mixed-7788');ble('ready',{name:'智能骑行台 · 模拟',can:false,ftms:false,streams:['2A63']});data('2A63',[0,0,204,0]);ble('streams',{ftms:true,can:true,streams:['2AD2','2A63','2A5B','2AD9','2ADA']});data('2AD2',[0,0,208,7]);data('2A5B',[2,1,0,0,0]);data('2A5B',[2,4,0,0,8])",
  )
  assert.match(await p.innerText('#live'), /204.*90.*20.0/s)
  assert.match(await p.innerText('#sources'), /CPS.*CSC/s)
  assert.match(await p.innerText('#capText'), /只读/)
  await act(
    "ble('properties',{properties:{'2ACC':[0,0,0,0,12,32,0,0],'2AD6':[10,0,100,0,5,0],'2AD8':[30,0,232,3,1,0]}})",
  )
  assert.match(await p.innerText('#capText'), /ERG.*SIM/)
  await p.screenshot({ path: 'trainer-mixed.png' })
  await act(
    "tap('close');tap('start');tap('control-erg');tap('real');reply(0);reply(7);reply(5);data('2ADA',[255])",
  )
  assert.match(await p.innerText('article'), /收回控制权/)
  const n = await act('writes().length')
  await act("tap('resume');tick();tap('end');tap('discard')")
  assert.equal(await act('writes().length'), n)
  await act(
    "tap('free');tap('control-brake');document.querySelector('#brake8').click();tap('real');reply(0);reply(7)",
  )
  assert.deepEqual(await act('writes().at(-1)'), [4, 10])
  await act("reply(4);ble('streams',{can:false,ftms:false,streams:['2A63']})")
  assert.match(await p.innerText('article'), /只读模式/)
  await act("tap('end');tap('discard');tap('devices')")
  assert.match(await p.innerText('#capText'), /CPS.*只读/)
  assert.deepEqual(errors, [])
  console.log(
    'Generic scan, read-only CPS, late FTMS, CSC supplement, 0xFF control loss, read-only resume, 8-bit resistance, service drop OK',
  )
} finally {
  await b.close()
}
