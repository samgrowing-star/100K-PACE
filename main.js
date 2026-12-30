import { soundtrack, places, mixDefaults } from './soundscape.js'
import { garage } from './garage.js'
import { bikeName, defaultKit } from './bikes.js'
import { planner, newFuel, advance, resolve, fuelHUD, fuelReport } from './fuel.js'
import { TrainerData, names as profiles } from './trainer.js'
import * as R from './rideMath'
import * as E from './engine'
import * as A from './analysis'
import * as F from './formats'
import * as M from './metrics'
import { decodeAux } from './engine'
import { courses, target, clock, zone } from './engine'
import { scene } from './scene'
const $ = (s) => document.querySelector(s),
  main = $('main'),
  modal = $('aside')
const native = window.webkit?.messageHandlers?.pace
const send = (op, params = {}) => native?.postMessage({ op, ...params })
const icon = (i) => ICONS[i] || '',
  num = (n) => Math.round(n),
  esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const btn = (action, text, cls = '', title = '') =>
  `<button data-a="${action}" class="${cls}" title="${title}" ${title ? 'aria-label="' + title + '"' : ''}>${text}</button>`
let db = { ftp: 200, weight: 70, history: [], sound: true, blur: 1 },
  index = 0,
  filter = '全部',
  view = 'home',
  dialog = '',
  ride,
  track,
  connected = null,
  can = false,
  erg = false,
  sensors = {},
  trainer = new TrainerData(),
  shortResistance = false,
  found = {},
  scanTimer,
  connecting = false,
  toastTimer,
  audio
try {
  let data = native
    ? window.saved
      ? new TextDecoder().decode(Uint8Array.from(atob(window.saved), (x) => x.charCodeAt(0)))
      : null
    : localStorage.pace
  if (data) Object.assign(db, JSON.parse(data))
  const draft = native
    ? window.draft
      ? new TextDecoder().decode(Uint8Array.from(atob(window.draft), (x) => x.charCodeAt(0)))
      : null
    : localStorage.paceDraft
  if (draft) {
    const r = JSON.parse(draft)
    if (!db.history.some((a) => a.id === r.start)) db.draft = r
  }
} catch {
  toast('无法读取本地记录')
}
let mix, previewMix
db.mix = { ...mixDefaults, ...db.mix }
function stopScore() {
  mix?.dispose()
  mix = null
  $('#onAir')?.remove()
}
function stopAudition() {
  previewMix?.dispose()
  previewMix = null
}
function startScore(route) {
  try {
    audio ??= new AudioContext()
    audio.resume().catch(() => {})
    return soundtrack(audio, route, db.mix, () => toast('部分声音未能载入，骑行可继续'))
  } catch {
    toast('音频不可用，骑行可继续')
  }
}
function soundPanel() {
  if ($('#onAir')) {
    $('#onAir').remove()
    return
  }
  const route = ride?.route ?? selection.route,
    [name, style, atmos] = places[route]
  if (ride) main.insertAdjacentHTML('beforeend', '<section id="onAir"></section>')
  else popup('mix', '骑行声场', '<section id="audition"></section>')
  const el = $(ride ? '#onAir' : '#audition')
  const prefs = db.mix
  const music = () => mix || previewMix
  function draw() {
    const label = music()?.title || '试听'
    el.innerHTML =
      (ride
        ? '<div class="row"><b>骑行声场</b>' + btn('soundpanel', icon('x'), 'ico', '收起') + '</div>'
        : '') +
      '<div class="nowPlaying"><div class="bars">' +
      [11, 22, 34, 19, 28, 41, 22, 14, 29, 18, 32, 23, 14, 8]
        .map((h) => '<i style="height:' + h + 'px"></i>')
        .join('') +
      '</div><b>' +
      name +
      '</b><span>' +
      style +
      '</span><small>' +
      atmos +
      '</small></div>' +
      '<div class="soundBtns">' +
      ['智能轮播', '路线主题']
        .map(
          (v, i) =>
            '<button data-mode="' +
            i +
            '" class="' +
            (prefs.mode === i ? 'selected' : '') +
            '">' +
            v +
            '</button>',
        )
        .join('') +
      '</div>' +
      [
        ['music', '配乐'],
        ['ambient', '环境声'],
        ['road', '风声与胎噪'],
      ]
        .map(
          ([key, v]) =>
            '<label><b>' +
            v +
            '</b><input type="range" min="0" max="100" data-mix="' +
            key +
            '" value="' +
            prefs[key] +
            '"><output>' +
            prefs[key] +
            '%</output></label>',
        )
        .join('') +
      '<div class="soundBtns bottomMix"><button data-cmd="listen">' +
      icon(previewMix ? 'square' : 'player-play') +
      '<span id="playing">' +
      label +
      '</span></button><button data-cmd="next">' +
      icon('player-track-next') +
      '切歌</button><button data-cmd="mute">' +
      icon(prefs.mute ? 'volume-off' : 'volume') +
      (prefs.mute ? '恢复' : '静音') +
      '</button></div>' +
      '<p>' +
      (prefs.mode === 0 ? '随强度选曲，曲间保留环境声。' : '反复播放当前路线主题。') +
      '静音保留训练与补给提示。' +
      (ride ? ' M 键切换静音。' : '') +
      '</p>' +
      (ride ? '' : btn('close', '完成', 'primary wide'))
    if (ride) el.querySelector('[data-cmd="listen"]').disabled = true
  }
  function audition() {
    if (ride) return
    previewMix = startScore(route)
    previewMix?.update(29, 0.7)
  }
  el.oninput = (e) => {
    const k = e.target.dataset.mix
    if (!k) return
    prefs[k] = +e.target.value
    e.target.nextElementSibling.textContent = prefs[k] + '%'
    music()?.adjust()
  }
  el.onchange = () => save()
  el.onclick = (e) => {
    const button = e.target.closest('button')
    if (!button || button.dataset.a) return
    const { cmd, mode } = button.dataset
    if (mode !== undefined) prefs.mode = +mode
    if (cmd === 'mute') prefs.mute = !prefs.mute
    if (cmd === 'listen' && !ride) {
      if (previewMix) stopAudition()
      else {
        prefs.mute = false
        audition()
      }
    }
    if (cmd === 'next') {
      if (!music()) audition()
      music()?.next()
    }
    music()?.adjust()
    save()
    draw()
  }
  draw()
}

function save(completed = false) {
  try {
    if (native) send('save', { completed, json: JSON.stringify({ ...db, draft: undefined }) })
    else {
      localStorage.pace = JSON.stringify({ ...db, draft: undefined })
      if (completed) localStorage.removeItem('paceDraft')
    }
  } catch {
    toast('本机空间不足，记录未保存')
  }
}
function toast(msg) {
  clearTimeout(toastTimer)
  $('#toast').textContent = msg
  $('#toast').classList.add('show')
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 4100)
}
function chime(high = false) {
  if (!audio || !db.sound) return
  try {
    mix?.duck()
    let osc = audio.createOscillator(),
      vol = audio.createGain()
    osc.type = 'sine'
    osc.frequency.value = high ? 880 : 550
    vol.gain.value = 0.06
    vol.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.35)
    osc.connect(vol)
    vol.connect(audio.destination)
    osc.start()
    osc.stop(audio.currentTime + 0.36)
  } catch {}
}
function deviceBtn() {
  return btn(
    'devices',
    icon(connected ? 'bluetooth-connected' : 'bluetooth') + (connected ? '已连接' : '连接设备'),
    'pair ' + (connected ? 'green' : ''),
  )
}
function nav() {
  return `<header><div class="brand"><img src="${BRAND}" alt="100K PACE"></div><nav>${btn('home', icon('bike') + '训练中心', view === 'home' ? 'on' : '')}${btn('free', icon('route') + '自由骑行')}${btn('trends', icon('chart-line') + '训练趋势', view === 'trends' ? 'on' : '')}${btn('history', icon('history') + '骑行记录', view === 'history' ? 'on' : '')}${btn('garage', icon('shirt') + '装备车库')}</nav><div class="tools"><span id="deviceBtn">${deviceBtn()}</span>${btn('settings', icon('settings'), 'ico', '个人设置')}${btn('full', icon('arrows-maximize'), 'ico', '切换全屏')}</div></header>`
}
const bars = (l) =>
  `<span class="level" aria-label="难度 ${l} / 5">${[1, 2, 3, 4, 5].map((n) => `<i style="height:${5 + n * 2}px;background:${n <= l ? 'var(--orange)' : '#445063'}"></i>`).join('')}</span>`
function profile(c) {
  return `<div class="profile">${c.steps.map((s) => `<i style="flex:${s.d};height:${s.p / 1.42}%;--c:${zone(s.p)}" title="${s.label} · ${clock(s.d)} · ${s.open ? '自主配速' : target(s, db.ftp, 100) + ' W'}"></i>`).join('')}</div>`
}
function stats(c) {
  return `<div class="stats"><span>${icon('clock')}<b>${c.duration / 60}</b> 分钟</span><span>${icon('bolt')}<b>${c.stress}</b> SP</span><span>${bars(c.level)}${['', '轻松', '较易', '中等', '进阶', '挑战'][c.level]}</span></div>`
}
const types = ['全部', '恢复', '耐力', '节奏', '技巧', '阈值', '力量', '高强度']
let minutes = E.durations.includes(db.minutes) ? db.minutes : 90
const durations = () =>
  '<div class="lengths">' +
  E.durations.map((n) => btn('minutes-' + n, n + ' 分钟', minutes === n ? 'on' : '')).join('') +
  '</div>'
function home() {
  view = 'home'
  main.innerHTML =
    nav() +
    '<section id="hero"></section><section class="library"><div class="libhead"><div id="plans"></div><div id="filters"></div></div><div id="grid"></div></section>'
  updateList()
}
function updateList() {
  const list = courses.map((_, i) => E.plan(i, 2, db.ftp, minutes))
  const c = list[index]
  $('#plans').innerHTML = '<h2>训练项目 <em>' + list.length + '</em></h2>' + durations()
  $('#hero').innerHTML =
    `<div class="eyebrow">${icon('bolt')}${index === 0 ? '精选训练' : '已选训练'}<i></i>${c.type}</div><h1>${c.name}</h1><p>${c.info}</p>${stats(c)}<div class="actions">${btn('start', icon('player-play') + '开始骑行', 'primary play')}${btn('detail', '训练详情' + icon('chevron-right'), 'secondary')}${btn('ftpTest', icon('gauge') + 'FTP 测试', 'secondary')}</div>${db.draft ? btn('recover', icon('refresh') + '继续上次骑行 · ' + clock(db.draft.total), 'recovery') : ''}`
  $('#filters').innerHTML = types.map((t) => btn('filter-' + t, t, t === filter ? 'active' : '')).join('')
  $('#grid').innerHTML = list
    .map((c, i) =>
      filter !== '全部' && filter !== c.type
        ? ''
        : btn(
            'pick-' + i,
            `<div class="row"><strong>${c.name}</strong>${i === index ? '<div class="chosen">' + icon('check') + '</div>' : ''}</div><div class="meta">${icon('clock')}${c.duration / 60} 分钟<i></i>${c.type}</div>${profile(c)}<div class="row base"><span>${c.stress} SP</span>${bars(c.level)}</div>`,
            'card ' + (i === index ? 'selected' : ''),
          ),
    )
    .join('')
}
function popup(id, title, body) {
  dialog = id
  modal.innerHTML = `<article role="dialog" aria-modal="true"><div class="row"><h2>${title}</h2>${id === 'pause' ? '' : btn('close', icon('x'), 'ico', '关闭')}</div>${body}</article>`
  modal.hidden = false
}
let disposeGarage
function close() {
  stopAudition()
  disposeGarage?.()
  disposeGarage = null
  if (dialog === 'devices') {
    clearTimeout(scanTimer)
    send('stopScan')
    if (connecting) {
      connecting = false
      send('disconnect')
    }
  }
  dialog = ''
  modal.hidden = true
  modal.innerHTML = ''
}
function detail() {
  const c = E.plan(index, 2, db.ftp, minutes)
  popup(
    'detail',
    c.name,
    `<p>${c.info}</p>${stats(c)}${profile(c)}<div class="row sub"><b>训练步骤</b>FTP ${db.ftp} W</div><div class="steps">${c.steps.map((s, i) => `<div><i style="background:${zone(s.p)}"></i><span>${i + 1}. ${s.label}</span><span>${clock(s.d)}</span><b>${s.open ? '自主配速' : target(s, db.ftp, 100) + ' W'}</b><span>${s.rpm} rpm</span></div>`).join('')}</div><p>功率目标按个人 FTP 计算。SP 是预计训练负荷。</p>${btn('start', icon('player-play') + '开始骑行', 'primary play wide')}`,
  )
}
function settings() {
  popup(
    'settings',
    '个人设置',
    `<p>设置用于计算训练目标和虚拟速度，数据仅保存在本机。</p><label>功能阈值功率 FTP（W）<input id="ftp" type="number" value="${db.ftp}" min="50" max="600"></label><label>体重（kg）<input id="kg" type="number" value="${db.weight}" min="25" max="250" step="0.1"></label><label>自行车重量（kg）<input id="bikeKg" type="number" min="3" max="40" step="0.1" value="${db.bike ?? 9}"></label><label>骑行姿势<select id="posture">${['舒适', '低趴', '计时'].map((n, i) => '<option ' + (i === db.posture ? 'selected' : '') + ' value="' + i + '">' + n + '</option>').join('')}</select></label><label>最大心率（选填）<input id="hrmax" type="number" min="80" max="250" placeholder="bpm" value="${db.hrMax || ''}"></label><label>训练与补给提示音<input type="checkbox" id="sound" ${db.sound ? 'checked' : ''}></label><p>未测过 FTP 时，请先选择适合自己的保守功率。200 W 仅为初始值。训练中可用 ↑ ↓ 调整目标。</p>${btn('save', '保存设置', 'primary wide')}`,
  )
}
const auxNames = { hr: '心率带', lr: '双边功率计', core: 'CORE 体温传感器' }
let auxKind,
  auxTimer,
  auxBusy = false,
  auxFound = {},
  auxActive = {},
  auxSamples = {}
function accessories() {
  return (
    '<div id="accessories">' +
    Object.entries(auxNames)
      .map(([kind, label]) =>
        btn(
          'aux-' + kind,
          icon(kind === 'hr' ? 'heart' : kind === 'lr' ? 'bolt' : 'activity') +
            label +
            '<span>' +
            (auxActive[kind] ? esc(auxActive[kind]) : '配对') +
            '</span>' +
            icon('chevron-right'),
          'device wide',
        ),
      )
      .join('') +
    '</div>'
  )
}
function stopAux() {
  clearTimeout(auxTimer)
  if (auxKind) send('aux', { kind: auxKind, action: auxBusy ? 'disconnect' : 'stop' })
  auxBusy = false
}
function accessory(kind) {
  send('stopScan')
  clearTimeout(scanTimer)
  auxKind = kind
  if (auxActive[kind]) {
    popup(
      'aux',
      auxNames[kind],
      '<p>' +
        esc(auxActive[kind]) +
        '</p><div id="auxValue" class="live"></div><p>数据由设备上报，横线表示当前没有有效读数。</p>' +
        btn('unpair', '断开传感器', 'secondary wide'),
    )
    liveAux()
  } else {
    auxFound = {}
    popup(
      'aux',
      auxNames[kind],
      '<p>请唤醒设备。' +
        (kind === 'lr'
          ? '读取带左侧标记的功率平衡数据，训练功率仍取自骑行台。'
          : kind === 'core'
            ? '核心体温及热应激指数由 CORE 设备提供。'
            : '支持标准蓝牙心率服务。') +
        '</p><div id="auxList"></div><p id="auxState">正在扫描附近设备…</p>' +
        btn('aux-' + kind, '重新扫描', 'secondary wide'),
    )
    clearTimeout(auxTimer)
    send('aux', { kind, action: 'scan' })
    auxTimer = setTimeout(() => {
      send('aux', { kind, action: 'stop' })
      if ($('#auxState') && !auxBusy) $('#auxState').textContent = '扫描结束，可尝试重新扫描。'
    }, 15000)
  }
}
function getAux(kind, k) {
  const a = auxSamples[kind]
  if (!a || performance.now() - a.time > (kind === 'core' ? 15000 : 5000)) return null
  return a.data[k] ?? null
}
function liveAux() {
  if (!$('#auxValue')) return
  $('#auxValue').innerHTML = (auxKind === 'hr' ? ['hr'] : auxKind === 'lr' ? ['bal'] : ['core', 'hsi'])
    .map((k) => {
      const v = getAux(auxKind, k)
      return (
        '<span><b>' +
        (v == null
          ? '—'
          : k === 'bal'
            ? num(v) + '/' + (100 - num(v))
            : v.toFixed(k === 'core' ? 2 : k === 'hsi' ? 1 : 0)) +
        '</b> ' +
        M.fields[k].join(' ') +
        '</span>'
      )
    })
    .join('')
}
function accessoryEvent(event, d) {
  const k = d.kind
  if (event === 'auxData') {
    try {
      auxSamples[k] = { time: performance.now(), data: decodeAux(k, d.bytes) }
    } catch {}
    liveAux()
    return
  }
  if (event === 'auxFound' && k === auxKind && $('#auxList') && !auxBusy) {
    auxFound[d.id] = d
    $('#auxList').innerHTML = Object.values(auxFound)
      .map((a) =>
        btn('pairaux-' + a.id, icon('bluetooth') + esc(a.name) + ' · ' + a.id.slice(-4), 'device wide'),
      )
      .join('')
  } else if (event === 'auxReady') {
    if (k !== auxKind || !auxBusy) {
      send('aux', { kind: k, action: 'disconnect' })
      return
    }
    auxBusy = false
    auxActive[k] = d.name
    accessory(k)
  } else if (event === 'auxLost') {
    delete auxActive[k]
    delete auxSamples[k]
    toast(d.msg)
    if (k === auxKind && dialog === 'aux') {
      auxBusy = false
      clearTimeout(auxTimer)
      devices()
    } else if ($('#accessories')) $('#accessories').outerHTML = accessories()
  }
}

let fromStart = false
function protocolLabel() {
  const streamIds = connected?.streams || (connected?.ftms ? ['2AD2'] : ['2A63'])
  const services = Object.keys(profiles)
    .filter((k) => streamIds.includes(k))
    .map((k) => profiles[k])
  const available = []
  if (can && caps.erg) available.push('ERG 功率')
  if (can && caps.sim) available.push('SIM 坡度')
  if (can && caps.brake && caps.resistance) available.push('固定阻力')
  return services.join(' + ') + '　·　' + (available.join(' / ') || '只读数据')
}
function refreshDevice() {
  if ($('#capText')) $('#capText').textContent = protocolLabel()
  if (dialog === 'start' && $('#deviceModes')) $('#deviceModes').innerHTML = controlMarkup()
}
function devices(expanded = false) {
  if (dialog !== 'devices' && dialog !== 'aux') fromStart = dialog === 'start'
  if (connected) {
    popup(
      'devices',
      '设备连接',
      `<h3 class="green">${icon('bluetooth-connected')}${esc(connected.name)}</h3><p><span id="capText">${protocolLabel()}</span></p><div class="live" id="live"></div><p id="sources"></p><p>轻踩几圈，收到实时功率后可开始骑行。缺失项显示横线。</p>${accessories()}<div class="actions">${btn('disconnect', '断开连接', 'secondary')}${btn('close', '完成', 'primary')}</div>`,
    )
    live()
    return
  }
  popup(
    'devices',
    '连接蓝牙骑行台',
    `<p>轻踩唤醒设备，并断开其他训练软件。FTMS 骑行台可按设备能力调阻，CPS 功率设备可只读训练。</p><div id="results" class="trainerResults"></div><p id="scanState">正在扫描附近的蓝牙骑行台…</p><div class="actions">${btn('rescan', icon('refresh') + '重新扫描', 'secondary')}${expanded ? '' : btn('expanded', '显示其他蓝牙设备', 'secondary')}</div>${expanded ? '<p>扩展扫描包含未广播训练服务的设备。请只选择自己的骑行台，连接后会核对实际服务。</p>' : ''}${accessories()}`,
  )
  found = {}
  clearTimeout(scanTimer)
  if (!native) {
    $('#scanState').textContent = '请在 100K PACE.app 中使用 Mac 蓝牙。'
    return
  }
  if (!reconnecting) send('scan', { expanded })
  scanTimer = setTimeout(() => {
    send('stopScan')
    if ($('#scanState') && !connecting)
      $('#scanState').textContent = Object.keys(found).length
        ? '扫描结束'
        : '未发现设备。请检查蓝牙权限和骑行台连接状态。'
  }, 15000)
}
function get(key) {
  let v = sensors[key]
  return v && performance.now() - v.time < 4500 ? v.value : null
}
function live() {
  sensors = trainer.select(performance.now())
  if ($('#sources')) {
    const describe = (key) => (get(key) == null ? '等待数据' : sensors[key].source)
    $('#sources').textContent =
      '功率来源　' +
      describe('w') +
      '　　 踏频来源　' +
      describe('rpm') +
      (caps.power ? '　　 功率范围　' + caps.power.lo + '–' + caps.power.hi + ' W' : '')
  }
  if ($('#live'))
    $('#live').innerHTML = ['w', 'rpm', 'speed']
      .map(
        (k, i) =>
          `<span><b>${get(k) == null ? '—' : get(k).toFixed(k === 'speed' ? 1 : 0)}</b> ${['W', 'rpm', 'km/h'][i]}</span>`,
      )
      .join('')
}
function navStatus() {
  if ($('#deviceBtn')) $('#deviceBtn').innerHTML = deviceBtn()
}
let queue = [],
  pending = null,
  ackTimer,
  ergOn = false
function pump() {
  if (!connected || pending || !queue.length) return
  pending = queue.shift()
  send('write', { bytes: pending })
  ackTimer = setTimeout(reject, 3800)
}
function resetQ() {
  clearTimeout(ackTimer)
  pending = null
  queue = []
  ergOn = false
}
function reject(reason = '') {
  const warn = erg || pending
  control = 'read'
  resetQ()
  erg = false
  send('release')
  if (warn) {
    if (ride && !ride.demo && !ride.paused)
      pause('骑行台控制未确认。' + reason + '请检查阻力，继续时将使用只读模式。')
    else toast('骑行台未确认控制指令，请检查阻力状态')
  }
}
function ack(bytes) {
  if (!pending || bytes[0] !== 128 || bytes[1] !== pending[0]) return
  if (bytes[2] !== 1) {
    reject(
      {
        2: '设备不支持此指令。',
        3: '设备拒绝目标参数。',
        4: '设备操作失败。',
        5: '未获得控制权，请断开其他控制端。',
      }[bytes[2]] || '',
    )
    return
  }
  clearTimeout(ackTimer)
  if ([4, 5, 17].includes(pending[0])) ergOn = true
  pending = null
  pump()
}
function setErg(start = false) {
  if (!erg || !ride || ride.paused || !connected) return
  const r = ride
  if (start) {
    queue.push([0], [7])
    r.command = null
    r.lastCmd = -2
  }
  const watts = goal()
  const slope = Math.round(M.grade(r.km * 1000) * 10) / 10
  const bound = control === 'erg' ? caps.power : caps.resistance
  if (control === 'erg' && bound && (watts < bound.lo || watts > bound.hi)) {
    reject()
    return
  }
  let value = control === 'sim' ? slope : control === 'brake' ? r.brake : watts
  if (control === 'erg' && r.command != null && r.c.steps[r.i].d >= 60 && Math.abs(value - r.command) > 30)
    value = r.command + Math.sign(value - r.command) * 30
  if (r.command === value) return
  if (!start && control === 'sim' && r.total - r.lastCmd < 1) return
  r.command = value
  r.lastCmd = r.total
  queue = queue.filter((a) => ![4, 5, 17].includes(a[0]))
  queue.push(R.command(control, value, bound, shortResistance))
  pump()
}
function adjustBrake(up) {
  const b = caps.resistance
  if (!b || !ride || ride.paused) return
  const max = b.lo + Math.floor((b.hi - b.lo) / b.step) * b.step
  ride.brake = Math.max(b.lo, Math.min(max, ride.brake + (up ? b.step : -b.step)))
  setErg()
}
function stopErg() {
  if (!erg) return
  ergOn = false
  queue = [[8, 1]]
  pump()
}
window.ble = (event, d) => {
  if (event.startsWith('aux')) return accessoryEvent(event, d)
  switch (event) {
    case 'found':
      if (!$('#results') || connecting) return
      found[d.id] = d
      const rank = (v) => (v.profiles?.includes('FTMS') ? 2 : v.profiles?.includes('CPS') ? 1 : 0)
      $('#results').innerHTML = Object.values(found)
        .sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name))
        .map((v) =>
          btn(
            'connect-' + v.id,
            icon('bluetooth') +
              '<span>' +
              esc(v.name) +
              ' · ' +
              esc(v.id.slice(-4)) +
              '</span><small>' +
              esc(v.profiles?.join(' + ') || '待验证') +
              '</small>' +
              icon('chevron-right'),
            'device wide',
          ),
        )
        .join('')
      break
    case 'properties':
      properties(d.properties)
      break
    case 'ready':
      if (!connecting) {
        send('disconnect')
        return
      }
      connected = d
      caps = {}
      properties(d.properties)
      if (reconnecting) {
        reconnecting = false
        toast('已重新连接，请确认功率后继续')
        if (ride?.paused && dialog === 'pause') pause('骑行台已重新连接，确认实时功率后可以只读模式继续。')
      }
      can = d.can && d.ftms
      sensors = {}
      trainer = new TrainerData()
      shortResistance = false
      control = 'read'
      connecting = false
      clearTimeout(scanTimer)
      navStatus()
      if (dialog === 'devices') devices()
      break
    case 'streams':
      if (!connected) return
      Object.assign(connected, d)
      can = !!(d.can && d.ftms)
      trainer.restrict(d.streams)
      properties(d.properties)
      live()
      break
    case 'cap':
      can = !!(d.can && connected?.ftms)
      if (!can && erg) reject('控制通道已关闭。')
      refreshDevice()
      break
    case 'data':
      if (!connected) return
      if (connected.streams && Object.hasOwn(profiles, d.key) && !connected.streams.includes(d.key)) return
      if (d.key === '2AD9') {
        ack(d.bytes)
        return
      }
      if (d.key === '2ADA') {
        const code = d.bytes[0]
        if (erg && (code === 255 || code === 1 || code === 3 || (code === 2 && !ride?.paused))) {
          reject(code === 255 ? '骑行台已收回控制权。' : '设备已停止或重置。')
        }
        return
      }
      trainer.ingest(d.key, d.bytes, performance.now())
      live()
      break
    case 'writeError':
      reject()
      break
    case 'lost':
      connecting = false
      connected = null
      trainer = new TrainerData()
      caps = {}
      control = 'read'
      can = erg = false
      resetQ()
      sensors = {}
      navStatus()
      if (dialog === 'aux') stopAux()
      if (['devices', 'start', 'aux'].includes(dialog)) close()
      if (ride && !ride.demo) pause('连接中断。请重新连接骑行台，或结束并保存本次训练。')
      toast(d.msg)
      reconnecting = false
      if (d.retry && ride && !ride.demo) {
        reconnectTimer = setTimeout(() => {
          if (ride?.paused && !connected && !connecting && dialog === 'pause') {
            connecting = reconnecting = true
            send('reconnect')
            toast('正在重新连接上次骑行台')
          }
        }, 2000)
      }
      break
    case 'error':
      if ($('#scanState')) {
        clearTimeout(scanTimer)
        $('#scanState').textContent = d.msg
      } else toast(d.msg)
      break
  }
}
let selection = { route: 0, lv: 2, free: false, layout: 0, light: 0, ghost: true },
  restoring = false,
  reconnecting = false,
  reconnectTimer
const layouts = ['专业训练', '沉浸骑行', '纯数据']
const blurLevels = ['关闭', '自然', '强烈']
const lights = ['随路线', '清晨', '晴昼', '黄昏', '夜间']
const modes = { read: '只读', erg: 'ERG 功率', sim: 'SIM 坡度', brake: '固定阻力' }
let caps = {},
  control = 'read',
  ghost = null
function properties(p = {}) {
  caps = {
    ...caps,
    ...(p['2ACC'] ? { erg: false, brake: false, sim: false, ...R.feature(p['2ACC']) } : {}),
    ...(p['2AD6'] ? { resistance: R.range(p['2AD6']) } : {}),
    ...(p['2AD8'] ? { power: R.range(p['2AD8']) } : {}),
  }
  if (!caps.resistance || caps.resistance.lo < 0 || caps.resistance.hi > 255) shortResistance = false
  if (erg && !available(control)) reject('设备已变更控制能力。')
  refreshDevice()
}
function available(k) {
  return (
    k === 'read' ||
    (can &&
      !restoring &&
      (!selection.test || k === 'brake') &&
      ((k === 'erg' && caps.erg === true && !selection.free) ||
        (k === 'sim' && caps.sim) ||
        (k === 'brake' && caps.brake && caps.resistance)))
  )
}
function controlMarkup() {
  if (!available(control)) control = 'read'
  const b = caps.resistance
  const variant =
    control === 'brake' && b && b.lo >= 0 && b.hi <= 255
      ? '<label class="brakeFormat">旧版 8 位阻力指令 <input type="checkbox" id="brake8" ' +
        (shortResistance ? 'checked' : '') +
        '></label>'
      : ''
  return `<div class="choices">${Object.keys(modes)
    .map(
      (k) =>
        `<button data-a="control-${k}" ${!available(k) ? 'disabled' : ''} class="${control === k ? 'on' : ''}">${modes[k]}</button>`,
    )
    .join(
      '',
    )}</div><p>${{ read: '仅读取设备数据，手动调整阻力。灰色选项需要设备明确支持。', erg: '按分段目标调阻。请核对 FTP，先稳定踩踏再开始。', sim: '阻力随路线坡度变化，模拟坡度限于 ±8%。', brake: '从设备最低阻力起步，骑行中按 [ 或 ] 调整一级。' }[control]}</p>${variant}`
}
const level = () =>
  restoring ? db.draft.c : selection.test ? E.ftpTest : E.plan(index, selection.lv, db.ftp, minutes)
function matches(a, demo) {
  return (
    a.route === selection.route &&
    a.demo === demo &&
    a.complete &&
    a.rows?.length > 0 &&
    !!a.free === selection.free &&
    (a.free ||
      (!selection.test &&
        !a.test &&
        a.minutes === (restoring ? db.draft.c.minutes : minutes) &&
        a.course === index &&
        a.lv === selection.lv))
  )
}
function setup() {
  const c = level(),
    route = R.routes[selection.route],
    free = selection.free
  const prev = db.history.some((a) => matches(a, !!restoring ? db.draft.demo : !connected))
  popup(
    'start',
    restoring ? '继续上次骑行' : free ? '自由骑行' : c.name,
    `<div class="setup"><div>
 ${free ? '<p>路线骑完一圈即完成，也可以随时结束保存。</p>' : c.test ? `<div class="testIntro"><b>50 分钟　·　20 分钟自主配速</b><p>${c.info}</p>${profile(c)}<p>选只读或固定阻力。测试段暂停、功率缺失或模拟骑行均不估算 FTP。</p></div>` : `${restoring ? '' : durations()}<div class="choices levels">${[1, 2, 3, 4, 5].map((n) => btn('lv-' + n, 'Lv.' + n, n === selection.lv ? 'on' : '')).join('')}</div><p>${c.info}</p>${profile(c)}<div class="planInfo"><b>${c.duration / 60} 分钟</b> 预计用时　<b>${c.stress}</b> SP　·　FTP ${db.ftp} W</div>`}
 <h4>路线选择</h4><div class="routeList">${R.routes.map((t) => btn('route-' + t.id, `<svg viewBox="0 0 240 45" preserveAspectRatio="none"><polygon fill="${t.color}" opacity=".3" points="0,45 ${t.profile.join(' ')} 240,45"/><polyline points="${t.profile.join(' ')}" stroke="${t.color}" fill="none" stroke-width="3"/></svg><b>${t.name}</b><span>${t.detail}</span><small>${t.km} km　↗ ${t.gain} m</small>`, t === route ? 'selected' : '')).join('')}</div></div>
 <div><h4>骑行界面</h4><div class="choices">${layouts.map((t, i) => btn('layout-' + i, t, i === selection.layout ? 'on' : '')).join('')}</div>
 <h4>时段</h4><div class="choices daytime">${lights.map((t, i) => btn('light-' + i, t, i === selection.light ? 'on' : '')).join('')}</div>
 <h4>动态模糊　·　B 键切换</h4><div class="choices">${blurLevels.map((t, i) => btn('blur-' + i, t, i === db.blur ? 'on' : '')).join('')}</div>
 ${
   restoring
     ? ''
     : btn(
         'plan',
         icon('bottle') +
           '补给计划 · ' +
           (db.plan
             ?.filter((x) => x.on)
             .map((x) => x.label + ' ' + x.every + ' 分')
             .join(' / ') || '未开启') +
           icon('chevron-right'),
         'device wide planLink',
       )
 }
 ${btn('soundpanel', icon(db.mix.mute ? 'volume-off' : 'volume') + '骑行声场 · ' + (db.mix.mute ? '已静音' : places[selection.route][1]) + icon('chevron-right'), 'device wide soundLink')}
 <label class="ghostLabel">个人最佳影子 ${prev ? '' : '· 暂无匹配记录'} <input type="checkbox" id="shadow" ${prev && selection.ghost ? 'checked' : ''} ${prev ? '' : 'disabled'}></label>
 <h4>设备与控制</h4>${restoring && db.draft.demo ? '<p>继续模拟记录，不向设备发送控制指令。</p>' : btn('devices', icon('bluetooth') + (connected ? esc(connected.name) : '连接蓝牙骑行台') + icon('chevron-right'), 'device wide')}
 ${connected && !(restoring && db.draft.demo) ? '<div id="deviceModes">' + controlMarkup() + '</div>' : '<p>模拟体验不控制设备，记录独立标记。</p>'}
 ${restoring ? btn('restore', icon('player-play') + '从 ' + clock(db.draft.total) + ' 继续', 'primary wide') : connected ? btn('real', icon('player-play') + '开始训练', 'primary wide') : btn('demo', icon('player-play') + '模拟体验', 'primary wide')}
 </div></div>`,
  )
  $('article').classList.add('setupPanel')
  $('article h2').insertAdjacentHTML(
    'afterend',
    '<span class=kitLabel>100K　/　' + bikeName(restoring ? db.draft.kit : db.kit) + '</span>',
  )
  if (c.test && !free) $('.ghostLabel').hidden = true
  if (restoring)
    document.querySelectorAll('.levels button,.routeList button').forEach((b) => (b.disabled = true))
  $('#shadow').onchange = (e) => (selection.ghost = e.target.checked)
}
function start(free = false, test = false) {
  if (db.draft && !restoring) {
    popup(
      'draft',
      '还有未完成的骑行',
      `<p>${db.draft.c.name} · ${clock(db.draft.total)} · ${db.draft.demo ? '模拟' : '实际'}。继续原记录，或删除这条草稿后开始新骑行。</p><div class="actions">${btn('clearDraft', '删除草稿', 'secondary')}${btn('recover', '恢复骑行', 'primary')}</div>`,
    )
    return
  }
  if (!restoring) {
    if (!free) selection.lv = 2
    selection.test = test
    selection.free = free
    control = 'read'
  }
  setup()
}
function recover() {
  const r = db.draft
  if (!r) return
  if (db.ftp !== r.ftp || db.weight !== r.weight) {
    toast('请先恢复原记录的 FTP ' + r.ftp + ' W 和体重 ' + r.weight + ' kg')
    return
  }
  restoring = true
  index = r.index
  selection = { ...selection, ...r.selection, layout: r.layout, test: !!r.c.test }
  if (E.durations.includes(r.c.minutes)) minutes = r.c.minutes
  control = 'read'
  setup()
}
function checkpoint(leave = false) {
  if (!ride || !ride.total) return
  const { last, missing, stall, ...state } = ride
  const draft = { ...state, selection: { ...selection }, index, ftp: ride.ftp, weight: ride.weight }
  if (leave) {
    db.draft = draft
    stopScore()
    ride = null
    track?.dispose()
    track = null
    erg = false
    send('session', { active: false })
    close()
    save()
    home()
  } else {
    const json = JSON.stringify(draft)
    if (native) send('checkpoint', { json })
    else
      try {
        localStorage.paceDraft = json
      } catch {}
  }
}
function clearDraft() {
  delete db.draft
  send('checkpoint', { json: '' })
  if (!native) localStorage.removeItem('paceDraft')
}
function selectGhost() {
  if (!selection.ghost) return null
  return (
    db.history
      .filter((a) => matches(a, ride.demo) && a.id !== ride.start)
      .sort((a, b) => (ride.free ? a.time - b.time : b.km - a.km))[0] || null
  )
}
function setLayout(i) {
  ride.layout = i
  ride.digitN = -1
  $('#hud').className = 'view' + i + (ride.free ? ' free' : '') + (ride.c.test ? ' ftpTest' : '')
  $('#layoutName').textContent = layouts[i]
  $('#world').hidden = i === 2
  if (i === 2) track?.pause()
  showControls()
}
let hideTimer
function showControls() {
  if (!ride) return
  clearTimeout(hideTimer)
  $('#hud').classList.remove('sleep')
  if (ride.layout === 1)
    hideTimer = setTimeout(() => {
      if (ride && !ride.paused && !document.querySelector('#hud button:hover'))
        $('#hud').classList.add('sleep')
    }, 3500)
}
document.addEventListener('mousemove', showControls)
function paintExtra(r, w, rpm, hr, aim, s, now) {
  const vv = r.values,
    free = r.free
  const phase = free ? (r.km * 1000) / M.length : (s.start + r.time) / r.c.duration
  if (free) {
    $('#stage').textContent = R.routes[r.route].name
    $('#remain').textContent = (M.length / 1000 - r.km).toFixed(2) + ' km'
    $('#done').style.width = phase * 100 + '%'
    $('#left').textContent = '已骑行 ' + clock(r.total)
    $('#hint').textContent = '自由节奏'
    $('#cadGoal').textContent = '均速 ' + vv.speedAvg + ' km/h'
    $('#goal').textContent = vv.avg
    $('#delta').textContent = ''
    $('#progress').textContent = Math.floor(phase * 100) + '%'
    $('#next').textContent = '距离终点 ' + Math.max(0, M.length / 1000 - r.km).toFixed(2) + ' km'
    $('#pin').style.left = $('#past').style.width = phase * 100 + '%'
  }
  const g = ghost?.rows[Math.max(0, Math.floor(r.total) - 1)],
    gd = g ? +g[6] * 1000 : null
  const gap = gd == null ? null : Math.round(r.km * 1000 - gd)
  const age = sensors.w ? Math.round(now - sensors.w.time) : null
  $('#signal').textContent =
    (r.demo
      ? '模拟数据'
      : age == null
        ? '等待功率'
        : age > 2200
          ? '信号延迟 ' + (age / 1000).toFixed(1) + ' s'
          : '功率更新于 ' + age + ' ms 前') +
    (gap != null ? '　影子 ' + (gap >= 0 ? '领先 ' : '落后 ') + Math.abs(gap) + ' m' : '')
  $('#signal').classList.toggle('warn', !r.demo && age > 2200)
  $('#brakeControls').hidden = !(control === 'brake' && erg)
  if (control === 'brake' && erg)
    $('#mode').textContent = ergOn ? '阻力 ' + (r.brake / 10).toFixed(1) : '请求控制'
  if (erg && control === 'sim') $('#mode').textContent = 'SIM · ' + (ergOn ? '坡度联动' : '请求控制')
  if (!free && s.d - r.time <= 10 && r.i < r.c.steps.length - 1) {
    $('#next').classList.add('upcoming')
    $('#next').textContent = Math.ceil(s.d - r.time) + ' 秒后 · ' + $('#next').textContent
  } else $('#next').classList.remove('upcoming')
  if (r.layout !== 2) {
    track?.update(r.km * 1000, rpm ?? (w > 0 ? 80 : 0), r.cam, r.speed / 3.6, gd, g?.[4] || 0)
    return
  }
  const n = r.rows.length
  if (r.digitN === n) return
  r.digitN = n
  $('#lines').innerHTML = [
    [3, '功率', 'W', '#ff883d', db.ftp * 1.7],
    [7, '心率', 'bpm', '#ff6a89', 220],
    [4, '踏频', 'rpm', '#5be4eb', 160],
  ]
    .map(
      ([k, label, u, col, top]) =>
        `<div><small>${label} · ${u}</small><b style="color:${col}">${[w, hr, rpm][[3, 7, 4].indexOf(k)] ?? '—'}</b><svg viewBox="0 0 600 100" preserveAspectRatio="none">${!free && k === 3 ? A.graph(r.rows.slice(-300), 2, top, 600, 100, '#8797af') : ''}${A.graph(r.rows.slice(-300), k, top, 600, 100, col)}</svg></div>`,
    )
    .join('')
}
function summary(i, fresh = false) {
  const a = db.history[i]
  popup(
    'summary',
    fresh ? (a.complete ? '训练完成' : '骑行已保存') : '训练报告',
    A.report(a, db.history) +
      fuelReport(a) +
      `<div class="actions reportActions">${btn('delete-' + i, icon('trash'), 'ico', '删除记录')}${btn('export-' + i, 'CSV', 'secondary')}${btn('fit-' + i, 'FIT', 'secondary')}${btn('tcx-' + i, 'TCX', 'secondary')}${btn('close', '完成', 'primary')}</div>`,
  )
  $('article').classList.add('report')
  $('.reportPlot svg').onmousemove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect(),
      r = a.rows[Math.floor(((e.clientX - rect.x) / rect.width) * a.rows.length)]
    if (r)
      $('#cursor').textContent =
        clock(r[0]) + '　' + (r[3] ?? '—') + ' W　' + (r[7] ?? '—') + ' bpm　' + (r[4] ?? '—') + ' rpm'
  }
}
function download(i, format) {
  const a = db.history[i]
  if (!a.rows.length) {
    toast('暂无逐秒数据')
    return
  }
  const data = format === 'fit' ? F.fit(a) : format === 'tcx' ? F.tcx(a) : M.csv(a)
  if (native) send('export', { csv: format === 'fit' ? F.as64(data) : data, format })
  else {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([data]))
    link.download = '100K-PACE.' + format
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
}
const goal = () => target(ride.c.steps[ride.i], db.ftp, ride.bias)
const slots = () => db.slots || M.initial
function hud(r, resume = false) {
  if (!resume) M.init(r)
  const route = R.routes[r.route],
    hills = route.profile
  const mapPath = Array.from({ length: 241 }, (_, i) => [i, 30 + M.road((i * route.length) / 240) * 0.8])
  main.innerHTML = `<div id="world"></div><div id="hud">
 <div id="fuel" role="status"></div>
 <section class="block rideName"><div class="deviceLine"><div id="mode"></div><div id="brakeControls" hidden>${btn('brakedown', '−', '', '降低阻力 [')}${btn('brakeup', '+', '', '增加阻力 ]')}</div></div><b>${r.c.name}</b><span id="left"></span><span id="signal"></span></section>
 <section class="block strip">${[
   ['速度', 'km/h', 'brand-speedtest', 0],
   ['距离', 'km', 'route', 1],
   ['爬升', 'm', 'mountain', 4],
   ['骑行时间', '', 'clock', 2],
   ['踏频', 'rpm', 'bike', 3],
   ['心率', 'bpm', 'heart', 5],
 ]
   .map(([n, u, ico, i]) => `<div><small>${icon(ico)}<span>${n}</span> ${u}</small><b id="m${i}">—</b></div>`)
   .join('')}</section>
 <section id="lines" class="block"></section><div class="block cameras">${btn('cycle', '<span id="layoutName"></span>', '', '切换仪表 V')}${btn('data', icon('layout-grid'), '', '全部数据 D')}${btn('soundpanel', icon('volume'), 'ico', '骑行声场 · M 静音')}${btn('camera', icon('camera'), 'ico', '切换视角 C · 跟车 / 远景 / 第一人称 / 侧面 / 近景 / 斜后方')}${btn('full', icon('arrows-maximize'), 'ico', '切换全屏')}</div>
 <div class="rail leftRail">
 <section class="block effort"><div class="band row"><strong id="stage"></strong><b id="remain"></b><i id="done"></i></div>
 <div class="wattsRow"><div><small>实时功率 W</small><b id="watts">—</b></div><div><small>${r.free ? '平均' : '目标'} W</small><b id="goal">—</b><span id="delta"></span></div></div>
 <div class="zones">${[55, 75, 90, 105, 120, 150, 220].map((n, i) => `<span>Z${i + 1}</span>`).join('')}</div>
 <div class="miniStats row"><div><b id="ratio"></b> W/kg</div><div><b id="ftpPct"></b> FTP</div></div>
 <div class="row cues"><strong id="hint"></strong><span id="cadGoal"></span></div>
 </section>
 <section class="block trend"><div class="row"><b>实时曲线</b><small>最近 60 秒</small></div><svg viewBox="0 0 240 72" preserveAspectRatio="none"><path d="M0 18H240 M0 36H240 M0 54H240" stroke="#ffffff25" stroke-dasharray="2 3"/><g stroke-width="2" fill="none"><path id="trend0" stroke="#ff8c42"/><path id="trend1" stroke="#56dcf7"/><path id="trend2" stroke="#ff637c"/></g></svg><div class="legend"><span>W/kg</span><span>踏频</span><span>心率</span></div></section></div>
 <div class="rail rightRail">
 <section class="block terrain"><div class="row"><strong>${route.name}</strong><span id="slope"></span></div>
 <svg viewBox="0 0 240 106" preserveAspectRatio="none"><path fill="#235774" d="M0 0 H240 V9L204 6L134 18L80 10L0 23Z"/><path fill="#193c3a" d="M0 58V40L40 38L90 46L150 38L200 43L240 41V58z"/><polyline id="bends" points="${mapPath.join(' ')}" fill="none" stroke="#c6d9e6" stroke-width="3"/><g transform="translate(0 63)"><polygon points="0,41 ${hills.join(' ')} 240,41" fill="#35718a"/><polyline points="${hills.join(' ')}" fill="none" stroke="#79daf6" stroke-width="1.5"/></g>
 <path id="locLine" stroke="#ff8845" stroke-width="1.6"/><circle id="locPoint" r="5.1" fill="#ff6625" stroke="white" stroke-width="2"/></svg>
 <div class="row routeLabel" title="上图显示前方约 500 米，下图为全程海拔"><span id="kmLeft"></span><span id="altitude"></span></div></section>
 <section class="block side"><div class="row tabs">${btn('tab-stats', '数据')}${btn('tab-laps', '分圈')}${btn('tab-blocks', '训练段')}${btn('data', icon('adjustments-horizontal'), '', '自选数据')}</div><div id="sideBody"></div></section>
 </div>
 <div class="bottom block"><div class="row"><strong id="next"></strong><span id="progress"></span></div><div id="timeline">${r.free ? '<svg viewBox="0 0 240 45" class="profile" preserveAspectRatio="none"><polygon fill="#3c90b1" points="0,45 ' + hills.join(' ') + ' 240,45"/></svg>' : profile(r.c)}<div id="past"></div><div id="pin"></div></div>
 <div class="row controls"><div>${btn('down', icon('minus'), 'ico', '降低强度 ↓')}<b id="bias"></b>${btn('up', icon('plus'), 'ico', '提高强度 ↑')}</div><div>${btn('pause', icon('player-pause') + '暂停', 'primary')}${btn('skip', icon('player-track-next') + '下一段', 'secondary')}${btn('lap', icon('stopwatch') + '计圈', 'secondary', '手动计圈 Tab')}</div>${btn('end', icon('flag') + '结束骑行', 'secondary')}</div></div></div>`
  side(r)
  setLayout(r.layout)
  fuelHUD(r)
}
function side(r) {
  for (let b of document.querySelectorAll('.tabs button'))
    b.classList.toggle('current', b.dataset.a === 'tab-' + r.tab)
  if (r.tab === 'stats') {
    $('#sideBody').innerHTML =
      '<div class="tiles">' +
      slots()
        .map((k, i) =>
          btn(
            'slot-' + i,
            `<small>${M.fields[k][0]}</small><b data-k="${k}">${r.values[k] || '—'}</b> <span>${M.fields[k][1]}</span>`,
            'cell',
          ),
        )
        .join('') +
      '</div>'
  } else if (r.tab === 'blocks') {
    $('#sideBody').innerHTML =
      '<div class="scrollStats">' +
      r.c.steps
        .map(
          (s, i) =>
            `<div class="stepRow ${i === r.i ? 'active' : ''}"><span>${r.completed[i] === 'star' ? '★' : r.completed[i] === 'skip' ? '↷' : r.completed[i] ? '✓' : i + 1}　${s.label}</span><b>${s.open ? '自主配速' : target(s, db.ftp, r.bias) + ' W'}</b>${clock(s.d)}</div>`,
        )
        .join('') +
      '</div>'
    let el = $('.scrollStats')
    el.scrollTop = Math.max(0, (r.i - 1) * 32)
  } else {
    $('#sideBody').innerHTML =
      '<div class="scrollStats"><div class="stepRow"><span>圈数 / 时间</span><b>均功率</b>心率 / 踏频</div><div id="lapNow" class="stepRow active">' +
      lapLine(M.summarize(r, r.lap), r.laps.length + 1) +
      '</div>' +
      [...r.laps]
        .reverse()
        .map((l, i) => '<div class="stepRow">' + lapLine(l, r.laps.length - i) + '</div>')
        .join('') +
      '</div>'
  }
}
const lapLine = (l, i) =>
  `<span>${i}　${clock(l.time)}</span><b>${M.fix(l.p)} W</b>${M.fix(l.hr)} / ${M.fix(l.rpm)}`
function dataPanel(idx = -1) {
  const a = slots()
  popup(
    'data',
    ride.demo ? '骑行数据 · 模拟体验' : '骑行数据',
    `<p>选择右侧常驻的 6 项数据。骑行计时继续，按空格暂停。</p><div class="slotSelect">${a
      .map(
        (k, i) =>
          `<label class="${i === idx ? 'focused' : ''}">${i + 1}<select id="slot${i}">${Object.entries(
            M.fields,
          )
            .map(([id, [label]]) => `<option value="${id}" ${id === k ? 'selected' : ''}>${label}</option>`)
            .join('')}</select></label>`,
      )
      .join('')}</div><div class="detailsGrid">${Object.entries(M.fields)
      .map(
        ([k, [name, u]]) =>
          `<div class="cell"><small>${name}</small><b data-k="${k}">${ride.values[k]}</b> <span>${u}</span></div>`,
      )
      .join(
        '',
      )}</div><p>「—」表示未收到有效数据。加权功率、训练负荷、热量为估算值。</p>${btn('apply', '保存显示项目', 'primary wide')}`,
  )
  $('article').classList.add('wideData')
}
function routeAndStats(r, w, rpm, hr, aim, s) {
  const vv = r.values,
    dist = r.km * 1000,
    at = dist % M.length,
    x = (240 * at) / M.length,
    y = 30 + M.road(at) * 0.84
  $('#m4').textContent = Math.floor(r.gain)
  $('#m5').textContent = vv.hr
  $('#slope').textContent = (+vv.slope > 0 ? '+' : '') + vv.slope + '%'
  const cut = Math.floor(at / 3) * 3
  if (r.cut !== cut) {
    r.cut = cut
    $('#bends').setAttribute(
      'points',
      Array.from(
        { length: 121 },
        (_, i) => i * 2 + ',' + (30 + M.road(cut - 105 + i * 5) * 0.84).toFixed(1),
      ).join(' '),
    )
  }
  $('#locLine').setAttribute('d', `M${x} 63V105`)
  $('#locPoint').setAttribute('cx', 42)
  $('#locPoint').setAttribute('cy', y)
  $('#kmLeft').textContent =
    '第 ' + (1 + Math.floor(dist / M.length)) + ' 圈 · 余 ' + ((M.length - at) / 1000).toFixed(1) + ' km'
  $('#altitude').textContent = '海拔 ' + vv.alt + ' m'
  $('#done').style.width = (r.time / s.d) * 100 + '%'
  $('#goal').textContent = aim
  $('#delta').textContent = w == null ? '—' : (w >= aim ? '+' : '') + (w - aim) + ' W'
  $('#ratio').textContent = vv.wkg
  $('#ftpPct').textContent = vv.ftp === '—' ? '—' : vv.ftp + '%'
  $('#cadGoal').textContent = '目标 ' + s.rpm + ' rpm'
  const z = w == null ? -1 : R.zIndex((100 * w) / db.ftp)
  document.querySelectorAll('.zones span').forEach((el, i) => el.classList.toggle('zactive', i === z))
  const steps = r.c.steps,
    stars = r.completed.filter((c) => c === 'star').length
  $('#progress').textContent =
    '★ ' + stars + ' / ' + steps.length + '　' + Math.floor(((s.start + r.time) / r.c.duration) * 100) + '%'
  if ($('#lapNow')) $('#lapNow').innerHTML = lapLine(M.summarize(r, r.lap), r.laps.length + 1)
  document.querySelectorAll('[data-k]').forEach((el) => {
    let val = vv[el.dataset.k]
    if (el.textContent !== val) el.textContent = val
  })
  if (r.lastChart === r.rows.length) return
  r.lastChart = r.rows.length
  const rows = r.rows.slice(-60)
  for (const [i, [k, top]] of [
    [3, db.ftp * 1.65],
    [4, 150],
    [7, 215],
  ].entries()) {
    let path = '',
      start = true
    rows.forEach((a, j) => {
      if (a[k] == null) {
        start = true
        return
      }
      path +=
        (start ? 'M' : 'L') +
        (((j + 60 - rows.length) * 240) / 59).toFixed(1) +
        ' ' +
        (70 - 68 * Math.min(1, a[k] / top)).toFixed(1)
      start = false
    })
    $('#trend' + i).setAttribute('d', path)
  }
}

function begin(demo) {
  if (!demo && !connected) return
  if (!demo && get('w') == null) {
    toast('请先轻踩几圈，等待功率数据')
    return
  }
  erg = !demo && control !== 'read' && available(control)
  if (erg && (!get('w') || (get('rpm') != null && get('rpm') < 45))) {
    toast('先保持稳定踩踏，再开启调阻')
    return
  }
  if (!demo && pending) {
    toast('请等待上一次控制指令完成')
    return
  }
  close()
  try {
    audio ??= new AudioContext()
    audio.resume()
  } catch {}
  ride = {
    demo,
    index,
    route: selection.route,
    layout: selection.layout,
    brake: caps.resistance?.lo ?? 0,
    free: selection.free,
    lv: selection.lv,
    ftp: db.ftp,
    weight: db.weight,
    c: selection.free
      ? { name: '自由骑行', duration: 86400, steps: [{ label: '自由', start: 0, d: 86400, p: 65, rpm: 88 }] }
      : level(),
    i: 0,
    time: 0,
    total: 0,
    bias: 100,
    km: 0,
    speed: 0,
    cam: 0,
    kit: db.kit || defaultKit(),
    fuel: restoring ? [] : newFuel(db.plan),
    energy: 0,
    measured: 0,
    peak: 0,
    rows: [],
    last: performance.now(),
    start: Date.now(),
    skipped: false,
  }
  if (restoring) {
    Object.assign(ride, db.draft, {
      paused: false,
      layout: selection.layout,
      stall: null,
      missing: null,
      speed: 0,
      lastChart: -1,
      digitN: -1,
      cut: -1,
    })
    control = 'read'
    erg = false
  }
  if (ride.c.test && ride.c.steps[ride.i]?.open && restoring) ride.testInvalid = true
  mix = startScore(ride.route)
  M.selectRoute(ride.route)
  ghost = selectGhost()
  hud(ride, restoring)
  restoring = false
  try {
    track = scene($('#world'), ride.route, selection.light, db.blur, ride.kit)
  } catch (e) {
    setLayout(2)
    console.error(e)
    toast('3D 场景不可用，已切换至仪表模式')
  }
  ride.last = performance.now()
  send('session', { active: true })
  send('wake', { on: true })
  setErg(true)
  tick()
  chime(true)
}
function next(skip = false) {
  if ((ride.free || ride.c.test) && skip) return
  const r = ride
  M.block(r, skip)
  if (skip) r.skipped = true
  if (++r.i >= r.c.steps.length) {
    finish(true)
    return
  }
  r.time = 0
  side(r)
  setErg()
  chime(true)
}
function tick() {
  const r = ride
  if (!r || r.paused) return
  const now = performance.now(),
    elapsed = (now - r.last) / 1000
  if (elapsed > 5) {
    pause('计时中断，训练已暂停。')
    return
  }
  // Split delayed ticks at sample and block boundaries so the final second is recorded.
  let left = Math.max(0, elapsed)
  do {
    const dt = Math.min(left, 1 - (r.total % 1), r.c.steps[r.i].d - r.time)
    r.last += dt * 1000
    tickPart(r, dt, now)
    if (!ride || ride.paused) return
    left -= dt
  } while (left > 0.00000001)
  r.last = now
}
function tickPart(r, dt, now) {
  if (!r.demo) sensors = trainer.select(now)
  if (!r.demo && get('w') == null) {
    if ((r.missing ??= now) + 2500 < now) {
      pause('未收到功率数据。请踩踏唤醒骑行台，检查设备后继续。')
      return
    }
  } else r.missing = null
  if (!r.demo) {
    const stopped = get('w') === 0 && (get('rpm') ?? 0) === 0
    const low = erg && control === 'erg' && get('rpm') != null && get('rpm') < 45
    if (stopped || low) {
      r.stall ??= now
      if (now - r.stall >= (erg ? 2500 : 10000)) {
        pause('检测到停踏或低踏频，已暂停。请确认设备阻力后继续。')
        if (erg) {
          erg = false
          control = 'read'
        }
        return
      }
    } else r.stall = null
  }
  const old = Math.floor(r.total)
  let s = r.c.steps[r.i]
  const stepTime = Math.min(dt, s.d - r.time)
  r.total += r.i === r.c.steps.length - 1 ? stepTime : dt
  if (Math.abs(r.total - Math.round(r.total)) < 1e-8) r.total = Math.round(r.total)
  if (advance(r)) chime(true)
  if (Math.floor(r.total) !== old) fuelHUD(r)
  r.time += dt
  let aim = goal()
  const wave = Math.sin(r.total * 1.3) * 0.035 + Math.sin(r.total * 3.5) * 0.02
  const w = r.demo ? num(aim * (1 + wave + (r.free ? 0.12 * Math.sin(r.total * 0.05) : 0))) : get('w'),
    rpm = r.demo ? num(s.rpm + wave * 50) : get('rpm')
  const bal = r.demo ? 49 + Math.round(Math.sin(r.total / 7) * 2) : (getAux('lr', 'bal') ?? get('bal')),
    core = r.demo ? 36.8 + 0.6 * (1 - Math.exp(-r.total / 800)) : getAux('core', 'core'),
    hsi = r.demo ? 0.5 + 2 * (1 - Math.exp(-r.total / 800)) : getAux('core', 'hsi'),
    hr = r.demo
      ? num(
          85 +
            55 * (1 - Math.exp(-r.total / 180)) +
            9 * Math.sin(r.total / 18) +
            Math.min(35, (aim / db.ftp) * 18),
        )
      : (getAux('hr', 'hr') ?? get('hr') ?? getAux('core', 'hr'))
  const d0 = r.km * 1000
  if (w != null) {
    r.energy += w * dt
    r.measured += dt
    r.peak = Math.max(r.peak, w)
  }
  const speed = get('speed')
  r.speed = R.virtualSpeed(r, db, w, d0, dt)
  if (Math.floor(r.total) !== old) {
    mix?.update(r.speed, (w ?? 0) / r.ftp)
    if (mix && $('#onAir #playing')) $('#onAir #playing').textContent = mix.title
  }
  r.km += (dt * r.speed) / 3600
  M.integrate(r, dt, d0, w, rpm, hr, aim, s.rpm)
  if (Math.floor(r.total) !== old) {
    if (erg) {
      send('pulse')
      if (r.time < s.d) setErg()
    }
    if (s.d - Math.floor(r.time) === 10 && r.c.steps[r.i + 1]) chime(true)
    if (s.d - r.time < 4 && s.d > r.time) chime()
    r.rows.push([
      Math.floor(r.total),
      r.i + 1,
      r.free || s.open ? null : aim,
      w,
      rpm == null ? null : +rpm.toFixed(1),
      r.speed.toFixed(1),
      r.km.toFixed(3),
      hr,
      bal,
      core == null ? null : M.fix(core, 2),
      hsi == null ? null : M.fix(hsi, 1),
      r.laps.length + 1,
    ])
    M.sample(r)
  }
  const vv = M.values(r, db, w, rpm, hr, bal, core, hsi, clock)
  if (Math.floor(r.total) !== old)
    r.rows
      .at(-1)
      .push(
        vv.alt,
        vv.gain,
        vv.slope,
        vv.wkg,
        vv.wp,
        vv.sp,
        vv.kj,
        vv.cal,
        '虚拟',
        r.demo ? null : speed,
        r.demo || !sensors.w ? null : Math.round(now - sensors.w.time),
        r.free || s.open ? null : s.rpm,
        r.demo ? '模拟' : erg ? modes[control] : '只读',
      )
  if (r.free && r.km * 1000 >= M.length) {
    finish(true)
    return
  }
  if (r.time >= s.d - 1e-8) {
    next()
    if (!ride) return
    s = r.c.steps[r.i]
    aim = goal()
  }
  ;[r.speed.toFixed(1), r.km.toFixed(2), clock(r.total), rpm == null ? '—' : num(rpm)].forEach(
    (v, i) => ($('#m' + i).textContent = v),
  )
  $('#m0').parentElement.querySelector('small span').textContent = '虚拟速度'
  $('#mode').textContent = r.demo
    ? '模拟体验'
    : erg
      ? ergOn
        ? 'ERG 自动调阻'
        : '正在请求 ERG'
      : '蓝牙 · 只读'
  $('#stage').textContent = r.i + 1 + ' / ' + r.c.steps.length + '　' + s.label
  $('#remain').textContent = clock(Math.ceil(s.d - r.time))
  $('#watts').textContent = w ?? '—'
  routeAndStats(r, w, rpm, hr, aim, s)
  const cue = R.qualify(w, rpm, aim, s.rpm)
  $('#hint').textContent = cue
  $('#hint').style.color = cue === '保持节奏' || r.free ? '#61eec2' : '#ffca65'
  const n = r.c.steps[r.i + 1]
  $('#next').textContent = n
    ? '下一段　' + n.label + ' · ' + target(n, db.ftp, r.bias) + ' W · ' + clock(n.d)
    : '最后一段'
  $('#left').textContent = '剩余 ' + clock(Math.ceil(r.c.duration - s.start - r.time))
  $('#bias').textContent = r.bias + '%'
  $('#past').style.width = $('#pin').style.left = ((s.start + r.time) * 100) / r.c.duration + '%'
  paintExtra(r, w, rpm, hr, aim, s, now)
  if (r.c.test) {
    $('#progress').textContent = Math.floor(((s.start + r.time) * 100) / r.c.duration) + '%'
    if (n?.open)
      $('#next').textContent =
        (s.d - r.time <= 10 ? Math.ceil(s.d - r.time) + ' 秒后 · ' : '下一段　') + '自主测试 · 20 分钟'
    if (s.open) {
      $('#hint').textContent = r.testInvalid ? '测试已中断' : '自主配速'
      $('#cadGoal').textContent = '段均 ' + vv.blockP + ' W'
      $('#goal').textContent = '—'
      $('#delta').textContent = ''
    }
  }
  if (Math.floor(r.total) !== old && Math.floor(r.total) % 15 === 0) checkpoint()
}
function pause(note = '') {
  if (!ride) return
  if (dialog === 'aux') stopAux()
  if (!ride.paused) {
    if (ride.c.steps[ride.i]?.open) {
      ride.testInvalid = true
      note = '自主测试已中断，本次不估算 FTP。' + note
    }
    ride.paused = true
    $('#onAir')?.remove()
    mix?.pause()
    stopErg()
    track?.pause()
    checkpoint()
    send('wake', { on: false })
  }
  popup(
    'pause',
    '训练暂停',
    `<p>${note || ride.c.name + ' · 已骑行 ' + clock(ride.total) + ' · ' + ride.km.toFixed(2) + ' km'}</p>${!ride.demo ? deviceBtn() : ''}<div class="actions">${btn('saveDraft', '稍后继续', 'secondary')}${btn('end', '结束骑行', 'secondary')}${btn('resume', '继续骑行', 'primary')}</div>`,
  )
}
function resume() {
  if (!ride.demo && !connected) {
    devices()
    return
  }
  if (!ride.demo && get('w') == null) {
    toast('请轻踩几圈，等待骑行台回传功率')
    return
  }
  if (erg && (!get('w') || (get('rpm') != null && get('rpm') < 45))) {
    toast('请先稳定踩踏再继续')
    return
  }
  if (pending) {
    toast('正在等待骑行台确认')
    return
  }
  close()
  ride.paused = false
  mix?.resume()
  ride.last = performance.now()
  ride.missing = null
  ride.stall = null
  send('wake', { on: true })
  setErg(true)
  tick()
}
function end() {
  pause()
  popup(
    'end',
    '结束本次骑行？',
    `<p>已骑行 ${clock(ride.total)} · ${ride.km.toFixed(2)} km。 ${ride.demo ? '模拟结果不会计入实际里程。' : '记录保存在本机。'}</p><div class="actions">${btn('discard', '放弃记录', 'secondary')}${btn('finish', '保存并结束', 'primary')}</div>`,
  )
}
function finish(complete = false, discard = false) {
  const r = ride
  if (!r.paused) stopErg()
  send('session', { active: false })
  erg = false
  if (!complete && r.time > 0 && !r.free) M.block(r, true)
  clearTimeout(reconnectTimer)
  if (discard) clearDraft()
  else delete db.draft
  stopScore()
  ride = null
  track?.dispose()
  track = null
  send('wake', { on: false })
  close()
  home()
  if (discard) return
  const rec = {
    free: r.free,
    test: !!r.c.test,
    estimate: E.estimateFTP(r),
    minutes: r.c.minutes,
    lv: r.lv,
    route: r.route,
    hrMax: db.hrMax || null,
    laps: [...r.laps, ...(r.total - r.lap.from >= 1 ? [M.summarize(r, r.lap)] : [])],
    metrics: r.values,
    fuel: r.fuel,
    kit: r.kit,
    stars: r.completed.filter((t) => t === 'star').length,
    blocks: r.blocks,
    weight: db.weight,
    id: r.start,
    course: r.c.test ? -1 : r.index,
    demo: r.demo,
    time: Math.floor(r.total),
    km: r.km,
    avg: r.measured ? num(r.energy / r.measured) : null,
    peak: r.peak,
    rows: r.rows,
    complete: complete && !r.skipped,
    ftp: db.ftp,
  }
  db.history.unshift(rec)
  save(true)
  summary(0, true)
  chime(true)
}
function history() {
  view = 'history'
  const h = db.history,
    actual = h.filter((r) => !r.demo)
  main.innerHTML =
    nav() +
    `<section class="library history"><h2>骑行记录</h2><p>累计 ${actual.length} 次实际骑行　·　${actual.reduce((s, r) => s + r.km, 0).toFixed(2)} km　·　${Math.floor(actual.reduce((s, r) => s + r.time, 0) / 60)} 分钟</p>${h.length ? h.map((r, i) => btn('summary-' + i, `<strong>${A.title(r)}</strong><span>${r.demo ? '模拟体验' : r.complete ? '已完成' : '部分完成'}</span><span>${new Date(r.id).toLocaleString('zh-CN')}</span><span>${clock(r.time)}</span><span>${r.km.toFixed(2)} km</span><span>${r.avg ?? '—'} W</span>${icon('chevron-right')}`, 'record wide')).join('') : '<div class="empty">' + icon('bike') + '<h3>还没有骑行记录</h3><p>完成训练后，可在这里回顾功率曲线和导出数据。</p>' + btn('home', '选择训练', 'primary') + '</div>'}</section>`
}
function dismiss() {
  if (dialog === 'mix') {
    stopAudition()
    setup()
    return
  }
  if (dialog === 'plan') {
    setup()
    return
  }
  if (dialog === 'start') restoring = false
  if (dialog === 'aux') {
    stopAux()
    devices()
    return
  }
  if (dialog === 'pause') return
  const back = dialog === 'devices' && fromStart && !ride
  close()
  if (ride?.paused) pause()
  else if (back) setup()
}
document.addEventListener('change', (e) => {
  if (e.target.id === 'brake8') shortResistance = e.target.checked
})
document.addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.a
  if (!a) {
    if (e.target === modal) dismiss()
    return
  }
  if (dialog && !modal.contains(e.target)) return
  const [op, ...parts] = a.split('-'),
    key = parts.join('-'),
    i = Number(key)
  switch (op) {
    case 'soundpanel':
      soundPanel()
      break
    case 'garage':
      popup('garage', '装备车库', '<div id="workshop"></div>')
      $('article').classList.add('garagePanel')
      disposeGarage = garage($('#workshop'), db.kit, (kit) => {
        db.kit = kit
        save()
        close()
        toast('已装备 · ' + bikeName(kit))
      })
      break
    case 'plan':
      popup('plan', '补给计划', '<div id="plan"></div>')
      planner($('#plan'), db.plan, selection.free ? null : level().duration, (p) => {
        db.plan = p
        save()
        setup()
      })
      break
    case 'supply':
      if (ride && !ride.paused) {
        resolve(ride, +parts[0], parts[1])
        fuelHUD(ride)
        checkpoint()
      }
      break
    case 'minutes':
      if (!E.durations.includes(i) || restoring) return
      minutes = i
      db.minutes = i
      save()
      if (view === 'home') updateList()
      if (dialog === 'start') setup()
      break
    case 'ftpTest':
      start(false, true)
      break
    case 'cycle':
      setLayout((ride.layout + 1) % 3)
      break
    case 'saveDraft':
      if (ride.total) checkpoint(true)
      else toast('开始计时后可保存进度')
      break
    case 'recover':
      recover()
      break
    case 'restore':
      if (!db.draft.demo && !connected) {
        devices()
        return
      }
      begin(db.draft.demo)
      break
    case 'clearDraft':
      clearDraft()
      restoring = false
      close()
      home()
      break
    case 'recommend':
      index = i
      filter = '全部'
      home()
      detail()
      break
    case 'trends':
      view = 'trends'
      main.innerHTML = nav() + A.overview(db)
      break
    case 'free':
      start(true)
      break
    case 'control':
      if (available(key)) {
        control = key
        $('#deviceModes').innerHTML = controlMarkup()
      }
      break
    case 'blur':
      db.blur = i
      save()
      setup()
      break
    case 'light':
    case 'lv':
    case 'layout':
    case 'route':
      selection[op] = i
      setup()
      break
    case 'brakeup':
    case 'brakedown':
      if (erg && control === 'brake') {
        adjustBrake(op === 'brakeup')
      }
      break
    case 'aux':
      if (!connecting && !auxBusy) accessory(key)
      break
    case 'pairaux':
      if (!auxBusy) {
        auxBusy = true
        clearTimeout(auxTimer)
        $('#auxState').textContent = '正在连接…'
        send('aux', { kind: auxKind, action: 'connect', id: key })
      }
      break
    case 'unpair':
      send('aux', { kind: auxKind, action: 'disconnect' })
      break
    case 'tab':
      ride.tab = key
      side(ride)
      break
    case 'slot':
      dataPanel(i)
      break
    case 'data':
      dataPanel()
      break
    case 'apply':
      db.slots = slots().map((_, i) => $('#slot' + i).value)
      save()
      close()
      ride.tab = 'stats'
      side(ride)
      break
    case 'lap':
      if (M.lap(ride)) {
        ride.tab = 'laps'
        side(ride)
        toast('第 ' + ride.laps.length + ' 圈已记录')
      } else toast('骑满 1 秒后可以计圈')
      break
    case 'home':
      home()
      break
    case 'history':
      history()
      break
    case 'filter':
      filter = key
      if (filter !== '全部' && courses[index].type !== filter)
        index = courses.findIndex((c) => c.type === filter)
      updateList()
      break
    case 'pick':
      if (index === i) detail()
      else {
        index = i
        updateList()
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
      break
    case 'detail':
      detail()
      break
    case 'settings':
      settings()
      break
    case 'save':
      if (!$('#ftp').value || !$('#kg').value || !$('#ftp').checkValidity() || !$('#kg').checkValidity()) {
        toast('FTP 请填 50–600 的整数，体重请填 25–250 kg')
        return
      }
      if (!$('#bikeKg').value || !$('#bikeKg').checkValidity() || !$('#hrmax').checkValidity()) {
        toast('请检查车重和最大心率')
        return
      }
      db.bike = +$('#bikeKg').value
      db.posture = +$('#posture').value
      db.hrMax = +$('#hrmax').value
      db.ftp = +$('#ftp').value
      db.weight = +$('#kg').value
      db.sound = $('#sound').checked
      save()
      close()
      if (view === 'home') updateList()
      if (view === 'trends') main.innerHTML = nav() + A.overview(db)
      toast('个人设置已保存')
      break
    case 'start':
      start()
      break
    case 'real':
    case 'demo':
      begin(op === 'demo')
      break
    case 'devices':
    case 'rescan':
    case 'expanded':
      if (!connecting) devices(op === 'expanded')
      break
    case 'connect':
      if (!connecting) {
        connecting = true
        $('#scanState').textContent = '正在连接…'
        send('connect', { id: key })
      }
      break
    case 'disconnect':
      send('disconnect')
      break
    case 'pause':
      pause()
      break
    case 'resume':
      resume()
      break
    case 'end':
      end()
      break
    case 'finish':
      finish()
      break
    case 'discard':
      finish(false, true)
      break
    case 'skip':
      next(true)
      if (ride) tick()
      break
    case 'up':
    case 'down':
      if (ride.free || ride.c.test) return
      ride.bias = Math.min(120, Math.max(50, ride.bias + (op === 'up' ? 5 : -5)))
      setErg()
      if (ride.tab === 'blocks') side(ride)
      tick()
      break
    case 'camera':
      ride.cam = (ride.cam + 1) % 6
      if (ride.layout === 2) setLayout(0)
      toast(
        ['跟车', '远景', '第一人称', bikeName(ride.kit), '100K × anGEL  ·  跟车近景', '斜后方跟拍'][ride.cam],
      )
      break
    case 'full':
      if (native) send('full')
      else if (document.fullscreenElement) document.exitFullscreen()
      else document.documentElement.requestFullscreen()
      break
    case 'summary':
      summary(i)
      break
    case 'export':
    case 'fit':
    case 'tcx':
      download(i, op === 'export' ? 'csv' : op)
      break
    case 'delete':
      popup(
        'delete',
        '删除这次骑行？',
        '<p>删除后无法恢复。</p>' + btn('remove-' + i, '确认删除', 'primary wide'),
      )
      break
    case 'remove':
      db.history.splice(i, 1)
      save()
      close()
      history()
      break
    case 'close':
      dismiss()
      break
  }
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#onAir') && !dialog) {
    $('#onAir').remove()
    return
  }
  if (e.key === 'Escape') {
    if (dialog) dismiss()
    else if (ride) pause()
    return
  }
  if (!ride || e.repeat) return
  if (!dialog && e.code === 'KeyM' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    db.mix.mute = !db.mix.mute
    mix?.adjust()
    if ($('#onAir')) {
      $('#onAir').remove()
      soundPanel()
    }
    save()
    toast(db.mix.mute ? '背景已静音 · 保留提示音' : '背景声音已恢复')
    return
  }
  if (e.target.matches('#onAir input') && e.code.startsWith('Arrow')) return
  if (e.code === 'Space' && dialog === 'data' && e.target.tagName !== 'SELECT') {
    e.preventDefault()
    close()
    pause()
    return
  }
  if (e.code === 'Space' && (!dialog || dialog === 'pause')) {
    e.preventDefault()
    if (ride.paused) resume()
    else pause()
    return
  }
  if (!dialog && ['BracketLeft', 'BracketRight'].includes(e.code) && erg && control === 'brake') {
    adjustBrake(e.code === 'BracketRight')
    return
  }
  if (!dialog) {
    if (e.code === 'KeyB' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      db.blur = (db.blur + 1) % 3
      track?.setBlur(db.blur)
      save()
      toast('动态模糊 · ' + blurLevels[db.blur])
      return
    }
    const a = { KeyV: 'cycle', ArrowUp: 'up', ArrowDown: 'down', KeyC: 'camera', Tab: 'lap', KeyD: 'data' }[
      e.code
    ]
    if (a) {
      e.preventDefault()
      $('[data-a=' + a + ']').click()
    }
  }
})
window.requestEnd = () => {
  if (ride) end()
}
setInterval(() => {
  if (ride && !ride.paused) tick()
  if (connected) live()
  liveAux()
}, 150)
home()
