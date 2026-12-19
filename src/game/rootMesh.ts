import { BufferGeometry, BufferAttribute, Vector3 } from 'three';
import { rootsFor, type Strand } from './roots';
import { CONFIG } from './config';
import type { Rock } from './types';

function ring(sides:number) {
  return Array.from({length:sides+1},(_,s)=>{
    const angle=s/sides*Math.PI*2;
    return {angle,u:Math.cos(angle),v:Math.sin(angle)};
  });
}
const trunk=ring(12), branch=ring(5), twig=ring(3);
const ringFor=({main,knots}:Strand)=>main ? trunk : knots[0].radius<.7 ? twig : branch;
const patchCount=(phase:number)=>2+Math.floor((1+Math.sin(phase*7))*1.45);
const leafCount=(seed:number)=>4+Math.floor(1.45*(1+Math.cos(seed*3)));

// Batch the trunks, finer rootlets and folded leaves into one draw per island.
export function rootMesh(rock:Rock) {
  const roots=rootsFor(rock);
  let vertices=0, triangles=0;
  for(const root of roots) {
    const {knots,main,phase}=root;
    const sides=ringFor(root).length-1;
    vertices+=knots.length*(sides+1);
    triangles+=2*sides*(knots.length-1);
    if(main) for(let k=0,n=patchCount(phase);k<n;k++) {
      const leaves=leafCount(phase+k*4.72);
      vertices+=18*leaves;
      triangles+=20*leaves;
    }
  }
  const xyz=new Float32Array(vertices*3), normal=new Float32Array(vertices*3);
  const detail=new Float32Array(vertices*4), widths=new Float32Array(vertices), offsets=new Float32Array(vertices);
  const indices=vertices>65535 ? new Uint32Array(triangles*3) : new Uint16Array(triangles*3);
  let pos=0, cursor=0;
  function quad(a:number,b:number,c:number,d:number,e:number,f:number) {
    indices[cursor++]=a; indices[cursor++]=b; indices[cursor++]=c;
    indices[cursor++]=d; indices[cursor++]=e; indices[cursor++]=f;
  }
  function vertex(x:number,y:number,z:number,r:number,offset:number,nx:number,ny:number,nz:number,
    phase:number,length:number,u:number,v:number) {
    xyz[pos*3]=x; xyz[pos*3+1]=y; xyz[pos*3+2]=z;
    normal[pos*3]=nx; normal[pos*3+1]=ny; normal[pos*3+2]=nz;
    widths[pos]=r; offsets[pos]=offset;
    detail[pos*4]=phase; detail[pos*4+1]=length; detail[pos*4+2]=u; detail[pos*4+3]=v;
    pos++;
  }
  const tangent=new Vector3(), across=new Vector3(), front=new Vector3();
  for(const root of roots) {
    const {knots,phase,length,main,offset}=root;
    const circle=ringFor(root);
    const sides=circle.length-1;
    for(let i=0;i<knots.length;i++) {
      const {x,y,z,radius}=knots[i];
      const a=knots[Math.max(0,i-1)], b=knots[Math.min(knots.length-1,i+1)];
      tangent.set(b.x-a.x,a.y-b.y,b.z-a.z);
      const taper=(a.radius-b.radius)/Math.max(.01,tangent.length());
      tangent.normalize();
      across.set(-tangent.y,tangent.x,0).normalize();
      front.crossVectors(tangent,across);
      for(let s=0;s<=sides;s++) {
        const {angle,u,v}=circle[s];
        const dx=u*across.x+v*front.x, dy=u*across.y+v*front.y, dz=v*front.z;
        const index=pos;
        const flute=3*angle+2*Math.sin(y*.067+phase);
        const r=radius*(1+.12*Math.cos(flute)+.05*Math.cos(5*angle-y*.15));
        vertex(x+r*dx,-y+r*dy,z+r*dz,
          radius,offset,dx+tangent.x*taper,dy+tangent.y*taper,dz+tangent.z*taper,phase,length,angle,main ? 0 : -i/(knots.length-1));
        if(i && s) quad(index-sides-2,index-1,index,index-sides-2,index,index-sides-1);
      }
    }
    if(!main) continue;
    // Epiphytes grow in patches at damp forks. Each blade has a curved
    // midrib, folded edges and a drooping tip.
    const patches=patchCount(phase);
    for(let k=0;k<patches;k++) {
      const seed=phase+k*4.72;
      const i=Math.floor((knots.length-1)*(.13+k*.105+.035*Math.cos(seed)));
      const {x,y,z,radius}=knots[i];
      const dir=Math.sin(seed)>0 ? 1 : -1;
      const count=leafCount(seed);
      for(let leaf=0;leaf<count;leaf++) {
        const phi=seed+leaf*2.4;
        const side=leaf%3===0 ? -dir : dir;
        const size=Math.min(12,radius*(1.95+.8*Math.sin(phi)));
        const bend=.25+leaf/count+.24*Math.cos(phi);
        const start=pos;
        for(let row=0;row<=5;row++) {
          const t=row/5, arch=Math.sin(t*Math.PI);
          for(let edge=-1;edge<=1;edge++) {
            const w=edge*arch*(.135+.035*Math.sin(phi));
            vertex(x+side*size*(t*(1.12-.41*bend)+w*bend),
              -y+size*(arch*.28-t*t*bend+w)-leaf*.53,
              z+radius*.92+size*(t*.26+arch*.15-Math.abs(w)*.65),
              -1,offset,side*(t-.3)*.6,edge*.56+.36,1,phase,length,t,1.5+edge*.45);
          }
          if(row) for(let j=0;j<2;j++) {
            const a=start+(row-1)*3+j;
            quad(a,a+1,a+3,a+1,a+4,a+3);
          }
        }
      }
    }
  }
  const mesh=new BufferGeometry();
  mesh.setAttribute('anchorY',new BufferAttribute(offsets,1));
  mesh.setAttribute('position',new BufferAttribute(xyz,3));
  mesh.setAttribute('normal',new BufferAttribute(normal,3));
  mesh.setAttribute('detail',new BufferAttribute(detail,4));
  mesh.setAttribute('radius',new BufferAttribute(widths,1));
  mesh.setIndex(new BufferAttribute(indices,1));
  return mesh;
}

export const rootVertex=`
  attribute vec4 detail;
  attribute float radius;
  attribute float anchorY;
  uniform vec3 rootSwing;
  uniform float stormWind;
  varying float coverage;
  varying vec3 n;
  varying vec4 bark;
  varying vec3 local;
  void main(){
    vec3 p=position;
    local=position;
    // Widen subpixel fibers and reduce their opacity to avoid broken tips.
    coverage=1.;
    if(radius>=0.){
      float limit=.71/pixels;
      p+=normal*max(0.,limit-radius);
      coverage=min(1.,radius/limit);
    }
    float t=max(0.,(-p.y-4.)/detail.y);
    float wind=clock*1.3+detail.x-t*2.;
    // Match rootBend and rootDrift before applying the player's swing.
    float bend=stormWind*${CONFIG.rootWindBend}*(.4+.6*t);
    p.x+=t*detail.y*(bend+t*.04*sin(wind));
    p.y+=t*detail.y*(1.-sqrt(1.-bend*bend));
    p.z+=t*t*detail.y*.016*cos(wind*.81);
    // Only free ends flutter independently. The catchable stem and all
    // branch junctions stay locked to the same motion as the handhold.
    if(detail.w<0.) p.x+=detail.w*detail.w*1.2*sin(wind*1.7+position.z*.65);
    if(radius<0.) p.y+=detail.z*detail.z*.68*sin(wind*2.4+position.x*.18);
    n=normal;
    if(abs(detail.x-rootSwing.x)<.00001){
      float c=cos(rootSwing.z), s=sin(rootSwing.z);
      mat2 rotation=mat2(c,s,-s,c);
      vec2 pivot=vec2(rootSwing.y,-4.);
      p.xy=pivot+rotation*(p.xy-pivot);
      n.xy=rotation*n.xy;
    }
    bark=vec4(detail.z,detail.w,t,detail.x);
    p.y-=anchorY;
    gl_Position=projectCliff(p);
  }
`;

export const rootFragment=`
  varying float coverage;
  varying vec3 n;
  varying vec4 bark;
  varying vec3 local;

  float hash(vec2 p){
    vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
  float noiseAt(vec2 p){
    vec2 cell=floor(p), u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(hash(cell),hash(cell+vec2(1,0)),u.x),
               mix(hash(cell+vec2(0,1)),hash(cell+1.),u.x),u.y);
  }
  void main(){
    if(coverage<.025) discard;
    vec3 norm=normalize(n);
    vec3 sun=normalize(vec3(-.74,.69,.48));
    vec3 key=mix(vec3(1.,.89,.65),vec3(.47,.62,.94),dusk);
    vec3 sky=mix(vec3(.61,.68,.77),vec3(.28,.37,.55),dusk);
    float diffuse=dot(norm,sun);
    float fleck=noiseAt(local.xy*1.7);
    float mottling=noiseAt(local.xy*.26+bark.w);
    float visible=1.-smoothstep(.12,.65,fwidth(bark.x));
    vec3 color;
    if(bark.y>.5) {
      float edge=abs(bark.y-1.5)*2.22;
      float rib=1.-smoothstep(0.,.13,edge);
      float veins=pow(max(0.,cos((bark.x-.17*edge)*34.)),9.);
      vec3 leaf=mix(vec3(.085,.185,.056),vec3(.43,.57,.135),
                    .48*bark.x+.26*mottling+.26*fleck);
      leaf*=.84+.31*rib+.12*veins+.19*edge;
      color=leaf*(sky+key*(max(0.,diffuse)+.43*max(0.,-diffuse)));
    } else {
      // Grain follows the circumference and bends around knots. Sample
      // in rest space so texture detail moves with the swinging wood.
      float angle=bark.x+.32*sin(local.y*.093+bark.w)+mottling*.24;
      vec2 fiber=vec2(7.*cos(angle),local.y*.09+bark.w);
      float grain=noiseAt(fiber)*.68+noiseAt(fiber*2.6)*.32;
      float groove=visible*smoothstep(.55,.82,grain);
      float moss=1.-smoothstep(.12,.41,bark.z+.22*(mottling-.5)+.12*(fleck-.5));
      vec3 wood=mix(vec3(.205,.125,.087),vec3(.52,.374,.22),
                    .36*mottling+.44*grain+.2*fleck);
      vec3 base=mix(wood,mix(vec3(.115,.16,.063),vec3(.37,.41,.135),fleck),moss);
      base*=1.-.57*groove;
      norm=normalize(norm+vec3(norm.z,0.,-norm.x)*(grain-.5)*1.8*visible);
      float rim=pow(1.-abs(norm.z),3.);
      float spec=pow(max(0.,dot(norm,normalize(sun+vec3(0,0,1)))),19.);
      float occlusion=mix(.55,1.,smoothstep(.06,.32,bark.z));
      color=base*(sky+key*max(0.,dot(norm,sun))*.89)*occlusion;
      color+=key*(rim*.16+spec*.08)*(1.-groove)*max(0.,diffuse);
    }
    gl_FragColor=vec4(color,opacity*coverage);
  }
`;
