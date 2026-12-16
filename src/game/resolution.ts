// Share a single resolution between WebGL and the transparent actor canvas.
// Browser page zoom changes DPR, whereas pinch zoom changes viewport scale.
export function renderRatio(width: number, height: number, dpr: number, pinch: number) {
  return Math.min(dpr * Math.max(1, pinch), 4, Math.sqrt(8294400 / (width * height)),
    8192 / Math.max(width, height));
}
