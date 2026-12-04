import {authFor,request,instrumentNames,states,formatTime,safeMeeting} from '../access.mjs';
const auth=authFor(true),root=document.querySelector('#requests'),status=document.querySelector('#office-status');
const say=x=>{status.textContent=x};
const element=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
let busy=false,page=0;
const limit=40;
const pickDate=x=>{
 if(!x)return '';
 const d=new Date(Date.parse(x)+210*60000);
 return Number.isNaN(+d)?'':d.toISOString().slice(0,16);
};
const card=row=>{
 const panel=element('article');panel.className='access-card lesson-card';
 panel.append(element('h2',row.display_name));
 const email=element('bdi',row.contact_email);
 const who=element('p',(row.audience==='child'?'ثبت‌نام والد یا سرپرست':'هنرجوی بزرگسال')+' · '+(instrumentNames[row.instrument]||'')+' · ');who.append(email);
 panel.append(who,element('p','زمان پیشنهادی به وقت تهران: '+formatTime(row.preferred_at,'Asia/Tehran')));
 const form=element('form');
 const field=(caption,control)=>{const label=element('label',caption);label.append(control);form.append(label)};
 const state=element('select');for(const [id,label] of Object.entries(states)){const op=element('option',label);op.value=id;state.append(op)}state.value=row.status;
 const at=element('input');at.type='datetime-local';at.value=pickDate(row.meeting_at);at.dir='ltr';
 const url=element('input');url.type='url';url.maxLength=500;url.value=row.meeting_url||'';url.dir='ltr';url.placeholder='https://meet.google.com/...';
 const teacher=element('input');teacher.type='text';teacher.maxLength=90;teacher.value=row.teacher_name||'';
 const plan=element('textarea');plan.maxLength=600;plan.value=row.followup||'';plan.rows=3;
 const note=element('input');note.type='text';note.maxLength=600;note.value=row.office_note||'';
 const msg=element('p');msg.className='panel-note';msg.setAttribute('role','status');
 const submit=element('button','ذخیره در پرتال هنرجو');submit.type='submit';submit.className='button';
 field('وضعیت درخواست',state);field('ساعت قطعی به وقت تهران',at);field('لینک اختصاصی Zoom یا Google Meet',url);field('نام استاد',teacher);field('برنامهٔ پیشنهادی بعد از آشنایی',plan);field('پیام برای هنرجو، اختیاری',note);
 form.append(submit,msg);panel.append(form);
 const sync=()=>{const yes=state.value==='confirmed';at.required=yes;url.required=yes;at.disabled=!yes;url.disabled=!yes;teacher.required=yes;plan.disabled=state.value!=='completed';};
 state.addEventListener('change',sync);sync();
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(submit.disabled)return;submit.disabled=true;msg.textContent='';
  const ok=state.value==='confirmed';
  const meeting_url=ok?safeMeeting(url.value):null;
  const date=ok?new Date(at.value+':00+03:30'):null;
  if(ok&&(teacher.value.trim().length<2||!meeting_url||!Number.isFinite(+date)||+date<=Date.now())){msg.textContent='برای تأیید، نام استاد، ساعت بعد از الان و لینک معتبر جلسه لازم است.';submit.disabled=false;return}
  try{
   const saved=await request(auth,'diyar_nava_intros?user_id=eq.'+encodeURIComponent(row.user_id)+'&status=eq.'+encodeURIComponent(row.status),{method:'PATCH',body:{status:state.value,meeting_at:date?.toISOString()||null,meeting_url,office_note:note.value.trim()||null,teacher_name:teacher.value.trim()||null,followup:state.value==='completed'?(plan.value.trim()||null):null}});
   if(!saved?.[0]){msg.textContent='درخواست تغییر کرده است. صفحه را دوباره باز کن.';return}
   row.status=saved[0].status;msg.textContent='ذخیره شد. وضعیت در پرتال هنرجو قابل مشاهده است.';
  }catch{msg.textContent='ذخیره نشد. دسترسی یا اطلاعات جلسه را بررسی کن.'}
  finally{submit.disabled=false}
 });
 return panel;
};
async function load(){
 if(busy)return;busy=true;try{
  const {data,error}=await auth.getSession();
  if(error||!data.session){say('ابتدا با حساب مدیر یا منشی در پرتال آموزشگاه وارد شو.');return}
  const role=await request(auth,'academy_staff?user_id=eq.'+encodeURIComponent(data.session.user.id)+'&select=role&limit=1');
  if(!['admin','secretary'].includes(role?.[0]?.role)){say('این بخش فقط برای مدیر و منشی آموزشگاه است.');return}
  const rows=await request(auth,'diyar_nava_intros?order=created_at.desc,user_id.asc&limit='+(limit+1)+'&offset='+(page*limit));
  if(!Array.isArray(rows))throw Error();
  root.replaceChildren(...rows.slice(0,limit).map(card));say(rows.length?'تا وقتی اینجا تأیید نکنی، ساعت انتخابی هنرجو قطعی نیست.':'درخواستی برای نمایش وجود ندارد.');
  if(page>0||rows.length>limit){
   const nav=element('div');nav.className='portal-path';
   for(const [label,delta,show] of [['صفحهٔ قبل',-1,page>0],['صفحهٔ بعد',1,rows.length>limit]])if(show){const b=element('button',label);b.className='button secondary';b.addEventListener('click',()=>{page+=delta;load()});nav.append(b)}
   root.append(nav);
  }
 }catch{root.replaceChildren();say('دریافت درخواست‌ها ناموفق بود. دسترسی را بررسی و دوباره امتحان کن.')}finally{busy=false}
}
await load();
