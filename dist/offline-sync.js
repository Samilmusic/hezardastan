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
const FLAG='hz-offline-device', OWNER_KEY='hz-offline-owner', SHELL_VERSION='20270110';
const MONTHPAY='/rest/v1/rpc/office_monthly_payment';
const provisional=new Map();
let shellReady=false, storagePersistent=null;
const SESSION_KEY='avaye-hezardastan.session.v1';
const DB_NAME='hz-offline',DB_VERSION=1;
const READ_TIMEOUT=15000,WRITE_TIMEOUT=20000,PROBE_TIMEOUT=6000,RETRY_EVERY=20000;
const fa=n=>Number(n).toLocaleString('fa-IR');
const enabled=()=>{try{return localStorage.getItem(FLAG)==='on'}catch{return false}};
const staff=()=>['admin','secretary','teacher'].includes(role);
const owner=()=>{try{return JSON.parse(localStorage.getItem(OWNER_KEY)||'null')}catch{return null}};
function rememberOwner(user){if(!user?.id)return;try{localStorage.setItem(OWNER_KEY,JSON.stringify({id:user.id,email:user.email||'',savedAt:Date.now()}));}catch{}}
function clearOwner(){try{localStorage.removeItem(OWNER_KEY)}catch{}}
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
 if(method==='POST'&&path===MONTHPAY&&one&&body.data&&UUID.test(body.data.receipt_id||''))return 'monthly-payment';
 if(method==='POST'&&path==='/rest/v1/payments'&&one)return 'payment';
 if(method==='POST'&&path==='/rest/v1/expenses'&&one)return 'expense';
 if(method==='POST'&&path==='/rest/v1/notices'&&one)return 'notice';
 if(method==='POST'&&path==='/rest/v1/sessions'&&one&&['completed','absent'].includes(body.status))return 'session-new';
 if(method==='PATCH'&&/^\/rest\/v1\/sessions\?id=eq\.[0-9a-f-]{36}(&status=eq\.scheduled)?$/i.test(path)&&body&&Object.keys(body).join()==='status')return 'session-status';
 if(method==='POST'&&path==='/rest/v1/rpc/mark_my_session'&&one&&UUID.test(body.session_id||''))return 'teacher-status';
 return 'online';
}
const LABEL={'monthly-payment':'دریافت شهریه ماهانه',payment:'پرداخت شهریه',expense:'هزینه',notice:'اطلاعیه',['session-new']:'حضور و غیاب',['session-status']:'حضور و غیاب',['teacher-status']:'حضور و غیاب (استاد)'};
const TABLE={payment:'payments',expense:'expenses',notice:'notices',['session-new']:'sessions'};
const sessionIdOf=item=>item.kind==='teacher-status'?item.body.session_id:/id=eq\.([0-9a-f-]{36})/i.exec(item.path)[1];
const statusOf=item=>item.kind==='teacher-status'?item.body.new_status:item.body.status;
function describe(item){
 const b=item.body,who=id=>{const s=(db.students||[]).find(s=>s.id===id);return s?s.first_name+' '+s.last_name:'';};
 if(item.kind==='monthly-payment'){const d=b.data,t=monthRows.find(x=>x.id===d.tuition_id);return fa(d.amount)+' تومان · '+who(t?.student_id)+' · رسید '+d.reference;}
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
 provisional.clear();
 for(const item of items){
  if(item.status==='done')continue;
  if(item.kind==='monthly-payment'){
   const d=item.body.data,t=monthRows.find(x=>x.id===d.tuition_id);
   if(item.status==='pending'&&t?.published&&JSON.stringify(t.dates)===JSON.stringify(d.dates)&&officeUnit(t)*d.slots.length===d.amount){for(const n of d.slots)if(!t.paid[n-1])provisional.set(t.student_id+'|'+t.dates[n-1],{receipt:d.receipt_id,tuition:t.id,slot:n});}
   continue;
  }
  const t=TABLE[item.kind];
  if(t){if(item.status!=='pending')continue;db[t]=db[t]||[];if(!db[t].some(r=>r.id===item.body.id))db[t].push({created_at:new Date(item.at).toISOString(),...item.body,_offline:true});continue;}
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
function setOffline(v){if(offline===v)return;offline=v;paint();if(v)scheduleRetry();else{
 Promise.resolve().then(async()=>{try{const session=await portalAuth.getSession();if(session.error||session.data?.session?.user?.id!==uid){authBlocked=true;paint();return;}authBlocked=false;await sync();if(!authBlocked){$('notice').hidden=true;await reload();await keepShell().catch(()=>{});}}catch{authBlocked=true;paint();}});
}}
function scheduleRetry(){clearTimeout(retryTimer);retryTimer=setTimeout(async()=>{if(!enabled())return;if(await reachable())setOffline(false);else scheduleRetry();},RETRY_EVERY);}

// ---------- the api wrapper (outermost: other scripts' wrappers run inside it)
const baseApi=api;
let enqueueing=Promise.resolve();
api=async function(path,method='GET',body){
 // while logging in, role is still 'guest': only the staff lookup is kept then
 if(!enabled()||!uid||!(staff()||path===STAFF_READ(uid)))return baseApi(path,method,body);
 const kind=classify(path,method,body),user=uid;
 if(kind==='monthly-payment'&&!admin)throw Error('فقط مدیر مجاز است.');
 if(kind==='pass')return baseApi(path,method,body);
 if(kind==='read'){
  const k=readKey(user,method,path,body);
  if(!offline&&!authBlocked){
   try{const r=await timeout(baseApi(path,method,body),READ_TIMEOUT);if(path!==STAFF_READ(user)||r?.length)await putRead(k,r).catch(()=>{});return r;}
   catch(e){if(!(await isNetworkFailure(e)))throw e;setOffline(true);}
  }
  const hit=await getRead(k);
  if(hit)return structuredClone(hit.v);
  throw Error('این بخش هنوز روی این دستگاه ذخیره نشده و اینترنت وصل نیست.');
 }
 if(kind==='online'){
  if(offline||authBlocked)throw Error('برای این کار اینترنت لازم است. حضور و غیاب، ثبت پرداخت و هزینه بدون اینترنت هم ثبت می‌شوند.');
  try{return await baseApi(path,method,body);}
  catch(e){if(await isNetworkFailure(e)){setOffline(true);throw Error('اینترنت قطع شد؛ این کار انجام نشد. حضور و غیاب، پرداخت و هزینه بدون اینترنت هم ثبت می‌شوند.');}throw e;}
 }
 // a queueable write: give new rows their id now, so a retry can never create a second row
 const b={...body};
 if(kind==='payment'&&!b.paid_on)b.paid_on=AcademyDates.today();
 if(TABLE[kind]&&!UUID.test(b.id||''))b.id=crypto.randomUUID();
 const base=kind==='session-status'?((db.sessions||[]).find(s=>s.id===/id=eq\.([0-9a-f-]{36})/i.exec(path)[1])?.status||'scheduled'):kind==='teacher-status'?((db.sessions||[]).find(s=>s.id===b.session_id)?.status||'scheduled'):null;
 const queued=await userOutbox(user),waiting=queued.some(x=>x.status==='pending');
 let dependsOn=null;
 if(kind==='session-new'||kind==='session-status'){
  const c=kind==='session-new'?b:(db.sessions||[]).find(x=>x.id===/id=eq\.([0-9a-f-]{36})/i.exec(path)?.[1]);
  const day=c?.starts_at&&new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(c.starts_at));
  dependsOn=provisional.get(c?.student_id+'|'+day)?.receipt||null;
 }
 if(kind==='monthly-payment'&&queued.some(x=>x.kind==='monthly-payment'&&x.status!=='done'&&x.body.data.reference===b.data.reference))throw Error('شماره رسید قبلاً در صف ثبت شده است');
 if(!offline&&!authBlocked&&!waiting){
  try{return await timeout(baseApi(path,method,b),WRITE_TIMEOUT);}
  catch(e){
   // no answer from the server: it may or may not have saved it. The id / status check makes a resend safe.
   if(!transport(e)&&!(await isNetworkFailure(e)))throw e;
   if(await isNetworkFailure(e))setOffline(true);
  }
 }
 return enqueue({uid:user,kind,path,method,body:b,base,dependsOn,at:Date.now(),status:'pending'});
};
async function enqueue(item){
 // the local checks the portal already ran stay; one more: a tracking number may only be used once
 if(item.kind==='payment'&&item.body.reference){const dup=(await userOutbox(item.uid)).some(x=>x.kind==='payment'&&x.status!=='done'&&String(x.body.reference).trim()===String(item.body.reference).trim());if(dup)throw Error('این شماره پیگیری قبلاً ثبت شده است');}
 const p=enqueueing.then(async()=>{if(item.kind==='monthly-payment'){const d=item.body.data,q=await userOutbox(item.uid);if(q.some(x=>x.kind==='monthly-payment'&&x.status!=='done'&&(x.body.data.reference===d.reference||(x.body.data.tuition_id===d.tuition_id&&x.body.data.slots.some(n=>d.slots.includes(n))))))throw Error('این شماره رسید یا جلسه قبلاً در صف ثبت شده است');}await putItem(item);});enqueueing=p.catch(()=>{});await p;
 lastQueued=Date.now();paint();
 if(!offline&&!authBlocked)sync();
 if(item.kind==='monthly-payment')return {id:item.body.data.receipt_id,queued:true};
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
  if(transport(e))return 'retry';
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
  const account=uid;let sent=0;
  for(const item of await userOutbox(account)){
   if(uid!==account)break;
   if(item.status!=='pending')continue;
   try{const session=await portalAuth.getSession();if(session.error||session.data?.session?.user?.id!==account){authBlocked=true;break;}}catch{authBlocked=true;break;}
   if(uid!==account)break;
   if(item.dependsOn){
    const payment=(await userOutbox(account)).find(x=>x.kind==='monthly-payment'&&x.body.data.receipt_id===item.dependsOn);
    if(payment?.status==='failed'){item.status='failed';item.error='دریافت شهریه مرتبط ارسال نشد؛ ابتدا دریافت را بررسی کنید.';await putItem(item);continue;}
    if(payment?.status==='pending')continue;
   }
   const r=await replay(item);
   if(r==='offline'){setOffline(true);break;}
   if(r==='retry'){setTimeout(()=>{if(enabled()&&!offline&&!authBlocked)sync();},RETRY_EVERY);break;}
   if(r==='auth')break;
   if(r==='done'){await delItem(item.seq);sent++;}
   paint();
  }
  if(sent&&uid===account){await reload().catch(()=>{});toast(fa(sent)+' مورد ثبت‌شدهٔ آفلاین به سرور ارسال شد.');}
 })().finally(()=>{syncing=null;paint();});
 return syncing;
}

function officeUnit(t){return Math.round(Number(t.session_price||0)*(100-Number(t.discount_percent||0))/100)-Math.trunc(Number(t.notex_credit||0)/Number(t.credit_session_count||4));}
function mayPay(t,n){return !!t?.published&&!t.paid[n-1]&&officeUnit(t)>0&&!provisional.has(t.student_id+'|'+t.dates[n-1])&&!receiptRows.some(r=>r.tuition_id===t.id&&r.status==='pending'&&(r.slots||[]).map(Number).includes(n));}
function openOfficePayment(studentId,day){
 if(!admin||!enabled()){toast('این دریافت فقط در حالت آفلاین فعالِ دستگاه مدیر قابل ثبت است.');return;}
 const rows=monthRows.filter(t=>t.published&&db.students.some(x=>x.id===t.student_id&&!x.archived_at)&&t.dates.some((_,i)=>mayPay(t,i+1))).sort((a,b)=>String(b.month_key).localeCompare(String(a.month_key)));
 if(!rows.length){toast('هیچ شهریه منتشرشده و پرداخت‌نشده‌ای برای ثبت وجود ندارد.');return;}
 const selected=rows.find(t=>t.student_id===studentId&&t.dates.includes(day));
 const opt=rows.map(t=>{const st=db.students.find(x=>x.id===t.student_id);return [t.id,full(st)+' · '+st.subject+' · '+monthLabel(t.month_key)];});
 form('ثبت دریافت شهریه ماهانه در دفتر',[field('tuition_id','هنرجو، کلاس و ماه','text',opt),field('reference','شماره رسید یکتا (۴ تا ۶۴ کاراکتر)')],async d=>{
  const t=monthRows.find(x=>x.id===d.tuition_id),slots=t?.dates.map((_,i)=>i+1).filter(n=>d['slot'+n])||[];
  if(!slots.length||!slots.every(n=>mayPay(t,n)))throw Error('حداقل یک جلسه پرداخت‌نشده معتبر انتخاب کنید.');
  const amount=officeUnit(t)*slots.length,reference=String(d.reference||'').trim();
  if(reference.length<4||reference.length>64||!Number.isSafeInteger(amount)||amount<=0)throw Error('مبلغ یا شماره رسید معتبر نیست.');
  if(!confirm('آیا '+fa(amount)+' تومان واقعاً دریافت شده است؟ ثبت فقط برای مبلغی که در دفتر دریافت یا شخصاً تأیید کرده‌اید.'))throw Error('ثبت لغو شد');
  const data={receipt_id:crypto.randomUUID(),tuition_id:t.id,slots,dates:[...t.dates],amount,reference,received_at:new Date().toISOString()};
  const result=await api(MONTHPAY,'POST',{data});
  if(result?.queued){applyPending(await userOutbox());toast('دریافت در صف ذخیره شد؛ حضور این جلسه روی همین دستگاه فعال است.');}
 });
 const f=$('form'),fields=$('fields'),box=document.createElement('div');box.className='full-field policy';fields.append(box);
 if(selected)f.elements.tuition_id.value=selected.id;
 const draw=()=>{
  const t=monthRows.find(x=>x.id===f.elements.tuition_id.value);if(!t){box.textContent='جدول شهریه یافت نشد';return;}
  box.innerHTML='<b>جلسه‌های دریافتی · هر جلسه '+fa(officeUnit(t))+' تومان</b>'+t.dates.map((d,i)=>mayPay(t,i+1)?`<label class="rules-check"><input type="checkbox" name="slot${i+1}" ${day===d?'checked':''}>${esc(AcademyDates.show(d))} · جلسه ${fa(i+1)}</label>`:'').join('')+'<div id="office-monthly-total"></div><small>دریافت آفلاین تا ارسال به سرور قطعی نیست؛ حضور مرتبط در صف بعد از دریافت ارسال می‌شود.</small>';
  const total=()=>{const n=box.querySelectorAll('input:checked').length;box.querySelector('#office-monthly-total').textContent='مبلغ دریافت: '+fa(n*officeUnit(t))+' تومان';};
  box.onchange=total;total();
 };
 f.elements.tuition_id.onchange=draw;draw();f.querySelector('[type=submit]').textContent='ثبت دریافت تأییدشده';
 if(!offline&&!authBlocked){const legacy=document.createElement('button');legacy.type='button';legacy.className='full-field';legacy.textContent='ثبت بدهی افتتاحیه یا دریافت قدیمی (آنلاین)';legacy.onclick=()=>baseNewPayment();fields.append(legacy);}
}
const baseNewPayment=newPayment;
newPayment=function(){if(enabled()&&admin)return openOfficePayment();return baseNewPayment();};
const baseDailyRows=dailyClassRows;
dailyClassRows=function(...args){return baseDailyRows(...args).map(r=>{
 const p=provisional.get(r.student?.id+'|'+r.day);
 return enabled()&&admin&&!r.paid&&p?{...r,paid:true,offlinePayment:true}:r;
});};
// ---------- local data shown with the queue applied
const baseReload=reload;
reload=async function(){
 const r=await baseReload();
 if(enabled()&&staff()&&uid){const items=await userOutbox(),had=provisional.size;applyPending(items);if(items.length||had)render();if(offline)$('portal-refresh-status').textContent='بدون اینترنت · آخرین اطلاعات ذخیره‌شده';}
 return r;
};
const baseToast=toast;
toast=function(s){
 if(Date.now()-lastQueued<3000&&/ثبت شد/.test(String(s)))s='بدون اینترنت ذخیره شد؛ با وصل شدن اینترنت خودکار ارسال می‌شود.';
 return baseToast(s);
};

// ---------- opening the portal without internet: use the saved login of this device
const baseRestore=portalRestore;
const baseCompleteLogin=completeLogin;
completeLogin=async function(a,opts={}){
 const savedOwner=owner();if(enabled()&&savedOwner?.id&&a?.user?.id!==savedOwner.id&&(await userOutbox(savedOwner.id)).length)throw Error('برای ارسال اطلاعات آفلاین، با همان حساب دستگاه وارد شوید.');
 if(!offline&&a?.access_token!=='offline-local-only'){authBlocked=false;}
 const result=await baseCompleteLogin(a,opts);
 if(enabled()&&staff()&&uid&&!offline){rememberOwner(a.user);authBlocked=false;sync();keepShell().catch(()=>{});}
 return result;
};
async function offlineRestore(){
 if(!enabled()||role!=='guest')return false;
 let session;try{session=JSON.parse(localStorage.getItem(SESSION_KEY)||'null');}catch{}
 const savedOwner=owner(),user=session?.user?.id||savedOwner?.id;
 if(savedOwner?.id&&user!==savedOwner.id)return false;
 if((!session?.user||!session.access_token)&&savedOwner?.id)session={access_token:'offline-local-only',user:{id:savedOwner.id,email:savedOwner.email||''}};
 if(!user||!(await getRead(readKey(user,'GET',STAFF_READ(user))))?.v?.length)return false;   // staff only
 if(navigator.onLine!==false&&await reachable())return false;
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
(async()=>{try{await portalRestoreTask;}catch{}if(role==='guest')await offlineRestore().catch(()=>{});else if(enabled()&&staff()){try{const v=await portalAuth.getSession();if(v.data?.session?.user?.id===uid)rememberOwner(v.data.session.user);}catch{}sync();}})();

// ---------- logging out removes this account's data from the device
const baseSignOut=portalSignOut;
portalSignOut=async function(){
 const user=uid;
 if(user&&enabled()){
  const left=(await userOutbox(user)).filter(x=>x.status!=='done');
  if(left.length){toast(fa(left.length)+' مورد هنوز ارسال نشده؛ برای جلوگیری از حذف، ابتدا آن‌ها را ارسال یا بررسی کنید.');await fillPanel();if(!panel.open)panel.showModal();return;}
  try{await forgetUser(user);}catch{toast('پاک‌کردن اطلاعات محلی کامل نشد؛ برای جلوگیری از خطر، خروج انجام نشد.');return;}
  clearOwner();try{localStorage.removeItem(FLAG);localStorage.removeItem('hz-offline-shell-ready')}catch{}await dropShell().catch(()=>{});
 }
 return baseSignOut();
};

// ---------- service worker: keep the portal's own files when offline mode is on
let shellTask=null;
function markShell(ok){shellReady=!!ok;try{if(ok)localStorage.setItem('hz-offline-shell-ready',SHELL_VERSION);else localStorage.removeItem('hz-offline-shell-ready')}catch{}paint();}
function keepShell(){if(shellTask)return shellTask;shellTask=prepareShell().catch(e=>{markShell(false);throw e}).finally(()=>{shellTask=null;});return shellTask;}
function workerMessage(worker,message,timeout=35000){
 return new Promise((ok,no)=>{const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();no(Error('ذخیره فایل‌های آفلاین کامل نشد'))},timeout);
 channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();ok(e.data?.protocol===2&&e.data?.ok===true);};
 worker.postMessage(message,[channel.port2]);});
}
async function refreshPersistence(){
 try{storagePersistent=navigator.storage?.persisted?await navigator.storage.persisted():false;}catch{storagePersistent=false;}paint();
}
async function checkSavedShell(){
 if(!('serviceWorker' in navigator)){markShell(false);return;}
 try{const reg=await navigator.serviceWorker.getRegistration('/');const worker=reg?.active||navigator.serviceWorker.controller;markShell(!!worker&&await workerMessage(worker,{type:'offline-shell-status'},10000));}
 catch{markShell(false);}
}
async function prepareShell(){
 if(!('serviceWorker' in navigator))throw Error('این مرورگر از حالت آفلاین پشتیبانی نمی‌کند.');
 markShell(false);
 const reg=await navigator.serviceWorker.register('/sw.js');
 await navigator.serviceWorker.ready;
 const here=location.origin;
 const required=[here+'/portal',here+'/portal.html',...Array.from(document.querySelectorAll('script[src],link[rel=stylesheet][href]')).map(e=>e.src||e.href).filter(u=>u.startsWith(here+'/'))];
 const urls=[...new Set([...required,location.href.split('#')[0],...performance.getEntriesByType('resource').map(e=>e.name).filter(u=>u.startsWith(here+'/')&&!/\/sw\.js/.test(u))])];
 const worker=reg.active||navigator.serviceWorker.controller;if(!worker)throw Error('آماده‌سازی مرورگر کامل نشده است.');
 if(!await workerMessage(worker,{type:'offline-shell',urls,required},45000))throw Error('بخشی از فایل‌های ضروری آفلاین ذخیره نشد؛ صفحه را آنلاین دوباره باز کنید.');
 await refreshPersistence();markShell(true);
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
// A local flag alone cannot prove the browser still has every cached file.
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
  pill.dataset.state=failed?'failed':offline||authBlocked?'offline':'online';
  pill.innerHTML='<i></i>'+(failed?fa(failed)+' مورد ارسال نشد · بررسی':offline?'بدون اینترنت'+(pending?' · '+fa(pending)+' مورد در صف':''):authBlocked?'ورود دوباره برای ارسال'+(pending?' · '+fa(pending)+' مورد':''):pending?'در حال ارسال '+fa(pending)+' مورد…':shellReady?'آنلاین · آمادهٔ آفلاین':'آنلاین · آماده‌سازی آفلاین');
  if(panel.open)fillPanel();
 });
}
async function fillPanel(){
 if(!enabled()){
  panel.innerHTML=`<h3>حالت آفلاین برای این دستگاه</h3><p>اگر اینترنت آموزشگاه قطع شود، روی این دستگاه می‌توانید <b>حضور و غیاب، ثبت پرداخت و هزینه</b> را ثبت کنید. با وصل شدن اینترنت، همه به ترتیب و خودکار ارسال می‌شوند.</p><p>برای این کار فهرست هنرجویان، جلسات و پرداخت‌ها روی همین دستگاه ذخیره می‌شود و با خروج از حساب پاک می‌شود. <b>فقط روی یک دستگاهِ دفتر</b> روشن کنید.</p><div class="row"><button class="primary" data-act="on">روشن کردن روی این دستگاه</button><button data-act="close">بستن</button></div>`;
  return;
 }
 const items=await userOutbox();
 panel.innerHTML=`<h3>حالت آفلاین ${offline?'· بدون اینترنت':'· آنلاین'}</h3>${admin?'<button class="primary" data-act="monthly-pay">ثبت دریافت شهریه ماهانه</button>':''}<p class="sub">${shellReady?'فایل‌های ضروری روی دستگاه ذخیره شده‌اند.':'هنوز آماده‌سازی کامل نشده؛ در حالت آنلاین باز بمانید.'} حتی پس از بستن مرورگر، از همین مرورگر و همان حساب ادامه دهید؛ خروج و پاک کردن ذخیره سایت ممنوع تا ارسال کامل. ${storagePersistent!==true?'مرورگر پایداری ذخیره را تضمین نکرده است؛ نسخه کاغذی رسیدها را نگه دارید.':''}</p><p>${items.length?'مواردی که هنوز به سرور نرسیده‌اند، به ترتیب ثبت:':'همهٔ موارد به سرور ارسال شده است.'}</p><ul>${items.map(x=>`<li><b>${LABEL[x.kind]}</b> · ${esc(describe(x))}<br><span>${new Date(x.at).toLocaleString('fa-IR')}</span>${x.status==='failed'?`<small>${esc(x.error)}</small><div class="row"><button data-act="retry" data-seq="${x.seq}">دوباره بفرست</button><button data-act="drop" data-seq="${x.seq}">حذف این مورد</button></div>`:''}</li>`).join('')}</ul><div class="row">${authBlocked?'<button class="primary" data-act="reauth">ورود دوباره برای ارسال</button>':''}${!offline?'<button class="primary" data-act="sync">ارسال الان</button><button data-act="prepare">آماده‌سازی دوباره</button>':'<button data-act="probe">بررسی اتصال</button>'}<button data-act="off">خاموش کردن حالت آفلاین</button><button data-act="close">بستن</button></div>`;
}
pill.onclick=async()=>{await fillPanel();if(!panel.open)panel.showModal();};
panel.onclick=async e=>{
 const b=e.target.closest('button[data-act]');if(!b)return;
 const act=b.dataset.act,seq=Number(b.dataset.seq);
 if(act==='close')panel.close();
 if(act==='on'){if(!(await reachable())){toast('برای آماده‌سازی اولیه اینترنت لازم است.');return;}
  const session=await portalAuth.getSession(),user=session.data?.session?.user;if(!user?.id||user.id!==uid){toast('ابتدا وارد حساب شوید.');return;}
  try{localStorage.setItem(FLAG,'on');rememberOwner(user);shellReady=false;localStorage.removeItem('hz-offline-shell-ready');}catch{}
  panel.close();try{if(navigator.storage?.persist)storagePersistent=await navigator.storage.persist();await api(STAFF_READ(uid));await reload();await keepShell();toast('دستگاه آماده حالت آفلاین است.');}catch(e){toast('آماده‌سازی کامل نشد؛ اینترنت را بررسی و دوباره تلاش کنید.');}}
 if(act==='prepare'){try{await reload();await keepShell();toast('فایل‌ها و اطلاعات تازه ذخیره شدند.');}catch(e){toast('آماده‌سازی کامل نشد.');}}
 if(act==='monthly-pay'){panel.close();openOfficePayment();}
 if(act==='reauth'){panel.close();login();}
 if(act==='off'){const left=(await userOutbox()).length;if(left){toast('اول موارد در صف باید ارسال یا حذف شوند.');return;}if(!confirm('حالت آفلاین خاموش و اطلاعات ذخیره‌شده روی این دستگاه پاک شود؟'))return;await forgetUser(uid);clearOwner();try{localStorage.removeItem(FLAG);localStorage.removeItem('hz-offline-shell-ready');}catch{}shellReady=false;dropShell().catch(()=>{});panel.close();}
 if(act==='sync'){await sync();}
 if(act==='probe'){if(await reachable())setOffline(false);else toast('هنوز اینترنت وصل نیست.');}
 if(act==='retry'){const it=(await userOutbox()).find(x=>x.seq===seq);if(it){it.status='pending';delete it.error;await putItem(it);sync();}}
 if(act==='drop'){if(confirm('این مورد حذف شود؟ به سرور ارسال نخواهد شد.')){const list=await userOutbox(),item=list.find(x=>x.seq===seq);if(item?.kind==='monthly-payment')for(const dep of list.filter(x=>x.dependsOn===item.body.data.receipt_id)){dep.status='failed';dep.error='دریافت مرتبط حذف شد؛ حضور را فقط پس از تأیید شهریه بررسی کنید.';await putItem(dep);}await delItem(seq);await reload().catch(()=>{});}}
 paint();
};
const baseRender=render;
render=function(...a){const r=baseRender.apply(this,a);if($('loginbtn').onclick===baseSignOut)$('loginbtn').onclick=portalSignOut;paint();return r;};
window.addEventListener('online',()=>{if(enabled())reachable().then(ok=>{if(ok)setOffline(false);});});
if(enabled()){
 refreshPersistence();
 if(navigator.onLine===false)checkSavedShell();
 else window.addEventListener('load',()=>keepShell().catch(async()=>{if(!await reachable())await checkSavedShell();}),{once:true});
 navigator.serviceWorker?.addEventListener('controllerchange',()=>{Promise.resolve(shellTask).catch(()=>{}).then(()=>{if(enabled()&&navigator.onLine!==false)keepShell().catch(()=>{});});});
}
window.HezardastanOffline={sync,outbox:()=>userOutbox(),isOffline:()=>offline,enabled,classify,openPayment:openOfficePayment,canPay:(sid,day)=>enabled()&&admin&&monthRows.some(t=>t.student_id===sid&&t.dates.includes(day)&&mayPay(t,t.dates.indexOf(day)+1)),isPendingSlot:(id,n)=>[...provisional.values()].some(v=>v.tuition===id&&v.slot===n)};
paint();
})();
