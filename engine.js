import { planned } from './rideMath.js'
export { zone } from './rideMath.js'
const ramp = (m, from, to, n, label = '热身') =>
  Array.from({ length: n }, (_, i) => [m / n, Math.round(from + ((to - from) * i) / (n - 1)), label, 85])
const loop = (n, ...items) => Array.from({ length: n }, () => items).flat()
const easy = (m, p = 52) => [m, p, '恢复', 85]
function course(name, type, level, info, blocks) {
  let duration = 0
  const steps = blocks.map(([m, p, label, rpm = 90]) => {
    let s = { start: duration, d: Math.round(m * 60), p, label, rpm }
    duration += s.d

    return s
  })
  return {
    name,
    type,
    level,
    info,
    steps,
    duration,
    stress: null,
  }
}
// Preserve original course positions 0–9 for old activities and drafts.
// Filling longer variants with aerobic riding keeps the hard sets bounded.
export const durations = [90, 105, 120]
const sessions = [
  [
    '甜区间歇',
    '节奏',
    3,
    '3 组 12 分钟甜区，组间轻松踩踏 5 分钟。',
    () => [...loop(2, [12, 90, '甜区'], easy(5)), [12, 90, '甜区']],
  ],
  [
    '轻松恢复',
    '恢复',
    1,
    '用轻齿比放松踩踏，交替练习两种舒适踏频。',
    () => loop(4, [8, 52, '轻松骑', 82], [4, 49, '舒展', 88]),
  ],
  [
    '有氧耐力',
    '耐力',
    2,
    '连续有氧骑行，每 10 分钟小幅切换功率。',
    () => loop(3, [10, 67, '耐力', 85], [10, 72, '耐力', 90]),
  ],
  [
    '高踏频练习',
    '技巧',
    2,
    '两组各 6 次转速练习，快速段保持上身稳定。',
    () => loop(2, ...loop(6, [1, 74, '高踏频', 105], [2, 62, '回稳', 85]), [5, 68, '有氧', 87]),
  ],
  [
    '阈值突破',
    '阈值',
    4,
    '3 组 10 分钟阈值输出，组间恢复 6 分钟。',
    () => [...loop(2, [10, 99, '阈值'], easy(6)), [10, 99, '阈值']],
  ],
  [
    '渐进爬坡',
    '力量',
    3,
    '三段阶梯爬坡，坐姿逐级加力，坡顶放松。',
    () => loop(3, ...[70, 78, 86, 92].map((p) => [3, p, '爬坡', 72]), easy(4)),
  ],
  [
    'VO₂ Max 间歇',
    '高强度',
    5,
    '5 轮 3 分钟高强度间歇，余下时间稳定有氧骑。',
    () => loop(5, [3, 113, '高强度', 96], easy(3)),
  ],
  [
    '节奏巡航',
    '节奏',
    3,
    '两段 20 分钟巡航，后一段稍微提高功率。',
    () => [[20, 80, '巡航'], easy(6), [20, 84, '巡航']],
  ],
  [
    '越阈交替',
    '阈值',
    4,
    '三组阈下与阈上交替，每组含三次短加速。',
    () => loop(3, ...loop(3, [2, 92, '阈下'], [1, 106, '阈上', 95]), easy(5)),
  ],
  [
    '短冲刺训练',
    '高强度',
    5,
    '两组各 5 次短冲刺，每次发力 20 秒。',
    () => loop(2, ...loop(5, [1 / 3, 135, '冲刺', 105], easy(8 / 3)), [6, 64, '耐力', 85]),
  ],
  [
    '负分段耐力',
    '耐力',
    2,
    '由轻到重分成四段，末段保持平稳输出。',
    (n) => [60, 64, 69, 74].map((p, i) => [(n - 20) / 4, p, '递进 ' + (i + 1), 85 + i * 2]),
  ],
  [
    '起伏公路',
    '节奏',
    3,
    '六组缓坡、坡顶提速与下坡回稳，练习变速。',
    () => loop(6, [4, 78, '缓坡', 81], [1, 93, '坡顶', 94], [4, 63, '下坡', 89]),
  ],
  [
    '踏频金字塔',
    '技巧',
    2,
    '功率不变，踏频从 75 逐级升至 105 再回落。',
    () => loop(3, ...[75, 85, 95, 105, 95, 85, 75].map((r) => [2, 68, '转速阶梯', r]), [3, 61, '回稳', 85]),
  ],
  [
    '长坡巡航',
    '力量',
    3,
    '两段 18 分钟坐姿长坡，坡间轻松转动双腿。',
    () => [[18, 78, '长坡', 76], easy(7), [18, 82, '长坡', 74]],
  ],
  [
    '耐力收尾',
    '耐力',
    3,
    '先保持耐力输出，最后用两段节奏骑收尾。',
    (n) => [[n - 46, 67, '基础耐力', 86], [10, 80, '节奏', 90], easy(6), [10, 85, '节奏', 92]],
  ],
]
export function plan(index, lv = 2, ftp = 200, minutes = 90) {
  if (!durations.includes(minutes) || !sessions[index] || ![1, 2, 3, 4, 5].includes(lv))
    throw Error('无效课程参数')
  const [name, type, level, description, build] = sessions[index]
  const work = build(minutes),
    gentle = index === 1
  const extra = minutes - 20 - work.reduce((sum, [m]) => sum + m, 0)
  const pre = Math.floor(extra * 0.45),
    post = Math.round(extra - pre)
  const cruise = (m) => (m > 0 ? [[m, gentle ? 49 : 65, gentle ? '轻松骑' : '基础耐力', 85]] : [])
  const off = lv - 2
  const blocks = [
    ...ramp(12, gentle ? 35 : 45, gentle ? 50 : 70, 5),
    ...cruise(pre),
    ...work,
    ...cruise(post),
    ...ramp(8, gentle ? 50 : 60, 40, 4, '放松'),
  ]
  const adjusted = blocks.map(([m, p, label, rpm = 90]) => {
    if (['热身', '放松', '恢复'].includes(label)) return [m, p, label, rpm]
    const delta = gentle ? off : p > 105 ? 2 * off : off
    return [m, p + delta, label, rpm + (index === 3 && label === '高踏频' ? off : 0)]
  })
  const c = course(name, type, level, description, adjusted)
  if (c.duration !== minutes * 60 || c.steps.some((s) => s.d <= 0)) throw Error('课程时长错误 ' + name)
  c.minutes = minutes
  c.lv = lv
  c.stress = planned(c.steps, ftp)
  return c
}
export const courses = sessions.map((_, i) => plan(i))
export const ftpTest = course(
  'FTP 测试',
  '测试',
  5,
  '15 分钟热身、5 分钟预备发力、5 分钟恢复。随后自主配速 20 分钟，最后放松 5 分钟。',
  [
    ...ramp(15, 45, 75, 5),
    [5, 105, '预备发力'],
    easy(5),
    [20, 100, '自主测试'],
    ...ramp(5, 60, 40, 5, '放松'),
  ],
)
ftpTest.test = true
ftpTest.steps.find((s) => s.label === '自主测试').open = true
export function estimateFTP(ride) {
  if (!ride.c?.test || ride.demo || ride.testInvalid || ride.skipped) return null
  const j = ride.c.steps.findIndex((s) => s.open)
  const samples = ride.rows.filter((row) => row[1] === j + 1)
  if (
    samples.length !== 1200 ||
    samples.some(
      (row, i) =>
        row[3] == null ||
        !Number.isFinite(row[3]) ||
        row[0] !== ride.c.steps[j].start + i + 1 ||
        row[22] == null ||
        row[22] > 2200,
    )
  )
    return null
  const mean = samples.reduce((t, row) => t + row[3], 0) / 1200
  if (mean <= 0) return null
  return { mean: Math.round(mean), ftp: Math.round(mean * 0.95) }
}
export function decode(id, bytes, prev = {}) {
  const b = new DataView(Uint8Array.from(bytes).buffer),
    flags = id === '2A5B' ? b.getUint8(0) : b.getUint16(0, true)
  let data = {},
    o = 2
  const u = () => {
    o += 2
    return b.getUint16(o - 2, true)
  }
  const power = () => {
    o += 2
    return Math.max(0, b.getInt16(o - 2, true))
  }
  const crank = () => {
    const rev = u(),
      t = u(),
      dt = (t - prev.t) & 65535
    if (prev.rev != null && dt) data.rpm = (((rev - prev.rev) & 65535) * 61440) / dt
    Object.assign(prev, { rev, t })
  }
  if (id === '2A5B') {
    o = 1 + (flags & 1 ? 6 : 0)
    if (flags & 2) crank()
  } else if (id === '2AD2') {
    if (!(flags & 1)) data.speed = u() / 100
    if (flags & 2) o += 2
    if (flags & 4) data.rpm = u() / 2
    if (flags & 8) o += 2
    if (flags & 16) o += 3
    if (flags & 32) o += 2
    if (flags & 64) data.w = power()
    if (flags & 128) o += 2
    if (flags & 256) o += 5
    if (flags & 512) data.hr = b.getUint8(o)
  } else if (id === '2A63') {
    data.w = power()
    if (flags & 1) {
      const pct = b.getUint8(o++) / 2
      if (flags & 2 && pct <= 100) data.bal = pct
    }
    if (flags & 4) o += 2
    if (flags & 16) o += 6
    if (flags & 32) crank()
  }
  if (data.hr === 0 || data.hr === 255) delete data.hr
  if (data.rpm > 240) delete data.rpm
  if (data.speed > 140) delete data.speed
  if (data.w > 3000) delete data.w
  return data
}
export const target = (s, ftp, bias) => Math.round((s.p * ftp * bias) / 10000)
export const clock = (s) =>
  [Math.floor(s / 60), Math.floor(s % 60)].map((n) => String(n).padStart(2, '0')).join(':')
export function decodeAux(kind, bytes) {
  const view = new DataView(Uint8Array.from(bytes).buffer),
    f = view.getUint8(0)
  if (kind === 'hr') {
    const bpm = f & 1 ? view.getUint16(1, true) : view.getUint8(1)
    return { hr: bpm > 0 && bpm < 255 && (f & 6) !== 4 ? bpm : null }
  }
  if (kind === 'lr') return { bal: decode('2A63', bytes).bal ?? null }
  if (kind !== 'core') return {}
  const raw = view.getInt16(1, true)
  let offset = 3 + (f & 1 ? 2 : 0) + (f & 2 ? 2 : 0) + (f & 4 ? 1 : 0)
  const hr = f & 16 ? view.getUint8(offset++) : null
  const hsi = f & 32 ? view.getUint8(offset) : null
  return {
    core: raw === 32767 ? null : f & 8 ? ((raw / 100 - 32) * 5) / 9 : raw / 100,
    hr: hr && hr < 255 ? hr : null,
    hsi: hsi != null && hsi !== 255 ? hsi / 10 : null,
  }
}
