'use strict';
(()=>{
const $=id=>document.getElementById(id), view=$('view'), ctx=view.getContext('2d');
const {PI,cos,sin,min,max,hypot}=Math, tau=2*PI;
const clamp=x=>max(0,min(1,x));
const icon=path=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+path+'</svg>';
const modes=[
  ['Orbit','Move to tilt the knot. Hold to swell the rings.', '<ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-45 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(45 12 12)"/>'],
  ['Air ink','Drag or pinch to draw. Release to lift the pen.', '<path d="M3 16C0 11 20-1 14 8S3 23 12 17 23 13 20 18"/>'],
  ['Gravity','Move to scatter the particles. Hold to pull them into orbit.', '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="1.5"/><circle cx="19" cy="9" r="2"/><circle cx="15" cy="19" r="1.5"/><circle cx="5" cy="16" r="1"/>'],
  ['Echo','Move to send out waves. Hold to make a standing wave.', '<path d="M2 13v-2m4 6V7m4 14V3m4 15V6m4 10V8m4 6v-4"/>'],
  ['Pulse','Touch the rings with your pointer or fingertip before time runs out.', '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/>']
];
const tones={Cobalt:'#2542ff',Berry:'#c51e69',Jade:'#008165',Carbon:'#18191d'};
let mode=0,tone=tones.Cobalt,paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
let w,h,t=0,yaw=0,pitch=0,force=0,prev=0,particles=[],ripples=[],lastRipple=-1;
let player={x:.5,y:.5,down:false}, active=false,dirty=true,toastTimer,audio,muted=true;
const ink=new Kinetic.Ink(), dialog=document.querySelector('dialog');
let game=new Kinetic.Sprint(), high=0;
try{high=Number(localStorage.getItem('kr-best'))||0}catch{}
function notify(msg){
  $('toast').textContent=msg;$('toast').hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3600);
}
function note(freq){
  if(!audio||muted)return;
  const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
  osc.frequency.value=freq;gain.gain.setValueAtTime(.06,now);
  gain.gain.exponentialRampToValueAtTime(.0001,now+.25);
  osc.connect(gain).connect(audio.destination);osc.start();osc.stop(now+.26);
}
function control(id,label,svg){
  const el=$(id);el.title=label;el.setAttribute('aria-label',label);el.innerHTML=icon(svg);
}
function soundUI(){
  control('sound',muted?'Turn on sound':'Mute sound','<path d="M3 9h4l5-4v14l-5-4H3z"/>'+(muted?'<path d="m16 10 5 5m0-5-5 5"/>':'<path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>'));
  $('sound').setAttribute('aria-pressed',String(!muted));
}
$('sound').onclick=()=>{
  try{audio??=new AudioContext();audio.resume();muted=!muted;soundUI();note(540)}
  catch{notify('Audio is unavailable in this browser.')}
};
function pause(state){
  paused=state;dirty=true;prev=0;
  control('pause',state?'Resume':'Pause',state?'<path d="M6 4v16l13-8Z"/>':'<path d="M8 5v14m8-14v14" stroke-width="3"/>');
}
$('pause').onclick=()=>pause(!paused);
function selectTone(c){
  tone=c;document.documentElement.style.setProperty('--accent',c);
  for(const el of $('colors').children)el.setAttribute('aria-pressed',String(el.dataset.color===c));
  dirty=true;note(460);
}
for(const [name,c] of Object.entries(tones)){
  const el=document.createElement('button');el.title=name;el.setAttribute('aria-label',name);
  el.dataset.color=c;el.style.setProperty('--tone',c);el.onclick=()=>selectTone(c);$('colors').append(el);
}
function choose(i){
  mode=i;active=false;player.down=false;ink.active=null;dirty=true;prev=0;
  if(tracker.running&&paused&&mode!==1)pause(false);
  for(const [j,b] of Array.from($('modes').children).entries())b.setAttribute('aria-pressed',String(j===mode));
  $('num').textContent='0'+(i+1)+' / 05';$('title').textContent=modes[i][0];$('hint').textContent=modes[i][1];
  $('undo').hidden=i!==1;$('game').hidden=i!==4;$('pause').hidden=i===1;
  if(i===4)scoreUI();
  note([294,330,392,440,523][i]);view.focus({preventScroll:true});
}
modes.forEach(([name,,shape],i)=>{
  const b=document.createElement('button');b.innerHTML=icon(shape);
  b.setAttribute('aria-label',name);b.onclick=()=>choose(i);$('modes').append(b);
});
function resize(){
  const scale=min(devicePixelRatio||1,2);
  w=view.clientWidth;h=view.clientHeight;
  view.width=Math.round(w*scale);view.height=Math.round(h*scale);
  ctx.setTransform(scale,0,0,scale,0,0);dirty=true;
}
new ResizeObserver(resize).observe(view);
function clear(){
  ink.clear();particles=[];ripples=[];lastRipple=-1;game=new Kinetic.Sprint();
  yaw=pitch=force=t=0;active=false;player={x:.5,y:.5,down:false};
  scoreUI();dirty=true;
}
$('reset').onclick=()=>{
  if(mode===1)ink.clear();
  else if(mode===2)particles=[];
  else if(mode===3){ripples=[];lastRipple=-1}
  else if(mode===4){game=new Kinetic.Sprint();scoreUI()}
  else{yaw=pitch=force=t=0;active=false}
  dirty=true;
};
$('undo').onclick=()=>{ink.undo();dirty=true};
$('save').onclick=()=>{
  const out=document.createElement('canvas');out.width=view.width;out.height=view.height;
  const g=out.getContext('2d');g.fillStyle='#f8f9f7';g.fillRect(0,0,out.width,out.height);g.drawImage(view,0,0);
  out.toBlob(blob=>{
    if(!blob)return notify('Image export unavailable.');
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);
    a.download='kinetic-'+modes[mode][0].toLowerCase().replace(' ','-')+'.png';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  });
};
function move(x,y,down){
  player={x:clamp(x),y:clamp(y),down};active=true;
  if(mode===1)ink.move(player.x,player.y,down,tone);
  if(mode===3&&!paused&&t-lastRipple>.085)addWave();
  if(!paused||mode===1)dirty=true;
}
function release(){player.down=false;ink.active=null}
function pointer(e){
  if(!e.isPrimary||usingHand)return;
  keyboard=false;
  const r=view.getBoundingClientRect();
  move((e.clientX-r.left)/w,(e.clientY-r.top)/h,!!(e.buttons&1));
}
view.onpointerdown=e=>{if(e.isPrimary){view.setPointerCapture(e.pointerId);pointer(e);note(330)}};
view.onpointermove=pointer;
view.onpointerup=view.onpointercancel=view.onlostpointercapture=()=>{if(!usingHand)release()};
view.onpointerleave=()=>{if(!player.down&&!usingHand)active=false};
window.addEventListener('blur',()=>{held=false;release()});
view.onkeydown=e=>{
  if(tracker.running&&e.key===' '){held=true;e.preventDefault();return}
  if(usingHand)return;
  const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],' ':[0,0]}[e.key];
  if(!Array.isArray(delta))return;
  e.preventDefault();keyboard=true;move(player.x+delta[0]*12/w,player.y+delta[1]*12/h,e.key===' '||player.down);
};
window.addEventListener('keyup',e=>{if(e.key===' '){held=false;release();dirty=true}});
function addWave(){
  lastRipple=t;ripples.push({x:player.x,y:player.y,born:t,tone});
  if(ripples.length>32)ripples.shift();
}
function circle(x,y,r,fill=false){
  ctx.beginPath();ctx.arc(x,y,r,0,tau);if(fill)ctx.fill();else ctx.stroke();
}
function knot(dt){
  const speed=1-Math.exp(-dt*7);
  yaw+=((active?(player.x-.5)*4:0)-yaw)*speed;
  pitch+=((active?(player.y-.5)*3:0)-pitch)*speed;
  force+=((player.down?1:0)-force)*speed;
  const compact=matchMedia('(max-width:650px),(max-height:660px)').matches;
  const size=min(w*(compact?.133:.112),(h-(compact?58:0))*.123);
  ctx.translate(w*.5,(h-(compact?48:0))*.5);
  ctx.scale(size,size);ctx.fillStyle='#f8f9f7';ctx.strokeStyle=tone;
  for(const p of Kinetic.rings(t,yaw,pitch,force)){
    ctx.beginPath();ctx.ellipse(p.x,p.y,p.r,p.r*p.minor,p.angle,0,tau);
    ctx.fill();ctx.lineWidth=(1.12+.23*p.z)/size;ctx.stroke();
  }
}
function gravity(dt){
  const n=min(1000,Math.round(w*h/590)+220);
  if(particles.length!==n)particles=Array.from({length:n},()=>({
    x:Math.random()*w,y:Math.random()*h,vx:0,vy:0,r:Math.random()*2+.7
  }));
  const X=active?player.x*w:w*(.5+cos(t)*.18),Y=active?player.y*h:h*(.5+sin(t*1.5)*.23);
  const step=dt*60;
  ctx.strokeStyle=ctx.fillStyle=tone;ctx.lineCap='round';
  for(const p of particles){
    const dx=X-p.x,dy=Y-p.y,d=hypot(dx,dy)||1;
    const pull=player.down?min(1.4,d*.018):.06-2.3*Math.exp(-d/58),twist=player.down?.58:.12;
    const decay=.975**step;
    p.vx=(p.vx+step*(dx*pull-dy*twist)/d)*decay;
    p.vy=(p.vy+step*(dy*pull+dx*twist)/d)*decay;
    p.x=(p.x+p.vx*step+w)%w;p.y=(p.y+p.vy*step+h)%h;
    ctx.globalAlpha=p.r*.31;ctx.lineWidth=p.r*1.55;
    ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-p.vx*1.9+.01,p.y-p.vy*1.9);ctx.stroke();
  }
}
function echo(){
  if(t-lastRipple>(player.down?.12:.64))addWave();
  ripples=ripples.filter(p=>t-p.born<3.7);
  for(const p of ripples){
    const age=t-p.born;ctx.strokeStyle=p.tone;ctx.lineWidth=1.45;
    ctx.globalAlpha=.85*(1-age/3.7);
    for(let j=0;j<6;j++)circle(p.x*w,p.y*h,age*min(w,h)*.32+3+j*5);
  }
}
function scoreUI(){
  $('start').hidden=game.state==='playing';
  $('start').textContent=game.state==='idle'?'Play 30s':'Play again';
  $('score').textContent=(game.state==='playing'?Math.ceil(game.left)+'s · ':'')+game.points+' hits · Best '+high;
}
$('start').onclick=()=>{game.start();active=false;pause(false);view.focus({preventScroll:true});scoreUI()};
function pulse(dt){
  if(game.state==='playing'&&!paused){
    if(game.tick(dt,active?player.x:-1,active?player.y:-1,w,h))note(320+game.points*18);
    if(game.state==='finished'){
      high=max(high,game.points);try{localStorage.setItem('kr-best',high)}catch{}
      note(720);
    }
    scoreUI();
  }
  const p=game.target||{x:.5,y:.43},r=game.radius(w,h);
  ctx.strokeStyle=ctx.fillStyle=tone;ctx.lineWidth=2;
  circle(p.x*w,p.y*h,r*.72,true);circle(p.x*w,p.y*h,r);
  for(let i=1;i<=6;i++){ctx.globalAlpha=(7-i)*.09;circle(p.x*w,p.y*h,r+i*(7+2*sin(t*3)))}
}
function show(title,body){
  release();$('heading').textContent=title;$('content').innerHTML=body;
  dialog.showModal();
}
$('close').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{prev=0});
$('studio').onclick=()=>{choose(0)};
$('arcade').onclick=()=>{
  const games=[['dino','Dino.exe','Jump gaps and dodge trick coins.'],['floor','Glass bridge','Find a safe route across the tiles.'],['survivor','Cursor survivor','Weave between waves of enemies.'],['doodle','Doodle void','Jump through a hand-drawn 3D world.'],['clickme','Click me','Catch a runaway dialogue box.'],['simon','Simon lies','Remember a sequence with a twist.']];
  show('Arcade','<button id="play">Pulse <small>Hit targets with your fingertip or pointer.</small></button>'+
    games.map(([id,name,tip])=>'<a href="arcade/index.html#'+id+'">'+name+' ↗<small>'+tip+'</small></a>').join(''));
  $('play').onclick=()=>{dialog.close();choose(4)};
};
$('more').onclick=()=>show('More experiments',
  '<a href="prism/index.html">PRISM ↗<small>Eight camera modes including clone trails, particle text, night vision and hand tracking.</small></a>'+
  '<a href="arcade/index.html#mirror">Mirror ↗<small>Try thermal, ASCII, glitch, mosaic, edge or ghost effects on a live camera feed.</small></a>'+
  '<a href="arcade/index.html">Playlab ↗<small>The full original arcade with hidden surprises.</small></a>');
$('help').onclick=()=>show('Controls & privacy',
  '<p>Choose a tool with keys 1–5. Move a pointer or drag on the canvas. With the canvas focused, use the arrow keys to move and hold Space to press. P pauses motion. Esc closes this window.</p>'+
  '<p>Camera control is optional. Keep your hand in view and point with your index finger. Pinch your thumb and index finger to press. Select Stop camera to disconnect.</p>'+
  '<p>The detector downloads from jsDelivr or unpkg, with model weights from Google. Video stays in this browser. The studio saves only your Pulse record locally. PNG exports contain the drawing without the video.</p>'+
  '<a href="check.html">Test hand tracking without a camera ↗<small>Run a sample hand through your browser’s detector.</small></a>'+
  '<a href="https://mosami10.github.io/">Built by Sami Jaitapkar ↗</a>');
window.addEventListener('keydown',e=>{
  if(dialog.open||e.ctrlKey||e.metaKey||e.altKey)return;
  if(/^[1-5]$/.test(e.key))choose(Number(e.key)-1);
  if(e.key==='p'&&mode!==1)pause(!paused);
  if(e.key==='?')$('help').click();
});
let usingHand=false,keyboard=false,lastSample=-1,held=false;
const video=document.querySelector('video'), feed=$('feed'), status=$('input'), marker=$('tip');
const cameraLabel=$('camera').querySelector('span');
const tracker=new GL.Tracker(video,e=>off(GL.explain(e)),{handsOnly:true,status:cameraStatus});
function cameraStatus(kind){
  const labels={permission:'Allow camera access',video:'Starting video', 'loading-hands':'Loading hand tracking',
    'loading-motion':'Starting motion control',hands:'Show one hand',motion:'Motion only'};
  status.textContent=labels[kind]||'Starting camera';
  cameraLabel.textContent=tracker.running?'Stop camera':'Cancel';
  feed.hidden=!video.srcObject;
  $('coord').hidden=!feed.hidden;
  if(tracker.running){
    if(mode!==1)pause(false);
    if(kind==='motion')notice('Hand model unavailable. Move your hand to steer. Hold Space to press or draw.');
    else notify('Point to steer. Pinch your thumb and index finger to press.');
  }
}
function notice(msg){
  $('problem').hidden=!msg;$('detail').textContent=msg||'';
}
$('dismiss').onclick=()=>notice('');
$('hideFeed').onclick=()=>{
  const hide=feed.classList.toggle('small');
  $('hideFeed').textContent=hide?'Show preview':'Hide preview';
};
function off(message){
  tracker.stop();release();usingHand=active=held=false;dirty=true;
  cameraLabel.textContent='Enable camera';status.textContent='Pointer';
  feed.hidden=marker.hidden=true;$('coord').hidden=false;
  notice(message);
}
$('camera').onclick=async()=>{
  if(tracker.running||tracker.busy){off();return}
  notice('');release();active=keyboard=false;lastSample=-1;
  view.focus({preventScroll:true});
  try{await tracker.start()}catch(e){off(GL.explain(e))}
};
function track(){
  if(Date.now()-tracker.updated>4500){off('Camera frames stopped. Check your webcam and try again.');return}
  if(lastSample===tracker.version)return;
  lastSample=tracker.version;
  const r=tracker.results,motion=tracker.kind==='motion';
  const point=motion?r.motion:Kinetic.handPoint(r.rightHandLandmarks||r.leftHandLandmarks,
    usingHand&&player.down,video.videoWidth/video.videoHeight||1);
  marker.hidden=!point;
  if(point){
    if(!usingHand)release();
    keyboard=false;
    marker.style.left=(point.x*100)+'%';marker.style.top=(point.y*100)+'%';
    marker.classList.toggle('pressed',!!point.down||held);
    const smoothing=usingHand?.58:1;
    // Make the full drawing area reachable without moving to the lens edge.
    const x=clamp((point.x-.12)/.76),y=clamp((point.y-.12)/.76);
    move(player.x+(x-player.x)*smoothing,player.y+(y-player.y)*smoothing,!!point.down||held);
  }else if(usingHand){release();active=false;dirty=true}
  usingHand=!!point;
  const label=motion?'Motion only':!point?'Show one hand':point.down?'Pinching':'Hand tracked';
  if(status.textContent!==label)status.textContent=label;
}
window.addEventListener('pagehide',()=>off());
document.addEventListener('visibilitychange',()=>{
  prev=0;if(document.hidden){
    if(tracker.busy||tracker.running)off('Camera stopped when you left the tab. Select Enable camera to restart.');
    if(game.state==='playing'&&mode===4)pause(true);
  }
});
function frame(now){
  requestAnimationFrame(frame);
  if(document.hidden||dialog.open||!w||!h)return;
  if(tracker.running)track();
  if((paused||mode===1)&&!dirty)return;
  const elapsed=paused||!prev?0:(now-prev)/1000,dt=min(.1,elapsed);
  prev=now;dirty=false;t+=dt;
  ctx.clearRect(0,0,w,h);ctx.save();
  if(mode===0)knot(dt);
  if(mode===1)ink.draw(ctx,w,h);
  if(mode===2)gravity(dt);
  if(mode===3)echo();
  if(mode===4)pulse(elapsed);
  ctx.restore();
  $('cursor').hidden=!(active&&(usingHand||mode===4||keyboard));
  if(!$('cursor').hidden){
    $('cursor').style.left=(player.x*100)+'%';
    $('cursor').style.top=(player.y*100)+'%';
    $('cursor').classList.toggle('pressed',player.down);
  }
  const coords='X '+String(Math.round(player.x*w)).padStart(3,'0')+'   Y '+String(Math.round(player.y*h)).padStart(3,'0');
  if($('coord').textContent!==coords)$('coord').textContent=coords;
}
resize();clear();soundUI();pause(paused);selectTone(tone);choose(0);view.blur();
requestAnimationFrame(frame);
})();
