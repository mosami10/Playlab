const run=document.querySelector('#run'),result=document.querySelector('#result');
const canvas=document.querySelector('canvas'),g=canvas.getContext('2d');
const source=document.createElement('canvas');source.width=640;source.height=480;
const paint=source.getContext('2d');
const sample=new Image();sample.crossOrigin='anonymous';
let animation,timeout;
function finish(message){
  clearTimeout(timeout);cancelAnimationFrame(animation);tracker.stop();
  result.textContent=message;run.disabled=false;run.textContent='Run again';
}
const tracker=new GL.Tracker(document.querySelector('video'),err=>finish(GL.explain(err)),{
  handsOnly:true,open:()=>source.captureStream(24),
  status:stage=>{
    if(stage==='loading-hands')result.textContent='Loading the hand detector…';
    if(stage==='hands')result.textContent='Looking for a fingertip…';
  }
});
run.onclick=async()=>{
  run.disabled=true;result.textContent='Loading the sample…';
  try{
    sample.src='https://storage.googleapis.com/mediapipe-tasks/hand_landmarker/woman_hands.jpg';
    await sample.decode();
    canvas.hidden=false;
    let first=null,count=0,lastVersion=-1;
    const draw=now=>{
      const w=530,h=w*sample.naturalHeight/sample.naturalWidth;
      paint.fillStyle='#efefef';paint.fillRect(0,0,640,480);
      paint.drawImage(sample,55+44*Math.sin(now/550),240-h/2,w,h);
      g.drawImage(source,0,0);
      if(tracker.kind==='motion')return finish('Hand model unavailable. The studio can still follow broad movements in motion mode.');
      const r=tracker.results,hand=r.rightHandLandmarks||r.leftHandLandmarks;
      const tip=Kinetic.handPoint(hand,false,4/3);
      if(tip){
        for(const p of hand){
          g.beginPath();g.arc(p.x*640,p.y*480,4,0,Math.PI*2);g.fillStyle='#2542ff';g.fill();
        }
        if(lastVersion!==tracker.version){lastVersion=tracker.version;count++}
        first??=tip.x;
        if(count>=6&&Math.abs(first-tip.x)>.03)return finish('Passed. The detector found 21 hand landmarks and followed a moving fingertip. Return to the studio and enable your camera.');
      }
      animation=requestAnimationFrame(draw);
    };
    draw(performance.now());
    timeout=setTimeout(()=>finish('No stable hand detected. Retry on a different connection or use motion mode.'),60000);
    await tracker.start();
  }catch(err){finish('Sample check failed. '+GL.explain(err))}
};
window.addEventListener('pagehide',()=>finish('Check stopped.'));
