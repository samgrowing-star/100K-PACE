import * as T from 'three'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
import { Water } from 'three/addons/objects/Water.js'

// The same capture drives the visible sky, the PMREM probe and the sun azimuth.
export function atmosphere(world, style) {
  const warm = style === 1 || style === 3,
    night = style === 4
  const { data, width, height } = new RGBELoader()
    .setDataType(T.FloatType)
    .parse(Uint8Array.from(atob(warm ? DUSK_HDR : DAY_HDR), (c) => c.charCodeAt(0)).buffer)
  const rgb = new Uint16Array(data.length)
  // Split the direct solar disc from indirect illumination to avoid double lighting.
  const tint = night
    ? [0.064, 0.104, 0.22]
    : style === 1
      ? [0.73, 0.72, 0.81]
      : warm
        ? [0.91, 0.63, 0.48]
        : [1.22, 1.25, 1.3]
  for (let i = 0; i < data.length; i += 4) {
    const exposure = Math.min(1, 10 / Math.max(0.001, data[i + 1]))
    for (let j = 0; j < 3; j++)
      rgb[i + j] = T.DataUtils.toHalfFloat(Math.min(100, data[i + j] * tint[j] * exposure))
    rgb[i + 3] = 15360
  }
  const probe = new T.DataTexture(rgb, width, height, T.RGBAFormat, T.HalfFloatType)
  probe.mapping = T.EquirectangularReflectionMapping
  probe.colorSpace = T.LinearSRGBColorSpace
  probe.minFilter = probe.magFilter = T.LinearFilter
  probe.wrapS = T.RepeatWrapping
  probe.flipY = probe.needsUpdate = true
  const azimuth = style === 1 ? -0.99 : warm ? -1.91 : -2.42,
    elevation = warm ? 0.144 : 0.838
  const direction = new T.Vector3(
    Math.cos(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    Math.sin(azimuth) * Math.cos(elevation),
  )
  const rotation = ((warm ? 621 : 609) / width - 0.5) * Math.PI * 2 - azimuth
  world.environment = probe
  world.environmentRotation.y = rotation
  world.environmentIntensity = night ? 0.61 : warm ? 0.49 : 0.66
  const sky = new T.Mesh(
    new T.SphereGeometry(1550, 48, 28),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        skyMap: { value: probe },
        rot: { value: rotation },
        sunDir: { value: direction },
        gain: { value: night ? 0.38 : warm ? 0.84 : 1.44 },
      },
      vertexShader: `varying vec3 vDir;
  void main(){vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `#include <common>
  varying vec3 vDir; uniform sampler2D skyMap; uniform float rot,gain; uniform vec3 sunDir;
  void main(){
    vec3 d=normalize(vDir);
    vec2 uv=equirectUv(d); uv.x+=rot/6.2831853;
    vec3 sky=texture2D(skyMap,uv).rgb*gain;
    float r=distance(d,sunDir);
    sky+=vec3(1.,.77,.48)*(.018/(r+.022)+2.8*(1.-smoothstep(.014,.022,r)))*gain;
    gl_FragColor=vec4(sky,1.);
    #include <colorspace_fragment>
  }`,
    }),
  )
  world.add(sky)
  return {
    sky,
    direction,
    dispose() {
      world.environment = null
      probe.dispose()
    },
  }
}

// Periodic multi-scale value noise with explicit wrapping at the 60 m tile boundaries.
function noise(n, random) {
  const lattice = Float32Array.from({ length: n * n }, random)
  return (u, v) => {
    let x = u * n,
      y = v * n,
      i = Math.floor(x),
      j = Math.floor(y)
    x -= i
    y -= j
    x *= x * (3 - 2 * x)
    y *= y * (3 - 2 * y)
    let a = (j & (n - 1)) * n,
      b = ((j + 1) & (n - 1)) * n,
      c = i & (n - 1),
      d = (i + 1) & (n - 1)
    return (
      (1 - y) * ((1 - x) * lattice[a + c] + x * lattice[a + d]) +
      y * ((1 - x) * lattice[b + c] + x * lattice[b + d])
    )
  }
}
function tile(bytes, n) {
  const t = new T.DataTexture(bytes, n, n)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.generateMipmaps = true
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}
function normals(height, n, scale) {
  const data = new Uint8ClampedArray(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      y = i - x
    const dx = scale * (height[y + ((x - 1) & (n - 1))] - height[y + ((x + 1) & (n - 1))])
    const dy = scale * (height[(i - n) & (n * n - 1)] - height[(i + n) & (n * n - 1)])
    const k = 127 / Math.sqrt(1 + dx * dx + dy * dy)
    data[4 * i] = 128 + k * dx
    data[4 * i + 1] = 128 + k * dy
    data[4 * i + 2] = 128 + k
    data[4 * i + 3] = 255
  }
  return tile(new Uint8Array(data.buffer), n)
}
export function surfaces(world, route, night, direction) {
  let seed = 4931
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const broad = noise(8, random),
    mid = noise(32, random),
    fine = noise(128, random)
  const wet = route === 3,
    grit = route === 4 || route === 2
  const n = 1024,
    height = new Float32Array(n * n),
    packed = new Uint8ClampedArray(4 * n * n)
  for (let i = 0; i < n * n; i++) {
    const u = (i % n) / n,
      v = Math.floor(i / n) / n
    const a = broad(u, v),
      b = mid(u, v),
      c = fine(u, v),
      aggregate = random() - 0.5
    const x = Math.abs(u - 0.5) * 8 + 0.025 * (a - 0.5)
    const tracks = Math.exp(-22 * (x - 1.23) ** 2) + Math.exp(-22 * (x - 2.72) ** 2)
    const patch = 0.51 * a + 0.27 * b + 0.16 * c + 0.06 * aggregate
    const water = wet ? T.MathUtils.smoothstep(patch + 0.08 * tracks, 0.38, 0.68) : 0
    const seam = Math.max(0, 1 - 150 * Math.abs(u - 0.5 + 0.009 * (b - 0.5)))
    const stone = grit && aggregate > 0.451 ? 0.24 : 0
    height[i] =
      (aggregate * 0.32 + c * 0.29 + b * 0.23 + a * 0.31 + stone - seam * 0.44 - tracks * 0.28) *
      (1 - 0.74 * water)
    // R = aggregate albedo, G = perceptual roughness, B = mineral flecks.
    packed[i * 4] =
      126 + aggregate * 57 + (patch - 0.5) * 108 + stone * 153 - seam * 45 - tracks * 11 - water * 37
    packed[i * 4 + 1] =
      255 *
      ((wet ? 0.49 : grit ? 0.91 : 0.81) + aggregate * 0.15 + 0.14 * (b - 0.5) - tracks * 0.16 - water * 0.39)
    packed[i * 4 + 2] = 255 * stone
    packed[i * 4 + 3] = 255
  }
  const roughnessMap = tile(new Uint8Array(packed.buffer), n)
  const normalMap = normals(height, n, grit ? 0.84 : wet ? 0.41 : 0.61)
  const road = new T.MeshStandardMaterial({
    color: wet ? 0x636877 : grit ? 0x827665 : 0x61646a,
    normalMap,
    roughnessMap,
    roughness: 1,
  })
  road.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
    #include <roughnessmap_fragment>
    diffuseColor.rgb*=.18+1.64*texelRoughness.r+texelRoughness.b;
    roughnessFactor=clamp(roughnessFactor,.105,.99);
   `,
    )
  }
  const waves = new Float32Array(256 * 256)
  for (let i = 0; i < waves.length; i++) {
    const u = (i % 256) / 256,
      v = Math.floor(i / 256) / 256
    waves[i] = broad(u, v) + 0.38 * mid(u, 2 * v) + 0.06 * fine(u, v)
  }
  const ripple = normals(waves, 256, 0.83)
  const water = new Water(new T.PlaneGeometry(1600, 1600), {
    textureWidth: 896,
    textureHeight: 512,
    waterNormals: ripple,
    distortionScale: 2.95,
    sunDirection: direction,
    sunColor: night ? 0x5277ac : 0xffe4be,
    waterColor: night ? 0x0b2344 : route === 2 ? 0x146786 : 0x108f99,
    fog: true,
  })
  water.rotation.x = -Math.PI / 2
  water.material.uniforms.size.value = 7.6
  water.material.fragmentShader = water.material.fragmentShader.replace(
    'vec3 outgoingLight = albedo;',
    'vec3 outgoingLight = albedo * vec3(.73, .87, .95) + .14 * waterColor;',
  )
  world.add(water)
  return {
    road,
    water,
    dispose() {
      normalMap.dispose()
      roughnessMap.dispose()
      ripple.dispose()
      water.material.uniforms.mirrorSampler.value.renderTarget?.dispose()
    },
  }
}

// Thin foliage and snow transmit light around the edge facing away from the sun.
export function scatter(mat, snow = false) {
  mat.customProgramCacheKey = () => (snow ? 'snow' : 'needles')
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `
  #include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
    vec3 Ls=directionalLights[0].direction;
    float wrap=pow(max(0.,dot(normalize(vViewPosition),-normalize(Ls+normal*.39))),3.);
    float thin=1.-abs(dot(normal,normalize(vViewPosition)));
    float depthMask=${snow ? 'smoothstep(.36,.8,diffuseColor.r)' : 'smoothstep(.005,.052,diffuseColor.g-diffuseColor.r)'};
    vec3 transmittance=${snow ? 'vec3(.19,.34,.46)' : 'vec3(.078,.16,.028)'};
    reflectedLight.indirectDiffuse+=transmittance*depthMask*(wrap+.11)*(.26+.74*thin)*directionalLights[0].color;
  #endif`,
    )
  }
  return mat
}

// A tier of fir branches, with lower shaded needles and irregular sunlit tips.
// Kept separate from the small roadside grass instances.
export function branches() {
  const pos = [],
    cs = [],
    idx = []
  const layers = [
    [0.5, 0.012, 1.35],
    [0.18, 0.38, 1.18],
    [0.22, 0.2, 0.49],
    [-0.033, 0.58, 1.08],
    [0.028, 0.35, 0.48],
    [-0.19, 0.8, 1.02],
    [-0.15, 0.49, 0.48],
    [-0.365, 0.98, 1.02],
    [-0.4, 0.08, 0.23],
  ]
  const slices = 24
  for (let j = 0; j < layers.length; j++) {
    const [y, r, b] = layers[j]
    for (let k = 0; k < slices; k++) {
      const a = (Math.PI * 2 * k) / slices
      const tooth = (k + j) % 2,
        rand = Math.sin(34 * k + j * 25) * 0.5 + 0.5
      const span = r * (0.69 + 0.23 * tooth + 0.15 * rand)
      const tone = b * (0.78 + 0.27 * rand + 0.11 * tooth)
      pos.push(Math.cos(a) * span, y - r * (tooth * 0.065 + rand * 0.06), Math.sin(a) * span)
      cs.push(tone * 0.96, tone, tone * 0.94)
      if (j) {
        const a = (j - 1) * slices + k,
          b = (j - 1) * slices + ((k + 1) % slices)
        idx.push(a, a + slices, b, a + slices, b + slices, b)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(cs, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
