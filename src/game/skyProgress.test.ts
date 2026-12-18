import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudCover, skyFrame, skyStage, spaceDepth } from './skyProgress';

test('clouds thicken below spawn at each 100 m milestone and clear on the return climb', () => {
  assert.equal(cloudCover(-1000), 0);
  assert.equal(cloudCover(0), 0);
  assert.equal(cloudCover(79), 0);
  for (let depth = 100; depth <= 10000; depth += 100) {
    const before = cloudCover(depth - 21);
    const during = cloudCover(depth - 10);
    const after = cloudCover(depth);
    assert.ok(before < during && during < after && after < 1);
    assert.equal(cloudCover(depth + 79), after);
    assert.equal(cloudCover(depth - 100), before);
  }
  assert.ok(cloudCover(1e9) <= 1);
  assert.equal(cloudCover(0), 0);
});

test('the distant ground stays outside the sky on climbs and falls',()=>{
  for(const [w,h] of [[390,844],[960,540],[1024,768],[3440,1440]]) {
    for(const y of [-1e6,-110,0,1e6]) {
      const frame=skyFrame(w,h,1672,941,y);
      assert.ok(frame.top>=0 && frame.top+frame.height<=.70);
      assert.ok(frame.left>=0 && frame.left+frame.width<=1);
      assert.ok(frame.left<.118 && frame.left+frame.width>.118);
    }
  }
});

test('sky changes smoothly at every milestone, even beyond the original dusk limit',()=>{
  assert.equal(skyStage(-30),0);
  for(let i=1;i<=100;i++) {
    const m=i*100;
    assert.equal(skyStage(m-21),i-1);
    assert.equal(skyStage(m-10.5),i-.5);
    assert.equal(skyStage(m-.5),i);
    assert.equal(skyStage(m),i);
    assert.equal(skyStage(m+25),i);
    assert.ok(spaceDepth(i)>=spaceDepth(i-1) && spaceDepth(i)<=1);
  }
});
