import * as T from 'three'
import { axles } from './gear.js'
// Persistent world-space trajectories. The bike can turn away from its wake.
export function spray(world, route, night) {
  const wet = route === 3,
    gritty = route === 4 || route === 2
  const count = 332,
    slots = Array.from({ length: count }, () => ({ life: 0, v: new T.Vector3(), p: new T.Vector3() }))
  const g = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
  const spec = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position', pos)
  g.setAttribute('detail', spec)
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      scale: { value: 1 },
      dust: {
        value: new T.Color(wet ? 0xaddaff : gritty ? 0xe3bf92 : 0xcac6ae).multiplyScalar(night ? 0.62 : 1.15),
      },
    },
    vertexShader: `attribute vec3 detail; uniform float scale; varying vec2 look;
 void main(){
  look=detail.yz;vec4 v=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*v;
  gl_PointSize=clamp(scale*detail.x/max(.15,-v.z),1.,96.);
 }`,
    fragmentShader: `uniform vec3 dust;varying vec2 look;
 void main(){
  vec2 d=gl_PointCoord*2.-1.;
  float r=dot(d,d);
  if(look.y<.5){
    float w=sin(d.x*9.+sin(13.*d.y))*sin(11.*d.y)+.38*sin(d.x*27.+d.y*14.);
    r*=1.+w*.22;
  }
  float mask=look.y>.5?1.-smoothstep(.18,1.,r):pow(max(0.,1.-r),2.);
  gl_FragColor=vec4(dust*mix(1.,.72,look.y),mask*look.x);
  #include <colorspace_fragment>
 }`,
  })
  const points = new T.Points(g, mat)
  points.frustumCulled = false
  world.add(points)
  let cursor = 0,
    credit = 0
  const rand = Math.random
  return {
    reset() {
      for (const s of slots) s.life = 0
      credit = 0
    },
    update(rider, speed, dt, height) {
      const intensity = T.MathUtils.smoothstep(speed, 1.6, 9.3)
      credit += dt * (wet ? 611 : gritty ? 455 : 201) * intensity
      while (credit >= 1) {
        credit--
        const s = slots[cursor++ % count],
          front = rand() < 0.17
        s.solid = wet ? rand() < 0.89 : rand() < 0.39
        s.p
          .set((rand() - 0.5) * 0.045, 0.019, axles[front ? 0 : 1] + 0.043)
          .applyQuaternion(rider.quaternion)
          .add(rider.position)
        s.floor = s.p.y - 0.022
        s.v
          .set(
            (rand() - 0.5) * (wet ? 1.83 : 1.52),
            (0.43 + rand() * (wet ? 2.12 : 1.71)) * Math.sqrt(intensity),
            0.24 + rand() * 1.35,
          )
          .applyQuaternion(rider.quaternion)
        s.life = s.max = 0.18 + rand() * (s.solid ? 0.22 : 0.32)
        s.width = s.solid ? 0.004 + rand() * 0.009 : wet ? 0.039 + rand() * 0.036 : 0.072 + rand() * 0.085
        s.alpha = s.solid ? 0.76 : wet ? 0.048 : gritty ? 0.046 : 0.029
      }
      let i = 0
      for (const s of slots) {
        if (s.life <= 0) continue
        const step = s.life === s.max ? dt * rand() : dt
        s.life -= step
        s.v.y -= (s.solid ? 9.81 : 1.6) * step
        s.p.addScaledVector(s.v, step)
        if (s.p.y < s.floor || s.life <= 0) {
          s.life = 0
          continue
        }
        const f = s.life / s.max
        pos.setXYZ(i, s.p.x, s.p.y, s.p.z)
        spec.setXYZ(i++, s.width * (s.solid ? 1 : 1 + 2.1 * (1 - f)), s.alpha * f, Number(s.solid))
      }
      g.setDrawRange(0, i)
      mat.uniforms.scale.value = height
      pos.needsUpdate = spec.needsUpdate = true
      points.visible = rider.visible && i > 0
    },
  }
}
