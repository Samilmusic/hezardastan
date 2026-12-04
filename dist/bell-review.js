(() => {
'use strict';
const ID='bell_review', HASHES=new Set(['#kidsland','#bell-review']);
const isManager=()=>Boolean(uid && token && role==='admin');
let sequence=0, dialog=null, selectedAccount=null, pending=false;
menu.splice(1,0,[ID,'♫','پیش‌نمایش کیدزلند']);
views[ID]=()=>isManager()?title('پیش‌نمایش کیدزلند','نسخهٔ آزمایشی بازی موسیقی برای هنرجویان ۴ تا ۹ سال')+`<section class="card bell-review-card" aria-labelledby="bell-review-title">
 <h3 id="bell-review-title">پنج ساز، تمرین ریتم و نت‌خوانی</h3>
 <p>برای امتحان بازی روی گوشی، آن را افقی بگیرید. بلز، طبلک، ملودیکا، کالیمبا و هنگ‌درام را آزاد بنوازید یا تمرین‌های روی ضرب را امتحان کنید.</p>
 <p>صداها و قطعه‌ها فعلاً نمونه‌اند. بعد از تست، لطفاً به سامیل بگویید نواختن کدام ساز برای بچه‌ها راحت‌تر است، صداها تا چه حد طبیعی‌اند و کدام تمرین جذاب‌تر است.</p>
 <button class="primary" type="button" id="bell-review-open">اجرای پیش‌نمایش</button>
 <p id="bell-review-status" role="status" aria-live="polite"></p>
 </section>`:'';
function drop(){
 sequence++;pending=false;selectedAccount=null;
 if(dialog){
  const current=dialog;dialog=null;
  current.querySelector('iframe')?.remove();
  if(current.open)current.close();
  current.remove();
 }
}
function status(message){
 const target=document.getElementById('bell-review-status');
 if(target)target.textContent=message;
 const button=document.getElementById('bell-review-open');
 if(button)button.disabled=pending;
}
function mount(html){
 const d=document.createElement('dialog');
 d.className='bell-review-dialog';d.setAttribute('aria-labelledby','bell-review-dialog-label');
 d.innerHTML='<div class="bell-review-bar"><b id="bell-review-dialog-label">کیدزلند · نسخهٔ آزمایشی مدیریت</b><button type="button">بازگشت به پنل</button></div>';
 const frame=document.createElement('iframe');
 frame.title='بازی کیدزلند';
 // Static preview can run audio and scripts, but cannot read the parent,
 // the portal session, or other same-origin browser storage.
 frame.setAttribute('sandbox','allow-scripts');
 frame.setAttribute('allow','autoplay');
 frame.referrerPolicy='no-referrer';frame.srcdoc=html;
 d.append(frame);document.body.append(d);dialog=d;
 d.addEventListener('close',()=>{if(dialog===d){drop();document.getElementById('bell-review-open')?.focus();}});
 d.querySelector('button').addEventListener('click',()=>d.close());
 d.showModal();
}
async function open(){
 if(!isManager()||page!==ID||pending||dialog)return;
 const me=uid, n=++sequence;selectedAccount=me;pending=true;
 status('در حال آماده‌کردن پیش‌نمایش…');
 try{
  const result=await api('/rest/v1/academy_manager_previews?select=html&slug=eq.belland&limit=1');
  if(n!==sequence||uid!==me||!isManager()||page!==ID)return;
  if(typeof result?.[0]?.html!=='string'||!result[0].html.startsWith('<!doctype html>'))throw new Error('preview unavailable');
  mount(result[0].html);status('');
 }catch{
  if(n===sequence&&isManager()&&page===ID)status('پیش‌نمایش باز نشد. اینترنت یا ورود به حساب مدیر را بررسی کنید و دوباره بزنید.');
 }finally{
  if(n===sequence){pending=false;const b=document.getElementById('bell-review-open');if(b)b.disabled=false;}
 }
}
const before=render;
render=function(){
 if(isManager()&&HASHES.has(location.hash)){
  page=ID;history.replaceState(null,'',location.pathname+location.search);
 }
 if((selectedAccount&&selectedAccount!==uid)||!isManager()||page!==ID){if(dialog||pending)drop();}
 before();
 if(page===ID&&isManager()){
  const b=document.getElementById('bell-review-open');
  if(b){b.disabled=pending;b.onclick=open;}
 }
};
window.addEventListener('hashchange',()=>{if(HASHES.has(location.hash)&&isManager())go(ID);});
})();
