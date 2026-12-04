import {authFor,request,normalizeCode,instrumentNames,states,formatTime,safeMeeting} from '../access.mjs';
const $=id=>document.getElementById(id), auth=authFor();
const storageKey='diyar.pending.intro.v1';
function getIntent(){try{
 const x=JSON.parse(sessionStorage.getItem(storageKey));
 if(!x||!['adult','child'].includes(x.audience)||!Object.hasOwn(instrumentNames,x.instrument)||!['first','continuing','piece'].includes(x.skill)||typeof x.preferred_tz!=='string')return null;
 const when=Date.parse(x.preferred_at);
 if(!Number.isFinite(when)||when<=Date.now()||when>Date.now()+90*86400000)return null;
 return {audience:x.audience,instrument:x.instrument,skill:x.skill,preferred_tz:x.preferred_tz,preferred_at:x.preferred_at};
}catch{return null}}
let chosenEmail='', sendAfter=0;
const message=t=>$('portal-message').textContent=t;
const button=f=>f.querySelector('[type=submit]');
function show(which, title){
 for(const id of ['email-form','code-form','account'])$(id).hidden=id!==which;
 $('portal-title').textContent=title;
}
function showEmail(text='کد ورود به ایمیل ثبت‌نام ارسال می‌شه.'){
 show('email-form',getIntent()?'ثبت‌نام رایگان با ایمیل':'ورود با ایمیل');message(text);
}
async function renderAccount(session){
 show('account','پرتال هنرجوی آنلاین');$('current-email').textContent=session.user.email||'';
 $('request-card').hidden=true;$('register-form').hidden=true;
 message('در حال دریافت وضعیت درخواست…');
 try{
  const rows=await request(auth,'diyar_nava_intros?user_id=eq.'+encodeURIComponent(session.user.id)+'&select=instrument,preferred_at,preferred_tz,status,meeting_at,meeting_url,office_note,teacher_name,followup&limit=1');
  const row=rows?.[0];
  if(!row){
   const intent=getIntent();
   if(!intent){message('هنوز درخواستی ثبت نکردی. از صفحهٔ دیارِ نوا ساز و زمان پیشنهادی رو انتخاب کن.');return}
   $('request-summary').textContent=instrumentNames[intent.instrument]+' · '+formatTime(intent.preferred_at,intent.preferred_tz);
   $('register-form').hidden=false;message('ایمیلت تأیید شد. برای جلسهٔ رایگان، فرم زیر را بفرست.');
   return;
  }
  const link=$('meeting');link.hidden=true;link.removeAttribute('href');
  $('request-status').textContent=states[row.status]||'درخواست ثبت شده';
  $('request-instrument').textContent=instrumentNames[row.instrument]||'';
  $('request-when').textContent=row.status==='confirmed'
   ? 'زمان جلسه: '+formatTime(row.meeting_at,row.preferred_tz)+' · تهران: '+formatTime(row.meeting_at,'Asia/Tehran')
   : 'زمان پیشنهادی: '+formatTime(row.preferred_at,row.preferred_tz);
  $('request-followup').textContent={pending:'درخواستت ثبت شد؛ زمان انتخابی هنوز قطعی نیست. زمان نهایی و لینک جلسه را همین‌جا ببین.',confirmed:'در ساعت کلاس از همین‌جا وارد شو. اگر زود رسیدی، ممکنه استاد هنوز وارد اتاق نشده باشه.',completed:'اگر می‌خوای ادامه بدی، برای برنامهٔ کلاس‌ها و روش پرداخت با دفتر هماهنگ کن.',closed:'برای پیگیری با دفتر آموزشگاه هماهنگ کن.'}[row.status]||'';
  const url=row.status==='confirmed'?safeMeeting(row.meeting_url):null;
  if(url){link.href=url;link.hidden=false}
  $('request-detail').textContent=[row.teacher_name?'استاد: '+row.teacher_name:'',row.office_note,row.status==='completed'&&row.followup?'برنامهٔ پیشنهادی: '+row.followup:''].filter(Boolean).join('\n');
  $('request-card').hidden=false;
  message('جلسهٔ اول و ثبت‌نام رایگانه.');
 }catch{message('وضعیت درخواست دریافت نشد. صفحه را دوباره باز کن.')}
}
$('email-form').addEventListener('submit',async e=>{
 e.preventDefault();const btn=button(e.currentTarget); if(btn.disabled)return;
 if(Date.now()<sendAfter){message('برای ارسال دوباره حدود یک دقیقه صبر کن.');return}
 const email=$('email').value.trim().toLowerCase();
 if(/@students\.avayehezardastan\.com$/i.test(email)){message('ایمیل شخصی خودت را وارد کن، نه شناسهٔ پرتال حضوری.');return}
 btn.disabled=true;
 try{
  const {error}=await auth.signInWithOtp({email,options:{shouldCreateUser:!!getIntent()}});
  if(error)throw error;
  chosenEmail=email;sendAfter=Date.now()+60000;
  show('code-form','تأیید ایمیل');message('کد را از ایمیلت وارد کن. اگر نرسیده، هرزنامه را هم ببین.');$('code').focus();
 }catch{message('کد ارسال نشد. ایمیل را بررسی کن و کمی بعد دوباره تلاش کن.')}finally{btn.disabled=false}
});
$('change-email').addEventListener('click',()=>{if(button($('code-form')).disabled)return;$('code').value='';showEmail();$('email').focus()});
$('code-form').addEventListener('submit',async e=>{
 e.preventDefault();const btn=button(e.currentTarget);if(btn.disabled)return;
 const token=normalizeCode($('code').value);if(!/^\d{6,8}$/.test(token)){message('کد عددی داخل ایمیل را وارد کن.');return}
 btn.disabled=true;
 try{
  const {data,error}=await auth.verifyOtp({email:chosenEmail,token,type:'email'});
  if(error||!data.session)throw error||new Error();
  $('code').value='';await renderAccount(data.session);
 }catch{message('کد درست نیست یا منقضی شده. دوباره بررسی کن.')}finally{btn.disabled=false}
});
$('register-form').addEventListener('submit',async e=>{
 e.preventDefault();const btn=button(e.currentTarget);if(btn.disabled)return;const intent=getIntent();
 if(!intent){message('زمان پیشنهادی گذشته است. دوباره زمان انتخاب کن.');return}
 btn.disabled=true;
 try{
  try{await request(auth,'diyar_nava_intros',{method:'POST',body:{...intent,display_name:$('name').value.trim()}})}
  catch(e){if(e.code!=='23505')throw e;}
  try{sessionStorage.removeItem(storageKey)}catch{}
  const {data}=await auth.getSession(); if(data.session)await renderAccount(data.session);
 }catch{message('درخواست ثبت نشد. نام و زمان پیشنهادی را بررسی کن و دوباره بزن.')}finally{btn.disabled=false}
});
$('sign-out').addEventListener('click',async()=>{
 const btn=$('sign-out');if(btn.disabled)return;btn.disabled=true;
 try{const {error}=await auth.signOut({scope:'local'});if(error)throw error;$('email').value='';$('name').value='';$('code').value='';$('current-email').textContent='';showEmail('از حساب آنلاین خارج شدی.')}
 catch{message('خروج انجام نشد. دوباره تلاش کن.')}finally{btn.disabled=false}
});
try{const {data}=await auth.getSession();if(data?.session)await renderAccount(data.session);else showEmail()}catch{showEmail('برای ورود، ایمیل خودت را وارد کن.')}
