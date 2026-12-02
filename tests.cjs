const test=require('node:test'),assert=require('node:assert/strict');
const core=require('./dance-core.js'),{Camera,AutoPhotoSession}=require('./camera.js');
test('movement follows the authored acoustic accents, including beats 2 and 4, and stops for the pose',()=>{
  const cues=[{time:.14,beatIndex:0,accent:'strong'},{time:1.14,beatIndex:2,accent:'secondary'},{time:2.64,beatIndex:5,accent:'strong'},{time:64.1,beatIndex:128}];
  assert.deepEqual(core.actionNotes({cues}),cues.slice(0,3));
  assert.throws(()=>core.actionNotes({beats:[0,1,2]}),/accent-aligned/);
});
test('animation follows actual cue intervals instead of assuming a constant tempo or index parity',()=>{
  const cues=[{time:.4},{time:1.9},{time:2.9}];
  assert.equal(core.movementFrame(cues,.3),0);assert.equal(core.movementFrame(cues,.4),0);
  assert(Math.abs(core.movementFrame(cues,1.15)-4)<1e-9);assert.equal(core.movementFrame(cues,1.9),8);
});
test('the real chart preserves musical timing, a slow movement rate, and relative rather than fixed accents',()=>{
  const song=require('./assets/beats.json'),cues=core.actionNotes(song);
  assert.equal(song.beats.length,150);assert.equal(song.duration,75);
  assert(song.beats.includes(25.26));assert(song.beats.includes(32.26));
  assert(cues.some(c=>c.beatInBar===1&&c.accent==='secondary'));
  assert(cues.some(c=>c.beatInBar===2&&c.accent==='strong'));
  assert(cues.some(c=>c.beatInBar===4&&c.accent==='strong'));
  for(let i=1;i<cues.length;i++){const gap=cues[i].time-cues[i-1].time;assert(gap>=.78&&gap<=1.68);}
  assert(cues.every(c=>c.time<64&&['strong','secondary'].includes(c.accent)));
});
test('pose prompt begins 11 seconds before the 75 second cut-off and has a full final countdown',()=>{
  assert.equal(core.DURATION,75);assert.equal(core.poseCue(63.99),null);
  assert.equal(core.poseCue(64).title,'聖誕大合照！');assert.equal(core.poseCue(68).title,'選好你的 pose！');
  assert.equal(core.poseCue(72).count,'3');assert.equal(core.poseCue(73).count,'2');assert.equal(core.poseCue(74).count,'1');
});
test('automatic photo allows a two-second settle followed by a full three-second countdown',()=>{
  assert.equal(core.photoCountdown(1.99).showNumber,false);assert.equal(core.photoCountdown(2).seconds,3);
  assert.equal(core.photoCountdown(4.99).capture,false);assert.equal(core.photoCountdown(5).capture,true);
  assert.equal(core.photoCountdown(2.99,0).capture,false);assert.equal(core.photoCountdown(3,0).capture,true);
});
test('the finale opens the camera automatically and waits for late permission and a real frame before countdown',async()=>{
  let calls=0,allow;const countdowns=[];
  const camera={frameReady:false,start(){calls++;return new Promise(resolve=>allow=resolve);}};
  const flow=new AutoPhotoSession(camera,{onCountdown:delay=>countdowns.push(delay)});
  flow.update({time:63.9,finished:false,visible:true});assert.equal(calls,0);
  flow.update({time:64,finished:false,visible:true});assert.equal(calls,1);
  flow.update({time:70,finished:false,visible:true});assert.equal(calls,1);
  flow.update({time:75,finished:true,visible:true});assert.deepEqual(countdowns,[]);
  allow(true);await new Promise(setImmediate);
  flow.update({time:75,finished:true,visible:true});assert.deepEqual(countdowns,[]);
  camera.frameReady=true;flow.update({time:75,finished:true,visible:true});flow.update({time:75,finished:true,visible:true});
  assert.deepEqual(countdowns,[2]);
});
test('automatic camera refusal is reported once and never starts a photo countdown',async()=>{
  let calls=0,errors=0,countdowns=0;
  const camera={frameReady:false,async start(){calls++;throw Object.assign(new Error('denied'),{name:'NotAllowedError'});}};
  const flow=new AutoPhotoSession(camera,{onCountdown:()=>countdowns++,onError:()=>errors++});
  flow.update({time:64,finished:false,visible:true});await new Promise(setImmediate);
  flow.update({time:75,finished:true,visible:true});flow.update({time:75,finished:true,visible:true});
  assert.equal(calls,1);assert.equal(errors,1);assert.equal(countdowns,0);
});
test('hidden pages, cancellation, and an existing photo prevent automatic capture',async()=>{
  let calls=0,countdowns=0;const camera={frameReady:true,async start(){calls++;}};
  const flow=new AutoPhotoSession(camera,{onCountdown:()=>countdowns++});
  flow.update({time:75,finished:true,visible:false});assert.equal(calls,0);
  flow.update({time:75,finished:true,visible:true,hasPhoto:true});assert.equal(calls,0);
  flow.cancel();flow.update({time:75,finished:true,visible:true});assert.equal(calls,0);
  assert.equal(countdowns,0);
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
