export const bands = [55, 75, 90, 105, 120, 150, Infinity]
export const colors = ['#aec4db', '#4eafff', '#40dfae', '#ffdb5a', '#ff9847', '#ff5668', '#d991f8']
export const zIndex = (p) => bands.findIndex((b) => p <= b)
export const zone = (p) => colors[zIndex(p)]
export const tolerance = 0.1
export function qualify(w, rpm, aim, cadence) {
  if (w == null) return '等待功率数据'
  if (w < aim * (1 - tolerance)) return '增加功率'
  if (w > aim * (1 + tolerance)) return '降低功率'
  if (rpm == null) return '踏频缺失'
  return rpm < cadence - 10 ? '提高踏频' : rpm > cadence + 10 ? '降低踏频' : '保持节奏'
}
export function loadPoint(r, w) {
  if (w == null) {
    r.window = []
    return
  }
  const win = (r.window ??= [])
  win.push(w)
  if (win.length > 30) win.shift()
  r.wpSum += (win.reduce((a, b) => a + b, 0) / win.length) ** 4
  r.wpTime++
}
export function loadScore(r, ftp) {
  return r.wpTime ? ((r.wpTime / 36) * Math.sqrt(r.wpSum / r.wpTime)) / ftp ** 2 : 0
}
export function planned(steps, ftp) {
  let r = { wpSum: 0, wpTime: 0 }
  for (let s of steps) for (let i = 0; i < s.d; i++) loadPoint(r, Math.round((s.p * ftp) / 100))
  return +loadScore(r, ftp).toFixed(1)
}
export const routes = [
  ['湖畔公路', 20, 368, '林间缓坡', '#48d7bb', [8, 3, 2], [3, 9, 23]],
  ['阿尔卑斯山谷', 25, 1180, '雪峰长坡', '#8dceff', [78, 15, 3], [2, 5, 32]],
  ['海岸公路', 30, 42, '日落海崖', '#ffa45a', [14, 6, 1.6], [3, 9, 39]],
  ['城市夜骑', 15, 86, '滨水灯火', '#ae94ff', [4, 1.8, 0.6], [3, 8, 26]],
  ['高山挑战', 12, 1640, '持续爬升', '#ff7662', [147, 6, 1.5], [1, 6, 18]],
].map(([name, km, base, detail, color, amplitude, freq], id) => {
  const length = km * 1000,
    a = (d) => (2 * Math.PI * d) / length
  function height(d) {
    const t = a(d)
    return amplitude.reduce((v, h, i) => v - h * Math.cos(t * freq[i] + (id === 4 ? 0 : i * 0.7)), 0)
  }
  const road = (d) => {
    let t = a(d),
      f = [68, 96, 83, 36, 60][id]
    return (
      (id === 3 ? 7 : 15) * Math.sin(t * f - 0.8) + 5 * Math.sin((2 * f - 5) * t + 1) + 6 * Math.sin(t * 17)
    )
  }
  const grade = (d) => 100 * (height(d + 0.5) - height(d - 0.5))
  let gain = 0
  for (let i = 2; i <= length; i += 2) gain += Math.max(0, height(i) - height(i - 2))
  let elevations = Array.from({ length: 241 }, (_, i) => height((length * i) / 240)),
    lo = Math.min(...elevations),
    hi = Math.max(...elevations)
  let profile = elevations.map((v, i) => [i, +(39 - ((v - lo) * 34) / (hi - lo)).toFixed(2)])
  return { id, name, km, length, base, detail, color, road, height, grade, gain: Math.round(gain), profile }
})
export function virtualSpeed(r, db, w, d, dt) {
  let v = r.speed / 3.6
  if (w > 0) r.moving = true
  if (!r.moving) return 0
  const mass = db.weight + (db.bike || 9),
    slope = routes[r.route].grade(d) / 100
  const drag = [0.36, 0.29, 0.235][db.posture || 0] * 0.6125
  for (let t = dt; t > 0; t -= 0.05) {
    const push = Math.min(220, ((w || 0) * 0.97) / Math.max(v, 0.12))
    const resist = drag * v * v + ((0.004 + slope) * mass * 9.81) / Math.hypot(1, slope)
    v = Math.max(0, v + (Math.min(t, 0.05) * (push - resist)) / mass)
  }
  return v * 3.6
}
export function feature(bytes) {
  if (bytes.length < 8) return {}
  const n = new DataView(Uint8Array.from(bytes).buffer).getUint32(4, true)
  return { erg: !!(n & 8), brake: !!(n & 4), sim: !!(n & 8192) }
}
export function range(bytes) {
  if (bytes.length < 6) return null
  const v = new DataView(Uint8Array.from(bytes).buffer),
    lo = v.getInt16(0, true),
    hi = v.getInt16(2, true),
    step = v.getUint16(4, true)
  return hi > lo && step > 0 && step <= hi - lo ? { lo, hi, step } : null
}
const le = (n) => [n & 255, (n >> 8) & 255]
export function command(mode, value, bounds, shortResistance = false) {
  if (mode === 'sim') return [17, 0, 0, ...le(Math.round(Math.max(-8, Math.min(8, value)) * 100)), 40, 45]
  if (mode === 'brake' && !bounds) throw Error('缺少可用阻力范围')
  if (bounds) {
    const { lo, hi, step } = bounds
    value = lo + step * Math.min(Math.floor((hi - lo) / step), Math.max(0, Math.round((value - lo) / step)))
  }
  if (mode === 'brake' && shortResistance) {
    if (bounds.lo < 0 || bounds.hi > 255) throw Error('设备范围超出 8 位阻力格式')
    return [4, value]
  }
  return [mode === 'brake' ? 4 : 5, ...le(value)]
}
