/* Original Blender sprite animation + an audio-clock-driven classroom rhythm game. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const song = $('music');
const asset = path => window.LOCAL_ASSETS?.[path] ?? path;
const {songTiming,formatTime,actionNotes,indexAt,movementFrame,longCueState,poseCue} = window.DanceCore;
const SONGS=window.SONGS;
let selectedSong=SONGS[0];
let {duration:DURATION,freestyleStart:POSE_START,cameraStart:CAMERA_START}=songTiming(selectedSong);
let BEATS=selectedSong.beats,ACTION_NOTES=actionNotes(selectedSong),PULSES=selectedSong.pulses;
const KINDS = ['santa', 'deer', 'tree','snowman'];
const FRIENDS = {
  santa: { name:'聖誕老人', action:'原地踏步', detail:'兩隻腳，輪流踏一踏', icon:'🎅' },
  deer: { name:'小鹿', action:'左右跳', detail:'跟著拍子，輕輕左右跳', icon:'🦌' },
  tree: { name:'聖誕樹', action:'舉手搖搖', detail:'雙手舉高，身體左右搖', icon:'🎄' },
  snowman: {name:'雪人',action:'慢慢轉一圈',detail:'長拍持續四拍，小步慢慢轉一圈',icon:'⛄'}
};
let state = 'welcome', previousKind = '', countTimer, cutoffTimer;
let context, beatEnabled = true, scheduled = new Set(), nodes = new Set();
let finishAt = 0, countdownAt = 0, frozenTime = 0, lastBeat = -1;
let currentNotes = new Map();
let generation = 0;
let photoGeneration = 0, photoUrl = null, takingPhoto = false;
let cameraFailureMessage='',cameraStartCheck=false;
const toys = [...document.querySelectorAll('.toy')];
const dots = [...document.querySelectorAll('.beat-dots i')];
dots.forEach((dot,i)=>{dot.textContent=String(i+1);});
const schoolFrame = new Image();schoolFrame.src=asset('assets/school-christmas-frame.png');
const camera = new window.DanceCamera.Camera({frameImage:schoolFrame,mediaDevices:navigator.mediaDevices,videos:[$('camera-preview'),$('camera-live'),$('pose-camera-preview')],onChange:updateCameraUI});
const autoPhoto = new window.DanceCamera.AutoPhotoSession(camera,{onCapture:takePhoto,onError:cameraError,onChange:updateCameraUI});
schoolFrame.addEventListener('load',updateCameraUI);
for(const video of camera.videos)video.addEventListener('loadeddata',updateCameraUI);

function selectSong(id){
  if(state!=='welcome')return;
  const chosen=SONGS.find(item=>item.id===id);if(!chosen)return;
  selectedSong=chosen;({duration:DURATION,freestyleStart:POSE_START,cameraStart:CAMERA_START}=songTiming(chosen));
  BEATS=chosen.beats;ACTION_NOTES=actionNotes(chosen);PULSES=chosen.pulses;
  cameraFailureMessage='';stopTaps();autoPhoto.cancel();clearPhoto();camera.stop();
  if(song.getAttribute('src')!==asset(chosen.audio)){song.src=asset(chosen.audio);song.load();}
  for(const [i,el] of currentNotes){el.remove();}currentNotes.clear();lastBeat=-1;previousKind='';
  document.querySelectorAll('[data-song-id]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.songId===id)));
  $('selected-song-title').textContent=`${chosen.title} · ${chosen.trackTitle??(id==='dance-1'?'SNOWFLAKES OF PAPER':'聖誕小舞會')}`;
  $('selected-song-range').textContent=id==='dance-3'?`♫ 全曲 · 約${formatTime(Math.ceil(DURATION))}`:`♫ 原曲 0:00–${formatTime(Math.ceil(DURATION))}`;
  const paired=chosen.movementBeats===2;
  $('session-rhythm').textContent=paired?'跟原曲強弱 · 兩拍一個動作':'跟原曲強弱 · 四拍都動起來';
  $('rhythm-heading').textContent=paired?'♫ 跟音樂強弱・兩拍一個動作':'♫ 跟音樂強弱・每拍都做';
  $('movement-help').textContent=paired?'每兩拍做一個動作，慢慢來；雪人長條仍持續四拍轉一圈。':'一般拍子每拍做動作；見到雪人長條，持續四拍慢慢轉一圈。';
  $('practice-rhythm').textContent=paired?'每兩拍做一個動作；雪人長拍持續四拍，慢慢轉一圈！':'一般動作四拍全做；雪人長拍持續四拍，慢慢轉一圈！';
  $('game-song-title').textContent=`${chosen.title} · 跟著音樂，一起動起來`;
  $('duration-label').textContent=`/ ${formatTime(Math.ceil(DURATION))}`;
  $('camera-timing').textContent=`開始前開好鏡頭 · ${formatTime(Math.ceil(CAMERA_START))} 顯示合照畫面 · 音樂結束直接拍照`;
  $('camera-dialog-title').textContent='先開好鏡頭 · 音樂一路跳到自動合照';
  updateCameraUI();
}
function sprite(el, frame) {
  frame = (Math.floor(frame) % 16 + 16) % 16;
  el.style.setProperty('--bx', `${(frame % 4) * 100 / 3}%`);
  el.style.setProperty('--by', `${Math.floor(frame / 4) * 100 / 3}%`);
}
function beatAt(time) {
  return indexAt(BEATS,time);
}
function screen(id) {
  for (const el of document.querySelectorAll('.screen')) el.hidden = el.id !== id;
}
function stopTaps() {
  for (const n of nodes) { try { n.stop(); } catch (_) {} }
  nodes.clear(); scheduled.clear();
}
async function unlockAudio() {
  context ??= new (window.AudioContext || window.webkitAudioContext)();
  if (context.state !== 'running') await context.resume();
}
function tap(when, cue) {
  if (!context || context.state !== 'running') return;
  const osc = context.createOscillator(), gain = context.createGain();
  osc.type = 'sine';
  const strong=cue.accent==='strong',long=cue.kind==='snowman',length=long?Math.min(2.4,cue.end-cue.time)*.85:.09;
  osc.frequency.setValueAtTime(long?300:strong ? 170 : 580, when);
  osc.frequency.exponentialRampToValueAtTime(long?210:strong ? 65 : 280, when + .055);
  gain.gain.setValueAtTime(0,when);
  gain.gain.linearRampToValueAtTime((long?.095:strong ? .20 : .085)*(.65+.35*cue.strength),when + .003);
  gain.gain.exponentialRampToValueAtTime(.001,when + length-.005);
  osc.connect(gain); gain.connect(context.destination);
  osc.start(when); osc.stop(when + length); nodes.add(osc);
  osc.onended = () => { nodes.delete(osc); osc.disconnect(); gain.disconnect(); };
}
function scheduleTaps(time) {
  if (!beatEnabled || !context || song.paused) return;
  let start = Math.max(0,indexAt(ACTION_NOTES,time));
  for (let i = start; i < ACTION_NOTES.length && ACTION_NOTES[i].time < time + .12; i++) {
    const cue=ACTION_NOTES[i];
    if (cue.time >= time - .018 && !scheduled.has(i)) {
      scheduled.add(i); tap(context.currentTime + Math.max(.001,cue.time - time),cue);
    }
  }
}
function error(message) {
  $('error').textContent = message; $('error').hidden = false;
  clearTimeout(error.timer); error.timer = setTimeout(() => $('error').hidden = true, 6500);
}
function showWelcome({keepCamera=false}={}) {
  cameraStartCheck=false;generation++;
  clearInterval(countTimer); clearTimeout(cutoffTimer);
  song.pause(); song.currentTime = 0; stopTaps();
  autoPhoto.cancel();clearPhoto();if(!keepCamera)camera.stop();
  $('countdown').hidden = true; $('paused').hidden = true; $('pause').hidden = true;
  if ($('practice').open) $('practice').close();
  if ($('camera-dialog').open) $('camera-dialog').close();
  state = 'welcome'; previousKind = ''; screen('welcome');
  $('clock').textContent = '0:00'; $('progress').style.width = '0%';
  $('start').disabled = false;
}
function start() {
  if (['countdown','playing','camera-check','starting'].includes(state)) return;
  showWelcome({keepCamera:camera.frameReady});
  cameraFailureMessage='';cameraStartCheck=true;state='camera-check';
  updateCameraUI();$('camera-dialog').showModal();
  autoPhoto.reset(CAMERA_START);void autoPhoto.prepare();
}
async function beginDance() {
  if(state!=='camera-check'||camera.pending||!camera.frameReady)return;
  state='starting';const startGeneration=generation;
  try { await unlockAudio(); } catch (_) { /* The music can still play without extra taps. */ }
  if(state!=='starting'||generation!==startGeneration)return;
  if(!autoPhoto.usePrepared(CAMERA_START)){state='camera-check';updateCameraUI();return;}
  cameraStartCheck=false;
  clearInterval(countTimer); clearTimeout(cutoffTimer); stopTaps();
  // Keep the already-approved live stream: never reopen the camera over the music.
  cameraFailureMessage='';clearPhoto();
  generation++;
  if ($('practice').open) $('practice').close();
  if ($('camera-dialog').open) $('camera-dialog').close();
  song.pause(); song.currentTime = 0;
  screen('game'); state = 'countdown'; previousKind = ''; lastBeat = -1;
  countdownAt = performance.now();
  $('countdown').hidden = false; $('paused').hidden = true; $('pause').hidden = true;
  $('count-number').textContent = '3'; updateAction('santa');
  countTimer = setInterval(() => {
    const remaining = 3 - Math.floor((performance.now() - countdownAt) / 1000);
    if (remaining > 0) $('count-number').textContent = String(remaining);
    else { clearInterval(countTimer); playFrom(0); }
  }, 80);
}
async function playFrom(time) {
  const thisGeneration = generation;
  song.currentTime = time;
  try {
    if (context?.state === 'suspended') await context.resume();
    await song.play();
    if (generation !== thisGeneration) { song.pause(); return; }
    state = 'playing'; $('countdown').hidden = true; $('paused').hidden = true; $('pause').hidden = false;
    clearTimeout(cutoffTimer);
    cutoffTimer = setTimeout(finish,Math.max(0,(DURATION - time) * 1000));
  } catch (_) {
    showWelcome(); error('音樂暫時未能播放。請確認音軌檔案完整，然後再按「開始小舞會」。');
  }
}
function pause() {
  if (state !== 'playing') return;
  frozenTime = Math.min(DURATION,song.currentTime);
  song.pause(); clearTimeout(cutoffTimer); stopTaps();
  state = 'paused'; $('paused').hidden = false;
}
function resume() { if (state === 'paused') { stopTaps(); playFrom(frozenTime); } }
function finish() {
  if (state !== 'playing') return;
  // Use the media clock: a buffering pause must never shorten the song.
  if (song.currentTime < DURATION - .03 && !song.ended) {
    clearTimeout(cutoffTimer); cutoffTimer = setTimeout(finish,100); return;
  }
  song.pause(); clearTimeout(cutoffTimer); stopTaps();
  state = 'finished'; finishAt = performance.now(); screen('finish');
  $('pause').hidden = true; $('paused').hidden = true;
  $('finish-title').textContent = '定格！望鏡頭！';
  $('finish-sub').textContent = '保持你的聖誕 pose，笑一笑！';
  document.querySelectorAll('.pose-lineup .toy').forEach((el,i) => sprite(el,[4,8,4,0][i]));
  updateCameraUI();
  if(autoPhoto.error)cameraError(autoPhoto.error);
  else if(!camera.frameReady){$('finish-title').textContent='相機準備中，先笑一笑！';$('finish-sub').textContent='相機畫面準備好，就會直接拍照，不再倒數。';}
}
function updateAction(kind) {
  if (kind === previousKind) return;
  previousKind = kind;
  const f = FRIENDS[kind];
  $('game').classList.toggle('snowman-mode',kind==='snowman');
  $('character-name').textContent = f.name;
  $('action-title').textContent = f.action;
  $('action-sub').textContent = f.detail;
  $('hero').dataset.toy = kind;
  $('hero').setAttribute('aria-label',`${f.name}示範${f.action}`);
  const idx = KINDS.indexOf(kind);
  document.querySelector('.side-toy.left .toy').dataset.toy = KINDS[(idx+2)%4];
  document.querySelector('.side-toy.right .toy').dataset.toy = KINDS[(idx+1)%4];
}
function drawNotes(time) {
  // Keep symbols separated on smaller screens; media time is the source of truth.
  const symbolSpacing=window.innerWidth<=520?72:window.innerWidth<=800?84:96;
  const horizon = Math.max(.8,Math.min(4,$('lane').clientWidth * .82 * .48 / symbolSpacing));
  const visible = new Set();
  for (let i = 0; i < ACTION_NOTES.length; i++) {
    const delta = ACTION_NOTES[i].time - time;
    if (delta > horizon + .1) break;
    const cue=ACTION_NOTES[i],long=cue.kind==='snowman',remaining=(cue.end??cue.time)-time;
    if ((long?remaining:delta) < -.45) continue;
    visible.add(i);
    let el = currentNotes.get(i);
    if (!el) {
      el = document.createElement('div'); el.className = 'note';
      const kind = cue.kind; el.dataset.kind = kind;el.dataset.accent=cue.accent;el.classList.toggle('long-note',long);
      const im = document.createElement('img'); im.src = asset(`assets/${kind}.webp`); im.alt = FRIENDS[kind].action;
      const label=document.createElement('span');label.className='accent-badge';label.textContent=long?'長':cue.accent==='strong'?'重':'副';
      el.setAttribute('aria-label',`${long?'長拍四拍':cue.accent==='strong'?'重拍':'副拍'}：${FRIENDS[kind].action}`);
      if(long){const tail=document.createElement('span');tail.className='long-tail';tail.textContent='⛄ 四拍慢慢轉一圈';el.appendChild(tail);}
      el.append(im,label); $('notes').appendChild(el); currentNotes.set(i,el);
    }
    el.style.left = `${18 + delta / horizon * 82}%`;
    if(long)el.style.setProperty('--hold-width',`${(cue.end-cue.time)/horizon*$('lane').clientWidth*.82}px`);
    const fade=long?remaining:delta;el.style.opacity = fade < -.15 ? String(Math.max(0,1+(fade+.15)/.3)) : '1';
  }
  for (const [i,el] of currentNotes) if (!visible.has(i)) { el.remove(); currentNotes.delete(i); }
}
function updateGame(time) {
  const index = beatAt(time),cueIndex=indexAt(ACTION_NOTES,time);
  const currentCue=ACTION_NOTES[Math.max(0,cueIndex)],kind=currentCue.kind;
  $('game').classList.toggle('pose-mode',time>=POSE_START);
  $('pose-party').hidden=time<POSE_START;
  const showPoseCamera=camera.ready&&time>=CAMERA_START;
  $('pose-camera-preview').hidden=!showPoseCamera;$('pose-camera-frame').hidden=!showPoseCamera;
  $('pose-party').classList.toggle('camera-mode',time>=CAMERA_START);
  if (time < POSE_START) {
    updateAction(kind);
    const nextCue=ACTION_NOTES.find((cue,i)=>i>cueIndex&&cue.kind!==kind);
    if (nextCue && nextCue.time-time <= 2 && nextCue.time-time > 0) {
      const f = FRIENDS[nextCue.kind];
      $('next-cue').textContent = `下一個：${f.icon} ${f.action}`;
    } else $('next-cue').textContent = '看角色，跟著做！';
    $('lane-tip').textContent = '重拍有力做 · 副拍輕輕做';
  } else {
    const cue=poseCue(time,selectedSong);
    $('pose-title').textContent=cue.title;$('pose-detail').textContent=cue.detail;
    $('pose-hint').textContent=cue.hint;
  }
  const displayTime = Math.max(0,time);
  $('clock').textContent = formatTime(displayTime);
  $('progress').style.width = `${Math.max(0,time)/DURATION*100}%`;
  const turn=longCueState(currentCue,time),holding=turn.active&&time<POSE_START;
  const on = cueIndex >= 0 && time<POSE_START && (holding||time-currentCue.time < .25);
  $('turn-cue').hidden=!holding;$('turn-cue').style.setProperty('--turn-progress',`${turn.progress*100}%`);
  $('turn-beat').textContent=String(turn.beat);
  if(holding)$('lane-tip').textContent='長拍持續四拍 · 慢慢轉一圈';
  const pulse=PULSES[Math.max(0,index)];
  $('beat-call').textContent=holding?'長拍 · 慢慢轉，長條完就停！':on?`${currentCue.accent==='strong'?'重拍 · 有力做':'副拍 · 輕輕做'}`:selectedSong.movementBeats===2?'保持姿勢，等下一組兩拍':'保持姿勢，聽下一個拍子';
  $('target').dataset.accent=holding?'long':currentCue.accent;
  $('target').classList.toggle('flash',on);
  dots.forEach((d,i) => {d.classList.toggle('on',index>=0&&i===pulse.beatInBar-1);d.classList.toggle('action-beat',on&&i===pulse.beatInBar-1);d.classList.toggle('long-beat',holding);});
  if (cueIndex !== lastBeat && cueIndex >= 0 && time<POSE_START) {
    lastBeat = cueIndex;
    $('hit-spark').classList.remove('pop');
    void $('hit-spark').offsetWidth;
    $('hit-spark').classList.add('pop');
  }
  drawNotes(time);
}
function practice(kind) {
  const f = FRIENDS[kind];
  $('practice-toy').dataset.toy = kind;
  $('practice-toy').setAttribute('aria-label',`${f.name}示範${f.action}`);
  $('practice-name').textContent = f.name; $('practice-title').textContent = f.action; $('practice-desc').textContent = f.detail;
  document.querySelectorAll('[data-demo]').forEach(el => el.classList.toggle('active',el.dataset.demo === kind));
  if (!$('practice').open) $('practice').showModal();
}
function updateCameraUI(){
  const ready=camera.ready;
  $('camera-question').textContent=cameraStartCheck?'老師，相機準備好了嗎？':'讓可愛的 pose 留下來！';
  $('camera-readiness-help').hidden=!cameraStartCheck;
  $('camera-back').hidden=!cameraStartCheck;
  $('camera-done').textContent=cameraStartCheck?'相機準備好了，開始舞會 ▶':'準備好了';
  $('camera-done').disabled=cameraStartCheck&&(camera.pending||!camera.frameReady);
  $('camera-done').classList.toggle('primary',cameraStartCheck);
  $('camera-done').classList.toggle('secondary',!cameraStartCheck);
  $('enable-camera').classList.toggle('primary',!cameraStartCheck);
  $('enable-camera').classList.toggle('secondary',cameraStartCheck);
  $('camera-badge').textContent=ready?'相機已準備':camera.pending?'相機準備中':'開始前準備相機';
  $('camera-preview').hidden=!ready;$('camera-placeholder').hidden=ready;
  const showPoseCamera=ready&&song.currentTime>=CAMERA_START;
  $('pose-camera-preview').hidden=!showPoseCamera;$('pose-camera-frame').hidden=!showPoseCamera;
  $('enable-camera').hidden=ready;$('enable-camera').disabled=camera.pending;
  $('enable-camera').textContent=camera.pending?'正在等候相機權限⋯':'預先測試相機';
  $('disable-camera').hidden=!ready&&!camera.pending;
  $('camera-status').textContent=ready?`相機已準備，會保持連接直到音樂結束直接拍照。`:camera.pending?'正在自動開啟相機。首次使用請在瀏覽器提示中允許相機。':`開始音樂前會先開好相機，保持連接到歌曲結束直接拍照。首次使用仍需瀏覽器允許相機。`;
  if(cameraStartCheck)$('camera-status').textContent=ready?'鏡頭已準備，確認全班都在畫面內，就可以開始舞會。':camera.pending?'正在測試相機。首次使用請在瀏覽器提示中允許相機。':'請先允許相機並等候實際畫面；鏡頭準備好後才可開始音樂。';
  if(cameraFailureMessage)$('camera-status').textContent=cameraFailureMessage;
  $('camera-live').hidden=!ready||!!photoUrl;
  $('pose-lineup').hidden=ready||!!photoUrl;
  $('photo-result').hidden=!photoUrl;
  $('festive-overlay').hidden=!!photoUrl;
  $('take-photo').hidden=!ready||!!photoUrl||takingPhoto;
  $('enable-finish-camera').hidden=ready||!!photoUrl;
  $('retake').hidden=!photoUrl||!ready;
}
function cancelPhoto(){
  photoGeneration++;takingPhoto=false;
  updateCameraUI();
}
function clearPhoto(){
  cancelPhoto();
  if(photoUrl)URL.revokeObjectURL(photoUrl);
  photoUrl=null;$('photo-result').removeAttribute('src');$('download-photo').removeAttribute('href');
  $('download-photo').hidden=true;$('photo-flash').hidden=true;
  $('photo-status').textContent=`開始前開好相機並保持連接，音樂結束直接拍照，附上聖誕畫框。`;
  updateCameraUI();
}
function openCameraSettings(){
  cameraStartCheck=false;
  if(state==='finished'){autoPhoto.cancel();cancelPhoto();}
  updateCameraUI();$('camera-dialog').showModal();
}
async function enableCamera(){
  cameraFailureMessage='';autoPhoto.reset(CAMERA_START);await autoPhoto.prepare();
}
function cameraError(err){
  camera.stop();
  const message=err.name==='NotAllowedError'?'相機權限未獲允許，無法自動拍照。請在網址旁的相機權限允許後再試。':err.name==='NotFoundError'?'找不到相機，請接上鏡頭後再試。':err.name==='NotReadableError'?'相機正被其他程式使用，請關閉其他視像程式後再試。':'此視窗未能自動開啟相機。請用 Chrome 或 Edge 開啟 GitHub 遊戲連結。';
  cameraFailureMessage=message;
  $('camera-status').textContent=message;$('photo-status').textContent=message;
  if(state==='finished'){$('finish-title').textContent='相機未能開啟';$('finish-sub').textContent=message;}
}
async function takePhoto(){
  if(state!=='finished'||!camera.ready||document.hidden)return;
  const token=++photoGeneration;takingPhoto=true;
  if(photoUrl){URL.revokeObjectURL(photoUrl);photoUrl=null;$('download-photo').hidden=true;}
  updateCameraUI();
  try{
    const blob=await camera.capture(document.createElement('canvas'),()=>{
      window.PhotoEffects.shutter(context);
      const flash=$('photo-flash');clearTimeout(flash.timer);flash.hidden=false;
      flash.style.animation='none';void flash.offsetWidth;flash.style.animation='';
      flash.timer=setTimeout(()=>flash.hidden=true,320);
    });
    if(token!==photoGeneration||state!=='finished'||document.hidden)return;
    photoUrl=URL.createObjectURL(blob);$('photo-result').src=photoUrl;
    $('download-photo').href=photoUrl;$('download-photo').hidden=false;
    $('finish-title').textContent='咔嚓！聖誕大合照！';$('finish-sub').textContent='可愛的 pose 留下來了，老師可以下載照片。';
    $('photo-status').textContent='照片未上傳。按「下載合照」儲存到此裝置；離開或重新開始會清除。';
  }catch(_){$('photo-status').textContent='這次未拍成功。請等相機畫面出現，再按「立即拍照」。';}
  finally{if(token===photoGeneration){takingPhoto=false;updateCameraUI();}}
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (_) { error('這個預覽視窗未支援全螢幕。可用瀏覽器開啟遊戲再投影。'); }
}
$('start').onclick = start; $('again').onclick = start;
$('lesson').onclick = () => practice('santa');
document.querySelectorAll('[data-practice]').forEach(el => el.onclick = () => practice(el.dataset.practice));
document.querySelectorAll('[data-demo]').forEach(el => el.onclick = () => practice(el.dataset.demo));
$('close-practice').onclick = () => $('practice').close();
$('practice-ready').onclick = start;
$('practice').addEventListener('click', e => { if (e.target === $('practice')) { const r=$('practice').getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('practice').close(); } });
$('pause').onclick = pause; $('resume').onclick = resume;
$('restart').onclick = () => { state='paused'; start(); };
for (const id of ['home','pause-home','cancel-count']) $(id).onclick = showWelcome;
$('brand').onclick = e => { e.preventDefault(); showWelcome(); };
$('fullscreen').onclick = fullscreen;
$('camera-setup').onclick=openCameraSettings;$('enable-finish-camera').onclick=openCameraSettings;
$('enable-camera').onclick=enableCamera;$('disable-camera').onclick=()=>{autoPhoto.cancel();cancelPhoto();camera.stop();};
function closeCameraSettings(){
  if(cameraStartCheck){showWelcome();return;}
  if(camera.pending){autoPhoto.cancel();camera.stop();}$('camera-dialog').close();
}
$('close-camera').onclick=closeCameraSettings;$('camera-back').onclick=closeCameraSettings;
$('camera-done').onclick=()=>cameraStartCheck?beginDance():closeCameraSettings();
$('camera-dialog').addEventListener('cancel',event=>{event.preventDefault();closeCameraSettings();});
$('take-photo').onclick=takePhoto;$('retake').onclick=takePhoto;
$('sound').onclick = async () => {
  beatEnabled = !beatEnabled;
  $('sound').setAttribute('aria-pressed',String(beatEnabled));
  $('sound').setAttribute('aria-label',beatEnabled ? '關閉節拍聲' : '開啟節拍聲');
  $('sound').querySelector('span').textContent = beatEnabled ? '節拍聲開' : '節拍聲關';
  stopTaps(); if (beatEnabled) { try { await unlockAudio(); } catch (_) {} }
};
document.addEventListener('keydown',e => {
  if ($('practice').open || $('camera-dialog').open || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.code === 'Space' && ['playing','paused'].includes(state)) { e.preventDefault(); state==='playing' ? pause() : resume(); }
  if (e.key.toLowerCase()==='f') { e.preventDefault(); fullscreen(); }
});
document.addEventListener('visibilitychange',() => {
  if (document.hidden && state === 'playing') pause();
  if (document.hidden && state === 'countdown') showWelcome();
  if(document.hidden&&!(cameraStartCheck&&camera.pending)){cancelPhoto();autoPhoto.suspend();}
  if(!document.hidden&&cameraStartCheck&&!camera.ready&&!camera.pending&&!cameraFailureMessage)void enableCamera();
});
window.addEventListener('pagehide',()=>{autoPhoto.cancel();clearPhoto();camera.stop();});
song.addEventListener('ended',finish);
song.addEventListener('error',() => { if (state==='playing' || state==='countdown') { showWelcome(); error('找不到音樂檔案，請把 assets 資料夾與遊戲放在一起。'); } });
for (let i=0;i<24;i++) {
  const snow=document.createElement('span');snow.className='snowflake';snow.textContent=i%5===0?'✧':'•';
  snow.style.cssText=`left:${(i*43.7)%100}%;font-size:${8+i%4*3}px;animation-duration:${15+i%7*3}s;animation-delay:-${i*.9}s;`;
  $('snow').appendChild(snow);
}
// Warm both static and animated images before the first musical cue.
for (const kind of KINDS) for (const suffix of ['', '-dance']) { const img=new Image();img.src=asset(`assets/${kind}${suffix}.webp`); }
function frame(now) {
  let time = state==='playing' ? song.currentTime : state==='paused' ? frozenTime : state==='countdown' ? (now-countdownAt)/1000-3 : 0;
  if (state==='playing' && time>=DURATION) { finish(); time=DURATION; }
  if (['playing','paused','countdown'].includes(state)) {
    updateGame(time);
    if (state==='playing') scheduleTaps(time);
  }
  if(state==='playing'||state==='finished')autoPhoto.update({time,finished:state==='finished',visible:!document.hidden,hasPhoto:!!photoUrl});
  const pulseRate=(selectedSong.estimatedBpm??120)/60,snowmanRate=4*pulseRate;
  const phase = ['playing','paused','countdown'].includes(state) ? movementFrame(ACTION_NOTES,time) : now/1000*8*pulseRate/(selectedSong.movementBeats??1);
  for (const toy of toys) {
    if (state==='finished' && toy.closest('.pose-lineup')) continue;
    sprite(toy,toy.dataset.toy==='snowman'&&!(toy.id==='hero'&&['playing','paused'].includes(state))?now/1000*snowmanRate:phase);
  }
  if (state==='finished') {
    const remain=Math.max(0,8-Math.floor((now-finishAt)/1000));
    $('hold-count').textContent=remain>0?'✦':'★';
    $('hold-label').textContent=photoUrl?'小舞者，合照完成！':remain>0?'保持你的 pose，笑一笑！':'小舞者，做得好！';
    if(!photoUrl&&!takingPhoto&&!remain&&!autoPhoto.pending&&!camera.pending&&!autoPhoto.enabled){$('finish-title').textContent='聖誕小舞者，太棒了！';$('finish-sub').textContent='可按立即拍照、重拍或再跳一次。';}
  }
  requestAnimationFrame(frame);
}
document.querySelectorAll('[data-song-id]').forEach(button=>button.onclick=()=>selectSong(button.dataset.songId));
selectSong(SONGS[0].id);
requestAnimationFrame(frame);
})();
