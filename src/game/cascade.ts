import { BufferGeometry, Float32BufferAttribute } from 'three';
import { island, mountain } from './waterfall';
import { cliffProfile, type Crop } from './cliffMesh';
import type { Rock } from './types';
import { flowNoise } from './flowNoise';

// The sheet curves out from the rock at each drop. The second spill
// separates into strands, then a plume that drifts below the island.
export function cascadeMesh(crop:Crop, rock?:Rock) {
  const path=rock?island:mountain;
  const cliff=cliffProfile(crop,rock);
  const scale=cliff.width/crop.width;
  const start=path[0][1], end=path[path.length-1][1];
  const cols=16;
  const xyz:number[]=[], uv:number[]=[], indices:number[]=[], channel:number[]=[];
  for (let j=1;j<path.length;j++) {
    const a=path[j-1], b=path[j];
    const steps=Math.max(2,Math.ceil((b[1]-a[1])/10));
    for (let i=j===1?0:1;i<=steps;i++) {
      const f=i/steps;
      const mid=a[0]+(b[0]-a[0])*f;
      const sy=a[1]+(b[1]-a[1])*f;
      const radius=a[2]+(b[2]-a[2])*f;
      const t=(sy-start)/(end-start);
      const bow=Math.sin(Math.PI*Math.min(1,t*3.5))+.7*Math.sin(Math.PI*t);
      for(let k=0;k<=cols;k++) {
        const u=2*k/cols-1;
        const [x,y,z]=cliff.point((mid+radius*u-crop.x)/crop.width,(sy-crop.y)/crop.height);
        const n=xyz.length/3;
        xyz.push(x,y,Math.max(z,-cliff.depth*.21)+scale*(4+bow*14+Math.cos(u*4)*2+t*t*32));
        uv.push(u,t);
        channel.push(mid+radius*u,sy);
        if(n>cols && k) indices.push(n-cols-2,n-1,n-cols-1,n-1,n,n-cols-1);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geo.setAttribute('channel',new Float32BufferAttribute(channel,2));
  geo.setIndex(indices);
  return geo;
}

// Emit ballistic spray and softer, longer-lived mist at each shelf.
export function sprayMesh(crop:Crop, rock?: Rock) {
  const path=rock?island:mountain;
  const cliff=cliffProfile(crop,rock);
  const xyz:number[]=[], seeds:number[]=[];
  for(let i=0;i<210;i++) {
    const mist=i%4===0;
    const node=i%3===0 ? path[path.length-2] : path[rock?3:4];
    const [x,y,z]=cliff.point((node[0]-crop.x)/crop.width,(node[1]-crop.y)/crop.height);
    xyz.push(x,y,Math.max(z,-cliff.depth*.21)+cliff.width*.048);
    seeds.push((i*.618034)%1,Math.sin(i*14.458),mist?1:0);
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3));
  geo.setAttribute('seed',new Float32BufferAttribute(seeds,3));
  return geo;
}

export const waterVertex=`
  attribute vec2 channel;
  varying vec2 bed;
  varying vec2 stream;
  void main(){
    stream=uv;
    bed=channel;
    vec3 p=position;
    float wave=sin(uv.y*28.-clock*7.+uv.x*3.);
    p.x+=unit*(wave+uv.y*uv.y*(8.*sin(clock*1.9)+5.*wave));
    p.z+=unit*(2.*wave+sin(uv.x*15.+uv.y*9.-clock*3.));
    gl_Position=projectCliff(p);
  }`;

// Split the fall at the shelf to restart gravitational acceleration.
// Bend the cliff texture under the stream, keeping samples inside its tile.
export const waterFragment=flowNoise+`
  uniform sampler2D atlas;
  uniform vec4 bounds;
  uniform float shelf;
  varying vec2 bed;
  varying vec2 stream;
  void main(){
    float u=stream.x, t=stream.y;
    float first = sqrt(min(t,shelf)+.012);
    float second = sqrt(max(0.,t-shelf)+.012);
    float travel = (first+second)*9.-clock*9.5;
    float impact = 1.-smoothstep(.0,.068,abs(t-shelf));
    float drift = flow(vec2(2.*u,travel*.58))-.5;
    float crossFlow = u + drift*(.095+.40*t+.21*impact);
    vec2 q = vec2(crossFlow*7., travel);
    float ribbon = flow(q*vec2(1.4,.68));
    float fine = flow(q*vec2(3.6,2.)+ribbon*1.3);
    float resolution = 1.-smoothstep(.28,1.,fwidth(crossFlow)*10.);
    fine = mix(.5,fine,resolution);
    float churn = flow(vec2(12.*u,t*95.-clock*16.)+ribbon);
    float foam = smoothstep(.37,.91,.53*ribbon+.27*fine+.2*churn+impact*.39);
    vec2 slope = vec2(ribbon-.5+.62*(fine-.5),drift+.18*(churn-.5));
    vec2 refracted = clamp(bed+slope*10.,bounds.xy+1.,bounds.zw-1.);
    vec4 rock = texture2D(atlas,refracted/vec2(textureSize(atlas,0)));
    vec3 n = normalize(vec3(1.8*slope,1.));
    float fresnel = .045+.95*pow(1.-n.z,2.);
    float glint = pow(max(dot(n,normalize(vec3(-.4,.38,.87))),0.),38.);
    vec3 depth = mix(vec3(.24,.53,.65),rock.rgb,rock.a*.42);
    vec3 water = mix(depth,vec3(.61,.88,.99),fresnel+.26);
    water = mix(water,vec3(.94,.99,1.),foam*.92);
    water += vec3(1.,.91,.71)*glint*.54;
    float density = (1.-smoothstep(.36,1.,abs(crossFlow)))*smoothstep(0.,.032,t);
    density *= (1.-smoothstep(.51,1.,t))*(1.-smoothstep(.82,1.,abs(u)));
    density *= mix(.35,.99,foam)*(1.-smoothstep(.42,.92,t)*(1.-ribbon));
    gl_FragColor=vec4(water*mix(vec3(1.),vec3(.54,.72,.96),dusk),opacity*density);
  }`;

export const sprayVertex=`
  attribute vec3 seed;
  varying vec2 spray;
  varying vec2 motion;
  void main(){
    float mist=seed.z;
    float age=fract(clock*mix(1.68,.63,mist)*(.86+.26*abs(seed.y))+seed.x);
    float dx=seed.y*age*mix(44.,80.,mist);
    float dy=mix(age*(24.+18.*abs(seed.y))-152.*age*age,-age*45.,mist);
    vec3 p=position+unit*vec3(dx+seed.y*8.-age*age*17.,dy,age*28.+sin(seed.x*38.)*9.);
    gl_Position=projectCliff(p);
    gl_PointSize=clamp(unit*pixels*mix(2.1+seed.x*2.8,47.+125.*age,mist),1.,96.);
    spray=vec2(mist,sin(age*3.14159)*mix(.91,.12,mist));
    motion=vec2(seed.y,age);
  }`;

export const sprayFragment=flowNoise+`
  varying vec2 spray;
  varying vec2 motion;
  void main(){
    vec2 p=gl_PointCoord-.5;
    float swirl=1.;
    if(spray.x>.5){
      swirl=.44+flow(4.*p+motion*8.);
    } else {
      p.x=(p.x-p.y*motion.x*.24)*(1.+motion.y*1.7);
    }
    float fade=1.-smoothstep(.02,.5,length(p));
    gl_FragColor=vec4(mix(vec3(.93,1.,1.),vec3(.55,.72,.93),dusk),opacity*spray.y*fade*fade*swirl);
  }`;
