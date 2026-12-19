import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene } from 'three';
import { cliffMesh, cliffProfile } from './cliffMesh';
import { cascadeMesh, sprayMesh } from './cascade';
import { createInitialWorld } from './engine';
import { CONFIG } from './config';
import { streamRocks } from './terrainStream';
import { createTerrain } from './threeTerrain';
import { island, mountain } from './waterfall';
import { growRoots, rootExtent } from './roots';
import { rootMesh } from './rootMesh';
import { surfaceProfile, surfaceOffset } from './surface';

const crop = { x: 774, y: 76, width: 762, height: 420, surface: 108 };
const peak = { x: 0, y: 0, width: 600, height: 1024, surface: 0 };

test('packed terrain buffers cover every vertex without unused or truncated triangles',()=>{
  const world=createInitialWorld(1280,800,0,()=>.5);
  const meshes=[cliffMesh(peak)];
  for(const original of world.rocks.slice(0,12)){
    const rock={...original,longRootLength:740};
    meshes.push(cliffMesh(crop,rock),rootMesh(rock));
  }
  for(const mesh of meshes){
    const count=mesh.attributes.position.count;
    for(const attribute of Object.values(mesh.attributes)) assert.equal(attribute.count,count);
    const indices=mesh.index!.array;
    assert.equal(indices.length%3,0);
    const used=new Uint8Array(count);
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i], b=indices[i+1], c=indices[i+2];
      assert.ok(a<count && b<count && c<count && a!==b && b!==c && c!==a);
      used[a]=used[b]=used[c]=1;
    }
    assert.ok(used.every(Boolean));
    mesh.dispose();
  }
});

test('narrow and broad meshes preserve the landing height and full spur depth', () => {
  const original = createInitialWorld().cells.get('0,-1')!;
  for (const w of [48, 180, 438]) for (const h of [24, 142, 340]) {
    const rock = {...original, w, h};
    const geo = cliffMesh(crop,rock);
    geo.computeBoundingBox();
    const {min,max} = geo.boundingBox!;
    assert.ok(min.x <= -w/2 && max.x >= w/2);
    assert.ok(Math.abs(min.y+h)<.01 && max.z-min.z>10);
    const p = cliffProfile(crop,rock);
    assert.equal(Math.abs(p.point(.5,(crop.surface-crop.y)/crop.height)[1]),0);
    geo.dispose();
  }
});

test('summit shapes survive regeneration, stay walkable and match the visible cliff rim',()=>{
  const world=createInitialWorld(1280,800,0,()=>.5);
  const shapes=new Set<string>();
  for(const rock of world.rocks) {
    const profile=surfaceProfile(rock);
    assert.deepEqual(profile,surfaceProfile({...rock,id:999}));
    const face=cliffProfile(crop,rock);
    const step=rock.w/(profile.length-1);
    for(let i=0;i<profile.length;i++) {
      const x=i*step-rock.w/2;
      const [,y]=face.point(x/face.width+.5,(crop.surface-crop.y)/crop.height);
      assert.ok(Math.abs(y+profile[i])<.001);
      if(i) assert.ok(Math.abs(profile[i]-profile[i-1])<=step*.481);
      if(rock.dragon && x*rock.dragon.facing<0) assert.equal(Math.abs(profile[i]),0);
    }
    shapes.add([-.45,-.2,.2,.45].map(t=>surfaceOffset(rock,t*rock.w).toFixed(2)).join(','));
  }
  assert.equal(shapes.size,world.rocks.length);
});

test('the water surface follows both painted channels and extends below the final shelf', () => {
  const starter = createInitialWorld().rocks[0];
  for (const rock of [starter,undefined]) {
    const area = rock ? crop : peak;
    const path = rock ? island : mountain;
    const profile = cliffProfile(area, rock);
    const mesh = cascadeMesh(area, rock);
    const p = mesh.getAttribute('position');
    const channel = mesh.getAttribute('channel');
    assert.equal(channel.count,p.count);
    for (const [x,y] of path) {
      const [cx,cy,cz] = profile.point((x-area.x)/area.width,(y-area.y)/area.height);
      let found=false;
      for (let i=0;i<p.count;i++) {
        if(Math.hypot(p.getX(i)-cx,p.getY(i)-cy)<.01 && p.getZ(i)>cz) {
          assert.equal(channel.getX(i),x);
          assert.equal(channel.getY(i),y);
          found=true;
        }
      }
      assert.ok(found, 'water must pass in front of each channel anchor');
    }
    const spray=sprayMesh(area,rock);
    assert.ok(spray.getAttribute('seed').count>0);
    mesh.dispose();
    spray.dispose();
  }
});

test('rare long roots extend only one trunk and regenerate on the same ledges', () => {
  const world = createInitialWorld(24000, 1600, 0, () => .5);
  const long = world.rocks.filter(r => r.longRootLength !== undefined);
  const eligible = world.rocks.filter(r => !r.isStarter && !r.dragon);
  assert.ok(long.length > eligible.length * .04 && long.length < eligible.length * .12);
  assert.ok(long.every(r => !r.dragon && !r.isStarter));
  const original = world.cells.get('-1,-1')!;
  const trunks = growRoots(original).filter(s => s.main);
  assert.equal(trunks[0].length, original.longRootLength);
  assert.ok(trunks[0].length >= CONFIG.longRootMinMeters * CONFIG.pixelsPerMeter);
  assert.ok(trunks[0].length <= CONFIG.longRootMaxMeters * CONFIG.pixelsPerMeter);
  assert.deepEqual(trunks.slice(1), growRoots({ ...original, longRootLength: undefined }).filter(s => s.main).slice(1));
  const mesh = rootMesh(original);
  mesh.computeBoundingBox();
  const depth = -mesh.boundingBox!.min.y;
  assert.ok(depth >= trunks[0].length && depth <= rootExtent(original));
  mesh.dispose();
  world.player.x = 50000;
  streamRocks(world);
  world.player.x = 0;
  streamRocks(world);
  assert.equal(world.cells.get('-1,-1')!.longRootLength, original.longRootLength);
});

test('root forks stay attached, below the ledge and inside the visible extent', () => {
  const starter=createInitialWorld().rocks[0];
  for(const w of [48,120,240,438]) for(const h of [24,340]) {
    const rock={...starter,w,h,isStarter:false,mossHue:108.2};
    const strands=growRoots(rock);
    assert.deepEqual(strands,growRoots({...rock,id:912}));
    const trunks=strands.filter(s=>s.main);
    assert.ok(trunks.length>0);
    for(const strand of strands) {
      const first=strand.knots[0];
      if(!strand.main) {
        const trunk=trunks.find(t=>t.phase===strand.phase && t.length===strand.length);
        assert.ok(trunk?.knots.some(p=>p.x===first.x && p.y===first.y && p.z===first.z));
      }
      assert.equal(strand.knots[strand.knots.length-1].radius,0);
    }
    const mesh=rootMesh(rock);
    mesh.computeBoundingBox();
    const {min,max}=mesh.boundingBox!;
    assert.ok(max.y<0 && -min.y<=rootExtent(rock));
    mesh.dispose();
  }
});

test('streaming reuses visible geometry and releases cliffs, roots and water after leaving', () => {
  const scene = new Scene();
  const terrain = createTerrain(scene);
  const rock = createInitialWorld().rocks[0];
  const atlas = {} as HTMLImageElement;
  for(let n=0;n<3;n++) {
    terrain.begin(800,600,1,n,0);
    terrain.place(rock,atlas,crop,100+n,160,1,1,50,1200,true,rock);
    assert.equal(scene.children.length,4);
  }
  for(let n=0;n<46;n++) terrain.begin(800,600,1,n,0);
  assert.equal(scene.children.length,0);
  terrain.dispose();
});
