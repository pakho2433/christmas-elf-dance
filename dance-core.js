(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DanceCore=api;})(typeof window==='object'?window:globalThis,()=>{
  'use strict';
  const POSE_START=64, DURATION=75;
  function actionNotes(song){
    if(!Array.isArray(song.cues))throw new Error('This song needs an accent-aligned cue chart');
    return song.cues.filter(cue=>cue.time>=0&&cue.time<POSE_START);
  }
  function indexAt(entries,time){let low=0,high=entries.length;while(low<high){const mid=(low+high)>>1;if((typeof entries[mid]==='number'?entries[mid]:entries[mid].time)<=time)low=mid+1;else high=mid;}return low-1;}
  function movementFrame(cues,time){
    const i=indexAt(cues,time);if(i<0)return 0;
    const start=cues[i].time,end=cues[i+1]?.time??start+1;
    return i*8+Math.min(1,Math.max(0,(time-start)/(end-start)))*8;
  }
  function poseCue(time){
    if(time<POSE_START)return null;
    if(time<68)return {title:'聖誕大合照！',detail:'最後一個任務：想一個最可愛的 pose！',count:'📷',hint:'先想一想，還有時間慢慢準備'};
    if(time<72)return {title:'選好你的 pose！',detail:'比個愛心、變小鹿，還是高高的聖誕樹？',count:'♡',hint:'拿穩樂器，望向鏡頭，準備定格！'};
    return {title:'準備⋯⋯定格！',detail:'音樂停下來，就擺 pose！',count:String(Math.max(1,Math.ceil(DURATION-time))),hint:'小手小腳準備好，笑一笑！'};
  }
  function photoCountdown(elapsed,delay=2){return {seconds:Math.max(0,Math.ceil(delay+3-elapsed)),showNumber:elapsed>=delay,capture:elapsed>=delay+3};}
  return {POSE_START,DURATION,actionNotes,indexAt,movementFrame,poseCue,photoCountdown};
});
