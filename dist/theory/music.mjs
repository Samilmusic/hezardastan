// Original SVG notation and synthesized teaching tones. No samples or microphone.
export const noteNames=['دو','دو دیز','ر','می بمل','می','فا','فا دیز','سل','لا بمل','لا','سی بمل','سی'];
export const noteName=n=>noteNames[((n%12)+12)%12]+' '+(Math.floor(n/12)-1);
export const frequency=n=>440*2**((n-69)/12);
export const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const positions=[0,0,1,2,2,3,3,4,5,5,6,6];
export function staffPosition(n,clef='treble'){return Math.floor(n/12)*7+positions[((n%12)+12)%12]-(clef==='bass'?25:37);}
export function staffSVG({notes=[64],beats=[],clef='treble',position=null}={}){
const width=Math.max(300,70+notes.length*54),bottom=116;
let body=Array.from({length:5},(_,i)=>`<line x1="14" y1="${bottom-i*16}" x2="${width-14}" y2="${bottom-i*16}"/>`).join('');
body+=`<text x="18" y="${clef==='bass'?99:112}" font-size="64" fill="currentColor" stroke="none" font-family="serif">${clef==='bass'?'𝄢':'𝄞'}</text>`;
notes.forEach((n,i)=>{const p=position??staffPosition(n,clef),x=72+i*54,y=bottom-p*8,b=beats[i]??1;
body+=`<g class="tn-note" data-note="${i}">`;
if(n==null){body+=`<text x="${x-6}" y="90" stroke="none" font-size="30">𝄽</text>`;}else{
for(let k=-2;k>=p;k-=2)body+=`<line x1="${x-17}" x2="${x+17}" y1="${bottom-k*8}" y2="${bottom-k*8}"/>`;
for(let k=10;k<=p;k+=2)body+=`<line x1="${x-17}" x2="${x+17}" y1="${bottom-k*8}" y2="${bottom-k*8}"/>`;
body+=`<ellipse cx="${x}" cy="${y}" rx="10" ry="7" transform="rotate(-18 ${x} ${y})" fill="${b>=2?'var(--tn-paper,#fffdf7)':'currentColor'}"/>`;
if(b<4)body+=`<path d="M${x+9} ${y-2}v-36"/>`;
if(b<1)body+=`<path d="M${x+9} ${y-38}q24 10 8 24" fill="none"/>`;
if([1.5,3,.75].includes(b))body+=`<circle cx="${x+19}" cy="${y-4}" r="2.5" fill="currentColor"/>`;
if([1,3,6,8,10].includes(n%12)&&position==null)body+=`<text x="${x-27}" y="${y+6}" font-size="19" stroke="none">${[3,8,10].includes(n%12)?'♭':'♯'}</text>`;
}
body+='</g>';});
return `<svg class="tn-staff" viewBox="0 0 ${width} 174" role="img" aria-label="${position!=null?'نت روی حامل':notes.map(n=>n==null?'سکوت':noteName(n)).join('، ')}" xmlns="http://www.w3.org/2000/svg" style="direction:ltr" stroke="currentColor" stroke-width="1.6">${body}</svg>`;
}
export function makeTimeline(d,bpm=80){const step=60/bpm,lead=d.count?4*step:0,offset=d.offbeat?.5*step:0;let cursor=lead+offset;const events=[];
(d.notes||[]).forEach((n,i)=>{const length=(d.beats?.[i]??1)*step;events.push({note:n,index:i,time:d.chord?lead:cursor,duration:length*.92});if(!d.chord)cursor+=length;});
const duration=d.chord?lead+Math.max(...events.map(e=>e.duration),0):cursor;
return {events,duration,step,lead};}
export class MusicPlayer{
constructor(){this.ctx=null;this.nodes=[];this.timers=[];this.running=false;this.epoch=0;}
async ready(){if(!this.ctx)this.ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});await this.ctx.resume();if(this.ctx.state!=='running')throw Error('پخش صدا فعال نشد؛ دوباره دکمهٔ پخش را لمس کن.');}
stop(){this.epoch++;for(const n of this.nodes)try{n.stop();}catch{}this.nodes=[];for(const t of this.timers)clearTimeout(t);this.timers=[];this.running=false;this.onstop?.();}
tone(note,when,duration,click=false){if(note==null)return;const c=this.ctx,o=c.createOscillator(),g=c.createGain();o.type=click?'sine':'triangle';o.frequency.value=click?note:frequency(note);g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(click?.13:.09,when+.012);g.gain.setValueAtTime(click?.1:.07,when+Math.min(.03,duration*.4));g.gain.exponentialRampToValueAtTime(.0001,when+Math.max(.04,duration));o.connect(g);g.connect(c.destination);o.start(when);o.stop(when+Math.max(.05,duration)+.02);o.onended=()=>{o.disconnect();g.disconnect();};this.nodes.push(o);}
async play(d,{bpm=d.bpm||80,onNote=()=>{},onBeat=()=>{}}={}){this.stop();const epoch=this.epoch;await this.ready();if(epoch!==this.epoch)return;this.running=true;const t=makeTimeline(d,bpm),base=this.ctx.currentTime+.08;
if(d.count){for(let i=0;i<Math.ceil(t.duration/t.step);i++){this.tone(i%4===0?1100:760,base+i*t.step,.05,true);this.timers.push(setTimeout(()=>onBeat(i),80+i*t.step*1000));}}
for(const e of t.events){this.tone(e.note,base+e.time,e.duration);this.timers.push(setTimeout(()=>onNote(e.index),80+e.time*1000));}
this.timers.push(setTimeout(()=>this.stop(),100+t.duration*1000));return t;}
async destroy(){this.stop();if(this.ctx&&this.ctx.state!=='closed')await this.ctx.close();this.ctx=null;}
}
