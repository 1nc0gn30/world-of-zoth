// In-browser chiptune score + SFX (WebAudio). Same feel as the episode score: D minor, square arps, triangle bass, noise hats.
// Everything is a pure function of (ctx, dest, time) so the capture tool can re-render it offline in sync with recorded gameplay.
const N=m=>440*Math.pow(2,(m-69)/12);
const waves=new WeakMap();
function pw(ctx,duty){ let m=waves.get(ctx); if(!m){m={};waves.set(ctx,m);} if(m[duty]) return m[duty];
  const n=32, re=new Float32Array(n), im=new Float32Array(n); for(let k=1;k<n;k++){ im[k]=0; re[k]=(2/(k*Math.PI))*Math.sin(k*Math.PI*duty); }
  return m[duty]=ctx.createPeriodicWave(re,im); }
const noiseB=new WeakMap();
function noise(ctx){ let b=noiseB.get(ctx); if(b) return b; b=ctx.createBuffer(1,ctx.sampleRate*1,ctx.sampleRate); const d=b.getChannelData(0); let s=7; for(let i=0;i<d.length;i++){ s=(s*16807)%2147483647; d[i]=(s/2147483647)*2-1; } noiseB.set(ctx,b); return b; }
function env(ctx,g,t,a,d,v,rel=.02){ g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v,t+a); g.gain.exponentialRampToValueAtTime(Math.max(v*.02,1e-4),t+a+d); g.gain.linearRampToValueAtTime(0,t+a+d+rel); }
function osc(ctx,dest,type,f,t,dur,v,{duty=.5,slide=0,a=.004}={}){ const o=ctx.createOscillator(), g=ctx.createGain();
  if(type==='sq') o.setPeriodicWave(pw(ctx,duty)); else o.type=type; o.frequency.setValueAtTime(f,t); if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(20,f*slide),t+dur);
  env(ctx,g,t,a,dur,v); o.connect(g); g.connect(dest); o.start(t); o.stop(t+dur+.05); }
function nz(ctx,dest,t,dur,v,{hp=6000,lp=0,bp=0}={}){ const s=ctx.createBufferSource(); s.buffer=noise(ctx); const g=ctx.createGain(); let n=s;
  if(hp){const f=ctx.createBiquadFilter(); f.type='highpass'; f.frequency.value=hp; n.connect(f); n=f;}
  if(bp){const f=ctx.createBiquadFilter(); f.type='bandpass'; f.frequency.value=bp; f.Q.value=1.2; n.connect(f); n=f;}
  if(lp){const f=ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=lp; n.connect(f); n=f;}
  env(ctx,g,t,.002,dur,v); n.connect(g); g.connect(dest); s.start(t, Math.random()*.5); s.stop(t+dur+.05); }
function kick(ctx,d,t,v=.5){ osc(ctx,d,'sine',150,t,.22,v,{slide:.27}); }
function snare(ctx,d,t,v=.22){ nz(ctx,d,t,.14,v,{hp:1200}); osc(ctx,d,'triangle',190,t,.08,v*.6,{slide:.6}); }
function hat(ctx,d,t,v=.05){ nz(ctx,d,t,.03,v,{hp:7000}); }
function cowbell(ctx,d,t,f,v=.085){ osc(ctx,d,'sq',f,t,.11,v,{duty:.5}); osc(ctx,d,'sq',f*1.48,t,.09,v*.7,{duty:.25}); }

// chords as midi triads; D minor world
const Dm=[50,53,57], Bb=[46,50,53], C=[48,52,55], A=[45,49,52], F=[41,45,48], Gm=[43,46,50], Eb=[51,55,58], Am=[45,48,52];
export const TRACKS={
  title:{bpm:96, prog:[Dm,Bb,F,C], bass:'x...x...x...x.x.', arp:[0,1,2,1], arpDiv:2, duty:.25, drums:'soft', lead:.3, pad:1},
  hub:{bpm:110, prog:[Dm,Bb,F,C], bass:'x..x..x.x..x..x.', arp:[0,1,2,3,2,1], arpDiv:4, duty:.125, drums:'hub', lead:.5, pad:.6},
  forest:{bpm:84, prog:[Dm,Am,Bb,F], bass:'x.......x.......', arp:[0,2,1,2], arpDiv:2, duty:.5, drums:'none', lead:.25, pad:1, crickets:1},
  relay:{bpm:100, prog:[Dm,Eb,Dm,Eb], bass:'x.x.x.x.x.x.x.x.', arp:[0,1,0,2], arpDiv:4, duty:.125, drums:'relay', lead:.2, pad:.7, drone:1},
  battle:{bpm:142, prog:[Dm,C,Bb,A], bass:'x.xxx.xxx.xxx.xx', arp:[0,1,2,1,0,2], arpDiv:4, duty:.25, drums:'battle', lead:.7, pad:.3},
  boss:{bpm:152, prog:[Dm,Eb,C,A], bass:'xxx.xxx.xx.xxx.x', arp:[0,2,1,3], arpDiv:4, duty:.125, drums:'battle', lead:.8, pad:.4, drone:1},
  fiber:{bpm:118, prog:[Dm,Gm,Dm,A], bass:'x.x...x.x.x...x.', arp:[0,1,2,1,2,0,1,2], arpDiv:4, duty:.125, drums:'hub', lead:.35, pad:.5},
  clock:{bpm:90, prog:[Dm,Bb,Gm,A], bass:'x...x...x...x...', arp:[0,2,1,2], arpDiv:4, duty:.25, drums:'soft', lead:.4, pad:.8},
  streets:{bpm:112, prog:[Am,F,C,Gm], bass:'x..x..x...x..x..', arp:[0,1,2,1], arpDiv:4, duty:.125, drums:'hub', lead:.4, pad:.6},
  foundry:{bpm:128, prog:[Dm,Eb,Dm,C], bass:'xx.xx.xxx.xx.x.x', arp:[0,2,0,1], arpDiv:4, duty:.25, drums:'battle', lead:.3, pad:.4, drone:1},
  caves:{bpm:76, prog:[Dm,Eb,Bb,A], bass:'x.......x...x...', arp:[0,1,2], arpDiv:2, duty:.5, drums:'none', lead:.2, pad:1, drone:1},
  mirrors:{bpm:96, prog:[Dm,Dm,Eb,A], bass:'x...x.x.x...x.x.', arp:[2,1,0,1], arpDiv:4, duty:.125, drums:'relay', lead:.45, pad:.7},
  deep:{bpm:70, prog:[Dm,F,Bb,Am], bass:'x...............', arp:[0,1,2,1], arpDiv:2, duty:.5, drums:'none', lead:.2, pad:1.2, crickets:0},
  abyss:{bpm:66, prog:[Dm,Eb,Gm,A], bass:'x.......x...x...', arp:[0,2,1,0], arpDiv:2, duty:.25, drums:'soft', lead:.35, pad:1.3, drone:1},
  skyline:{bpm:124, prog:[Dm,Bb,C,A], bass:'x.x.x.xxx.x.x.xx', arp:[0,1,2,3,2,1,2,0], arpDiv:4, duty:.125, drums:'hub', lead:.6, pad:.5},
  citadel:{bpm:148, prog:[Dm,Bb,Eb,A], bass:'xx.xx.xxx.xx.xxx', arp:[0,2,1,3,2,1,3,0], arpDiv:4, duty:.125, drums:'battle', lead:.8, pad:.6, drone:1},
  phonk:{bpm:144, prog:[Dm,Eb,Dm,Bb], bass:'x.x.xx.xx.x.xx.x', arp:[0,2,1,2], arpDiv:4, duty:.25, drums:'phonk', lead:.85, pad:.4, phonk:1},
  archon:{bpm:158, prog:[Dm,Eb,Gm,A], bass:'xxx.xxx.xxxxxxx.', arp:[0,2,1,3,2,0,3,1], arpDiv:4, duty:.125, drums:'phonk', lead:.95, pad:.5, drone:1, phonk:1},
  stack:{bpm:136, prog:[Dm,Bb,C,A], bass:'x.xxx.x.x.xxx.xx', arp:[0,1,2,3,1,2], arpDiv:4, duty:.25, drums:'battle', lead:.75, pad:.6},
  loom:{bpm:132, prog:[Dm,F,Eb,A], bass:'x..xx..xx..xx.x.', arp:[0,2,1,3,2,0], arpDiv:4, duty:.25, drums:'relay', lead:.7, pad:.9, drone:1},
  vault:{bpm:102, prog:[Gm,Dm,Eb,A], bass:'x..x..x.x...x.x.', arp:[0,2,1,3,0,1,2,1], arpDiv:4, duty:.25, drums:'soft', lead:.55, pad:1.1, drone:1},
  astral:{bpm:120, prog:[Dm,Bb,Eb,A], bass:'x..x.x..x..x.x.x', arp:[0,2,1,3,2,1,0,3], arpDiv:4, duty:.125, drums:'relay', lead:.65, pad:1.05, drone:1},
  omega:{bpm:134, prog:[Dm,Eb,C,A], bass:'xx.x.xx.xx.x.xxx', arp:[0,3,1,2,3,1,2,0], arpDiv:4, duty:.25, drums:'battle', lead:.78, pad:.7, drone:1},
  final:{bpm:160, prog:[Dm,Eb,Bb,A], bass:'xxxxxxx.xxxxxx.x', arp:[0,2,1,3,1,2], arpDiv:4, duty:.125, drums:'battle', lead:.9, pad:.4, drone:1},
  // GhostByte Sovereign Soundtrack Selection (2026-2027)
  synthwave:{bpm:116, prog:[Dm,Bb,F,C], bass:'x.x.x.x.x.x.x.x.', arp:[0,2,1,3,2,1,0,2], arpDiv:4, duty:.25, drums:'hub', lead:.62, pad:1.35, shimmer:1},
  cyberjazz:{bpm:88, prog:[Dm,Gm,Bb,A], bass:'x.....x...x...x.', arp:[0,1,2,3,1,2], arpDiv:2, duty:.5, drums:'soft', lead:.48, pad:1.4, shimmer:1},
  hermes_pulse:{bpm:128, prog:[Am,F,C,Gm], bass:'x..xx..xx..xx.x.', arp:[0,2,3,1,2,3,0,1], arpDiv:4, duty:.125, drums:'battle', lead:.72, pad:1.0, shimmer:1},
  ghost_choir:{bpm:78, prog:[Dm,F,C,Am], bass:'x.......x.......', arp:[0,2,1,3], arpDiv:2, duty:.5, drums:'none', lead:.38, pad:1.6, drone:1, shimmer:1},
  hyper_phonk:{bpm:146, prog:[Dm,Eb,Dm,A], bass:'x.x.xx.xx.x.xx.x', arp:[0,2,1,3,2,1], arpDiv:4, duty:.125, drums:'phonk', lead:.88, pad:.55, phonk:1},
  coastal_dawn:{bpm:108, prog:[F,C,Dm,Bb], bass:'x..x..x.x..x..x.', arp:[0,1,2,3,2,1,2,3], arpDiv:4, duty:.25, drums:'hub', lead:.58, pad:1.25, shimmer:1},
};
export const MUSIC_DECK=[
  {id:null, name:'Auto (District Default)'},
  {id:'synthwave', name:'Midnight Lattice · Synthwave (116 BPM)'},
  {id:'cyberjazz', name:'06:12 Rain Lounge · Lo-Fi Cyber (88 BPM)'},
  {id:'hermes_pulse', name:'Hermes Protocol · Nous Drive (128 BPM)'},
  {id:'ghost_choir', name:'GhostByte Sanctum · Neural Choir (78 BPM)'},
  {id:'hyper_phonk', name:'ZothOS Kernel · Hyper Phonk (146 BPM)'},
  {id:'coastal_dawn', name:'757 Coastal Dawn · Horizon Arps (108 BPM)'},
];
function hsh(n){ n=Math.sin(n*127.1)*43758.5453; return n-Math.floor(n); }
const VOICE_MIDI={
  me:69, vigil:64, kitsune:76, ignis:57, kai:74, nexus:67, kraken:55, chronos:62, athena:71,
  lycan:58, onyx:66, leviathan:52, aether:79, ghostbyte:72, scorpius:65, draco:56, mercury:77,
  'radical-minion':81, 'pixel-shiba':78, 'pixel-neko':80, aquila:75, copy:68,
  relay4:48, sandglass:53, hunter:46, blank:45
};
// schedule one 16th step
export function step(ctx,dest,name,i,t){
  const tr=TRACKS[name]; if(!tr) return; const s16=60/tr.bpm/4, bar=Math.floor(i/16)%tr.prog.length, ch=tr.prog[bar], k=i%16;
  const chain=(typeof window!=='undefined'&&window.G&&window.G.B&&window.G.B.chain)||0;
  if(tr.bass[k]==='x') osc(ctx,dest,'triangle',N(ch[0]-12),t,s16*1.6,.32);
  const ad=16/(tr.arpDiv*4); if(k%Math.max(1,Math.round(ad))===0){ const ai=Math.floor(k/ad)%tr.arp.length; const nn=tr.arp[ai]; const m=nn<3?ch[nn]+12:ch[0]+24; osc(ctx,dest,'sq',N(m),t,s16*.9,.07,{duty:tr.duty});
    if(chain>=3&&(name==='battle'||name==='boss')) osc(ctx,dest,'sq',N(m+12),t,s16*.55,.045,{duty:.125}); }
  if(tr.pad && k===0){ ch.forEach((m,j)=>{ const o=ctx.createOscillator(), g=ctx.createGain(), f=ctx.createBiquadFilter(); o.type='sawtooth'; o.frequency.value=N(m)*(1+(j-1)*.003); f.type='lowpass'; f.frequency.value=tr.shimmer?1400:900;
      const d=s16*16; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.022*tr.pad,t+d*.3); g.gain.linearRampToValueAtTime(0,t+d); o.connect(f); f.connect(g); g.connect(dest); o.start(t); o.stop(t+d+.05); }); }
  if(tr.shimmer && (k===0||k===8)){ osc(ctx,dest,'sine',N(ch[2]+24),t,s16*7,.032,{a:.08}); osc(ctx,dest,'triangle',N(ch[0]+12),t,s16*6,.04,{a:.04}); }
  if(tr.drone && k===0){ osc(ctx,dest,'sq',N(38)*1.003,t,s16*16,.035,{duty:.5,a:.4}); osc(ctx,dest,'sq',N(39),t,s16*16,.02,{duty:.125,a:.6}); }
  if(tr.lead && (k===0||k===6||k===10) && hsh(i*1.7+bar)<tr.lead){ const sc=[0,2,3,5,7,8,10]; const m=62+sc[Math.floor(hsh(i*3.3)*7)]+(hsh(i)>.7?12:0); osc(ctx,dest,'sq',N(m),t,s16*(k===0?3:1.6),.06,{duty:.5}); }
  const d=tr.drums;
  if(tr.phonk && k%2===0){ const cb=[62,62,65,69,68,65,62,57][(k/2)%8]; cowbell(ctx,dest,t,N(cb+(bar%2?12:0)),.075); }
  if(d==='phonk'){ if(k===0||k===3||k===6||k===10||k===12) kick(ctx,dest,t,.58); if(k===4||k===12) snare(ctx,dest,t,.26); hat(ctx,dest,t,k%2?.04:.06); }
  if(d==='hub'){ if(k%8===0) kick(ctx,dest,t,.35); if(k%8===4) snare(ctx,dest,t,.12); if(k%2===0) hat(ctx,dest,t,.03); }
  if(d==='battle'){ if(k%4===0) kick(ctx,dest,t,.45); if(k%8===4) snare(ctx,dest,t,.2); hat(ctx,dest,t,k%2?(chain>=3?.038:.02):.045); }
  if(d==='relay'){ if(k===0||k===10) kick(ctx,dest,t,.4); if(k===8) snare(ctx,dest,t,.16); if(k%4===2) nz(ctx,dest,t,.05,.03,{bp:2400}); }
  if(d==='soft'){ if(k===0) kick(ctx,dest,t,.2); if(k%4===2) hat(ctx,dest,t,.02); }
  if(tr.crickets && k%8===3 && hsh(i*.37)>.4){ for(let r=0;r<3;r++) osc(ctx,dest,'sine',4200+hsh(i)*600,t+r*.045,.02,.01); }
}
export const SFX={
  blip:(c,d,t)=>osc(c,d,'sq',N(84),t,.03,.05,{duty:.25}),
  talk:(c,d,t)=>{ const spk=(typeof window!=='undefined'&&window.G&&window.G.dlg&&window.G.dlg.cur&&window.G.dlg.cur.s)||'me'; const base=VOICE_MIDI[spk]||72; const boss=base<55; osc(c,d,boss?'sawtooth':'sq',N(base+Math.floor(Math.random()*5)),t,boss?.038:.025,.028,{duty:base>74?.25:.125}); },
  move:(c,d,t)=>osc(c,d,'sq',N(79),t,.03,.04,{duty:.25}),
  confirm:(c,d,t)=>{osc(c,d,'sq',N(81),t,.05,.07,{duty:.25}); osc(c,d,'sq',N(88),t+.05,.08,.07,{duty:.25});},
  cancel:(c,d,t)=>{osc(c,d,'sq',N(76),t,.05,.06); osc(c,d,'sq',N(69),t+.05,.08,.06);},
  hit:(c,d,t)=>{nz(c,d,t,.09,.25,{hp:800}); osc(c,d,'sq',220,t,.08,.12,{slide:.4});},
  crit:(c,d,t)=>{nz(c,d,t,.15,.3,{hp:500}); osc(c,d,'sq',660,t,.18,.12,{slide:.25,duty:.125}); osc(c,d,'sq',N(93),t+.02,.1,.06);},
  hurt:(c,d,t)=>{osc(c,d,'sawtooth',160,t,.2,.18,{slide:.4}); nz(c,d,t,.12,.15,{lp:1500,hp:0});},
  block:(c,d,t)=>{osc(c,d,'sq',N(96),t,.04,.08,{duty:.125}); osc(c,d,'triangle',N(84),t,.12,.15);},
  heal:(c,d,t)=>{[72,76,79,84].forEach((m,i)=>osc(c,d,'triangle',N(m),t+i*.06,.12,.12));},
  zap:(c,d,t)=>{osc(c,d,'sq',1200,t,.25,.09,{slide:.08,duty:.125}); nz(c,d,t,.2,.08,{bp:3000});},
  glitch:(c,d,t)=>{for(let i=0;i<6;i++) osc(c,d,'sq',200+Math.random()*1800,t+i*.025,.02,.06,{duty:.125}); nz(c,d,t,.15,.1,{hp:3000});},
  encounter:(c,d,t)=>{for(let i=0;i<8;i++) osc(c,d,'sq',N(60+((i*5)%12)+(i%2)*12),t+i*.04,.04,.07,{duty:.25}); nz(c,d,t+.3,.25,.12,{hp:1500});},
  level:(c,d,t)=>{[62,65,69,74,77,81,86].forEach((m,i)=>osc(c,d,'sq',N(m),t+i*.07,.14,.08,{duty:.25}));},
  win:(c,d,t)=>{[62,65,69,74].forEach((m,i)=>osc(c,d,'sq',N(m),t+i*.12,.25,.08,{duty:.25})); osc(c,d,'triangle',N(50),t,.9,.2);},
  loot:(c,d,t)=>{osc(c,d,'sq',N(88),t,.05,.06,{duty:.125}); osc(c,d,'sq',N(93),t+.06,.1,.06,{duty:.125});},
  save:(c,d,t)=>{[74,81,86].forEach((m,i)=>osc(c,d,'triangle',N(m),t+i*.09,.2,.12));},
  door:(c,d,t)=>{osc(c,d,'sq',N(50),t,.4,.08,{slide:2,duty:.5}); nz(c,d,t,.4,.06,{bp:900});},
  charge:(c,d,t)=>osc(c,d,'sq',200,t,.5,.07,{slide:4,duty:.125}),
  boom:(c,d,t)=>{kick(c,d,t,.6); nz(c,d,t,.6,.3,{hp:0,lp:900});},
  sleep:(c,d,t)=>{[69,65,62,57].forEach((m,i)=>osc(c,d,'triangle',N(m),t+i*.25,.4,.12));},
  step:(c,d,t)=>nz(c,d,t,.02,.02,{bp:1800}),
  red:(c,d,t)=>{osc(c,d,'sawtooth',N(38),t,.5,.12,{a:.05}); osc(c,d,'sawtooth',N(39),t,.5,.1,{a:.05});},
  // v0.8.0 crisp tactile procedural SFX
  parry:(c,d,t)=>{
    osc(c,d,'triangle',N(86),t,.06,.14,{a:.002});
    osc(c,d,'sq',N(93),t+.012,.09,.09,{duty:.125,a:.002});
    osc(c,d,'sine',N(98),t+.035,.18,.11,{a:.004});
    nz(c,d,t,.05,.09,{hp:5200});
  },
  pickup:(c,d,t)=>{
    osc(c,d,'triangle',N(81),t,.06,.1,{a:.003});
    osc(c,d,'sine',N(88),t+.05,.12,.11,{a:.003});
    osc(c,d,'sq',N(93),t+.1,.08,.05,{duty:.25,a:.003});
  },
  levelup:(c,d,t)=>{
    [62,66,69,74,78,81,86].forEach((m,i)=>osc(c,d,'triangle',N(m),t+i*.06,.16,.11,{a:.004}));
    [74,78,81].forEach((m)=>osc(c,d,'sine',N(m),t+.42,.45,.075,{a:.02}));
  },
  warp:(c,d,t)=>{
    osc(c,d,'sine',240,t,.34,.11,{slide:3.4,a:.015});
    osc(c,d,'triangle',N(74),t+.08,.28,.075,{slide:1.5,a:.01});
    nz(c,d,t,.26,.07,{bp:2200});
  },
  ui_tap:(c,d,t)=>{
    osc(c,d,'sine',980,t,.024,.065,{slide:.72,a:.001});
  },
};

// District-aware gentle cyber-ambient drone chord voicings (MIDI notes)
export const DISTRICT_DRONES={
  hub:[50,57,62,64],       // Dsus2 / Dm9 urban hum
  forest:[53,60,64,69],    // Fmaj7 calm twilight woods
  relay:[50,51,57,62],     // Dm(b9) subterranean tension
  fiber:[50,55,62,65],     // Dm11 glass conduit shimmer
  clock:[43,50,55,58],     // Gm9 clockwork pulse
  streets:[45,52,55,60],   // Am7 rain-slick asphalt
  foundry:[38,45,50,53],   // Deep furnace D sub-fifth
  caves:[46,50,53,57],     // Bbmaj7 cavern echo
  mirrors:[45,52,57,64],   // A5/9 crystal reflection
  deep:[38,45,53,57],      // Abyssal trench drone
  abyss:[38,43,50,51],     // Void bass resonance
  skyline:[48,55,60,64],   // Cmaj7 neon altitude
  citadel:[38,45,50,56],   // Citadel tritone tension
  stack:[50,57,60,65],     // Infinite stack harmonic
  loom:[41,48,53,60],      // Quantum loom pad
  vault:[43,50,53,58],     // Chrono vault resonance
  astral:[48,55,62,67],    // Astral fifths shimmer
  omega:[38,45,51,57],     // Omega horizon drone
};

const AUDIO_MUTE_KEY='woz_audio_muted_v1';
let audioListeners=[];
let gestureArmed=false;

function readSavedMute(){
  try{ return localStorage.getItem(AUDIO_MUTE_KEY)==='1'; }catch(_){ return false; }
}
function persistMute(m){
  try{ localStorage.setItem(AUDIO_MUTE_KEY, m?'1':'0'); }catch(_){}
}

const HAPTIC_PATTERNS={
  crit:[16,24,26],
  parry:[12,18,22],
  heal:[10,16,14],
  levelup:[14,26,18,26,32],
  level:[14,26,18,26,32],
  warp:[12,20,16],
  pickup:10,
  hit:8,
  ui_tap:6,
};

export function tacticalHaptic(kind='ui_tap'){
  try{
    if(typeof window!=='undefined'){
      // Respect Controls modal haptics toggle when present
      try{
        const raw=localStorage.getItem('woz_controls_v1');
        if(raw){ const c=JSON.parse(raw); if(c&&c.haptics===false) return; }
      }catch(_){}
      if(window.ZothAndroid&&typeof window.ZothAndroid.haptic==='function'){
        window.ZothAndroid.haptic(String(kind));
        return;
      }
      if(typeof navigator!=='undefined'&&typeof navigator.vibrate==='function'){
        const pat=HAPTIC_PATTERNS[kind];
        if(pat) navigator.vibrate(pat);
      }
    }
  }catch(_){}
}

// ---------- live engine ----------
const initMuted=readSavedMute();
export const AU={
  ctx:null, master:null, music:null, sfx:null, droneGain:null, droneNodes:[],
  zoneId:'hub', track:null, lockedTrack:null, deckIdx:0, ducked:false,
  nextT:0, idx:0, on:!initMuted, musicOn:!initMuted, muted:initMuted,
  log:null, clock:()=>0, timer:null
};

export function isAudioMuted(){ return !!AU.muted; }

export function onAudioChange(fn){
  if(typeof fn==='function') audioListeners.push(fn);
}

function emitAudioChange(){
  audioListeners.forEach(fn=>{ try{ fn({muted:AU.muted,on:AU.on,musicOn:AU.musicOn}); }catch(_){} });
}

function applyMasterGain(){
  if(!AU.ctx) return;
  const now=AU.ctx.currentTime;
  if(AU.master) AU.master.gain.setTargetAtTime(AU.muted?0:1, now, .04);
  if(AU.music){
    const target=(!AU.muted&&AU.musicOn)?(AU.ducked?.14:.55):0;
    AU.music.gain.setTargetAtTime(target, now, .06);
  }
  if(AU.droneGain){
    const dTarget=(!AU.muted&&AU.musicOn)?(AU.ducked?.045:.11):0;
    AU.droneGain.gain.setTargetAtTime(dTarget, now, .18);
  }
}

export function setAudioMuted(muted){
  AU.muted=!!muted;
  AU.on=!AU.muted;
  AU.musicOn=!AU.muted;
  persistMute(AU.muted);
  if(!AU.muted) initAudio();
  applyMasterGain();
  if(typeof window!=='undefined'&&window.G&&window.G.settings){
    window.G.settings.music=AU.musicOn;
    window.G.settings.sfx=AU.on;
  }
  emitAudioChange();
  if(!AU.muted) sfx('ui_tap');
  return AU.muted;
}

export function toggleAudio(){
  return setAudioMuted(!AU.muted);
}

function rebuildDistrictDrone(){
  if(!AU.ctx||!AU.droneGain) return;
  const now=AU.ctx.currentTime;
  // Cleanly release old drone oscillators
  AU.droneNodes.forEach(({o,g})=>{
    try{
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now+.35);
      o.stop(now+.4);
    }catch(_){}
  });
  AU.droneNodes=[];
  const chord=DISTRICT_DRONES[AU.zoneId]||DISTRICT_DRONES.hub;
  chord.forEach((midi,idx)=>{
    try{
      const o=AU.ctx.createOscillator();
      const g=AU.ctx.createGain();
      o.type=idx===0?'sine':'triangle';
      const detune=(idx-1.5)*3.2;
      o.frequency.setValueAtTime(N(midi), now);
      o.detune.setValueAtTime(detune, now);
      const voiceVol=idx===0?.34:.18;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(voiceVol, now+.6);
      o.connect(g);
      g.connect(AU.droneGain);
      o.start(now);
      AU.droneNodes.push({o,g});
    }catch(_){}
  });
}

export function setDistrictDrone(zoneId){
  const clean=String(zoneId||'hub');
  if(AU.zoneId===clean && AU.droneNodes.length>0) return;
  AU.zoneId=clean;
  if(AU.ctx) rebuildDistrictDrone();
}

export function armAudioGestureUnlock(){
  if(gestureArmed||typeof window==='undefined') return;
  gestureArmed=true;
  const unlock=()=>{
    initAudio();
    if(AU.ctx&&AU.ctx.state==='running'){
      window.removeEventListener('pointerdown',unlock,true);
      window.removeEventListener('touchstart',unlock,true);
      window.removeEventListener('keydown',unlock,true);
    }
  };
  window.addEventListener('pointerdown',unlock,true);
  window.addEventListener('touchstart',unlock,true);
  window.addEventListener('keydown',unlock,true);
}

export function duckMusic(on){
  AU.ducked=!!on;
  applyMasterGain();
}

export function cycleMusicDeck(){ AU.deckIdx=(AU.deckIdx+1)%MUSIC_DECK.length; const item=MUSIC_DECK[AU.deckIdx]; AU.lockedTrack=item.id; if(item.id){ music(item.id,true); } else if(typeof window!=='undefined'&&window.G&&window.G.zone){ music(window.G.zone.music,true); } return item; }

export function initAudio(){
  if(AU.ctx){
    if(AU.ctx.state==='suspended'){ try{ AU.ctx.resume(); }catch(_){} }
    applyMasterGain();
    return;
  }
  try{
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC) return;
    AU.ctx=new AC();
  }catch(_){ return; }
  const comp=AU.ctx.createDynamicsCompressor();
  comp.connect(AU.ctx.destination);
  AU.master=AU.ctx.createGain();
  AU.master.gain.value=AU.muted?0:1;
  AU.master.connect(comp);

  AU.music=AU.ctx.createGain();
  AU.music.gain.value=(!AU.muted&&AU.musicOn)?(AU.ducked?.14:.55):0;
  AU.music.connect(AU.master);

  AU.sfx=AU.ctx.createGain();
  AU.sfx.gain.value=.8;
  AU.sfx.connect(AU.master);

  const droneLp=AU.ctx.createBiquadFilter();
  droneLp.type='lowpass';
  droneLp.frequency.value=620;
  droneLp.Q.value=0.7;
  AU.droneGain=AU.ctx.createGain();
  AU.droneGain.gain.value=(!AU.muted&&AU.musicOn)?(AU.ducked?.045:.11):0;
  AU.droneGain.connect(droneLp);
  droneLp.connect(AU.master);
  rebuildDistrictDrone();

  AU.timer=setInterval(tick,25);
}

function tick(){ const c=AU.ctx; if(!c||!AU.track||!AU.musicOn||AU.muted) return; const tr=TRACKS[AU.track]; if(!tr) return; const s16=60/tr.bpm/4;
  if(AU.nextT<c.currentTime) AU.nextT=c.currentTime+.05;
  while(AU.nextT<c.currentTime+.18){ step(c,AU.music,AU.track,AU.idx,AU.nextT); AU.idx++; AU.nextT+=s16; } }

export function music(name,force=false){ const eff=(!force&&AU.lockedTrack&&name!==null)?AU.lockedTrack:name; if(AU.log && AU.track!==eff) AU.log.push({t:AU.clock(),type:'music',name:eff}); if(AU.track===eff) return; AU.track=eff; AU.idx=0; if(AU.ctx) AU.nextT=AU.ctx.currentTime+.08; }

export function sfx(name){
  if(AU.log) AU.log.push({t:AU.clock(),type:'sfx',name});
  if(['crit','parry','heal','level','levelup','warp'].includes(name)){
    tacticalHaptic(name);
  }
  if(!AU.ctx||!AU.on||AU.muted||AU.log) return;
  const f=SFX[name];
  if(f){
    try{ f(AU.ctx,AU.sfx,AU.ctx.currentTime+.005); }catch(_){}
  }
}
// ---------- offline render for gameplay captures ----------
export async function renderLog(log,dur){
  const sr=48000, c=new OfflineAudioContext(2,Math.ceil(sr*dur),sr); const comp=c.createDynamicsCompressor(); comp.connect(c.destination);
  const mg=c.createGain(); mg.gain.value=.55; mg.connect(comp); const sg=c.createGain(); sg.gain.value=.8; sg.connect(comp);
  const mus=log.filter(e=>e.type==='music');
  mus.forEach((m,j)=>{ const end=j+1<mus.length?mus[j+1].t:dur; const tr=TRACKS[m.name]; if(!tr) return; const s16=60/tr.bpm/4; let i=0; for(let t=m.t+.05;t<end;t+=s16,i++) step(c,mg,m.name,i,t); });
  log.filter(e=>e.type==='sfx').forEach(e=>{ const f=SFX[e.name]; if(f&&e.t<dur) f(c,sg,e.t+.005); });
  const buf=await c.startRendering();
  // 16-bit WAV
  const L=buf.getChannelData(0), R=buf.getChannelData(1), n=L.length, ab=new ArrayBuffer(44+n*4), v=new DataView(ab);
  const ws=(o,s)=>{for(let i=0;i<s.length;i++) v.setUint8(o+i,s.charCodeAt(i));};
  ws(0,'RIFF'); v.setUint32(4,36+n*4,true); ws(8,'WAVE'); ws(12,'fmt '); v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,2,true); v.setUint32(24,sr,true); v.setUint32(28,sr*4,true); v.setUint16(32,4,true); v.setUint16(34,16,true); ws(36,'data'); v.setUint32(40,n*4,true);
  for(let i=0;i<n;i++){ v.setInt16(44+i*4,Math.max(-1,Math.min(1,L[i]))*32767,true); v.setInt16(46+i*4,Math.max(-1,Math.min(1,R[i]))*32767,true); }
  let s=''; const u8=new Uint8Array(ab); for(let i=0;i<u8.length;i+=32768) s+=String.fromCharCode.apply(null,u8.subarray(i,i+32768)); return btoa(s);
}
