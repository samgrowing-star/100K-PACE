import { S, axles, bb } from './gear.js'
assert.ok(Math.abs(axles[1] - axles[0] - 0.979) < 1e-8)
assert.ok(Math.abs(Math.hypot(axles[1] - bb[2], S.wheel - bb[1]) - 0.41) < 1e-8)
assert.equal(S.stack, 0.52)
assert.equal(S.reach, 0.389)
console.log('RCR-F S geometry OK')
import * as metrics from './metrics.js'
import { decodeAux, clock } from './engine.js'
assert.equal(Object.keys(metrics.fields).length, 36)
assert.deepEqual(decodeAux('hr', [0, 144]), { hr: 144 })
assert.deepEqual(decodeAux('hr', [1, 170, 0]), { hr: 170 })
assert.deepEqual(decodeAux('hr', [4, 130]), { hr: null })
assert.deepEqual(decodeAux('lr', [3, 0, 230, 0, 98]), { bal: 49 })
assert.deepEqual(decodeAux('lr', [1, 0, 230, 0, 98]), { bal: null })
assert.deepEqual(decodeAux('core', [55, 116, 14, 11, 0, 22, 0, 3, 130, 23]), { core: 37, hr: 130, hsi: 2.3 })
assert.equal(decodeAux('core', [8, 132, 38]).core, 37)
assert.equal(decodeAux('core', [0, 255, 127]).core, null)
let run = { km: 0, total: 0, energy: 0, measured: 0, rows: [], peak: 200, speed: 36 }
metrics.init(run)
for (let j = 1; j <= 3600; j++) {
  const d = run.km * 1000
  run.km = j / 100
  run.total++
  run.energy += 200
  run.measured++
  run.rows.push([j, 1, 200, 200, 90, 36, run.km, 145])
  metrics.integrate(run, 1, d, 200, 90, 145, 200, 90)
  metrics.sample(run)
  if (j === 2400) metrics.lap(run)
}
const v = metrics.values(run, { weight: 80, ftp: 200 }, 200, 90, 145, 49, 37, 2.3, clock)
for (let [field, x] of Object.entries({
  p30: '200',
  lapH: '145',
  lapP: '200',
  lapR: '90',
  lapDist: '12.00',
  lapTime: '20:00',
  avgkg: '2.50',
  avg: '200',
  wp: '200',
  kj: '720.0',
  sp: '100.0',
  intensity: '1.00',
  speedAvg: '36.0',
  accuracy: '100',
  bal: '49/51',
}))
  assert.equal(v[field], x, field)
assert.ok(run.gain > 160 && run.gain < 240)
assert.equal(
  metrics
    .csv({ rows: [[1, 1, 155, 140, 88, 35, 2]], demo: false })
    .split('\n')[1]
    .split(',').length,
  26,
)
console.log('36 metrics, steady FTP hour, lap/reset, accessory decoders, legacy CSV OK')
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { courses, decode } from './engine.js'
import { feature, command, planned, routes, qualify } from './rideMath.js'
import { plan } from './engine.js'
import { insights, overview, report } from './analysis.js'
assert.equal(courses.length, 15)
const reference = {
  time: 3600,
  km: 36,
  rows: run.rows,
  course: 1,
  lv: 2,
  free: true,
  route: 1,
  avg: 200,
  peak: 200,
  weight: 70,
  ftp: 200,
  demo: false,
  complete: true,
  id: Date.now(),
}
const older = { ...reference, lv: 4, course: 2, id: reference.id - 86400000 }
assert.ok(report(reference, [reference, older]).includes('上次同项目 · '))
assert.ok(report(reference, [reference, { ...older, route: 0 }]).includes('暂无更早'))
const history = Array.from({ length: 12 }, (_, i) => ({ ...reference, id: reference.id - 4 * i * 86400000 }))
assert.ok(overview({ history, ftp: 200, weight: 70 }).includes('长期负荷 CTL'))
assert.ok(
  !overview({ history: history.map((a) => ({ ...a, demo: true })), ftp: 200, weight: 70 }).includes(
    '长期负荷 CTL',
  ),
)
console.log('Same-route free comparison, 42-day load gate and demo exclusion OK')
assert.equal(qualify(90, 90, 100, 90), '保持节奏')
assert.equal(qualify(110, 80, 100, 90), '保持节奏')
assert.equal(qualify(100, null, 100, 90), '踏频缺失')
assert.deepEqual(command('sim', 10.11), command('sim', 8))
assert.deepEqual(command('sim', -1.5), [17, 0, 0, 106, 255, 40, 45])
for (const route of routes) {
  assert.ok(Math.abs(route.height(route.length) - route.height(0)) < 1e-6)
  for (let d = 0; d < route.length; d += 5) assert.ok(Math.abs(route.grade(d)) < 11)
}
for (const minutes of [90, 105, 120])
  for (let i = 0; i < courses.length; i++)
    for (let lv = 1; lv <= 5; lv++) {
      const c = plan(i, lv, 217, minutes)
      assert.equal(c.duration, minutes * 60)
      const rows = c.steps.flatMap((s) =>
        Array.from({ length: s.d }, (_, j) => [
          s.start + j + 1,
          0,
          Math.round((217 * s.p) / 100),
          Math.round((217 * s.p) / 100),
          s.rpm,
          0,
          0,
          null,
          null,
          null,
          null,
          1,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          '虚拟',
          0,
          null,
          s.rpm,
        ]),
      )
      const stats = insights({ rows, ftp: 217 })
      assert.equal(+stats.sp.toFixed(1), c.stress)
      assert.equal(stats.hits, 100)
      assert.equal(rows.length, c.duration)
    }
import { ftpTest, estimateFTP } from './engine.js'
assert.equal(ftpTest.duration, 3000)
const testRows = Array.from({ length: 1200 }, (_, i) => {
  const r = [1501 + i, 8, null, 220]
  r[22] = 500
  return r
})
const cleanTest = { c: ftpTest, rows: testRows }
assert.deepEqual(estimateFTP(cleanTest), { mean: 220, ftp: 209 })
for (const bad of [{ demo: true }, { testInvalid: true }, { rows: testRows.slice(1) }, { skipped: true }])
  assert.equal(estimateFTP({ ...cleanTest, ...bad }), null)
testRows[17][22] = 3000
assert.equal(estimateFTP(cleanTest), null)
console.log('FTP test, invalid gaps, incomplete and simulated records OK')
console.log('5 route profiles and 225 course variants, exact-target SP, 100% hit coverage OK')
assert.deepEqual(decode('2AD2', [68, 0, 184, 11, 180, 0, 220, 0]), { w: 220, rpm: 90, speed: 30 })
assert.deepEqual(
  decode('2AD2', [255, 3, 0, 0, 190, 0, 0, 0, 1, 2, 3, 1, 0, 45, 1, 0, 0, 1, 2, 3, 4, 5, 175]),
  { w: 301, rpm: 95, hr: 175 },
)
let state = {}
assert.deepEqual(decode('2A63', [32, 0, 100, 0, 255, 255, 0, 254], state), { w: 100 })
assert.deepEqual(decode('2A63', [32, 0, 255, 0, 0, 0, 0, 2], state), { w: 255, rpm: 60 })
assert.throws(() => decode('2AD2', [64, 0, 1]))
console.log('FTMS/CPS decode including optional fields, rollover and malformed packet OK')
let b = await chromium.launch({ channel: 'chrome', headless: true })
try {
  let p = await b.newPage({ viewport: { width: 1360, height: 850 }, offline: true })
  let errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() => {
    window.messages = []
    window.webkit = {
      messageHandlers: {
        pace: {
          postMessage(m) {
            if (m.op === 'checkpoint') return
            if (m.op === 'save') messages = window.messages = messages.filter((v) => v.op !== 'save')
            messages.push(m)
          },
        },
      },
    }
    window.setInterval = (f) => {
      window.tick = f
    }
    window.t = 10000
    window.performance.now = () => window.t
    window.go = (n) => {
      while (n--) {
        window.t += 1000
        window.tick()
      }
    }
    window.clicker = (a) =>
      document
        .querySelector(document.querySelector('aside').hidden ? 'main' : 'aside')
        .querySelector('[data-a="' + a + '"]')
        .click()
    window.reply = (c, r = 1) => ble('data', { key: '2AD9', bytes: [128, c, r] })
    window.sensor = () => ble('data', { key: '2AD2', bytes: [68, 0, 184, 11, 180, 0, 220, 0] })
    window.writes = () => messages.filter((m) => m.op === 'write').map((m) => m.bytes)
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(t, self, a) {
        return a[0] === 'webgl2' ? null : Reflect.apply(t, self, a)
      },
    })
  })
  await p.goto('file://' + process.cwd() + '/index.html')
  const click = (a) => p.evaluate((a) => clicker(a), a)
  const check = (s) => p.evaluate(s)
  assert.equal(await p.locator('.card').count(), courses.length)
  await click('minutes-105')
  assert.equal(
    await p
      .locator('.card .meta')
      .first()
      .innerText()
      .then((s) => s.includes('105 分钟')),
    true,
  )
  await click('start')
  await click('minutes-120')
  await click('lv-5')
  assert.ok((await p.innerText('aside')).includes('120 分钟'))
  await click('close')
  await click('minutes-90')
  for (let [i, c] of courses.entries()) {
    assert.equal(
      c.duration,
      c.steps.reduce((s, v) => s + v.d, 0),
    )
    if (i) await click('pick-' + i)
    await click('start')
    await click('demo')
    await check('go(' + c.duration + ')')
    let r = await check("JSON.parse(messages.filter(m=>m.op==='save').at(-1).json).history[0]")
    assert.equal(r.time, c.duration)
    assert.equal(r.complete, true)
    assert.equal(insights(r).hits, 100)
    assert.equal(r.course, i)
    assert.equal(r.demo, true)
    assert.ok(r.km > 1)
    assert.equal(r.rows.length, c.duration)
    for (const s of c.steps) assert.equal(r.rows.find((r) => r[0] === s.start + 1)[2], s.p * 2)
    await click('close')
    console.log(c.name, c.steps.length, c.duration / 60, 'min', r.avg, 'W OK')
  }
  await click('history')
  assert.equal(await p.locator('.record').count(), courses.length)
  await click('summary-0')
  await click('export-0')
  assert.ok(await check("messages.at(-1).csv.includes('时间秒')"))
  await click('delete-0')
  await click('remove-0')
  assert.equal(await p.locator('.record').count(), courses.length - 1)
  await click('home')
  for (const n of [105, 120]) {
    await click('minutes-' + n)
    await click('start')
    await click('lv-4')
    await click('demo')
    await check('go(' + n * 60 + ')')
    const r = await check("JSON.parse(messages.filter(m=>m.op==='save').at(-1).json).history[0]")
    assert.equal(r.time, n * 60)
    assert.equal(r.rows.length, n * 60)
    assert.equal(r.minutes, n)
    assert.equal(r.complete, true)
    assert.equal(r.lv, 4)
    assert.equal(r.rows.at(-1)[0], n * 60)
    await click('close')
    console.log(n + ' min Lv4 full simulation, rows and save OK')
  }
  await click('minutes-90')
  await click('settings')
  await p.fill('#ftp', '250')
  await click('save')
  await click('pick-0')
  await click('devices')
  await check(
    "ble('found',{name:'ThinkRider XXPRO',id:'abc-def',match:true});clicker('connect-abc-def');ble('ready',{name:'ThinkRider XXPRO',can:true,ftms:true,properties:{'2ACC':[0,0,0,0,8,0,0,0]}});sensor()",
  )
  assert.ok((await p.innerText('#live')).includes('220'))
  await click('close')
  await click('start')
  await check("clicker('control-erg');clicker('real');reply(0);reply(7);reply(5);go(2)")
  assert.deepEqual(await check('writes()'), [[0], [7], [5, 113, 0]])
  assert.equal(await p.innerText('#watts'), '220')
  await p.keyboard.press('ArrowUp')
  await check('reply(5)')
  assert.deepEqual(await check('writes().at(-1)'), [5, 118, 0])
  await p.keyboard.press('Space')
  assert.deepEqual(await check('writes().at(-1)'), [8, 1])
  await check('reply(8);go(5);sensor()')
  await p.keyboard.press('Space')
  await check('reply(0);reply(7);reply(5);go(1)')
  assert.equal(await p.innerText('#m2'), '00:03')
  await click('skip')
  await check('reply(5,4)')
  assert.ok((await p.innerText('article')).includes('骑行台控制未确认'))
  await click('resume')
  await check('go(9)')
  assert.ok((await p.innerText('article')).includes('未收到功率'))
  await check("sensor();clicker('resume');go(1);ble('lost',{msg:'断开'})")
  assert.ok((await p.innerText('article')).includes('连接中断'))
  await click('end')
  await click('finish')
  assert.equal(
    await check("JSON.parse(messages.filter(m=>m.op==='save').at(-1).json).history[0].demo"),
    false,
  )
  assert.deepEqual(errors, [])
  console.log('mock BLE, power/ERG, pause/resume, rejection, stale data, disconnect, history/CSV OK')
  await click('close')
  await click('devices')
  for (let [kind, bytes] of [
    ['hr', [0, 144]],
    ['lr', [3, 0, 230, 0, 98]],
    ['core', [32, 116, 14, 23]],
  ]) {
    await click('aux-' + kind)
    await p.evaluate(
      ({ kind, bytes }) => {
        ble('auxFound', { kind, id: 'a1', name: 'Sensor' })
        clicker('pairaux-a1')
        ble('auxReady', { kind, name: 'Sensor' })
        ble('auxData', { kind, bytes })
      },
      { kind, bytes },
    )
    assert.ok((await p.innerText('#auxValue')).length > 2)
    await click('close')
  }
  await check(
    "ble('found',{name:'XXPRO',id:'test',match:true});clicker('connect-test');ble('ready',{name:'XXPRO',can:true,ftms:true,properties:{'2ACC':[0,0,0,0,8,0,0,0]}});sensor()",
  )
  await click('close')
  await click('start')
  await click('real')
  await check('window.t+=3100;tick()')
  assert.equal(await p.innerText('#m5'), '144')
  await p.keyboard.press('Tab')
  assert.ok((await p.innerText('#lapNow')).includes('00:00'))
  await click('data')
  assert.equal(await p.locator('.detailsGrid .cell').count(), 36)
  assert.equal(await p.innerText('.detailsGrid [data-k=bal]'), '49/51')
  assert.equal(await p.innerText('.detailsGrid [data-k=hsi]'), '2.3')
  await p.selectOption('#slot0', 'core')
  await click('apply')
  assert.equal(await p.innerText('.tiles [data-k=core]'), '37.00')
  await check('for(let i=0;i<17;i++){sensor();go(1)}')
  assert.equal(await p.innerText('#m5'), '—')
  assert.equal(await p.innerText('.tiles [data-k=core]'), '—')
  await click('tab-blocks')
  assert.equal(await p.locator('.stepRow.active').count(), 1)
  await click('skip')
  assert.ok((await p.innerText('#stage')).includes('2 / ' + courses[0].steps.length))
  await click('end')
  await click('finish')
  const rec = await check("JSON.parse(messages.filter(m=>m.op==='save').at(-1).json).history[0]")
  assert.equal(rec.laps.length, 2)
  assert.equal(rec.rows.length, 20)
  assert.equal(rec.rows[0].length, 25)
  assert.deepEqual(rec.rows[0].slice(7, 12), [144, 49, '37.00', '2.3', 1])
  assert.equal(rec.rows.at(-1)[7], null)
  assert.equal(rec.rows.at(-1)[11], 2)
  assert.deepEqual(errors, [])
  console.log(
    'UI sensor pairing, expiration, 36-field panel, slot selection, manual laps, steps, CSV rows OK',
  )
  await click('fit-0')
  fs.writeFileSync('test-record.fit', Buffer.from(await check('messages.at(-1).csv'), 'base64'))
  await click('tcx-0')
  fs.writeFileSync('test-record.tcx', await check('messages.at(-1).csv'))
  await click('close')
  await click('trends')
  assert.ok((await p.innerText('main')).includes('个人最佳功率'))
  await click('home')
  await click('start')
  assert.ok(await p.locator('[data-a="control-sim"]').isDisabled())
  await check(
    "ble('properties',{properties:{'2ACC':[0,0,0,0,12,32,0,0],'2AD6':[10,0,100,0,5,0],'2AD8':[30,0,232,3,1,0]}})",
  )
  assert.equal(await p.locator('[data-a="control-sim"]').isDisabled(), false)
  await check("clicker('control-sim');sensor();clicker('real');reply(0);reply(7);reply(17)")
  assert.equal((await check('writes().at(-1)'))[0], 17)
  await check("clicker('pause');reply(8);clicker('end');clicker('discard')")
  await check("clicker('free');clicker('control-brake');sensor();clicker('real');reply(0);reply(7);reply(4)")
  assert.deepEqual(await check('writes().at(-1)'), [4, 10, 0])
  await p.keyboard.press('BracketRight')
  assert.deepEqual(await check('writes().at(-1)'), [4, 15, 0])
  await check('reply(4);go(1)')
  assert.ok(await p.locator('[data-a="brakedown"]').isVisible())
  await click('brakedown')
  assert.deepEqual(await check('writes().at(-1)'), [4, 10, 0])
  await check("reply(4);clicker('end');reply(8);clicker('discard')")
  await check(
    "clicker('start');clicker('control-erg');sensor();clicker('real');reply(0);reply(7);reply(5);for(let i=0;i<5;i++){ble('data',{key:'2AD2',bytes:[68,0,184,11,40,0,120,0]});go(1)}",
  )
  assert.ok((await p.innerText('aside')).includes('低踏频'))
  assert.deepEqual(await check('writes().at(-1)'), [8, 1])
  await check("reply(8);clicker('end');clicker('discard');clicker('ftpTest')")
  assert.ok(await p.locator('[data-a="control-erg"]').isDisabled())
  await check("sensor();clicker('real');for(let i=0;i<1501;i++){sensor();go(1)}")
  assert.equal(await p.innerText('#hint'), '自主配速')
  await check('for(let i=0;i<1499;i++){sensor();go(1)}')
  assert.ok((await p.innerText('article')).includes('209 W'))
  assert.equal(await check("JSON.parse(messages.filter(m=>m.op==='save').at(-1).json).ftp"), 250)
  await check("clicker('close');ble('lost',{msg:'断开'})")
  console.log('FTP mock trainer 220W x 1200s = 209W estimate, stored FTP unchanged OK')
  await check(
    "clicker('start');clicker('route-4');clicker('lv-5');clicker('demo');go(33);clicker('pause');clicker('saveDraft');clicker('recover');clicker('restore');go(14)",
  )
  assert.equal(await p.innerText('#m2'), '00:47')
  await check("clicker('end');clicker('discard');clicker('free');clicker('route-3');clicker('demo');go(4000)")
  assert.ok((await p.innerText('aside')).includes('训练完成'))
  await check("clicker('close');clicker('free');clicker('demo');go(15)")
  assert.ok((await p.innerText('#signal')).includes('影子'))
  await check("clicker('end');clicker('discard')")
  assert.deepEqual(errors, [])
  console.log(
    'SIM, resistance, low-cadence release, free-route finish, ghost, report export, draft restart OK',
  )
} finally {
  await b.close()
}
