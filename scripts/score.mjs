// Cloudborne — original 6/8 score for HeavenFall. Render offline with Node and
// FFmpeg so the browser only needs to play one compressed stereo track.
import { mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const hz=44100, pulse=.4, bar=6*pulse, bars=40, length=Math.round(hz*bar*bars);
const tau=2*Math.PI;
let seed=772041;
function random() {
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
}
const pitch=m=>440*2**((m-69)/12);
const stereo=()=>[new Float32Array(length),new Float32Array(length)];
const dry=stereo(), hall=stereo();
const start=(b,t=0)=>bar*b+pulse*t;

// Write release tails past the last bar into the opening of the loop.
function play(time,duration,level,pan,send,voice) {
  const left=Math.sqrt((1-pan)*.5)*level, right=Math.sqrt((1+pan)*.5)*level;
  const count=Math.round(hz*duration);
  let j=(length+Math.round(time*hz))%length;
  for(let i=0;i<count;i++) {
    const v=voice(i/hz,i/count)*Math.min(1,(count-i)/400);
    dry[0][j]+=v*left; dry[1][j]+=v*right;
    hall[0][j]+=send*v*left; hall[1][j]+=send*v*right;
    if(++j===length) j=0;
  }
}

// Soft bowed ensemble. Each desk has independent tuning, bow pressure,
// vibrato speed and attack. Tables keep the long render inexpensive.
const size=8192;
function wave(partials) {
  return Float32Array.from({length:size},(_,i)=>partials.reduce((s,a,k)=>
    s+a*Math.sin(tau*i*(k+1)/size+.4*k*k),0));
}
const strings=wave([1,.48,.32,.18,.12,.08,.058,.039,.024,.019,.01]);
const choir=wave([1,.32,.12,.065,.14,.115,.035,.01]);
const cello=wave([1,.58,.41,.22,.22,.12,.07,.082,.062,.04,.023,.015]);
function table(w,p) {
  const i=p|0;
  return w[i]+(w[(i+1)%size]-w[i])*(p-i);
}
function bow(b,note,volume,pan,tableData=strings,hold=bar) {
  for(let k=-1;k<=1;k++) {
    let phase=random()*size;
    const v0=random()*tau, delay=.19+.23*random();
    const speed=size*pitch(note+(k*5+random()*2-1)/100)/hz;
    const vibrato=tau*(4.35+random()*1.1);
    const amp=volume*(k===0?.48:.34);
    play(start(b)-delay,hold+delay+.95,amp,pan+k*.26,.55,(t,u)=>{
      const motion=Math.sin(vibrato*t+v0);
      phase+=speed*(1+.0018*motion+.002*Math.sin(t*3+v0));
      if(phase>=size) phase-=size;
      const env=Math.min(1,t/(delay+.34))**1.7*Math.min(1,(1-u)*(hold+delay+.95)/1.1)**2;
      return table(tableData,phase)*env*(.86+.11*Math.sin(4*t+v0)+.03*motion);
    });
  }
}
function pluck(time,note,volume,pan,bell=false) {
  const f=pitch(note)*tau;
  const life=bell?4.8:3.4;
  const a=bell?2.003:2.0009, b=bell?2.758:3.003;
  play(time,life,volume,pan,.65,(t,u)=>{
    const p=f*t;
    const tone=Math.sin(p)+.32*Math.sin(p*1.0017+.2);
    const decay=Math.exp(-u*5.4);
    const edge=.4*Math.sin(a*p+.35)+.23*Math.sin(b*p)+.085*Math.sin(p*4.01+.44);
    return Math.min(1,t/.009)*decay*(tone+edge*decay+.09*Math.sin(p*6.04)*decay**5);
  });
}
function flute(b,offset,note,beats,volume,pan=.06) {
  const dur=beats*pulse, f=tau*pitch(note)/hz, vibrato=tau*(4.85+random()*.4);
  let phase=0, air=0, low=0;
  play(start(b,offset),dur+.21,volume,pan,.88,t=>{
    const vib=Math.sin(t*vibrato)*Math.min(1,t*2.5);
    phase+=f*(1-.021*Math.exp(-t*38)+.0037*vib-.003*(t/dur)**3);
    const attack=Math.min(1,t/.115);
    const env=attack*Math.min(1,Math.max(0,(dur+.21-t)/.29))**2;
    air+=.34*(random()*2-1-air);
    low+=.14*(air-low);
    return env*((Math.sin(phase)+.13*Math.sin(2*phase+.2)+.085*Math.sin(3*phase)
      +.024*Math.sin(4*phase))*(.93+.05*vib)+(.15+.65*(1-attack))*(air-low));
  });
}

function drum(b,beat,note,level,pan) {
  const f=tau*pitch(note);
  let noise=0;
  play(start(b,beat),1.9,level,pan,.82,t=>{
    noise+=.12*(random()*2-1-noise);
    const p=f*(t+.015*(1-Math.exp(-42*t)));
    return Math.min(1,t*180)*(Math.exp(-t*3.9)*(Math.sin(p)+.33*Math.sin(1.51*p)+.19*Math.sin(2.18*p))
      +noise*1.2*Math.exp(-t*27));
  });
}

// Bass, three inner voices and a high color tone. The held A and E over
// the opening D return above the closing suspended chord.
const chords={
  d:[38,50,57,65,76], b:[34,53,58,62,69], f:[29,48,57,65,72],
  a:[33,53,57,60,67], c:[36,48,55,64,74], s:[36,48,55,62,65],
  g:[31,50,58,65,69], G:[31,50,59,62,69], e:[40,52,55,60,67],
  D:[38,50,57,62,69], B:[34,46,53,62,72],
};
const progression='dbas'+'ddbacgsC'.toLowerCase()+'fcebgaBs'+'dbfcdBGc'+'dbacgbsc'+'basc';
const figure=[
  [[0,1],[2,2],[3,3],[4.5,4]],
  [[0,2],[1,3],[2,4],[3.5,3],[5,2]],
  [[0,1],[1,2],[3,4],[4,3],[5,2]],
  [[0,2],[2.5,3],[4,4]],
];
for(let i=0;i<bars;i++) {
  const chord=chords[progression[i]];
  const peak=i>=20 && i<32, intro=i<4, outro=i>=36;
  const swell=peak?1.16:intro || outro?.82:1;
  bow(i,chord[0],.24*swell,0,cello);
  bow(i,chord[1],.14*swell,.24);
  bow(i,chord[2],.125*swell,-.38);
  bow(i,chord[3],.112*swell,.11,choir);
  if(!outro && i%4!==3) bow(i,chord[4],.046*swell,.42,choir);
  const arpeggio=figure[(i+Math.floor(i/8))%4];
  for(const [beat,j] of arpeggio) {
    if((intro || outro) && beat>3) continue;
    pluck(start(i,beat)+random()*.023,chord[j]+(j===1?12:0),
      (j===4?.071:.122)*(.86+random()*.24),-.35+random()*.26);
  }
  if(i%4===0 || i===39) pluck(start(i,.06),chord[4]+12,.052,.4,true);
  if(i%4===2) pluck(start(i,4.48),chord[2]+19,.036,.55,true);
  if(i>=8 && i<36) {
    drum(i,0,31,peak?.255:.152,-.14);
    if(peak || i%2) drum(i,3,38,.146,.23);
    if(peak) {
      drum(i,4.5,43,.086,.41);
      drum(i,5,38,.07,-.31);
      pluck(start(i,1.48),chord[1],.104,.34);
      pluck(start(i,4),chord[2],.073,.29);
    }
  }
}

// A long, breathing call, answered a fifth higher in the second ascent.
// Each tuple is [eighth-note offset, MIDI pitch, duration in eighth notes].
const call=[
  [[0,69,2.6],[3,72,.88],[4,74,5]],
  [[4,76,.84],[5,77,3.8]],
  [[3,76,1],[4,74,1.6]],
  [[0,72,4.3]],
  [[.5,67,1.4],[2,69,.88],[3,72,2.5]],
  [[0,70,3.5],[4,69,.85],[5,67,2.3]],
  [[2,65,1.6],[4,67,4.8]],
  [[4,64,1.2]],
];
const answer=[
  [[0,69,1.7],[2,72,.85],[3,77,3.4]],
  [[1,76,3.9]],
  [[2,72,.9],[3,67,1.5],[5,69,2]],
  [[1.5,70,2.1],[4,74,3.5]],
  [[2,72,1],[3,70,1.6],[5,67,1.5]],
  [[1,69,3.8]],
  [[0,65,2.1],[3,62,3.3]],[],
];
const summit=[
  [[0,74,2.45],[3,77,.85],[4,81,4.4]],
  [[3,79,.92],[4,77,3.2]],
  [[2,76,.85],[3,77,2.6]],
  [[0,76,3.5],[4,72,1.1]],
  [[0,69,1.7],[2,72,.8],[3,74,4.6]],
  [[2,77,1.7],[4,74,1.65]],
  [[0,71,2.6],[3,69,1.7],[5,67,3.4]],[],
];
for(const [first,phrase,amp] of [[4,call,.167],[12,answer,.15],[20,summit,.16],[28,call,.14]]) {
  phrase.forEach((notes,i)=>notes.forEach(([beat,n,d])=>flute(first+i,beat,n,d,amp)));
}
for(const [beat,n] of [[0,69],[1,72],[1.5,74],[6,77],[9,74],[12,72],[18,67],[20,69]]) {
  pluck(beat*pulse,n,.133,.19,true);
}
flute(36,0,62,4,.122);
flute(37,0,65,2,.105);
flute(37,3,67,6,.105);

// Diffuse stereo space. Warm up delay lines on the end of the piece
// first, so reflections carry over the loop boundary.
for(let ch=0;ch<2;ch++) {
  const wet=new Float32Array(length);
  for(const lag of [1373,1601,1999,2221,2593,2833,3181,3547]) {
    const n=lag+ch*73;
    const delay=new Float32Array(n);
    const feedback=.001**(n/(hz*4.1));
    let last=0, head=0;
    for(let i=-hz*5;i<length;i++) {
      const j=i<0?length+i:i;
      const echo=delay[head];
      last+=.52*(echo-last);
      delay[head]=last*feedback+hall[ch][j]+.23*hall[1-ch][j];
      if(++head===n) head=0;
      if(i>=0) wet[i]+=echo*.115;
    }
  }
  for(const lag of [733,541,353,211]) {
    const n=lag+ch*18;
    const delay=new Float32Array(n);
    let head=0;
    for(let i=-hz;i<length;i++) {
      const j=i<0?length+i:i;
      const v=wet[j]+.64*delay[head];
      if(i>=0) wet[i]=delay[head]-.64*v;
      delay[head]=v;
      if(++head===n) head=0;
    }
  }
  for(let i=0;i<length;i++) dry[ch][i]+=wet[i]*.86;
}
const mix=new Float32Array(length*2);
let energy=0;
for(let i=0;i<length;i++) for(let ch=0;ch<2;ch++) energy+=dry[ch][i]**2;
const gain=.144/Math.sqrt(energy/mix.length);
for(let i=0;i<length;i++) for(let ch=0;ch<2;ch++) mix[2*i+ch]=.89*Math.tanh(dry[ch][i]*gain);
mkdirSync('public/audio',{recursive:true});
const output=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','f32le','-ar',String(hz),
  '-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a','160k','-metadata','title=Cloudborne',
  '-metadata','album=HeavenFall','public/audio/cloudborne.mp3'],{input:Buffer.from(mix.buffer)});
if(output.error) throw output.error;
if(output.status!==0) throw Error(output.stderr.toString());
