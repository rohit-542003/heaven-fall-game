import * as RAPIER from '@dimforge/rapier3d-compat';
import type { RigidBody } from '@dimforge/rapier3d-compat';
import type { Player, Rock, StoneChip, WorldState } from './types';
import { surfaceProfile, surfaceY } from './surface';

// Y increases downwards, just as it does in the renderer. Keep the physics
// coordinates near the player because Rapier uses single-precision floats.
const unit = 22;
const step = 1 / 120;
const topThickness = 3;
const terrain = 0x00010002;
const debris = 0x00020001;
// A strip across the exact profile, extended at both ends by the
// original toe overlap so edge catches remain forgiving.
function surfaceStrip(rock:Rock,overlap:number) {
  const samples=surfaceProfile(rock);
  const vertices:number[]=[], indices:number[]=[];
  for(let i=-1;i<=samples.length;i++) {
    const k=Math.max(0,Math.min(samples.length-1,i));
    const x=(k/(samples.length-1)-.5)*rock.w+(i-k)*overlap;
    const y=(samples[k]-topThickness)/unit;
    const n=vertices.length/3;
    vertices.push(x/unit,y,-.95,x/unit,y,.95);
    if(n) indices.push(n-2,n,n-1,n-1,n,n+1);
  }
  return RAPIER.ColliderDesc.trimesh(new Float32Array(vertices),new Uint32Array(indices));
}
const zero = { x:0, y:0, z:0 };
const maxChips = 48;
let ready: Promise<void> | undefined;

export async function createLandingPhysics() {
  await (ready ??= RAPIER.init());
  return new LandingPhysics();
}

export class LandingPhysics {
  private sim = new RAPIER.World({x:0,y:1020/unit,z:0});
  private platforms = new Map<Rock,RigidBody>();
  private surfaces = new Map<number,Rock>();
  private moving = new Set<Rock>();
  private chips = new Map<StoneChip,RigidBody>();
  private owner?: WorldState;
  private streamed?: Rock[];
  private lastX = 0;
  private lastY = 0;
  private originX = 0;
  private originY = 0;
  private remainder = 0;
  private ray=new RAPIER.Ray({x:0,y:0,z:0},{x:0,y:1,z:0});

  constructor() {
    this.sim.timestep = step;
  }

  private center(rock: Rock) {
    return {x:(rock.x-this.originX)/unit,
      y:(rock.y+rock.dipOffset+topThickness-this.originY)/unit, z:0};
  }

  sync(world: WorldState) {
    const p = world.player;
    const reset = this.owner !== world;
    if (!reset && this.streamed===world.rocks && Math.abs(p.x-this.lastX)<128 && Math.abs(p.y-this.lastY)<128) return;
    this.streamed=world.rocks;
    this.lastX=p.x;
    this.lastY=p.y;
    if (reset) {
      this.owner = world;
      this.remainder = 0;
      for (const body of this.chips.values()) this.sim.removeRigidBody(body);
      this.chips.clear();
    }
    const shift = reset || Math.abs(p.x-this.originX)>2048 || Math.abs(p.y-this.originY)>2048;
    if (shift) {
      for (const body of this.chips.values()) {
        const pos = body.translation();
        pos.x += (this.originX-p.x)/unit;
        pos.y += (this.originY-p.y)/unit;
        body.setTranslation(pos,false);
      }
      this.originX=p.x;
      this.originY=p.y;
    }
    // Only simulate the local portion of the endless map. Use hysteresis
    // so hovering near a boundary never creates and destroys bodies in a loop.
    let changed = shift;
    const visible = new Set(world.rocks);
    for (const [rock,body] of this.platforms) {
      if (reset || Math.abs(rock.x-p.x)>1300 || Math.abs(rock.y-p.y)>1300 ||
          !visible.has(rock)) {
        this.surfaces.delete(body.collider(0).handle);
        this.sim.removeRigidBody(body);
        this.platforms.delete(rock);
        this.moving.delete(rock);
        rock.dipOffset=rock.dipVel=0;
        changed=true;
      } else if (shift) body.setTranslation(this.center(rock),false);
    }
    for (const rock of world.rocks) {
      if (this.platforms.has(rock) || Math.abs(rock.x-p.x)>1000 || Math.abs(rock.y-p.y)>1000) continue;
      const pos = this.center(rock);
      const body = this.sim.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x,pos.y,0).setGravityScale(0)
        .enabledTranslations(false,true,false).lockRotations()
        .setLinearDamping(14).setLinvel(0,rock.dipVel/unit,0).setSleeping(!rock.dipVel && !rock.dipOffset));
      const mass = 65+rock.w*.42+rock.h*.29;
      const surface = this.sim.createCollider(surfaceStrip(rock,p.w*.38)
        .setMass(mass).setCollisionGroups(terrain).setFriction(.82),body);
      this.platforms.set(rock,body);
      this.surfaces.set(surface.handle,rock);
      if (rock.dipVel || rock.dipOffset) this.moving.add(rock);
      changed=true;
    }
    if (changed) {
      this.sim.propagateModifiedBodyPositionsToColliders();
      this.sim.updateSceneQueries();
    }
  }

  // Sweep the center of the stance through the full downward displacement.
  landing(player:Player, from:number, to:number) {
    if (to<from) return undefined;
    this.ray.origin.x=(player.x-this.originX)/unit;
    this.ray.origin.y=(from-this.originY-.5)/unit;
    const hit=this.sim.castRay(this.ray,(to-from+.51)/unit,false,undefined,debris);
    return hit ? this.surfaces.get(hit.collider.handle) : undefined;
  }

  impact(world:WorldState, rock:Rock, weight:number, rng:()=>number) {
    const ledge=this.platforms.get(rock)!;
    const speed=Math.min(270, (45+210*weight)*140/ledge.mass());
    ledge.applyImpulse({x:0,y:speed*ledge.mass()/unit,z:0},true);
    this.moving.add(rock);
    if (weight<.2) return;
    const count=Math.round(3+weight*8);
    for (let i=0;i<count && this.chips.size<maxChips;i++) {
      const side=i%2 ? 1 : -1;
      const size=.85+rng()*1.5;
      const x=world.player.x+side*(2+rng()*7);
      const y=surfaceY(rock,x)-size*2;
      const chip={x,y,size,angle:0,life:.65+rng()*.5};
      const body=this.sim.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation((x-this.originX)/unit,(y-this.originY)/unit,0)
        .setLinvel((world.player.vx*.21+side*(35+rng()*107)*weight)/unit,
          -(48+weight*(80+rng()*150))/unit,(rng()-.5)*2)
        .setAngvel({x:0,y:0,z:side*(6+rng()*19)}).setCcdEnabled(true));
      const radius=size/unit;
      this.sim.createCollider(RAPIER.ColliderDesc.cuboid(radius,radius*.66,radius*.7)
        .setRestitution(.84).setFriction(.66).setCollisionGroups(debris),body);
      this.chips.set(chip,body);
      world.chips.push(chip);
    }
  }

  advance(world:WorldState,dt:number) {
    this.remainder+=dt;
    while (this.remainder>=step) {
      this.remainder-=step;
      if (!this.moving.size && !this.chips.size) continue;
      for (const rock of this.moving) {
        const body=this.platforms.get(rock)!;
        const offset=body.translation().y-(rock.y+topThickness-this.originY)/unit;
        body.applyImpulse({x:0,y:-offset*185*body.mass()*step,z:0},true);
      }
      this.sim.step();
      for (const rock of this.moving) {
        const body=this.platforms.get(rock)!;
        rock.dipOffset=body.translation().y*unit+this.originY-rock.y-topThickness;
        rock.dipVel=body.linvel().y*unit;
        if (Math.abs(rock.dipOffset)<.05 && Math.abs(rock.dipVel)<.5) {
          rock.dipOffset=rock.dipVel=0;
          body.setTranslation(this.center(rock),false);
          body.setLinvel(zero,false);
          body.sleep();
          this.moving.delete(rock);
        }
      }
      for (const [chip,body] of this.chips) {
        chip.life-=step;
        if (chip.life<=0) {
          this.sim.removeRigidBody(body);
          this.chips.delete(chip);
          world.chips.splice(world.chips.indexOf(chip),1);
          continue;
        }
        const pos=body.translation(), q=body.rotation();
        chip.x=this.originX+pos.x*unit;
        chip.y=this.originY+(pos.y+pos.z*.08)*unit;
        chip.angle=Math.atan2(2*(q.w*q.z+q.x*q.y),1-2*(q.z*q.z+q.y*q.y));
      }
    }
  }

  dispose() {
    this.sim.free();
    this.platforms.clear();
    this.chips.clear();
    this.surfaces.clear();
    this.moving.clear();
    this.owner=undefined;
    this.streamed=undefined;
  }
}
