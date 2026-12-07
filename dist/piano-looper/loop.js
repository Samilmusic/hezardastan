import {parse,preset,expand,meterSpec,arrangement} from './music.mjs?v=1';
const $=id=>document.getElementById(id);
const [tonic,mode,progression,make,chords,tempo,meter,pattern,count,click,play,stop,volume,status,error,current,next,beats,roll,list]=['tonic','mode','progression','preset','chords','tempo','meter','pattern','count','click','play','stop','volume','status','error','current','next','beats','roll','sequence'].map($);
const config=[tonic,mode,progression,make,chords,tempo,meter,pattern,count,click];
const refs=Array.from({length:14},(_,i)=>36+i*3);
const slice=2;
let context, buffers, master, session, ticket=0, loading=false;
let soundPromise=null, timeline=[];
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
 if(p){showList(p);paint({label:p[0].label,next:(p[0].bars>1?p[0]:p[1]||p[0]).label},-1)}else{list.replaceChildren();paint(null,-1)}
}
make.addEventListener('click',()=>{chords.value=preset(tonic.value,mode.value,progression.value);preview()});
chords.addEventListener('input',preview);meter.addEventListener('change',preview);
function setUI(){
 const locked=loading||Boolean(session);
 for(const el of config)el.disabled=locked;
 play.disabled=locked;stop.disabled=!locked;
}
async function bank(){
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio)throw Error('این مرورگر پخش تعاملی صدا را پشتیبانی نمی‌کند.');
 if(!context){
  context=new Audio();
  const limited=context.createDynamicsCompressor();limited.threshold.value=-14;limited.knee.value=14;limited.ratio.value=3;limited.connect(context.destination);
  master=context.createGain();master.connect(limited);setVolume();
 }
 await context.resume();
 if(buffers)return;
 if(!soundPromise)soundPromise=(async()=>{
  const response=await fetch(new URL('./salamander-v1.mp3',import.meta.url),{signal:AbortSignal.timeout?AbortSignal.timeout(15000):undefined});
  if(!response.ok)throw Error('فایل پیانو لود نشد؛ دوباره امتحان کن.');
  const decoded=await context.decodeAudioData(await response.arrayBuffer());
  const frames=Math.round(slice*decoded.sampleRate);
  if(decoded.length<frames*refs.length-4096)throw Error('فایل پیانو ناقص است.');
  buffers=refs.map((_,i)=>{
   const target=context.createBuffer(decoded.numberOfChannels,frames,decoded.sampleRate);
   for(let c=0;c<decoded.numberOfChannels;c++)target.copyToChannel(decoded.getChannelData(c).subarray(i*frames,(i+1)*frames),c);
   return target;
  });
 })().catch(e=>{soundPromise=null;throw e});
 await soundPromise;
}
function note(s,e,t){
 const nearest=Math.max(0,Math.min(refs.length-1,Math.round((e.note-36)/3)));
 const source=context.createBufferSource(), gain=context.createGain(), filter=context.createBiquadFilter();
 source.buffer=buffers[nearest];
 source.playbackRate.value=2**((e.note-refs[nearest])/12);
 filter.type='lowpass';filter.frequency.value=2700+e.gain*5500;
 source.connect(filter);filter.connect(gain);gain.connect(s.bus);
 gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(e.gain,t+.005);
 const end=Math.min(source.buffer.duration/source.playbackRate.value-.025,Math.max(.18,e.hold*s.unit+.37));
 gain.gain.setTargetAtTime(.0001,t+Math.max(.07,end-.18),.055);
 source.start(t);source.stop(t+end);source.onended=()=>{source.disconnect();gain.disconnect();filter.disconnect()};
}
function tick(s,t,accent){
 const source=context.createOscillator(),g=context.createGain();source.frequency.value=accent?1320:940;
 g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(accent?.16:.10,t+.003);g.gain.exponentialRampToValueAtTime(.0001,t+.055);
 source.connect(g);g.connect(s.bus);source.start(t);source.stop(t+.057);source.onended=()=>{source.disconnect();g.disconnect()};
}
function schedule(s){
 if(s!==session)return;
 const now=context.currentTime;
 // Drop missed time rather than firing a burst of old notes after a suspended tab.
 if(s.at<now-.055){const jump=Math.max(1,Math.floor((now-s.at)/s.bar)+1);s.counter+=jump;s.at+=jump*s.bar}
 while(s.at<now+s.bar+.12){
  const index=s.counter-Number(s.pre);
  const row=index<0?null:timeline[index%timeline.length];
  const upcoming=timeline[Math.max(0,index+1)%timeline.length];
  const at=s.at;
  if(row)for(const e of arrangement(row,s.pulses,s.sub,s.style,index)){
   const time=at+e.step*s.unit+(e.offset||0);
   if(time>=now-.024)note(s,e,Math.max(now+.002,time));
  }
  for(let p=0;p<s.pulses;p++)if(!row||s.withClick){
   const time=at+p*s.pulse;
   if(time>=now-.024)tick(s,Math.max(now+.002,time),p===0||(s.pulses===6&&p===3));
  }
  s.visual.push({at,row:row?{...row,next:upcoming.label}:{label:'• • •',next:upcoming.label}});
  s.at+=s.bar;s.counter++;
 }
}
function draw(s){
 if(s!==session)return;
 const t=context.currentTime;
 while(s.visual.length>1&&s.visual[1].at<=t)s.visual.shift();
 const v=s.visual[0];
 if(v&&t>=v.at){
  const i=Math.min(s.pulses-1,Math.floor((t-v.at)/s.pulse));
  if(i!==s.lastBeat||v.at!==s.lastAt){paint(v.row,i,(t-v.at)/s.bar);s.lastBeat=i;s.lastAt=v.at;}
  else if(!s.reduced)roll.style.setProperty('--progress',String(Math.min(1,(t-v.at)/s.bar)));
 }
 s.frame=requestAnimationFrame(()=>draw(s));
}
function halt(show=true){
 ticket++;loading=false;
 if(session){
  const s=session;session=null;clearInterval(s.timer);cancelAnimationFrame(s.frame);
  const t=context.currentTime;s.bus.gain.cancelScheduledValues(t);s.bus.gain.setTargetAtTime(.0001,t,.013);
  setTimeout(()=>s.bus.disconnect(),90);
 }
 setUI();preview();if(show)message('لوپ متوقف شد');
}
stop.addEventListener('click',()=>halt());
play.addEventListener('click',async()=>{
 if(loading||session)return;
 const parsed=pieces();if(!parsed){chords.focus();return}
 const bpm=Number(tempo.value);
 if(!Number.isInteger(bpm)||bpm<40||bpm>200){message('تمپو باید عددی بین ۴۰ و ۲۰۰ باشد.');tempo.focus();return}
 const token=++ticket;loading=true;setUI();message('در حال آماده‌کردن پیانو…');
 try{
  await bank();if(token!==ticket)return;
  const spec=meterSpec(meter.value),pulse=60/bpm*spec.pulseFactor;
  timeline=expand(parsed);loading=false;
  const bus=context.createGain();bus.connect(master);
  const s={...spec,pre:count.checked,withClick:click.checked,style:pattern.value,pulse,unit:pulse/spec.sub,bar:pulse*spec.pulses,counter:0,at:context.currentTime+.095,bus,visual:[],reduced:matchMedia('(prefers-reduced-motion:reduce)').matches};
  session=s;setUI();message('لوپ در حال پخش است.');schedule(s);
  s.timer=setInterval(()=>schedule(s),30);draw(s);
 }catch(e){
  if(token!==ticket)return;
  halt(false);message('صدا آماده نشد. دوباره پخش را بزن یا این صفحه را در Safari یا Chrome باز کن.');
 }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(session||loading)){halt(false);message('با خروج از صفحه، پخش متوقف شد.')}});
preview();
