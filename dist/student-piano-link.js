/* This link is decorative; authorisation belongs to the server. */
(()=>{
 const previous=render;
 function entry(){
  if(!['student','teacher','admin'].includes(role)||!token||!['portal','journey','dashboard','schedule'].includes(page))return;
  const target=document.getElementById('content');
  if(!target||target.querySelector('[data-student-piano]'))return;
  const box=document.createElement('section');box.className='card';box.dataset.studentPiano='1';
  box.style.cssText='margin-block:10px;padding:14px;border:1px solid currentColor;border-radius:12px';
  const a=document.createElement('a');a.href='/piano-looper/';a.textContent='🎹 هم‌نواز؛ تمرین آکورد و نت‌نویسی';a.style.cssText='display:inline-flex;align-items:center;min-height:44px;font-weight:800';
  box.append(a);target.prepend(box);
 }
 render=function(...args){const result=previous.apply(this,args);entry();return result;};
 entry();
})();
