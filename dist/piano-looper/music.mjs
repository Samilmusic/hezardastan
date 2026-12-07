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
export function arrangement(chord,pulses,sub,style,bar){
 const max=pulses*sub, h=chord.high, n=h.length;
 const result=[{step:0,note:chord.bass,gain:.62,hold:1.7}];
 if(style==='wave'){
  for(let k=0;k<max;k++){
   const i=k%(2*n-2),j=i<n?i:2*n-2-i;
   result.push({step:k,note:h[j],gain:k%sub===0?.48:.35,hold:1.23,offset:k===0?.012:0});
  }
 }else if(style==='cinematic'){
  for(let k=0;k<max;k++){
   if(k===max-2)continue;
   const j=(k+Math.floor(k/3))%n;
   result.push({step:k,note:h[j]+(k===max-1&&h[j]<64?12:0),gain:k===0?.55:k%3===0?.47:.32,hold:1.65,offset:k===0?.018:0});
   if(k===2&&h[n-1]-h[j]>=3)result.push({step:k,note:h[n-1],gain:.27,hold:1.45,offset:.032});
  }
 }else{
  for(let k=0;k<max;k++){
   const j=k%2===0?(k/2)%n:(n-1-(k>>1)%n);
   result.push({step:k,note:h[j],gain:k%2===0?.48:.34,hold:1.18,offset:k===0?.016:0});
   if(k%3===1&&k<max-1)result.push({step:k+.5,note:h[(j+1)%n],gain:.24,hold:.66});
  }
 }
 if(max>=6)result.push({step:Math.floor(max/2),note:chord.bass+(bar%2!==0?12:0),gain:.36,hold:1.4});
 return result;
}
