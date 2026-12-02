(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PhotoEffects=api;})(typeof window==='object'?window:globalThis,()=>{
  'use strict';
  function shutter(context){
    if(!context||context.state!=='running')return false;
    // Two short mechanical clicks, independent of the optional rhythm taps.
    for(const [delay,length,volume] of [[0,.045,.38],[.075,.075,.25]]){
      const source=context.createBufferSource(),gain=context.createGain(),filter=context.createBiquadFilter();
      const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*length),context.sampleRate),samples=buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      source.buffer=buffer;filter.type='bandpass';filter.frequency.value=1800;filter.Q.value=.6;
      const at=context.currentTime+delay;
      gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(volume,at+.002);gain.gain.exponentialRampToValueAtTime(.001,at+length);
      source.connect(filter);filter.connect(gain);gain.connect(context.destination);
      source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
      source.start(at);source.stop(at+length);
    }
    return true;
  }
  return {shutter};
});
