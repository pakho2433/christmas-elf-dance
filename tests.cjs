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
test('every original musical beat is covered by a single action or a four-beat snowman hold',()=>{
  const song=require('./assets/beats.json'),cues=core.actionNotes(song);
  assert.equal(song.beats.length,150);assert.equal(song.duration,75);
  assert(song.beats.includes(25.26));assert(song.beats.includes(32.26));
  assert(cues.some(c=>c.beatInBar===1&&c.accent==='secondary'));
  assert(cues.some(c=>c.beatInBar===2&&c.accent==='strong'));
  assert(cues.some(c=>c.beatInBar===4&&c.accent==='strong'));
  assert.deepEqual(cues.flatMap(c=>song.beats.slice(c.beatIndex,c.beatIndex+c.holdBeats)),song.beats.filter(t=>t<64));
  assert.deepEqual([...new Set(cues.map(c=>c.beatInBar))].sort(),[1,2,3,4]);
  for(let i=1;i<cues.length;i++){const gap=cues[i].time-cues[i-1].time;assert(gap>=.40&&gap<=2.2);}
  assert(cues.every(c=>c.time<64&&['strong','secondary'].includes(c.accent)));
});

test('the three selected songs have distinct sources, correct endings and four kinds of actions',()=>{
  const songs=require('./assets/songs.json');assert.equal(songs.length,3);
  assert.deepEqual(songs.map(s=>s.duration),[75,69,70.72]);assert.equal(new Set(songs.map(s=>s.audio)).size,3);
  assert.deepEqual(songs.map(s=>core.songTiming(s).cameraStart),[68,62,63.72]);
  assert.deepEqual(songs.map(s=>core.songTiming(s).poseStart),[64,58,59.72]);
  assert.deepEqual(songs.map(s=>s.movementBeats??1),[1,2,2]);
  for(const song of songs){
    const cues=core.actionNotes(song),timing=core.songTiming(song);
    assert.deepEqual([...new Set(cues.map(c=>c.kind))].sort(),['deer','santa','snowman','tree']);
    const covered=cues.flatMap(c=>song.beats.slice(c.beatIndex,c.beatIndex+c.holdBeats));
    if(song.movementBeats===2){
      const last=cues.at(-1);assert.deepEqual(covered,song.beats.slice(cues[0].beatIndex,last.beatIndex+last.holdBeats));
      assert.equal(cues[0].beatInBar,1);assert(last.end<=timing.poseStart);
    }else assert.deepEqual(covered,song.beats.filter(t=>t<timing.poseStart));
    const turns=cues.filter(c=>c.kind==='snowman');assert(turns.length>=4);
    for(const cue of turns){assert.equal(cue.holdBeats,4);assert.equal(cue.end,song.pulses[cue.beatIndex+4].time);assert(cue.end<timing.poseStart);}
    assert.equal(core.poseCue(timing.freestyleStart-.01,song),null);assert.equal(core.poseCue(timing.freestyleStart,song).title,'Freestyle!');assert.equal(timing.duration-timing.freestyleStart,10);
    assert.equal(core.poseCue(timing.cameraStart,song).title,'Freestyle!');
  }
});

test('the complete third song keeps measured pairs and takes its photo at its exact fractional ending',async()=>{
  const song=require('./assets/songs.json')[2],cues=core.actionNotes(song),timing=core.songTiming(song);
  assert.equal(song.trackTitle,'聖誕快樂一齊跳');assert.equal(song.duration,70.72);
  for(const cue of cues){
    assert.equal(cue.time,song.pulses[cue.beatIndex].time);
    assert.equal(cue.end,song.pulses[cue.beatIndex+cue.holdBeats].time);
    assert.equal(cue.holdBeats,cue.kind==='snowman'?4:2);
  }
  let opens=0,captures=0;const camera={frameReady:true,async start(){opens++;}};
  const flow=new AutoPhotoSession(camera,{onCapture:()=>captures++});flow.reset(timing.cameraStart);
  flow.update({time:timing.cameraStart-.01,finished:false,visible:true});assert.equal(opens,0);
  flow.update({time:timing.cameraStart,finished:false,visible:true});await new Promise(setImmediate);assert.equal(opens,1);
  flow.update({time:70,finished:false,visible:true});assert.equal(captures,0);
  flow.update({time:song.duration,finished:true,visible:true});assert.equal(captures,1);
});

test('second-song moves span two measured pulses and animate once over the full pair',()=>{
  const song=require('./assets/songs.json')[1],cues=core.actionNotes(song);
  assert.equal(song.movementBeats,2);
  const ordinary=cues.filter(c=>c.kind!=='snowman');assert.equal(ordinary.length,47);
  for(const cue of ordinary){
    assert.equal(cue.holdBeats,2);assert.equal(cue.time,song.pulses[cue.beatIndex].time);
    assert.equal(cue.end,song.pulses[cue.beatIndex+2].time);
    const span=cue.end-cue.time;assert(span>=.9&&span<=.96);
    assert(Math.abs(core.movementFrame([cue],cue.time+span/2)-4)<1e-8);
    assert.equal(core.movementFrame([cue],cue.end),8);
  }
  for(let i=1;i<cues.length;i++)assert.equal(cues[i].beatIndex,cues[i-1].beatIndex+cues[i-1].holdBeats);
});

test('a long cue makes one continuous complete turn across four beats',()=>{
  const cue={kind:'snowman',time:10,end:12,holdBeats:4};
  for(let i=0;i<4;i++){const time=10+i*.5;assert.equal(core.longCueState(cue,time).beat,i+1);assert.equal(core.movementFrame([cue],time),i*4);}
  assert.equal(core.longCueState(cue,12).active,false);assert.equal(core.movementFrame([cue],12),16);
});

test('second song camera starts at 62 seconds and captures at its own 69-second ending',async()=>{
  let opens=0,captures=0;const camera={frameReady:true,async start(){opens++;}};
  const flow=new AutoPhotoSession(camera,{onCapture:()=>captures++});flow.reset(62);
  flow.update({time:61.99,finished:false,visible:true});assert.equal(opens,0);
  flow.update({time:62,finished:false,visible:true});await new Promise(setImmediate);assert.equal(opens,1);assert.equal(captures,0);
  flow.update({time:68.99,finished:false,visible:true});assert.equal(captures,0);
  flow.update({time:69,finished:true,visible:true});assert.equal(captures,1);
});
test('pose prepares before the camera and never adds a countdown after it opens',()=>{
  assert.equal(core.DURATION,75);assert.equal(core.poseCue(63.99),null);
  assert.equal(core.poseCue(64.99),null);assert.equal(core.poseCue(65).title,'Freestyle!');assert.equal(core.poseCue(68).title,'Freestyle!');
  for(const t of [68,70,72,73,74])assert.equal(core.poseCue(t).title,'Freestyle!');
});
test('camera opens at 68 seconds and captures immediately at the end once a frame is ready',async()=>{
  let calls=0,allow;const countdowns=[];
  const camera={frameReady:false,start(){calls++;return new Promise(resolve=>allow=resolve);}};
  const flow=new AutoPhotoSession(camera,{onCapture:()=>countdowns.push('photo')});
  flow.update({time:67.99,finished:false,visible:true});assert.equal(calls,0);
  flow.update({time:68,finished:false,visible:true});assert.equal(calls,1);
  flow.update({time:70,finished:false,visible:true});assert.equal(calls,1);
  flow.update({time:75,finished:true,visible:true});assert.deepEqual(countdowns,[]);
  allow(true);await new Promise(setImmediate);
  flow.update({time:75,finished:true,visible:true});assert.deepEqual(countdowns,[]);
  camera.frameReady=true;flow.update({time:75,finished:true,visible:true});flow.update({time:75,finished:true,visible:true});
  assert.deepEqual(countdowns,['photo']);
});
test('automatic camera refusal is reported once and never starts a photo countdown',async()=>{
  let calls=0,errors=0,countdowns=0;
  const camera={frameReady:false,async start(){calls++;throw Object.assign(new Error('denied'),{name:'NotAllowedError'});}};
  const flow=new AutoPhotoSession(camera,{onCapture:()=>countdowns++,onError:()=>errors++});
  flow.update({time:68,finished:false,visible:true});await new Promise(setImmediate);
  flow.update({time:75,finished:true,visible:true});flow.update({time:75,finished:true,visible:true});
  assert.equal(calls,1);assert.equal(errors,1);assert.equal(countdowns,0);
});
test('hidden pages, cancellation, and an existing photo prevent automatic capture',async()=>{
  let calls=0,countdowns=0;const camera={frameReady:true,async start(){calls++;}};
  const flow=new AutoPhotoSession(camera,{onCapture:()=>countdowns++});
  flow.update({time:75,finished:true,visible:false});assert.equal(calls,0);
  flow.update({time:75,finished:true,visible:true,hasPhoto:true});assert.equal(calls,0);
  flow.cancel();flow.update({time:75,finished:true,visible:true});assert.equal(calls,0);
  assert.equal(countdowns,0);
});
function setup(getUserMedia){
  const track={readyState:'live',stop(){this.readyState='ended';},addEventListener(){}};
  const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
  const video={srcObject:null,readyState:2,videoWidth:1280,videoHeight:720,async play(){},pause(){}};
  const frameImage={complete:true,naturalWidth:1536,naturalHeight:1024};
  return {track,stream,video,frameImage,camera:new Camera({mediaDevices:{getUserMedia:getUserMedia||(()=>Promise.resolve(stream))},videos:[video],frameImage})};
}

test('all songs reuse one preflight camera stream through music, preview and automatic capture',async()=>{
  for(const song of require('./assets/songs.json')){
    const s=setup();let requests=0,captures=0;
    s.camera.mediaDevices.getUserMedia=async()=>{requests++;return s.stream;};
    const flow=new AutoPhotoSession(s.camera,{onCapture:()=>captures++});flow.reset(core.songTiming(song).cameraStart);
    await flow.prepare();const original=s.video.srcObject;
    assert.equal(flow.usePrepared(core.songTiming(song).cameraStart),true);
    for(const time of [0,30,song.duration-10,core.songTiming(song).cameraStart,song.duration-.01]){
      flow.update({time,finished:false,visible:true});assert.equal(s.video.srcObject,original);assert.equal(s.track.readyState,'live');assert.equal(captures,0);
    }
    flow.update({time:song.duration,finished:true,visible:true});flow.update({time:song.duration,finished:true,visible:true});
    assert.equal(requests,1);assert.equal(captures,1);assert.equal(s.video.srcObject,original);s.camera.stop();
  }
});

test('a pending permission, missing camera frame or unloaded frame artwork cannot arm a music session',async()=>{
  let allow;const s=setup(()=>new Promise(resolve=>allow=resolve));
  const flow=new AutoPhotoSession(s.camera,{onCapture(){}});const pending=flow.prepare();
  assert.equal(flow.usePrepared(68),false);allow(s.stream);await pending;
  s.video.readyState=0;assert.equal(flow.usePrepared(68),false);
  s.video.readyState=2;s.frameImage.complete=false;assert.equal(flow.usePrepared(68),false);
  s.frameImage.complete=true;assert.equal(flow.usePrepared(68),true);s.camera.stop();
});

test('a camera lost during a prepared song never triggers another permission prompt over the music',async()=>{
  const s=setup();let requests=0,captures=0;s.camera.mediaDevices.getUserMedia=async()=>{requests++;return s.stream;};
  const flow=new AutoPhotoSession(s.camera,{onCapture:()=>captures++});await flow.prepare();assert(flow.usePrepared(68));
  s.camera.stop();flow.update({time:68,finished:false,visible:true});flow.update({time:75,finished:true,visible:true});
  assert.equal(requests,1);assert.equal(captures,0);
});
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
  assert(calls.some(c=>c[0]==='scale'&&c[1]===-1));assert(calls.some(c=>c[0]==='drawImage'));
  const draws=calls.filter(c=>c[0]==='drawImage');
  assert.equal(draws.length,2);assert.equal(draws[0][1],s.video);assert.equal(draws[1][1],s.frameImage);
  assert.equal(canvas.width,1536);assert.equal(canvas.height,1024);
  assert(calls.findIndex(c=>c[0]==='restore')<calls.findIndex(c=>c[0]==='drawImage'&&c[1]===s.frameImage));s.camera.stop();
});

test('capture waits for school artwork and keeps a 4:3 camera image proportional',async()=>{
  const s=setup();await s.camera.start();s.frameImage.complete=false;
  assert.equal(s.camera.frameReady,false);assert.throws(()=>s.camera.capture({}),/School photo frame/);
  s.frameImage.complete=true;s.video.videoWidth=640;s.video.videoHeight=480;
  const calls=[],ctx=new Proxy({},{get:(_,name)=>(...args)=>calls.push([name,...args]),set:()=>true});
  await s.camera.capture({getContext:()=>ctx,toBlob:cb=>cb(new Blob(['test']))});
  const draw=calls.find(c=>c[0]==='drawImage'&&c[1]===s.video);
  assert.equal(draw[4]/draw[5],4/3);assert(draw[4]<=1344&&draw[5]<=756);s.camera.stop();
});

test('exposure feedback happens once after drawing, before JPEG encoding completes',async()=>{
  const s=setup();await s.camera.start();let encode,exposures=0,draws=0;
  const ctx=new Proxy({},{get:(_,name)=>()=>{if(name==='drawImage')draws++;},set:()=>true});
  const pending=s.camera.capture({getContext:()=>ctx,toBlob:cb=>{assert.equal(exposures,1);encode=cb;}},()=>{assert.equal(draws,2);exposures++;});
  assert.equal(exposures,1);encode(new Blob(['jpeg']));await pending;assert.equal(exposures,1);
  s.camera.stop();assert.throws(()=>s.camera.capture({},()=>exposures++),/not ready/);assert.equal(exposures,1);
});

test('shutter schedules two brief clicks and releases audio nodes independently of rhythm',()=>{
  const {shutter}=require('./photo-effects.js');let sources=[],disconnects=0;
  const node=()=>({connect(){},disconnect(){disconnects++;}});
  const context={state:'running',currentTime:12,sampleRate:48000,destination:{},
    createBuffer:(_,size)=>({getChannelData:()=>new Float32Array(size)}),
    createBufferSource(){const source={...node(),start(at){this.at=at;},stop(at){this.end=at;}};sources.push(source);return source;},
    createGain:()=>({...node(),gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}}),
    createBiquadFilter:()=>({...node(),frequency:{},Q:{}})};
  assert.equal(shutter(context),true);assert.equal(sources.length,2);
  assert.equal(sources[0].at,12);assert.equal(sources[1].at,12.075);
  for(const source of sources){assert(source.end-source.at<.08);source.onended();}assert.equal(disconnects,6);
  assert.equal(shutter({...context,state:'suspended'}),false);assert.equal(sources.length,2);
});
