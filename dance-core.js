(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DanceCore=api;})(typeof window==='object'?window:globalThis,()=>{
  'use strict';
  const POSE_START=64, DURATION=75;
  function songTiming(song={}){const duration=song.duration??DURATION;return {duration,poseStart:song.poseStart??duration-11,cameraStart:song.cameraStart??duration-7,poseReady:song.poseReady??duration-3};}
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
    if(time<timing.poseStart)return null;
    if(time<timing.cameraStart)return {title:'聖誕大合照！',detail:'最後一個任務：想一個最可愛的 pose！',count:'📷',hint:'先想一想，還有時間慢慢準備'};
    if(time<timing.poseReady)return {title:'望鏡頭，擺好 pose！',detail:'比個愛心、變小鹿，還是高高的聖誕樹？',count:'♡',hint:'鏡頭自動開啟中，音樂結束就會拍照！'};
    return {title:'保持 pose，笑一笑！',detail:'保持你的聖誕造型，讓可愛的笑容留下來！',count:'✦',hint:'音樂結束直接拍照，不用再等倒數！'};
  }
  return {POSE_START,DURATION,songTiming,formatTime,actionNotes,indexAt,movementFrame,longCueState,poseCue};
});
