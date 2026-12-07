const gripSvg='<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.6"/><circle cx="15" cy="5" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="19" r="1.6"/><circle cx="15" cy="19" r="1.6"/></svg>';
const xSvg='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
const fmt=n=>String(n).padStart(2,'0');
export function relocated(items,from,before){
 if(!Number.isInteger(from)||!Number.isInteger(before)||from<0||from>=items.length||before<0||before>items.length)return items;
 const next=items.slice();const [entry]=next.splice(from,1);next.splice(before>from?before-1:before,0,entry);return next;
}
export function makeArranger({rack,trash,select,remove,move}){
 let live=null,raf=0;
 const target=(x,y)=>{
  const e=document.elementFromPoint(x,y);
  if(e?.closest('#arrange-trash')===trash)return {kind:'trash'};
  if(!e||!rack.contains(e))return null;
  const clip=e.closest('.chord-clip');
  if(!clip){const r=rack.getBoundingClientRect();return {kind:'slot',before:x<r.left+22?0:rack.children.length};}
  const rect=clip.getBoundingClientRect(),i=Number(clip.dataset.index);
  return {kind:'slot',before:x<rect.x+rect.width/2?i:i+1};
 };
 function cleanMarks(){
  trash.classList.remove('drop-on');rack.classList.remove('drop-end');
  for(const e of rack.children)e.classList.remove('drop-before');
 }
 function paintTarget(){
  if(!live?.started)return;
  const t=target(live.x,live.y);cleanMarks();
  if(t?.kind==='trash')trash.classList.add('drop-on');
  else if(t?.kind==='slot'){
   const clip=rack.children[t.before];
   if(clip)clip.classList.add('drop-before');else rack.classList.add('drop-end');
  }
 }
 function animate(){
  if(!live?.started)return;
  const {left,right,top,bottom}=rack.getBoundingClientRect();
  if(live.y>=top-12&&live.y<=bottom+12){
   if(live.x>right-23&&live.x<right+18)rack.scrollLeft+=11;
   else if(live.x<left+23&&live.x>left-18)rack.scrollLeft-=11;
  }
  paintTarget();raf=requestAnimationFrame(animate);
 }
 function finish(e,apply){
  if(!live||e.pointerId!==live.id)return;
  const state=live;live=null;cancelAnimationFrame(raf);
  if(state.handle.hasPointerCapture?.(state.id))state.handle.releasePointerCapture(state.id);
  state.card.classList.remove('drag-source');rack.classList.remove('dragging');cleanMarks();state.ghost?.remove();
  if(!apply||!state.started)return;
  const to=target(e.clientX,e.clientY);
  if(to?.kind==='trash')remove(state.index);
  else if(to?.kind==='slot')move(state.index,to.before);
 }
 rack.addEventListener('pointerdown',e=>{
  const handle=e.target.closest('.drag-grip');
  if(!handle||handle.disabled||e.button!==0||live)return;
  const card=handle.closest('.chord-clip');
  live={id:e.pointerId,handle,card,index:Number(card.dataset.index),originX:e.clientX,originY:e.clientY,x:e.clientX,y:e.clientY,started:false};
  handle.setPointerCapture?.(e.pointerId);
 });
 rack.addEventListener('pointermove',e=>{
  if(!live||e.pointerId!==live.id)return;
  live.x=e.clientX;live.y=e.clientY;
  if(!live.started){
   if(Math.hypot(live.x-live.originX,live.y-live.originY)<6)return;
   live.started=true;live.card.classList.add('drag-source');rack.classList.add('dragging');
   const ghost=document.createElement('div');ghost.className='chord-float';ghost.textContent=live.card.dataset.label;ghost.setAttribute('aria-hidden','true');document.body.append(ghost);live.ghost=ghost;
   raf=requestAnimationFrame(animate);
  }
  if(e.cancelable)e.preventDefault();
  live.ghost.style.transform='translate3d('+live.x+'px,'+(live.y-31)+'px,0)';
 });
 rack.addEventListener('pointerup',e=>finish(e,true));
 rack.addEventListener('pointercancel',e=>finish(e,false));
 rack.addEventListener('lostpointercapture',e=>finish(e,false));
 rack.addEventListener('keydown',e=>{
  if(!e.target.matches('.drag-grip')||!['ArrowLeft','ArrowRight','Delete','Backspace'].includes(e.key))return;
  const i=Number(e.target.closest('.chord-clip').dataset.index);
  e.preventDefault();
  if(e.key==='ArrowLeft')move(i,i-1,true);
  else if(e.key==='ArrowRight')move(i,i+2,true);
  else remove(i);
 });
 function highlight(i){
  for(const el of rack.children){
   const chosen=Number(el.dataset.index)===i;
   el.classList.toggle('selected',chosen);el.querySelector('.clip-name')?.setAttribute('aria-pressed',String(chosen));
  }
 }
 function render(parts,selected){
  let at=1;const scroll=rack.scrollLeft;const frag=document.createDocumentFragment();
  for(const [i,c] of parts.entries()){
   const card=document.createElement('div');card.className='chord-clip';card.dataset.index=i;card.dataset.label=c.label;
   card.style.setProperty('--bars',String(Math.min(3,c.bars)));
   const ruler=document.createElement('div');ruler.className='clip-ruler';ruler.textContent=fmt(at)+(i===0?' / START':'');card.append(ruler);
   const body=document.createElement('div');body.className='clip-body';
   const handle=document.createElement('button');handle.className='drag-grip';handle.type='button';handle.innerHTML=gripSvg;handle.setAttribute('aria-label','جابه‌جایی آکورد '+c.label+'؛ از کلید چپ یا راست استفاده کن');
   const name=document.createElement('button');name.className='clip-name';name.type='button';name.textContent=c.label;name.setAttribute('aria-label','ویرایش آکورد '+c.label+'، میزان '+at);
   if(c.bars>1){const tag=document.createElement('small');tag.textContent='×'+c.bars;name.append(tag);}
   name.addEventListener('click',()=>{select(i,c);highlight(i);});
   const del=document.createElement('button');del.className='clip-remove';del.type='button';del.innerHTML=xSvg;del.setAttribute('aria-label','حذف آکورد '+c.label+'، میزان '+at);del.addEventListener('click',()=>remove(i));
   body.append(handle,name,del);card.append(body);frag.append(card);at+=c.bars;
  }
  rack.replaceChildren(frag);rack.scrollLeft=scroll;highlight(selected);
  trash.hidden=!parts.length;
 }
 return {render,highlight};
}
