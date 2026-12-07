const ns='http://www.w3.org/2000/svg';
const pitchClass={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const letters=Object.keys(pitchClass);
const pitchFa={C:'دو',D:'رِ',E:'می',F:'فا',G:'سل',A:'لا',B:'سی'};
const durations={w:16,h:8,d:6,q:4,e:2,s:1};
const faDur={w:'گرد',h:'سفید',d:'سیاه نقطه‌دار',q:'سیاه',e:'چنگ',s:'دولاچنگ'};
const limit=64;
const dbase=m=>m==='6/8'?12:m==='3/4'?12:16;
const nameOf=n=>n.rest?'R':n.letter+n.acc+n.oct;
const labelOf=n=>n.rest?'سکوت':pitchFa[n.letter]+({'#':' دیز',b:' بمل','':''}[n.acc]);
const toMIDI=n=>12*(n.oct+1)+pitchClass[n.letter]+({'#':1,b:-1,'':0}[n.acc]);
export function notesFromText(raw){
 const a=raw.trim().replaceAll('♯','#').replaceAll('♭','b').replaceAll('،',',').split(/[\s,|;]+/).filter(Boolean);
 if(a.length>limit)throw Error('حداکثر ۶۴ نت یا سکوت در هر قطعه.');
 return a.map(token=>{
  const r=/^R(?::([whdqes]))?$/i.exec(token);if(r)return {rest:true,code:r[1]?.toLowerCase()||'q'};
  const p=/^([A-G])([#b]?)([3-5])(?::([whdqes]))?$/i.exec(token);
  if(!p)throw Error('«'+token+'» خوانده نشد. نمونه: C4:q D4:e Bb4:e R:q');
  return {letter:p[1].toUpperCase(),acc:p[2].toLowerCase(),oct:Number(p[3]),code:p[4]?.toLowerCase()||'q',rest:false};
 });
}
export function scoreTimeline(notes,meter){
 const ticksPerBar=dbase(meter);let ticks=0;
 const events=notes.map((n,i)=>{
  const out={...n,i,at:ticks,ticks:durations[n.code],label:nameOf(n),fa:labelOf(n),note:n.rest?null:toMIDI(n)};
  ticks+=out.ticks;return out;
 });
 const bars=Array.from({length:Math.ceil(ticks/ticksPerBar)},(_,i)=>({
  events:events.filter(n=>Math.floor(n.at/ticksPerBar)===i), index:i, notes:true, label:'—'
 }));
 return {events,bars,ticks,ticksPerBar};
}
const make=(tag,attrs={},content)=>{
 const e=document.createElementNS(ns,tag);
 for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
 if(content!==undefined)e.textContent=content;
 return e;
};
function yPos(n){return 104-(7*(n.oct-4)+letters.indexOf(n.letter))*6;}
export function setupNotation({meter,onChange}){
 const $=id=>document.getElementById(id);
 const svg=$('score'),scroller=$('score-scroll'),text=$('score-text'),letter=$('note-letter'),acc=$('note-acc'),oct=$('note-oct'),dur=$('note-dur'),msg=$('note-result');
 const add=$('note-add'),rest=$('note-rest'),edit=$('note-edit'),del=$('note-delete'),example=$('score-example'),apply=$('score-apply');
 let notes=[],selected=-1,locked=false,active=-1;
 try{notes=notesFromText(localStorage.getItem('hamnavaz-score-v1')||'');}catch{}
 function boxButtons(){for(const el of [letter,acc,oct,dur,add,rest,example,text,apply])el.disabled=locked;edit.disabled=locked||selected<0;del.disabled=locked||selected<0;}
 function select(index){
  if(locked||!notes[index])return;selected=index;
  const n=notes[index];if(!n.rest){letter.value=n.letter;acc.value=n.acc;oct.value=String(n.oct)}dur.value=n.code;
  for(const el of svg.querySelectorAll('[data-note-index]'))el.classList.toggle('chosen',Number(el.dataset.noteIndex)===selected);
  msg.textContent=(index+1).toLocaleString('fa-IR')+' · '+labelOf(n)+' · '+faDur[n.code];boxButtons();
 }
 function refresh(force=false){
  const oldScroll=scroller.scrollLeft, data=scoreTimeline(notes,meter.value);
  const width=Math.max(315,65+Math.max(1,data.bars.length)*data.ticksPerBar*10);
  svg.setAttribute('viewBox','0 0 '+width+' 176');svg.setAttribute('width',String(width));svg.setAttribute('height','176');svg.replaceChildren();
  for(const y of [44,56,68,80,92])svg.append(make('line',{x1:18,y1:y,x2:width-12,y2:y,class:'staff-line'}));
  const clef=make('path',{d:'M40 111c-12 10-23-2-15-10 6-5 15 2 8 7m7 3c14-9-1-62-5-92-3-15 10-28 12-17 4 17-17 39-28 55C7 82 35 96 48 80c11-15-5-29-15-20-6 5-3 12 2 12',transform:'translate(2 18) scale(.77)',class:'staff-clef'});svg.append(clef);
  const lane=53;
  for(let i=0;i<=Math.max(1,data.bars.length);i++){
   const x=Math.min(width-12,lane+i*data.ticksPerBar*10);
   svg.append(make('line',{x1:x,x2:x,y1:34,y2:100,class:i===0?'staff-start':'staff-bar'}));
   if(i<Math.max(1,data.bars.length))svg.append(make('text',{x:x+4,y:25,class:'staff-measure'},String(i+1).padStart(2,'0')));
  }
  for(const e of data.events){
   const x=lane+12+e.at*10,y=e.rest?68:yPos(e);
   const g=make('g',{'data-note-index':e.i,class:'staff-note'+(e.i===selected?' chosen':'')+(e.i===active?' sounding':''),tabindex:locked?-1:0,role:'button','aria-label':labelOf(e)+' '+faDur[e.code]+'، شمارهٔ '+(e.i+1)});
   g.append(make('rect',{x:x-8,y:3,width:18,height:164,rx:4,class:'staff-hit'}));
   if(e.rest){
    if(e.code==='w'||e.code==='h')g.append(make('rect',{x:x-5,y:e.code==='w'?68:62,width:12,height:5,class:'rest-symbol'}));
    else if(e.code==='e'||e.code==='s'){
     g.append(make('path',{d:'M '+(x+4)+' 60l-5 19m5-18c-2 6-11 1-7-1 1-1 4 1 3 3'+(e.code==='s'?'m2 4c-3 6-11 1-7-1 1-1 4 1 3 3':''),class:'rest-stroke'}));
    }else g.append(make('path',{d:'M '+(x-2)+' 53l6 9-4 4 6 8c-9-2-11 3-5 7',class:'rest-stroke'}));
   }else{
    if(y>=104)for(let k=104;k<=y;k+=12)g.append(make('line',{x1:x-9,y1:k,x2:x+9,y2:k,class:'staff-line'}));
    if(y<=32)for(let k=32;k>=y;k-=12)g.append(make('line',{x1:x-9,y1:k,x2:x+9,y2:k,class:'staff-line'}));
    if(e.acc)g.append(make('text',{x:x-17,y:y+4,class:'acc-symbol'},e.acc==='#'?'♯':'♭'));
    g.append(make('ellipse',{cx:x,cy:y,rx:e.code==='w'?6.8:5.4,ry:3.9,transform:'rotate(-17 '+x+' '+y+')',class:'notehead'+(['w','h'].includes(e.code)?' hollow':'')}));
    if(e.code!=='w'){
     const down=y<65, xx=x+(down?-4.5:4.5), end=y+(down?29:-29);
     g.append(make('line',{x1:xx,y1:y,x2:xx,y2:end,class:'note-stem'}));
     if(e.code==='e'||e.code==='s')for(let j=0;j<(e.code==='s'?2:1);j++){
      const yy=end+j*(down?-6:6);g.append(make('path',{d:'M '+xx+' '+yy+'q 13 '+(down?-5:5)+' 8 '+(down?-14:14),class:'note-stem'}));
     }
    }
    if(e.code==='d')g.append(make('circle',{cx:x+10,cy:y-1,r:1.65,class:'rest-symbol'}));
   }
   g.append(make('text',{x,y:165,'text-anchor':'middle',class:'staff-name'},e.label));
   g.addEventListener('click',ev=>{ev.stopPropagation();select(e.i);});
   g.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();select(e.i);}});
   svg.append(g);
  }
  scroller.scrollLeft=force?svg.getBoundingClientRect().width:oldScroll;boxButtons();
 }
 function write(message,scroll=false){
  text.value=notes.map(n=>nameOf(n)+':'+n.code).join(' ');
  try{localStorage.setItem('hamnavaz-score-v1',text.value);}catch{}
  msg.textContent=message;refresh(scroll);onChange?.();
 }
 function draft(isRest=false){return isRest?{rest:true,code:dur.value}:{letter:letter.value,acc:acc.value,oct:Number(oct.value),code:dur.value,rest:false};}
 function append(n){
  if(locked)return;
  if(notes.length>=limit){msg.textContent='حداکثر ۶۴ نت یا سکوت.';return;}
  notes.push(n);selected=notes.length-1;write(labelOf(n)+' اضافه شد.',true);
 }
 svg.addEventListener('click',e=>{
  if(locked||e.target.closest?.('[data-note-index]'))return;
  const matrix=svg.getScreenCTM();if(!matrix)return;
  const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
  const point=p.matrixTransform(matrix.inverse());
  if(point.x<53||point.y<25||point.y>146)return;
  const steps=Math.round((104-point.y)/6), i=(steps%7+7)%7, octave=4+Math.floor(steps/7);
  if(octave<3||octave>5)return;
  letter.value=letters[i];oct.value=String(octave);append(draft());
 });
 add.addEventListener('click',()=>append(draft()));rest.addEventListener('click',()=>append(draft(true)));
 edit.addEventListener('click',()=>{if(!locked&&notes[selected]){notes[selected]=draft(notes[selected].rest);write('نت انتخاب‌شده به‌روز شد.');}});
 del.addEventListener('click',()=>{if(!locked&&notes[selected]){notes.splice(selected,1);selected=Math.min(selected,notes.length-1);write('حذف شد.');}});
 example.addEventListener('click',()=>{
  if(locked)return;
  // Do not silently overwrite a student's score.
  if(notes.length){text.value='A4:q C5:e B4:e A4:q E4:q | G4:q A4:q R:q A4:q';$('score-details').open=true;text.focus();msg.textContent='نمونه آماده است؛ برای جایگزینی «اعمال متن» را بزن.';return;}
  notes=notesFromText('A4:q C5:e B4:e A4:q E4:q | G4:q A4:q R:q A4:q');selected=-1;write('نمونه آمادهٔ پخش است.');
 });
 apply.addEventListener('click',()=>{if(locked)return;try{const a=notesFromText(text.value);notes=a;selected=-1;write('نت‌ها ثبت شدند.');}catch(e){msg.textContent=e.message;text.focus();}});
 meter.addEventListener('change',()=>refresh());
 write(notes.length?'':'نت یا سکوت اضافه کن.');
 return {
  timeline:()=>scoreTimeline(notes,meter.value),
  lock(on){locked=on;boxButtons();for(const e of svg.querySelectorAll('[data-note-index]'))e.tabIndex=on?-1:0;},
  active(i){
   if(i===active)return;active=i;
   for(const e of svg.querySelectorAll('[data-note-index]'))e.classList.toggle('sounding',Number(e.dataset.noteIndex)===i);
   const shown=svg.querySelector('[data-note-index="'+i+'"]');
   if(shown){const r=shown.getBoundingClientRect(),box=scroller.getBoundingClientRect();if(r.right>box.right||r.left<box.left)scroller.scrollLeft+=r.left-box.left-78;}
  },
  tab(){refresh();}
 };
}
