import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleArea } from './actorBounds';

test('a jet can stay visible after the dragon body exits the viewport',()=>{
  const view={a:2,b:0,c:0,d:2,e:-300,f:200} as DOMMatrixReadOnly;
  assert.equal(visibleArea(view,800,400,-180,-80,256,152),undefined);
  assert.deepEqual(visibleArea(view,800,400,0,-80,370,160),{x0:146,x1:370,y0:0,y1:160});
});

test('the flame scissor includes every visible point during turns and steep shots',()=>{
  for (const sign of [-1,1]) for (const angle of [-1.32,-.6,0,.4,1.32]) {
    const a=sign*3*Math.cos(angle), b=3*Math.sin(angle);
    const c=-sign*3*Math.sin(angle), d=3*Math.cos(angle);
    const e=sign<0 ? 820 : -20, f=200;
    const area=visibleArea({a,b,c,d,e,f} as DOMMatrixReadOnly,800,400,0,-80,370,160);
    assert.ok(area);
    for(let x=0;x<=370;x+=5) for(let y=-80;y<=80;y+=5){
      const px=a*x+c*y+e, py=b*x+d*y+f;
      if(px>=0 && px<=800 && py>=0 && py<=400)
        assert.ok(x>=area.x0 && x<=area.x1 && y+80>=area.y0 && y+80<=area.y1);
    }
  }
});
