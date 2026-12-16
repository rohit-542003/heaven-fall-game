import type { ActorPose, Point } from './actorMesh';
import type { Player } from './types';
import { smoothStep } from './dragons';

// Solve a two-segment limb in the plane of the stride. Leg and arm joints
// bend in opposite directions. Keep the foot at its target during stance.
function joint(a: Point, b: Point, length: number, bend: number): Point {
  const x=b[0]-a[0], y=b[1]-a[1], distance=Math.max(.01,Math.hypot(x,y));
  const offset=bend*Math.sqrt(Math.max(0,length*length-distance*distance/4))/distance;
  return [(a[0]+b[0])/2-y*offset,(a[1]+b[1])/2+x*offset,(a[2]+b[2])/2];
}

const linen = 0xc79466, leather = 0x573420, skin = 0xb16c46, canvas = 0x66593e;
export function buildClimber(m: ActorPose, p: Player, time: number) {
  const stride = p.walkPhase;
  const run = p.grounded ? Math.min(1,Math.abs(p.vx)/350) : 0;
  const crouch = smoothStep(p.landingTime/.105);
  const air = !p.grounded;
  const grip=p.grip;
  const stroke=grip ? Math.sin(grip.stride) : 0;
  const falling = air && !grip ? smoothStep((p.vy+210)/690) : 0;
  const breath = Math.sin(time*2.35);
  const hips = 24.7 - 8*crouch - run*(1.5+Math.cos(stride*2)) + (air && !grip ? 4 : 0);
  const lean = 2.2 + 4*run + 5*crouch + (air ? 2-6*falling : 0);
  const shoulder = hips+16.2 + .48*breath - lean*lean*.03;
  const twist = 1.6*run*Math.sin(stride);
  for (const side of [-1,1]) {
    const z=side*2.58, phase=stride+(side===1 ? 0 : Math.PI);
    const hip: Point=[-side*twist*.42,hips,z];
    const reach = side===1 ? 12-7*falling : -10+8*falling;
    const ankle: Point = grip ? [3+side*(4+stroke*3),8+side*stroke*5+grip.pull*5,z] :
      air ? [reach,side===1 ? 13-7*falling : 5,z] :
      [side*1.7+run*10*Math.sin(phase)-crouch*2,3+run*Math.max(0,Math.cos(phase))*8,z];
    const slope=p.grounded ? (p.slope ?? 0)*p.facing : 0;
    ankle[1]-=ankle[0]*slope;
    const knee=joint(hip,ankle,11.1,1);
    const [kx,ky]=knee, [ax,ay]=ankle;
    m.tube(canvas,[
      [hip[0],hips+2,z,2.4,2.3,170,246,22],
      [...hip,3.92,3.1,170,263,26],
      [(hip[0]+kx)*.5,(hips+ky)*.5,z,3.45,2.7,162,307,20],
      [kx*.84+hip[0]*.16,ky*.84+hips*.16,z,2.76,2.43,162,339,20],
      [kx,ky,z,2.45,2.36,159,353,19],
      [kx*.84+ax*.16,ky*.84+ay*.16,z,2.41,2.31,157,365,18],
      [(ax+kx)*.5,(ay+ky)*.5,z,2.72,2.3,154,393,18],
      [ax,ay+1,z,2,1.87,151,426,18],
    ],.86);
    const boot=m.cursor;
    m.tube(leather,[
      [ax,ay+4,z,1.94,1.94,151,422,19],
      [ax,ay+2,z,2.26,2.06,151,442,17],
      [ax+.8,ay,z,3,2.05,160,457,25],
      [ax+1.62,ay-.7,z,3.76,2.1,167,465,34],
      [ax+1.86,ay-1.65,z,4.12,2.1,167,470,34],
      [ax+1.86,ay-2.85,z,4.05,2.01,167,477,34],
      [ax+1.86,ay-2.98,z,0,0],
    ]);
    const foot=side<0?'leftBoot':'rightBoot';
    const pitch=air ? (side<0?-.42:.16)-.14*falling : -Math.atan(slope)-.35*smoothStep((ay+ax*slope-3)/6);
    m.pose(foot,ankle,0,0,pitch);
    m.skin(boot,foot,(_,y)=>smoothStep((ay+4-y)/4));
  }

  const torso=m.cursor;
  const yaw=.15*run*Math.sin(stride);
  const bend=.028*breath-.11*crouch-.04*run*Math.sin(2*stride);
  m.pose('spine',[0,hips,0],0,yaw,bend);
  m.tube(linen,[
    [lean,shoulder+2.6,0,2,3,203,82,18],
    [lean,shoulder+.5,0,5.7,6.9,194,98,31],
    [lean*.81,shoulder-4,0,6.25,7.3,183,128,34],
    [lean*.44,hips+6,0,5,5.45,175,171,32],
    [.15,hips+2,0,5.44,5.25,173,196,33],
    [0,hips,0,4,4.8,169,204,30],
  ]);
  m.tube(leather,[[0,hips+2,0,5.42,5.42,177,203,34],[0,hips+.2,0,5.25,5.37,175,214,34]]);
  m.tube(leather,[[lean+3,shoulder+1,4,.64,.63], [lean*.6,hips+9,7,.82,.46],[-4,hips+1,5,.83,.55]]);
  m.tube(leather,[[-4.6,hips+2,4,.2,.2],[-5,hips+1,4,3.3,2.4,142,207,17],
    [-5.5,hips-3,4,3.21,2.4,140,236,20],[-5.4,hips-4.7,4,2.64,1.9,141,248,17],[-5.4,hips-5,4,0,0]]);

  m.skin(torso,'spine',(_,y)=>smoothStep((y-hips)/10));
  for (const side of [-1,1]) {
    const arm=m.cursor;
    const z=side*6.15;
    const a:Point=[lean+side*twist,shoulder,z];
    const swing=-side*Math.sin(stride);
    // The catching hand holds steady while the other reaches up to join it.
    const free=grip && side!==grip.catchHand ? 1-smoothStep((grip.catchTime ?? .2)/.2) : 0;
    const hand:Point=grip ? [9-17*free,52+side*stroke*3-15*grip.pull-21*free,z*(.32+.68*free)] : air ?
      [lean+(side===1 ? 15 : -13),shoulder+(side===1 ? 8 : -10)+falling*(side===1?3:21),z] :
      [lean+2+run*(12*swing+2)+crouch*6,shoulder-18+run*(11+5*swing)-crouch*1.2,z];
    const elbow=joint(a,hand,9.2,-1);
    const [ex,ey]=elbow, [hx,hy]=hand;
    m.tube(skin,[[ex,ey+2.23,z,0,0],[ex,ey+1.38,z,1.77,1.8],[ex,ey,z,2.22,2.16],
      [ex,ey-1.38,z,1.77,1.8],[ex,ey-2.23,z,0,0]]);
    m.tube(linen,[
      [a[0],a[1]+2.63,z,0,0], [a[0],a[1]+1.8,z,2.43,2.24,189,90,14],
      [...a,3.22,3.03,181,111,19],
      [(a[0]+ex)*.5,(a[1]+ey)*.5,z,2.97,2.74,174,140,19],
      [ex*.8+a[0]*.2,ey*.8+a[1]*.2,z,2.71,2.56,169,154,17],
      [ex,ey,z,2.32,2.24,169,160,17],
      [ex,ey,z,0,0],
    ]);
    const upper=side<0?'leftArm':'rightArm';
    m.pose(upper,a,-side*.09*falling,0,.15*run*swing+.045*breath);
    m.skin(arm,upper);
    const forearm=m.cursor;
    m.tube(skin,[[...elbow,2.07,1.95,174,170,11],
      [ex*.72+hx*.28,ey*.72+hy*.28,z,2.12,1.96,179,193,12],
      [...hand,1.25,1.27,193,241,10],
      [hx+(hx-ex)*.16,hy+(hy-ey)*.16,z,1.63,1.5,196,266,11],
      [hx+(hx-ex)*.34,hy+(hy-ey)*.34,z,1.1,1.1,201,281,9],
      [hx+(hx-ex)*.39,hy+(hy-ey)*.39,z,0,0]]);
    const lower=side<0?'leftElbow':'rightElbow';
    m.pose(lower,elbow,0,0,.17*run*(1-side*Math.sin(stride-.55))+.12*crouch);
    m.skin(forearm,lower,(x,y)=>smoothStep(Math.hypot(x-ex,y-ey)/4));
  }
  const collar=m.cursor;
  const neck=lean+1, top=shoulder+2;
  m.tube(skin,[[neck+1,top+4,0,2.3,2.7],[neck,top-1,0,2.98,3.3]]);
  m.tube(0x972916,[[neck,top+1,0,3.46,3.75],[neck,top,0,4.05,4.05],[neck,top-1.25,0,3.95,4.27]]);
  const flutter = .75+run*1.7;
  m.tube(0xb03719,Array.from({length:10},(_,i)=>{
    const u=i/9;
    return [neck-2-u*(10+run*6), top-2*u+u*Math.sin(time*7-u*7)*flutter+u*u*(p.vy*.009-2),
      1.4*Math.sin(u*4+time),1.56-u*1.32,.55];
  }));
  m.skin(collar,'spine');
  const skull=m.cursor;
  m.tube(0x513124,[
    [-.6,9.7,0,0,0],[-.6,9.3,0,2.51,2.39,232,22,19],
    [-.45,8,0,4.1,3.6,234,34,28],[-.25,6.55,0,4.22,3.83,233,46,29],
    [0,5.3,0,3.95,3.65,234,55,28],[.51,4.4,0,4.12,3.42,235,61,30],
    [.55,3.8,0,3.78,3.2,235,66,27],[.84,2.25,0,3.31,2.85,237,77,24],
    [1.96,1,0,1.83,2.1,247,84,13],[2,.86,0,0,0],
  ]);
  // The skull rings are neck-relative. Place them in mesh space before
  // the head bone rotates them around the same pivot as the collar.
  const pivot:Point=[neck+2.1,top,0];
  m.turn(skull,pivot[0],pivot[1],0,0);
  m.pose('head',pivot,0,.09*Math.sin(time*1.4)-yaw*.8,
    -.055*run+.18*Number(air)-.29*falling+.03*breath-bend*.65);
  m.skin(skull,'head');
}
