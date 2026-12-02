(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DanceCore=api;})(typeof window==='object'?window:globalThis,()=>{
  'use strict';
  const POSE_START=64, DURATION=75;
  function songTiming(song={}){const duration=song.duration??DURATION;return {duration,freestyleStart:duration-10,poseStart:song.poseStart??duration-11,cameraStart:song.cameraStart??duration-7,poseReady:song.poseReady??duration-3};}
  function formatTime(time){return `${Math.floor(time/60)}:${String(Math.floor(time%60)).padStart(2,'0')}`;}
  function actionNotes(song){
    if(!Array.isArray(song.cues))throw new Error('This song needs an accent-aligned cue chart');
    return song.cues.filter(cue=>cue.time>=0&&cue.time<songTiming(song).poseStart);
  }
  function indexAt(entries,time){let low=0,high=entries.length;while(low<high){const mid=(low+high)>>1;if((typeof entries[mid]==='number'?entries[mid]:entries[mid].time)<=time)low=mid+1;else high=mid;}return low-1;}
  function movementFrame(cues,time){
    const i=indexAt(cues,time);if(i<0)return 0;
    if(cues[i].kind==='snowman')return longCueState(cues[i],time).progress*16;
    const start=cues[i].time,end=cues[i].holdBeats===2?cues[i].end:cues[i+1]?.time??start+.5;
    return i*8+Math.min(1,Math.max(0,(time-start)/(end-start)))*8;
  }
  function longCueState(cue,time){const progress=Math.max(0,Math.min(1,(time-cue.time)/(cue.end-cue.time)));return {active:cue.kind==='snowman'&&time>=cue.time&&time<cue.end,progress,beat:Math.min(cue.holdBeats,Math.floor(progress*cue.holdBeats)+1)};}
  function poseCue(time,song){
    const timing=songTiming(song);
    if(time<timing.freestyleStart)return null;
    return {title:'Freestyle!',detail:'自由跳！跳出你的聖誕舞步！',hint:time<timing.cameraStart?'最後 10 秒，跟著音樂開心跳！':'繼續跳，音樂不停！音樂結束就定格拍照！'};
  }
  return {POSE_START,DURATION,songTiming,formatTime,actionNotes,indexAt,movementFrame,longCueState,poseCue};
});
