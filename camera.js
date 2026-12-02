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
      const w=Math.min(1920,video.videoWidth),h=Math.round(w*video.videoHeight/video.videoWidth),pad=Math.round(w*.045),top=Math.round(w*.10),bottom=Math.round(w*.075);
      canvas.width=w+2*pad;canvas.height=h+top+bottom;
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas unavailable');
      ctx.fillStyle='#123f36';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#ffde91';ctx.textAlign='center';ctx.font=`bold ${Math.round(w*.035)}px "Microsoft JhengHei",sans-serif`;
      ctx.fillText('✦ 聖誕精靈小舞會 ✦',canvas.width/2,top*.64);
      ctx.save();ctx.translate(w+pad,top);ctx.scale(-1,1);ctx.drawImage(video,0,0,w,h);ctx.restore();
      ctx.strokeStyle='#f1ce7d';ctx.lineWidth=Math.max(2,w*.003);ctx.strokeRect(pad,top,w,h);
      ctx.font=`${Math.round(w*.022)}px "Microsoft JhengHei",sans-serif`;ctx.fillText(`MERRY CHRISTMAS · ${dateLabel}`,canvas.width/2,top+h+bottom*.68);
      // Paint the decorations into the JPEG, outside the camera image so faces stay clear.
      const cw=canvas.width,ch=canvas.height,edge=Math.max(4,w*.008),step=w*.032;
      for(let x=edge;x<cw-edge;x+=step){ctx.fillStyle=Math.round(x/step)%2?'#fff1d0':'#b93d43';ctx.fillRect(x,edge,step*.7,edge);ctx.fillRect(x,ch-2*edge,step*.7,edge);}
      for(let y=edge;y<ch-edge;y+=step){ctx.fillStyle=Math.round(y/step)%2?'#fff1d0':'#b93d43';ctx.fillRect(edge,y,edge,step*.7);ctx.fillRect(cw-2*edge,y,edge,step*.7);}
      function holly(x,y){
        ctx.fillStyle='#37865a';
        for(const angle of [-.7,.7]){ctx.beginPath();ctx.ellipse(x+Math.cos(angle)*w*.015,y+Math.sin(angle)*w*.015,w*.024,w*.010,angle,0,Math.PI*2);ctx.fill();}
        ctx.fillStyle='#d94f50';for(const [dx,dy] of [[0,0],[-.008,.010],[.008,.010]]){ctx.beginPath();ctx.arc(x+dx*w,y+dy*w,w*.007,0,Math.PI*2);ctx.fill();}
      }
      function star(x,y,r){ctx.fillStyle='#f6d77e';ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rr=i%2?r*.44:r;const px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();ctx.fill();}
      holly(pad*.75,top*.46);holly(cw-pad*.75,top*.46);holly(pad*.75,top+h+bottom*.48);holly(cw-pad*.75,top+h+bottom*.48);
      for(const x of [.14,.86]){star(cw*x,top*.48,w*.018);star(cw*x,top+h+bottom*.45,w*.014);}
      return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Photo encoding failed')),'image/jpeg',.94));
    }
  }
  class AutoPhotoSession {
    constructor(camera,{onCapture,onError=()=>{},onChange=()=>{}}){this.camera=camera;this.onCapture=onCapture;this.onError=onError;this.onChange=onChange;this.token=0;this.reset();}
    reset(){this.token++;this.enabled=true;this.requested=false;this.pending=false;this.started=false;this.error=null;}
    async prepare(){
      if(!this.enabled||this.requested||this.error)return;
      const token=++this.token;this.requested=true;this.pending=true;this.onChange();
      try{await this.camera.start();}
      catch(error){if(token===this.token){this.error=error;this.onError(error);}}
      finally{if(token===this.token){this.pending=false;this.onChange();}}
    }
    update({time,finished,visible,hasPhoto}){
      if(!this.enabled||!visible||hasPhoto||this.error||(!finished&&time<68))return;
      if(!this.requested)void this.prepare();
      if(finished&&!this.pending&&this.camera.frameReady&&!this.started){this.started=true;this.onCapture();}
    }
    cancel(){this.token++;this.enabled=false;this.pending=false;}
    suspend(){this.token++;this.pending=false;this.requested=false;this.started=false;this.camera.stop();}
  }
  return {Camera,AutoPhotoSession};
});
