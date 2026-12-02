(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DanceCamera=api;})(typeof window==='object'?window:globalThis,()=>{
  'use strict';
  class Camera {
    constructor({mediaDevices,videos,onChange=()=>{}}){this.mediaDevices=mediaDevices;this.videos=videos;this.onChange=onChange;this.stream=null;this.generation=0;this.pending=false;}
    get ready(){return !!this.stream?.getVideoTracks().some(track=>track.readyState==='live');}
    get frameReady(){return this.ready&&this.videos.some(v=>v.readyState>=2&&v.videoWidth>0&&v.videoHeight>0);}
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
    capture(canvas,dateLabel){
      const video=this.videos.find(v=>v.readyState>=2&&v.videoWidth>0&&v.videoHeight>0);
      if(!this.ready||!video)throw new Error('Camera frame is not ready');
      const w=Math.min(1920,video.videoWidth),h=Math.round(w*video.videoHeight/video.videoWidth),pad=Math.round(w*.025),top=Math.round(w*.085),bottom=Math.round(w*.055);
      canvas.width=w+2*pad;canvas.height=h+top+bottom;
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas unavailable');
      ctx.fillStyle='#123f36';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#ffde91';ctx.textAlign='center';ctx.font=`bold ${Math.round(w*.035)}px "Microsoft JhengHei",sans-serif`;
      ctx.fillText('✦ 聖誕精靈小舞會 ✦',canvas.width/2,top*.64);
      ctx.save();ctx.translate(w+pad,top);ctx.scale(-1,1);ctx.drawImage(video,0,0,w,h);ctx.restore();
      ctx.strokeStyle='#f1ce7d';ctx.lineWidth=Math.max(2,w*.003);ctx.strokeRect(pad,top,w,h);
      ctx.font=`${Math.round(w*.022)}px "Microsoft JhengHei",sans-serif`;ctx.fillText(`MERRY CHRISTMAS · ${dateLabel}`,canvas.width/2,top+h+bottom*.68);
      return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Photo encoding failed')),'image/jpeg',.94));
    }
  }
  class AutoPhotoSession {
    constructor(camera,{onCountdown,onError=()=>{},onChange=()=>{}}){this.camera=camera;this.onCountdown=onCountdown;this.onError=onError;this.onChange=onChange;this.token=0;this.reset();}
    reset(){this.token++;this.enabled=true;this.requested=false;this.pending=false;this.started=false;this.error=null;}
    async prepare(){
      if(!this.enabled||this.requested||this.error)return;
      const token=++this.token;this.requested=true;this.pending=true;this.onChange();
      try{await this.camera.start();}
      catch(error){if(token===this.token){this.error=error;this.onError(error);}}
      finally{if(token===this.token){this.pending=false;this.onChange();}}
    }
    update({time,finished,visible,hasPhoto}){
      if(!this.enabled||!visible||hasPhoto||this.error||(!finished&&time<64))return;
      if(!this.requested)void this.prepare();
      if(finished&&!this.pending&&this.camera.frameReady&&!this.started){this.started=true;this.onCountdown(2);}
    }
    cancel(){this.token++;this.enabled=false;this.pending=false;}
    suspend(){this.token++;this.pending=false;this.requested=false;this.started=false;this.camera.stop();}
  }
  return {Camera,AutoPhotoSession};
});
