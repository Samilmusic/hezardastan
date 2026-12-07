export const names=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const roots={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const pitch=s=>(roots[s[0].toUpperCase()]+(s[1]==='#'?1:s[1]==='b'?-1:0)+12)%12;
const kinds={'':[0,4,7],m:[0,3,7],min:[0,3,7],maj:[0,4,7],7:[0,4,7,10],m7:[0,3,7,10],maj7:[0,4,7,11],mmaj7:[0,3,7,11],6:[0,4,7,9],m6:[0,3,7,9],sus2:[0,2,7],sus4:[0,5,7],'7sus4':[0,5,7,10],add9:[0,4,7,14],madd9:[0,3,7,14],9:[0,4,7,10,14],m9:[0,3,7,10,14],maj9:[0,4,7,11,14],dim:[0,3,6],dim7:[0,3,6,9],m7b5:[0,3,6,10],aug:[0,4,8],'5':[0,7]};
export function parse(raw){
 const parts=raw.trim().replaceAll('♭','b').replaceAll('♯','#').replaceAll('،',',').replace(/[۰-۹٠-٩]/g,n=>String(n.charCodeAt(0)%16)).split(/[\s|,;]+/).filter(Boolean);
 if(!parts.length||parts.length>16)throw Error('بین ۱ تا ۱۶ آکورد وارد کن.');
 return parts.map(label=>{
  const m=/^([a-g][#b]?)([\w+#ºøΔ-]*)(?:\/([a-g][#b]?))?(?::([1-8]))?$/i.exec(label);
  const kind=m?.[2].replace(/^M(?=[679]|$)/,'maj').replace(/^-/,'m').replace(/^Δ/,'maj').replace(/^º/,'dim').replace(/^ø7?$/,'m7b5').replace(/^\+$/,'aug').toLowerCase();
  if(!m||!Object.hasOwn(kinds,kind))throw Error('آکورد «'+label+'» شناخته نشد. نمونه: Am9 | Fmaj7 | C/E | G7:2');
  const r=pitch(m[1]), bass=36+pitch(m[3]||m[1]);
  let at=48+r; if(at<53)at+=12;
  const high=kinds[kind].map(n=>at+n);
  for(let j=0;j<high.length;j++)if(high[j]>75)high[j]-=12;
  high.sort((a,b)=>a-b);
  return {label:label.split(':')[0],bars:Number(m[4]||1),bass,high};
 });
}
const sets={
 minor:{night:[[0,'m9'],[8,'maj7'],[3,'maj7'],[10,'sus4']],pop:[[0,'m'],[8,''],[3,''],[10,'']],jazz:[[0,'m9'],[5,'m7'],[2,'m7b5'],[7,'7']]},
 major:{night:[[0,'maj9'],[9,'m7'],[5,'maj7'],[7,'sus4']],pop:[[0,''],[7,''],[9,'m'],[5,'']],jazz:[[2,'m7'],[7,'7'],[0,'maj9'],[9,'m7']]}
};
export function preset(key,mode,color){return sets[mode][color].map(([n,s])=>names[(pitch(key)+n)%12]+s).join(' | ');}
export function expand(chords){return chords.flatMap((c,index)=>Array.from({length:c.bars},()=>({...c,index})));}
export function meterSpec(m){return m==='6/8'?{pulses:6,sub:1,pulseFactor:1/3}:m==='3/4'?{pulses:3,sub:2,pulseFactor:1}:{pulses:4,sub:2,pulseFactor:1};}
const fractions={
 quarter:[0], straight:[0,.5], sixteenth:[0,.25,.5,.75],
 triplet:[0,1/3,2/3], swing:[0,2/3], dotted:[0,.75]
};
export function groove(spec,rhythm){
 const group=spec.pulses===6?3:1, groups=spec.pulses/group, block=group*spec.sub;
 if(rhythm==='sync'){
  const cell=groups===4?[0,1.5,2,3.5]:groups===3?[0,.75,1.5,2.5]:[0,.65,1,1.65];
  return cell.map(v=>v*block);
 }
 const f=fractions[rhythm]||(group===3?fractions.triplet:fractions.straight);
 return Array.from({length:groups},(_,j)=>f.map(v=>(j+v)*block)).flat();
}
export function arrangement(chord,spec,style,bar,rhythm='native'){
 if(style.startsWith('iran-'))return iranArrangement(chord,spec,style,bar,rhythm);
 const {pulses,sub}=spec,max=pulses*sub,h=chord.high,n=h.length;
 const grid=groove(spec,rhythm), mirrored=k=>{const j=k%(2*n-2);return j<n?j:2*n-2-j};
 const result=[{step:0,note:chord.bass,gain:.59,hold:1.35}];
 const push=(step,note,gain,hold,offset=0)=>result.push({step,note:Math.min(84,note),gain,hold,offset});
 for(let i=0;i<grid.length;i++){
  const step=grid[i],onBeat=Math.abs(step/sub-Math.round(step/sub))<.001;
  let v;
  let level=onBeat?.45:.34, hold=1.12;
  if(style==='rise')v=h[i%n];
  else if(style==='fall')v=h[n-1-i%n];
  else if(style==='wave'){v=h[mirrored(i)];hold=1.38;}
  else if(style==='alberti'){
   const p=[0,n-1,Math.min(1,n-1),n-1];v=h[p[i%4]];hold=.76;
  }else if(style==='octave'){
   v=h[Math.floor(i/2)%n]+(i%2&&h[Math.floor(i/2)%n]<70?12:0);level=i%2?.32:.46;
  }else if(style==='cinematic'){
   if(grid.length>5&&i===grid.length-2)continue;
   v=h[(i+Math.floor(i/3))%n];hold=1.5;
   if(i===2&&h[n-1]-v>=3)push(step,h[n-1],.23,1.35,.029);
  }else if(style==='woven'){
   v=h[i%2===0?(i/2)%n:(n-1-(i>>1)%n)];
   const gap=(grid[i+1]??max)-step;
   if(i%3===1&&gap>=.58)push(step+gap*.5,h[(i+1)%n],.22,.48);
  }else if(style==='nocturne'){
   v=h[mirrored(i)];hold=1.65;
   if(i%4===0)push(step,h[n-1],.32,1.5,.034);
   if(i%4===3)level=.26;
  }else if(style==='harp'){
   v=h[i%n]+(i%Math.max(3,n)===Math.max(3,n)-1?12:0);hold=1.35;
   if(i===0||i===grid.length-2)push(step,h[(i+1)%n],.23,1.1,.026);
  }else if(style==='ballad'){
   if(i%2===0){
    for(let k=0;k<n;k++)push(step,h[k],.30-k*.014,1.75,k*.018);
    continue;
   }
   v=h[n-1-i%n];hold=1.0;level=.28;
  }else if(style==='question'){
   const k=bar%2===0?i:grid.length-1-i;
   v=h[mirrored(k)];if(i%3===2)level=.24;
  }else {
   v=h[i%n];if(i%2===1&&v>61)v-=12;
   level=i%3===0?.46:.29;hold=.9;
  }
  // Keep the downbeat legible. Small hand offsets never move the rhythmic grid.
  push(step,v,level,hold,i===0?.012:i%4===3?.008:0);
 }
 if(grid.length>=6&&style!=='ballad')push(max/2,chord.bass+(bar%2?12:0),.31,1.2);
 return result.sort((a,b)=>a.step-b.step||((a.offset||0)-(b.offset||0)));
}
function iranArrangement(chord,spec,style,bar,rhythm){
 const max=spec.pulses*spec.sub, h=chord.high, n=h.length;
 const [l,m,top]=[h[0],h[Math.min(1,n-1)],h[n-1]], b=chord.bass;
 const bass=(oct=0)=>b+oct;
 const u=max/(spec.pulses===6?2:spec.pulses), slots=groove(spec,rhythm);
 const out=[];
 const e=(f,note,gain,hold=1,offset=0)=>{if(f>=0&&f<max)out.push({step:f,note:Math.min(78,note),gain,hold,offset})};
 const subAt=(i,fallback)=>slots[i]??fallback*max;
 const dyad=(at,notes,gain,hold)=>notes.forEach((k,i)=>e(at,k,gain-i*.036,hold,.022*i));
 if(style==='iran-ballad'){
  e(0,b,.58,1.6);e(subAt(1,.13),l,.32,1.4);e(subAt(2,.25),m,.35,1.35);
  dyad(subAt(3,.38),[top,m],.43,1.35);e(max*.55,b+12,.30,1);
  e(subAt(slots.length-1,.85),bar%2===0?top:l,.27,.9);
 }else if(style==='iran-dambuli'){
  const groups=spec.pulses===6?2:spec.pulses;
  for(let j=0;j<groups;j++){
   const at=j*u;e(at,bass(j%2?7:0),j===0?.62:.49,.8);
   dyad(at+u*(j%2?.33:.58),[m,top],.51,.43);
   e(at+u*(j%2?.78:.89),l,.24,.37);
  }
 }else if(style==='iran-dance'){
  e(0,b,.68,.75);dyad(u/3,[m,top],.47,.5);e(2*u/3,l,.33,.45);
  for(let f=u;f<max;f+=u){
   e(f,b+12,.43,.5);e(f+u/3,l,.26,.37);dyad(f+2*u/3,[m,top],.52,.42);
  }
 }else if(style==='iran-open'){
  e(0,b,.60,1.9);e(max*.19,b+12,.27,1.4);
  dyad(subAt(Math.floor(slots.length*.37),.35),[l,top],.39,1.65);
  e(max*.59,m,.30,1.6);dyad(max*.76,[l,top],.31,1.4);
 }else if(style==='iran-answer'){
  e(0,b,.57,1.7);
  const line=bar%2?[top,m,l,m]:[l,m,top,m];
  for(let j=0;j<line.length;j++){
   const i=Math.min(slots.length-1,Math.floor(j*slots.length/4));
   e(subAt(i,j/4),line[j],j===2?.54:.32,1.46,.018+j*.004);
  }
  e(max*.48,b+12,.28,.9);
 }else{
  e(0,b,.56,1.50);
  const line=[l,m,top,l,m,top,top,m,l,m,top,m];
  for(let j=0;j<slots.length;j++){
   const k=bar%2?line.length-1-(j%line.length):j%line.length;
   const swell=.24+.23*Math.sin(Math.PI*(j+1)/(slots.length+1));
   e(slots[j],line[k],swell,.98,j%4===2?.014:0);
  }
  e(max*.5,b+12,.29,1.1);
 }
 return out.sort((a,b)=>a.step-b.step);
}
