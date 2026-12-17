const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {rings,Ink,handPoint,Sprint}=require('../motion.js');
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
test('Pulse requires movement, never scores after expiry and restarts',()=>{
  const game=new Sprint(), fixed=()=>.5;
  game.start(fixed);const {x,y}=game.target;
  assert.ok(game.tick(.1,x,y,320,390,fixed));
  assert.equal(game.tick(.1,x,y,320,390,fixed),false);
  assert.equal(game.tick(30,game.target.x,game.target.y,320,390),false);
  assert.equal(game.state,'finished');assert.equal(game.points,1);game.start();assert.equal(game.points,0);
});
test('Local page dependencies, arcade links and camera modes are intact',()=>{
  for(const f of ['index.html','arcade/index.html','prism/index.html']){
    const html=read(f);
    for(const [,url] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
      if(url.startsWith('https:'))continue;
      const [file,hash]=url.replace(/\?[^#]*/,'').split('#'),target=file?path.join(path.dirname(f),file):f;
      assert.ok(fs.existsSync(path.join(__dirname,'..',target)),target);
      if(hash)assert.ok(read(target).includes('id="'+hash+'"'),hash);
    }
  }
  for(const id of ['dino','floor','survivor','doodle','clickme','simon','mirror'])
    assert.ok(read('arcade/index.html').includes('id="'+id+'"'));
  assert.equal(read('prism/index.html').match(/data-mode="/g).length,8);
});
function stubCamera(getUserMedia){
  const env={setTimeout,clearTimeout,window:{Holistic:class{
    setOptions(){} onResults(cb){this.cb=cb} async send(){this.cb({poseLandmarks:[]})} close(){}
  }},navigator:{mediaDevices:{getUserMedia}},cancelAnimationFrame(){},requestAnimationFrame(){return 1}};
  vm.runInNewContext(read('prism/js/core/tracker.js'),env);
  return new env.window.GL.Tracker({readyState:2,play:async()=>{}});
}
test('Only one camera stream starts. Stop releases the device and clears results.',async()=>{
  let opens=0,stops=0;
  const tracker=stubCamera(async()=>{opens++;return{getTracks:()=>[{stop(){stops++}}],getVideoTracks:()=>[]}});
  await Promise.all([tracker.start(),tracker.start()]);
  assert.ok(tracker.running&&tracker.ready);tracker.stop();
  assert.equal(opens,1);assert.equal(stops,1);assert.equal(tracker.vid.srcObject,null);
  assert.equal(tracker.results.poseLandmarks,undefined);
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
