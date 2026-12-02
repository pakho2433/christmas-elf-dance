(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DanceCamera=api;})(typeof window==='object'?window:globalThis,()=>{
  'use strict';
  class Camera {
    constructor({mediaDevices,videos,frameImage,onChange=()=>{}}){this.frameImage=frameImage;this.mediaDevices=mediaDevices;this.videos=videos;this.onChange=onChange;this.stream=null;this.generation=0;this.pending=false;}
    get ready(){return !!this.stream?.getVideoTracks().some(track=>track.readyState==='live');}
    get frameReady(){return !!this.frameImage?.complete&&this.frameImage.naturalWidth>0&&this.ready&&this.videos.some(v=>v.readyState>=2&&v.videoWidth>0&&v.videoHeight>0);}
    async start(){
      if(this.ready)return true;
      if(this.pending)return false;
      if(!this.mediaDevices?.getUserMedia)throw Object.assign(new Error('Camera unavailable'),{name:'NotSupportedError'});
      const generation=++this.generation;this.pending=true;this.onChange();
      try{
        const stream=await this.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}},audio:false});
        if(generation!==this.generation){stream.getTracks().forEach(t=>t.stop());return false;}
        this.stream=stream;
        stream.getVideoTracks().forEach(track=>track.addEventListener('ended',()=>{if(this.stream===stream)this.stop();}));
        await Promise.all(this.videos.map(async v=>{v.srcObject=stream;try{await v.play();}catch(_){}}));
        return this.ready;
      }finally{if(generation===this.generation){this.pending=false;this.onChange();}}
    }
    stop(){this.generation++;this.pending=false;const stream=this.stream;this.stream=null;stream?.getTracks().forEach(t=>t.stop());this.videos.forEach(v=>{v.pause();v.srcObject=null;});this.onChange();}
    capture(canvas,onExposure){
      const video=this.videos.find(v=>v.readyState>=2&&v.videoWidth>0&&v.videoHeight>0);
      if(!this.ready||!video)throw new Error('Camera frame is not ready');
      if(!this.frameImage?.complete||!this.frameImage.naturalWidth)throw new Error('School photo frame is not ready');
      canvas.width=1536;canvas.height=1024;
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas unavailable');
      ctx.fillStyle='#fff5df';ctx.fillRect(0,0,1536,1024);
      // Match the preview window and preserve the source aspect ratio, including 4:3 webcams.
      const scale=Math.min(1344/video.videoWidth,756/video.videoHeight);
      const w=video.videoWidth*scale,h=video.videoHeight*scale,x=96+(1344-w)/2,y=172+(756-h)/2;
      ctx.save();ctx.translate(x+w,y);ctx.scale(-1,1);ctx.drawImage(video,0,0,w,h);ctx.restore();
      // The school lettering and mascots are painted after the mirrored camera image.
      ctx.drawImage(this.frameImage,0,0,1536,1024);
      if(typeof onExposure==='function')onExposure();
      return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Photo encoding failed')),'image/jpeg',.94));
    }
  }
  class AutoPhotoSession {
    constructor(camera,{onCapture,onError=()=>{},onChange=()=>{}}){this.camera=camera;this.onCapture=onCapture;this.onError=onError;this.onChange=onChange;this.token=0;this.reset();}
    reset(cameraStart=68){this.cameraStart=cameraStart;this.token++;this.enabled=true;this.requested=false;this.pending=false;this.started=false;this.error=null;}
    usePrepared(cameraStart){
      if(this.camera.pending||!this.camera.frameReady)return false;
      this.reset(cameraStart);this.requested=true;return true;
    }
    async prepare(){
      if(!this.enabled||this.requested||this.error)return;
      const token=++this.token;this.requested=true;this.pending=true;this.onChange();
      try{await this.camera.start();}
      catch(error){if(token===this.token){this.error=error;this.onError(error);}}
      finally{if(token===this.token){this.pending=false;this.onChange();}}
    }
    update({time,finished,visible,hasPhoto}){
      if(!this.enabled||!visible||hasPhoto||this.error||(!finished&&time<this.cameraStart))return;
      if(!this.requested)void this.prepare();
      if(finished&&!this.pending&&this.camera.frameReady&&!this.started){this.started=true;this.onCapture();}
    }
    cancel(){this.token++;this.enabled=false;this.pending=false;}
    suspend(){this.token++;this.pending=false;this.requested=false;this.started=false;this.camera.stop();}
  }
  return {Camera,AutoPhotoSession};
});
