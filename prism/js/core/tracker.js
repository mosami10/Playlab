/* One stream per session. Frames are sent to an in-browser MediaPipe instance. */
window.GL=window.GL||{};
(() => {
  const base='https://cdn.jsdelivr.net/npm/@mediapipe/holistic@0.5.1675471629/';
  function load(){
    if(window.Holistic)return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const tag=document.createElement('script');
      tag.src=base+'holistic.js';tag.crossOrigin='anonymous';
      tag.onload=resolve;tag.onerror=()=>reject(new Error('Camera model unavailable.'));
      document.head.append(tag);
    });
  }
  class Tracker{
    constructor(vid,onError=()=>{}){
      this.vid=vid;this.onError=onError;this.results={};this.running=false;
      this.session=0;this.ready=false;
    }
    async start(){
      if(this.running||this.busy)return;
      this.busy=true;
      const id=++this.session;
      try{
        if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera needs HTTPS or localhost.');
        await load();
        if(id!==this.session)return;
        const stream=await navigator.mediaDevices.getUserMedia({
          video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}},audio:false
        });
        if(id!==this.session){stream.getTracks().forEach(t=>t.stop());return}
        this.vid.srcObject=stream;
        const model=this.holistic=new window.Holistic({locateFile:f=>base+f});
        model.setOptions({modelComplexity:0,smoothLandmarks:true,enableSegmentation:true,
          smoothSegmentation:true,minDetectionConfidence:.55,minTrackingConfidence:.55});
        model.onResults(r=>{if(id===this.session){this.results=r;this.ready=true}});
        await this.vid.play();
        if(id!==this.session)return;
        this.running=true;
        const loop=async()=>{
          if(id!==this.session)return;
          try{
            if(this.vid.readyState>=2)await model.send({image:this.vid});
            if(id===this.session)this.frameId=requestAnimationFrame(loop);
          }catch(error){
            if(id===this.session){this.stop();this.onError(error)}
          }
        };
        stream.getVideoTracks()[0]?.addEventListener('ended',()=>{
          if(id===this.session){this.stop();this.onError(new Error('Camera disconnected.'))}
        });
        await loop();
      }catch(error){if(id===this.session){this.stop();throw error}}
      finally{if(id===this.session)this.busy=false}
    }
    stop(){
      ++this.session;cancelAnimationFrame(this.frameId);
      this.vid.srcObject?.getTracks().forEach(t=>t.stop());this.vid.srcObject=null;
      this.running=this.busy=this.ready=false;this.results={};
      const model=this.holistic;this.holistic=null;
      if(model)Promise.resolve().then(()=>model.close()).catch(()=>{});
    }
    frame(w,h){return {w,h,r:this.results}}
  }
  window.GL.Tracker=Tracker;
})();
