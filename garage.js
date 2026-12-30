import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { roadBike, S, bb } from './gear.js'
import { roadCyclist } from './athlete.js'
import { bikes, bikeName, defaultKit, stickers, labels, badge } from './bikes.js'
const tones = [
  '#f6f9ff',
  '#101829',
  '#7a8598',
  '#214ed3',
  '#70bbff',
  '#4ae8d2',
  '#a7ea41',
  '#ffda42',
  '#ff6825',
  '#e82e48',
  '#ffaac7',
  '#9963ef',
]
const zones = { back: '背部', thigh: '裤腿', sock: '骑行袜', helmet: '头盔', frame: '车架' }
const paints = {
  paint: '车架',
  jersey: '骑行服',
  trim: '袖口与滚边',
  helmet: '头盔',
  lens: '风镜',
  shoe: '锁鞋',
}
const sides = ['整车', '侧面', '斜后', '背面', '头盔', '下管', '裤腿', '袜子']
const angles = [
  [1, 0.47, 0.08, 0.52, 1.43],
  [1, 0.81, 0.05, 0.84, 1.96],
  [0.77, 0.87, 1, 0.85, 1.98],
  [0, 0.91, 1, 1, 1.46],
  [1, 1.54, 0.28, 1.45, 0.6],
  [1, 0.62, 0.08, 0.53, 0.85],
  [1, 0.89, 0.32, 0.76, 0.88],
  [1, 0.45, 0.35, 0.35, 0.7],
]
const focus = { back: 3, thigh: 6, sock: 7, helmet: 4, frame: 5 }
function studio(el) {
  const gl = new T.WebGLRenderer({ alpha: true, antialias: true })
  gl.setPixelRatio(Math.min(2, devicePixelRatio))
  el.appendChild(gl.domElement)
  const world = new T.Scene(),
    cam = new T.PerspectiveCamera(29, 1, 0.01, 60)
  const orbit = new OrbitControls(cam, gl.domElement)
  orbit.enablePan = false
  orbit.minDistance = 0.55
  orbit.maxDistance = 7
  orbit.maxPolarAngle = 1.78
  const sky = new T.HemisphereLight(0xffffff, 0xc6d5ff, 1.95)
  world.add(sky)
  for (const [x, y, z, c, k] of [
    [3, 5, -3, 0xfff7ef, 2.5],
    [-3, 3, 3, 0xc2eeff, 3.1],
    [3, 1, 3, 0xffffff, 1.2],
  ]) {
    const l = new T.DirectionalLight(c, k)
    l.position.set(x, y, z)
    world.add(l)
  }
  let rig,
    athlete,
    frame,
    mode = 1,
    cranks,
    person,
    phase = 0.8,
    motion = false
  const clear = () => {
    if (!rig) return
    world.remove(rig)
    rig.traverse((m) => {
      m.geometry?.dispose()
      const mat = m.material
      if (!mat) return
      mat.map?.dispose()
      mat.userData.logo?.dispose()
      mat.userData.patches?.forEach((t) => t.dispose())
      mat.dispose()
    })
  }
  function group(parent, x = 0, y = 0, z = 0) {
    const g = new T.Group()
    g.position.set(x, y, z)
    parent.add(g)
    return g
  }
  function mesh(parent, g, c, x = 0, y = 0, z = 0, a = 1, b = 1, h = 1) {
    const o = new T.Mesh(g, c.isMaterial ? c : new T.MeshStandardMaterial({ color: c, roughness: 0.63 }))
    o.position.set(x, y, z)
    o.scale.set(a, b, h)
    parent.add(o)
    return o
  }
  function texture(w, h, draw) {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d'))
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 8
    return map
  }
  const up = new T.Vector3(0, 1, 0)
  function span(o, p, q) {
    const d = q.clone().sub(p)
    o.position.copy(p).lerp(q, 0.5)
    o.scale.y = d.length()
    o.quaternion.setFromUnitVectors(up, d.normalize())
    return o
  }
  function update(kit) {
    clear()
    rig = group(world)
    const bike = group(rig)
    person = group(rig)
    const sphere = new T.SphereGeometry(1, 22, 14)
    const joint = (p, c, ...args) => mesh(p, sphere, c, ...args)
    const pipe =
      (base) =>
      (p, q, r, c, parent = base, r2 = r) =>
        span(mesh(parent, new T.CylinderGeometry(r2, r, 1, 18), c), new T.Vector3(...p), new T.Vector3(...q))
    const api = { mesh, grp: group, span, joint, texture, kit }
    roadBike({ ...api, rider: bike, tube: pipe(bike) })
    athlete = roadCyclist({ ...api, rider: person, tube: pipe(person) })
    athlete.pose(phase)
    cranks = group(rig)
    for (const s of [-1, 1]) {
      const y = bb[1] + s * S.crank * 0.6,
        z = bb[2] - s * S.crank * 0.8
      pipe(cranks)([0.066 * s, bb[1], bb[2]], [0.083 * s, y, z], 0.015, 0x181d24)
      pipe(cranks)([0.08 * s, y, z], [0.14 * s, y, z], 0.012, 0x292e38)
      joint(cranks, 0x181d24, 0.116 * s, y, z, 0.034, 0.011, 0.045)
    }
    person.visible = mode !== 0 && mode !== 5
    cranks.visible = !person.visible
    for (const z of [0.475, -0.505]) {
      const shadow = texture(128, 64, (g) => {
        g.scale(2, 1)
        const v = g.createRadialGradient(32, 32, 0, 32, 32, 32)
        v.addColorStop(0, '#000b')
        v.addColorStop(1, '#0000')
        g.fillStyle = v
        g.fillRect(0, 0, 64, 64)
      })
      mesh(
        rig,
        new T.PlaneGeometry(0.33, 0.77),
        new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false }),
        0,
        0.001,
        z,
      ).rotation.x = -Math.PI / 2
    }
  }
  function view(i) {
    mode = i
    const [x, y, z, ty, h] = angles[i]
    const tz = { 4: -0.355, 5: -0.15, 6: 0.12, 7: 0.045 }[i] || 0
    orbit.target.set(0, ty, tz)
    const d =
      (h / (2 * Math.tan((cam.fov * Math.PI) / 360))) *
      Math.max(1, (i === 0 ? 1.43 : i === 1 ? 1.1 : 0.94) / cam.aspect)
    cam.position
      .set(x, y - ty, z)
      .setLength(d)
      .add(orbit.target)
    person.visible = i !== 0 && i !== 5
    cranks.visible = !person.visible
    orbit.update()
  }
  const observer = new ResizeObserver(() => {
    size()
    view(mode)
  })
  function size() {
    const w = el.clientWidth,
      h = el.clientHeight
    if (!w || !h) return
    gl.setSize(w, h, false)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
  }
  size()
  observer.observe(el)
  let last = 0
  function render(now) {
    frame = requestAnimationFrame(render)
    if (motion && person?.visible) {
      phase += Math.min(65, now - last) * 0.005
      athlete.pose(phase)
    }
    last = now
    gl.render(world, cam)
  }
  frame = requestAnimationFrame(render)
  return {
    update,
    view,
    play() {
      motion = !motion
      return motion
    },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      orbit.dispose()
      clear()
      gl.dispose()
      gl.forceContextLoss()
    },
  }
}
export function garage(el, current, save) {
  let kit = structuredClone(current || defaultKit()),
    tab = 0,
    zone = 'back',
    color = '#4ae8d2',
    scale = 1,
    perspective = 1
  const button = (action, key, text, on = false, title = '') =>
    '<button type="button" data-g="' +
    action +
    '" data-key="' +
    key +
    '" class="' +
    (on ? 'active' : '') +
    '" title="' +
    title +
    '">' +
    text +
    '</button>'
  const swatches = (key, v) =>
    '<div class="paintDots">' +
    tones.map((c) => button(key, c, '<i style="background:' + c + '"></i>', c === v, c)).join('') +
    '<label title="自选颜色"><input aria-label="自选颜色" type="color" data-tone="' +
    key +
    '" value="' +
    v +
    '"></label></div>'
  el.innerHTML =
    '<div class="displayBike"><div class="turntable"></div><div class="bikeTitle"></div><div class="viewTools"></div></div><div class="rack"><div class="rackTabs"></div><div class="pieces"></div><div class="finishKit">' +
    button('reset', 0, '恢复默认') +
    button('save', 0, '保存装备') +
    '</div></div>'
  const $ = (s) => el.querySelector(s),
    pieces = $('.pieces')
  let preview
  try {
    preview = studio($('.turntable'))
  } catch {
    $('.turntable').textContent = '当前无法使用 3D 预览，仍可保存选择。'
  }
  function angle(i) {
    perspective = i
    preview?.view(i)
    $('.viewTools').innerHTML =
      sides
        .slice(0, 4)
        .map((x, j) => button('angle', j, x, i === j))
        .join('') + button('play', 0, playing ? '定格' : '踩踏', playing)
  }
  let playing = false
  function draw() {
    const b = bikes[kit.bike]
    $('.bikeTitle').innerHTML = '<b>' + b.brand + '</b> ' + b.model + '<small>拖动旋转　·　滚轮缩放</small>'
    $('.rackTabs').innerHTML = ['车型', '配色', '贴纸'].map((v, i) => button('tab', i, v, i === tab)).join('')
    const top = pieces.scrollTop
    if (tab === 0)
      pieces.innerHTML =
        '<p>20 个品牌 · 21 款展示模型　不改变训练数据</p><div class="bikeGrid">' +
        bikes
          .map((b, i) =>
            button(
              'bike',
              i,
              '<i style="background:' +
                b.paint +
                '"></i><b>' +
                b.brand +
                '</b><small>' +
                b.model +
                '</small>',
              i === kit.bike,
            ),
          )
          .join('') +
        '</div>'
    if (tab === 1)
      pieces.innerHTML = Object.entries(paints)
        .map(([k, v]) => '<div class="paintRow"><b>' + v + '</b>' + swatches(k, kit[k]) + '</div>')
        .join('')
    if (tab === 2) {
      const item = kit.stickers[zone]
      pieces.innerHTML =
        '<div class="zones26">' +
        Object.keys(zones)
          .map((k) => button('zone', k, zones[k] + (kit.stickers[k] ? ' •' : ''), k === zone))
          .join('') +
        '</div><div class="stickerSet">' +
        stickers
          .map((key, i) => button('patch', key, badge({ key, color }), item?.key === key, labels[i]))
          .join('') +
        '</div><div class="paintRow"><b>贴纸底色</b>' +
        swatches('sticker', color) +
        '</div><div class="stickerScale">' +
        [0.68, 0.85, 1].map((n, i) => button('scale', n, ['小', '中', '大'][i], n === scale)).join('') +
        button('remove', 0, '移除贴纸') +
        '</div>'
    }
    pieces.scrollTop = top
    preview?.update(kit)
  }
  function setZone(k) {
    zone = k
    if (kit.stickers[k]) ({ color, size: scale } = kit.stickers[k])
    angle(focus[k])
  }
  function tint(k, v) {
    if (k === 'sticker') {
      color = v
      if (kit.stickers[zone]) kit.stickers[zone].color = v
    } else {
      kit[k] = v
      angle({ paint: 0, helmet: 4, jersey: 2, trim: 2, shoe: 7, lens: 4 }[k])
    }
    draw()
  }
  el.onchange = (e) => {
    if (e.target.dataset.tone) tint(e.target.dataset.tone, e.target.value)
  }
  el.onclick = (e) => {
    const t = e.target.closest('[data-g]')
    if (!t) return
    const { g, key: k } = t.dataset
    if (g === 'save') return save(kit)
    if (g === 'angle') return angle(+k)
    if (g === 'play') {
      playing = preview?.play()
      angle(perspective === 0 || perspective === 5 ? 1 : perspective)
      return
    }
    if (g === 'reset') {
      kit = defaultKit()
      tab = 0
      angle(1)
    } else if (g === 'tab') {
      tab = +k
      pieces.scrollTop = 0
      if (tab === 2) setZone(zone)
      else angle(tab === 0 ? 0 : 2)
    } else if (g === 'zone') setZone(k)
    else if (g === 'bike') {
      kit.bike = +k
      kit.paint = bikes[k].paint
      angle(0)
    } else if (g === 'patch') {
      kit.stickers[zone] = { key: k, color, size: scale }
      angle(focus[zone])
    } else if (g === 'remove') delete kit.stickers[zone]
    else if (g === 'scale') {
      scale = +k
      if (kit.stickers[zone]) kit.stickers[zone].size = scale
    } else return tint(g, k)
    draw()
  }
  draw()
  angle(0)
  return () => preview?.dispose()
}
