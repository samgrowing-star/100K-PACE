import * as T from 'three'

// One pass over the 3D frame only. All reconstructed positions are in view space.
const vertexShader = `varying vec2 st;
void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`
const fragmentShader = `
#include <packing>
varying vec2 st;
uniform sampler2D frameMap, zMap, sunMap;
uniform vec2 pixel, lens, clipRange;
uniform mat4 toShadow;
uniform vec3 bike, axis, upright, sunVector, lamp, beam;
uniform float shutter, dusk, night;

float depthAt(vec2 q){
 float z=texture2D(zMap,q).x;
 return clipRange.x*clipRange.y/(clipRange.y+z*(clipRange.x-clipRange.y));
}
vec3 viewPoint(vec2 q,float d){return vec3((q*2.-1.)/lens,-1.)*d;}
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}

// Spiral horizon samples: ignore the back of silhouettes and distant sky.
float ambient(vec3 p,vec3 n,float jitter){
 if(p.z < -42.)return 1.;
 float radius=min(.56,.17-.019*p.z);
 float r=clamp(radius*lens.y*.5/(-p.z),pixel.y*2.,.085);
 float occ=0.;
 vec2 v=vec2(cos(jitter*6.283),sin(jitter*6.283));
 for(int i=0;i<12;i++){
   vec2 uv=st+v*vec2(pixel.x/pixel.y,1.)*r*((float(i)+1.)/12.);
   vec3 delta=viewPoint(uv,depthAt(uv))-p;
   float span=length(delta);
   occ+=max(0.,dot(n,delta)/(span+.001)-.09)*(1.-smoothstep(.0,radius,span));
   v=mat2(-.7374,.6755,-.6755,-.7374)*v;
 }
 return max(.53,1.-occ*.18*(1.-smoothstep(25.,42.,-p.z)));
}

// Analytic shutter translation, reprojected using the measured road tangent.
// No history buffer: camera cuts, pauses and draft restores cannot smear frames.
vec3 motion(vec3 p,vec3 original){
 if(shutter<.0001)return original;
 vec3 local=p-bike;
 float trail=dot(local,axis);
 float h=dot(local,upright);
 float side=abs(dot(local,cross(axis,upright)));
 float width=mix(.065,.32,smoothstep(.025,.15,h));
 float outside=max(max(side-width,abs(trail)-.87),max(-h-.006,h-1.78));
 float protect=smoothstep(.0,.085,outside);
 vec3 next=p-axis*shutter;
 vec2 delta=((next.xy/max(.01,-next.z))*lens*.5+.5-st)*protect;
 delta*=min(1.,.032/max(.00001,length(delta)));
 if(length(delta)<pixel.x*.65)return original;
 vec3 sum=original*2.;float weight=2.;
 for(int i=-5;i<=5;i++){
   if(i==0)continue;
   vec2 uv=st+delta*(float(i)/10.);
   float w=1.-smoothstep(.025,.145,abs(depthAt(uv)+p.z)/max(.1,-p.z));
   sum+=texture2D(frameMap,uv).rgb*w;weight+=w;
 }
 return sum/weight;
}

// Integrate scattered light only along the visible portion of each camera ray.
vec3 shafts(vec3 p,float jitter){
 vec3 ray=normalize(p);float lit=0.;
 if(night>.5){
  float span=min(length(p),length(lamp)+13.);
  for(int j=0;j<20;j++){
   vec3 q=ray*span*((float(j)+jitter)/20.)-lamp;
   float t=dot(q,beam);
   float width=.053+max(t,0.)*.205;
   float r=length(q-t*beam)/width;
   lit+=(1.-smoothstep(.28,1.,r))*step(.0,t)*(1.-smoothstep(2.,12.,t));
  }
  return vec3(.94,.81,.57)*lit*span*.0025;
 }
 float span=min(length(p),29.);
 vec3 start=(toShadow*vec4(0.,0.,0.,1.)).xyz;
 vec3 stepRay=(toShadow*vec4(ray*span,0.)).xyz;
 for(int j=0;j<12;j++){
   vec3 uv=start+stepRay*((float(j)+jitter)/12.);
   float z=unpackRGBAToDepth(texture2D(sunMap,uv.xy));
   float edge=max(abs(uv.x-.5),abs(uv.y-.5));
   lit+=mix(step(uv.z-.0002,z),.65,smoothstep(.44,.5,edge));
 }
 float alignment=max(0.,dot(ray,sunVector));
 return mix(vec3(1.,.91,.75),vec3(1.,.56,.24),dusk)*span*lit*(.000026+.00032*pow(alignment,5.));
}
void main(){
 float depth=depthAt(st);
 vec3 p=viewPoint(st,depth);
 vec3 N=cross(dFdx(p),dFdy(p));
 N*=inversesqrt(max(1.e-20,dot(N,N)));
 float jitter=hash(gl_FragCoord.xy);
 vec3 rgb=motion(p,texture2D(frameMap,st).rgb);
 rgb=rgb*ambient(p,N,jitter)+shafts(p,jitter);
 // Luminance-preserving shoulder, cool shadows, amber highlights.
 float luma=dot(rgb,vec3(.2126,.7152,.0722));
 rgb=mix(vec3(luma),rgb,1.055);
 rgb*=mix(vec3(.927,1.004,1.074),vec3(1.054,1.018,.971),smoothstep(.02,.57,luma));
 rgb*=mix(1.04,1.26,night);
 rgb=max(vec3(0.),rgb);
 vec3 high=max(rgb-.57,vec3(0.));
 rgb=min(rgb,vec3(.57))+.43*high/(high+.43);
 rgb*=1.-.16*pow(length(st-.5)*1.414,2.);
 gl_FragColor=vec4(rgb,1.);
 #include <colorspace_fragment>
}`

export function optics(gl, world, cam, sun, headlamp, style) {
  const night = style === 4
  const target = new T.WebGLRenderTarget(1, 1, {
    type:
      gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float')
        ? T.HalfFloatType
        : T.UnsignedByteType,
    samples: Math.min(2, gl.capabilities.maxSamples),
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const uniform = (value) => ({ value }),
    vector = () => uniform(new T.Vector3())
  const u = {
    frameMap: uniform(target.texture),
    zMap: uniform(target.depthTexture),
    sunMap: uniform(null),
    lens: uniform(new T.Vector2()),
    pixel: uniform(new T.Vector2()),
    clipRange: uniform(new T.Vector2()),
    toShadow: uniform(new T.Matrix4()),
    axis: vector(),
    upright: vector(),
    bike: vector(),
    lamp: vector(),
    beam: vector(),
    sunVector: vector(),
    night: uniform(+night),
    dusk: uniform(+(style === 1 || style === 3)),
    shutter: uniform(0),
  }
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, depthTest: false, depthWrite: false }),
  )
  quad.frustumCulled = false
  const screen = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const size = new T.Vector2()
  return {
    draw(rider, velocity, blur) {
      gl.getDrawingBufferSize(size)
      target.setSize(size.x, size.y)
      gl.setRenderTarget(target)
      gl.render(world, cam)
      gl.setRenderTarget(null)
      const view = cam.matrixWorldInverse
      u.pixel.value.set(1 / size.x, 1 / size.y)
      u.lens.value.set(cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5])
      u.clipRange.value.set(cam.near, cam.far)
      u.axis.value.set(0, 0, -1).applyQuaternion(rider.quaternion).transformDirection(view)
      u.upright.value.set(0, 1, 0).applyQuaternion(rider.quaternion).transformDirection(view)
      u.bike.value.copy(rider.position).applyMatrix4(view)
      u.lamp.value.copy(headlamp.position).applyMatrix4(view)
      u.beam.value.subVectors(headlamp.target.position, headlamp.position).transformDirection(view)
      u.sunVector.value.subVectors(sun.position, sun.target.position).transformDirection(view)
      u.toShadow.value.multiplyMatrices(sun.shadow.matrix, cam.matrixWorld)
      u.sunMap.value = sun.shadow.map.texture
      u.shutter.value =
        [0, 0.015, 0.031][blur] * Math.max(0, velocity) * T.MathUtils.smoothstep(velocity, 3.2, 10)
      gl.render(quad, screen)
    },
    dispose() {
      target.dispose()
      quad.material.dispose()
      quad.geometry.dispose()
    },
  }
}
