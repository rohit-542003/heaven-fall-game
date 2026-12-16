import type { ActorPose, Section } from './actorMesh';
import { breath, burstEnd, dragonTraits, sleepBreath, smoothStep } from './dragons';
import type { Rock } from './types';

// Pigments multiply the texture detail on the hide and the two wing membranes.
const hides = [0xcd4637,0x338e73,0x5991ce,0xc58543,0x9354ac,0x575872,0x829446,0x487a92];
const sails = [0xf3764f,0x57cfb3,0xa6cfea,0xffc669,0xc68cdd,0x8e96a7,0xc2d474,0xf9a366];
export function dragonColors(variant:number) {
  const {palette}=dragonTraits(variant);
  return {hide:hides[palette],sail:sails[palette]};
}
const ivory=0xe6c193;
type Fire = ReturnType<typeof breath>;

function skull(m:ActorPose, fire:Fire, hide:number, traits:ReturnType<typeof dragonTraits>, open:number) {
  const start = m.cursor;
  // Closed snout sits on the ledge. Both halves hinge around the cheek.
  const lift = open * 5;
  m.tube(hide,[
    [-33,4,0,4,6,466,168,-8],[-24,5,0,9.5,10,502,185,-19],
    [-17,5+lift*.15,0,10,10.2,520,190,-20],[-11,5+lift*.47,0,7.9,8,540,201,-15],
    [-6,4+lift*.75,0,5.4,6,556,211,-13],[2,3.6+lift,0,4.25,5,577,219,-10],
    [6,3.4+lift,0,3.6,4.5,589,222,-7],[7.5,3+lift,0,0,0],
  ]);
  const lower = -2.6-open*8;
  m.tube(hide,[
    [-23,1,0,4.6,8,512,209,-10],[-16,-1,0,4,7,531,217,-10],
    [-8,lower*.6,0,3,5.4,554,225,-8],[3,lower,0,2.2,3.7,580,231,-5],
    [5,lower,0,.1,.1],
  ]);
  // GLB joint order stays stable through sleep, wake and variant changes.
  if (open>.05 || m.hide) {
    const mouth=m.cursor;
    m.tube(0x711d15,[[-17,0,0,4.5,5],[-9,lower*.36,0,open*6,4],[-3,lower*.58,0,open*2.1,2.7]]);
    for (let i=0;i<7;i++) {
      const x=-9+2.1*i;
      const y=(i/6)*lift-1;
      m.tube(ivory,[[x,y+1,4,1,.7],[x-.6,y-(i%3===0?3:1.6)*open,4,0,0]]);
      m.tube(ivory,[[x,lower*(.56+i*.07)+1,3,.7,.6],[x-.48,lower*(.56+i*.07)+1+open*2.4,3,0,0]]);
    }
    if(open<=.05) m.hide?.(mouth);
  }
  const [sweep,rise] = [[24,10],[10,20],[18,16],[8,6]][traits.crown];
  for (const s of [-1,1]) {
    const len=traits.length;
    const y=7+lift*.42;
    // Overhanging brow, cheek plates and a recessed socket. Both sides
    // travel with the jaw when the dragon looks over its shoulder.
    m.tube(hide,[[-25,y+3,6*s,0,0],[-18,y+3,8.7*s,3,2.3],
      [-14,y+2,9.9*s,1.8,1.5],[-9,y+1.2,8.9*s,.72,.85],[-7,y,7*s,0,0]]);
    for(let j=0;j<3;j++) {
      const x=-10-j*4, h=y-2.8-j*.6;
      m.tube(hide,[[x+2,h,7*s,0,0],[x-1,h,9*s,2.2,1.6],
        [x-5,h+.6,10*s,1.6,1.2],[x-10,h+2,12*s,0,0]]);
    }
    const lid=fire.clock<0 ? .36 : 1.6;
    m.tube(0x1c1420,[[-16,y,9.5*s,.1,.1],[-13,y,10*s,lid,1.24],[-9,y+.8,8.7*s,0,0]]);
    if (fire.clock>=0 || m.hide) {
      const eye=m.cursor;
      m.tube(0xffae28,[[-14.6,y,11.1*s,0,0],[-12.6,y,11.1*s,1.12,.52],[-10.55,y+.6,10.1*s,0,0]]);
      m.tube(0x261317,[[-12.6,y+1,11.7*s,0,0],[-12.65,y,11.7*s,.27,.22],[-12.55,y-1,11.7*s,0,0]]);
      if(fire.clock<0) m.hide?.(eye);
    }
    m.tube(0x1c1213,[[1,4.6+lift,4.7*s,.15,.15],[3,5.2+lift,4.7*s,1,.6],[4,5+lift,4.7*s,0,0]]);
    m.tube(0xc3966d,[
      [-12,10,8*s,4.1,3.2,520,166,-6],[-18,13,11*s,3.8,3,500,151,-6],
      [-18-sweep*.5,14+rise*.35,15*s,2.64,2,488,140,-4],
      [-19-sweep*.8,13+rise*.72*len,18*s,1.43,1,473,131,-3],
      [-18-sweep*len,13+rise*len,21*s,0,0],
    ]);
    for(let i=0;i<=(m.hide?3:traits.crest);i++) {
      const crest=m.cursor;
      const x=-17-i*3.7;
      m.tube(hide,[[x,9,5*s,3,2],[x-4,13,6*s,2.1,1.5],[x-9,17+(traits.crest-i)*2,8*s,0,0]]);
      if(i>traits.crest) m.hide?.(crest);
    }
    m.tube(hide,[[-15,3,7*s,3,2],[-23,2,10*s,2.3,1.6],[-37,5,14*s,0,0]]);
  }
  m.turn(start,fire.jaw,fire.height,-fire.pitch,-Math.PI*fire.turn,29*fire.turn);
}

// Loft the thin membrane between curved finger bones. The near wing
// folds down over the shoulder while the far wing opens away in depth.
function wing(m:ActorPose, side:number, base:number, extension:number, hide:number, sail:number) {
  const z=side*19;
  const high=base+22+extension*38+(side<0?6*(1-extension):0);
  const wrist=110-extension*(side<0 ? 5 : 23)-(side<0?12*(1-extension):0);
  const tip=11-extension*(side<0 ? -15 : 6);
  const span=11+extension*31;
  const f=side>0?1:.78;
  const cloth:Section[]=[];
  for(let i=0;i<=26;i++){
    const u=i/26;
    const arc=Math.sin(Math.PI*u);
    const upper=base-5+(high-base+5)*(1-u*u)+arc*9;
    const lower=base-6+Math.sin(u*Math.PI*2)*5-extension*u*15
      +Math.abs(Math.sin(u*Math.PI*4))*(3+5*extension);
    const half=Math.max(.12,(upper-lower)*.5);
    const fold=Math.sin(u*Math.PI*8)*arc*(2.6-1.4*extension);
    cloth.push([wrist-(wrist-tip)*u,(upper+lower)*.5,z+side*(span*u+arc*3+fold),half,1+arc*2,
      339-251*u,111+51*u*u,-(10+arc*12)]);
  }
  // This sweep goes toward -X, so reverse it to map the top of the atlas upwards.
  m.tube(sail,cloth.reverse(),.82,true);
  const edge:Section[]=cloth.map(([x,y,d,r],i)=>[x,y+r-1,d,1+i*.08,1+i*.06,112+i*8,151-i*1.8,-5]);
  edge.push([wrist+7,high-6,z,4,4,351,118,-8],
    [114,base+9,z,6,5,358,129,-8],[110,base-5,z,4,4,363,149,-7]);
  m.tube(hide,edge);
  for(let i=0;i<4;i++) {
    // Trace each finger along the same folded surface as the membrane.
    const end=i*6;
    const finger:Section[]=[];
    for(let k=26;k>=end;k--) {
      const [x,y,d,r,thickness]=cloth[k];
      const t=(26-k)/(26-end);
      const v=1-2*Math.pow(t,1.35);
      const depth=thickness*Math.sqrt(Math.max(0,1-v*v));
      finger.push([x,y+r*v,d+side*(depth+.48),2.25-t*1.36,1.86-t,335-199*t,109+39*t,-4]);
    }
    const [x,y,d,r]=cloth[end];
    finger.push([x-3,y-r-4*f,d,0,0]);
    m.tube(hide,finger);
  }
  m.tube(ivory,[[wrist,high-1,z,2.1,2],[wrist+4,high+2,z,1.6,1],[wrist+8,high-3,z,0,0]]);
}

export function buildDragon(m:ActorPose, rock:Rock, fire:Fire, time:number) {
  const traits=dragonTraits(rock.dragon!.variant);
  const hide=hides[traits.palette], sail=sails[traits.palette];
  const clock=fire.clock;
  const wake=smoothStep(clock/.55)*(1-smoothStep((clock-burstEnd)/.52));
  const inhale=sleepBreath(time,rock.mossHue).expansion*(1-wake);
  const beat=fire.beat;
  const base=22+wake*(18+beat*2.4)+inhale*3;
  const rear=18+11*wake;
  const tail=m.cursor;
  const swish=Math.sin(time*1.8)*3;
  m.tube(hide,[
    [60,rear,0,12,11,219,195,-14],[43,rear*.65,0,9,8,190,201,-11],
    [18,8,2,7,7,136,200,-9],[7,5,7,5,5,81,220,-6],[9,4,16,4,4,60,226,-7],
    [26,3.8,23,3.7,4,98,231,-5],[51,4,24+swish,3.1,3,150,231,-4],
    [86+swish,6,26,1.6,1.6,179,230,-3],[97,8+swish,26,0,0],
  ]);
  for(let i=0;i<10;i++) {
    const u=i/10, x=26+u*60+swish*u*u, y=7.1+.6*u, z=23+u*3+swish*Math.sin(Math.PI*u);
    const r=1-u*.65;
    m.tube(hide,[[x+3*r,y-r,z,2.3*r,2.7*r],[x,y+r,z,1.9*r,2*r],
      [x+5*r,y+6*r,z,0,0]]);
  }
  m.pose('tail',[26,4,23],0,(.05+.14*wake)*Math.sin(time*1.8-.8),wake*.09+.023*inhale);
  m.skin(tail,'tail',(x,_,z)=>smoothStep((z-15)/7)*smoothStep((x-26)/52));
  m.tube(hide,[
    [36,rear-3,0,4,5,184,202,-11],[52,rear,0,15,15,224,199,-18],
    [70,rear+1,0,17,16,263,182,-20],[87,base-4,0,16,17,284,180,-22],
    [106,base,0,20,19,325,166,-26],[120,base+1,0,17,16,368,151,-25],
    [131,base+1,0,10,9,407,149,-12],
  ]);
  for (const s of [-1,1]) {
    const z=s*12;
    const offset=s*6;
    for(const front of [false,true]){
      const x=(front?108:57)+offset, y=front?base:rear;
      const bend=x+(front?-10:14);
      const foot=x+(front?26-15*wake:11-10*wake);
      m.tube(hide,[
        [x,y+8,z,0,0],[x,y+5,z,6,6,330,164,13],[x,y,z,10,9,338,177,18],
        [bend,y*.63,z*1.28,8.2,7,353,195,19],
        [bend-1,y*.51,z*1.31,7.1,6.5,365,202,15],
        [bend+3,y*.38,z*1.34,6,5.5,370,207,13],
        [foot,5,z*1.27,4.2,4.4,413,218,12],[foot+2,4,z*1.27,0,0],
      ]);
      m.tube(hide,[[foot-4,5,z*1.28,0,0],[foot,5,z*1.28,4.6,5.1,435,222,-10],
        [foot+7,4,z*1.28,3.95,6,470,223,-11],[foot+12,3,z*1.28,2,4,496,224,-7]]);
      for(let toe=-1;toe<=1;toe++){
        const d=z*1.28+toe*3.9;
        const toeX=foot+10-Math.abs(toe)*1.6;
        m.tube(hide,[[toeX-6,4,d,1.7,1.5],[toeX-1,4,d,2.75,2.1],[toeX+2,3,d,1.5,1.4]]);
        m.tube(0xc2996e,[[toeX,3.8,d,1.86,1.6],[toeX+3,3.5,d,1.4,1.2],
          [toeX+5,2.4,d,.85,.76],[toeX+6,0,d,0,0]]);
      }
    }
    const start=m.cursor;
    wing(m,s,base+(s<0?wake*5:0),wake*(.74+beat*.26)*(s<0?.85:1),hide,sail);
    const arm=s<0?'leftWing':'rightWing', tip=s<0?'leftTip':'rightTip';
    const roll=.076*inhale+wake*(.09+.12*beat);
    m.pose(arm,[110,base,s*17],-s*roll,0,-.35*roll);
    m.pose(tip,[60,base+12,s*24],s*.55*roll,0,.025*inhale+.09*wake*Math.sin(time*5-.7));
    m.skin(start,tip,x=>smoothStep((86-x)/55));
  }
  // Follow the moving skull around the shoulder in three dimensions.
  const yaw=-Math.PI*fire.turn;
  const endX=fire.jaw-23*Math.cos(yaw)*Math.cos(fire.pitch);
  const endY=fire.height+23*Math.sin(fire.pitch)+4;
  const neck:Section[]=[];
  for(let i=0;i<=12;i++) {
    const u=i/12, arch=Math.sin(Math.PI*u);
    const x=115+(endX-115)*u+arch*(7+fire.turn*15);
    const y=base+(endY-base)*u+arch*(8+9*wake+fire.turn*13);
    const z=-arch*12*fire.turn+(29*fire.turn+23*Math.sin(yaw))*u*u*u;
    neck.push([x,y,z,15-u*7,15-u*7,385+u*116,147+u*35,-16]);
    // Shingled armor follows the bending neck, with gaps along the throat.
    if(i%2===0) for(const side of [-1,1]) {
      const r=15-u*7;
      const tex=385+u*116;
      m.tube(hide,[[x+4,y+3,z+side*r*.77,0,0,tex+8,157,-4],
        [x,y+2,z+side*r*.94,3.8,2.1,tex,160,-8],
        [x-4,y+1,z+side*r,2.8,1.5,tex-7,161,-7],
        [x-9,y-2,z+side*r,0,0,tex-15,162,-2]]);
    }
    if(i%2===1) m.tube(hide,[[x,y+10-u*5,z,3.7,3],[x-4,y+16-u*5,z,2,1.68],
      [x-8,y+21-u*6+traits.crest,z,0,0]]);
  }
  m.tube(hide,neck);
  skull(m,fire,hide,traits,smoothStep((clock-.21)/.38)*(1-smoothStep((clock-burstEnd)/.33)));
}
