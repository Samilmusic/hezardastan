"use strict";
const signin=document.querySelector('#sign-in');
const dashboard=document.querySelector('#example-panel');
const show=document.querySelector('#view-example');
const back=document.querySelector('#back-login');
const sample=new Date(Date.UTC(2027,0,8,14,30));
const viewerZone=Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Tehran';
const at=(timeZone)=>new Intl.DateTimeFormat('fa-IR-u-ca-persian',{timeZone,dateStyle:'full',timeStyle:'short'}).format(sample);
document.querySelector('#learner-time').textContent=at(viewerZone);
document.querySelector('#iran-time').textContent=at('Asia/Tehran');
show.addEventListener('click',()=>{signin.hidden=true;dashboard.hidden=false;document.querySelector('#example-title').focus();});
back.addEventListener('click',()=>{dashboard.hidden=true;signin.hidden=false;show.focus();});
const stageButtons=[...document.querySelectorAll('[data-stage]')];
const stages=[...document.querySelectorAll('[data-demo]')];
document.querySelector('#regular-time').textContent=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{timeZone:viewerZone,dateStyle:'full',timeStyle:'short'}).format(new Date(sample.getTime()+7*86400000));
function showStage(id){
 if(!stages.some(s=>s.dataset.demo===id))return;
 for(const b of stageButtons)b.setAttribute('aria-pressed',String(id===b.dataset.stage));
 for(const s of stages)s.hidden=s.dataset.demo!==id;
}
for(const b of stageButtons)b.addEventListener('click',()=>showStage(b.dataset.stage));
for(const b of document.querySelectorAll('[data-show-stage]'))b.addEventListener('click',()=>{showStage(b.dataset.showStage);stageButtons.find(x=>x.dataset.stage===b.dataset.showStage)?.focus()});
show.addEventListener('click',()=>showStage('signup'));
if(location.hash==='#path')show.click();
