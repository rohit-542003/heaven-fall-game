import { poses, type dragonTraits } from './dragons';

// Wing membrane, scales, horn base and polished tip.
const colors = [
  ['#cc4933', '#732128', '#412531', '#ffcb86'],
  ['#40bca6', '#14594f', '#193d3c', '#cff8bd'],
  ['#90cdec', '#365993', '#243b60', '#eafaff'],
  ['#dda54b', '#805331', '#543825', '#fff1bd'],
  ['#ab77cc', '#512d71', '#33223e', '#f8d7ff'],
  ['#758095', '#202431', '#262635', '#c6c9df'],
  ['#b5cb6b', '#406239', '#383925', '#fee8a1'],
  ['#e48850', '#234b60', '#303442', '#ffda97'],
];

const atlases: HTMLCanvasElement[] = [];
export function dragonAtlas(source: HTMLImageElement, palette: number) {
  if (atlases[palette]) return atlases[palette];
  const atlas = document.createElement('canvas');
  atlas.width = source.naturalWidth;
  atlas.height = source.naturalHeight;
  const ctx = atlas.getContext('2d')!;
  ctx.drawImage(source, 0, 0);
  // Preserve the painted highlights, scratches and shadows under the pigment.
  ctx.globalCompositeOperation = 'color';
  const [wing, scales] = colors[palette];
  for (const pose of poses) {
    const tint = ctx.createLinearGradient(pose.x + 160, pose.y, pose.x + 330, pose.foot);
    tint.addColorStop(0.26, wing);
    tint.addColorStop(0.71, scales);
    ctx.fillStyle = tint;
    ctx.fillRect(pose.x, pose.y, pose.x ? 629 : 625, pose.bottom - pose.y);
  }
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(source, 0, 0);
  atlases[palette] = atlas;
  return atlas;
}

// Brow anchors relative to the jaw, in world units for each pose.
const brows = [[-12,-13], [-11,-12], [-13,-8], [-12,-9],
  [-10,-13], [-10,-13], [-10,-13], [-10,-13]];

export function drawCrown(ctx: CanvasRenderingContext2D, pose: typeof poses[number],
  traits: ReturnType<typeof dragonTraits>) {
  const [x, y] = brows[poses.indexOf(pose)];
  const [, , root, tip] = colors[traits.palette];
  ctx.save();
  ctx.translate(x, y);
  function horn(offset: number, rise: number, sweep: number, bend: number, radius: number) {
    ctx.save();
    ctx.translate(-offset, offset * (pose === poses[0] ? -0.47 : -0.13));
    const shade = ctx.createLinearGradient(0, 1, -sweep, -rise);
    shade.addColorStop(0, root);
    shade.addColorStop(0.26, '#231d21');
    shade.addColorStop(0.58, root);
    shade.addColorStop(1, tip);
    ctx.beginPath();
    ctx.moveTo(-radius, 2);
    ctx.quadraticCurveTo(-sweep * 0.5 - bend - radius, -rise * 0.45, -sweep, -rise);
    ctx.quadraticCurveTo(-sweep * 0.5 - bend + radius, -rise * 0.56, radius, 1);
    ctx.closePath();
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(radius * 0.6, 0);
    ctx.quadraticCurveTo(-sweep * 0.5 - bend + radius * 0.7, -rise * 0.56, -sweep, -rise);
    ctx.strokeStyle = tip + '88';
    ctx.lineWidth = 0.42;
    ctx.stroke();
    ctx.restore();
  }
  const size = traits.length;
  for (let i = traits.crest; i > 0; i--) {
    horn(i * 3.6, (12 - i * 2) * size, 6, 1, 2.2);
  }
  switch (traits.crown) {
    case 0: horn(0, 9 * size, 21 * size, -4, 3); break;
    case 1: horn(0, 19 * size, 8, 6, 3.7); break;
    case 2:
      horn(4, 14 * size, 15, 2, 3);
      horn(0, 16 * size, 6, -3, 2.6);
      break;
    case 3: horn(0, 6 * size, 5, 0, 3.5); break;
  }
  ctx.restore();
}
