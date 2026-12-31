/* Manager command center (admin «نمای کلی»). Read-only: everything comes from AcademyAnalytics over the data the portal
   already loaded; buttons only navigate, open records, copy text or print. Nothing is sent or written. */
(function(){
'use strict';
if(typeof views==='undefined'||!views.dashboard||typeof AcademyAnalytics==='undefined')return;
const legacyDashboard=views.dashboard;
const S={tab:'follow',month:null,perfBy:'subject',followKind:'all',open:null,showAll:false,heat:null,scenario:{subject:null,n:2},breakEven:null};
const fa=n=>typeof money==='function'?money(Math.round(n)):Math.round(n).toLocaleString('fa-IR');
const T=n=>fa(n)+' تومان';
const safe=s=>typeof esc==='function'?esc(s):String(s??'');
const short=n=>{n=Math.round(n||0);const a=Math.abs(n),sign=n<0?'−':'';if(a>=1e9)return sign+fa(Math.round(a/1e8)/10)+' میلیارد';if(a>=1e6)return sign+fa(Math.round(a/1e5)/10)+' میلیون';if(a>=1e3)return sign+fa(Math.round(a/1e3))+' هزار';return sign+fa(a)};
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
 overdue:(x)=>`سلام. شهریهٔ جلسه‌های ${x.days.map(showDay).join('، ')} کلاس ${x.subject} (استاد ${x.teacherName}) برای ${x.name} هنوز پرداخت نشده است؛ مبلغ ${T(x.amount)}. لطفاً از طریق پرتال یا دفتر آموزشگاه پرداخت کنید. سپاس، آموزشگاه آوای هزاردستان`,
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
 const t=m.todayRows,unpaid=t.filter(x=>!x.paid).length,marked=t.filter(x=>x.session&&x.session.status!=='scheduled').length,cur=m.fig(m.current);
 const h=Number(new Intl.DateTimeFormat('en-US',{hour:'numeric',hour12:false,timeZone:'Asia/Tehran'}).format(new Date()));
 const hello=h<12?'صبح بخیر':h<17?'روز بخیر':'عصر بخیر';
 const parts=[t.length?`امروز ${fa(t.length)} کلاس دارید${unpaid?`؛ ${fa(unpaid)} کلاس هنوز شهریهٔ امروز را نپرداخته`:'؛ شهریهٔ همه پرداخت شده'}${marked?` و حضور ${fa(marked)} کلاس ثبت شده است`:''}.`:'امروز کلاسی در برنامه نیست.'];
 if(cur.overdue)parts.push(`${T(cur.overdue)} از شهریهٔ ${ml(m.current)} سررسید شده و وصول نشده است.`);
 const waiting=[m.pendingEnrolments.length&&fa(m.pendingEnrolments.length)+' ثبت‌نام',m.pendingReceipts.length&&fa(m.pendingReceipts.length)+' رسید'].filter(Boolean);
 if(waiting.length)parts.push(waiting.join(' و ')+' منتظر تأیید است.');
 if(m.unmarked.length)parts.push(`حضور ${fa(m.unmarked.length)} جلسهٔ گذشته ثبت نشده است.`);
 const quality=m.issues.filter(i=>['incomplete','not-ready','no-billing','draft'].includes(i.kind)).length;
 return `<p class="cc-brief"><b>${hello}.</b> ${parts.join(' ')}${quality?` <a onclick="hzCC.tab('quality')">${fa(quality)} هشدار کیفیت داده</a>`:''}</p>`;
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
 ${line('هزینه‌های ثبت‌شده',T(f.expenses))}
 ${line('نتیجهٔ نقدی آموزشگاه (واقعی)',T(f.cashResult),'۴۰٪ وصولی منهای هزینه‌ها',f.cashResult<0?'neg strong':'strong')}
 ${k===m.current?line('پیش‌بینی پایان ماه',T(Math.round(endCash*0.4)-f.expenses),`فرض: باقی‌ماندهٔ شهریه با نرخ وصول ${ml(m.prevKey(k))} (${pct(prevRate)}) وصول شود · پیش‌بینی است، نه وصول`,'forecast'):''}
 </table></div>
 <div><h3 class="cc-sub">چرا شهریه نسبت به ${ml(m.prevKey(k))} تغییر کرد؟</h3><table class="cc-fin">
 ${line(ml(m.prevKey(k)),T(b.from))}${line('کلاس‌های جدید',(b.newClasses>=0?'+':'')+T(b.newClasses),fa(b.newCount)+' کلاس')}${line('کلاس‌های ادامه‌نیافته',T(b.ended),fa(b.endedCount)+' کلاس')}${line('تعداد جلسه‌ها (هفتهٔ پنجم و …)',T(b.sessions))}${line('تغییر قیمت جلسه',T(b.price))}${line('تغییر تخفیف و اعتبار',T(b.discount))}${line(ml(k),T(b.to),'','strong')}
 </table>${mt?`<h3 class="cc-sub">تا امروز (${fa(mt.day)} روز اول ماه) در برابر همین بازه در ماه قبل</h3><table class="cc-fin">${line('شهریهٔ جلسه‌های گذشته',`${T(mt.now.plannedToDate)} <small>در برابر ${T(mt.before.plannedToDate)}</small>`)}${line('جلسه‌های برگزارشده',`${fa(mt.now.held)} <small>در برابر ${fa(mt.before.held)}</small>`)}${line('غیبت‌ها',`${fa(mt.now.absent)} <small>در برابر ${fa(mt.before.absent)}</small>`)}</table><p class="cc-note">زمان دقیق وصول ثبت نمی‌شود، پس مقایسهٔ «تا امروز» برای وصولی ممکن نیست.</p>`:''}</div></div>
 <div class="cc-grid2"><div class="cc-box"><h3 class="cc-sub">ماشین‌حساب سربه‌سر</h3><label>هزینهٔ ماهانه (تومان) <input type="number" min="0" step="100000" value="${be}" oninput="hzCC.breakEven(this.value)"></label>
 <p>برای پوشش این هزینه با سهم ۴۰٪، باید <b>${T(needCash)}</b> شهریه وصول شود${avgClass?`؛ یعنی حدود <b>${fa(Math.ceil(needCash/avgClass))}</b> کلاس با میانگین شهریهٔ ماهانهٔ ${T(avgClass)}`:''}. اکنون ${fa(f.classes)} کلاس و ${T(f.collected)} وصولی ${k===m.current?'تا امروز':''} دارید.</p></div>
 <div class="cc-box"><h3 class="cc-sub">پیش‌بینی محتاطانهٔ ${ml(fc.key)}</h3>${fc.available?`<p>${fa(fc.classes)} کلاس × ${fa(Math.round(fc.avgSessionsNext*10)/10)} جلسه × ${T(fc.avgUnit)} = <b>${T(fc.planned)}</b> شهریه؛ با نرخ وصول ${pct(fc.collect)}: <b>${T(fc.cash)}</b> وصولی، سهم آموزشگاه ${T(fc.academy)} و نتیجه پس از هزینهٔ ${T(fc.expenses)}: <b class="${fc.result<0?'neg':''}">${T(fc.result)}</b>.</p><ul class="cc-assume"><li>نرخ تمدید ${pct(fc.renewRate)} همان نرخ ${ml(m.prevKey(k))} → ${ml(k)} است.</li><li>ثبت‌نام جدید حساب نشده است.</li><li>قیمت جلسه = میانگین کلاس‌های فعال این ماه؛ تعداد جلسه از تقویم ماه بعد.</li><li>هزینه برابر هزینهٔ ثبت‌شدهٔ همین ماه است.</li></ul>`:'<p class="ov-empty">برای پیش‌بینی، داده‌های دو ماه کامل و تقویم ماه بعد لازم است.</p>'}</div></div>
 <details class="cc-more"><summary>بدهی اساتید (سهم جلسه‌های برگزارشده در برابر تسویه‌ها)</summary><table class="cc-fin">${m.liabilities.map(l=>line('استاد '+safe(l.name),`${T(l.open)} <small>محاسبه‌شده ${T(l.earned)} · تسویه ${T(l.paid)}</small>`)).join('')}</table></details>
 ${typeof dashboardFinanceChart==='function'?`<details class="cc-more"><summary>نمودار ماهانهٔ درآمد و هزینه</summary>${dashboardFinanceChart()}</details>`:''}
 ${typeof teacherAllocationPanel==='function'?`<details class="cc-more"><summary>تخصیص ۶۰٪ اساتید از کل دریافتی</summary>${teacherAllocationPanel()}</details>`:''}`;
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
 const cmp=[['شهریهٔ برنامه‌ریزی‌شده',f.planned,p.planned,true],['کلاس‌ها',f.classes,p.classes,true],['هنرجویان یکتا',f.learners,p.learners,true],...(open?[]:[['نرخ وصول',f.collectionRate,p.collectionRate,true,'pct'],['هزینه‌ها',f.expenses,p.expenses,false]]),['تخفیف‌ها',f.discount,p.discount,false]].filter(x=>x[1]!=null&&x[2]!=null&&x[1]!==x[2]);
 const fmt=(v,t)=>t==='pct'?pct(v):typeof v==='number'&&v>1000?T(v):fa(v);
 const better=cmp.filter(x=>(x[1]>x[2])===x[3]),worse=cmp.filter(x=>(x[1]>x[2])!==x[3]);
 const why=[b.newCount&&`${fa(b.newCount)} کلاس جدید (${T(b.newClasses)})`,b.endedCount&&`${fa(b.endedCount)} کلاس بدون ادامه (${T(-b.ended)})`,b.sessions&&`تفاوت تعداد جلسه‌ها (${T(b.sessions)})`,b.price&&`تغییر قیمت (${T(b.price)})`,b.discount&&`تغییر تخفیف (${T(b.discount)})`].filter(Boolean);
 return `<div class="cc-review" id="cc-report"><div class="cc-report-head"><h3>گزارش مدیریتی ${ml(k)}</h3><span>آوای هزاردستان · ${showDay(m.today)}</span></div>
 ${open?`<p class="cc-alert">${ml(k)} هنوز تمام نشده است؛ نرخ وصول و هزینه‌ها تا پایان ماه قطعی نیستند و در مقایسه نیامده‌اند. ارقام زیر وضعیت تا امروز است.</p>`:''}<div class="cc-grid2"><div><h4>بهتر شد</h4>${better.length?`<ul class="cc-list">${better.map(x=>`<li>${x[0]}: ${fmt(x[2],x[4])} ← <b class="up">${fmt(x[1],x[4])}</b></li>`).join('')}</ul>`:'<p class="ov-empty">—</p>'}</div>
 <div><h4>بدتر شد</h4>${worse.length?`<ul class="cc-list">${worse.map(x=>`<li>${x[0]}: ${fmt(x[2],x[4])} ← <b class="down">${fmt(x[1],x[4])}</b></li>`).join('')}</ul>`:'<p class="ov-empty">—</p>'}</div></div>
 <h4>چرا شهریه تغییر کرد</h4><p>${why.length?why.join('؛ ')+'.':'تغییری ثبت نشده است.'}</p>
 <h4>ارقام مالی ${ml(k)}</h4><p>برنامه‌ریزی‌شده ${T(f.planned)} · وصول‌شده ${T(f.collected)} (${pct(f.collectionRate)}) · معوق ${T(f.overdue)} · سهم آموزشگاه ${T(f.academyCash)} · هزینه ${T(f.expenses)} · نتیجهٔ نقدی <b>${T(f.cashResult)}</b></p>
 <h4>نیازمند توجه فوری</h4><p>${acts[0]?safe(acts[0].title)+' — '+acts[0].next:'موردی نیست.'}</p>
 <h4>سه اقدام پیشنهادی برای ماه بعد</h4><ol>${acts.slice(0,3).map(a=>`<li><b>${safe(a.title)}</b>: ${a.next}</li>`).join('')||'<li>موردی نیست.</li>'}</ol>
 <p class="cc-note">همهٔ ارقام از سوابق ثبت‌شده در پرتال محاسبه شده‌اند. ${m.issues.length?fa(m.issues.length)+' هشدار کیفیت داده در بخش «کیفیت داده» آمده است.':''}</p></div>
 <button class="primary" onclick="hzCC.print()">چاپ گزارش</button>`;
}
function tabQuality(m){
 return m.issues.length?`<ul class="cc-issues">${m.issues.map(i=>`<li class="q-${i.kind}"><b>${pretty(i.text)}</b>${i.items.length?`<small>${fa(i.items.length)} مورد</small>`:''}</li>`).join('')}</ul><p class="cc-note">پشتیبانی‌نشده با دادهٔ فعلی: بازپرداخت (جدولی برای آن نیست)، زمان دقیق وصول علامت‌های دستی، ساعت حضور اساتید و ظرفیت اتاق‌ها.</p>`:'<p class="ov-empty">مشکلی در داده‌ها دیده نشد.</p>';
}

function commandCenter(){
 const m=build(),acts=actions(m),cur=m.fig(m.current),prev=m.fig(m.prevKey(m.current));
 const P=Object.fromEntries(new Intl.DateTimeFormat('fa-IR-u-ca-persian',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Tehran'}).formatToParts(new Date(m.today+'T12:00:00Z')).map(x=>[x.type,x.value]));
 const t=m.todayRows,unpaid=t.filter(x=>!x.paid).length,marked=t.filter(x=>x.session&&x.session.status!=='scheduled').length;
 const prevRate=prev.collectionRate,endCash=Math.round((cur.collected+(prevRate!=null?Math.round((cur.overdue+cur.upcoming)*prevRate):0))*0.4)-cur.expenses;
 const learners=new Set(m.rows.filter(r=>r.month===m.current&&!r.draft&&!r.archived).map(r=>r.learner)).size;
 const shown=S.showAll?acts:acts.slice(0,3);
 const tabs=[['follow','پیگیری هنرجو',m.follow.length],['finance','مالی'],['schedule','برنامه و ظرفیت'],['perf','اساتید و رشته‌ها'],['review','مرور ماهانه'],['quality','کیفیت داده',m.issues.length]];
 const body={follow:tabFollow,finance:tabFinance,schedule:tabSchedule,perf:tabPerformance,review,quality:tabQuality}[S.tab](m);
 return `<section class="ov cc">
 <div class="ov-head" role="banner"><div><span class="ov-eyebrow">${safe(`${P.weekday} ${P.day} ${P.month} ${P.year}`)}</span><h1>مرکز مدیریت آموزشگاه</h1>${brief(m,acts)}</div>
  <div class="ov-actions"><button class="primary" onclick="newStudent()">+ هنرجوی جدید</button><button onclick="newPayment()">ثبت دریافت</button><button onclick="newExpense()">ثبت هزینه</button><button class="ov-offline" onclick="document.getElementById('hz-offline')?.click()" title="ثبت حضور و غیاب، پرداخت و هزینه بدون اینترنت">⇅ حالت آفلاین</button></div></div>
 <div class="ov-kpis cc-kpis">
  ${kpi('وصول‌شدهٔ '+ml(m.current),short(cur.collected)+'<small>تومان</small>',`<span class="ov-meter"><i style="width:${cur.planned?Math.min(100,cur.collected/cur.planned*100):0}%"></i></span>${pct(cur.collectionRate)} از ${short(cur.planned)} برنامه‌ریزی‌شده`,'فقط رسید تأییدشده و جلسهٔ علامت‌خورده به‌عنوان پرداخت‌شده','lead')}
  ${kpi('معوق تا امروز',short(cur.overdue)+'<small>تومان</small>',`سررسید آینده ${short(cur.upcoming)}`,'جلسه‌های گذشته یا امروز بدون پرداخت',cur.overdue?'warnk':'')}
  ${kpi('نتیجهٔ نقدی آموزشگاه',short(cur.cashResult)+'<small>تومان</small>',`<span class="cc-fc" title="فرض: باقی‌مانده با نرخ وصول ماه قبل (${pct(prevRate)}) وصول شود">پیش‌بینی پایان ماه ${short(endCash)}</span>`,'۴۰٪ وصولی منهای هزینه‌های ثبت‌شده؛ واقعی، نه پیش‌بینی',cur.cashResult<0?'neg':'')}
  ${kpi('هنرجویان',fa(learners)+'<small>نفر</small>',`${fa(cur.classes)} کلاس · ماه قبل ${fa(prev.learners)} نفر`,'هنرجوی چندسازه یک نفر شمرده می‌شود')}
  ${kpi('امروز',fa(t.length)+'<small>کلاس</small>',`${unpaid?`<span class="down">${fa(unpaid)} بدون پرداخت</span> · `:''}حضور ${fa(marked)}/${fa(t.length)}`,'کلاس‌های منتشرشدهٔ امروز')}
 </div>
 <section class="ov-card cc-actions"><div class="ov-card-head"><div><span class="ov-eyebrow">اولویت‌های امروز</span><h2>چه کاری اول؟</h2></div><span class="ov-chip">${fa(acts.length)} مورد</span></div>
  ${acts.length?`<ol>${shown.map(actionCard).join('')}</ol>${acts.length>3?`<button class="cc-more-btn" onclick="hzCC.all()">${S.showAll?'فقط سه اولویت اول':'نمایش '+fa(acts.length-3)+' مورد دیگر'}</button>`:''}`:'<p class="ov-empty">کار فوری‌ای نیست.</p>'}</section>
 <section class="ov-card cc-tabs"><div class="cc-tabbar" role="tablist">${tabs.map(([id,l,n])=>`<button role="tab" aria-selected="${S.tab===id}" class="${S.tab===id?'on':''}" onclick="hzCC.tab('${id}')">${l}${n?` <span>${fa(n)}</span>`:''}</button>`).join('')}</div><div class="cc-tabbody">${body}</div></section>
 ${typeof attendancePanel==='function'?attendancePanel():''}
 </section>`;
}

views.dashboard=function(){if(!admin)return legacyDashboard();try{return commandCenter();}catch(e){console.error(e);return legacyDashboard();}};
function copyText(text){if(navigator.clipboard?.writeText)return navigator.clipboard.writeText(text).then(()=>toast('پیام کپی شد؛ خودتان ارسال کنید.'),()=>fallback(text));fallback(text);}
function fallback(text){const a=document.createElement('textarea');a.value=text;document.body.append(a);a.select();try{document.execCommand('copy');toast('پیام کپی شد؛ خودتان ارسال کنید.');}catch{toast('کپی نشد؛ متن را دستی انتخاب کنید.');}a.remove();}
window.hzCC={
 tab(t){S.tab=t;render();}, month(k){S.month=k;render();}, perf(b){S.perfBy=b;render();}, follow(k){S.followKind=k;render();},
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
