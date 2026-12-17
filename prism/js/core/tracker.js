/* Browser-only tracking. Studio uses a hand detector, PRISM also needs pose. */
window.GL=window.GL||{};
(() => {
  const legacy='https://cdn.jsdelivr.net/npm/@mediapipe/holistic@0.5.1675471629/';
  const pkg='@mediapipe/tasks-vision@0.10.14';
  const task='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  const stopStream=stream=>stream?.getTracks().forEach(track=>track.stop());
  function close(model){if(model)Promise.resolve().then(()=>model.close()).catch(()=>{})}
  function limit(work,ms,message,dispose){
    let timer,late=false;
    const timeout=new Promise((_,reject)=>{
      timer=setTimeout(()=>{late=true;reject(new Error(message))},ms);
    });
    return Promise.race([Promise.resolve(work).then(value=>{
      if(late){dispose?.(value);return}
      return value;
    }),timeout]).finally(()=>clearTimeout(timer));
  }
  async function loadPose(){
    if(!window.Holistic)await new Promise((resolve,reject)=>{
      const tag=document.createElement('script');
      tag.src=legacy+'holistic.js';tag.crossOrigin='anonymous';
      tag.onload=resolve;tag.onerror=()=>reject(new Error('Pose package unavailable.'));
      document.head.append(tag);
    });
    const model=new window.Holistic({locateFile:file=>legacy+file});
    model.setOptions({modelComplexity:0,smoothLandmarks:true,enableSegmentation:true,
      smoothSegmentation:true,minDetectionConfidence:.5,minTrackingConfidence:.5});
    return model;
  }
  async function loadHands(){
    for(const host of ['https://cdn.jsdelivr.net/npm/','https://unpkg.com/']){
      const base=host+pkg;
      try{
        const {FilesetResolver,HandLandmarker}=await limit(import(base+'/vision_bundle.mjs'),8500,'Library timed out');
        const files=await FilesetResolver.forVisionTasks(base+'/wasm');
        return await limit(HandLandmarker.createFromOptions(files,{
          baseOptions:{modelAssetPath:task,delegate:'CPU'},runningMode:'VIDEO',
          numHands:2,minHandDetectionConfidence:.45,minHandPresenceConfidence:.45,minTrackingConfidence:.45
        }),15000,'Hand model timed out',close);
      }catch(e){console.warn('Hand detector unavailable',e.message)}
    }
    throw new Error('Could not load hand tracking.');
  }
  function hands(result){
    const output={};
    result.landmarks.forEach((points,i)=>{
      let key=result.handedness?.[i]?.[0]?.categoryName==='Right'?'rightHandLandmarks':'leftHandLandmarks';
      if(output[key])key=key==='leftHandLandmarks'?'rightHandLandmarks':'leftHandLandmarks';
      if(points.length===21)output[key]=points;
    });
    return output;
  }
  // If both model hosts are unavailable, estimate motion at low resolution.
  function motionPoint(a,b,w,h){
    if(!a||!b)return null;
    let x=0,y=0,n=0;
    for(let i=0;i<w*h;i++){
      const j=4*i;
      const change=Math.abs(a[j]-b[j])+Math.abs(a[j+1]-b[j+1])+Math.abs(a[j+2]-b[j+2]);
      if(change>95){n++;x+=i%w;y+=Math.floor(i/w)}
    }
    if(n<9||n>w*h*.52)return null;
    return {x:1-(x/n+.5)/w,y:(y/n+.5)/h};
  }
  function motionDetector(){
    const c=document.createElement('canvas');c.width=80;c.height=60;
    const g=c.getContext('2d',{willReadFrequently:true});let before=null;
    return {detect(video){
      g.drawImage(video,0,0,80,60);const data=g.getImageData(0,0,80,60).data;
      const motion=motionPoint(before,data,80,60);before=data;
      return {motion};
    },close(){before=null}};
  }
  function explain(error){
    const messages={
      NotAllowedError:'Camera blocked. Click the site controls beside the address, allow Camera, then retry. On Mac also check System Settings → Privacy & Security → Camera → Chrome.',
      SecurityError:'Camera access is restricted. Open the site directly in a regular browser tab.',
      NotFoundError:'No webcam found. Connect one and retry.',
      NotReadableError:'Camera busy or unavailable. Close other camera apps and retry.',
      OverconstrainedError:'This camera cannot supply video. Try another camera.',
      AbortError:'The camera was interrupted. Try again.'
    };
    return messages[error?.name]||error?.message||'Unable to start the camera. Please retry.';
  }
  class Tracker {
    constructor(vid,onError=()=>{},options={}){
      this.vid=vid;this.onError=onError;this.options=options;
      this.session=0;this.running=this.ready=this.busy=false;this.results={};
      this.version=0;
    }
    async start(){
      if(this.running||this.busy)return;
      const id=++this.session,alive=()=>this.session===id;
      const status=label=>{if(alive())this.options.status?.(label)};
      this.busy=true;
      try{
        const open=this.options.open||(()=>navigator.mediaDevices.getUserMedia({
          video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}},audio:false
        }));
        if(!this.options.open&&!navigator.mediaDevices?.getUserMedia)throw new Error('Open the HTTPS site in Chrome or Safari to use a camera.');
        status('permission');
        const stream=await limit(open(),45000,'No camera response. Check the permission prompt and retry.',stopStream);
        if(!alive()){stopStream(stream);return}
        this.vid.srcObject=stream;
        stream.getVideoTracks()[0]?.addEventListener('ended',()=>{
          if(alive()){this.stop();this.onError(new Error('Camera disconnected. Please reconnect and retry.'))}
        });
        status('video');
        await limit(this.vid.play(),9000,'No video from the camera. Close other camera apps and retry.');
        if(!alive())return;
        const detectors=this.options.detectors||(this.options.handsOnly?
          [['hands',loadHands],['motion',motionDetector]]:[['pose',loadPose],['hands',loadHands]]);
        let index=0,lastFrame=-1,lastTime=-Infinity;
        const setup=async()=>{
          while(index<detectors.length&&alive()){
            const [kind,load]=detectors[index++];
            status('loading-'+kind);
            try{
              const model=await limit(load(),kind==='hands'?50000:12000,'Tracker took too long to load.',close);
              if(!alive()){close(model);return false}
              this.model=model;this.kind=kind;
              if(kind==='pose')model.onResults(data=>{if(alive()&&this.model===model)this.accept(data)});
              return true;
            }catch(e){console.warn(kind,e.message)}
          }
          if(alive())throw new Error('Tracking could not load. Check your network and retry.');
          return false;
        };
        if(!await setup())return;
        const loop=async()=>{
          if(!alive())return;
          const now=typeof performance==='undefined'?Date.now():performance.now();
          const frame=this.vid.currentTime??now;
          if(this.vid.readyState>=2&&frame!==lastFrame&&now-lastTime>=33){
            lastTime=now;lastFrame=frame;
            try{
              if(this.kind==='pose')await limit(this.model.send({image:this.vid}),this.ready?5000:16000,'Pose detector timed out.');
              else if(this.kind==='hands')this.accept(hands(this.model.detectForVideo(this.vid,now)));
              else this.accept(this.model.detect(this.vid));
              if(!alive())return;
              if(!this.running){this.running=true;this.busy=false;status(this.kind)}
            }catch(error){
              if(!alive())return;
              console.warn('Tracker failed',error.message);
              close(this.model);this.model=null;this.running=false;this.ready=false;this.results={};this.busy=true;
              try{if(!await setup())return}
              catch(e){if(alive()){this.stop();this.onError(e)}return}
            }
          }
          if(alive())this.frameId=requestAnimationFrame(loop);
        };
        await loop();
      }catch(error){if(alive()){this.stop();throw error}}
    }
    accept(data){this.results=data;this.ready=true;this.version++;this.updated=Date.now()}
    stop(){
      ++this.session;cancelAnimationFrame(this.frameId);
      stopStream(this.vid.srcObject);this.vid.srcObject=null;
      this.running=this.busy=this.ready=false;this.results={};this.kind=null;
      close(this.model);this.model=null;
    }
    frame(w,h){return {w,h,r:this.results}}
  }
  Object.assign(window.GL,{Tracker,explain,motionPoint});
})();
