/* Offline mode for one front-desk device (حالت آفلاین دفتر).
   Off by default. When a staff member turns it on for this device:
   - the portal's own files are kept by the service worker, so the portal opens without internet;
   - every answer the server gives this account is kept in IndexedDB, so the last data shows offline;
   - attendance, payments and expenses recorded offline wait in an outbox (IndexedDB) and are sent
     in order once the server is reachable. Everything else needs the internet, as before.
   Nothing changes for devices that never turn it on, and nothing is kept for students.
   Logging out removes this account's saved data and outbox (after a warning if anything is unsent).
   Server rules stay the only authority: a queued record the server refuses is shown, never forced. */
(()=>{
'use strict';
const FLAG='hz-offline-device';
const SESSION_KEY='avaye-hezardastan.session.v1';
const DB_NAME='hz-offline',DB_VERSION=1;
const READ_TIMEOUT=15000,WRITE_TIMEOUT=20000,PROBE_TIMEOUT=6000,RETRY_EVERY=20000;
const fa=n=>Number(n).toLocaleString('fa-IR');
const enabled=()=>{try{return localStorage.getItem(FLAG)==='on'}catch{return false}};
const staff=()=>['admin','secretary','teacher'].includes(role);
const STAFF_READ=user=>'/rest/v1/academy_staff?select=role,teacher_id&user_id=eq.'+user;

// ---------- IndexedDB (reads: last server answers; outbox: queued writes)
let dbPromise=null;
function idb(){
 if(!dbPromise)dbPromise=new Promise((ok,no)=>{const r=indexedDB.open(DB_NAME,DB_VERSION);
  r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('reads'))d.createObjectStore('reads');if(!d.objectStoreNames.contains('outbox'))d.createObjectStore('outbox',{keyPath:'seq',autoIncrement:true});};
  r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
 return dbPromise;
}
async function tx(store,mode,fn){const d=await idb();return new Promise((ok,no)=>{const t=d.transaction(store,mode),s=t.objectStore(store);let out;Promise.resolve(fn(s)).then(v=>{out=v;});t.oncomplete=()=>ok(out);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error);});}
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
const readKey=(user,method,path,body)=>user+'|'+method+'|'+path+'|'+(body===undefined?'':JSON.stringify(body));
const putRead=(k,v)=>tx('reads','readwrite',s=>req(s.put({v,at:Date.now()},k)));
const getRead=k=>tx('reads','readonly',s=>req(s.get(k)));
async function allOutbox(){return tx('outbox','readonly',s=>req(s.getAll()));}
async function userOutbox(user=uid){return (await allOutbox()).filter(x=>x.uid===user);}
const putItem=item=>tx('outbox','readwrite',s=>req(s.put(item)));
const delItem=seq=>tx('outbox','readwrite',s=>req(s.delete(seq)));
async function forgetUser(user){
 await tx('reads','readwrite',s=>new Promise(ok=>{const c=s.openCursor();c.onsuccess=()=>{const cur=c.result;if(!cur)return ok();if(String(cur.key).startsWith(user+'|'))cur.delete();cur.continue();};}));
 for(const x of await userOutbox(user))await delItem(x.seq);
}

// ---------- what may be queued. Each entry: how to apply it to the local data and how to replay it.
const UUID=/^[0-9a-f-]{36}$/i;
function classify(path,method,body){
 if(path.startsWith('/auth/'))return 'pass';
 if(method==='GET')return 'read';
 if(method==='POST'&&/^\/rest\/v1\/rpc\/(my_teacher_dashboard|[a-z_]+_dashboard|class_change_info|notex_preview|class_change_preview|class_change_slots)$/.test(path))return 'read';
 const one=body&&typeof body==='object'&&!Array.isArray(body);
 if(method==='POST'&&path==='/rest/v1/payments'&&one)return 'payment';
 if(method==='POST'&&path==='/rest/v1/expenses'&&one)return 'expense';
 if(method==='POST'&&path==='/rest/v1/notices'&&one)return 'notice';
 if(method==='POST'&&path==='/rest/v1/sessions'&&one&&['completed','absent'].includes(body.status))return 'session-new';
 if(method==='PATCH'&&/^\/rest\/v1\/sessions\?id=eq\.[0-9a-f-]{36}(&status=eq\.scheduled)?$/i.test(path)&&body&&Object.keys(body).join()==='status')return 'session-status';
 if(method==='POST'&&path==='/rest/v1/rpc/mark_my_session'&&one&&UUID.test(body.session_id||''))return 'teacher-status';
 return 'online';
}
const LABEL={payment:'پرداخت شهریه',expense:'هزینه',notice:'اطلاعیه',['session-new']:'حضور و غیاب',['session-status']:'حضور و غیاب',['teacher-status']:'حضور و غیاب (استاد)'};
const TABLE={payment:'payments',expense:'expenses',notice:'notices',['session-new']:'sessions'};
const sessionIdOf=item=>item.kind==='teacher-status'?item.body.session_id:/id=eq\.([0-9a-f-]{36})/i.exec(item.path)[1];
const statusOf=item=>item.kind==='teacher-status'?item.body.new_status:item.body.status;
function describe(item){
 const b=item.body,who=id=>{const s=(db.students||[]).find(s=>s.id===id);return s?s.first_name+' '+s.last_name:'';};
 if(item.kind==='payment')return 'پرداخت '+fa(b.amount||0)+' تومان · '+who(b.student_id)+(b.reference?' · پیگیری '+b.reference:'');
 if(item.kind==='expense')return 'هزینه '+fa(b.amount||0)+' تومان · '+(b.category||'')+' · '+(b.description||'');
 if(item.kind==='notice')return 'اطلاعیه برای '+who(b.student_id);
 const st={completed:'حضور',absent:'غیبت',teacher_cancelled:'لغو توسط استاد',excused:'غیبت مجاز'}[statusOf(item)]||statusOf(item);
 if(item.kind==='session-new')return st+' · '+who(b.student_id)+' · '+new Date(b.starts_at).toLocaleDateString('fa-IR');
 const c=(db.sessions||[]).find(s=>s.id===sessionIdOf(item));
 return st+(c?' · '+who(c.student_id)+' · '+new Date(c.starts_at).toLocaleDateString('fa-IR'):'');
}
// Show queued records in the portal as if they were saved, marked as waiting.
function applyPending(items){
 for(const item of items){
  if(item.status==='done')continue;
  const t=TABLE[item.kind];
  if(t){db[t]=db[t]||[];if(!db[t].some(r=>r.id===item.body.id))db[t].push({created_at:new Date(item.at).toISOString(),...item.body,_offline:true});continue;}
  const c=(db.sessions||[]).find(s=>s.id===sessionIdOf(item));
  if(c&&item.status==='pending'){c.status=statusOf(item);c._offline=true;}
 }
}

// ---------- connectivity
let offline=false,lastProbe=0,syncing=null,lastQueued=0,authBlocked=false,retryTimer=null;
function timeout(p,ms){let t;return Promise.race([p,new Promise((_,no)=>{t=setTimeout(()=>no(Object.assign(Error('timeout'),{offlineTimeout:true})),ms);})]).finally(()=>clearTimeout(t));}
async function reachable(){
 try{const c=new AbortController(),t=setTimeout(()=>c.abort(),PROBE_TIMEOUT);const r=await fetch(SUPABASE_ENDPOINT+'/auth/v1/health',{headers:{apikey:KEY},cache:'no-store',signal:c.signal});clearTimeout(t);return r.status<500;}catch{return false;}
}
const transport=e=>!e?.status&&(e instanceof TypeError||e?.offlineTimeout||/fetch|network|Retryable/i.test((e?.name||'')+' '+(e?.message||'')));
async function isNetworkFailure(e){
 if(e&&e.status)return false;            // the server answered: a real error, not offline
 lastProbe=Date.now();
 return !(await reachable());
}
function setOffline(v){if(offline===v)return;offline=v;paint();if(v)scheduleRetry();else{authBlocked=false;$('notice').hidden=true;Promise.resolve(sync()).then(()=>reload()).catch(()=>{});}}
function scheduleRetry(){clearTimeout(retryTimer);retryTimer=setTimeout(async()=>{if(!enabled())return;if(await reachable())setOffline(false);else scheduleRetry();},RETRY_EVERY);}

// ---------- the api wrapper (outermost: other scripts' wrappers run inside it)
const baseApi=api;
let enqueueing=Promise.resolve();
api=async function(path,method='GET',body){
 // while logging in, role is still 'guest': only the staff lookup is kept then
 if(!enabled()||!uid||!(staff()||path===STAFF_READ(uid)))return baseApi(path,method,body);
 const kind=classify(path,method,body),user=uid;
 if(kind==='pass')return baseApi(path,method,body);
 if(kind==='read'){
  const k=readKey(user,method,path,body);
  if(!offline){
   try{const r=await timeout(baseApi(path,method,body),READ_TIMEOUT);if(path!==STAFF_READ(user)||r?.length)putRead(k,r).catch(()=>{});return r;}
   catch(e){if(!(await isNetworkFailure(e)))throw e;setOffline(true);}
  }
  const hit=await getRead(k);
  if(hit)return structuredClone(hit.v);
  throw Error('این بخش هنوز روی این دستگاه ذخیره نشده و اینترنت وصل نیست.');
 }
 if(kind==='online'){
  if(offline)throw Error('برای این کار اینترنت لازم است. حضور و غیاب، ثبت پرداخت و هزینه بدون اینترنت هم ثبت می‌شوند.');
  try{return await baseApi(path,method,body);}
  catch(e){if(await isNetworkFailure(e)){setOffline(true);throw Error('اینترنت قطع شد؛ این کار انجام نشد. حضور و غیاب، پرداخت و هزینه بدون اینترنت هم ثبت می‌شوند.');}throw e;}
 }
 // a queueable write: give new rows their id now, so a retry can never create a second row
 const b={...body};
 if(TABLE[kind]&&!UUID.test(b.id||''))b.id=crypto.randomUUID();
 const base=kind==='session-status'?((db.sessions||[]).find(s=>s.id===/id=eq\.([0-9a-f-]{36})/i.exec(path)[1])?.status||'scheduled'):kind==='teacher-status'?((db.sessions||[]).find(s=>s.id===b.session_id)?.status||'scheduled'):null;
 const waiting=(await userOutbox(user)).some(x=>x.status==='pending');
 if(!offline&&!waiting){
  try{return await timeout(baseApi(path,method,b),WRITE_TIMEOUT);}
  catch(e){
   // no answer from the server: it may or may not have saved it. The id / status check makes a resend safe.
   if(!transport(e)&&!(await isNetworkFailure(e)))throw e;
   if(await isNetworkFailure(e))setOffline(true);
  }
 }
 return enqueue({uid:user,kind,path,method,body:b,base,at:Date.now(),status:'pending'});
};
async function enqueue(item){
 // the local checks the portal already ran stay; one more: a tracking number may only be used once
 if(item.kind==='payment'&&item.body.reference){const dup=(await userOutbox(item.uid)).some(x=>x.kind==='payment'&&x.status!=='done'&&String(x.body.reference).trim()===String(item.body.reference).trim());if(dup)throw Error('این شماره پیگیری قبلاً ثبت شده است');}
 const p=enqueueing.then(()=>putItem(item));enqueueing=p.catch(()=>{});await p;
 lastQueued=Date.now();paint();
 if(!offline)sync();
 if(TABLE[item.kind])return [{...item.body}];
 if(item.kind==='teacher-status')return null;
 const c=(db.sessions||[]).find(s=>s.id===sessionIdOf(item));
 return [{...(c||{id:sessionIdOf(item)}),status:statusOf(item)}];
}

// ---------- replay, strictly in the order recorded
async function replay(item){
 try{await timeout(baseApi(item.kind==='session-status'?item.path.replace(/&status=eq\.scheduled$/,'')+'&status=eq.'+(item.base||'scheduled'):item.path,item.method,item.body),WRITE_TIMEOUT).then(async r=>{
  if(item.kind==='session-status'&&!r?.length)await settleSession(item);
 });return 'done';}
 catch(e){
  if(await isNetworkFailure(e))return 'offline';
  if(/نشست ورود پایان یافته|JWT|refresh/i.test(e.message||'')||e.status===401){authBlocked=true;return 'auth';}
  if(TABLE[item.kind]&&e.status===409){            // was it ours, saved by an earlier try?
   try{const row=await baseApi('/rest/v1/'+TABLE[item.kind]+'?select=id&id=eq.'+item.body.id);if(row?.length)return 'done';}catch{}
  }
  if(item.kind==='teacher-status'&&/نهایی/.test(e.message||'')){try{await settleTeacher(item);return 'done';}catch(e2){e=e2;}}
  item.status='failed';item.error=e.message||'سرور این مورد را نپذیرفت';await putItem(item);return 'failed';
 }
}
async function settleSession(item){
 const now=await baseApi('/rest/v1/sessions?select=status&id=eq.'+sessionIdOf(item));
 if(now?.[0]?.status===statusOf(item))return;   // already saved (an earlier try reached the server)
 throw Object.assign(Error(now?.length?'وضعیت این جلسه در این فاصله از دستگاه دیگری «'+({completed:'برگزار شده',absent:'غیبت',excused:'غیبت مجاز',teacher_cancelled:'لغو توسط استاد',scheduled:'ثبت‌نشده'}[now[0].status]||now[0].status)+'» ثبت شده است؛ ثبت آفلاین اعمال نشد.':'این جلسه دیگر وجود ندارد.'),{status:409});
}
async function settleTeacher(item){
 const d=await baseApi('/rest/v1/rpc/my_teacher_dashboard','POST',{});
 const c=(d?.sessions||[]).find(s=>s.id===item.body.session_id);
 if(c?.status!==item.body.new_status)throw Error('وضعیت این جلسه قبلاً به شکل دیگری نهایی شده است.');
}
function sync(){
 if(syncing||!enabled()||!uid)return syncing;
 syncing=(async()=>{
  let sent=0;
  for(const item of await userOutbox()){
   if(item.status!=='pending')continue;
   const r=await replay(item);
   if(r==='offline'){setOffline(true);break;}
   if(r==='auth')break;
   if(r==='done'){await delItem(item.seq);sent++;}
   paint();
  }
  if(sent){await reload().catch(()=>{});toast(fa(sent)+' مورد ثبت‌شدهٔ آفلاین به سرور ارسال شد.');}
 })().finally(()=>{syncing=null;paint();});
 return syncing;
}

// ---------- local data shown with the queue applied
const baseReload=reload;
reload=async function(){
 const r=await baseReload();
 if(enabled()&&staff()&&uid){const items=await userOutbox();if(items.length){applyPending(items);render();}if(offline)$('portal-refresh-status').textContent='بدون اینترنت · آخرین اطلاعات ذخیره‌شده';}
 return r;
};
const baseToast=toast;
toast=function(s){
 if(Date.now()-lastQueued<3000&&/ثبت شد/.test(String(s)))s='بدون اینترنت ذخیره شد؛ با وصل شدن اینترنت خودکار ارسال می‌شود.';
 return baseToast(s);
};

// ---------- opening the portal without internet: use the saved login of this device
const baseRestore=portalRestore;
async function offlineRestore(){
 if(!enabled()||role!=='guest')return false;
 let session;try{session=JSON.parse(localStorage.getItem(SESSION_KEY)||'null');}catch{}
 const user=session?.user?.id;
 if(!user||!(await getRead(readKey(user,'GET',STAFF_READ(user))))?.v?.length)return false;   // staff only
 if(await reachable())return false;
 offline=true;
 await completeLogin({...session,user:session.user},{restoring:true});
 $('notice').hidden=false;$('notice').textContent='بدون اینترنت: آخرین اطلاعات ذخیره‌شده روی این دستگاه نمایش داده می‌شود.';
 $('portal-refresh').hidden=false;scheduleRetry();paint();return true;
}
portalRestore=async function(){
 await baseRestore();
 if(role==='guest')await offlineRestore().catch(()=>{});
};
// the first restore already started before this file loaded
(async()=>{try{await portalRestoreTask;}catch{}if(role==='guest')await offlineRestore().catch(()=>{});else if(enabled()&&staff())sync();})();

// ---------- logging out removes this account's data from the device
const baseSignOut=portalSignOut;
portalSignOut=async function(){
 const user=uid;
 if(user&&enabled()){
  const left=(await userOutbox(user)).filter(x=>x.status!=='done');
  if(left.length&&!confirm(fa(left.length)+' مورد ثبت‌شدهٔ آفلاین هنوز به سرور نرسیده است. با خروج، این موارد از این دستگاه پاک می‌شوند. خارج می‌شوید؟'))return;
  await forgetUser(user).catch(()=>{});
 }
 return baseSignOut();
};

// ---------- service worker: keep the portal's own files when offline mode is on
async function keepShell(){
 if(!('serviceWorker' in navigator))return;
 const reg=await navigator.serviceWorker.register('/sw.js');
 await navigator.serviceWorker.ready;
 const here=location.origin;
 const urls=[...new Set([location.href.split('#')[0],here+'/portal.html',...performance.getEntriesByType('resource').map(e=>e.name).filter(u=>u.startsWith(here+'/')&&!/\/sw\.js/.test(u))])];
 (reg.active||navigator.serviceWorker.controller)?.postMessage({type:'offline-shell',urls});
}
async function dropShell(){if('serviceWorker' in navigator){const reg=await navigator.serviceWorker.getRegistration('/');reg?.active?.postMessage({type:'offline-clear'});}}

// ---------- status pill and panel
const style=document.createElement('style');
style.textContent=`#hz-offline{position:fixed;inset-inline-start:12px;bottom:12px;z-index:50;display:flex;gap:6px;align-items:center;border:0;border-radius:999px;padding:7px 13px;font:inherit;font-size:13px;background:#e6f2ec;color:#1f5a46;box-shadow:0 2px 10px #0002;cursor:pointer}
#hz-offline[data-state=offline]{background:#fff1d6;color:#7a4b00}#hz-offline[data-state=failed]{background:#ffe1e1;color:#8a1c1c}
#hz-offline i{width:9px;height:9px;border-radius:50%;background:currentColor;display:inline-block}
#hz-offline-panel{max-width:min(560px,94vw);border:0;border-radius:14px;padding:18px}#hz-offline-panel h3{margin:0 0 8px}#hz-offline-panel ul{padding:0;list-style:none;max-height:50vh;overflow:auto}
#hz-offline-panel li{border:1px solid #e2ddd0;border-radius:10px;padding:8px 10px;margin:6px 0}#hz-offline-panel li small{display:block;color:#8a1c1c}#hz-offline-panel .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}`;
document.head.append(style);
const pill=document.createElement('button');pill.id='hz-offline';pill.type='button';pill.hidden=true;document.body.append(pill);
const panel=document.createElement('dialog');panel.id='hz-offline-panel';document.body.append(panel);
let painting=null;
function paint(){
 if(painting)return;painting=Promise.resolve().then(async()=>{painting=null;
  const bar=document.querySelector('.portal-topbar > div'),refresh=document.getElementById('portal-refresh');if(bar&&pill.parentNode!==bar)bar.insertBefore(pill,refresh&&refresh.parentNode===bar?refresh:bar.firstChild);
  const show=staff()&&!!uid;
  if(!show){pill.hidden=true;return;}
  pill.hidden=false;
  if(!enabled()){pill.dataset.state='off';pill.innerHTML='حالت آفلاین';pill.title='ثبت حضور و غیاب، پرداخت و هزینه بدون اینترنت';return;}
  const items=await userOutbox(),pending=items.filter(x=>x.status==='pending').length,failed=items.filter(x=>x.status==='failed').length;
  pill.dataset.state=failed?'failed':offline?'offline':'online';
  pill.innerHTML='<i></i>'+(failed?fa(failed)+' مورد ارسال نشد · بررسی':offline?'بدون اینترنت'+(pending?' · '+fa(pending)+' مورد در صف':''):authBlocked&&pending?fa(pending)+' مورد در صف · دوباره وارد شوید':pending?'در حال ارسال '+fa(pending)+' مورد…':'آنلاین · همه چیز ارسال شده');
  if(panel.open)fillPanel();
 });
}
async function fillPanel(){
 if(!enabled()){
  panel.innerHTML=`<h3>حالت آفلاین برای این دستگاه</h3><p>اگر اینترنت آموزشگاه قطع شود، روی این دستگاه می‌توانید <b>حضور و غیاب، ثبت پرداخت و هزینه</b> را ثبت کنید. با وصل شدن اینترنت، همه به ترتیب و خودکار ارسال می‌شوند.</p><p>برای این کار فهرست هنرجویان، جلسات و پرداخت‌ها روی همین دستگاه ذخیره می‌شود و با خروج از حساب پاک می‌شود. <b>فقط روی یک دستگاهِ دفتر</b> روشن کنید.</p><div class="row"><button class="primary" data-act="on">روشن کردن روی این دستگاه</button><button data-act="close">بستن</button></div>`;
  return;
 }
 const items=await userOutbox();
 panel.innerHTML=`<h3>حالت آفلاین ${offline?'· بدون اینترنت':'· آنلاین'}</h3><p>${items.length?'مواردی که هنوز به سرور نرسیده‌اند، به ترتیب ثبت:':'همهٔ موارد به سرور ارسال شده است.'}</p><ul>${items.map(x=>`<li><b>${LABEL[x.kind]}</b> · ${esc(describe(x))}<br><span>${new Date(x.at).toLocaleString('fa-IR')}</span>${x.status==='failed'?`<small>${esc(x.error)}</small><div class="row"><button data-act="retry" data-seq="${x.seq}">دوباره بفرست</button><button data-act="drop" data-seq="${x.seq}">حذف این مورد</button></div>`:''}</li>`).join('')}</ul><div class="row">${!offline?'<button class="primary" data-act="sync">ارسال الان</button>':'<button data-act="probe">بررسی اتصال</button>'}<button data-act="off">خاموش کردن حالت آفلاین</button><button data-act="close">بستن</button></div>`;
}
pill.onclick=async()=>{await fillPanel();if(!panel.open)panel.showModal();};
panel.onclick=async e=>{
 const b=e.target.closest('button[data-act]');if(!b)return;
 const act=b.dataset.act,seq=Number(b.dataset.seq);
 if(act==='close')panel.close();
 if(act==='on'){try{localStorage.setItem(FLAG,'on');}catch{}panel.close();await api(STAFF_READ(uid)).catch(()=>{});await reload().catch(()=>{});keepShell().catch(()=>{});toast('حالت آفلاین روی این دستگاه روشن شد.');}
 if(act==='off'){const left=(await userOutbox()).length;if(left){toast('اول موارد در صف باید ارسال یا حذف شوند.');return;}if(!confirm('حالت آفلاین خاموش و اطلاعات ذخیره‌شده روی این دستگاه پاک شود؟'))return;await forgetUser(uid);try{localStorage.removeItem(FLAG);}catch{}dropShell().catch(()=>{});panel.close();}
 if(act==='sync'){await sync();}
 if(act==='probe'){if(await reachable())setOffline(false);else toast('هنوز اینترنت وصل نیست.');}
 if(act==='retry'){const it=(await userOutbox()).find(x=>x.seq===seq);if(it){it.status='pending';delete it.error;await putItem(it);sync();}}
 if(act==='drop'){if(confirm('این مورد حذف شود؟ به سرور ارسال نخواهد شد.')){await delItem(seq);await reload().catch(()=>{});}}
 paint();
};
const baseRender=render;
render=function(...a){const r=baseRender.apply(this,a);if($('loginbtn').onclick===baseSignOut)$('loginbtn').onclick=portalSignOut;paint();return r;};
window.addEventListener('online',()=>{if(enabled())reachable().then(ok=>{if(ok)setOffline(false);});});
if(enabled())keepShell().catch(()=>{});
window.HezardastanOffline={sync,outbox:()=>userOutbox(),isOffline:()=>offline,classify};
paint();
})();
