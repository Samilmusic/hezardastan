import {arrangement,groove} from './music.mjs?v=4';

const pc=n=>(n+120)%12;
// Compare harmonic content and actual bass, not the spelling entered in the form.
export const sameHarmony=(a,b)=>Boolean(a&&b)&&a.bass===b.bass&&
 a.high.map(pc).sort((x,y)=>x-y).join(',')===b.high.map(pc).sort((x,y)=>x-y).join(',');
const names=['معرفی','پاسخ','مکث','جمع‌بندی'];
const register=n=>n<48?n+12:n>80?n-12:n;

export function phrasePosition(rows,absolute,enabled=true){
 const n=rows.length,index=absolute%n,row=rows[index],next=rows[(index+1)%n];
 if(!enabled)return {row,next,role:0,part:1,total:1,label:''};
 if(n===1){
  const role=absolute%2;
  return {row,next,role,part:role+1,total:2,label:names[role]};
 }
 const all=rows.every(c=>sameHarmony(c,row));
 if(all){
  const role=index%4;
  return {row,next,role,part:index+1,total:n,label:names[role]};
 }
 let behind=0,ahead=0;
 while(behind<Math.min(n-1,absolute)&&sameHarmony(rows[(index-1-behind+n)%n],row))behind++;
 while(ahead<n-1&&sameHarmony(rows[(index+1+ahead)%n],row))ahead++;
 const total=behind+ahead+1;
 const role=behind%4;
 return {row,next,role,part:behind+1,total,label:total>1?names[role]:''};
}

function leadTone(chord,next,target){
 const options=[...new Set(chord.high.flatMap(n=>[n-12,n,n+12]).filter(n=>n>=54&&n<=77))];
 if(!options.length)return chord.high.at(-1);
 const leading=next?.high??[];
 const score=n=>Math.abs(n-target)*.47+
  (leading.length?Math.min(...leading.map(x=>Math.min(Math.abs(x-n),Math.abs(x-n+12),Math.abs(x-n-12))))*.9:0);
 return options.sort((a,b)=>score(a)-score(b))[0];
}

export function perform(position,spec,style,bar,rhythm,enabled=true){
 const {row,next,role,part,total}=position;
 const source=arrangement(row,spec,style,bar,rhythm);
 if(!enabled)return source;
 const span=spec.pulses*spec.sub, upper=row.high, top=upper.at(-1);
 const lower=source.filter(e=>e.note<=row.bass+12&&e.step<=span/2&&e.gain>=.30);
 const lowerSet=new Set(lower);
 let treble=source.filter(e=>!lowerSet.has(e));
 const grid=groove(spec,rhythm);
 const lastGrid=grid.at(-1);
 const endAt=lastGrid>=span*.46?lastGrid:span*.72;
 const lastOfRepeat=total>1&&part===total;
 if(role>0){
  treble=treble.flatMap((e,i)=>{
   const f=e.step/span, k=upper.indexOf(e.note);
   if(role===1){
    if(treble.length>4&&i===1&&e.step<span*.36)return [];
    const proposed=i===0?top:(k>=0?upper[upper.length-1-k]:e.note);
    return [{...e,note:proposed,gain:e.gain*(f>.44?.94:.82),hold:e.hold*(f>.62?1.10:1.32)}];
   }
   if(role===2){
    if(treble.length>3&&i%3===1&&f>.08&&f<.88)return [];
    return [{...e,note:i%3===2&&e.note>=65?e.note-12:e.note,gain:e.gain*.79,hold:e.hold*1.36}];
   }
   const proposed=i===0?upper[Math.min(1,upper.length-1)]:e.note;
   return [{...e,note:proposed,gain:e.gain*(f>.56?1.01:.82),hold:e.hold*.97}];
  });
  if(lastOfRepeat||role===3){
   const final=treble.at(-1), desired=role===1?top-3:top;
   const target=leadTone(row,sameHarmony(row,next)?null:next,desired);
   if(final&&final.step>=span*.63){
    final.note=target;final.gain=Math.min(.40,final.gain);final.hold=Math.max(1.19,final.hold);
   }else{
    treble.push({step:endAt,note:target,gain:.34,hold:1.33});
   }
  }
 }
 const bass=lower.map((e,i)=>({...e,
  note:role===1&&i>0&&e.note===row.bass?row.bass+12:e.note,
  gain:e.gain*(role===2?.78:role===1?.89:1)}));
 const curve=role===0?[.92,1.03,1.07,.91]:role===1?[.89,.97,1.08,.87]:[.91,1.02,.94,.82];
 treble=treble.map((e,i)=>{
  const offset=(e.offset||0)+([.003,.012,.008,.018][(i+role)%4]);
  return {...e,note:register(e.note),offset:Math.min(.060,offset),gain:Math.min(.63,e.gain*curve[Math.min(3,Math.floor(4*e.step/span))])};
 });
 return [...bass,...treble].sort((a,b)=>a.step-b.step||((a.offset||0)-(b.offset||0)));
}
