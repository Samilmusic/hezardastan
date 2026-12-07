import {makeArranger,relocated} from './arranger.mjs?v=8';
import {setupNotation} from './notation.mjs?v=8';
import {parse,preset,expand,meterSpec} from './music.mjs?v=4';
import {phrasePosition,perform,sameHarmony} from './phrase.mjs?v=5';
const $=id=>document.getElementById(id);
const [tonic,mode,progression,make,chords,tempo,meter,pattern,count,click,play,stop,volume,status,error,current,next,beats,roll,list]=['tonic','mode','progression','preset','chords','tempo','meter','pattern','count','click','play','stop','volume','status','error','current','next','beats','roll','sequence'].map($);
const rhythm=$('rhythm'),sustain=$('sustain'),sustainValue=$('sustain-value');
const roomTone=$('room-tone'),keysNoise=$('keys-noise'),keysValue=$('keys-value');
const human=$('human-phrase'),phraseLabel=$('phrase-label');
const adjust=[rhythm,pattern,sustain,roomTone,keysNoise,human];
const pianoBank=$('piano-bank');
const config=[tonic,mode,progression,make,chords,tempo,meter,count,click,pianoBank];
const pedalAmount=()=>Number(sustain.value)/100;
const updatePedal=()=>{sustainValue.value=Number(sustain.value).toLocaleString('fa-IR')+'٪';};
sustain.addEventListener('input',updatePedal);
keysNoise.addEventListener('input',()=>{keysValue.value=Number(keysNoise.value).toLocaleString('fa-IR')+'٪';});
roomTone.addEventListener('change',()=>{if(session?.room)session.room.wet.gain.setTargetAtTime(roomTone.value==='dry'?0:.185,context.currentTime,.04);});
const refs=Array.from({length:14},(_,i)=>36+i*3);
const slice=4.25;
let context, master, session, ticket=0, loading=false;
const bankCache=new Map();
let timeline=[],activeSource='chords',notation;
const message=t=>{status.textContent=t};
const setVolume=()=>{if(master&&context)master.gain.setTargetAtTime(Number(volume.value)/100*.77,context.currentTime,.025)};
volume.addEventListener('input',setVolume);
function pieces(){
 try{
  const p=parse(chords.value);error.hidden=true;chords.removeAttribute('aria-invalid');return p;
 }catch(e){error.textContent=e.message;error.hidden=false;chords.setAttribute('aria-invalid','true');return null}
}
function showList(parts){
 list.replaceChildren(...parts.map(c=>{
  const e=document.createElement('span');e.textContent=c.label;
  if(c.bars>1){const b=document.createElement('small');b.textContent='×'+c.bars;e.append(b)}return e;
 }));
}
function beatSetup(n){
 beats.replaceChildren(...Array.from({length:n},()=>document.createElement('i')));
}
function paint(row,i,progress=0){
 current.textContent=row?.label||'—';next.textContent=row?.next||'—';
 const phr=row?.phr;phraseLabel.hidden=!phr?.label;
 if(phr?.label)phraseLabel.textContent='میزان '+phr.part.toLocaleString('fa-IR')+' از '+phr.total.toLocaleString('fa-IR')+' · '+phr.label;
 for(let j=0;j<beats.children.length;j++)beats.children[j].classList.toggle('active',j===i);
 if(!matchMedia('(prefers-reduced-motion:reduce)').matches)roll.style.setProperty('--progress',String(progress));
 [...list.children].forEach((e,j)=>e.classList.toggle('active',j===row?.index));
 if(row?.index!==undefined){
  const e=list.children[row.index];
  if(e&&(e.offsetLeft<list.scrollLeft||e.offsetLeft+e.offsetWidth>list.scrollLeft+list.clientWidth))list.scrollLeft=Math.max(0,e.offsetLeft-12);
 }
}
function preview(){
 const p=pieces();
 beatSetup(meterSpec(meter.value).pulses);
 draftList(p||[]);
 if(activeSource==='notes'){notationPreview();return;}
 if(p){showList(p);paint({label:p[0].label,next:(p[0].bars>1?p[0]:p[1]||p[0]).label},-1)}else{list.replaceChildren();paint(null,-1)}
}
make.addEventListener('click',()=>{picked=-1;chords.value=preset(tonic.value,mode.value,progression.value);preview()});
chords.addEventListener('input',()=>{picked=-1;preview()});meter.addEventListener('change',preview);
function setUI(){
 const locked=loading||Boolean(session);
 for(const el of config)el.disabled=locked;
 const nativeOn=!player.paused&&!player.ended;
 play.disabled=locked||rendering||nativeOn;stop.disabled=!locked&&!nativeOn;renderButton.disabled=rendering;
 for(const el of adjust)el.disabled=rendering;
 if(rendering)for(const el of config)el.disabled=true;
 picker.disabled=locked||rendering;undoState();notation?.lock(locked||rendering);
 stage.classList.toggle('is-playing',Boolean(session)||nativeOn);
}
function setPlaybackSession(){
 try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
}
async function decodeBank(decoder,file){
 const signal=typeof AbortSignal.timeout==='function'?AbortSignal.timeout(18000):undefined;
 const response=await fetch(new URL(file,import.meta.url),{signal});
 if(!response.ok)throw Error('piano bank unavailable');
 const decoded=await decoder.decodeAudioData(await response.arrayBuffer());
 const frames=Math.round(slice*decoded.sampleRate);
 if(decoded.length<frames*refs.length-4096)throw Error('incomplete piano bank');
 return refs.map((_,i)=>{
  const target=decoder.createBuffer(decoded.numberOfChannels,frames,decoded.sampleRate);
  for(let c=0;c<decoded.numberOfChannels;c++)target.copyToChannel(decoded.getChannelData(c).subarray(i*frames,(i+1)*frames),c);
  return target;
 });
}
async function loadSamples(decoder,type=pianoBank.value){
 if(!bankCache.has(type)){
  const ready=(async()=>type==='studio'?
   {type,soft:await decodeBank(decoder,'./studio-soft-v7.mp3'),firm:await decodeBank(decoder,'./studio-firm-v7.mp3')}:
   {type,soft:await decodeBank(decoder,'./salamander-pedal-v3.mp3')})();
  bankCache.set(type,ready);
  ready.catch(()=>{if(bankCache.get(type)===ready)bankCache.delete(type);});
 }
 return bankCache.get(type);
}
async function bank(){
 setPlaybackSession();
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio)throw Error('no Web Audio');
 if(!context){
  context=new Audio();
  const limited=context.createDynamicsCompressor();limited.threshold.value=-14;limited.knee.value=14;limited.ratio.value=3;limited.connect(context.destination);
  master=context.createGain();master.connect(limited);setVolume();
  context.addEventListener('statechange',()=>{
   if(session&&context.state!=='running'){halt(false);message('صدا مکث شد. پخش را دوباره بزن یا پخش سازگار را امتحان کن.');}
  });
 }
 let timer;
 try{
  const ready=context.resume();
  await Promise.race([ready,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('audio resume timed out')),2600)})]);
 }finally{clearTimeout(timer)}
 if(context.state!=='running')throw Error('audio not running');
 const [values]=await Promise.all([loadSamples(context),loadKeyNoise(context)]);
 if(context.state!=='running')throw Error('audio interrupted');
 return values;
}
const mixCache=new WeakMap();
function pianoRoom(ctx,bus,out){
 const wet=ctx.createGain(),filter=ctx.createBiquadFilter(),convo=ctx.createConvolver();
 filter.type='lowpass';filter.frequency.value=6000;
 let response=mixCache.get(ctx);
 if(!response){
  const sr=ctx.sampleRate,len=Math.floor(1.15*sr);response=ctx.createBuffer(2,len,sr);
  for(let c=0;c<2;c++){
   const d=response.getChannelData(c);let seed=(1836311903+183*c)>>>0;
   for(let i=Math.round(.022*sr);i<len;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const t=i/sr;d[i]=(seed/4294967296*2-1)*Math.exp(-t*5.8)*.10;
   }
   for(const [t,a] of [[.026,.7],[.046,.40],[.072,.29],[.101,.18]]){
    const i=Math.round((t+c*.004)*sr);d[i]+=a;
   }
  }
  mixCache.set(ctx,response);
 }
 convo.buffer=response;
 bus.connect(out);bus.connect(convo);convo.connect(filter);filter.connect(wet);wet.connect(out);
 wet.gain.value=roomTone.value==='dry'?0:.185;
 return {wet,filter,convo,disconnect(){wet.disconnect();filter.disconnect();convo.disconnect();}};
}
let noise=[],noisePromise;
async function loadKeyNoise(ctx){
 if(noise.length)return;
 if(!noisePromise)noisePromise=(async()=>{
  const signal=typeof AbortSignal.timeout==='function'?AbortSignal.timeout(8000):undefined;
  const r=await fetch(new URL('./keys-v4.mp3',import.meta.url),{signal});
  if(!r.ok)throw Error('key release samples unavailable');
  const decoded=await ctx.decodeAudioData(await r.arrayBuffer());
  const frames=Math.round(.32*decoded.sampleRate);
  noise=Array.from({length:4},(_,i)=>{
   const b=ctx.createBuffer(decoded.numberOfChannels,frames,decoded.sampleRate);
   for(let j=0;j<decoded.numberOfChannels;j++)b.copyToChannel(decoded.getChannelData(j).subarray(i*frames,(i+1)*frames),j);
   return b;
  });
 })().catch(()=>{noisePromise=null});
 return noisePromise;
}
function releaseSample(s,t,note,gain){
 const mix=Number(keysNoise.value)/100;
 if(!mix||!noise.length)return;
 const ctx=s.ctx||context;
 const source=ctx.createBufferSource(), loud=ctx.createGain();
 source.buffer=noise[Math.max(0,Math.min(3,Math.round((note-36)/12)))];
 loud.gain.value=mix*(.034+Math.min(.5,gain)*.050);
 source.connect(loud);loud.connect(s.bus);
 source.start(t);source.onended=()=>{source.disconnect();loud.disconnect()};
}

function note(s,e,t){
 const ctx=s.ctx||context;
 const nearest=Math.max(0,Math.min(refs.length-1,Math.round((e.note-36)/3)));
 const isStudio=s.bank.type==='studio',speed=2**((e.note-refs[nearest])/12);
 const blend=isStudio?Math.max(0,Math.min(1,(e.gain-.35)/.20)):0;
 const layers=isStudio?
  [[s.bank.soft[nearest],(1-blend)*1.39],[s.bank.firm[nearest],blend*.88]]:
  [[s.bank.soft[nearest],1]];
 const pedal=s.pedal||0,dry=e.duration??Math.max(.075,e.hold*s.unit*.82);
 const available=layers[0][0].duration/speed-.065;
 const harmonyEnd=s.changeAt==null?Infinity:Math.max(.09,s.changeAt-t);
 const releaseAt=Math.max(.045,Math.min(available,harmonyEnd,dry+pedal*(.24+s.bar*.74)));
 const release=.028+pedal*.065;
 for(const [sample,weight] of layers){
  if(weight<.025)continue;
  const source=ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
  source.buffer=sample;source.playbackRate.value=speed;
  filter.type='lowpass';filter.frequency.value=isStudio?6400+blend*4700:3200+e.gain*6500;
  source.connect(filter);filter.connect(gain);gain.connect(s.bus);
  gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(e.gain*weight,t+(isStudio?.0025:.005));
  gain.gain.setTargetAtTime(.0001,t+releaseAt,release);
  source.start(t);source.stop(t+Math.min(sample.duration/speed,releaseAt+release*5));
  source.onended=()=>{source.disconnect();gain.disconnect();filter.disconnect()};
 }
 releaseSample(s,t+Math.min(dry,releaseAt),e.note,e.gain);
}
function tick(s,t,accent){
 const ctx=s.ctx||context;
 const source=ctx.createOscillator(),g=ctx.createGain();source.frequency.value=accent?1320:940;
 g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(accent?.16:.10,t+.003);g.gain.exponentialRampToValueAtTime(.0001,t+.055);
 source.connect(g);g.connect(s.bus);source.start(t);source.stop(t+.057);source.onended=()=>{source.disconnect();g.disconnect()};
}
const noteTime=(s,e)=>Math.min(s.bar-.008,e.step*s.unit+(e.offset||0));
function notationPreview(){
 const a=notation?.timeline().events||[];
 paint(a.length?{label:a[0].label,next:a[1]?.label||a[0].label}:null,-1);
}
function fetchPlan(){
 if(activeSource==='notes'){
  const d=notation.timeline();
  if(!d.events.some(x=>!x.rest)){openPane('score');message('حداقل یک نت روی حامل بگذار.');$('note-letter').focus();return null;}
  return {rows:d.bars,score:d};
 }
 const p=pieces();
 if(!p){openPane('chords');$('chord-text-details').open=true;chords.focus();return null;}
 return {rows:expand(p),score:null};
}
function notesInBar(s,entry,at,now=-Infinity){
 const scale=s.bar/s.score.ticksPerBar;const start=entry.index*s.score.ticksPerBar;
 s.pedal=0;s.changeAt=undefined;
 for(const e of entry.events){
  const time=at+(e.at-start)*scale;
  if(time<now-.024)continue;
  if(!e.rest)note(s,{note:e.note,gain:.49,duration:e.ticks*scale},time);
  if(s.lights&&!e.rest)s.lights.push({at:time,note:e.note});
  if(s.scoreVisual)s.scoreVisual.push({at:time,until:time+e.ticks*scale,event:e});
 }
}
function followScore(s,t){
 if(!s.score)return;
 while(s.scoreVisual.length&&s.scoreVisual[0].at<=t){s.shownNote=s.scoreVisual.shift();}
 const e=s.shownNote?.event, mark=e&&t<s.shownNote.until?e.i:-1;
 if(mark!==s.noteMarker){
  s.noteMarker=mark;notation.active(mark);
  if(e&&mark>=0){current.textContent=e.label;next.textContent=s.score.events[(e.i+1)%s.score.events.length]?.label||'—';}
 }
}
function schedule(s){
 if(s!==session)return;
 const now=context.currentTime;
 // Drop missed time rather than firing a burst of old notes after a suspended tab.
 if(s.at<now-.055){const jump=Math.max(1,Math.floor((now-s.at)/s.bar)+1);s.counter+=jump;s.at+=jump*s.bar}
 while(s.at<now+.14){
  const index=s.counter-Number(s.pre);
  const rowFromScore=s.score&&index>=0?timeline[index%timeline.length]:null;
  const phr=index<0||s.score?null:phrasePosition(timeline,index,human.checked);
  const row=rowFromScore||phr?.row;
  const upcoming=phr?.next||timeline[0];
  const at=s.at;
  if(rowFromScore){notesInBar(s,rowFromScore,at,now);}
  else if(row){
   s.pedal=pedalAmount();s.changeAt=!sameHarmony(row,upcoming)?at+s.bar:undefined;
   for(const e of perform(phr,s,pattern.value,index,rhythm.value,human.checked)){
   const time=at+noteTime(s,e);
   if(time>=now-.024){const at=Math.max(now+.002,time);note(s,e,at);s.lights.push({at,note:e.note});}
   }
  }
  for(let p=0;p<s.pulses;p++)if(!row||s.withClick){
   const time=at+p*s.pulse;
   if(time>=now-.024)tick(s,Math.max(now+.002,time),p===0||(s.pulses===6&&p===3));
  }
  s.visual.push({at,row:s.score?null:row?{...row,next:upcoming.label,phr}:{label:'• • •',next:upcoming.label}});
  s.at+=s.bar;s.counter++;
 }
}
function draw(s){
 if(s!==session)return;
 const t=context.currentTime;
 drawKeys(s,t);
 while(s.visual.length>1&&s.visual[1].at<=t)s.visual.shift();
 const v=s.visual[0];
 if(v&&t>=v.at){
  const i=Math.min(s.pulses-1,Math.floor((t-v.at)/s.pulse));
  if(i!==s.lastBeat||v.at!==s.lastAt){
   if(s.score){for(let j=0;j<beats.children.length;j++)beats.children[j].classList.toggle('active',j===i);if(!s.reduced)roll.style.setProperty('--progress',String((t-v.at)/s.bar));}
   else paint(v.row,i,(t-v.at)/s.bar);
   s.lastBeat=i;s.lastAt=v.at;}
  else if(!s.reduced)roll.style.setProperty('--progress',String(Math.min(1,(t-v.at)/s.bar)));
 }
 followScore(s,t);s.frame=requestAnimationFrame(()=>draw(s));
}
function halt(show=true){
 ticket++;loading=false;
 if(session){
  const s=session;session=null;clearInterval(s.timer);cancelAnimationFrame(s.frame);
  const t=context.currentTime;s.bus.gain.cancelScheduledValues(t);s.bus.gain.setTargetAtTime(.0001,t,.013);
  setTimeout(()=>{s.bus.disconnect();s.room?.disconnect();},100);
 }
 lightsOff();notation?.active(-1);setUI();preview();if(show)message('لوپ متوقف شد');
}
// A browser-native file player offers a second output route for phones / in-app browsers.
const compatible=$('compatible'), renderButton=$('render-loop'), player=$('native-player');
let objectURL='', rendering=false;
function clearPlayer(){
 if(!objectURL)return;
 player.pause();player.removeAttribute('src');player.load();player.hidden=true;
 URL.revokeObjectURL(objectURL);objectURL='';
}
for(const el of [...config,...adjust,volume]){el.addEventListener('input',clearPlayer);el.addEventListener('change',clearPlayer)}
make.addEventListener('click',clearPlayer);
player.addEventListener('play',()=>{setPlaybackSession();if(session||loading)halt(false);message('پخش سازگار در حال اجراست.');setUI();});
player.addEventListener('pause',()=>{if(objectURL&&!rendering&&!session&&!loading&&player.currentTime>0)message('پخش سازگار مکث شد.');setUI();});
player.addEventListener('error',()=>{if(objectURL)message('پخش‌گر گوشی باز نشد. صفحه را در Safari باز کن.');});
function encodeWave(rendered){
 const {length,sampleRate,numberOfChannels:channels}=rendered;
 const ab=new ArrayBuffer(44+length*channels*2), v=new DataView(ab);
 const tag=(i,s)=>{for(let j=0;j<s.length;j++)v.setUint8(i+j,s.charCodeAt(j))};
 tag(0,'RIFF');v.setUint32(4,ab.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');
 v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);
 v.setUint32(24,sampleRate,true);v.setUint32(28,sampleRate*channels*2,true);
 v.setUint16(32,channels*2,true);v.setUint16(34,16,true);tag(36,'data');
 v.setUint32(40,ab.byteLength-44,true);
 const pcm=Array.from({length:channels},(_,i)=>rendered.getChannelData(i));
 const fade=Math.round(sampleRate*.024);
 for(let i=0;i<length;i++)for(let c=0;c<channels;c++){
  const y=Math.max(-1,Math.min(1,pcm[c][i]*Math.min(1,(length-1-i)/fade)));
  v.setInt16(44+(i*channels+c)*2,Math.round(y*32767),true);
 }
 return new Blob([ab],{type:'audio/wav'});
}
renderButton.addEventListener('click',async()=>{
 if(rendering)return;
 if(session||loading)halt(false);
 clearPlayer();setPlaybackSession();
 const plan=fetchPlan(),bpm=Number(tempo.value), Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 if(!plan)return;if(!Number.isInteger(bpm)||bpm<40||bpm>200){message('تمپو باید عددی بین ۴۰ و ۲۰۰ باشد.');openPane('playing');tempo.focus();return}
 const rows=plan.rows, spec=meterSpec(meter.value), pulse=60/bpm*spec.pulseFactor, bar=pulse*spec.pulses;
 const span=(!plan.score&&human.checked&&rows.length===1)?2:rows.length;
 const seconds=span*bar;
 if(seconds>60){message('پخش سازگار از لوپ تا ۶۰ ثانیه پشتیبانی می‌کند. توالی را کوتاه‌تر کن.');return}
 if(!Offline){message('این مرورگر پخش سازگار را پشتیبانی نمی‌کند. در Safari بازش کن.');return}
 rendering=true;setUI();message('در حال آماده‌کردن پخش‌گر گوشی…');
 try{
  const hz=32000,offline=new Offline(2,Math.ceil(seconds*hz),hz);
  const [values]=await Promise.all([loadSamples(offline),loadKeyNoise(offline)]);
  const bus=offline.createGain(),limiter=offline.createDynamicsCompressor();
  limiter.threshold.value=-14;limiter.ratio.value=3;bus.gain.value=Number(volume.value)/100*.77;
  pianoRoom(offline,bus,limiter);limiter.connect(offline.destination);
  const s={ctx:offline,bank:values,bus,unit:pulse/spec.sub,pedal:pedalAmount(),bar,score:plan.score};
  for(let i=0;i<span;i++){
   if(plan.score)notesInBar(s,rows[i],i*bar);
   else{const phr=phrasePosition(rows,i,human.checked);
   s.changeAt=!sameHarmony(phr.row,phr.next)?(i+1)*bar:undefined;
   for(const e of perform(phr,spec,pattern.value,i,rhythm.value,human.checked))note(s,e,i*bar+noteTime(s,e));}
   if(click.checked)for(let j=0;j<spec.pulses;j++)tick(s,i*bar+j*pulse,j===0||(spec.pulses===6&&j===3));
  }
  objectURL=URL.createObjectURL(encodeWave(await offline.startRendering()));
  player.src=objectURL;player.hidden=false;
  message('آماده شد؛ دکمهٔ Play خود پخش‌گر پایین را بزن.');
 }catch(e){message('پخش سازگار آماده نشد. صفحه را مستقیم در Safari باز کن.');}
 finally{rendering=false;setUI();}
});

stop.addEventListener('click',()=>{if(!player.paused){player.pause();try{player.currentTime=0;}catch{}}halt();const visible=document.querySelector('#rack-tabs [aria-selected=true]');if(visible?.id==='tab-score'||visible?.id==='tab-chords')openPane(visible.id.slice(4));});
play.addEventListener('click',async()=>{
 if(loading||session||rendering)return;
 player.pause();
 openFallback.hidden=true;
 const plan=fetchPlan();if(!plan)return;
 const bpm=Number(tempo.value);
 if(!Number.isInteger(bpm)||bpm<40||bpm>200){message('تمپو باید عددی بین ۴۰ و ۲۰۰ باشد.');openPane('playing');tempo.focus();return}
 const token=++ticket;loading=true;setUI();message('در حال آماده‌کردن پیانو…');
 try{
  const samples=await bank();if(token!==ticket)return;
  const spec=meterSpec(meter.value),pulse=60/bpm*spec.pulseFactor;
  timeline=plan.rows;loading=false;
  const bus=context.createGain();const room=pianoRoom(context,bus,master);
  const s={...spec,bank:samples,score:plan.score,scoreVisual:[],pre:count.checked,withClick:click.checked,pulse,unit:pulse/spec.sub,bar:pulse*spec.pulses,counter:0,at:context.currentTime+.095,bus,room,visual:[],lights:[],reduced:matchMedia('(prefers-reduced-motion:reduce)').matches};
  session=s;setUI();message('لوپ در حال پخش است.');schedule(s);
  s.timer=setInterval(()=>schedule(s),30);draw(s);
 }catch(e){
  if(token!==ticket)return;
  halt(false);openFallback.hidden=false;openNative();message('پخش مستقیم شروع نشد.');
 }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){player.pause();if(session||loading){halt(false);message('با خروج از صفحه، پخش متوقف شد.')}}});
const picker=$('chord-picker'),drafts=$('drafts'),pickRoot=$('pick-root'),pickQuality=$('pick-quality'),pickBars=$('pick-bars');
const addChord=$('pick-add'),replaceChord=$('pick-replace'),deleteChord=$('pick-delete'),builderHelp=$('builder-help');
const styleNote=$('style-note');
let picked=-1;
const recipes={
 'iran-ballad':['4/4','straight',77,75],'iran-dambuli':['6/8','native',106,31],
 'iran-dance':['6/8','native',119,24],'iran-open':['4/4','quarter',65,88],
 'iran-answer':['4/4','dotted',76,65],'iran-roll':['4/4','sixteenth',92,56]
};
pattern.addEventListener('change',()=>{
 const recipe=recipes[pattern.value];
 if(!recipe){styleNote.hidden=true;return;}
 const [signature,grid,bpm,pedal]=recipe;
 rhythm.value=grid;sustain.value=String(pedal);updatePedal();
 if(!session&&!loading){meter.value=signature;tempo.value=String(bpm);preview();readClock();styleNote.hidden=true;}
 else{styleNote.textContent='از میزان بعد؛ میزان و تمپو ثابت می‌مانند.';styleNote.hidden=false;}
 clearPlayer();
});
const undo=$('chord-undo'), undoStack=[];
const serialize=a=>a.map(x=>x.label+(x.bars>1?':'+x.bars:''));
function readClips(){return chords.value.trim()?serialize(parse(chords.value)):[];}
function undoState(){undo.disabled=!undoStack.length||Boolean(session)||loading||rendering;}
function applyClips(items,selection,text,focusGrip=false){
 undoStack.push(chords.value);if(undoStack.length>20)undoStack.shift();
 picked=selection;chords.value=items.join(' | ');clearPlayer();preview();
 builderHelp.textContent=text;undoState();
 if(focusGrip)drafts.children[picked]?.querySelector('.drag-grip')?.focus();
}
function moveClip(from,before,focusGrip=false){
 if(picker.disabled)return;
 const current=readClips(),moved=relocated(current,from,before);
 if(moved===current||before===from||before===from+1)return;
 applyClips(moved,before>from?before-1:before,'آکورد جابه‌جا شد.',focusGrip);
}
function removeClip(i){
 if(picker.disabled)return;
 const current=readClips();if(i<0||i>=current.length)return;
 current.splice(i,1);applyClips(current,-1,'آکورد حذف شد.');
}
const arranger=makeArranger({rack:drafts,trash:$('arrange-trash'),move:moveClip,remove:removeClip,select(i,c){
 picked=i;
 const raw=/^([A-G][#b]?)([^/]*)/i.exec(c.label);
 if(raw){
  pickRoot.value=raw[1][0].toUpperCase()+raw[1].slice(1);
  const q=raw[2].replace(/^M(?=[679]|$)/,'maj');
  if([...pickQuality.options].some(o=>o.value===q))pickQuality.value=q;
 }
 pickBars.value=String(c.bars);
 builderHelp.textContent='در حال ویرایش: '+c.label;
 replaceChord.disabled=false;deleteChord.disabled=false;
 picker.querySelector('.chord-form').open=true;
}});
function draftList(parts){
 if(picked>=parts.length)picked=-1;
 arranger.render(parts,picked);replaceChord.disabled=picked<0;deleteChord.disabled=picked<0;
}
undo.addEventListener('click',()=>{
 if(undo.disabled)return;
 chords.value=undoStack.pop();picked=-1;clearPlayer();preview();undoState();builderHelp.textContent='آخرین تغییر برگردانده شد.';
});
function builderChange(op){
 let a=[];
 try{if(chords.value.trim())a=parse(chords.value).map(x=>x.label+(x.bars>1?':'+x.bars:''));}catch{builderHelp.textContent='اول متن آکورد را درست کن یا پاکش کن.';chords.focus();return}
 const v=pickRoot.value+pickQuality.value+(pickBars.value==='1'?'':':'+pickBars.value);
 if(op==='add'){
  if(a.length>=16){builderHelp.textContent='توالی حداکثر ۱۶ آکورد دارد.';return}
  a.push(v);picked=a.length-1;
 }else if(picked>=0&&picked<a.length){
  if(op==='replace')a[picked]=v;
  else{a.splice(picked,1);picked=-1;}
 }else return;
 applyClips(a,picked,op==='add'?'اضافه شد: '+v:op==='replace'?'جایگزین شد: '+v:'آکورد حذف شد.');
}
addChord.addEventListener('click',()=>builderChange('add'));
replaceChord.addEventListener('click',()=>builderChange('replace'));
deleteChord.addEventListener('click',()=>builderChange('delete'));

const stage=$('stage'),bpmRead=$('bpm-read'),meterRead=$('meter-read'),openFallback=$('open-fallback');
const tabs=[...document.querySelectorAll('#rack-tabs [role=tab]')];
function openPane(id,focus=false){
 if((id==='score'||id==='chords')&&!loading&&!session&&!rendering&&player.paused){
  const m=id==='score'?'notes':'chords';
  if(m!==activeSource){activeSource=m;clearPlayer();document.body.dataset.source=m;$('play-source').textContent=m==='notes'?'نت‌نویسی':'آکورد';document.querySelector('.monitor-read span').textContent=m==='notes'?'نت جاری':'آکورد جاری';preview();message('آمادهٔ اجرا');}
 }
 for(const tab of tabs){
  const on=tab.id==='tab-'+id;tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;
  $(tab.getAttribute('aria-controls')).hidden=!on;
  if(on&&focus)tab.focus();
 }
 if(id==='score')notation?.tab();
}
tabs.forEach((tab,index)=>{
 tab.addEventListener('click',()=>openPane(tab.id.slice(4)));
 tab.addEventListener('keydown',e=>{
  let i=index;
  if(e.key==='ArrowLeft')i=(index+1)%tabs.length;
  else if(e.key==='ArrowRight')i=(index-1+tabs.length)%tabs.length;
  else if(e.key==='Home')i=0;
  else if(e.key==='End')i=tabs.length-1;
  else return;
  e.preventDefault();openPane(tabs[i].id.slice(4),true);
 });
});
function openNative(){
 openPane('tone');compatible.open=true;
}
openFallback.addEventListener('click',()=>{
 openNative();
 compatible.querySelector('summary')?.focus();
});
function readClock(){
 bpmRead.textContent=(tempo.value||'84')+' BPM';meterRead.textContent=meter.value;
}
for(const x of [tempo,meter])x.addEventListener('input',readClock);
const whiteSet=new Set([0,2,4,5,7,9,11]);
const keyElements=new Map(), svgNS='http://www.w3.org/2000/svg';
const whites=$('keyboard-ivory'),blacks=$('keyboard-ebony');
const size=474/29;
let loc=0;
function createKey(note,black,x){
 const elem=document.createElementNS(svgNS,'rect');
 const f={x:x.toFixed(2),y:black?337:335,width:(black?size*.62:size-.48).toFixed(2),height:black?22:33,rx:black?1.15:1.35,fill:black?'url(#ebony)':'url(#ivory)',stroke:black?'#0a070b':'#7f6d68','stroke-width':black?.58:.39};
 for(const [k,v] of Object.entries(f))elem.setAttribute(k,v);
 (black?blacks:whites).append(elem);keyElements.set(note,elem);
}
for(let n=36;n<=84;n++){
 const isWhite=whiteSet.has(n%12);
 createKey(n,!isWhite,149+size*loc-(isWhite?0:size*.31));
 if(isWhite)loc++;
}
const illuminated=new Map();
function lightsOff(){
 for(const note of illuminated.keys())keyElements.get(note)?.classList.remove('lit');
 illuminated.clear();
}
function drawKeys(s,t){
 if(s.reduced)return;
 while(s.lights.length&&s.lights[0].at<=t){
  const {at,note}=s.lights.shift();
  illuminated.set(note,at+.16);keyElements.get(note)?.classList.add('lit');
 }
 for(const [note,end] of illuminated)if(end<t){keyElements.get(note)?.classList.remove('lit');illuminated.delete(note);}
}
document.addEventListener('keydown',e=>{
 if(e.code!=='Space'||e.repeat||e.defaultPrevented||e.target.closest?.('button,input,textarea,select,a,summary,audio,[contenteditable]'))return;
 if(session||loading||!player.paused){e.preventDefault();stop.click();}
 else if(!rendering&&player.paused){e.preventDefault();play.click();}
});

notation=setupNotation({meter,onChange:()=>{clearPlayer();if(activeSource==='notes'&&notation)notationPreview();}});
readClock();
preview();
