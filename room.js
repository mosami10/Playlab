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
  ['Pulse','Point at the rings to score as many hits as you can in 30 seconds.', '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/>'],
  ['Rebound','Move left and right to bounce the ball. You have three lives.','<circle cx="13" cy="7" r="4"/><path d="M3 20h18M6 4l-3 5 6 6"/>'],
  ['Slalom','Move left and right to slip through the gaps. Miss three and the run ends.','<path d="M2 5h4m7 0h9M2 12h10m7 0h3M7 21l3-5 3 5z"/>'],
  ['Recall','Watch the numbered pads, then pinch or tap them in order. Finish ten patterns.','<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>'],
  ['Bloom','Pinch or tap the rising flowers before they float away.','<ellipse cx="12" cy="12" rx="4" ry="10"/><ellipse cx="12" cy="12" rx="10" ry="4"/><circle cx="12" cy="12" r="2"/>'],
  ['Loom','Separate two hands to weave a ribbon. With one hand or a pointer, the other end mirrors you.','<path d="M2 6q6 0 10 6t10 6M2 12q6 0 10-4t10-4M2 19q7 0 10-5t10-3"/>'],
  ['Harp','Sweep across the strings. Move higher for longer notes.','<path d="M3 5q9 8 18 0M3 5l8 16 10-16M8 8v7m4-6v10m4-11v6"/>'],
  ['Scatter','Choose a word. Brush the letters aside or pinch to scatter them.','<path d="M3 5h18M12 5v14M7 19h10"/><circle cx="20" cy="13" r="1"/><circle cx="4" cy="15" r="1"/>'],
  ['Kaleido','Trace a pattern to spin ten mirrored trails. Pinch to make the dots grow.','<path d="M12 2v20M2 12h20M5 5l14 14m0-14L5 19"/><circle cx="12" cy="12" r="6"/>'],
  ['Halftone','Enable your camera for a moving dot portrait. Pinch to invert. Without video, steer the waves.','<circle cx="6" cy="6" r="2"/><circle cx="16" cy="6" r="3"/><circle cx="6" cy="16" r="3"/><circle cx="17" cy="17" r="4"/>']
];
const groups=['studio','arcade','motion'],ranges=[[0,4],[4,9],[9,14]],remember=[0,4,9];
const slug=i=>modes[i][0].toLowerCase().replace(' ','-');
const group=i=>i<4?0:i<9?1:2;
const isGame=()=>group(mode)===1;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const landscape=()=>matchMedia('(max-height:550px) and (orientation:landscape)').matches;
const compact=()=>!landscape()&&matchMedia('(max-width:760px),(max-height:730px)').matches;
const tones={Cobalt:'#2542ff',Berry:'#c51e69',Jade:'#008165',Carbon:'#18191d'};
let mode=0,tone=tones.Cobalt,paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
let w,h,t=0,yaw=0,pitch=0,force=0,prev=0,particles=[],ripples=[],lastRipple=-1;
let player={x:.5,y:.5,down:false}, active=false,dirty=true,toastTimer,audio,muted=true;
const ink=new Kinetic.Ink(), dialog=document.querySelector('dialog');
let game=null,high=0,press=false,second=null,handKey='',lost=0,handPaused=false,dwell=null,dwellAt=0,blockUntil=0;
const effects=new Effects(note);
const picker=$('picker'),browse=$('browse');
const bestKey=()=>mode===4?'kr-best':'kr-'+slug(mode);


function notify(msg){
  $('toast').textContent=msg;$('toast').hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3600);
}
function note(freq,length=.25){
  if(!audio||muted)return;
  const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
  osc.frequency.value=freq;gain.gain.setValueAtTime(.06,now);
  gain.gain.exponentialRampToValueAtTime(.0001,now+length);
  osc.connect(gain).connect(audio.destination);osc.start();osc.stop(now+length+.01);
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
  paused=state;dirty=true;prev=0;press=false;handPaused=false;
  control('pause',state?'Resume':'Pause',state?'<path d="M6 4v16l13-8Z"/>':'<path d="M8 5v14m8-14v14" stroke-width="3"/>');
}
$('pause').onclick=()=>{pause(!paused);if(isGame())scoreUI()};
function selectTone(c){
  tone=c;document.documentElement.style.setProperty('--accent',c);
  for(const el of $('colors').children)el.setAttribute('aria-pressed',String(el.dataset.color===c));
  dirty=true;note(460);
}
for(const [name,c] of Object.entries(tones)){
  const el=document.createElement('button');el.title=name;el.setAttribute('aria-label',name);
  el.dataset.color=c;el.style.setProperty('--tone',c);el.onclick=()=>selectTone(c);$('colors').append(el);
}
function choose(i,link=true){
  if(!modes[i])return;
  setPicker(false);release();active=false;press=false;dwell=null;second=null;
  mode=i;const cat=group(mode);remember[cat]=i;
  const [a,b]=ranges[cat];
  if(link&&location.hash!=='#'+slug(i))history.replaceState(null,'','#'+slug(i));
  groups.forEach((id,k)=>{
    if(k===cat)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current');
  });
  $('modes').replaceChildren();
  for(let j=a;j<b;j++){
    const el=document.createElement('button');el.innerHTML=icon(modes[j][2])+'<span>'+modes[j][0]+'</span>';
    el.setAttribute('aria-label',modes[j][0]);el.setAttribute('aria-pressed',String(j===mode));
    el.onclick=()=>choose(j);$('modes').append(el);
  }
  $('num').textContent='0'+(i-a+1)+' / 0'+(b-a);$('title').textContent=modes[i][0];
  $('hint').textContent=modes[i][1];$('undo').hidden=i!==1;$('game').hidden=!isGame();
  $('word').hidden=i!==11;$('save').hidden=isGame()||i===13;
  $('pause').hidden=i===1||isGame();
  if(isGame()){
    game=new Arcade(i-4,Math.random,note);high=0;
    try{high=Number(localStorage.getItem(bestKey()))||0}catch{}
  }else game=null;
  if(i===10&&muted)notify('Turn on sound to hear the harp.');
  effects.reset();effects.type($('word').value);
  pause(reduced&&!tracker.running&&!isGame());
  if(isGame())scoreUI();
  $('toast').hidden=i!==10||!muted;
  note([294,330,392,440,523][i-a]);view.focus({preventScroll:true});
}
function route(){
  const i=modes.findIndex((_,j)=>location.hash==='#'+slug(j));
  choose(i<0?0:i,false);
}
window.addEventListener('hashchange',route);
groups.forEach((id,j)=>$(id).onclick=()=>{if(group(mode)!==j)choose(remember[j]);else togglePicker()});
$('word').oninput=()=>{effects.type($('word').value);dirty=true};
$('word').onkeydown=e=>{if(e.key==='Enter')view.focus({preventScroll:true})};
function setPicker(open){
  picker.hidden=!open;
  for(const button of [browse,$('all')])button.setAttribute('aria-expanded',String(open));
  dwell?.classList.remove('aim');dwell=null;
  $('cursor').style.removeProperty('--progress');
}
function togglePicker(){
  setPicker(picker.hidden);prev=0;press=false;release();dirty=true;
  if(picker.hidden)view.focus({preventScroll:true});
  else $('return').focus({preventScroll:true});
  blockUntil=performance.now()+550;
}
$('all').onclick=browse.onclick=togglePicker;$('return').onclick=togglePicker;
for(const [cat,[a,b]] of ranges.entries()){
  const col=document.createElement('div'),title=document.createElement('strong');
  title.textContent=groups[cat];col.append(title);
  for(let i=a;i<b;i++){
    const button=document.createElement('button');button.textContent=modes[i][0];
    button.onclick=()=>{blockUntil=performance.now()+850;choose(i)};col.append(button);
  }
  $('shelf').append(col);
}
function resize(){
  const scale=min(devicePixelRatio||1,2);
  w=view.clientWidth;h=view.clientHeight;
  view.width=Math.round(w*scale);view.height=Math.round(h*scale);
  ctx.setTransform(scale,0,0,scale,0,0);dirty=true;
}
new ResizeObserver(resize).observe(view);
$('reset').onclick=()=>{
  if(mode===1)ink.clear();
  else if(mode===2)particles=[];
  else if(mode===3){ripples=[];lastRipple=-1}
  else if(isGame()){choose(mode);return}
  else if(mode>=9){effects.reset();$('word').value='';active=false}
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
  if(down&&!player.down&&!paused&&picker.hidden)press={x:clamp(x),y:clamp(y),down:true};
  player={x:clamp(x),y:clamp(y),down};active=true;
  if(mode===1&&picker.hidden&&!dialog.open)ink.move(player.x,player.y,down,tone);
  if(mode===3&&picker.hidden&&!paused&&t-lastRipple>.085)addWave();
  if(!paused||mode===1)dirty=true;
}
function release(){player.down=false;ink.active=null}
function pointer(e){
  if(!e.isPrimary||usingHand||!picker.hidden)return;
  lost=0;
  if(handPaused){pause(false);scoreUI()}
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
  if(tracker.running&&e.key===' '&&(usingHand||tracker.kind==='motion')){held=true;e.preventDefault();return}
  if(usingHand)return;
  const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],' ':[0,0]}[e.key];
  if(!Array.isArray(delta))return;
  if(e.key===' '&&isGame()&&game.state!=='playing'){e.preventDefault();if(!e.repeat)startGame();return}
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
  const compact=!landscape()&&matchMedia('(max-width:760px),(max-height:730px)').matches;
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
function area(gameArea){
  const narrow=compact(),top=tracker.running?55:gameArea?28:16;
  const bottom=(narrow?69:12)+(gameArea?61:0);
  const avail=max(90,h-top-bottom);
  const width=max(140,min(narrow?w-28:w-(landscape()?150:270),avail*2.12));
  return {x:(w-width)/2,y:top,w:width,h:avail};
}
function relative(point,b){
  const x=(point.x*w-b.x)/b.w,y=(point.y*h-b.y)/b.h;
  return {...point,x:clamp(x),y:clamp(y),active,inside:x>=0&&x<=1&&y>=0&&y<=1};
}
function scoreUI(){
  if(!game)return;
  const playing=game.state==='playing';
  const health=[5,6,7].includes(mode)?' · '+game.lives+'♥':'';
  const time=mode===7?game.message:Math.ceil(game.left)+'s';
  const goal=mode===7?'10 patterns':'30s';
  const points=game.points+(game.points===1?' pt':' pts');
  const summary=handPaused?'Show hand to resume':paused&&playing?'Paused':playing?time+health+' · '+points:
    (game.state==='finished'?points+' · ':goal+' · ')+'Best '+high;
  if($('score').textContent!==summary)$('score').textContent=summary;
  $('start').hidden=playing;
  const text=game.state==='finished'?'Replay':'Play';
  const next=tracker.running&&tracker.kind==='hands'?'Pinch or '+text:text;
  if($('start').textContent!==next)$('start').textContent=next;
  $('pause').hidden=!playing;
}
function startGame(){
  if(!game)return;
  game.start();pause(false);lost=tracker.running&&!usingHand&&tracker.kind==='hands'?performance.now():0;press=false;scoreUI();view.focus({preventScroll:true});
}
$('start').onclick=startGame;
function arcade(elapsed){
  // Keep the press position even when a short tap ends before the next frame.
  const b=area(true),p=relative(press||player,b);
  p.press=!!press;
  if(press)p.active=true;
  if(usingHand&&press&&game.state!=='playing'&&performance.now()>blockUntil){
    startGame();p.press=false;elapsed=0;
  }
  if(game.state==='playing'&&!paused){
    game.tick(elapsed,p,b.w,b.h);
    if(game.state==='finished'){
      high=max(high,game.points);
      try{localStorage.setItem(bestKey(),high)}catch{}
      blockUntil=performance.now()+700;
    }
    scoreUI();
  }
  ctx.save();ctx.translate(b.x,b.y);game.draw(ctx,b.w,b.h,tone,p,t);ctx.restore();
}
function handMenu(now){
  const cursor=$('cursor');
  cursor.hidden=!(active&&(usingHand||isGame()||keyboard));
  if(!cursor.hidden){
    cursor.style.left=(player.x*100)+'%';cursor.style.top=(player.y*100)+'%';
    cursor.classList.toggle('pressed',player.down);
  }
  let next=null;
  if(usingHand&&now>=blockUntil&&!player.down){
    const r=view.getBoundingClientRect();
    const el=document.elementFromPoint(r.left+player.x*(w-1),r.top+player.y*(h-1))?.closest('button');
    if(el&&(el===browse||picker.contains(el)))next=el;
  }
  if(next!==dwell){
    dwell?.classList.remove('aim');dwell=next;dwellAt=now;dwell?.classList.add('aim');
    cursor.style.removeProperty('--progress');
  }
  if(dwell){
    const f=min(1,(now-dwellAt)/900);
    cursor.style.setProperty('--progress',(f*360)+'deg');
    if(f===1){
      const el=dwell;dwell=null;el.classList.remove('aim');cursor.style.removeProperty('--progress');el.click();
    }
  }
}
function show(title,body){
  release();$('heading').textContent=title;$('content').innerHTML=body;
  dialog.showModal();
}
$('close').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{prev=0});
$('help').onclick=()=>show('Controls & privacy',
  '<p>Select All activities to browse the room, or choose Studio, Arcade or Motion. Use 1–5 to switch tools in a tab. On the canvas, move with the arrows, press with Space and pause with P.</p>'+
  '<p>With a hand in view, point at Choose activity and hold steady until the ring fills. Point at the next activity the same way. In Arcade, pinch once to begin, then follow the hint below the canvas.</p>'+
  '<p>Camera control is optional. Keep your hand in view and point with your index finger. Pinch your thumb and index finger to press. Select Stop camera to disconnect.</p>'+
  '<p>The detector downloads from jsDelivr or unpkg, with model weights from Google. Video stays in this browser. Your best scores stay in this browser. Halftone uses camera pixels, so PNG export is disabled there. PNG exports contain the drawing without the video.</p>'+
  '<a href="check.html">Test hand tracking without a camera ↗<small>Run a sample hand through your browser’s detector.</small></a>'+
  '<a href="https://mosami10.github.io/">Built by Sami Jaitapkar ↗</a>');
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!picker.hidden){togglePicker();return}
  if(!picker.hidden||e.target.matches('input')||e.repeat||dialog.open||e.ctrlKey||e.metaKey||e.altKey)return;
  const [a,b]=ranges[group(mode)];
  if(/^[1-5]$/.test(e.key)&&a+Number(e.key)-1<b)choose(a+Number(e.key)-1);
  if(e.key==='p'&&mode!==1&&(!isGame()||game.state==='playing'))$('pause').click();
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
    browse.hidden=false;
    if(isGame()&&game.state==='playing'&&kind==='hands'&&!usingHand)lost=performance.now();
    if(!isGame()&&mode!==1)pause(false);
    if(isGame())scoreUI();
    if(kind==='motion')notice('Hand model unavailable. Move your hand to steer. Hold Space to press or draw.');
    else if(!isGame())notify('Point to steer. Pinch your thumb and index finger to press.');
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
  if(isGame()&&game.state==='playing'&&(usingHand||handPaused||message))pause(true);
  tracker.stop();release();usingHand=active=held=press=false;dirty=true;
  cameraLabel.textContent='Enable camera';status.textContent='Pointer';
  handKey='';second=null;lost=0;dwell?.classList.remove('aim');dwell=null;$('cursor').style.removeProperty('--progress');browse.hidden=true;feed.hidden=marker.hidden=true;$('coord').hidden=false;
  notice(message);if(isGame())scoreUI();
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
  const key=r[handKey]?handKey:r.rightHandLandmarks?'rightHandLandmarks':'leftHandLandmarks';
  if(r[key]&&key!==handKey){release();usingHand=false;handKey=key}
  const other=Kinetic.handPoint(r[key==='leftHandLandmarks'?'rightHandLandmarks':'leftHandLandmarks'],false);
  second=other?{x:clamp((other.x-.12)/.76),y:clamp((other.y-.12)/.76)}:null;
  const point=motion?r.motion:Kinetic.handPoint(r[key],
    usingHand&&player.down,video.videoWidth/video.videoHeight||1);
  marker.hidden=!point;
  if(point){
    if(!usingHand)release();
    lost=0;
    if(handPaused){pause(false);scoreUI()}
    keyboard=false;
    marker.style.left=(point.x*100)+'%';marker.style.top=(point.y*100)+'%';
    marker.classList.toggle('pressed',!!point.down||held);
    const smoothing=usingHand?min(.8,.32+3*hypot((point.x-.12)/.76-player.x,(point.y-.12)/.76-player.y)):1;
    // Make the full drawing area reachable without moving to the lens edge.
    const x=clamp((point.x-.12)/.76),y=clamp((point.y-.12)/.76);
    move(player.x+(x-player.x)*smoothing,player.y+(y-player.y)*smoothing,!!point.down||held);
  }else{
    if(usingHand){release();active=false;dirty=true;lost=motion?0:performance.now()}
    if(!motion&&lost&&performance.now()-lost>220&&game?.state==='playing'&&!paused&&!active){
      pause(true);handPaused=true;scoreUI();
    }
  }
  usingHand=!!point;
  const label=motion?'Motion only':!point?'Show one hand':point.down?'Pinching':'Hand tracked';
  if(status.textContent!==label)status.textContent=label;
}
window.addEventListener('pagehide',()=>off());
document.addEventListener('visibilitychange',()=>{
  prev=0;if(document.hidden){
    if(tracker.busy||tracker.running)off('Camera stopped when you left the tab. Select Enable camera to restart.');
    if(game?.state==='playing'){pause(true);scoreUI()}
  }
});
function frame(now){
  requestAnimationFrame(frame);
  if(document.hidden||dialog.open||!w||!h)return;
  if(tracker.running)track();
  handMenu(now);
  if(!picker.hidden){prev=0;press=false;return}
  if((paused||mode===1)&&!dirty)return;
  const elapsed=paused||!prev?0:(now-prev)/1000,dt=min(.1,elapsed);
  prev=now;dirty=false;t+=dt;
  ctx.clearRect(0,0,w,h);ctx.save();
  if(mode===0)knot(dt);
  if(mode===1)ink.draw(ctx,w,h);
  if(mode===2)gravity(dt);
  if(mode===3)echo();
  if(isGame())arcade((tracker.busy||lost&&!active&&tracker.running)?0:elapsed);
  if(mode>=9){
    const box=area(false);ctx.translate(box.x,box.y);
    ctx.beginPath();ctx.rect(0,0,box.w,box.h);ctx.clip();
    effects.draw(mode-9,ctx,box.w,box.h,t,dt,relative(player,box),second?relative(second,box):null,tone,tracker.running?video:null);
  }
  press=false;
  ctx.restore();
  const coords='X '+String(Math.round(player.x*w)).padStart(3,'0')+'   Y '+String(Math.round(player.y*h)).padStart(3,'0');
  if($('coord').textContent!==coords)$('coord').textContent=coords;
}
resize();soundUI();selectTone(tone);route();view.blur();
requestAnimationFrame(frame);
})();
