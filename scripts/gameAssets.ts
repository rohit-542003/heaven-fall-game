import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import type { Plugin } from 'vite';
import { CONFIG } from '../src/game/config.ts';

// Keep source art and retired tracks in public for development and editing.
const unused = new Set(['dragon.png', 'elder-dragon.png', 'audio/cloudborne.mp3', 'audio/exploration-theme.mp3']);

async function losslessTexture(input: Buffer, cache: string, name: string) {
  const hash = createHash('sha256').update(input).update(sharp.versions.webp ?? sharp.versions.sharp).digest('hex');
  const file = path.join(cache, hash + '.webp');
  let encoded: Buffer;
  try {
    encoded = await readFile(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    encoded = await sharp(input).webp({lossless:true, effort:6}).toBuffer();
    await writeFile(file, encoded);
  }
  const decode = (data:Buffer) => sharp(data).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const [before, after] = await Promise.all([decode(input), decode(encoded)]);
  if (before.info.width !== after.info.width || before.info.height !== after.info.height) {
    throw new Error('Texture dimensions changed: ' + name);
  }
  // WebP discards invisible RGB at alpha zero. Check every alpha value
  // and every color channel even for the faintest translucent edge.
  const a=before.data, b=after.data;
  for(let i=0;i<a.length;i+=4) {
    if(a[i+3]!==b[i+3] || (a[i+3] && (a[i]!==b[i] || a[i+1]!==b[i+1] || a[i+2]!==b[i+2]))) {
      throw new Error('Texture pixel mismatch: ' + name);
    }
  }
  return encoded;
}

export function gameAssets():Plugin {
  let root:string, cache:string;
  return {
    name:'game-assets',
    apply:'build',
    config:()=>({build:{copyPublicDir:false}}),
    configResolved(config) {
      root=config.publicDir;
      cache=path.join(config.cacheDir,'lossless-textures');
    },
    async buildStart() {
      await mkdir(cache,{recursive:true});
      const entries=await readdir(root,{recursive:true,withFileTypes:true});
      for(const entry of entries) {
        if(!entry.isFile()) continue;
        const file=path.join(entry.parentPath,entry.name);
        let fileName=path.relative(root,file).replaceAll('\\','/');
        if(unused.has(fileName) && fileName!==CONFIG.score.path) continue;
        this.addWatchFile(file);
        let source:Buffer=await readFile(file);
        if(fileName.endsWith('.png')) {
          source=await losslessTexture(source,cache,fileName);
          fileName=fileName.replace(/\.png$/,'.webp');
        } else if(fileName.endsWith('.glb') || fileName===CONFIG.score.path) {
          source=gzipSync(source,{level:9});
          fileName+='.gz';
        }
        this.emitFile({type:'asset',fileName,source});
      }
    },
  };
}
