import { routes, loadPoint, loadScore, qualify } from './rideMath.js'
export let { length, grade, road, height, base } = routes[0]
export function selectRoute(i) {
  ;({ length, grade, road, height, base } = routes[i])
}
export const fields = {
  rpm: ['踏频', 'rpm'],
  avg: ['平均功率', 'W'],
  hr: ['心率', 'bpm'],
  cal: ['估算消耗', 'kcal'],
  wkg: ['功率体重比', 'W/kg'],
  kj: ['机械功', 'kJ'],
  sp: ['训练负荷', 'SP'],
  core: ['核心体温', '°C'],
  hsi: ['热应激', 'HSI'],
  wp: ['加权功率', 'W'],
  bal: ['左右平衡', '%'],
  avgkg: ['平均功率体重比', 'W/kg'],
  speedAvg: ['平均速度', 'km/h'],
  lapP: ['圈均功率', 'W'],
  lapH: ['圈均心率', 'bpm'],
  lapR: ['圈均踏频', 'rpm'],
  p3: ['3 秒功率', 'W'],
  p10: ['10 秒功率', 'W'],
  p30: ['30 秒功率', 'W'],
  peak: ['峰值功率', 'W'],
  ftp: ['FTP 占比', '%'],
  intensity: ['强度系数', 'IF'],
  avgHr: ['平均心率', 'bpm'],
  avgRpm: ['平均踏频', 'rpm'],
  maxHr: ['最高心率', 'bpm'],
  maxSpeed: ['最高速度', 'km/h'],
  lapSpeed: ['圈均速度', 'km/h'],
  lapDist: ['本圈距离', 'km'],
  lapTime: ['本圈用时', ''],
  alt: ['虚拟海拔', 'm'],
  gain: ['累计爬升', 'm'],
  slope: ['当前坡度', '%'],
  blockP: ['段均功率', 'W'],
  blockR: ['段均踏频', 'rpm'],
  blockH: ['段均心率', 'bpm'],
  accuracy: ['本段达标', '%'],
}
export const initial = ['avg', 'wp', 'speedAvg', 'cal', 'kj', 'sp']
export const fix = (n, k = 0) => (n == null || !Number.isFinite(n) ? '—' : n.toFixed(k))
const mean = (s, k) => (s[k + 'T'] ? s[k] / s[k + 'T'] : null)
export function split(r) {
  return { from: r.total, km0: r.km, w: 0, wT: 0, rpm: 0, rpmT: 0, hr: 0, hrT: 0, hit: 0 }
}
export function init(r) {
  Object.assign(r, {
    gain: 0,
    wpSum: 0,
    wpTime: 0,
    peakHr: null,
    peakSpeed: 0,
    laps: [],
    completed: [],
    blocks: [],
    all: split(r),
    lap: split(r),
    block: split(r),
    tab: 'stats',
    trace: [],
    values: {},
  })
}
export function summarize(r, s) {
  return {
    time: Math.max(0, r.total - s.from),
    km: r.km - s.km0,
    p: mean(s, 'w'),
    hr: mean(s, 'hr'),
    rpm: mean(s, 'rpm'),
    coverage: s.wT / (r.total - s.from || 1),
    cadenceCoverage: s.rpmT / (r.total - s.from || 1),
    hit: s.hit / (r.total - s.from || 1),
  }
}
export function lap(r) {
  if (r.total - r.lap.from < 1) return false
  r.laps.push(summarize(r, r.lap))
  r.lap = split(r)
  return true
}
export function block(r, skip) {
  const res = summarize(r, r.block)
  res.label = r.c.steps[r.i].label
  res.skipped = skip
  res.goal = r.c.steps[r.i].p
  res.i = r.i
  r.blocks.push(res)
  r.completed.push(skip ? 'skip' : res.hit >= 0.8 ? 'star' : 'done')
  r.block = split(r)
}
export function integrate(r, dt, d0, w, rpm, hr, aim, cadence) {
  r.gain += Math.max(0, height(r.km * 1000) - height(d0))
  r.peakSpeed = Math.max(r.speed, r.peakSpeed)
  if (hr != null) r.peakHr = Math.max(hr, r.peakHr || 0)
  const hit = !r.free && !r.c?.test && qualify(w, rpm, aim, cadence) === '保持节奏'
  for (const a of [r.lap, r.all, r.block]) {
    if (hit) a.hit += dt
    for (const [k, v] of Object.entries({ w, rpm, hr })) {
      if (v != null) {
        a[k] += dt * v
        a[k + 'T'] += dt
      }
    }
  }
}
function rolling(r, n) {
  let tot = 0,
    count = 0
  for (let i = r.rows.length - 1; i >= Math.max(0, r.rows.length - n); i--) {
    const v = r.rows[i][3]
    if (v != null) {
      tot += v
      count++
    }
  }
  return count ? tot / count : null
}
export function sample(r) {
  loadPoint(r, r.rows.at(-1)[3])
}
export function values(r, db, w, rpm, hr, bal, core, hsi, clock) {
  const d = r.km * 1000,
    avg = mean(r.all, 'w'),
    wp = r.wpTime ? (r.wpSum / r.wpTime) ** 0.25 : null
  const l = summarize(r, r.lap),
    b = summarize(r, r.block),
    joules = r.energy
  return (r.values = {
    rpm: fix(rpm),
    hr: fix(hr),
    avg: fix(avg),
    cal: r.measured ? fix(joules / 4184 / 0.24) : '—',
    wkg: w == null ? '—' : fix(w / db.weight, 2),
    kj: r.measured ? fix(joules / 1000, 1) : '—',
    sp: wp == null ? '—' : fix(loadScore(r, db.ftp), 1),
    core: fix(core, 2),
    hsi: fix(hsi, 1),
    wp: fix(wp),
    bal: bal == null ? '—' : Math.round(bal) + '/' + (100 - Math.round(bal)),
    avgkg: avg == null ? '—' : fix(avg / db.weight, 2),
    speedAvg: r.total ? fix((d * 3.6) / r.total, 1) : '—',
    lapP: fix(l.p),
    lapH: fix(l.hr),
    lapR: fix(l.rpm),
    lapSpeed: l.time ? fix((l.km * 3600) / l.time, 1) : '—',
    lapTime: clock(l.time),
    lapDist: fix(l.km, 2),
    p3: fix(rolling(r, 3)),
    p10: fix(rolling(r, 10)),
    p30: fix(rolling(r, 30)),
    peak: r.measured ? fix(r.peak) : '—',
    ftp: w == null ? '—' : fix((100 * w) / db.ftp),
    intensity: wp == null ? '—' : fix(wp / db.ftp, 2),
    avgHr: fix(mean(r.all, 'hr')),
    avgRpm: fix(mean(r.all, 'rpm')),
    maxHr: fix(r.peakHr),
    maxSpeed: fix(r.peakSpeed, 1),
    alt: fix(height(d) + base, 1),
    gain: fix(r.gain, 1),
    slope: fix(grade(d), 1),
    blockP: fix(b.p),
    blockR: fix(b.rpm),
    blockH: fix(b.hr),
    accuracy: !r.free && !r.c?.test && b.time ? fix(100 * b.hit) : '—',
  })
}
export const csvColumns = [
  '时间秒',
  '训练段',
  '目标功率W',
  '实际功率W',
  '踏频rpm',
  '速度kmh',
  '距离km',
  '心率bpm',
  '左侧功率占比%',
  '核心体温C',
  '热应激指数',
  '手动圈',
  '虚拟海拔m',
  '爬升m',
  '坡度%',
  'Wkg',
  '加权功率W',
  '训练负荷SP',
  '机械功kJ',
  '估算消耗kcal',
  '速度来源',
  '设备速度kmh',
  '功率数据年龄ms',
  '目标踏频rpm',
  '控制模式',
]
export function csv(a) {
  return (
    '\ufeff' +
    [
      csvColumns.concat('模拟记录').join(','),
      ...a.rows.map((row) =>
        [...csvColumns.map((_, k) => (row[k] === '—' ? null : row[k])), a.demo ? '是' : '否'].join(','),
      ),
    ].join('\n')
  )
}
