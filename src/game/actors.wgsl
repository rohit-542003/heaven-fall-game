// Coordinates are in the GLB stage's local space, +Y up, +Z toward the camera.
struct Frame {
  stage: vec4f, // width, height, dragon flag, facing
  viewpoint: vec4f,
  fire: vec4f,
  hide: vec4f,
  sail: vec4f,
  sun: vec4f, // direction and dusk factor
}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<storage, read> joints: array<mat4x4f>;
@group(0) @binding(2) var artSampler: sampler;
@group(0) @binding(3) var art: texture_2d<f32>;
@group(0) @binding(4) var shadowMap: texture_depth_2d;
@group(0) @binding(5) var shadowSampler: sampler_comparison;

struct Skin {
  @location(0) position: vec3f,
  @location(1) bones: vec4u,
  @location(2) weights: vec4f,
}
struct Surface {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) normal: vec3f,
  @location(2) tint: vec4f,
  @location(3) atlas: vec2f,
  @location(4) lightPosition: vec3f,
}
fn skin(v: Skin) -> mat4x4f {
  var m=joints[v.bones.x]*v.weights.x;
  if (v.weights.x<1.) {
    m+=joints[v.bones.y]*v.weights.y+joints[v.bones.z]*v.weights.z+joints[v.bones.w]*v.weights.w;
  }
  return m;
}

fn lightSpace(p: vec3f) -> vec3f {
  let sun=frame.sun.xyz;
  let right=normalize(cross(vec3f(0.,1.,0.),sun));
  let up=cross(sun,right);
  let center=vec3f(frame.stage.xy*.5-vec2f(32.,8.),0.);
  let radius=select(50.,164.,frame.stage.z>.5);
  let d=(p-center)/radius;
  return vec3f(dot(d,right),dot(d,up),.5-.5*dot(d,sun));
}

@vertex fn shadow(v: Skin) -> @builtin(position) vec4f {
  return vec4f(lightSpace((skin(v)*vec4f(v.position,1.)).xyz),1.);
}

@vertex fn model(v: Skin, @location(3) normal: vec3f, @location(4) color: vec3f,
                 @location(5) material: vec4f) -> Surface {
  var out: Surface;
  let m=skin(v);
  let p=(m*vec4f(v.position,1.)).xyz;
  out.local=p;
  out.lightPosition=lightSpace(p);
  // Cofactors preserve normals under non-uniform scaling of wing joints.
  let a=m[0].xyz; let b=m[1].xyz; let c=m[2].xyz;
  let n=cross(b,c)*normal.x+cross(c,a)*normal.y+cross(a,b)*normal.z;
  out.normal=n*inverseSqrt(max(dot(n,n),1e-12));
  out.atlas=material.xy;
  var dye=select(color*12.92,1.055*pow(color,vec3f(1./2.4))-.055,color>=vec3f(.0031308));
  if (material.w>.5) { dye=select(frame.hide.rgb,frame.sail.rgb,material.w>1.5); }
  out.tint=vec4f(dye,material.z);
  let parallax=frame.viewpoint.xy*(p.z-frame.viewpoint.z)*smoothstep(2.,18.,p.y);
  let screen=(p.xy+parallax+vec2f(32.,8.))/frame.stage.xy;
  out.clip=vec4f(screen*2.-1.,(249.-p.z)/499.,1.);
  return out;
}

// Four bilinear comparisons soften the silhouettes cast by claws and horns.
fn visibility(light:vec3f, cosine:f32) -> f32 {
  let uv=light.xy*vec2f(.5,-.5)+.5;
  let z=light.z-.00065-.0017*(1.-abs(cosine));
  let texel=1./vec2f(textureDimensions(shadowMap));
  let a=vec2f(.78,.31)*texel;
  let b=vec2f(-.31,.78)*texel;
  return .25*(textureSampleCompare(shadowMap,shadowSampler,uv+a,z)
             +textureSampleCompare(shadowMap,shadowSampler,uv-a,z)
             +textureSampleCompare(shadowMap,shadowSampler,uv+b,z)
             +textureSampleCompare(shadowMap,shadowSampler,uv-b,z));
}

@fragment fn shade(v:Surface) -> @location(0) vec4f {
  let dragon=frame.stage.z;
  let sun=frame.sun.xyz;
  let dusk=frame.sun.w;
  let tex=textureSample(art,artSampler,v.atlas/vec2f(textureDimensions(art)));
  var n=normalize(v.normal);
  var hide=tex.rgb;
  var scales=0.;
  var membrane=0.;
  // Scale relief and wing veins never contribute to the climber.
  if (dragon>.5) {
    let grain=dot(tex.rgb,vec3f(.28,.57,.15));
    hide=mix(v.tint.rgb,vec3f(dot(v.tint.rgb,vec3f(.3,.6,.1))),.17)*(.21+grain*1.68);
    var rows=v.atlas*vec2f(.118,.179);
    let detail=1.-smoothstep(.34,.83,length(fwidth(rows)));
    rows.x+=fract(floor(rows.y)*.5);
    let cell=fract(rows)-.5;
    let ridge=cell.y-.67*cell.x*cell.x;
    let edge=smoothstep(.09,.27,ridge)-smoothstep(.27,.4,ridge);
    scales=smoothstep(.83,.98,v.tint.a)*detail;
    membrane=dragon*smoothstep(.7,.81,v.tint.a)*(1.-smoothstep(.83,.98,v.tint.a));
    let flute=v.atlas.x*.158+v.atlas.y*.083+.35*sin(v.atlas.y*.28);
    let vein=pow(max(0.,cos(flute*3.)),14.);
    hide*=1.+scales*(.27*edge-.32*smoothstep(.27,.45,ridge));
    hide*=1.+membrane*(.14*sin(flute)-.24*vein);
    let relief=scales*(.38*ridge+.24*edge)+membrane*(.62*sin(flute)+.08*vein);
    let dx=dpdx(v.local); let dy=dpdy(v.local);
    let gx=cross(dy,n); let gy=cross(n,dx);
    let det=dot(dx,gx);
    let gradient=(gx*dpdx(relief)+gy*dpdy(relief))*sign(det)/max(.001,abs(det));
    n=normalize(n-dragon*clamp(gradient,vec3f(-.28),vec3f(.28)));
  }
  let base=mix(v.tint.rgb,mix(tex.rgb,hide,dragon),v.tint.a*tex.a);
  let key=mix(vec3f(1.,.85,.66),vec3f(.61,.81,1.),dusk);
  let ambient=mix(vec3f(.69,.74,.86),vec3f(.38,.51,.76),dusk);
  let facing=dot(n,sun);
  let visible=visibility(v.lightPosition,facing);
  let diffuse=max(facing,0.)*mix(.18,1.,visible);
  let rim=pow(max(0.,1.-abs(n.z)),3.);
  let spec=max(dot(n,normalize(sun+vec3f(0.,0.,1.))),0.);
  var color=base*(ambient*(.78+.21*n.y)+key*.81*diffuse);
  color+=key*(.39*rim*diffuse+.14*pow(spec,22.)*visible);
  if(dragon>.5){
    color+=key*pow(spec,42.)*scales*.26*visible;
    color+=membrane*base*vec3f(.42,.21,.09)*max(0.,-facing);
    color*=mix(.64,1.,smoothstep(-23.,13.,v.local.z));
    color+=ambient*vec3f(.08,.105,.135)*rim*max(n.y,0.);
  }
  let toFire=vec3f(frame.fire.xy-v.local.xy,12.);
  let power=frame.fire.z/(1.+dot(toFire,toFire)*.00082);
  color+=vec3f(1.,.36,.055)*power*(.22+max(dot(n,normalize(toFire)),0.));
  return vec4f(color*(.74+.26*smoothstep(0.,5.,v.local.y)),1.);
}
