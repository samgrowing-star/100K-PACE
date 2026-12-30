import { clock, courses } from './engine.js'
import { routes, colors, zIndex, loadPoint, loadScore, qualify } from './rideMath.js'
import { fix } from './metrics.js'
const sum = (a) => a.reduce((s, v) => s + v, 0)
const avg = (a) => (a.length ? sum(a) / a.length : null)
const good = (a, k) => a.filter((v) => v[k] != null).map((v) => +v[k])
const duration = [5, 15, 60, 300, 1200]
export const title = (a) => (a.free ? '自由骑行' : a.test ? 'FTP 测试' : courses[a.course]?.name || '骑行')
function best(rows, n) {
  let count = 0,
    total = 0,
    top = null
  for (let i = 0; i < rows.length; i++) {
    const w = rows[i][3]
    if (w == null || (i && rows[i][0] !== rows[i - 1][0] + 1)) {
      count = 0
      total = 0
      if (w == null) continue
    }
    total += w
    if (++count > n) total -= rows[i - n][3]
    if (count >= n) top = Math.max(top || 0, total / n)
  }
  return top
}
function ratio(rows) {
  const a = rows.filter((r) => r[7] > 0 && r[3] != null)
  return a.length >= rows.length * 0.8 && a.length ? sum(good(a, 3)) / sum(good(a, 7)) : null
}
function sd(a) {
  let v = avg(a)
  return a.length ? Math.sqrt(sum(a.map((x) => (x - v) ** 2)) / a.length) : null
}
const memo = new WeakMap()
export function insights(a) {
  if (memo.has(a)) return memo.get(a)
  const rows = a.rows || [],
    p = good(rows, 3),
    hr = good(rows, 7),
    rpm = good(rows, 4),
    zones = Array(7).fill(0),
    heart = Array(5).fill(0),
    r = { wpSum: 0, wpTime: 0 }
  let hits = 0,
    checked = 0,
    err = 0,
    dev = 0
  for (let row of rows) {
    const w = row[3]
    loadPoint(r, w)
    if (w != null) {
      zones[zIndex((w * 100) / a.ftp)]++
      if (row[2] > 0) {
        err += Math.abs(w - row[2])
        dev++
        if (row[4] != null && row[23] != null) {
          checked++
          if (qualify(w, row[4], row[2], row[23]) === '保持节奏') hits++
        }
      }
    }
    if (a.hrMax && row[7] > 0) heart[[0.6, 0.7, 0.8, 0.9, Infinity].findIndex((t) => row[7] <= a.hrMax * t)]++
  }
  const mid = Math.floor(rows.length / 2),
    first = ratio(rows.slice(0, mid)),
    last = ratio(rows.slice(mid))
  const value = {
    n: rows.length,
    mean: avg(p),
    pSD: sd(p),
    rpmSD: sd(rpm),
    ratio: ratio(rows),
    drift: rows.length >= 600 && first && last != null ? (1 - last / first) * 100 : null,
    low: rpm.filter((x) => x > 0 && x < 70).length,
    sp: r.wpTime ? loadScore(r, a.ftp) : null,
    vi: avg(p) ? (r.wpSum / r.wpTime) ** 0.25 / avg(p) : null,
    coverage: rows.length ? (p.length / rows.length) * 100 : 0,
    rpmCover: rows.length ? (rpm.length / rows.length) * 100 : 0,
    hrCover: rows.length ? (hr.length / rows.length) * 100 : 0,
    hits: checked ? (hits / rows.length) * 100 : null,
    mae: dev ? err / dev : null,
    peaks: duration.map((n) => best(rows, n)),
    zones,
    heart,
    peakHr: hr.length ? Math.max(...hr) : null,
  }
  memo.set(a, value)
  return value
}
const tile = (label, value, unit = '') => `<div><small>${label}</small><b>${value}</b> ${unit}</div>`
function bars(z, name) {
  const n = Math.max(1, ...z)
  return (
    '<div class="zChart">' +
    z
      .map(
        (v, i) =>
          `<div><small>${name}${i + 1}</small><div><i style="width:${(v * 100) / n}%;background:${colors[i]}"></i></div><span>${clock(v)}</span></div>`,
      )
      .join('') +
    '</div>'
  )
}
export function graph(rows, k, top, width = 800, height = 126, stroke = '#ff8842') {
  const stride = Math.max(1, Math.floor(rows.length / width))
  let path = '',
    drawing = false
  for (let i = 0; i < rows.length; i += stride) {
    let v = avg(good(rows.slice(i, i + stride), k))
    if (v == null) {
      drawing = false
      continue
    }
    path +=
      (drawing ? 'L' : 'M') +
      ((i * width) / Math.max(1, rows.length - 1)).toFixed(1) +
      ' ' +
      (height - 3 - Math.min(1, v / top) * (height - 6)).toFixed(1)
    drawing = true
  }
  return `<path d="${path}" stroke="${stroke}" fill="none" stroke-width="1.65" vector-effect="non-scaling-stroke"/>`
}
const hms = (t) => Math.floor(t / 3600) + 'h ' + Math.floor((t / 60) % 60) + 'm'
export function overview(db) {
  const real = db.history.filter((a) => !a.demo)
  const day = (t) => {
    const d = new Date(t)
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000
  }
  let today = day(Date.now()),
    daily = new Map()
  for (const a of real) {
    const n = day(a.id)
    daily.set(n, (daily.get(n) || 0) + (insights(a).sp || 0))
  }
  const week = real.filter((a) => today - day(a.id) < 7),
    hist = Array.from({ length: 28 }, (_, i) => daily.get(today - 27 + i) || 0)
  const max = Math.max(...hist, 1)
  let ctl = 0,
    atl = 0,
    tsb = 0,
    age = real.length ? today - Math.min(...daily.keys()) + 1 : 0
  for (let j = Math.min(age, 3650) - 1; j >= 0; j--) {
    const sp = daily.get(today - j) || 0
    tsb = ctl - atl
    ctl += (sp - ctl) * (1 - Math.exp(-1 / 42))
    atl += (sp - atl) * (1 - Math.exp(-1 / 7))
  }
  const mature = age >= 42 && daily.size >= 12
  const records = duration.map((n, i) => Math.max(0, ...real.map((a) => insights(a).peaks[i] || 0)))
  const last = real[0]
  let rec = 0,
    reason = '首次使用可先用轻松恢复检查设备读数。'
  if (!last) rec = 1
  else if (!last.complete || insights(last).coverage < 90) {
    rec = last.free || last.test ? 1 : last.course
    reason = '上次记录不完整，先确认设备状态，再决定是否重试。'
  } else if ((insights(last).sp || 0) > 50) {
    rec = 1
    reason = '上次记录的负荷较高，今天可选轻松恢复。'
  } else {
    rec = last.course === 2 ? 7 : 2
    reason = '换一组节奏，和最近一次课程交替练习。'
  }
  const latest = real.find((a) => a.ftp && a.weight)
  return `<section class="library dashboard"><h2>训练趋势</h2><p>仅统计真实骑行 · 负荷按当前统一算法回算</p>
 <div class="reportGrid">${tile('近 7 天距离', fix(sum(week.map((a) => a.km)), 1), 'km')}${tile('近 7 天用时', hms(sum(week.map((a) => a.time))))}${tile('近 7 天负荷', fix(sum(hist.slice(-7))), 'SP')}${tile('近 28 天负荷', fix(sum(hist)), 'SP')}${tile('当前 FTP', db.ftp, 'W')}${tile('当前体重', db.weight, 'kg')}</div>
 <div class="panels"><section><h3>每日负荷 <small>最近 28 天</small></h3><div class="daily">${hist.map((n, i) => `<i title="${new Date((today - 27 + i) * 86400000).toISOString().slice(0, 10)} · ${fix(n, 1)} SP" style="height:${Math.max(2, (n / max) * 100)}%;background:${n === 0 ? '#435469' : i < 21 ? '#457dae' : '#ff723b'}"></i>`).join('')}</div><p>${mature ? '长期负荷 CTL ' + fix(ctl, 1) + '　短期负荷 ATL ' + fix(atl, 1) + '　状态 TSB ' + fix(tsb, 1) : '积累 42 天记录且至少 12 个骑行日后显示 CTL、ATL 和 TSB。'}</p></section>
 <section><h3>下一次训练</h3><h2>${courses[rec].name}</h2><p>${reason}</p><button data-a="recommend-${rec}" class="primary">查看课程</button></section></div>
 <h3>个人最佳功率</h3><div class="reportGrid">${records.map((p, i) => tile(clock(duration[i]), p ? fix(p) : '—', 'W')).join('')}${tile('FTP / 体重', fix(db.ftp / db.weight, 2), 'W/kg')}</div>
 <h3>训练档案 <small>最近 12 次真实骑行</small></h3>${latest ? '' : '<p>完成真实骑行后，将显示每次骑行时的 FTP、体重和完成质量。</p>'}
 ${real
   .slice(0, 12)
   .map(
     (a) =>
       `<button class="record wide" data-a="summary-${db.history.indexOf(a)}"><strong>${title(a)}</strong><span>${new Date(a.id).toLocaleDateString()}</span><span>FTP ${a.ftp} W</span><span>${a.weight ?? '—'} kg</span><span>${fix(insights(a).sp, 1)} SP</span><span>${a.free ? '自由骑行' : a.test ? 'FTP 测试' : fix(insights(a).hits) + '%'}</span>›</button>`,
   )
   .join('')}</section>`
}
export function report(a, list) {
  const d = insights(a),
    rows = a.rows,
    prev = list.find(
      (b) =>
        b.id < a.id &&
        !!b.free === !!a.free &&
        b.demo === a.demo &&
        (a.free
          ? b.route === a.route
          : b.course === a.course && a.minutes === b.minutes && (b.lv ?? 2) === (a.lv ?? 2)),
    )
  const max = rows.reduce((v, row) => Math.max(v, row[2] || 0), Math.max(1, a.peak || 0))
  const blocks = (a.blocks || []).filter((b) => b.time > 0)
  const main = blocks.filter((b) => !b.skipped && b.goal >= 75 && b.p != null)
  const same = main.filter((b) => b.goal === main[0]?.goal && b.label === main[0]?.label)
  const diff = same.length >= 2 && same[0].p ? 100 * (same.at(-1).p / same[0].p - 1) : null
  const compare = prev
    ? '上次同项目 · ' +
      new Date(prev.id).toLocaleDateString() +
      '　均功率 ' +
      (prev.avg ?? '—') +
      ' W　用时 ' +
      clock(prev.time) +
      '　负荷 ' +
      fix(insights(prev).sp, 1) +
      ' SP'
    : '暂无更早的同项目记录'
  const review =
    d.coverage < 95
      ? '功率数据有缺口，峰值和负荷可能偏低。'
      : a.free
        ? '这次自由骑行累计爬升 ' + (a.metrics?.gain ?? '—') + ' m。'
        : d.rpmCover < 95
          ? '踏频数据不完整，请结合功率曲线复盘。'
          : '有效功率样本与当时目标的平均绝对偏差为 ' + fix(d.mae, 1) + ' W。'
  const legend = (str, c) => '<span style="color:' + c + '">━ ' + str + '</span>'
  return `<p>${title(a)} ${a.free || a.test ? '' : '· Lv.' + (a.lv ?? 2) + (a.minutes ? ' · ' + a.minutes + ' 分钟' : ' · 旧版')} · ${routes[a.route]?.name || '旧版环线'} · ${new Date(a.id).toLocaleString('zh-CN')} · ${a.demo ? '模拟体验' : '设备骑行'}</p>
 ${a.test ? '<div class="ftpResult">' + (a.estimate ? '测试段均功率 ' + a.estimate.mean + ' W　·　预估 FTP ' + a.estimate.ftp + ' W　·　未改动个人设置' : a.demo ? '模拟体验不估算 FTP。' : '测试未完成、中途暂停或功率信号不完整，无法估算 FTP。') + '</div>' : ''}
 <div class="reportGrid">${tile('骑行时间', clock(a.time))}${tile('距离', fix(a.km, 2), 'km')}${tile('平均功率', a.avg ?? '—', 'W')}${tile('加权功率', a.metrics?.wp ?? '—', 'W')}${tile('累计负荷', fix(d.sp, 1), 'SP')}${tile('爬升', a.metrics?.gain ?? '—', 'm')}</div>
 <div class="reportPlot"><div class="row"><b>训练回放</b><small>${legend('功率 W', '#ff803c')}　${a.free ? '' : legend('目标 W', 'white')}　${legend('心率 bpm', '#ff5a87')}　${legend('踏频 rpm', '#5de4ff')}</small></div><svg viewBox="0 0 800 126" preserveAspectRatio="none">${a.free ? '' : graph(rows, 2, max, 800, 126, '#ecf5ff')}${graph(rows, 3, max)}${graph(rows, 7, 220, 800, 126, '#ff5a87')}${graph(rows, 4, 160, 800, 126, '#5de4ff')}</svg><div class="row"><small>00:00</small><span id="cursor">移动鼠标查看逐秒数据</span><small>${clock(a.time)}</small></div></div>
 <p>${review} ${diff == null ? '' : '末组与首组同目标均功率变化 ' + (diff > 0 ? '+' : '') + fix(diff, 1) + '%。'}<br>${compare}</p>
 <div class="reportGrid">${tile('功率覆盖', fix(d.coverage), '%')}${tile('踏频覆盖', fix(d.rpmCover), '%')}${tile('心率覆盖', fix(d.hrCover), '%')}${a.free || a.test ? tile('平均速度', a.metrics?.speedAvg ?? '—', 'km/h') : tile('目标达标率', fix(d.hits), '%')}${tile('变异指数 VI', fix(d.vi, 2))}${tile('估算消耗', a.metrics?.cal ?? '—', 'kcal')}</div>
 <div class="panels"><section><h3>功率区间</h3>${bars(d.zones, 'Z')}</section><section><h3>心率与踏频</h3>
 ${a.hrMax && d.hrCover ? bars(d.heart, 'H') : '<p>记录前填写个人最大心率并连接心率设备，即可查看五区分布。</p>'}
 <p>平均 / 最高心率　${a.metrics?.avgHr ?? '—'} / ${d.peakHr ?? '—'} bpm<br>功率心率比　${fix(d.ratio, 2)} W/bpm　前后漂移　${fix(d.drift, 1)}%<br>平均踏频　${a.metrics?.avgRpm ?? '—'} rpm　标准差　${fix(d.rpmSD, 1)}<br>低踏频时间（1–69 rpm）　${clock(d.low)}</p></section></div>
 <h3>持续最佳功率</h3><div class="reportGrid">${d.peaks.map((p, i) => tile(clock(duration[i]), fix(p), 'W')).join('')}${tile('瞬时峰值', a.peak, 'W')}</div>
 ${
   a.free || !blocks.length
     ? ''
     : '<h3>分段表现' +
       (a.test ? '' : '　★ ' + (a.stars || 0)) +
       '</h3><div class="stepTable"><b>训练段</b><b>用时</b><b>均目标</b><b>均功率</b><b>踏频</b><b>心率</b><b>达标</b>' +
       blocks
         .map(
           (b, j) =>
             `<span>${b.label ?? '段 ' + (j + 1)}${b.skipped ? ' ↷' : ''}</span><span>${clock(b.time)}</span><span>${fix(
               avg(
                 good(
                   rows.filter((v) => v[1] === (b.i ?? j) + 1),
                   2,
                 ),
               ),
             )} W</span><span>${fix(b.p)} W</span><span>${fix(b.rpm)}</span><span>${fix(b.hr)}</span><span>${a.test ? '—' : fix(b.hit * 100) + '%'}</span>`,
         )
         .join('') +
       '</div>'
 }
 ${a.laps?.length ? '<h3>手动分圈</h3>' + a.laps.map((l, i) => '<div class="stepRow"><span>第 ' + (i + 1) + ' 圈　' + clock(l.time) + '</span><b>' + fix(l.p) + ' W</b><span>' + fix(l.hr) + ' bpm　' + fix(l.rpm) + ' rpm</span></div>').join('') : ''}`
}
