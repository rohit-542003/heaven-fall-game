import { CONFIG } from './config';

// Finish the fade when the rounded HUD height triggers the milestone banner.
export function skyStage(meters:number) {
  const height=Math.max(0,meters+.5);
  const band=Math.floor(height/100);
  const t=Math.max(0,(height-band*100-80)/20);
  return band+t*t*(3-2*t);
}

export function spaceDepth(stage:number) {
  return 1-Math.exp(-.48*Math.max(0,stage-1));
}

// Mirror the climb milestones below spawn. Approach full cover gradually
// so even very long descents can use a fixed set of cloud layers.
export function cloudCover(depthMeters: number) {
  const stage = skyStage(depthMeters);
  return stage / (stage + CONFIG.cloudHalfCoverStage);
}

// Reserve space for the outer rings even at the extremes of horizontal drift.
export function planetLayout(w:number,h:number,pan:number,rise:number) {
  const span=Math.min(w*.64,h*.76);
  const center=Math.min(w*.69,w*.96-span/2);
  return {
    span, x:center-w*.028*pan, y:h*(.246+.038*rise),
    moon:Math.min(w*.156,h*.132),
    moonX:center-w*(.39+.045*pan), moonY:h*(.15+.055*rise),
  };
}

// The lower part of sunrise.png contains a mountain range. Keep the
// entire viewport above it, including during an endless fall.
export function skyFrame(w:number,h:number,imageWidth:number,imageHeight:number,cameraY:number) {
  const skyBottom=.70;
  const scale=Math.max(w/imageWidth,h/(imageHeight*skyBottom))*1.05;
  const width=w/(imageWidth*scale), height=h/(imageHeight*scale);
  const left=Math.max(0,Math.min(1-width,.118-.1*width));
  const top=(skyBottom-height)*(.55+.29*Math.tanh(cameraY/4500));
  return {left,top,width,height};
}
