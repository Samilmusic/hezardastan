/* Hamnavaz in the portal menu for admins, teachers and students. The menu item is only a link:
   the server (student-piano-looper) decides who may open the instrument. */
(()=>{
 const roles=['student','teacher','admin'];
 const previous=render;
 function entry(){
  const nav=document.getElementById('nav');
  if(!nav)return;
  const old=nav.querySelector('[data-hamnavaz]');
  if(!roles.includes(role)||!token){old?.remove();return;}
  if(old)return;
  const b=document.createElement('button');b.type='button';b.dataset.hamnavaz='1';
  const icon=document.createElement('em');icon.textContent='🎹';icon.setAttribute('aria-hidden','true');
  b.append(icon,document.createTextNode('هم‌نواز (پیانو همراه)'));
  b.title='گرند پیانوی همراه: آکورد، سبک و نت‌نویسی';
  b.onclick=()=>{location.href='/piano-looper/';};
  nav.append(b);
 }
 render=function(...args){const result=previous.apply(this,args);entry();return result;};
 entry();
})();
