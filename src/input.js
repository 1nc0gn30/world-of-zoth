// Keyboard + mouse drag + multi-touch look & ergonomic virtual thumbstick + persisted Controls Settings.
export const KEYMAP={ KeyW:'up',ArrowUp:'up',KeyS:'down',ArrowDown:'down',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',
  Enter:'confirm',Space:'confirm',KeyE:'confirm',KeyF:'confirm', Escape:'pause',Backspace:'back',KeyX:'back',
  KeyJ:'quests',KeyI:'items',KeyP:'party',KeyQ:'rotl',KeyR:'rotr',ShiftLeft:'run',ShiftRight:'run',Tab:'pause',
  Digit1:'n1',Digit2:'n2',Digit3:'n3',Digit4:'n4',Digit5:'n5',Digit6:'n6',KeyM:'map', KeyC:'dash', KeyV:'dash', ControlLeft:'crouch',
  KeyG:'ghost', KeyB:'bgm', KeyH:'gfx', KeyT:'camview', KeyN:'voice', KeyO:'ops' };
export const DEFAULT_KEYS={...KEYMAP};
try{ const saved=JSON.parse(localStorage.getItem('woz.keys')||'null'); if(saved&&typeof saved==='object') Object.assign(KEYMAP,saved); }catch(e){}

export const CTL_STORAGE_KEY='woz.controls.v1';
export const DEFAULT_CTL={
  touchMode:'auto',      // 'auto' | 'on' | 'off'
  stickSens:1.0,         // 0.5 .. 2.0
  stickDeadzone:0.14,    // 0.05 .. 0.30
  lookSens:1.0,          // 0.4 .. 2.5
  scale:1.0,             // 0.75 .. 1.35
  leftHanded:false,      // flips virtual stick & right-side action/look layout
  haptics:true,          // tactile micro-vibration on touch taps
  autoHideHints:false,   // fade control hints when idle/exploring
  invertY:false,         // invert camera pitch drag
};
export const CTL={...DEFAULT_CTL};
const ctlListeners=new Set();

function loadCtl(){
  try{
    const saved=JSON.parse(localStorage.getItem(CTL_STORAGE_KEY)||'null');
    if(saved&&typeof saved==='object'){
      if(['auto','on','off'].includes(saved.touchMode)) CTL.touchMode=saved.touchMode;
      if(typeof saved.stickSens==='number') CTL.stickSens=Math.max(0.5,Math.min(2.0,saved.stickSens));
      if(typeof saved.stickDeadzone==='number') CTL.stickDeadzone=Math.max(0.05,Math.min(0.30,saved.stickDeadzone));
      if(typeof saved.lookSens==='number') CTL.lookSens=Math.max(0.4,Math.min(2.5,saved.lookSens));
      if(typeof saved.scale==='number') CTL.scale=Math.max(0.75,Math.min(1.35,saved.scale));
      if(typeof saved.leftHanded==='boolean') CTL.leftHanded=saved.leftHanded;
      if(typeof saved.haptics==='boolean') CTL.haptics=saved.haptics;
      if(typeof saved.autoHideHints==='boolean') CTL.autoHideHints=saved.autoHideHints;
      if(typeof saved.invertY==='boolean') CTL.invertY=saved.invertY;
    }
  }catch(e){}
}
loadCtl();

export function saveControls(){
  try{ localStorage.setItem(CTL_STORAGE_KEY,JSON.stringify(CTL)); }catch(e){}
  ctlListeners.forEach(fn=>{ try{ fn(CTL); }catch(e){} });
}
export function resetControls(){
  Object.assign(CTL,DEFAULT_CTL);
  saveControls();
}
export function onControlsChange(fn){
  ctlListeners.add(fn);
  return ()=>ctlListeners.delete(fn);
}
export function haptic(ms=12){
  if(!CTL.haptics) return;
  try{ if(navigator&&typeof navigator.vibrate==='function') navigator.vibrate(ms); }catch(e){}
}

const isTouchCapable=()=>('ontouchstart' in window)||navigator.maxTouchPoints>0||/android=1/i.test(location.search)||/android|iphone|ipad/i.test(navigator.userAgent);

export const IN={
  held:new Set(),
  pressed:new Set(),
  drag:{dx:0,dy:0},
  wheel:0,
  pointer:null,
  clicks:[],
  stick:{x:0,y:0,active:false,id:null,ox:0,oy:0},
  camStick:{x:0,y:0,active:false,id:null,ox:0,oy:0},
  touch:isTouchCapable(),
  wantStick:false,
  toggleRun:false,
  kbRun:false,
  lastUse:performance.now(),
  modalBlocked:false,
};

export function isTouchActive(){
  if(CTL.touchMode==='on') return true;
  if(CTL.touchMode==='off') return false;
  return IN.touch || isTouchCapable();
}

export function press(a){ IN.pressed.add(a); IN.lastUse=performance.now(); }

export function resetInputLocks(){
  IN.held.clear();
  IN.pressed.clear();
  IN.clicks.length=0;
  IN.drag.dx=0;
  IN.drag.dy=0;
  IN.wheel=0;
  IN.stick={x:0,y:0,active:false,id:null,ox:0,oy:0};
  IN.camStick={x:0,y:0,active:false,id:null,ox:0,oy:0};
  if(document.pointerLockElement && document.exitPointerLock){
    try{ document.exitPointerLock(); }catch(e){}
  }
  const scr=document.getElementById('screen');
  if(scr && document.activeElement!==scr && !(document.activeElement && (document.activeElement.tagName==='INPUT'||document.activeElement.tagName==='TEXTAREA'))){
    try{ scr.focus({preventScroll:true}); }catch(e){}
  }
}

export function initInput(canvas, toCanvas){
  addEventListener('keydown',e=>{
    if(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.tagName==='SELECT')) return;
    if(IN.modalBlocked && e.code!=='Escape') return;
    if(e.code==='Escape' && typeof window.__zothHandleEscape==='function'){
      if(window.__zothHandleEscape(e)) return;
    }
    const a=KEYMAP[e.code]; if(!a) return;
    if(['Space','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Backspace'].includes(e.code)) e.preventDefault();
    if(!e.repeat || ['up','down','left','right'].includes(a)) { if(!IN.held.has(a)||e.repeat) IN.pressed.add(a); }
    IN.held.add(a);
    if(a==='run') IN.kbRun=true;
    if(e.code==='Space'){ if(!e.repeat) IN.pressed.add('jump'); IN.held.add('jump'); }
    IN.lastUse=performance.now();
  });
  addEventListener('keyup',e=>{
    const a=KEYMAP[e.code];
    if(a){ IN.held.delete(a); if(a==='run') IN.kbRun=false; }
    if(e.code==='Space') IN.held.delete('jump');
  });
  addEventListener('blur',()=>{ resetInputLocks(); IN.kbRun=false; });

  // Multi-touch safe pointer tracking on the game canvas (DOM touch stick & HUD buttons stopPropagation separately)
  const drags=new Map(); // pointerId -> {x,y,sx,sy,moved,isTouch}
  let lookId=null;

  canvas.addEventListener('pointerdown',e=>{
    if(IN.modalBlocked) return;
    try{ canvas.setPointerCapture(e.pointerId); }catch(_){}
    const p=toCanvas(e);
    IN.pointer=p;
    IN.lastUse=performance.now();
    if(e.pointerType==='touch') IN.touch=true;
    drags.set(e.pointerId,{x:p.x,y:p.y,sx:p.x,sy:p.y,moved:0,isTouch:e.pointerType==='touch'});
    if(lookId===null) lookId=e.pointerId;
  });

  canvas.addEventListener('pointermove',e=>{
    const p=toCanvas(e);
    IN.pointer=p;
    if(IN.modalBlocked) return;
    const d=drags.get(e.pointerId);
    if(!d) return;
    const ddx=p.x-d.x, ddy=p.y-d.y;
    d.moved+=Math.abs(ddx)+Math.abs(ddy);
    d.x=p.x; d.y=p.y;
    // Smooth deadzone threshold before engaging drag-to-look so taps stay crisp
    if(e.pointerId===lookId && d.moved>3){
      const sens=d.isTouch?(CTL.lookSens*1.18):CTL.lookSens;
      IN.drag.dx+=ddx*sens;
      IN.drag.dy+=ddy*sens*(CTL.invertY?-1:1);
      IN.lastUse=performance.now();
    }
  });

  const up=e=>{
    const d=drags.get(e.pointerId);
    if(d){
      drags.delete(e.pointerId);
      if(e.pointerId===lookId){
        lookId=drags.size?drags.keys().next().value:null;
      }
      if(!IN.modalBlocked && d.moved<14){
        IN.clicks.push({x:d.sx,y:d.sy});
      }
    }
  };
  canvas.addEventListener('pointerup',up);
  canvas.addEventListener('pointercancel',up);
  canvas.addEventListener('wheel',e=>{
    if(IN.modalBlocked) return;
    IN.wheel+=Math.sign(e.deltaY);
    e.preventDefault();
  },{passive:false});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
}

export function axis(){
  if(IN.modalBlocked) return {x:0,y:0};
  let x=0,y=0;
  if(IN.held.has('left')) x-=1;
  if(IN.held.has('right')) x+=1;
  if(IN.held.has('up')) y+=1;
  if(IN.held.has('down')) y-=1;
  if(IN.stick.active){
    const sx=IN.stick.x, sy=IN.stick.y;
    const mag=Math.hypot(sx,sy);
    const dz=CTL.stickDeadzone;
    if(mag>dz){
      const remapped=Math.min(1,((mag-dz)/(1-dz))*CTL.stickSens);
      x+=(sx/mag)*remapped;
      y-=(sy/mag)*remapped;
    }
  }
  const l=Math.hypot(x,y);
  if(l>1){ x/=l; y/=l; }
  return {x,y};
}

export function camAxis(){
  if(IN.modalBlocked || !IN.camStick.active) return {x:0,y:0};
  const sx=IN.camStick.x, sy=IN.camStick.y;
  const mag=Math.hypot(sx,sy);
  const dz=CTL.stickDeadzone;
  if(mag<=dz) return {x:0,y:0};
  // Curved quadratic-ish ramp: fine precision near center, brisk turn at outer rim
  const norm=Math.min(1,(mag-dz)/(1-dz));
  const curved=Math.pow(norm,1.3)*CTL.lookSens;
  return {
    x:(sx/mag)*curved,
    y:(sy/mag)*curved*(CTL.invertY?-1:1)
  };
}

export function took(a){ if(IN.pressed.has(a)){ IN.pressed.delete(a); return true; } return false; }
export function endFrame(){ IN.pressed.clear(); IN.drag.dx=IN.drag.dy=0; IN.wheel=0; IN.clicks.length=0; }

// Gamepad (standard mapping): A confirm/jump, B back, X dissipate, Y map, Start menu, LB/RB camera, left stick move
const PADMAP={0:['confirm','jump'],1:['back'],2:['dash'],3:['map'],9:['pause'],4:['rotl'],5:['rotr'],12:['up'],13:['down'],14:['left'],15:['right'],10:['run']};
let padPrev={};
export function pollPad(){
  const gp=navigator.getGamepads?[...navigator.getGamepads()].find(g=>g):null;
  if(!gp) return;
  for(const [i,acts] of Object.entries(PADMAP)){
    const on=gp.buttons[i]&&gp.buttons[i].pressed;
    for(const a of acts){
      if(on&&!padPrev[i]) IN.pressed.add(a);
      if(on) IN.held.add(a);
      else if(padPrev[i]) IN.held.delete(a);
    }
    padPrev[i]=on;
  }
  const ax=gp.axes[0]||0, ay=gp.axes[1]||0;
  if(Math.hypot(ax,ay)>CTL.stickDeadzone){ IN.stick={...IN.stick,active:true,pad:true,x:ax,y:ay}; }
  else if(IN.stick.pad){ IN.stick={x:0,y:0,active:false,id:null}; }
  const rx=gp.axes[2]||0, ry=gp.axes[3]||0;
  if(Math.abs(rx)>0.18) IN.drag.dx+=rx*8*CTL.lookSens;
  if(Math.abs(ry)>0.18) IN.drag.dy+=ry*5*CTL.lookSens*(CTL.invertY?-1:1);
}
