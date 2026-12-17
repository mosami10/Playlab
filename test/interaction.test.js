// Feed synthetic landmark frames into the room without opening a camera.
// Exercise input routing and the real render loop, including pause and resume.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

function room(){
  let clock=1000,frame,tracker,hover;
  const elements=new Map(), noop=()=>{};
  const canvas=new Proxy({},{get:(o,k)=>o[k]??noop});
  function element(id){
    return {id,style:{setProperty:noop,removeProperty:noop},hidden:id==='picker',
      classList:{toggle:noop,add:noop,remove:noop},dataset:{},children:[],value:'',
      clientWidth:1280,clientHeight:600,videoWidth:640,videoHeight:480,
      setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},
      append(child){this.children.push(child)},replaceChildren(){this.children=[]},
      focus:noop,blur:noop,getContext:()=>canvas,querySelector:()=>element('label'),
      addEventListener:noop,click(){return this.onclick()},setPointerCapture:noop,
      getBoundingClientRect(){return {left:0,top:0}},contains(el){return this.children.some(c=>c===el||c.contains(el))}
    };
  }
  function get(id){if(!elements.has(id))elements.set(id,element(id));return elements.get(id)}
  const env={console,performance:{now:()=>clock},devicePixelRatio:1,
    document:{getElementById:get,createElement:element,querySelector:get,addEventListener:noop,
      documentElement:element('html'),elementFromPoint:()=>hover?{closest:()=>hover}:null},
    location:{hash:''},history:{replaceState:noop},matchMedia:()=>({matches:false}),
    setTimeout:noop,clearTimeout:noop,ResizeObserver:class {observe(){}},
    requestAnimationFrame(fn){frame=fn},addEventListener:noop,
    GL:{Tracker:class{
      constructor(video,error,options){tracker=this;this.status=options.status;this.version=0}
      start(){this.running=true;this.kind='hands';this.status('hands')}
      stop(){this.running=false}
    }}
  };
  get('picker').append(get('shelf'));
  env.window=env;
  env.Math=Object.create(Math);
  env.Math.random=()=>.92; // First Recall pad is bottom right.
  vm.createContext(env);
  for(const f of ['motion','arcade','effects','room']){
    vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'),env,{filename:f});
  }
  function tick(ms=40){clock+=ms;frame(clock)}
  function hand(x,pinch=false,ms){
    const pts=Array.from({length:21},()=>({x,y:.5}));
    pts[5].x=.4;pts[17].x=.6;pts[4].x=pinch?x+.01:x+.16;
    tracker.results=x==null?{}:{rightHandLandmarks:pts};
    tracker.updated=Date.now();tracker.version++;tick(ms);
  }
  return {get,tick,hand,aim(el){hover=el}};
}
test('Pointing moves the cursor, pinching starts a game, losing the hand freezes time',async()=>{
  const {get,hand}=room();
  get('arcade').click();await get('camera').click();
  hand(.25);assert.equal(get('input').textContent,'Hand tracked');
  assert.ok(parseFloat(get('cursor').style.left)>75);
  hand(.25,true);assert.ok(get('start').hidden);
  hand(.25);hand(.25,false,1200);assert.match(get('score').textContent,/29s/);
  hand(null);hand(null,false,300);assert.equal(get('score').textContent,'Show hand to resume');
  hand(null,false,2000);hand(.5);assert.match(get('score').textContent,/29s/);
  get('pause').click();hand(null);hand(.4);assert.equal(get('score').textContent,'Paused');
});
test('Holding over Choose activity opens the menu and selects a new game hands-free',async()=>{
  const {get,aim,hand}=room();await get('camera').click();
  aim(get('browse'));hand(.5);hand(.5,false,950);
  assert.equal(get('picker').hidden,false);
  const games=get('shelf').children[1];
  aim(games.children.find(b=>b.textContent==='Rebound'));
  hand(.5,false,600);hand(.5,false,950);
  assert.ok(get('picker').hidden);assert.equal(get('title').textContent,'Rebound');
});
test('A tap ending between frames scores on the lit pad and off-board taps are ignored',()=>{
  const {get,tick}=room();
  get('arcade').click();get('modes').children[3].click();get('start').click();
  const tap=(x,y)=>{
    const v=get('view');
    v.onpointerdown({isPrimary:true,clientX:x,clientY:y,buttons:1,pointerId:1});
    v.onpointerup();v.onpointerleave();tick();
  };
  tick();tick(1300);tap(0,0);
  assert.match(get('score').textContent,/Your turn .*3♥/);
  tap(800,360);assert.match(get('score').textContent,/1 pt/);
});
