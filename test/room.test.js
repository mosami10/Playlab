const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Arcade=require("../arcade.js");
const {rings,Ink,handPoint}=require('../motion.js');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

test('Orbit stays finite through a complete sweep and draws far rings first',()=>{
  for(let i=-20;i<=20;i++){
    const frame=rings(i/3,i/10,i/16,.8);
    assert.equal(frame.length,212);
    frame.forEach((p,j)=>{
      assert.ok(Object.values(p).every(Number.isFinite));
      assert.ok(p.r>0&&p.minor>0&&p.minor<=1);
      if(j)assert.ok(frame[j-1].z<=p.z);
    });
  }
});
test('Lift, colour and undo separate strokes. Memory stays bounded.',()=>{
  const ink=new Ink();
  ink.move(.1,.1,true,'red');ink.move(.1,.1,true,'red');ink.move(.2,.1,true,'blue');
  ink.move(.2,.1,false);ink.move(.3,.4,true,'blue');
  assert.equal(ink.paths.length,3);assert.equal(ink.paths[0].points.length,1);
  ink.undo();assert.equal(ink.paths.length,2);
  for(let i=0;i<150;i++){ink.move(.1,.2,true,'red');ink.move(.1,.2,false)}
  assert.equal(ink.paths.length,96);ink.clear();assert.deepEqual(ink.paths,[]);
});
test('Hand input mirrors X and tolerates small changes in pinch distance',()=>{
  const pts=Array.from({length:21},()=>({x:.25,y:.5}));pts[17].x=.45;pts[4].x=.33;
  assert.deepEqual(handPoint(pts,false),{x:.75,y:.5,down:false});
  assert.equal(handPoint(pts,true).down,true);
  pts[4].x=.26;assert.equal(handPoint(pts,false).down,true);assert.equal(handPoint(null),null);
});
test('Local page dependencies, arcade links and camera modes are intact',()=>{
  for(const f of ['index.html','arcade/index.html','prism/index.html','check.html']){
    const html=read(f);
    for(const [,url] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
      if(url.startsWith('https:')||url.startsWith('#')||url.startsWith('../#')||url==='./')continue;
      const [file,hash]=url.replace(/\?[^#]*/,'').split('#'),target=file?path.join(path.dirname(f),file):f;
      assert.ok(fs.existsSync(path.join(__dirname,'..',target)),target);
      if(hash)assert.ok(read(target).includes('id="'+hash+'"'),hash);
    }
  }
});
function stubCamera(getUserMedia){
  const env={window:{},setTimeout,clearTimeout,console,navigator:{mediaDevices:{getUserMedia}},cancelAnimationFrame(){},requestAnimationFrame(){return 1}};
  vm.runInNewContext(read('tracker.js'),env);
  return new env.window.GL.Tracker({readyState:2,play:async()=>{}},()=>{},{
    detectors:[['hands',async()=>({detectForVideo:()=>({landmarks:[Array(21).fill({x:.5,y:.5})]}),close(){}})]]
  });
}
test('Only one camera stream starts. Stop releases the device and clears results.',async()=>{
  let opens=0,stops=0;
  const tracker=stubCamera(async()=>{opens++;return{getTracks:()=>[{stop(){stops++}}],getVideoTracks:()=>[]}});
  await Promise.all([tracker.start(),tracker.start()]);
  assert.ok(tracker.running&&tracker.ready);tracker.stop();
  assert.equal(opens,1);assert.equal(stops,1);assert.equal(tracker.vid.srcObject,null);
  assert.equal(tracker.results.leftHandLandmarks,undefined);
});
test('Closing during permission prompt stops a late stream',async()=>{
  let resolve,stops=0;
  const tracker=stubCamera(()=>new Promise(r=>{resolve=r}));
  const starting=tracker.start();await new Promise(r=>setImmediate(r));
  tracker.stop();resolve({getTracks:()=>[{stop(){stops++}}]});await starting;
  assert.equal(stops,1);assert.equal(tracker.running,false);
});
test('Permission denial leaves camera ready for retry',async()=>{
  const tracker=stubCamera(async()=>{throw new Error('denied')});
  await assert.rejects(tracker.start(),/denied/);
  assert.ok(!tracker.running&&!tracker.busy&&!tracker.vid.srcObject);
});
const play=(i,rand=()=>.5)=>{const g=new Arcade(i,rand);g.start();return g};
const point=(x,y,press=false)=>({x,y,press,active:true});
test('Pulse moves targets after a hit and ends at 30 seconds',()=>{
  const g=play(0);const p=point(g.target.x,g.target.y);
  g.tick(.1,p,350,240);assert.equal(g.points,1);
  g.tick(30,p,350,240);assert.equal(g.points,1);assert.equal(g.state,'finished');
  g.start();assert.equal(g.points,0);
});
test('Rebound handles fast collisions and three missed returns',()=>{
  const g=play(1);g.ball={x:.5,y:.82,vx:0,vy:1.2};
  g.tick(.13,point(.5,.9),500,320);assert.ok(g.ball.vy<0);assert.equal(g.points,1);
  for(let i=0;i<3;i++){g.ball={x:.93,y:.99,vx:0,vy:1};g.tick(.15,point(.1,.4),500,320)}
  assert.equal(g.state,'finished');assert.equal(g.lives,0);
});
test('Slalom counts each gate once and finishes on misses',()=>{
  const g=play(2);g.tick(2,point(.5,.5),600,340);assert.equal(g.points,1);
  g.tick(7,point(0,0),600,340);assert.equal(g.state,'finished');
});
test('Recall locks during playback and handles the full sequence',()=>{
  const g=play(3,()=>.1);
  g.tick(.5,point(.9,.9,true),400,300);assert.equal(g.lives,3);
  for(let n=1;n<=10;n++){
    g.tick(8,point(.2,.2),400,300);
    for(let i=0;i<n;i++)g.tick(.08,point(.2,.2,true),400,300);
    assert.equal(g.points,n);
  }
  assert.equal(g.state,'finished');
});
test('Bloom consumes a pinch only once',()=>{
  const g=play(4);g.tick(.5,point(0,0),400,300);const q=g.targets[0];
  const p=point(q.x,q.y,true);g.tick(.05,p,400,300);
  assert.equal(g.points,1);assert.equal(g.targets.length,0);
});
test('Pinch accepts only valid landmarks and corrects camera aspect',()=>{
  const pts=Array(21).fill({x:.5,y:.4});assert.equal(handPoint([],false),null);
  pts[4]={x:.54,y:.4};pts[5]={x:.5,y:.56};
  assert.equal(handPoint(pts,false,1).down,true);assert.equal(handPoint(pts,false,2).down,false);
});
test('Fallback ignores noise, detects a moving region and mirrors it',()=>{
  const env={window:{}};vm.runInNewContext(read('tracker.js'),env);
  const a=new Uint8Array(1600),b=new Uint8Array(1600);
  const f=env.window.GL.motionPoint;assert.equal(f(a,b,20,20),null);
  for(let i=0;i<5;i++)b.fill(240,80*i,80*i+20);
  assert.ok(f(a,b,20,20).x>.7);b.fill(255);assert.equal(f(a,b,20,20),null);
});
test('Recall plays the actual random pattern, including repeats and retries',()=>{
  const values=[.95,.38,.38,.1,.6];
  const g=play(3,()=>values.shift()??.4);
  const answer=i=>g.tick(.02,point(i%2?.75:.25,i<2?.25:.75,true),400,300);
  const watch=expected=>{
    for(let j=0;j<expected.length;j++){
      g.tick(g.began+.63*j+.08-g.age,point(0,0),400,300);
      assert.equal(g.flash,expected[j]);
      g.tick(.35,point(0,0),400,300);
      assert.equal(g.flash,-1);
    }
    g.tick(.27,point(0,0),400,300);
    assert.equal(g.show,false);
  };
  watch([3]);answer(0);assert.equal(g.lives,2);
  watch([3]);answer(3);
  watch([3,1]);answer(3);answer(1);
  watch([3,1,1]);answer(3);answer(1);answer(1);
  watch([3,1,1,0]);assert.equal(g.points,3);
});
