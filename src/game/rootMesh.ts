import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { rootsFor } from './roots';
import { CONFIG } from './config';
import type { Rock } from './types';

// Batch the trunks, finer rootlets and folded leaves into one draw per island.
export function rootMesh(rock:Rock) {
  const xyz:number[]=[], normal:number[]=[], detail:number[]=[], indices:number[]=[], widths:number[]=[];
  const tangent=new Vector3(), across=new Vector3(), front=new Vector3();
  const offsets:number[]=[];
  for(const {knots,phase,length,main,offset} of rootsFor(rock)) {
    const sides=main ? 12 : knots[0].radius<.7 ? 3 : 5;
    for(let i=0;i<knots.length;i++) {
      const {x,y,z,radius}=knots[i];
      const a=knots[Math.max(0,i-1)], b=knots[Math.min(knots.length-1,i+1)];
      tangent.set(b.x-a.x,a.y-b.y,b.z-a.z);
      const taper=(a.radius-b.radius)/Math.max(.01,tangent.length());
      tangent.normalize();
      across.set(-tangent.y,tangent.x,0).normalize();
      front.crossVectors(tangent,across);
      for(let s=0;s<=sides;s++) {
        const angle=s/sides*Math.PI*2;
        const u=Math.cos(angle), v=Math.sin(angle);
        const dx=u*across.x+v*front.x, dy=u*across.y+v*front.y, dz=v*front.z;
        const index=xyz.length/3;
        const flute=3*angle+2*Math.sin(y*.067+phase);
        const r=radius*(1+.12*Math.cos(flute)+.05*Math.cos(5*angle-y*.15));
        xyz.push(x+r*dx,-y+r*dy,z+r*dz);
        widths.push(radius);
        offsets.push(offset);
        normal.push(dx+tangent.x*taper,dy+tangent.y*taper,dz+tangent.z*taper);
        detail.push(phase,length,angle,main ? 0 : -i/(knots.length-1));
        if(i && s) indices.push(index-sides-2,index-1,index,index-sides-2,index,index-sides-1);
      }
    }
    if(!main) continue;
    // Epiphytes grow in patches at damp forks. Each blade has a curved
    // midrib, folded edges and a drooping tip.
    const patches=2+Math.floor((1+Math.sin(phase*7))*1.45);
    for(let k=0;k<patches;k++) {
      const seed=phase+k*4.72;
      const i=Math.floor((knots.length-1)*(.13+k*.105+.035*Math.cos(seed)));
      const {x,y,z,radius}=knots[i];
      const dir=Math.sin(seed)>0 ? 1 : -1;
      const count=4+Math.floor(1.45*(1+Math.cos(seed*3)));
      for(let leaf=0;leaf<count;leaf++) {
        const phi=seed+leaf*2.4;
        const side=leaf%3===0 ? -dir : dir;
        const size=Math.min(12,radius*(1.95+.8*Math.sin(phi)));
        const bend=.25+leaf/count+.24*Math.cos(phi);
        const start=xyz.length/3;
        for(let row=0;row<=5;row++) {
          const t=row/5, arch=Math.sin(t*Math.PI);
          for(let edge=-1;edge<=1;edge++) {
            const w=edge*arch*(.135+.035*Math.sin(phi));
            xyz.push(x+side*size*(t*(1.12-.41*bend)+w*bend),
              -y+size*(arch*.28-t*t*bend+w)-leaf*.53,
              z+radius*.92+size*(t*.26+arch*.15-Math.abs(w)*.65));
            widths.push(-1);
            offsets.push(offset);
            normal.push(side*(t-.3)*.6,edge*.56+.36,1);
            detail.push(phase,length,t,1.5+edge*.45);
          }
          if(row) for(let j=0;j<2;j++) {
            const a=start+(row-1)*3+j;
            indices.push(a,a+1,a+3,a+1,a+4,a+3);
          }
        }
      }
    }
  }
  const mesh=new BufferGeometry();
  mesh.setAttribute('anchorY',new Float32BufferAttribute(offsets,1));
  mesh.setAttribute('position',new Float32BufferAttribute(xyz,3));
  mesh.setAttribute('normal',new Float32BufferAttribute(normal,3));
  mesh.setAttribute('detail',new Float32BufferAttribute(detail,4));
  mesh.setAttribute('radius',new Float32BufferAttribute(widths,1));
  mesh.setIndex(indices);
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
