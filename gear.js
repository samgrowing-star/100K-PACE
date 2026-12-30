import { bikes, defaultKit, badgeURL } from './bikes.js'
import * as T from 'three'
// RCR-F S. All geometry in metres, with forward along -Z and Y vertical.
// https://cdn.decathlon-share.com/product-user-guide/3e19111440061/doc-source-rcr-f-en-2025-01-29.pdf
export const S = {
  wheelbase: 0.979,
  stack: 0.52,
  reach: 0.389,
  head: 0.114,
  headAngle: 73,
  seat: 0.477,
  seatAngle: 74,
  stay: 0.41,
  drop: 0.067,
  wheel: 0.34,
  crank: 0.17,
}
const rad = Math.PI / 180
export const bb = [0, S.wheel - S.drop, 0.07]
const rear = bb[2] + Math.sqrt(S.stay ** 2 - S.drop ** 2),
  front = rear - S.wheelbase
export const axles = [front, rear]
export function roadBike({ rider, mesh, grp, tube, joint, texture, kit = defaultKit() }) {
  const b = bikes[kit.bike] || bikes[0],
    style = b.style,
    depth = b.base / 1000,
    flare = b.top / 1000
  const head = [0, bb[1] + S.stack + b.rise / 1000, bb[2] - S.reach - b.reach / 1000],
    neck = [0, head[1] - S.head * Math.sin(S.headAngle * rad), head[2] - S.head * Math.cos(S.headAngle * rad)]
  const post = (d) => [0, bb[1] + Math.sin(rad * S.seatAngle) * d, bb[2] + Math.cos(rad * S.seatAngle) * d]
  const seat = post(b.height / 1000),
    root = post(b.stay / 1000)
  const ink = 0x101522,
    carbon = 0x232938,
    silver = 0x9ea8b5,
    paint = new T.MeshStandardMaterial({ color: kit.paint, metalness: 0.22, roughness: 0.28 }),
    wheels = []
  const blade = (p, q, width, depth, endDepth = depth, material = paint) => {
    const o = tube(p, q, depth * 0.5, material, rider, endDepth * 0.5)
    o.scale.x = width / depth
    return o
  }
  const rubber = new T.MeshStandardMaterial({ color: 0x0c1018, roughness: 0.96 })
  const inner = 0.318 - b.rim / 1000
  for (const z of axles) {
    const w = grp(rider, 0, S.wheel, z)
    wheels.push(w)
    const ring = (r, t, c, x = 0) => {
      const a = mesh(w, new T.TorusGeometry(r, t, 10, 96), c, x)
      a.rotation.y = Math.PI / 2
      return a
    }
    ring(0.326, 0.014, rubber)
    ring(0.319, 0.004, 0xb69068)
    ring((0.318 + inner) / 2, b.rim / 2000, 0x171d28).scale.z = 23 / b.rim
    ring(inner, 0.002, 0x555b69)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const strip = mesh(
          w,
          new T.RingGeometry(inner + 0.011, inner + 0.021, 16, 1, 2.094 * j, 0.25),
          silver,
          side * 0.0115,
        )
        strip.rotation.y = (side * Math.PI) / 2
      }
      for (let j = 0; j < 12; j++) {
        const t = Math.PI * (j / 6 + side / 24)
        tube(
          [side * 0.034, 0.021 * Math.sin(t + 0.4), 0.021 * Math.cos(t + 0.4)],
          [0, inner * Math.sin(t), inner * Math.cos(t)],
          0.0011,
          0x626c7a,
          w,
        )
      }
    }
    tube([-0.062, 0, 0], [0.064, 0, 0], 0.017, carbon, w)
    ring(0.073, 0.006, silver, -0.041)
    for (let j = 0; j < 6; j++) {
      const t = (Math.PI * j) / 3
      tube([-0.041, 0, 0], [-0.041, Math.sin(t) * 0.07, Math.cos(t) * 0.07], 0.003, silver, w)
    }
  }
  // Dropped stays, fork blades and integrated aero cockpit.
  for (const side of [-1, 1]) {
    const dropout = [side * 0.066, S.wheel, rear]
    const seatstay = [side * 0.017, ...root.slice(1)]
    if (style === 'flow' || style === 'y') {
      const bridge = [side * 0.028, root[1] + 0.053, root[2] + 0.068]
      blade(dropout, bridge, 0.015, 0.018, 0.037)
      blade(bridge, [side * 0.01, seat[1] - 0.005, seat[2] + 0.006], 0.019, 0.037, 0.042)
      blade(bridge, seatstay, 0.013, 0.022, 0.019)
    } else blade(dropout, seatstay, 0.012, 0.015, b.seat / 1900)
    blade(dropout, [side * 0.035, bb[1], bb[2]], 0.015, 0.019, 0.04)
    const forkTip = [side * 0.053, S.wheel, front],
      crown = [side * 0.021, ...neck.slice(1)]
    const rake = b.fork / 1000
    if (['onda', 'sweep', 'scoop', 'vent', 'wide'].includes(style)) {
      const mid = [
        side * (style === 'wide' ? 0.066 : 0.047),
        0.515,
        (front + neck[2]) * 0.5 + (style === 'onda' ? 0.026 : style === 'sweep' ? 0.014 : -0.014),
      ]
      blade(forkTip, mid, 0.016, 0.022, rake * 0.65)
      blade(mid, crown, 0.019, rake * 0.65, rake)
      if (style === 'vent') blade([side * 0.036, 0.55, mid[2] - 0.044], crown, 0.012, 0.012, 0.037)
    } else blade(forkTip, crown, 0.016, 0.022, rake)
    if (style === 'wing')
      blade([0, head[1], head[2]], [side * 0.125, 0.845, -0.413], 0.021, 0.047, 0.031, ink)
    if (style === 'nose') blade(neck, [0, head[1], head[2] - 0.037], 0.035, 0.04, 0.048)

    tube([0, 0.847, -0.407], [side * 0.19, 0.846, -0.416], 0.017, ink)
    const x = side * 0.19
    const bar = [
      [0.846, -0.416],
      [0.846, -0.507],
      [0.828, -0.55],
      [0.775, -0.564],
      [0.728, -0.526],
      [0.716, -0.415],
    ]
    for (let i = 1; i < bar.length; i++) tube([x, ...bar[i - 1]], [x, ...bar[i]], 0.017, ink)
    tube([x, 0.831, -0.512], [x, 0.892, -0.553], 0.021, ink)
    tube([x, 0.858, -0.56], [x, 0.76, -0.568], 0.009, carbon)
  }
  if (style === 'y') {
    const kink = [0, seat[1] - 0.07, seat[2] - 0.024]
    blade(bb, kink, 0.036, 0.068, 0.052)
    blade(kink, seat, 0.028, 0.052, 0.046)
    const arm = [0, seat[1] + 0.06, seat[2] + 0.06]
    blade(seat, arm, 0.028, 0.04, 0.028)
    blade(arm, post(0.66), 0.022, 0.028, 0.03, ink)
  } else blade(bb, seat, 0.032, b.seat / 1000, b.seat / 1250)
  if (style === 'tail')
    blade([0, seat[1] - 0.022, seat[2] + 0.027], [0, 0.863, 0.254], 0.021, 0.064, 0.04, ink)
  if (style === 'box')
    blade([0, bb[1] + 0.055, bb[2] - 0.12], [0, bb[1] + 0.212, bb[2] - 0.282], 0.038, 0.045, 0.027, carbon)
  blade(bb, neck, 0.049, depth, flare)
  blade(seat, head, 0.037, b.seat / 1900, b.top / 1800)
  blade(neck, head, 0.046, b.fork / 820, b.fork / 1000)
  blade(head, [0, 0.847, -0.302], 0.044, 0.05, 0.045, ink)
  blade([0, 0.847, -0.302], [0, 0.847, -0.407], 0.041, 0.031, 0.032, ink)
  blade(seat, post(0.708), 0.022, 0.043, 0.038, ink)
  joint(rider, ink, 0, 0.962, 0.233, 0.076, 0.018, 0.118)
  tube([-0.075, bb[1], bb[2]], [0.075, bb[1], bb[2]], 0.041, carbon)
  tube([0.052, bb[1], bb[2]], [0.064, bb[1], bb[2]], 0.096, ink)
  tube([0.064, bb[1], bb[2]], [0.066, bb[1], bb[2]], 0.091, carbon)
  tube([0.032, 0.34, rear], [0.058, 0.34, rear], 0.057, silver, rider, 0.029)
  for (const sign of [-1, 1])
    tube([0.064, bb[1] + 0.096 * sign, bb[2]], [0.05, 0.34 + 0.04 * sign, rear], 0.003, silver)
  tube([0.063, 0.34, rear], [0.063, 0.252, rear + 0.027], 0.014, ink)
  // Tail light bracket, brake and drivetrain details.
  tube([0, 0.87, 0.232], [0, 0.87, 0.292], 0.012, ink)
  for (const z of axles) joint(rider, ink, -0.046, 0.391, z + 0.041, 0.022, 0.037, 0.027)
  for (const [x, y, z, r, c] of [
    [0.068, bb[1], bb[2], 0.086, silver],
    [0.068, bb[1], bb[2], 0.056, ink],
    [0.065, 0.34, rear, 0.039, carbon],
    [0.064, 0.25, rear + 0.028, 0.018, silver],
  ]) {
    mesh(rider, new T.TorusGeometry(r, 0.0024, 6, 56), c, x, y, z).rotation.y = Math.PI / 2
  }
  for (let j = 0; j < 5; j++) {
    const a = (j * 2 * Math.PI) / 5
    joint(rider, silver, 0.069, bb[1] + Math.sin(a) * 0.062, bb[2] + Math.cos(a) * 0.062, 0.003, 0.005, 0.005)
  }
  const contrast =
    paint.color.r * 0.3 + paint.color.g * 0.6 + paint.color.b * 0.1 > 0.34 ? '#0b1324' : '#ffffff'
  const sticker = kit.stickers.frame
  const decal = texture(1024, 140, (c) => {
    c.font = 'italic 900 122px Arial'
    c.textAlign = 'center'
    c.fillStyle = contrast
    c.fillText(b.brand, sticker ? 430 : 512, 112, sticker ? 810 : 950)
    if (style === 'bands' || style === 'split') {
      for (let i = 0; i < 3; i++) {
        c.fillStyle = style === 'bands' ? ['#e43046', '#3184fa', '#ffda17'][i] : contrast
        c.fillRect(1 + i * 9, 5, 6, 130)
      }
    }
  })
  if (sticker) {
    const img = new Image()
    img.onload = () => {
      const size = 125 * sticker.size
      decal.image.getContext('2d').drawImage(img, 935 - size / 2, 70 - size / 2, size, size)
      decal.needsUpdate = true
    }
    img.src = badgeURL(sticker)
  }
  const model = new T.MeshBasicMaterial({
    map: texture(512, 90, (c) => {
      c.font = 'italic 900 80px Arial'
      c.fillStyle = contrast
      c.textAlign = 'center'
      c.fillText(b.model, 256, 70, 500)
    }),
    transparent: true,
    depthWrite: false,
  })
  const text = new T.MeshBasicMaterial({ map: decal, transparent: true, depthWrite: false })
  for (const side of [-1, 1]) {
    // Wrap the wordmark around the tapered tube so neither edge floats off the silhouette.
    const sheet = new T.PlaneGeometry(0.371, 0.048, 16, 16)
    const vertices = sheet.attributes.position
    const slope = Math.atan2(neck[1] - bb[1], bb[2] - neck[2])
    const length = Math.hypot(neck[1] - bb[1], neck[2] - bb[2])
    for (let k = 0; k < vertices.count; k++) {
      const d = vertices.getX(k) * side,
        h = vertices.getY(k)
      const t = 0.5 + d / length,
        radius = (depth + (flare - depth) * t) / 2
      const thickness = (0.049 / depth) * radius * Math.sqrt(1 - (h / radius) ** 2) + 0.00038
      vertices.setXYZ(
        k,
        side * thickness,
        bb[1] + t * (neck[1] - bb[1]) + h * Math.cos(slope),
        bb[2] + t * (neck[2] - bb[2]) + h * Math.sin(slope),
      )
    }
    sheet.computeVertexNormals()
    const o = mesh(rider, sheet, text)
    o.castShadow = false
    const mark = mesh(
      rider,
      new T.PlaneGeometry(0.114, 0.021),
      model,
      0.029 * side,
      seat[1] + 0.68 * (head[1] - seat[1]),
      seat[2] + 0.68 * (head[2] - seat[2]),
    )
    mark.rotation.order = 'YXZ'
    mark.rotation.y = (side * Math.PI) / 2
    mark.rotation.z = side * Math.atan2(head[1] - seat[1], seat[2] - head[2])
    mark.castShadow = false
  }
  return wheels
}
