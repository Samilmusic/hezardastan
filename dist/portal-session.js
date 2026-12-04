/* Supabase owns persistence, token rotation and cross-tab session events. */
const PORTAL_STORAGE_KEY='avaye-hezardastan.session.v1';
let portalLogoutPending=false,portalLocalSessionLocked=false;
const portalStorage={
 getItem:key=>{try{return portalLocalSessionLocked?null:localStorage.getItem(key);}catch{return null;}},
 setItem:(key,value)=>{if(!portalLocalSessionLocked)try{localStorage.setItem(key,value);}catch{}},
 removeItem:key=>{try{localStorage.removeItem(key);}catch{}}
};
const portalAuth=AcademyAuth.createPortalAuth(SUPABASE_ENDPOINT,KEY,{storage:portalStorage});
const userLogin=login;
login=function(){portalLocalSessionLocked=false;return userLogin();};
function removePersistedPortalSession(){
 try{
  const keys=[...new Set([PORTAL_STORAGE_KEY,...Object.keys(localStorage).filter(k=>k.startsWith(PORTAL_STORAGE_KEY+'-'))])];
  for(const key of keys)localStorage.removeItem(key);
  return keys.every(k=>localStorage.getItem(k)===null);
 }catch{return false;}
}
window.portalSessionReady=true;
let portalRefreshTask=null,portalRestoreTask=null,portalLastRefresh=0;
function clearPortalAccount(){
 token=null;uid=null;admin=false;office=false;role='guest';currentTeacherId=null;page='login';
 for(const key of Object.keys(db))db[key]=[];
 enrollmentRows=[];monthRows=[];receiptRows=[];monthCalendar=[];activityRows=[];bankAccount=null;learnerProfiles=[];learnerListMode='active';
 $('loginbtn').textContent='ورود به حساب';$('loginbtn').onclick=login;
 $('notice').hidden=false;$('notice').textContent='برای مشاهدهٔ اطلاعات، وارد حساب خود شوید.';
 $('portal-refresh').hidden=true;$('portal-refresh-status').textContent='';
 if(modal.open)modal.close();
 const assistant=$('hezarava-assistant');if(assistant?.open)assistant.close();
 window.HezaravaAssistant?.reset();render();
}
async function portalSignOut(){
 if(portalLogoutPending)return;
 portalLogoutPending=true;
 try{sessionStorage.removeItem('academy-page')}catch{}
 clearPortalAccount();$('loginbtn').disabled=true;
 try{
  const result=await portalAuth.signOut({scope:'local'});
  if(result.error)throw result.error;
 }catch{
  // The network can be offline on a shared device. Do not leave a saved session
  // or allow a late token refresh to restore private UI in this tab.
  portalLocalSessionLocked=true;
  const removed=removePersistedPortalSession();
  toast(removed?'از این دستگاه خارج شدید؛ پایان نشست در سرور تأیید نشد.':'نمای پرتال بسته شد، اما پاک‌کردن نشست مرورگر تأیید نشد. داده‌های سایت را از تنظیمات مرورگر پاک کنید.');
 }finally{
  portalLogoutPending=false;$('loginbtn').disabled=false;
 }
}
const portalReloadData=reload;
reload=function(){
 if(portalRefreshTask)return portalRefreshTask;
 const account=uid;
 $('portal-refresh').disabled=true;$('portal-refresh').textContent='در حال دریافت…';
 portalRefreshTask=(async()=>{await portalReloadData();if(uid!==account)return;portalLastRefresh=Date.now();$('portal-refresh-status').textContent='به‌روز شد · '+new Date().toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'});})().finally(()=>{portalRefreshTask=null;$('portal-refresh').disabled=false;$('portal-refresh').textContent='↻ به‌روزرسانی';$('portal-refresh').hidden=!token;});
 return portalRefreshTask;
};
async function portalRestore(){
 if(portalLogoutPending||portalLocalSessionLocked)return;
 if(portalRestoreTask)return portalRestoreTask;
 portalRestoreTask=(async()=>{
  try{
   const saved=await portalAuth.getSession();if(saved.error)throw saved.error;
   if(!saved.data.session)return;
   const verified=await portalAuth.getUser();if(verified.error)throw verified.error;
   if(portalLogoutPending||portalLocalSessionLocked)return;
   await completeLogin({...saved.data.session,user:verified.data.user},{restoring:true});
   $('portal-refresh').hidden=false;
  }catch(e){
   if(e.status===401||e.status===403||e.name==='AuthSessionMissingError'){
    await portalAuth.signOut({scope:'local'});clearPortalAccount();toast('نشست ورود پایان یافته؛ دوباره وارد شوید.');
   }else{
    $('notice').hidden=false;$('notice').textContent='بازیابی حساب به اینترنت نیاز دارد؛ به‌روزرسانی را بزنید.';
    $('portal-refresh').hidden=false;toast('ارتباط برقرار نشد؛ ورود ذخیره‌شده پاک نشده است.');
   }
  }
 })().finally(()=>{portalRestoreTask=null;});return portalRestoreTask;
}
$('portal-refresh').onclick=async()=>{try{if(page==='theory'&&window.TheoryLearning){await window.TheoryLearning.refresh();return;}if(page==='journey'&&window.PracticeJournal){await window.PracticeJournal.refresh();return;}if(role==='guest')await portalRestore();else{await reload();toast('اطلاعات پرتال به‌روز شد');}}catch(e){toast('دریافت اطلاعات ناموفق بود؛ دوباره به‌روزرسانی کنید.');}};
portalAuth.onAuthStateChange((event,session)=>{
 if(event==='SIGNED_OUT'){clearPortalAccount();return;}
 if(portalLogoutPending||portalLocalSessionLocked)return;
 if(session){
  if(uid&&uid!==session.user.id){clearPortalAccount();setTimeout(()=>portalRestore(),0);return;}
  token=session.access_token;
 }
});
function portalAutoRefresh(){if(token&&role!=='guest'&&page!=='journey'&&page!=='theory'&&!document.hidden&&!document.querySelector('dialog[open]')&&!window.AcademyAudio?.busy&&!window.PracticeRoom?.busy&&Date.now()-portalLastRefresh>25000)reload().catch(()=>{$('portal-refresh-status').textContent='ارتباط قطع است؛ دوباره تلاش می‌کنیم';});}
setInterval(portalAutoRefresh,30000);
window.addEventListener('focus',portalAutoRefresh);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)portalAutoRefresh();});
portalRestore();
