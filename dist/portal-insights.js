/* Manager command center (admin «نمای کلی»). Read-only: everything comes from AcademyAnalytics over the data the portal
   already loaded; buttons only navigate, open records, copy text or print. Nothing is sent or written. */
(function(){
'use strict';
if(typeof views==='undefined'||!views.dashboard||typeof AcademyAnalytics==='undefined')return;
const legacyDashboard=views.dashboard;
const S={tab:'follow',month:null,perfBy:'subject',followKind:'all',open:null,showAll:false,heat:null,scenario:{subject:null,n:2},breakEven:null,trend:'paid',animated:false};
const fa=n=>typeof money==='function'?money(Math.round(n)):Math.round(n).toLocaleString('fa-IR');
// Dashboard privacy: visual masking only, never changes the model or permissions.
const MASK='••••••';
let moneyAll=false;
const moneyOverrides=new Map();
const visibleMoney=k=>moneyOverrides.has(k)?moneyOverrides.get(k):moneyAll;
const rawT=n=>fa(n)+' تومان';
const T=n=>(moneyAll?fa(n):MASK)+' تومان';
function resetMoney(){moneyAll=false;moneyOverrides.clear();}
const eyeSvg=shown=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${shown?'<path d="M2 2l20 20M10.6 10.6a2 2 0 0 0 2.8 2.8M6.7 6.7C4 8.2 2 12 2 12s3.6 6 10 6c1.7 0 3.2-.4 4.5-1.1M10 6.2c.6-.1 1.3-.2 2-.2 6.4 0 10 6 10 6s-.8 1.4-2.2 2.8"/>':'<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="3"/>'}</svg>`;
const eyeButton=(key,label,shown)=>`<button type="button" class="cc-eye" data-cc-eye="${key}" aria-label="${shown?'مخفی‌کردن':'نمایش'} ${label}" aria-pressed="${shown}" onclick="hzCC.moneyToggle('${key}',this)">${eyeSvg(shown)}</button>`;
const moneyValue=(n,key,label,compact=false)=>`<span class="cc-private-value"><bdi dir="ltr" class="${visibleMoney(key)?'':'cc-masked'}">${visibleMoney(key)?(compact?rawShort(n):fa(n)):MASK}</bdi><small>تومان</small>${eyeButton(key,label,visibleMoney(key))}</span>`;
const anyMoney=()=>moneyAll||[...moneyOverrides.values()].some(Boolean);
const allEye=()=>`<button class="cc-eye-all" type="button" data-cc-eye="all" aria-pressed="${anyMoney()}" onclick="hzCC.moneyToggle('all',this)">${eyeSvg(anyMoney())}<span>${anyMoney()?'مخفی‌کردن همه':'نمایش همه ارقام مالی'}</span></button>`;
const safe=s=>typeof esc==='function'?esc(s):String(s??'');
const rawShort=n=>{n=Math.round(n||0);const a=Math.abs(n),sign=n<0?'−':'';if(a>=1e9)return sign+fa(Math.round(a/1e8)/10)+' میلیارد';if(a>=1e6)return sign+fa(Math.round(a/1e5)/10)+' میلیون';if(a>=1e3)return sign+fa(Math.round(a/1e3))+' هزار';return sign+fa(a)};
const short=n=>moneyAll?rawShort(n):MASK;
const pct=x=>x==null?'—':fa(Math.round(x*100))+'٪';
const MONTHS=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const ml=k=>{if(!k)return '';const [y,m]=k.split('/');return MONTHS[Number(m)-1]+' '+Number(y).toLocaleString('fa-IR',{useGrouping:false})};
const showDay=d=>typeof AcademyDates!=='undefined'&&AcademyDates.show?AcademyDates.show(d):new Intl.DateTimeFormat('fa-IR-u-ca-persian',{month:'long',day:'numeric',timeZone:'Asia/Tehran'}).format(new Date(d+'T12:00:00Z'));
const pretty=t=>safe(t).replace(/\d{4}-\d{2}-\d{2}/g,showDay).replace(/\b(\d{4}\/\d{2})\b/g,(m,k)=>ml(k)).replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const fd=t=>String(t??'').replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const nameOf=s=>s?safe(s.first_name+' '+s.last_name):'—';
const dayName=d=>typeof days!=='undefined'?days[d]:d;
const WEEK=[6,0,1,2,3,4,5];
let model=null;

function build(){
 const today=typeof AcademyDates!=='undefined'?AcademyDates.today():undefined;
 model=AcademyAnalytics.compute({students:db.students,teachers:db.teachers,tuition:typeof monthRows!=='undefined'?monthRows:[],receipts:typeof receiptRows!=='undefined'?receiptRows:[],
  payments:db.payments,sessions:db.sessions,sessionInstructors:db.session_instructors,paymentInstructors:db.class_payment_instructors,absenceRequests:db.absence_requests,
  expenses:db.expenses,payroll:db.payroll,enrollments:typeof enrollmentRows!=='undefined'?enrollmentRows:[],activity:typeof activityRows!=='undefined'?activityRows:[],
  months:typeof monthCalendar!=='undefined'?monthCalendar:[]},{today,minutesFor:typeof classMinutes==='function'?classMinutes:undefined});
 if(!S.month||!model.months.includes(S.month))S.month=model.current;
 return model;
}

// ---------------------------------------------------------------- actions: why, who, impact, next step
const REMIND={
 overdue:(x)=>`سلام. شهریهٔ جلسه‌های ${x.days.map(showDay).join('، ')} کلاس ${x.subject} (استاد ${x.teacherName}) برای ${x.name} هنوز پرداخت نشده است؛ مبلغ ${rawT(x.amount)}. لطفاً از طریق پرتال یا دفتر آموزشگاه پرداخت کنید. سپاس، آموزشگاه آوای هزاردستان`,
 renewal:(x)=>`سلام. شهریهٔ ماه جدید کلاس ${x.subject} (استاد ${x.teacherName}) برای ${x.name} هنوز ثبت نشده است. برای حفظ روز و ساعت کلاس، لطفاً با دفتر آموزشگاه هماهنگ کنید. سپاس، آموزشگاه آوای هزاردستان`,
 'last-paid':(x)=>`سلام. جلسهٔ ${showDay(x.day)} آخرین جلسهٔ پرداخت‌شدهٔ کلاس ${x.subject} ${x.name} است. برای ادامهٔ کلاس، لطفاً شهریهٔ جلسه‌های بعد را پرداخت کنید. سپاس، آموزشگاه آوای هزاردستان`,
 absence:(x)=>`سلام. ${x.name} در جلسه‌های اخیر کلاس ${x.subject} غایب بوده است. اگر مشکلی هست، خوشحال می‌شویم کمک کنیم یا زمان کلاس را تغییر دهیم. آموزشگاه آوای هزاردستان`
};
function actions(m){
 const out=[],cur=m.fig(m.current),tn=id=>m.teacherName(id);
 const item=(kind,s,extra)=>({kind,student:s,name:s?s.first_name+' '+s.last_name:'',subject:s?.subject||'',teacherName:tn(s?.teacher_id),...extra});
 const overdue=m.rows.filter(r=>!r.archived&&!r.draft&&r.overdue>0&&r.month<=m.current).map(r=>item('overdue',r.student,{amount:r.overdue,days:r.overdueDays,evidence:`${r.overdueDays.length} جلسهٔ گذشته یا امروز بدون پرداخت (${r.month})`}));
 if(overdue.length)out.push({id:'overdue',level:3,icon:'₮',title:`${short(overdue.reduce((a,x)=>a+x.amount,0))} تومان شهریهٔ سررسیدشده وصول نشده`,why:'جلسه‌هایی که تاریخشان گذشته یا امروز است ولی پرداخت ثبت نشده. شهریه پیش از کلاس پرداخت می‌شود، پس این مبلغ معوق است.',next:'برای هر هنرجو پیام یادآوری را کپی و ارسال کنید؛ پس از پرداخت، در پروندهٔ شهریه ثبت کنید.',impact:overdue.reduce((a,x)=>a+x.amount,0),items:overdue.sort((a,b)=>b.amount-a.amount),remind:'overdue'});
 const unpaidToday=m.todayRows.filter(x=>!x.paid);
 if(unpaidToday.length)out.push({id:'today',level:4,icon:'◷',title:`${fa(unpaidToday.length)} کلاس امروز شهریهٔ پرداخت‌نشده دارد`,why:'بدون پرداخت، حضور این جلسه‌ها ثبت نمی‌شود و جلسه برگزار می‌شود بی‌آنکه وصول شده باشد.',next:'قبل از شروع کلاس، با هنرجو یا والد هماهنگ کنید.',impact:unpaidToday.reduce((a,x)=>a+x.row.unit,0),items:unpaidToday.map(x=>item('overdue',x.student,{amount:x.row.unit,days:[m.today],evidence:`کلاس ساعت ${fd(x.time)||'—'} امروز`})),remind:'overdue'});
 if(m.unmarked.length)out.push({id:'unmarked',level:3,icon:'✎',title:`حضور ${fa(m.unmarked.length)} جلسهٔ پرداخت‌شده ثبت نشده`,why:'جلسه‌های ۱۴ روز اخیر که پرداخت شده‌اند ولی حضور یا غیبت ندارند؛ دستمزد استاد و اعتبار هنرجو به این ثبت وابسته است.',next:'در دفتر حضور همان روز، حاضر یا غایب را ثبت کنید.',impact:0,items:m.unmarked.map(x=>item('unmarked',x.student,{day:x.day,amount:0,evidence:`جلسهٔ ${x.day}`})),go:"hzCC.attendance('"+(m.unmarked[0]?.day||'')+"')",cta:'باز کردن دفتر حضور'});
 if(m.pendingReceipts.length)out.push({id:'receipts',level:3,icon:'✓',title:`${fa(m.pendingReceipts.length)} رسید پرداخت منتظر تأیید`,why:'تا تأیید نشوند، در وصولی حساب نمی‌شوند و هنرجو نمی‌تواند حضور ثبت کند.',next:'رسیدها را با واریز بانک تطبیق دهید و تأیید یا رد کنید.',impact:m.pendingReceipts.reduce((a,r)=>a+r.amount,0),items:m.pendingReceipts.map(r=>item('receipt',r.student,{amount:r.amount,evidence:`ارسال ${r.day||''}`})),go:"go('monthly')",cta:'بررسی رسیدها'});
 if(m.pendingEnrolments.length){const avg=cur.classes?cur.planned/cur.classes:0;out.push({id:'enrol',level:2,icon:'+',title:`${fa(m.pendingEnrolments.length)} ثبت‌نام منتظر تأیید`,why:`درخواست‌هایی که هنوز کلاس قطعی نشده‌اند${m.pendingEnrolments.some(e=>e.ageDays>3)?'؛ بعضی بیش از ۳ روز منتظر مانده‌اند':''}. این مبلغ هنوز درآمد نیست.`,next:'روز و ساعت را با استاد هماهنگ و ثبت‌نام را تأیید کنید.',impact:Math.round(avg*m.pendingEnrolments.reduce((a,e)=>a+e.courses.length,0)),impactNote:'برآورد ماهانه با میانگین شهریهٔ کلاس‌های همین ماه',items:m.pendingEnrolments.map(e=>({kind:'enrol',name:e.name,subject:e.courses.map(c=>c.subject).join('، '),teacherName:e.courses.map(c=>tn(c.teacher)).join('، '),evidence:`ارسال ${e.day||''}${e.ageDays!=null?' · '+fa(e.ageDays)+' روز پیش':''}`,amount:0})),go:"go('enrollments')",cta:'بررسی ثبت‌نام‌ها'});}
 const kinds={renewal:['↻','تمدید ثبت نشده','کلاس ماه قبل شهریه داشت ولی برای این ماه شهریه‌ای ثبت نشده و کلاس هنوز فعال است. این قطعی نیست؛ ممکن است فقط ثبت نشده باشد.','با هنرجو تماس بگیرید؛ اگر ادامه می‌دهد شهریه را ثبت کنید و اگر انصراف داده، کلاس را با دلیل بایگانی کنید.',2],
  'last-paid':['⏳','آخرین جلسهٔ پرداخت‌شده تا ۷ روز آینده','پس از این جلسه، پرداختی برای کلاس ثبت نشده است.','پیش از جلسهٔ بعد یادآوری کنید.',2],
  absence:['!','غیبت‌های تکراری','۲ غیبت یا بیشتر در ۶۰ روز اخیر؛ نشانهٔ احتمالی مشکل در زمان کلاس یا انگیزه، نه لزوماً انصراف.','با هنرجو یا والد صحبت کنید؛ در صورت نیاز زمان کلاس را تغییر دهید.',1],
  makeup:['↺','جلسهٔ جبرانی تعیین نشده','جلسه‌ای که استاد لغو کرده هنوز جبرانی ندارد.','از بخش غیبت و جبرانی، جلسهٔ جبرانی تعیین کنید.',2],
  'absence-request':['◷','درخواست غیبت منتظر بررسی','هنرجو درخواست غیبت داده و پاسخی ثبت نشده.','درخواست را تأیید یا رد کنید.',2]};
 for(const [k,[icon,label,why,next,level]] of Object.entries(kinds)){const list=m.follow.filter(f=>f.kind===k);if(!list.length)continue;const risk=list.reduce((a,f)=>a+f.risk,0);
  out.push({id:k,level,icon,title:`${fa(list.length)} کلاس · ${label}`,why,next,impact:risk,impactNote:risk?'درآمد ماهانهٔ در معرض خطر (شهریهٔ ماهانهٔ این کلاس‌ها)':'',items:list.map(f=>item(k,f.student,{amount:f.risk,evidence:f.evidence,day:f.day})),remind:REMIND[k]?k:null,go:k==='makeup'||k==='absence-request'?"go('requests')":null,cta:'غیبت و جبرانی'});}
 return out.sort((a,b)=>(b.level-a.level)||(b.impact-a.impact));
}

// ---------------------------------------------------------------- pieces
const kpi=(label,value,foot,tip,cls='')=>`<div class="ov-kpi ${cls}" title="${safe(tip||'')}"><span class="ov-kpi-label">${label}</span><strong>${value}</strong><span class="ov-kpi-foot">${foot}</span></div>`;
function evidence(a){
 const rows=a.items.slice(0,60);
 return `<div class="cc-evidence"><table><thead><tr><th>هنرجو</th><th>کلاس</th><th>شاهد</th><th>مبلغ</th><th></th></tr></thead><tbody>${rows.map((x,i)=>`<tr><td><b>${safe(x.name)}</b></td><td>${safe(x.subject)}<small>${x.teacherName?'استاد '+safe(x.teacherName):''}</small></td><td>${pretty(x.evidence||'')}</td><td>${x.amount?T(x.amount):'—'}</td><td class="cc-row-actions">${x.student?`<button onclick="hzCC.record('${x.student.id}')">پروندهٔ شهریه</button>`:''}${a.remind&&x.student?`<button onclick="hzCC.copy('${a.id}',${i})">کپی پیام</button>`:''}</td></tr>`).join('')}</tbody></table>${a.items.length>60?`<p class="ov-empty">${fa(a.items.length-60)} مورد دیگر در فهرست کامل.</p>`:''}</div>`;
}
function actionCard(a){
 const open=S.open===a.id;
 return `<li class="cc-action lvl-${a.level}"><div class="cc-action-main"><span class="ov-tip-icon">${a.icon}</span><div><b>${a.title}</b><p><span>چرا:</span> ${a.why}</p><p><span>کار بعدی:</span> ${a.next}</p>${a.impact?`<p class="cc-impact">${a.impactNote?safe(a.impactNote)+': ':'اثر: '}<b>${T(a.impact)}</b></p>`:''}</div></div>
 <div class="cc-action-btns"><button class="cc-toggle" aria-expanded="${open}" onclick="hzCC.open('${a.id}')">${open?'بستن فهرست':'مشاهدهٔ '+fa(a.items.length)+' مورد'}</button>${a.go?`<button onclick="${a.go}">${a.cta} ←</button>`:''}</div>${open?evidence(a):''}</li>`;
}
function brief(m,acts){
 const t=m.todayRows,unpaid=t.filter(x=>!x.paid).length,cur=m.fig(m.current);
 const chip=(n,label,kind='')=>n?`<span class="cc-brief-chip ${kind}"><b>${fa(n)}</b> ${label}</span>`:'';
 const quality=m.issues.filter(i=>['incomplete','not-ready','no-billing','draft'].includes(i.kind)).length;
 return `<div class="cc-brief"><p>${t.length?`امروز ${fa(t.length)} کلاس دارید`:'امروز کلاسی در برنامه نیست'}</p><div class="cc-brief-chips">${chip(unpaid,'بدون پرداخت','attn')}${chip(m.pendingEnrolments.length,'ثبت‌نام منتظر')}${chip(m.pendingReceipts.length,'رسید منتظر')}${chip(m.unmarked.length,'حضور ثبت نشده')}${quality?`<button class="cc-brief-chip" onclick="hzCC.tab('quality')">${fa(quality)} هشدار داده</button>`:''}</div></div>`;
}

// ---------------------------------------------------------------- tabs
function tabFollow(m){
 const kinds=[['all','همه'],['renewal','تمدید'],['last-paid','آخرین جلسه'],['absence','غیبت تکراری'],['makeup','جبرانی'],['absence-request','درخواست غیبت']];
 const L={renewal:'تمدید ثبت نشده (قطعی نیست)','last-paid':'آخرین جلسهٔ پرداخت‌شده',absence:'غیبت تکراری',makeup:'جبرانی تعیین نشده','absence-request':'درخواست غیبت'};
 const list=m.follow.filter(f=>S.followKind==='all'||f.kind===S.followKind),learners=new Set(list.map(f=>f.learner)).size;
 return `<div class="cc-chips">${kinds.map(([k,l])=>{const n=k==='all'?m.follow.length:m.follow.filter(f=>f.kind===k).length;return `<button class="${S.followKind===k?'on':''}" onclick="hzCC.follow('${k}')">${l} · ${fa(n)}</button>`}).join('')}</div>
 <p class="cc-note">${fa(learners)} هنرجوی یکتا در ${fa(list.length)} مورد (هنرجوی چندسازه یک نفر شمرده می‌شود). «تمدید ثبت نشده» به معنی انصراف نیست؛ انصراف فقط وقتی قطعی است که کلاس با دلیل بایگانی شده باشد.</p>
 ${list.length?`<div class="cc-table"><table><thead><tr><th>هنرجو</th><th>کلاس</th><th>نشانه</th><th>شاهد</th><th>درآمد در معرض خطر</th><th></th></tr></thead><tbody>${list.map(f=>`<tr><td><b>${nameOf(f.student)}</b></td><td>${safe(f.subject)}<small>استاد ${safe(m.teacherName(f.teacher))}</small></td><td><span class="cc-tag k-${f.kind}">${L[f.kind]}</span></td><td>${pretty(f.evidence)}</td><td>${f.risk?T(f.risk):'—'}</td><td class="cc-row-actions"><button onclick="hzCC.record('${f.student.id}')">پرونده</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="ov-empty">موردی برای پیگیری نیست.</p>'}
 <h3 class="cc-sub">انصراف‌های قطعی (۹۰ روز اخیر)</h3>${m.withdrawals.length?`<div class="cc-table"><table><thead><tr><th>هنرجو</th><th>تاریخ</th><th>کلاس‌ها</th><th>دلیل ثبت‌شده</th></tr></thead><tbody>${m.withdrawals.map(w=>`<tr><td><b>${safe(w.name)}</b></td><td>${w.day?showDay(w.day):'—'}</td><td>${fa(w.classes)}</td><td>${safe(w.reason)||'—'}</td></tr>`).join('')}</tbody></table></div>`:'<p class="ov-empty">در ۹۰ روز اخیر بایگانی با دلیل ثبت نشده (فقط ۱۰۰ رویداد اخیر گزارش فعالیت بارگذاری می‌شود).</p>'}
 <h3 class="cc-sub">ثبت‌نام‌هایی که هنوز کلاس نشده‌اند</h3>${m.pendingEnrolments.length?`<ul class="cc-list">${m.pendingEnrolments.map(e=>`<li><b>${safe(e.name)}</b> · ${safe(e.courses.map(c=>c.subject).join('، '))} · ${e.day?showDay(e.day):''}${e.ageDays>3?` <span class="cc-tag k-absence">${fa(e.ageDays)} روز منتظر</span>`:''}</li>`).join('')}</ul><button onclick="go('enrollments')">بررسی ثبت‌نام‌ها ←</button>`:'<p class="ov-empty">ثبت‌نام منتظری نیست.</p>'}`;
}
function tabFinance(m){
 const k=S.month,f=m.fig(k),p=m.fig(m.prevKey(k)),mt=m.mtd(k),b=m.bridge(k),fc=m.forecast(k);
 const prevRate=p.collectionRate,endCash=f.collected+(prevRate!=null?Math.round((f.overdue+f.upcoming)*prevRate):0);
 const be=S.breakEven??(f.expenses||p.expenses),needCash=Math.round(be/0.4),avgClass=f.classes?f.planned/f.classes:0;
 const line=(l,v,tip,cls='')=>`<tr class="${cls}"><td>${l}${tip?`<small>${tip}</small>`:''}</td><td>${v}</td></tr>`;
 const months=m.months.filter(x=>x<=m.nextKey(m.current)).slice(-6);
 return `<div class="cc-chips">${months.map(x=>`<button class="${x===k?'on':''}" onclick="hzCC.month('${x}')">${ml(x)}</button>`).join('')}</div>
 <div class="cc-grid2"><div><h3 class="cc-sub">${ml(k)} · ارقام جدا از هم</h3><table class="cc-fin">
 ${line('شهریهٔ برنامه‌ریزی‌شده (منتشرشده)',T(f.planned),`${fa(f.classes)} کلاس · ${fa(f.learners)} هنرجوی یکتا${f.drafts?` · ${fa(f.drafts)} شهریهٔ منتشرنشده حساب نشد`:''}`)}
 ${line('وصول‌شده (قطعی)',T(f.collected),'رسیدهای تأییدشده + جلسه‌های علامت‌خورده به‌عنوان پرداخت‌شده','strong')}
 ${line('معوق تا امروز',T(f.overdue),'جلسه‌های گذشته یا امروز بدون پرداخت','warn')}
 ${line('سررسید آینده در همین ماه',T(f.upcoming),'هنوز موعدش نرسیده')}
 ${line('تخفیف‌ها و اعتبار نوتکس',T(f.discount+f.credit),'از شهریهٔ پایه کم شده است')}
 ${line('سهم اساتید (۶۰٪ وصولی)',T(f.teacherShare))}
 ${line('سهم آموزشگاه (۴۰٪ وصولی)',T(f.academyCash))}
 ${line('دستمزد محاسبه‌شدهٔ اساتید',T(f.teacherEarned),'مجموع سهم ثبت‌شدهٔ جلسات این ماه؛ جدا از تخصیص وصولی')}
 ${line('تسویهٔ ثبت‌شدهٔ اساتید',T(f.teacherSettled),'بر مبنای تاریخ ثبت تسویه')}
 ${line('حقوق منشی',f.expenseDetail.secretaryCount?T(f.expenseDetail.secretary):'ثبت نشده')}
 ${line('سایر هزینه‌ها',T(f.expenseDetail.other))}
 ${line('هزینه‌های ثبت‌شده',T(f.expenses),'حقوق منشی و سایر هزینه‌ها')}
 ${line('سود خالص آموزشگاه · نتیجهٔ نقدی آموزشگاه (واقعی)',T(f.cashResult),'سهم ۴۰٪ منهای کل هزینه‌های ثبت‌شده؛ سهم اساتید دوباره کم نمی‌شود',f.cashResult<0?'neg strong':'strong')}
 ${k===m.current?line('پیش‌بینی پایان ماه',T(Math.round(endCash*0.4)-f.expenses),`فرض: باقی‌ماندهٔ شهریه با نرخ وصول ${ml(m.prevKey(k))} (${pct(prevRate)}) وصول شود · پیش‌بینی است، نه وصول`,'forecast'):''}
 </table><h3 class="cc-sub">ریز دسته‌های هزینهٔ ${ml(k)}</h3><table class="cc-fin">${f.expenseDetail.groups.length?f.expenseDetail.groups.map(g=>line(safe(g.category),T(g.amount),fa(g.count)+' رکورد')).join(''):'<tr><td colspan="2">هزینه‌ای ثبت نشده است.</td></tr>'}${line('جمع هزینه‌ها',T(f.expenses),'','strong')}</table></div>
 <div><h3 class="cc-sub">چرا شهریه نسبت به ${ml(m.prevKey(k))} تغییر کرد؟</h3><table class="cc-fin">
 ${line(ml(m.prevKey(k)),T(b.from))}${line('کلاس‌های جدید',(b.newClasses>=0?'+':'')+T(b.newClasses),fa(b.newCount)+' کلاس')}${line('کلاس‌های ادامه‌نیافته',T(b.ended),fa(b.endedCount)+' کلاس')}${line('تعداد جلسه‌ها (هفتهٔ پنجم و …)',T(b.sessions))}${line('تغییر قیمت جلسه',T(b.price))}${line('تغییر تخفیف و اعتبار',T(b.discount))}${line(ml(k),T(b.to),'','strong')}
 </table>${mt?`<h3 class="cc-sub">تا امروز (${fa(mt.day)} روز اول ماه) در برابر همین بازه در ماه قبل</h3><table class="cc-fin">${line('شهریهٔ جلسه‌های گذشته',`${T(mt.now.plannedToDate)} <small>در برابر ${T(mt.before.plannedToDate)}</small>`)}${line('جلسه‌های برگزارشده',`${fa(mt.now.held)} <small>در برابر ${fa(mt.before.held)}</small>`)}${line('غیبت‌ها',`${fa(mt.now.absent)} <small>در برابر ${fa(mt.before.absent)}</small>`)}</table><p class="cc-note">زمان دقیق وصول ثبت نمی‌شود، پس مقایسهٔ «تا امروز» برای وصولی ممکن نیست.</p>`:''}</div></div>
 <div class="cc-grid2"><div class="cc-box"><h3 class="cc-sub">ماشین‌حساب سربه‌سر</h3><label>هزینهٔ ماهانه (تومان) ${moneyAll?`<input type="number" min="0" step="100000" value="${be}" oninput="hzCC.breakEven(this.value)">`:`<span class="cc-inline-mask">${MASK} ${allEye()}</span>`}</label>
 <p>برای پوشش این هزینه با سهم ۴۰٪، باید <b>${T(needCash)}</b> شهریه وصول شود${avgClass?`؛ یعنی حدود <b>${fa(Math.ceil(needCash/avgClass))}</b> کلاس با میانگین شهریهٔ ماهانهٔ ${T(avgClass)}`:''}. اکنون ${fa(f.classes)} کلاس و ${T(f.collected)} وصولی ${k===m.current?'تا امروز':''} دارید.</p></div>
 <div class="cc-box"><h3 class="cc-sub">پیش‌بینی محتاطانهٔ ${ml(fc.key)}</h3>${fc.available?`<p>${fa(fc.classes)} کلاس × ${fa(Math.round(fc.avgSessionsNext*10)/10)} جلسه × ${T(fc.avgUnit)} = <b>${T(fc.planned)}</b> شهریه؛ با نرخ وصول ${pct(fc.collect)}: <b>${T(fc.cash)}</b> وصولی، سهم آموزشگاه ${T(fc.academy)} و نتیجه پس از هزینهٔ ${T(fc.expenses)}: <b class="${fc.result<0?'neg':''}">${T(fc.result)}</b>.</p><ul class="cc-assume"><li>نرخ تمدید ${pct(fc.renewRate)} همان نرخ ${ml(m.prevKey(k))} → ${ml(k)} است.</li><li>ثبت‌نام جدید حساب نشده است.</li><li>قیمت جلسه = میانگین کلاس‌های فعال این ماه؛ تعداد جلسه از تقویم ماه بعد.</li><li>هزینه برابر هزینهٔ ثبت‌شدهٔ همین ماه است.</li></ul>`:'<p class="ov-empty">برای پیش‌بینی، داده‌های دو ماه کامل و تقویم ماه بعد لازم است.</p>'}</div></div>
 <details class="cc-more"><summary>بدهی اساتید (سهم جلسه‌های برگزارشده در برابر تسویه‌ها)</summary><table class="cc-fin">${m.liabilities.map(l=>line('استاد '+safe(l.name),`${T(l.open)} <small>محاسبه‌شده ${T(l.earned)} · تسویه ${T(l.paid)}</small>`)).join('')}</table></details>
 ${typeof dashboardFinanceChart==='function'?`<details class="cc-more"><summary>نمودار ماهانهٔ درآمد و هزینه</summary>${moneyAll?dashboardFinanceChart():`<p>ارقام مخفی هستند. ${allEye()}</p>`}</details>`:''}
 ${typeof teacherAllocationPanel==='function'?`<details class="cc-more"><summary>تخصیص ۶۰٪ اساتید از کل دریافتی</summary>${moneyAll?teacherAllocationPanel():`<p>ارقام مخفی هستند. ${allEye()}</p>`}</details>`:''}`;
}
function tabSchedule(m){
 const hours=m.heat.map(c=>c.hour);if(!hours.length)return '<p class="ov-empty">برای کلاس‌های فعال روز و ساعت ثابت ثبت نشده است.</p>';
 const lo=Math.min(...hours),hi=Math.max(...hours),max=Math.max(...m.heat.map(c=>c.minutes)),cell=(d,h)=>m.heat.find(c=>c.weekday===d&&c.hour===h);
 const sel=S.heat&&cell(S.heat[0],S.heat[1]);
 const subjects=[...new Set(m.weekly.map(w=>w.subject))].sort();const sub=S.scenario.subject&&subjects.includes(S.scenario.subject)?S.scenario.subject:m.performance('subject',m.current)[0]?.key||subjects[0];
 const cur=m.fig(m.current).rows.filter(r=>r.subject===sub&&!r.archived),unit=cur.length?cur.reduce((a,r)=>a+r.unit,0)/cur.length:null,sess=cur.length?cur.reduce((a,r)=>a+r.dates.length,0)/cur.length:null,n=S.scenario.n;
 const demand=m.pendingEnrolments.filter(e=>e.courses.some(c=>c.subject===sub)).length;
 return `<p class="cc-note">دقیقه‌های تدریس رزروشده در هفته، بر اساس روز و ساعت ثابت کلاس‌های فعال. روی هر خانه بزنید تا کلاس‌هایش را ببینید.</p>
 <div class="cc-heat" style="--cols:${hi-lo+1}"><span></span>${Array.from({length:hi-lo+1},(_,i)=>`<span class="cc-h">${fa(lo+i)}</span>`).join('')}
 ${WEEK.map(d=>`<span class="cc-d">${dayName(d)}</span>${Array.from({length:hi-lo+1},(_,i)=>{const c=cell(d,lo+i),v=c?c.minutes/max:0;return `<button class="cc-cell${S.heat&&S.heat[0]===d&&S.heat[1]===lo+i?' on':''}" style="--v:${v.toFixed(2)}" title="${dayName(d)} ساعت ${fa(lo+i)}: ${c?fa(c.minutes)+' دقیقه · '+fa(c.classes.length)+' کلاس':'بدون کلاس'}" ${c?`onclick="hzCC.heat(${d},${lo+i})"`:'disabled'}>${c?fa(c.classes.length):''}</button>`}).join('')}`).join('')}</div>
 ${sel?`<div class="cc-box"><b>${dayName(sel.weekday)} ساعت ${fa(sel.hour)}</b>: ${sel.classes.map(w=>`${nameOf(w.student)} (${safe(w.subject)} · استاد ${safe(m.teacherName(w.teacher))} · ${fd(w.start)})`).join('، ')}</div>`:''}
 <div class="cc-grid2"><div><h3 class="cc-sub">فاصله‌های خالی بین دو کلاس تأییدشدهٔ یک استاد</h3><p class="cc-note">فقط فاصلهٔ بین کلاس‌های ثبت‌شده؛ ساعت حضور استاد و ظرفیت اتاق ثبت نشده، پس قبل از پیشنهاد به هنرجو با استاد هماهنگ کنید.</p>
 ${m.gaps.length?`<ul class="cc-list">${m.gaps.slice(0,12).map(g=>`<li><b>استاد ${safe(m.teacherName(g.teacher))}</b> · ${dayName(g.weekday)} ${fd(g.from)} تا ${fd(g.to)} · ${fa(g.minutes)} دقیقه (جای ${fa(g.fits)} کلاس)</li>`).join('')}</ul>`:'<p class="ov-empty">فاصلهٔ ۲۰ دقیقه‌ای یا بیشتر بین کلاس‌ها نیست.</p>'}</div>
 <div class="cc-box"><h3 class="cc-sub">سناریو: کلاس هفتگی اضافه</h3><label>رشته <select onchange="hzCC.scenario(this.value,null)">${subjects.map(s=>`<option ${s===sub?'selected':''}>${safe(s)}</option>`).join('')}</select></label>
 <label>تعداد کلاس هفتگی: <b>${fa(n)}</b> <input type="range" min="1" max="5" value="${n}" oninput="hzCC.scenario(null,this.value)"></label>
 ${unit?`<p>${fa(n)} کلاس × ${fa(Math.round(sess*10)/10)} جلسه در ماه × ${T(unit)} = <b>${T(Math.round(n*sess*unit))}</b> شهریهٔ ماهانه؛ سهم آموزشگاه (۴۰٪) <b>${T(Math.round(n*sess*unit*0.4))}</b>.</p><ul class="cc-assume"><li>قیمت و تعداد جلسه = میانگین ${fa(cur.length)} کلاس ${safe(sub)} در ${ml(m.current)}.</li><li>فرض بر وصول کامل است؛ هزینهٔ اضافه حساب نشده.</li><li>شاهد تقاضا: ${fa(demand)} ثبت‌نام منتظر برای این رشته.</li></ul>`:'<p class="ov-empty">برای این رشته در ماه جاری شهریهٔ ثبت‌شده‌ای نیست.</p>'}</div></div>`;
}
function tabPerformance(m){
 const k=m.current,list=m.performance(S.perfBy,k),total=list.reduce((a,x)=>a+x.planned,0);
 const top=list[0],dep=S.perfBy==='teacher'&&top&&top.share>=0.3;
 const spark=x=>{const mx=Math.max(1,...x.trend.map(t=>t.planned));return `<span class="cc-spark" title="${x.trend.map(t=>ml(t.month)+': '+T(t.planned)).join(' · ')}">${x.trend.map(t=>`<i style="height:${Math.max(6,t.planned/mx*100)}%"></i>`).join('')}</span>`};
 return `<div class="ov-seg" role="tablist"><button class="${S.perfBy==='subject'?'on':''}" onclick="hzCC.perf('subject')">رشته‌ها</button><button class="${S.perfBy==='teacher'?'on':''}" onclick="hzCC.perf('teacher')">اساتید</button></div>
 ${dep?`<div class="cc-alert"><b>وابستگی: ${pct(top.share)} شهریهٔ ${ml(k)} به استاد ${safe(top.name)}.</b> اگر این استاد چند هفته نتواند تدریس کند، ${T(top.planned)} در ماه متوقف می‌شود. پیشنهاد: برای رشته‌های او استاد جایگزین مشخص کنید و ثبت‌نام‌های جدید همین رشته‌ها را بین اساتید تقسیم کنید.</div>`:''}
 <div class="cc-table"><table><thead><tr><th>${S.perfBy==='teacher'?'استاد':'رشته'}</th><th>کلاس / هنرجو</th><th>جدید / تمدید</th><th>شهریه</th><th>وصول</th><th>سهم آموزشگاه</th><th>دقیقه در هفته</th><th>حضور</th><th>روند ۳ ماه</th></tr></thead><tbody>
 ${list.map(x=>`<tr><td><b>${safe(x.name)}</b>${x.small?'<small>نمونهٔ کوچک؛ با احتیاط</small>':''}</td><td>${fa(x.classes)} / ${fa(x.learners)}</td><td>${fa(x.newClasses)} / ${fa(x.renewed)}</td><td>${T(x.planned)}<small>${pct(x.share)} کل${x.change!=null?` · <span class="${x.change>=0?'up':'down'}">${x.change>=0?'▲':'▼'} ${pct(Math.abs(x.change))}</span>`:''}</small></td><td class="${x.planned&&x.collected/x.planned<0.7?'warn':''}">${pct(x.planned?x.collected/x.planned:null)}<small>معوق ${short(x.overdue)}</small></td><td>${T(x.academy)}</td><td>${fa(x.minutes)}</td><td>${pct(x.attendance)}<small>${fa(x.held)} برگزار · ${fa(x.absent)} غیبت${x.cancelled?' · '+fa(x.cancelled)+' لغو':''}</small></td><td>${spark(x)}</td></tr>`).join('')}
 </tbody><tfoot><tr><td>جمع</td><td colspan="2"></td><td>${T(total)}</td><td colspan="5"></td></tr></tfoot></table></div>
 <p class="cc-note">«حضور» = جلسه‌های برگزارشده ÷ (برگزارشده + غیبت هنرجو) در ${ml(k)}. «وصول» زیر ۷۰٪ برجسته شده است. گروه‌های کمتر از ۳ کلاس برای مقایسه کم‌نمونه‌اند.</p>`;
}
function review(m){
 const k=m.current,f=m.fig(k),p=m.fig(m.prevKey(k)),b=m.bridge(k),acts=actions(m);
 const open=true; // the review covers the current month, which by definition has not ended
 const cmp=[['شهریهٔ برنامه‌ریزی‌شده',f.planned,p.planned,true,'money'],['کلاس‌ها',f.classes,p.classes,true],['هنرجویان یکتا',f.learners,p.learners,true],...(open?[]:[['نرخ وصول',f.collectionRate,p.collectionRate,true,'pct'],['هزینه‌ها',f.expenses,p.expenses,false,'money']]),['تخفیف‌ها',f.discount,p.discount,false,'money']].filter(x=>x[1]!=null&&x[2]!=null&&x[1]!==x[2]);
 const fmt=(v,t)=>t==='pct'?pct(v):t==='money'?T(v):fa(v);
 const better=cmp.filter(x=>(x[1]>x[2])===x[3]),worse=cmp.filter(x=>(x[1]>x[2])!==x[3]);
 const why=[b.newCount&&`${fa(b.newCount)} کلاس جدید (${T(b.newClasses)})`,b.endedCount&&`${fa(b.endedCount)} کلاس بدون ادامه (${T(-b.ended)})`,b.sessions&&`تفاوت تعداد جلسه‌ها (${T(b.sessions)})`,b.price&&`تغییر قیمت (${T(b.price)})`,b.discount&&`تغییر تخفیف (${T(b.discount)})`].filter(Boolean);
 return `<div class="cc-review" id="cc-report"><div class="cc-report-head"><h3>گزارش مدیریتی ${ml(k)}</h3><span>آوای هزاردستان · ${showDay(m.today)}</span></div>
 ${open?`<p class="cc-alert">${ml(k)} هنوز تمام نشده است؛ نرخ وصول و هزینه‌ها تا پایان ماه قطعی نیستند و در مقایسه نیامده‌اند. ارقام زیر وضعیت تا امروز است.</p>`:''}<div class="cc-grid2"><div><h4>بهتر شد</h4>${better.length?`<ul class="cc-list">${better.map(x=>`<li>${x[0]}: ${fmt(x[2],x[4])} ← <b class="up">${fmt(x[1],x[4])}</b></li>`).join('')}</ul>`:'<p class="ov-empty">—</p>'}</div>
 <div><h4>بدتر شد</h4>${worse.length?`<ul class="cc-list">${worse.map(x=>`<li>${x[0]}: ${fmt(x[2],x[4])} ← <b class="down">${fmt(x[1],x[4])}</b></li>`).join('')}</ul>`:'<p class="ov-empty">—</p>'}</div></div>
 <h4>چرا شهریه تغییر کرد</h4><p>${why.length?why.join('؛ ')+'.':'تغییری ثبت نشده است.'}</p>
 <h4>ارقام مالی ${ml(k)}</h4><p>برنامه‌ریزی‌شده ${T(f.planned)} · وصول‌شده ${T(f.collected)} (${pct(f.collectionRate)}) · معوق ${T(f.overdue)} · سهم اساتید ${T(f.teacherShare)} · سهم آموزشگاه ${T(f.academyCash)} · حقوق منشی ${f.expenseDetail.secretaryCount?T(f.expenseDetail.secretary):'ثبت نشده'} · سایر هزینه‌ها ${T(f.expenseDetail.other)} · کل هزینه‌ها ${T(f.expenses)} · سود خالص <b>${T(f.cashResult)}</b></p>
 <h4>نیازمند توجه فوری</h4><p>${acts[0]?safe(acts[0].title)+' — '+acts[0].next:'موردی نیست.'}</p>
 <h4>سه اقدام پیشنهادی برای ماه بعد</h4><ol>${acts.slice(0,3).map(a=>`<li><b>${safe(a.title)}</b>: ${a.next}</li>`).join('')||'<li>موردی نیست.</li>'}</ol>
 <p class="cc-note">همهٔ ارقام از سوابق ثبت‌شده در پرتال محاسبه شده‌اند. ${m.issues.length?fa(m.issues.length)+' هشدار کیفیت داده در بخش «کیفیت داده» آمده است.':''}</p></div>
 <button class="primary" onclick="hzCC.print()">چاپ گزارش</button>`;
}
function tabQuality(m){
 return m.issues.length?`<ul class="cc-issues">${m.issues.map(i=>`<li class="q-${i.kind}"><b>${pretty(i.text)}</b>${i.items.length?`<small>${fa(i.items.length)} مورد</small>`:''}</li>`).join('')}</ul><p class="cc-note">پشتیبانی‌نشده با دادهٔ فعلی: بازپرداخت (جدولی برای آن نیست)، زمان دقیق وصول علامت‌های دستی، ساعت حضور اساتید و ظرفیت اتاق‌ها.</p>`:'<p class="ov-empty">مشکلی در داده‌ها دیده نشد.</p>';
}

// ---------------------------------------------------------------- charts (SVG, drawn from the same model; no library)
const C={now:'#783649',prev:'#647f9a',ok:'#307263',late:'#b67c40',soon:'#dce1e6',grid:'#edf0f3',ink:'#232a33',ink2:'#626c78'};
const niceMax=v=>{if(v<=0)return 1;const p=Math.pow(10,Math.floor(Math.log10(v))),f=v/p;return ([1,1.2,1.5,2,2.5,3,4,5,6,8,10].find(x=>f<=x+1e-9))*p};
function trendChart(m){
 const k=m.current,pk=m.prevKey(k),a=m.daily(k),b=m.daily(pk);if(!a)return '';
 const key=S.trend==='planned'?'cumPlanned':'cumPaid',A=a.points,B=b?b.points:[],n=Math.max(A.length,B.length,2);
 const W=640,H=230,L=14,R=70,TP=16,Bm=30,pw=W-L-R,ph=H-TP-Bm,x=i=>W-R-(i-1)/(n-1)*pw;
 const shown=A.filter(p=>!p.future),max=niceMax(Math.max(1,...A.map(p=>p[key]),...B.map(p=>p[key]))),y=v=>TP+ph-v/max*ph;
 const path=pts=>pts.map((p,j)=>`${j?'L':'M'}${x(p.i).toFixed(1)},${y(p[key]).toFixed(1)}`).join('');
 const grid=[0,.5,1].map(f=>`<line x1="${L}" x2="${W-R}" y1="${y(max*f)}" y2="${y(max*f)}" stroke="${C.grid}"/><text x="${W-R+8}" y="${y(max*f)+4}" class="cc-ax">${short(max*f)}</text>`).join('');
 const ticks=[1,8,15,22,29].filter(i=>i<=n).map(i=>`<text x="${x(i)}" y="${H-10}" text-anchor="middle" class="cc-ax">روز ${fa(i)}</text>`).join('');
 const todayI=shown.length,lastA=shown[shown.length-1],lastB=B[Math.min(B.length,todayI)-1];
 const delta=lastA&&lastB&&lastB[key]?(lastA[key]-lastB[key])/lastB[key]:null;
 const label=(p,txt,col,dy)=>p?`<text x="${x(p.i)-8}" y="${y(p[key])+dy}" text-anchor="end" class="cc-end" fill="${C.ink}"><tspan fill="${col}">●</tspan> ${txt}</text>`:'';
 const data=JSON.stringify({n,now:A.map(p=>p.future?null:p[key]),prev:B.map(p=>p[key]),days:A.map(p=>p.day)});
 return `<section class="ov-card cc-chart cc-trend"><div class="ov-card-head"><div><span class="ov-eyebrow">این ماه در برابر ماه قبل</span><h2>روند شهریه در ${ml(k)}</h2></div>
  <div class="ov-seg" role="tablist"><button class="${S.trend!=='planned'?'on':''}" onclick="hzCC.trend('paid')">پرداخت‌شده</button><button class="${S.trend==='planned'?'on':''}" onclick="hzCC.trend('planned')">برنامه‌ریزی‌شده</button></div></div>
  <div class="cc-trend-sum"><b>${T(lastA?lastA[key]:0)}</b> تا روز ${fa(todayI)}${delta!=null?` <span class="cc-delta ${delta>=0?'up':'down'}">${delta>=0?'▲':'▼'} ${pct(Math.abs(delta))}</span> نسبت به همین روز ${ml(pk)} (${T(lastB[key])})`:''}</div>
  <div class="cc-legend"><span><i style="background:${C.now}"></i>${ml(k)}</span><span><i style="background:${C.prev}"></i>${ml(pk)}</span></div>
  <div class="cc-svgwrap"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="نمودار تجمعی شهریه ${ml(k)} و ${ml(pk)}" data-series='${data}'>
  ${grid}${ticks}
  ${todayI?`<line x1="${x(todayI)}" x2="${x(todayI)}" y1="${TP}" y2="${TP+ph}" stroke="${C.ink2}" stroke-dasharray="3 4" opacity=".5"/><text x="${x(todayI)}" y="${TP-4}" text-anchor="middle" class="cc-ax">امروز</text>`:''}
  ${B.length?`<path d="${path(B)}" pathLength="1" class="cc-line" stroke="${C.prev}"/>`:''}
  ${shown.length?`<path d="${path(shown)}" pathLength="1" class="cc-line" stroke="${C.now}"/><circle cx="${x(lastA.i)}" cy="${y(lastA[key])}" r="4.5" fill="${C.now}" stroke="#fff" stroke-width="2" class="cc-dot"/>`:''}
  ${label(B[B.length-1],ml(pk),C.prev,-8)}
  <g class="cc-hover" style="display:none"><line y1="${TP}" y2="${TP+ph}" stroke="${C.ink2}"/><circle r="4.5" fill="${C.prev}" stroke="#fff" stroke-width="2" class="h-prev"/><circle r="4.5" fill="${C.now}" stroke="#fff" stroke-width="2" class="h-now"/></g>
  <rect x="${L}" y="${TP}" width="${pw}" height="${ph}" fill="transparent" onmousemove="hzCC.hover(event,this)" ontouchmove="hzCC.hover(event,this)" onmouseleave="hzCC.hoverEnd(this)" data-geo="${[W,L,R,TP,ph,max].join(',')}"/>
  </svg><div class="cc-tip" hidden></div></div>
  <p class="cc-note">تجمعی بر اساس تاریخ جلسه‌ها؛ تاریخ دقیق پرداخت در پرتال ثبت نمی‌شود. ${key==='cumPaid'?'خط این ماه تا امروز است.':'شهریهٔ برنامه‌ریزی‌شده تا روز آخر ماه ادامه دارد؛ خط این ماه فقط تا امروز کشیده شده است.'}</p>
  <details class="cc-more"><summary>جدول داده‌ها</summary><table class="cc-fin"><thead><tr><th>روز</th><th>${ml(k)}</th><th>${ml(pk)}</th></tr></thead><tbody>${[1,5,10,15,20,25,n].filter((v,i,s)=>v<=n&&s.indexOf(v)===i).map(i=>`<tr><td>روز ${fa(i)}</td><td>${A[i-1]&&!A[i-1].future?T(A[i-1][key]):'—'}</td><td>${B[i-1]?T(B[i-1][key]):'—'}</td></tr>`).join('')}</tbody></table></details></section>`;
}
function progressChart(m){
 const k=m.current,f=m.fig(k),p=m.fig(m.prevKey(k)),d=m.daily(k);if(!d)return '';
 const tot=Math.max(1,f.planned),seg=[[f.collected,C.ok,'وصول‌شده'],[f.overdue,C.late,'معوق'],[f.upcoming,C.soon,'سررسید آینده']];
 const r=54,c=2*Math.PI*r;let off=0;
 const arcs=seg.map(([v,col])=>{const len=v/tot*c,gap=len>4?2:0,s=`<circle r="${r}" cx="70" cy="70" fill="none" stroke="${col}" stroke-width="14" stroke-dasharray="${Math.max(0,len-gap)} ${c}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)" class="cc-arc"/>`;off+=len;return s}).join('');
 const elapsed=d.points.filter(x=>!x.future).length,days=d.points.length;
 const held=d.points.reduce((a,x)=>a+x.held,0),due=m.rows.filter(r=>r.month===k&&!r.draft).reduce((a,r)=>a+r.slots.filter(s=>s.day<=m.today).length,0);
 const bar=(label,v,max,col,foot)=>`<div class="cc-pbar"><div class="cc-pbar-head"><span>${label}</span><b>${pct(max?v/max:0)}</b></div><div class="cc-track"><i style="--w:${max?Math.min(100,v/max*100):0}%;background:${col}"></i></div><small>${foot}</small></div>`;
 return `<section class="ov-card cc-chart cc-progress"><div class="ov-card-head"><div><span class="ov-eyebrow">پیشرفت ${ml(k)}</span><h2>وصول شهریه</h2></div></div>
 <div class="cc-ring"><svg viewBox="0 0 140 140" role="img" aria-label="${pct(f.collectionRate)} از شهریهٔ ${ml(k)} وصول شده"><circle r="${r}" cx="70" cy="70" fill="none" stroke="#f3efed" stroke-width="14"/>${arcs}
  <text x="70" y="70" text-anchor="middle" class="cc-ring-big">${pct(f.collectionRate)}</text><text x="70" y="90" text-anchor="middle" class="cc-ax">وصول شده</text></svg>
  <ul class="cc-keys">${seg.map(([v,col,l])=>`<li><i style="background:${col}"></i>${l}<b>${short(v)}</b></li>`).join('')}<li class="cc-keys-prev">${ml(m.prevKey(k))}: ${pct(p.collectionRate)} وصول</li></ul></div>
 ${bar('زمان سپری‌شده از ماه',elapsed,days,C.ink2,`روز ${fa(elapsed)} از ${fa(days)}`)}
 ${bar('وصول از کل شهریهٔ ماه',f.collected,f.planned,C.ok,`${short(f.collected)} از ${short(f.planned)} تومان`)}
 ${bar('حضور ثبت‌شده برای جلسه‌های گذشته',held,due,C.now,`${fa(held)} جلسهٔ برگزارشده از ${fa(due)} جلسهٔ گذشته`)}
 </section>`;
}
function compareChart(m){
 const k=m.current,pk=m.prevKey(k),f=m.fig(k),p=m.fig(pk),dk=m.daily(k),dp=m.daily(pk);
 const day=dk?dk.points.filter(x=>!x.future).length:0,at=(d,key)=>{if(!d||!day)return 0;const pts=d.points.slice(0,day);return key==='held'?pts.reduce((a,x)=>a+x.held,0):(pts[pts.length-1]?.[key]||0)};
 const paidA=at(dk,'cumPaid'),paidB=at(dp,'cumPaid');
 const rows=[['شهریهٔ برنامه‌ریزی‌شده',f.planned,p.planned,true,'کل ماه'],['شهریهٔ جلسه‌های پرداخت‌شده',paidA,paidB,true,`تا روز ${fa(day)} هر دو ماه`],['سهم آموزشگاه (۴۰٪)',Math.round(paidA*.4),Math.round(paidB*.4),true,`تا روز ${fa(day)} هر دو ماه`],['هزینه‌ها',f.expenses,p.expenses,false,'ثبت‌شده در ماه']];
 const max=niceMax(Math.max(1,...rows.flatMap(r=>[r[1],r[2]])));
 const chip=(a,b,goodUp)=>{if(!b)return '';const d=(a-b)/b,good=(d>=0)===goodUp;return `<span class="cc-delta ${good?'up':'down'}">${d>=0?'▲':'▼'} ${pct(Math.abs(d))}</span>`};
 const bars=rows.map(([l,a,b,g,note])=>`<div class="cc-cmp"><div class="cc-cmp-head"><span>${l}${note?`<small>${note}</small>`:''}</span>${chip(a,b,g)}</div>
  <div class="cc-hbar" data-tip="${ml(pk)}: ${T(b)}"><i style="--w:${b/max*100}%;background:${C.prev}"></i><em>${short(b)}</em></div>
  <div class="cc-hbar" data-tip="${ml(k)}: ${T(a)}"><i style="--w:${a/max*100}%;background:${C.now}"></i><em>${short(a)}</em></div></div>`).join('');
 const counts=[['کلاس',f.classes,p.classes,'کل ماه'],['هنرجوی یکتا',f.learners,p.learners,'کل ماه'],['جلسهٔ برگزارشده',at(dk,'held'),at(dp,'held'),`تا روز ${fa(day)}`]];
 return `<section class="ov-card cc-chart"><div class="ov-card-head"><div><span class="ov-eyebrow">مقایسه</span><h2>${ml(k)} در برابر ${ml(pk)}</h2></div></div>
 <div class="cc-legend"><span><i style="background:${C.prev}"></i>${ml(pk)}</span><span><i style="background:${C.now}"></i>${ml(k)}</span></div>${bars}
 <div class="cc-counts">${counts.map(([l,a,b,n])=>`<div><small>${l} · ${n}</small><b>${fa(a)}</b><span>${ml(pk)}: ${fa(b)} ${chip(a,b,true)}</span></div>`).join('')}</div>
 <p class="cc-note">برای مقایسهٔ منصفانه، پرداخت‌ها و جلسه‌ها در هر دو ماه تا همان روز از ماه شمرده شده‌اند (بر اساس تاریخ جلسه).</p></section>`;
}
function subjectChart(m){
 const k=m.current,pk=m.prevKey(k),now=m.performance('subject',k),prev=new Map(m.performance('subject',pk).map(x=>[x.key,x.planned]));
 const list=now.slice(0,6),max=niceMax(Math.max(1,...list.flatMap(x=>[x.planned,prev.get(x.key)||0])));
 return `<section class="ov-card cc-chart"><div class="ov-card-head"><div><span class="ov-eyebrow">کدام رشته بیشتر درآمد دارد؟</span><h2>شهریهٔ رشته‌ها</h2></div><button class="cc-link" onclick="hzCC.tab('perf')">همهٔ رشته‌ها ←</button></div>
 <div class="cc-legend"><span><i style="background:${C.prev}"></i>${ml(pk)}</span><span><i style="background:${C.now}"></i>${ml(k)}</span></div>
 ${list.map(x=>{const b=prev.get(x.key)||0;return `<div class="cc-cmp cc-sub-row"><div class="cc-cmp-head"><span>${safe(x.name)}${x.small?'<small>نمونهٔ کوچک</small>':''}</span><small>${fa(x.classes)} کلاس · ${pct(x.share)}</small></div>
  <div class="cc-hbar" data-tip="${safe(x.name)} · ${ml(pk)}: ${T(b)}"><i style="--w:${b/max*100}%;background:${C.prev}"></i><em>${short(b)}</em></div>
  <div class="cc-hbar" data-tip="${safe(x.name)} · ${ml(k)}: ${T(x.planned)}"><i style="--w:${x.planned/max*100}%;background:${C.now}"></i><em>${short(x.planned)}</em></div></div>`}).join('')}</section>`;
}

function financeSummary(m){
 const k=S.month||m.current,f=m.fig(k),d=f.expenseDetail;
 const choices=m.months.filter(x=>x<=m.current||x===k);
 const total=f.collected,share=total?Math.max(0,Math.min(100,f.academyCash/total*100)):0,teacher=total?100-share:0;
 const spendRatio=f.academyCash>0?Math.max(0,Math.min(100,f.expenses/f.academyCash*100)):f.expenses>0?100:0;
 const overspend=Math.max(0,-f.cashResult);
 const icon=(kind)=>({gross:'<path d="M4 7h16v11H4zM8 7V5h8v2M8 13h8"/>',academy:'<path d="M4 19h16M6 19V8l6-4 6 4v11M10 19v-5h4v5"/>',teacher:'<circle cx="12" cy="7" r="3"/><path d="M5 19v-2a7 7 0 0 1 14 0v2"/>',salary:'<path d="M5 5h14v14H5zM8 9h8M8 13h8M8 16h4"/>',expense:'<path d="M5 5h14v14H5zM9 9h6M9 13h6M9 17h4"/>'}[kind]||'');
 const tile=(kind,label,n,isMissing=false)=>`<article class="cc-money-tile cc-metric-${kind}"><span class="cc-metric-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icon(kind)}</svg></span><div><span>${label}</span><strong>${isMissing?'<b class="cc-unrecorded">ثبت نشده</b>':moneyValue(n,kind,label)}</strong></div></article>`;
 const donut=`<svg class="cc-fin-donut" viewBox="0 0 140 140" role="img" aria-label="توزیع شهریه: سهم استاد ${T(f.teacherShare)}، سهم آموزشگاه ${T(f.academyCash)}"><circle cx="70" cy="70" r="53" fill="none" stroke="#e8eaed" stroke-width="16"/>${total>0?`<circle cx="70" cy="70" r="53" fill="none" pathLength="100" stroke="#7a8492" stroke-width="16" stroke-dasharray="${teacher} ${100-teacher}" transform="rotate(-90 70 70)"/><circle cx="70" cy="70" r="53" fill="none" pathLength="100" stroke="#783649" stroke-width="16" stroke-dasharray="${share} ${100-share}" stroke-dashoffset="${-teacher}" transform="rotate(-90 70 70)"/>`:''}<text x="70" y="66" text-anchor="middle" class="cc-donut-value">${total>0?pct(share/100):'—'}</text><text x="70" y="83" text-anchor="middle" class="cc-donut-caption">سهم آموزشگاه</text></svg>`;
 return `<section class="ov-card cc-money" aria-label="خلاصه مالی مدیریت">
  <div class="cc-money-head"><div><h2>خلاصه مالی</h2><p>${k===m.current?'تا امروز':'ماه انتخاب‌شده'} · ${ml(k)}</p></div>
  <div class="cc-money-controls">${allEye()}<label class="cc-month-select"><span class="cc-sr">ماه گزارش</span><select aria-label="ماه خلاصه مالی" onchange="hzCC.month(this.value)">${choices.map(x=>`<option value="${x}" ${x===k?'selected':''}>${ml(x)}</option>`).join('')}</select></label></div></div>
  <article class="cc-money-tile cc-profit ${f.cashResult<0?'is-loss':''}">
    <div><span class="cc-profit-label">سود خالص آموزشگاه</span><strong>${moneyValue(f.cashResult,'profit','سود خالص')}</strong><small class="cc-profit-unit">از درآمد وصول‌شده، پس از هزینه‌های ثبت‌شده</small></div>
    <span class="cc-profit-status">${!d.secretaryCount?'حقوق منشی ثبت نشده':f.cashResult<0?'کسری هزینه':'نتیجه ثبت‌شده'}</span>
  </article>
  <div class="cc-money-visual">
    <div class="cc-fin-flow"><div class="cc-flow-heading"><span>کل شهریهٔ وصول‌شده</span><b>${moneyValue(total,'collected','کل شهریه وصول‌شده')}</b></div>
      <div class="cc-flow-chart">${donut}<div class="cc-flow-legend">
      ${tile('teacher','هزینه اساتید · سهم ۶۰٪',f.teacherShare)}
      ${tile('academy','سهم آموزشگاه · ۴۰٪',f.academyCash)}
      </div></div>
      <div class="cc-spend-heading"><span>مصرف سهم آموزشگاه</span><b>${moneyValue(f.expenses,'expenses','کل هزینه‌ها')}</b></div>
      <div class="cc-spend-track" role="img" aria-label="هزینه‌های ثبت‌شده ${T(f.expenses)}، مانده ${T(f.cashResult)}"><i class="cc-spend-fill" style="width:${spendRatio}%"></i><i class="cc-remaining-fill" style="width:${100-spendRatio}%"></i></div>
      <div class="cc-spend-legend"><span><i></i>هزینه‌ها</span><span><i></i>مانده</span>${overspend?`<strong>کسری: ${moneyValue(overspend,'deficit','کسری')}</strong>`:''}</div>
    </div>
    <div class="cc-money-breakdown"><div class="cc-flow-heading"><span>درآمد و هزینه</span><small>تومان</small></div>
      ${tile('gross','تسویه ثبت‌شدهٔ اساتید',f.teacherSettled)}
      ${tile('salary','حقوق منشی',d.secretary,!d.secretaryCount)}
      ${tile('expense','سایر هزینه‌های آموزشگاه',d.other)}
      <div class="cc-expense-total"><span>کل هزینه‌های ثبت‌شده</span><b>${moneyValue(f.expenses,'expenses','کل هزینه‌ها')}</b></div>
    </div>
  </div>
  <div class="cc-fin-actions"><button class="cc-fin-detail" onclick="hzCC.financeDetails()">جزئیات مالی</button><button onclick="newExpense()">ثبت هزینه</button><button onclick="go('teachers')">تسویه اساتید</button></div>
  <details class="cc-money-info"><summary>نحوه محاسبه و جزئیات تسویه</summary><div><p>سود خالص = سهم آموزشگاه (${T(f.academyCash)}) − هزینه‌های ثبت‌شده (${T(f.expenses)}). سهم استاد دوباره از سود کم نمی‌شود.</p><p>دستمزد ثبت‌شده جلسات: <b>${T(f.teacherEarned)}</b> · تسویه‌ها بر اساس تاریخ ثبت: <b>${T(f.teacherSettled)}</b>.</p><p>هزینهٔ ثبت‌نشده، از جمله حقوق منشی، در نتیجه منظور نمی‌شود.</p></div></details>
  </section>`;
}
function commandCenter(){
 const m=build(),acts=actions(m),cur=m.fig(m.current),prev=m.fig(m.prevKey(m.current));
 const P=Object.fromEntries(new Intl.DateTimeFormat('fa-IR-u-ca-persian',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Tehran'}).formatToParts(new Date(m.today+'T12:00:00Z')).map(x=>[x.type,x.value]));
 const t=m.todayRows,unpaid=t.filter(x=>!x.paid).length,marked=t.filter(x=>x.session&&x.session.status!=='scheduled').length;
 const learners=new Set(m.rows.filter(r=>r.month===m.current&&!r.draft&&!r.archived).map(r=>r.learner)).size;
 const shown=S.showAll?acts:acts.slice(0,3);
 const tabs=[['follow','پیگیری هنرجو',m.follow.length],['finance','مالی'],['schedule','برنامه و ظرفیت'],['perf','اساتید و رشته‌ها'],['review','مرور ماهانه'],['quality','کیفیت داده',m.issues.length]];
 const body={follow:tabFollow,finance:tabFinance,schedule:tabSchedule,perf:tabPerformance,review,quality:tabQuality}[S.tab](m);
 const anim=!S.animated;S.animated=true;
 return `<section class="ov cc${anim?' cc-anim':''}">
 <div class="ov-head" role="banner"><div><span class="ov-eyebrow">${safe(`${P.weekday} ${P.day} ${P.month} ${P.year}`)}</span><h1>مرکز مدیریت آموزشگاه</h1>${brief(m,acts)}</div>
  <div class="ov-actions"><button class="primary" onclick="newStudent()">+ هنرجوی جدید</button><button onclick="newPayment()">ثبت دریافت</button><button onclick="newExpense()">ثبت هزینه</button><button class="ov-offline" onclick="document.getElementById('hz-offline')?.click()" title="ثبت حضور و غیاب، پرداخت و هزینه بدون اینترنت">⇅ حالت آفلاین</button></div></div>
 ${financeSummary(m)}
 <div class="cc-ops-caption">وضعیت عملیاتی امروز · ${ml(m.current)}</div>
 <div class="ov-kpis cc-kpis cc-ops-kpis">
  ${kpi('معوق تا امروز',moneyValue(cur.overdue,'overdue','شهریه معوق',true),`سررسید آینده ${moneyValue(cur.upcoming,'upcoming','سررسید آینده',true)}`,'جلسه‌های گذشته یا امروز بدون پرداخت',cur.overdue?'warnk':'')}
  ${kpi('هنرجویان',fa(learners)+'<small>نفر</small>',`${fa(cur.classes)} کلاس · ماه قبل ${fa(prev.learners)} نفر`,'هنرجوی چندسازه یک نفر شمرده می‌شود')}
  ${kpi('امروز',fa(t.length)+'<small>کلاس</small>',`${unpaid?`<span class="down">${fa(unpaid)} بدون پرداخت</span> · `:''}حضور ${fa(marked)}/${fa(t.length)}`,'کلاس‌های منتشرشدهٔ امروز')}
 </div>
 <section class="ov-card cc-actions"><div class="ov-card-head"><div><span class="ov-eyebrow">اولویت‌های امروز</span><h2>چه کاری اول؟</h2></div><span class="ov-chip">${fa(acts.length)} مورد</span></div>
  ${acts.length?`<ol>${shown.map(actionCard).join('')}</ol>${acts.length>3?`<button class="cc-more-btn" onclick="hzCC.all()">${S.showAll?'فقط سه اولویت اول':'نمایش '+fa(acts.length-3)+' مورد دیگر'}</button>`:''}`:'<p class="ov-empty">کار فوری‌ای نیست.</p>'}</section>
 <div class="cc-charts cc-charts-top">${trendChart(m)}${progressChart(m)}</div>
 <div class="cc-charts">${compareChart(m)}${subjectChart(m)}</div>
 <section class="ov-card cc-tabs"><div class="cc-tabbar" role="tablist">${tabs.map(([id,l,n])=>`<button role="tab" aria-selected="${S.tab===id}" class="${S.tab===id?'on':''}" onclick="hzCC.tab('${id}')">${l}${n?` <span>${fa(n)}</span>`:''}</button>`).join('')}</div><div class="cc-tabbody">${body}</div></section>
 ${typeof attendancePanel==='function'?attendancePanel():''}
 </section>`;
}

document.addEventListener('mouseover',e=>{const t=e.target.closest?.('.cc [data-tip]');let tip=document.getElementById('cc-bartip');if(!t){if(tip)tip.hidden=true;return;}
 if(!tip){tip=document.createElement('div');tip.id='cc-bartip';tip.className='cc-tip cc-float';document.body.append(tip);}tip.textContent=t.dataset.tip;tip.hidden=false;const r=t.getBoundingClientRect();tip.style.top=(r.top+scrollY-34)+'px';tip.style.left=(r.left+scrollX+r.width/2-tip.offsetWidth/2)+'px';});
views.dashboard=function(){if(!admin){resetMoney();return legacyDashboard();}try{return commandCenter();}catch(e){console.error(e);resetMoney();return '<section class="ov-card"><p>بارگذاری داشبورد مدیریتی کامل نشد. دوباره تلاش کنید.</p><button onclick="render()">تلاش دوباره</button></section>';}};
// Clear any temporary display when leaving the dashboard or changing browser tabs.
const dashboardRoot=document.getElementById('content');
if(dashboardRoot&&typeof MutationObserver!=='undefined')new MutationObserver(()=>{if(!dashboardRoot.querySelector('.cc'))resetMoney();}).observe(dashboardRoot,{childList:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(moneyAll||moneyOverrides.size)){resetMoney();if(dashboardRoot?.querySelector('.cc'))render();}});
function copyText(text){if(navigator.clipboard?.writeText)return navigator.clipboard.writeText(text).then(()=>toast('پیام کپی شد؛ خودتان ارسال کنید.'),()=>fallback(text));fallback(text);}
function fallback(text){const a=document.createElement('textarea');a.value=text;document.body.append(a);a.select();try{document.execCommand('copy');toast('پیام کپی شد؛ خودتان ارسال کنید.');}catch{toast('کپی نشد؛ متن را دستی انتخاب کنید.');}a.remove();}
window.hzCC={
 moneyToggle(key,button){
  const matches=[...document.querySelectorAll('[data-cc-eye="'+key+'"]')],i=Math.max(0,matches.indexOf(button));
  if(key==='all'){const reveal=!anyMoney();resetMoney();moneyAll=reveal;}else moneyOverrides.set(key,!visibleMoney(key));
  const tip=document.getElementById('cc-bartip');if(tip)tip.hidden=true;
  render();const next=document.querySelectorAll('[data-cc-eye="'+key+'"]');(next[i]||next[0])?.focus({preventScroll:true});
 },
 trend(v){S.trend=v;render();},
 hover(e,rect){const svg=rect.ownerSVGElement,d=JSON.parse(svg.dataset.series),[W,L,R,TP,ph,max]=rect.dataset.geo.split(',').map(Number),box=svg.getBoundingClientRect(),pt=e.touches?e.touches[0]:e;
  const px=(pt.clientX-box.left)/box.width*W,pw=W-L-R,i=Math.max(1,Math.min(d.n,Math.round((W-R-px)/pw*(d.n-1))+1)),x=W-R-(i-1)/(d.n-1)*pw,y=v=>TP+ph-v/max*ph;
  const g=svg.querySelector('.cc-hover'),tip=svg.parentNode.querySelector('.cc-tip'),a=d.now[i-1],b=d.prev[i-1];g.style.display='';g.querySelector('line').setAttribute('x1',x);g.querySelector('line').setAttribute('x2',x);
  for(const [c,v] of [['.h-now',a],['.h-prev',b]]){const el=g.querySelector(c);if(v==null)el.style.display='none';else{el.style.display='';el.setAttribute('cx',x);el.setAttribute('cy',y(v));}}
  const k=hzCC.model().current;tip.hidden=false;tip.innerHTML=`<b>روز ${fa(i)}${d.days[i-1]?' · '+showDay(d.days[i-1]):''}</b><span><i style="background:${C.now}"></i>${ml(k)}: ${a==null?'—':T(a)}</span><span><i style="background:${C.prev}"></i>${ml(hzCC.model().prevKey(k))}: ${b==null?'—':T(b)}</span>`;
  const left=x/W*box.width;tip.style.left=Math.max(0,Math.min(box.width-tip.offsetWidth,left-tip.offsetWidth/2))+'px';},
 hoverEnd(rect){const svg=rect.ownerSVGElement;svg.querySelector('.cc-hover').style.display='none';svg.parentNode.querySelector('.cc-tip').hidden=true;},
 financeDetails(){S.tab='finance';render();requestAnimationFrame(()=>document.querySelector('.cc-tabs')?.scrollIntoView({behavior:'smooth',block:'start'}));},
 tab(t){S.tab=t;render();}, month(k){if(S.month!==k)resetMoney();S.month=k;S.breakEven=null;render();}, perf(b){S.perfBy=b;render();}, follow(k){S.followKind=k;render();},
 open(id){S.open=S.open===id?null:id;render();}, all(){S.showAll=!S.showAll;render();}, heat(d,h){S.heat=S.heat&&S.heat[0]===d&&S.heat[1]===h?null:[d,h];render();},
 scenario(sub,n){if(sub!=null)S.scenario.subject=sub;if(n!=null)S.scenario.n=Number(n);render();},
 breakEven(v){S.breakEven=Math.max(0,Number(v)||0);clearTimeout(S.t);S.t=setTimeout(()=>{const el=document.activeElement,pos=el?.selectionStart;render();const i=document.querySelector('.cc input[type=number]');if(i){i.focus();}},350);},
 record(id){if(typeof jumpToLearnerTuition==='function')jumpToLearnerTuition(id);else go('monthly');},
 attendance(day){if(day&&typeof attendanceDay!=='undefined'){attendanceDay=day;attendanceMode='day';}render();setTimeout(()=>document.querySelector('.daily-attendance')?.scrollIntoView({behavior:'smooth'}),50);},
 copy(actionId,i){const a=actions(model||build()).find(x=>x.id===actionId),x=a?.items[i];if(!x||!a.remind)return;const fn=REMIND[a.remind]||REMIND[x.kind];if(fn)copyText(fn(x));},
 print(){document.body.classList.add('cc-printing');window.print();setTimeout(()=>document.body.classList.remove('cc-printing'),500);},
 model:()=>model||build(), actions:()=>actions(model||build())
};
})();
