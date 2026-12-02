const test=require('node:test'),assert=require('node:assert/strict');
const core=require('./dance-core.js'),{Camera}=require('./camera.js');
test('4/4 chart contains only beats 1 and 3, and stops before the pose section',()=>{
  const beats=Array.from({length:150},(_,i)=>.16+i*.5),notes=core.actionNotes(beats);
  assert.equal(notes.length,64);assert(notes.every(n=>n.beatIndex%2===0&&n.time<64));
  assert(Math.abs(notes[1].time-notes[0].time-1)<1e-9);assert.equal(notes[7].kind,'santa');assert.equal(notes[8].kind,'deer');assert.equal(notes[16].kind,'tree');
});
test('pose prompt begins 11 seconds before the 75 second cut-off and has a full final countdown',()=>{
  assert.equal(core.DURATION,75);assert.equal(core.poseCue(63.99),null);
  assert.equal(core.poseCue(64).title,'聖誕大合照！');assert.equal(core.poseCue(68).title,'選好你的 pose！');
  assert.equal(core.poseCue(72).count,'3');assert.equal(core.poseCue(73).count,'2');assert.equal(core.poseCue(74).count,'1');
});
test('a new character is not introduced for a fraction of a second just before the pose prompt',()=>{
  const beats=Array.from({length:150},(_,i)=>.16+i*.497);
  assert.equal(core.kindForBeat(128,beats),'deer');assert.equal(core.actionNotes(beats).at(-1).kind,'deer');
});
test('automatic photo allows a two-second settle followed by a full three-second countdown',()=>{
  assert.equal(core.photoCountdown(1.99).showNumber,false);assert.equal(core.photoCountdown(2).seconds,3);
  assert.equal(core.photoCountdown(4.99).capture,false);assert.equal(core.photoCountdown(5).capture,true);
  assert.equal(core.photoCountdown(2.99,0).capture,false);assert.equal(core.photoCountdown(3,0).capture,true);
});
function setup(getUserMedia){
  const track={readyState:'live',stop(){this.readyState='ended';},addEventListener(){}};
  const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
  const video={srcObject:null,readyState:2,videoWidth:1280,videoHeight:720,async play(){},pause(){}};
  return {track,stream,video,camera:new Camera({mediaDevices:{getUserMedia:getUserMedia||(()=>Promise.resolve(stream))},videos:[video]})};
}
test('camera asks for video only and releases the stream on stop',async()=>{
  let constraints;const s=setup();s.camera.mediaDevices.getUserMedia=async options=>{constraints=options;return s.stream;};
  await s.camera.start();assert.equal(constraints.audio,false);assert.equal(s.camera.ready,true);assert.equal(s.video.srcObject,s.stream);
  s.camera.stop();assert.equal(s.track.readyState,'ended');assert.equal(s.video.srcObject,null);assert.equal(s.camera.ready,false);
});
test('camera arriving after cancellation is immediately stopped rather than attached',async()=>{
  let resolve;const s=setup(()=>new Promise(r=>resolve=r));const pending=s.camera.start();s.camera.stop();resolve(s.stream);
  assert.equal(await pending,false);assert.equal(s.track.readyState,'ended');assert.equal(s.video.srcObject,null);assert.equal(s.camera.pending,false);
});
test('denying permission leaves no pending camera',async()=>{
  const s=setup(async()=>{throw Object.assign(new Error('denied'),{name:'NotAllowedError'});});
  await assert.rejects(s.camera.start(),{name:'NotAllowedError'});assert.equal(s.camera.pending,false);assert.equal(s.camera.ready,false);
});
test('capture requires a live camera frame and produces a mirrored framed JPEG',async()=>{
  const s=setup();assert.throws(()=>s.camera.capture({},'2026'),/not ready/);
  await s.camera.start();const calls=[];
  const ctx=new Proxy({},{get:(_,name)=>(...args)=>calls.push([name,...args]),set:()=>true});
  const canvas={getContext:()=>ctx,toBlob:(cb,type)=>{assert.equal(type,'image/jpeg');cb(new Blob(['test'],{type}));}};
  const blob=await s.camera.capture(canvas,'2/12/2026');assert.equal(blob.type,'image/jpeg');assert(canvas.width>1280&&canvas.height>720);
  assert(calls.some(c=>c[0]==='scale'&&c[1]===-1));assert(calls.some(c=>c[0]==='drawImage'));s.camera.stop();
});
