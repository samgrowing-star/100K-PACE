import { atmosphere, surfaces, scatter, branches } from './surfaces.js'
import { optics } from './optics.js'
import { spray } from './spray.js'
import { roadCyclist } from './athlete.js'
import { bb, S, roadBike } from './gear.js'
import { height as hill, length, road, grade } from './metrics.js'
import * as T from 'three'
const V = (...v) => new T.Vector3(...v),
  PI = Math.PI,
  tau = PI * 2,
  { sin, cos } = Math
export function scene(dom, route = 0, light = 0, blur = 1, kit) {
  const style = light || [2, 1, 3, 4, 2][route],
    night = style === 4,
    warm = style === 3 || style === 1,
    city = route === 3,
    coast = route === 2,
    mountain = route === 4 || route === 1
  let seed = 82
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const gl = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  dom.appendChild(gl.domElement)
  const world = new T.Scene(),
    cam = new T.PerspectiveCamera(53, 1, 0.04, 2100)
  function size() {
    gl.setSize(innerWidth, innerHeight, false)
    gl.setPixelRatio(Math.min(devicePixelRatio, 2, 3400 / innerWidth))
    cam.aspect = innerWidth / innerHeight
    cam.updateProjectionMatrix()
  }
  size()
  window.addEventListener('resize', size)
  world.fog = new T.FogExp2(night ? 0x162443 : warm ? 0xf0bb99 : 0xc4e5ef, 0.0047)
  const sun = new T.DirectionalLight(
    night ? 0x90bfff : warm ? 0xffbd7d : 0xffebca,
    night ? 0.57 : warm ? 2.38 : 2.22,
  )
  sun.castShadow = true
  gl.shadowMap.enabled = true
  gl.shadowMap.type = T.PCFShadowMap
  sun.shadow.radius = 2.05
  Object.assign(sun.shadow.camera, { left: -21, right: 21, bottom: -19, top: 19, near: 0.5, far: 100 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0002
  sun.shadow.normalBias = 0.018
  world.add(sun, sun.target, new T.HemisphereLight(0xcfeaff, 0xb4a293, night ? 0.23 : 0.47))
  const bounce = new T.DirectionalLight(night ? 0x83bfff : 0xfff4eb, night ? 0.34 : 0.52)
  world.add(bounce, bounce.target)
  const headlamp = new T.SpotLight(0xffeed0, night ? 123 : 0, 17, 0.259, 0.65, 1.55)
  world.add(headlamp, headlamp.target)
  const { sky, direction, dispose: disposeSky } = atmosphere(world, style)
  const surface = surfaces(world, route, night, direction)
  const { road: asphaltMat, water } = surface
  const wake = spray(world, route, night)
  const post = optics(gl, world, cam, sun, headlamp, style)
  const pools =
    city && night
      ? Array.from({ length: 3 }, () => {
          const light = new T.PointLight(0xffbb6e, 68, 15.5, 1.75)
          world.add(light)
          return light
        })
      : []
  const tree = branches(),
    fir = scatter(
      new T.MeshStandardMaterial({
        roughness: 0.88,
        vertexColors: true,
        flatShading: true,
        side: T.DoubleSide,
      }),
    )
  const needles = scatter(new T.MeshStandardMaterial({ roughness: 0.84 }))
  const granite = scatter(new T.MeshStandardMaterial({ roughness: 0.8 }), true)
  const box = new T.BoxGeometry(),
    rock = new T.DodecahedronGeometry(1, 0),
    cone = new T.ConeGeometry(1, 1, 9),
    ball = new T.SphereGeometry(1, 20, 14),
    cyl = new T.CylinderGeometry(1, 1, 1, 12),
    mats = new Map()
  function mat(c) {
    if (c.isMaterial) return c
    if (!mats.has(c)) mats.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.78 }))
    return mats.get(c)
  }
  function mesh(group, g, c, x = 0, y = 0, z = 0, a = 1, b = 1, h = 1) {
    const m = new T.Mesh(g, mat(c))
    m.position.set(x, y, z)
    m.scale.set(a, b, h)
    m.castShadow = m.receiveShadow = true
    group.add(m)
    return m
  }
  const grp = (parent, x = 0, y = 0, z = 0) => {
    let o = new T.Group()
    parent.add(o)
    o.position.set(x, y, z)
    return o
  }
  function texture(w, h, fn) {
    let c = document.createElement('canvas')
    c.width = w
    c.height = h
    fn(c.getContext('2d'))
    let t = new T.CanvasTexture(c)
    t.colorSpace = T.SRGBColorSpace
    t.anisotropy = 4
    return t
  }
  const ridges = grp(world)
  function terrain(group, rows, cols, point, color, fog = true) {
    let v = [],
      cs = [],
      idx = []
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        let p = point(i, j)
        v.push(...p)
        cs.push(...color(p, i, j).toArray())
        const n = j * (cols + 1) + i
        if (i && j) idx.push(n - cols - 2, n - cols - 1, n, n - cols - 2, n, n - 1)
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(cs, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    const m = mesh(
      group,
      g,
      new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide, fog }),
    )
    if (!fog) scatter(m.material, true)
    m.castShadow = false
    return m
  }
  const color = (h) => new T.Color(h)
  for (let l = 0; l < 3; l++) {
    const peaks = Array.from({ length: 61 }, (_, i) => rand() ** 1.4)
    terrain(
      ridges,
      22,
      360,
      (i, j) => {
        let k = i / 6,
          idx = Math.floor(k),
          q = k - idx,
          t = j / 22,
          r = 320 + 275 * l + 250 * t + 12 * rand()
        const a = (i / 360) * tau + 3.2 + l * 0.37
        let y =
          45 + l * 40 + (105 + l * 65) * (peaks[idx] * (1 - q) + (peaks[idx + 1] || 0) * q) + rand() * 17
        return [sin(a) * r, -62 + (y + 62) * t + 0.035 * r * sin(a * 20 + j * 0.3), cos(a) * r]
      },
      (p) =>
        color(
          p[1] > 155 + 44 * rand() ? (rand() < 0.5 ? 0xeaf5fc : 0xfafaff) : [0x336479, 0x577ca0, 0x7698b3][l],
        )
          .lerp(color(0xb8d9ed), Math.max(0.03, 0.47 - p[1] * 0.003))
          .multiplyScalar(0.74 + 0.09 * rand()),
      false,
    )
  }
  const angle = (d) => Math.atan(road(d + 0.5) - road(d - 0.5))
  const ground = (d, x) =>
    x < 0
      ? Math.max(-20, -0.04 - Math.max(0, -x - 4.8) * (0.26 + 0.12 * cos(d / 33)))
      : -0.04 + Math.max(0, x - 4.6) * (0.28 + 0.21 * sin(d / 18) + 0.13 * cos(d / 7))
  const banner = texture(1024, 192, (g) => {
    g.fillStyle = '#0B3869'
    g.fillRect(0, 0, 1024, 192)
    g.fillStyle = '#4AE8D2'
    g.transform(1, 0, -0.18, 1, 0, 0)
    for (const x of [35, 62, 89, 953, 980, 1007]) g.fillRect(x, 0, 13, 192)
  })
  const archLogo = new Image()
  archLogo.onload = () => {
    const g = banner.image.getContext('2d')
    g.resetTransform()
    g.drawImage(archLogo, 142, 49, 740, 95)
    banner.needsUpdate = true
  }
  archLogo.src = BRAND
  const sign = new T.MeshBasicMaterial({ map: banner }),
    batches = new Map(),
    tmp = new T.Object3D()
  function add(g, c, x, y, z, a, b, h, rot = 0, rz = 0) {
    tmp.position.set(x, y, z)
    tmp.scale.set(a, b, h)
    tmp.rotation.set(0, rot, rz)
    tmp.updateMatrix()
    if (!batches.has(g)) batches.set(g, [])
    batches.get(g).push([tmp.matrix.clone(), color(c)])
  }
  function flush(group) {
    for (let [g, list] of batches) {
      const obj = new T.InstancedMesh(
        g,
        g === tree
          ? fir
          : g === cone
            ? needles
            : g === rock
              ? granite
              : g === windows
                ? lamps
                : mat(0xffffff),
        list.length,
      )
      list.forEach(([m, c], i) => {
        obj.setMatrixAt(i, m)
        obj.setColorAt(i, c)
      })
      obj.castShadow = obj.receiveShadow = true
      group.add(obj)
    }
    batches.clear()
  }
  const chunks = new Map()
  const glass = new T.MeshBasicMaterial({ color: 0xffdb89 })
  const windows = box.clone(),
    lamps = new T.MeshBasicMaterial({ color: night ? 0xfff5dc : 0x726953 })
  function makeTile(k) {
    seed = ((k + 51) * 9443 + route * 913457) >>> 0
    const block = grp(world)
    chunks.set(k, block)
    const D = k * 60
    block.position.z = -D
    let pos = [],
      uv = [],
      idx = []
    for (let i = 0; i <= 60; i++) {
      const x = road(D + i),
        j = i * 2
      pos.push(x - 4, 0, -i, x + 4, 0, -i)
      uv.push(0, i / 12, 1, i / 12)
      if (i) idx.push(j - 2, j - 1, j, j, j - 1, j + 1)
    }
    let g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    mesh(block, g, asphaltMat).castShadow = false
    for (let dir of [-1, 1]) {
      terrain(
        block,
        30,
        18,
        (i, j) => {
          const d = D + 2 * j,
            x = dir * (3.8 + i ** 1.45 * 0.9)
          return [road(d) + x, ground(d, x) + (i > 1 ? rand() * 0.35 : 0), -j * 2]
        },
        (p, i) =>
          color(
            i < 1
              ? 0xc2ae8d
              : i > 7
                ? mountain
                  ? 0xacc0bd
                  : coast
                    ? 0xbc8754
                    : 0x66834b
                : route === 4
                  ? 0x798993
                  : city
                    ? 0x3a4960
                    : coast
                      ? 0xe6b171
                      : 0x98ac4d,
          ).multiplyScalar(0.7 + rand() * 0.38),
      )
    }
    for (let j = 0; j < 60; j += 2) {
      let d = D + j + 1,
        x = road(d),
        a = angle(d),
        len = 2.04 / cos(a)
      for (let s of [-1, 1]) add(box, 0xf9f7e9, x + s * 3.65, 0.009, -j - 1, 0.115, 0.014, len, -a)
      if (j % 6 !== 0) add(box, 0xffefb1, x, 0.01, -j - 1, 0.115, 0.016, len, -a)
      if (k % 4 !== 2) {
        add(box, 0xc1cbd1, x - 4.22, 0.62, -j - 1, 0.12, 0.22, len, -a)
        add(box, 0x637284, x - 4.22, 0.49, -j - 1, 0.13, 0.04, len, -a)
        if (j % 4 === 0) add(box, 0x788793, x - 4.22, 0.24, -j - 1, 0.14, 0.72, 0.14)
      }
      if (j % 10 === 0)
        for (let s of [-1, 1]) {
          add(box, 0xe4e8e7, x + s * 4.12, 0.43, -j - 1, 0.13, 0.89, 0.12)
          add(box, 0x273240, x + s * 4.12, 0.7, -j - 1, 0.14, 0.19, 0.13)
          add(box, 0xff6415, x + s * 4.12, 0.7, -j - 0.93, 0.07, 0.12, 0.02)
        }
    }
    if (city) {
      for (let j = 0; j < 5; j++) {
        const z = j * 12 + 5,
          d = D + z,
          x = road(d),
          h = 8 + rand() * 33
        for (let dir of [-1, 1]) {
          if (dir === -1 && k % 5 < 3) continue
          const xx = x + dir * (14 + rand() * 4)
          add(box, [0x324265, 0x354862, 0x273659][j % 3], xx, h / 2 - 2, -z, 9, h + 5, 10)
          for (let fl = 1; fl < h; fl += 3) {
            for (let n = -1; n <= 1; n++)
              if (rand() > 0.22) add(windows, 0xffe28f, xx - dir * 4.55, fl, -z + n * 2.8, 0.1, 0.8, 1.65)
            add(windows, 0xffcf77, xx, fl, -z + 5.04, 6, 0.38, 0.1)
          }
        }
        if (j % 2 === 0) {
          add(cyl, 0x304459, x + 4.4, 2.8, -z, 0.075, 5.6, 0.075)
          add(box, 0x596679, x + 3.8, 5.5, -z, 1.35, 0.1, 0.13)
          mesh(block, box, glass, x + 3.2, 5.43, -z, 0.55, 0.13, 0.28)
        }
      }
    }
    if (coast && k % 6 === 0) {
      const x = road(D + 30) - 19
      add(cyl, 0xf8f1d3, x, 2, -30, 1.6, 14, 1.6)
      for (let h of [1, 5, 9]) add(cyl, 0xd54a39, x, h, -30, 1.66, 1.5, 1.66)
      add(cyl, 0xffdf6e, x, 10.5, -30, 1.3, 1.7, 1.3)
      add(cone, 0xba3a25, x, 12, -30, 2, 2, 2)
    }
    for (let j = 0; j < (city ? 5 : coast ? 38 : mountain ? 100 : 115); j++) {
      let d = rand() * 60,
        x = 6.4 + rand() ** 2 * 35
      if (j % 12 === 0) x = -x - 1
      let y = ground(D + d, x),
        xx = road(D + d) + x,
        z = -d
      if (y < -6) continue
      if (j < (coast ? 8 : route === 4 ? 18 : 76)) {
        const h = 2.3 + rand() * 8
        add(cyl, 0x644834, xx, y + h * 0.15, z, 0.12, h * 0.5, 0.12)
        let tint = color([0x104e47, 0x1c5446, 0x315e3e, 0x246353][j % 4]).multiplyScalar(0.7 + rand() * 0.48)
        for (let t = 0; t < 3; t++)
          add(
            tree,
            tint.clone().multiplyScalar(1 + t * 0.19),
            xx,
            y + h * (0.4 + 0.19 * t),
            z,
            h * (0.23 - 0.04 * t),
            h * 0.52,
            h * (0.23 - 0.04 * t),
            d,
          )
      } else {
        let h = rand() * 2 + 0.3
        add(rock, mountain && j % 3 === 0 ? 0xdeedf5 : 0x817f74, xx, y, z, h, h * 0.9, h * 1.25, d)
      }
    }
    for (let j = 0; j < 185; j++) {
      let d = rand() * 60,
        x = (4.45 + rand() ** 2 * 4) * (j % 5 ? 1 : -1),
        y = ground(D + d, x),
        h = rand() * 0.26 + 0.12
      add(
        cone,
        j % 4 ? 0x98ae43 : 0xffbd29,
        road(D + d) + x,
        y + h * 0.45,
        -d,
        0.08,
        h,
        0.085,
        d,
        rand() - 0.5,
      )
    }
    if (k % 15 === 1) {
      const x = road(D + 20),
        a = angle(D + 20)
      for (let s of [-1, 1]) {
        add(box, 0xff5b1d, x + (s * 4.45) / cos(a), 2.5, -20, 0.52, 5.05, 0.62)
        add(box, 0x172537, x + (s * 4.45) / cos(a), 0.55, -20, 0.65, 1.1, 0.75)
      }
      mesh(block, box, sign, x, 5.1, -20, 9.46 / cos(a), 1.32, 0.66)
    }
    flush(block)
    // Adapt the whole 60 m tile to the course, including its instanced furniture.
    block.children.forEach((obj) => {
      if (obj.isInstancedMesh) {
        const m = new T.Matrix4(),
          pos = V(),
          q = new T.Quaternion(),
          size = V()
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, m)
          m.decompose(pos, q, size)
          const at = D - pos.z
          pos.y += hill(at)
          if (obj.geometry === box && size.z > 1.9)
            q.multiply(
              new T.Quaternion().setFromAxisAngle(
                V(1, 0, 0),
                Math.atan((grade(at) / 100) * Math.cos(angle(at))),
              ),
            )
          obj.setMatrixAt(i, m.compose(pos, q, size))
        }
      } else if (obj.geometry === box) {
        obj.position.y += hill(D - obj.position.z)
      } else {
        const v = obj.geometry.attributes.position
        for (let i = 0; i < v.count; i++) v.setY(i, v.getY(i) + hill(D - v.getZ(i)))
        obj.geometry.computeVertexNormals()
      }
    })
  }
  function stream(d) {
    const key = Math.floor(d / 60)
    for (let i = key - 1; i <= key + 6; i++) if (!chunks.has(i)) makeTile(i)
    for (const [i, b] of chunks)
      if (i < key - 1 || i > key + 6) {
        world.remove(b)
        b.children.forEach((m) => {
          if (m.isInstancedMesh) m.dispose()
          else if (m.geometry !== box) {
            m.geometry.dispose()
            if (m.material !== asphaltMat) m.material.dispose()
          }
        })
        chunks.delete(i)
      }
  }
  stream(0)
  const air = grp(world)
  for (let j = 0; j < 3; j++) {
    const balloon = grp(air, -42 - 44 * j, 24 + j * 9, -122 - j * 12)
    const pts = [
      new T.Vector2(0.6, 0),
      new T.Vector2(3, 3),
      new T.Vector2(3.55, 5),
      new T.Vector2(3.04, 6.8),
      new T.Vector2(1.8, 7.9),
      new T.Vector2(0, 8.3),
    ]
    for (let i = 0; i < 12; i++)
      mesh(
        balloon,
        new T.LatheGeometry(pts, 3, (i * PI) / 6, PI / 6 + 0.002),
        i % 2 ? 0xfffadc : [0xf65a24, 0xffb322, 0x277bdd][j],
      )
    mesh(balloon, box, 0x854217, 0, -1, 0, 1.12, 1, 1.12)
  }
  air.visible = !city && !mountain
  ridges.scale.y = coast ? 0.32 : mountain ? 1.3 : city ? 0.55 : 1
  const rider = grp(world)
  const joint = (p, c, x, y, z, a, b, h) => mesh(p, ball, c, x, y, z, a, b, h)
  const up = V(0, 1, 0)
  function span(o, p, q) {
    let d = q.clone().sub(p)
    o.position.copy(p).lerp(q, 0.5)
    o.scale.y = d.length()
    o.quaternion.setFromUnitVectors(up, d.normalize())
    return o
  }
  function tube(p, q, r, c, parent = rider, r2 = r) {
    return span(mesh(parent, new T.CylinderGeometry(r2, r, 1, 14), c), V(...p), V(...q))
  }
  const wheels = roadBike({ rider, mesh, grp, tube, joint, texture, kit })
  const athlete = roadCyclist({ mesh, rider, joint, grp, span, tube, kit })
  const pedal = athlete.pose
  const tailLamp = mesh(
    rider,
    box,
    new T.MeshBasicMaterial({ color: 0xff2811 }),
    0,
    0.87,
    0.295,
    0.024,
    0.046,
    0.021,
  )
  mesh(rider, box, 0x151c24, 0, 0.87, 0.284, 0.033, 0.061, 0.024)
  const shadeMap = texture(128, 128, (g) => {
    const shadow = g.createRadialGradient(64, 64, 2, 64, 64, 64)
    shadow.addColorStop(0, 'rgba(8,16,31,.39)')
    shadow.addColorStop(0.52, 'rgba(8,16,31,.24)')
    shadow.addColorStop(1, 'rgba(8,16,31,0)')
    g.fillStyle = shadow
    g.fillRect(0, 0, 128, 128)
  })
  const contactMat = new T.MeshBasicMaterial({ map: shadeMap, transparent: true, depthWrite: false })
  const contacts = []
  for (const z of [0, 0.474, -0.505]) {
    const shade = mesh(
      world,
      new T.PlaneGeometry(1, 1),
      contactMat,
      0,
      0,
      0,
      z === 0 ? 0.77 : 0.21,
      z === 0 ? 2.1 : 0.33,
      1,
    )
    shade.castShadow = false
    contacts.push({ shade, z })
  }
  const twin = rider.clone(),
    tint = new T.MeshBasicMaterial({ color: 0x75dfff, transparent: true, opacity: 0.38, depthWrite: false })
  twin.traverse((o) => {
    if (o.isMesh) {
      o.material = tint
      o.castShadow = false
    }
  })
  world.add(twin)
  let ghostD = null,
    ghostRpm = 0,
    ghostPhase = 0
  let distance = 0,
    goal = 0,
    velocity = 0,
    rpm = 0,
    anglePedal = 0,
    mode = 0,
    raf,
    then = 0
  function frame(now) {
    raf = requestAnimationFrame(frame)

    const dt = Math.min(0.08, (now - then) / 1000)
    then = now
    goal += velocity * dt
    distance += (goal - distance) * (1 - Math.exp(-dt * 10))
    anglePedal += (dt * rpm * tau) / 60
    pedal(anglePedal)
    const d = distance,
      x = road(d) + 1.26,
      a = angle(d)
    rider.position.set(x, hill(d) + 0.012, -d)
    rider.rotation.order = 'YXZ'
    rider.rotation.x = Math.atan((grade(d) / 100) * Math.cos(a))
    rider.rotation.y = -a
    rider.rotation.z = -sin(d * 0.035) * 0.032
    rider.visible = mode !== 2
    for (let w of wheels) w.rotation.x = -distance / S.wheel
    stream(d)
    if (pools.length) {
      const k = Math.floor((d - 5) / 60)
      const bases = [60 * k - 7, 60 * k + 5, 60 * k + 29, 60 * k + 53, 60 * k + 65, 60 * k + 89]
      bases.sort((a, b) => Math.abs(a - d) - Math.abs(b - d))
      pools.forEach((l, i) => {
        const at = bases[i]
        l.position.set(road(at) + 3.2, hill(at) + 5.34, -at)
      })
    }
    headlamp.position.set(x + 0.57 * sin(a), hill(d) + 0.87, -d - 0.57 * cos(a))
    headlamp.target.position.set(road(d + 6) + 1.26, hill(d + 6) - 0.14, -d - 6)
    for (const { shade, z } of contacts) {
      shade.visible = rider.visible
      shade.position.set(x - z * sin(a), hill(d - z * cos(a)) + 0.009, -d + z * cos(a))
      shade.rotation.set(rider.rotation.x - PI / 2, -a, 0, 'YXZ')
    }
    twin.visible = ghostD != null && ghostD > d - 3 && ghostD < d + 110
    if (twin.visible) {
      ghostPhase += (dt * ghostRpm * tau) / 60
      pedal(ghostPhase)
      rider.children.forEach((o, i) => {
        const b = twin.children[i]
        b.position.copy(o.position)
        b.quaternion.copy(o.quaternion)
        b.scale.copy(o.scale)
      })
      athlete.ghost(twin, ghostPhase)
      pedal(anglePedal)
      twin.position.set(road(ghostD) - 1.15, hill(ghostD) + 0.02, -ghostD)
      twin.rotation.set(Math.atan(grade(ghostD) / 100), -angle(ghostD), 0, 'YXZ')
    }
    rider.rotation.z += Math.max(
      -0.22,
      Math.min(0.22, ((angle(d + 1) - angle(d - 1)) * 0.5 * velocity ** 2) / 9.81),
    )
    const f = mode === 1 ? 6.5 : mode === 2 ? -0.25 : 4.5
    cam.position.set(
      x - sin(a) * f + (mode === 1 ? 1.3 : -0.53),
      hill(d - cos(a) * f) + (mode === 1 ? 2.35 : mode === 2 ? 1.48 : 1.75),
      -d + cos(a) * f,
    )
    cam.lookAt(x + sin(a) * 7, hill(d + cos(a) * 7) + (mode === 2 ? 0.84 : 0.2), -d - cos(a) * 7)
    // Clip shoulder posts between the right-side tracking camera and the rider.
    const near = mode === 3 ? Math.max(2.78, 3.44 / cam.aspect) - 1.42 : 0.04
    if (cam.near !== near) {
      cam.near = near
      cam.updateProjectionMatrix()
    }
    if (mode >= 3) {
      // Camera remains road-relative to prevent frame sway from shaking the horizon.
      const side = mode === 3,
        lateral = side ? Math.max(2.78, 3.44 / cam.aspect) : 0.38,
        offset = side ? 0.22 : 2.92
      cam.position.set(
        x + cos(a) * lateral - sin(a) * offset,
        hill(d) + (side ? 0.91 : 2.01),
        -d + sin(a) * lateral + cos(a) * offset,
      )
      cam.lookAt(x, hill(d) + (side ? 0.73 : 0.67), -d)
    }
    if (mode === 5) {
      const transverse = 1.98,
        follow = 2.34
      cam.position.set(
        x + cos(a) * transverse - sin(a) * follow,
        hill(d) + 1.52,
        -d + sin(a) * transverse + cos(a) * follow,
      )
      cam.lookAt(x, hill(d) + 0.7, -d)
    }
    sky.position.copy(cam.position)
    ridges.position.set(x * 0.68, hill(d) * 0.9, -d)
    water.position.set(x - 40, hill(d) - (mountain ? 50 : coast ? 3.2 : city ? 3 : 4.8), -d)
    water.material.uniforms.time.value += dt
    air.position.y = hill(d) * 0.9
    air.position.z = -d * 0.96 - Math.floor(d / 1800) * 72
    sun.target.position.set(x, hill(d), -d - 9)
    sun.position.copy(sun.target.position).addScaledVector(direction, 46)
    bounce.position.set(x + 3.4, hill(d) + 3.3, -d - 2.8)
    bounce.target.position.set(x, hill(d) + 0.9, -d)
    wake.update(rider, velocity, dt, gl.domElement.height)
    post.draw(rider, velocity, blur)
  }
  function pause() {
    cancelAnimationFrame(raf)
    raf = null
  }
  return {
    setBlur(level) {
      blur = level
    },
    update(d, c, m, speed, gd, gr) {
      if (!raf || Math.abs(d - distance) > 24) {
        distance = d
        wake.reset()
      }
      ghostD = gd
      ghostRpm = gr
      goal = d
      velocity = speed
      rpm = c
      mode = m
      if (!raf) raf = requestAnimationFrame(frame)
    },
    pause,
    dispose() {
      pause()
      window.removeEventListener('resize', size)
      world.traverse((m) => {
        if (m.isInstancedMesh) m.dispose()
        m.geometry?.dispose()
        m.material?.map?.dispose()
        m.material?.userData?.logo?.dispose()
        m.material?.userData?.patches?.forEach((t) => t.dispose())
        m.material?.dispose()
      })
      surface.dispose()
      disposeSky()
      post.dispose()
      banner.dispose()
      sun.shadow.dispose()
      gl.dispose()
      gl.forceContextLoss()
      dom.innerHTML = ''
    },
  }
}
