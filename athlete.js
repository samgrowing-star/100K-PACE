import { defaultKit, badgeURL } from './bikes.js'
import * as T from 'three'
import { bb, S } from './gear.js'
const { PI, sin, cos } = Math
const point = (...p) => new T.Vector3(...p)
// Packed key poses solved on the MakeHuman skeleton. Coordinates in metres.
let clip
function source() {
  if (clip) return clip
  const bytes = Uint8Array.from(atob(ATHLETE), (c) => c.charCodeAt(0))
  const [count, numIndices, frames] = new Uint32Array(bytes.buffer, 0, 3)
  let offset = 12
  function read(type, n) {
    const view = new type(bytes.buffer, offset, n)
    offset += view.byteLength
    return view
  }
  const faces = read(Uint16Array, numIndices),
    bind = read(Float32Array, count * 6),
    pivots = read(Float32Array, frames * 11),
    poses = read(Int16Array, frames * count * 3)
  return (clip = { count, frames, faces, bind, pivots, poses })
}
function suit(kit) {
  const patches = ['back', 'thigh', 'sock']
  const maps = patches.map((k) =>
    kit.stickers[k] ? new T.TextureLoader().load(badgeURL(kit.stickers[k])) : null,
  )
  maps.forEach((m) => {
    if (m) m.colorSpace = T.SRGBColorSpace
  })
  const logo = new T.TextureLoader().load(KIT)
  logo.anisotropy = 8
  const mat = new T.MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: T.DoubleSide })
  mat.userData.logo = logo
  mat.userData.patches = maps.filter(Boolean)
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.emblem = { value: logo }
    shader.uniforms.fabricColor = { value: new T.Color(kit.jersey) }
    shader.uniforms.trimColor = { value: new T.Color(kit.trim) }
    for (let i = 0; i < 3; i++) {
      shader.uniforms['patch' + i] = { value: maps[i] }
      shader.uniforms['sz' + i] = { value: kit.stickers[patches[i]]?.size || 0 }
    }
    shader.vertexShader =
      'attribute vec3 undeformed, region; varying vec3 rest, area;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nrest=undeformed; area=region;',
      )
    shader.fragmentShader =
      'uniform vec3 fabricColor,trimColor;uniform sampler2D emblem,patch0,patch1,patch2;uniform float sz0,sz1,sz2; varying vec3 rest,area;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
 #include <color_fragment>
 float x=abs(rest.x), y=rest.y, z=rest.z;
 float arm=area.x,glove=area.y, sleeve=area.z;
 vec3 ink=vec3(.004,.008,.019), navy=fabricColor, aqua=trimColor,rose=vec3(.92,.479,.557),ice=vec3(.922,.961,1.);
 float m=0.;
 vec2 fb=vec2(rest.x/.243+.5,(y-.521)/.081+.5);
 vec2 th=vec2(-sign(rest.x)*(z+.028)/.10+.5,(y+.098)/.033+.5);
 float upperLogo=texture2D(emblem,fb).a;
 float sideLogo=texture2D(emblem,th).a;
 float fiber=fract(sin(dot(floor(rest.xy*1000.+rest.z*138.),vec2(12.1,57.71)))*3434.);

 
 vec3 c=vec3(.58,.252,.129);
 float hem=.179+.12*x-.13*z;
 bool armPart = arm>.27 || (x>.22&&y>.05);
 bool upper=(y>=hem&&y<.676&&!armPart) || (armPart&&sleeve<.209);
 if(upper){
   c=navy*clamp(1.+(y-.41)*1.1, .58,1.4);
   if(!armPart){
    bool rear=z>-.015;
    float panel=z+.021+.013*sin((y-.27)*10.);
    if(abs(panel)<.035 && x>.105 && y<.46)c=mix(ink,navy,.24);
    if(x>.098 && y<.40 && y>hem+.011){
      float k=(y-hem)/(.40-hem);
      float edge=panel+.016-k*.041;
      if(edge>0. && edge<.013*(1.-k))c=aqua;
      if(edge<-.007 && edge>-.013+.006*k)c=rose;
    }
    if(rear){
     vec2 q=fb;
     if(all(lessThan(abs(q-.5),vec2(.5))))m=upperLogo;
     // Paired wing strokes and three stitched pockets below the mark.
     float edge=.35+.34*x;
     if(x>.028&&x<.103&&y<edge&&y>edge-(x-.037)*.16)c=aqua;
     if(x>.042&&x<.103&&y<edge-.023&&y>edge-.023-(x-.051)*.078)c=rose;
     float pocket=y-.303-.08*x;
     if(pocket<0.) c*=.79;
     if(abs(pocket)<.0025 || (pocket<0.&&abs(x-.048)<.0016))c=navy*2.;
     if(abs(pocket+.014)<.002&&x>.064&&x<.106)c=ice;
    }else{
     if(x<.0028)c=ink;
     vec2 q=fb;
     if(all(lessThan(abs(q-.5),vec2(.5))))m=upperLogo;
    }
    if(y>.642)c=ink;
    if(y<hem+.015)c=ink;
   }else{
     float band=sleeve;
     if(band>.163)c=ink;
     if(band>.162&&band<.182)c=aqua;
     if(band>.188&&band<.194)c=rose;
     if(band<.026&&band>.020)c=vec3(.008,.059,.184);
     if(band<.011&&band>-.035)c*=1.15;
     if(band>.07&&band<.156)c*=.89+.11*smoothstep(.07,.156,band);
   }
   c=mix(c,ice,m);
 }else if(armPart){
   float cuff=x*.54-y*.38-z*.8;
   if(cuff>.304){c=ink*1.45;if(cuff<.314)c=vec3(.014,.035,.056);}
   if(cuff>.48)c=vec3(.009,.013,.021);
 }else if(y<hem&&y>-.206){
   float seam=x+.15*z;
   c=ink*(seam>.155?1.60:1.03);
   if(abs(seam-.155)<.002)c=ink*.32;
   if(y<-.157)c*=.55;
   if(y<-.191&&y>-.195)c=vec3(.028,.093,.14);
   vec2 q=th;
   if(x>.17&&all(lessThan(abs(q-.5),vec2(.5))))c=mix(c,ice,sideLogo);
 }else if(y<-.553){
   c=ice;
   if(y>-.578)c=navy;
   if(y>-.563)c=aqua;
   if(y<-.705)c=vec3(.75,.77,.8);
 }else if(y>.685){
   if(z>.003|| (x>.063 && y>.816&&z>-.09)) c=vec3(.029,.017,.012);
   if(z<-.128&&y<.773)c*=vec3(.82,.65,.59);
 }
 if(upper){
   float ripple=sin(188.*y+21.*x+8.*sin(x*19.+5.*y));
   c*=.955+.085*fiber+.052*ripple*(1.-smoothstep(.195,.42,y));
   c*=1.-.26*smoothstep(.60,.676,y);
 }else if(!armPart&&y<hem&&y>-.206)c*=.97+.07*fiber;
 if(y<-.554&&y>-.72)c*=.955+.04*cos(438.*rest.x+rest.z*264.);
 if(y>.715)c*=1.-.55*smoothstep(.765,.86,y);
 if(sz0>0. && upper && !armPart && z>-.012){
    vec2 uv=vec2(rest.x,(y-.412)*.88)/(.085*sz0)+.5;
    if(all(lessThan(abs(uv-.5),vec2(.5)))){vec4 a=texture2D(patch0,uv);c=mix(c,a.rgb,a.a);}
 }
 if(sz1>0. && !armPart && x>.167 && y<hem && y>-.2){
    vec2 uv=vec2(-sign(rest.x)*(z+.03),y+.022)/(.086*sz1)+.5;
    if(all(lessThan(abs(uv-.5),vec2(.5)))){vec4 a=texture2D(patch1,uv);c=mix(c,a.rgb,a.a);}
 }
 if(sz2>0. && y<-.575&&y>-.71&&x>.13){
    vec2 uv=vec2(-sign(rest.x)*(z+.014),y+.635)/(.059*sz2)+.5;
    if(all(lessThan(abs(uv-.5),vec2(.5)))){vec4 a=texture2D(patch2,uv);c=mix(c,a.rgb,a.a);}
 }
 diffuseColor.rgb=c;
 `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.075;',
        )
  }
  return mat
}
function surface(parent, mesh, mat, rows, cols, fn) {
  const g = new T.PlaneGeometry(1, 1, cols, rows),
    p = g.attributes.position
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) p.setXYZ(j * (cols + 1) + i, ...fn(i / cols, j / rows))
  g.computeVertexNormals()
  const o = mesh(parent, g, mat)
  o.material.side = T.DoubleSide
  return o
}
function shell(head, { mesh, tube, joint, kit }) {
  const white = new T.MeshStandardMaterial({ color: kit.helmet, roughness: 0.29, metalness: 0.13 })
  const ink = 0x0b1320
  // Aero helmet, with fore-aft vents cut between raised composite ribs.
  const cap = (f, t, r = 0) => {
    const h = f * PI * 0.5,
      b = (t - 0.5) * PI
    const q = Math.sin(b),
      w = cos(h)
    return [
      (0.089 + r) * sin(h) * (0.74 + 0.26 * cos(b)) * (1 - 0.16 * q),
      0.067 -
        0.016 * q +
        0.004 * q * q +
        0.003 * w +
        (0.102 + r) * cos(b) * w -
        0.017 * Math.abs(sin(h)) ** 4,
      -0.006 + (0.131 + r) * q * (0.45 + 0.55 * w),
    ]
  }
  surface(head, mesh, ink, 40, 52, (u, v) => cap(2 * u - 1, v))
  const ridges = [-1, -0.69, -0.418, -0.18, 0, 0.18, 0.418, 0.69, 1]
  for (let k = 0; k < ridges.length - 1; k++) {
    surface(head, mesh, white, 42, 18, (u, v) => {
      const a = ridges[k],
        b = ridges[k + 1]
      const gap = 0.28 * sin(piClamp(v * 1.21 - 0.02) * PI) ** 0.6
      const f = a + (b - a) * (0.5 + (u - 0.5) * (1 - gap))
      return cap(f, v, 0.003 + 0.009 * Math.pow(sin(PI * u), 0.38) * sin(PI * v))
    })
  }
  if (kit.stickers.helmet) {
    const badge = kit.stickers.helmet
    const map = new T.TextureLoader().load(badgeURL(badge))
    map.colorSpace = T.SRGBColorSpace
    const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
    for (const side of [-1, 1]) {
      const decal = surface(head, mesh, material, 12, 12, (u, v) => {
        const [x, y, z] = cap(
          side * (0.527 + (v - 0.5) * 0.335 * badge.size),
          0.535 - side * (u - 0.5) * 0.144 * badge.size,
          0.013,
        )
        return [x + 0.004 * side, y, z]
      })
      decal.castShadow = false
    }
  }
  function piClamp(x) {
    return Math.min(1, Math.max(0, x))
  }
  surface(head, mesh, ink, 1, 52, (u, v) => {
    const [x, y, z] = cap(u * 2 - 1, v > 0.5 ? 1 : 0)
    return [x, y - 0.003, z]
  })
  for (const s of [-1, 1]) {
    surface(head, mesh, white, 18, 42, (u, v) => {
      const [x, y, z] = cap(s, u, 0.003)
      const cut = 0.014 * sin(PI * u) ** 0.42 + 0.016 * u
      return [x + s * 0.004 * sin(v * PI), y - cut * v, z + 0.011 * v]
    })
  }
  for (const s of [-1, 1]) {
    surface(head, mesh, ink, 8, 24, (u, v) => {
      const [x, y, z] = cap(s * 0.747, u * 0.535 + 0.246, 0.014)
      return [x + s * 0.002, y - 0.002 - 0.012 * (v - 0.5) * sin(PI * u) ** 0.72, z]
    })
    surface(head, mesh, ink, 3, 24, (u, v) => {
      const [x, y, z] = cap(s, u * 0.39 + 0.395, 0.008)
      return [x + 0.002 * s, y - 0.004 - v * 0.005 * sin(PI * u), z]
    })
    const p = [s * 0.061, -0.035, -0.069]
    tube([s * 0.086, 0.071, -0.051], p, 0.0045, ink, head)
    tube([s * 0.081, 0.04, 0.037], p, 0.004, ink, head)
    tube(p, [s * 0.04, -0.08, -0.066], 0.005, ink, head)
    tube([s * 0.08, 0.035, -0.06], [s * 0.083, 0.041, 0.024], 0.005, ink, head)
  }
  tube([-0.036, -0.062, -0.072], [0.036, -0.062, -0.072], 0.005, ink, head)
  const shade = new T.MeshStandardMaterial({
    color: kit.lens,
    roughness: 0.14,
    metalness: 0.21,
    vertexColors: true,
    emissive: 0x002330,
  })
  const lens = (u, v) => {
    const a = (u - 0.5) * 2.82
    return [
      0.087 * sin(a),
      0.052 - v * (0.058 - 0.024 * Math.abs(sin(a)) - 0.015 * Math.exp(-a * a * 80)),
      -0.047 - 0.094 * cos(a),
    ]
  }
  const visor = surface(head, mesh, shade, 10, 44, lens)
  const colors = []
  for (let j = 0; j <= 10; j++)
    for (let i = 0; i <= 44; i++)
      colors.push(0.4, 2.7 * Math.exp(-((j - 3) ** 2) / 4) + 0.22, 1.3 - j * 0.092)
  visor.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  surface(head, mesh, ink, 2, 40, (u, v) => lens(u, -0.12 + v * 0.15))
}
function shoe(group, s, { mesh, joint, tube, kit }) {
  const white = new T.MeshStandardMaterial({ color: kit.shoe, roughness: 0.44 })
  const ink = 0x0f1721
  const sections = [
    [-0.087, 0.0, 0.045, 0.043],
    [-0.078, 0.035, 0.062, 0.021],
    [-0.041, 0.052, 0.074, 0.009],
    [0.02, 0.05, 0.085, 0.008],
    [0.064, 0.044, 0.109, 0.012],
    [0.106, 0.041, 0.123, 0.02],
    [0.136, 0.045, 0.119, 0.025],
    [0.169, 0.044, 0.104, 0.024],
    [0.188, 0.029, 0.093, 0.029],
    [0.194, 0, 0.076, 0.043],
  ]
  function xy(u, v) {
    let q = v * (sections.length - 1),
      idx = Math.min(sections.length - 2, Math.floor(q))
    const [z, r, top, sole] = sections[idx].map((a, i) => a + (sections[idx + 1][i] - a) * (q - idx))
    const a = u * PI * 2
    return [r * sin(a), sole + (top - sole) * (0.5 + 0.5 * cos(a)), z]
  }
  surface(group, mesh, white, 36, 24, xy)
  surface(group, mesh, ink, 36, 24, (u, v) => {
    let [x, y, z] = xy(u, v)
    return [x * 1.02, y * 0.46 - 0.002, z]
  })
  for (const z of [0.033, 0.071]) {
    tube([-0.042, 0.063, z], [0.042, 0.063, z], 0.008, white, group)
    joint(group, ink, 0.037 * s, 0.075, z, 0.009, 0.01, 0.01)
    tube([s * 0.041, 0.065, z], [s * 0.021, 0.092, z + 0.022], 0.002, 0x646873, group)
    tube([s * 0.041, 0.071, z], [s * 0.02, 0.084, z - 0.014], 0.002, 0x646873, group)
  }
  for (let i = 0; i < 3; i++)
    tube(
      [(0.046 - i * 0.001) * s, 0.041, 0.095 + i * 0.013],
      [(0.043 - i * 0.001) * s, 0.062, 0.106 + i * 0.013],
      0.0025,
      0x3c4652,
      group,
    )
  joint(group, ink, 0, 0.004, 0, 0.04, 0.009, 0.039)
}
export function roadCyclist(api) {
  api.kit ??= defaultKit()
  const { rider, mesh, grp, tube, span } = api
  const { count, frames, bind, poses, faces, pivots } = source()
  const geom = new T.BufferGeometry()
  geom.setIndex(new T.BufferAttribute(faces, 1))
  const info = new T.InterleavedBuffer(bind, 6)
  geom.setAttribute('undeformed', new T.InterleavedBufferAttribute(info, 3, 0))
  geom.setAttribute('region', new T.InterleavedBufferAttribute(info, 3, 3))
  geom.setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage),
  )
  geom.boundingSphere = new T.Sphere(point(0, 0.92, 0), 1.18)
  const body = mesh(rider, geom, suit(api.kit))
  body.name = 'athlete'
  const head = grp(rider)
  head.rotation.x = (-13 * PI) / 180
  shell(head, api)
  const feet = [1, -1].map((sign) => {
    const foot = grp(rider)
    shoe(foot, sign, api)
    const crank = tube([0, 0, 0], [0, 1, 0], 0.015, 0x181d24)
    return { foot, crank, sign }
  })
  const at = (geometry, a) => {
    let k = ((((a / (2 * PI)) % 1) + 1) % 1) * frames,
      i = Math.floor(k) % frames,
      j = (i + 1) % frames,
      t = k - Math.floor(k)
    const pos = geometry.attributes.position,
      xyz = pos.array,
      n = xyz.length
    for (let p = 0; p < n; p++) xyz[p] = ((1 - t) * poses[n * i + p] + t * poses[n * j + p]) / 16000
    pos.needsUpdate = true
    geometry.computeVertexNormals()
    return (p) => pivots[11 * i + p] * (1 - t) + pivots[11 * j + p] * t
  }
  return {
    pose(a) {
      const anchor = at(geom, a)
      head.position.set(anchor(0), anchor(1), anchor(2))
      feet.forEach(({ foot, crank, sign }, k) => {
        const p = 3 + 4 * k
        const z = bb[2] - sign * S.crank * sin(a),
          y = bb[1] + sign * S.crank * cos(a)
        foot.position.set(sign * 0.093, y, z)
        foot.rotation.x = (anchor(p + 3) * PI) / 180
        span(crank, point(0.066 * sign, bb[1], bb[2]), foot.position)
      })
    },
    ghost(twin, a) {
      const copy = twin.getObjectByName('athlete')
      if (copy.geometry === geom) copy.geometry = geom.clone()
      at(copy.geometry, a)
    },
  }
}
