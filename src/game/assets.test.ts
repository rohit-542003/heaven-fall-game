import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { loadBinary } from './assets';

test('models and music load from static hosts with or without automatic gzip decoding',async()=>{
  const original=Buffer.from([0x67,0x6c,0x54,0x46,2,0,0,0,0xff,0x80]);
  for(const bytes of [original,gzipSync(original)]) {
    const url='data:application/octet-stream;base64,'+bytes.toString('base64');
    assert.deepEqual(Buffer.from(await loadBinary(url)),original);
  }
});
