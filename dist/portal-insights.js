/* Manager overview: where the money comes from and what to do next.
   Reads only data the portal already loaded (monthly tuition, receipts, classes, expenses); writes nothing. */
(function(){
'use strict';
if(typeof views==='undefined'||!views.dashboard)return;
const legacyDashboard=views.dashboard;
let chosenMonth=null,rankBy='subject';
const fa=n=>typeof money==='function'?money(n):Number(n).toLocaleString('fa-IR');
const safe=s=>typeof esc==='function'?esc(s):String(s??'');
const MONTHS=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const label=k=>{if(!k)return '';const [y,m]=k.split('/');return MONTHS[Number(m)-1]+' '+fa(Number(y)).replace(/٬|,/g,'')};
const norm=k=>{if(!k)return null;const [y,m]=String(k).split('/');return y&&m?String(Number(y))+'/'+String(Number(m)).padStart(2,'0'):null};
const idx=k=>{const [y,m]=k.split('/').map(Number);return y*12+m-1},key=n=>Math.floor(n/12)+'/'+String(n%12+1).padStart(2,'0');
const prevOf=k=>key(idx(k)-1);
const short=n=>{n=Math.round(n);const a=Math.abs(n);if(a>=1e9)return fa(Math.round(a/1e8)/10)+' میلیارد';if(a>=1e6)return fa(Math.round(a/1e5)/10)+' میلیون';if(a>=1e3)return fa(Math.round(a/1e3))+' هزار';return fa(a)};
const pct=(a,b)=>b?Math.round((a-b)/b*100):null;
const unit=t=>typeof tuitionUnit==='function'?Math.max(0,tuitionUnit(t)):Math.round(Number(t.session_price||500000)*(100-Number(t.discount_percent||0))/100);
const today=()=>typeof AcademyDates!=='undefined'?AcademyDates.today():new Date().toISOString().slice(0,10);
const thisMonth=()=>norm(typeof financeMonthKey==='function'?financeMonthKey(today()):null)||'1405/10';
const tuitionRows=()=>typeof monthRows!=='undefined'&&Array.isArray(monthRows)?monthRows:[];
const studentOf=id=>db.students.find(s=>s.id===id);
const live=s=>s&&!s.archived_at;
const teacherName=id=>{const t=db.teachers.find(t=>t.id===id);return t?t.name:'بدون استاد'};

/* One record per class and month: expected tuition, what was collected, discounts. */
function ledger(){
 const collected=new Map();
 for(const p of (typeof dashboardPayments==='function'?dashboardPayments():[])){
  const m=norm(p.month_key)||norm(typeof financeMonthKey==='function'?financeMonthKey(p.created_at):null);if(!m)continue;
  const k=p.student_id+'|'+m;collected.set(k,(collected.get(k)||0)+Number(p.amount||0));
 }
 const rows=[];
 for(const t of tuitionRows()){
  const s=studentOf(t.student_id);if(!live(s))continue;const m=norm(t.month_key);if(!m)continue;
  const slots=(t.dates||[]).length||4,u=unit(t),full=Math.round(Number(t.session_price??s.session_price??500000));
  const got=collected.get(t.student_id+'|'+m)||0;collected.delete(t.student_id+'|'+m);
  rows.push({month:m,student:s,subject:(s.subject||'بدون رشته').trim(),teacher:s.teacher_id,expected:slots*u,collected:got,discount:Math.max(0,slots*(full-u)),unpaidSlots:(t.paid||[]).filter(x=>!x).length+Math.max(0,slots-(t.paid||[]).length)});
 }
 for(const [k,amount] of collected){const [sid,m]=k.split('|'),s=studentOf(sid);if(!live(s))continue;rows.push({month:m,student:s,subject:(s.subject||'بدون رشته').trim(),teacher:s.teacher_id,expected:amount,collected:amount,discount:0,unpaidSlots:0});}
 return rows;
}
function group(rows,by){
 const g=new Map();
 for(const r of rows){const k=by==='teacher'?r.teacher||'none':r.subject;if(!g.has(k))g.set(k,{key:k,name:by==='teacher'?teacherName(r.teacher):r.subject,collected:0,expected:0,classes:0,students:new Set()});const x=g.get(k);x.collected+=r.collected;x.expected+=r.expected;x.classes++;x.students.add(r.student.profile_id||r.student.national_id||r.student.id);}
 return g;
}
function months(rows){const all=[...new Set(rows.map(r=>r.month))].sort(),now=thisMonth();return all.filter(m=>m<=now).slice(-4).concat(all.includes(now)?[]:[now]).filter((m,i,a)=>a.indexOf(m)===i).sort()}

function insights(rows,m){
 const out=[],cur=rows.filter(r=>r.month===m),prev=rows.filter(r=>r.month===prevOf(m));
 const curExp=cur.reduce((a,r)=>a+r.expected,0),curGot=cur.reduce((a,r)=>a+r.collected,0),open=cur.filter(r=>r.expected-r.collected>0);
 const due=open.reduce((a,r)=>a+r.expected-r.collected,0);
 if(due>0)out.push({tone:'money',icon:'₮',title:`${short(due)} تومان از شهریهٔ ${label(m)} هنوز وصول نشده`,text:`${fa(open.length)} کلاس جلسهٔ پرداخت‌نشده دارند. پیگیری همین فهرست سریع‌ترین راه افزایش درآمد این ماه است.`,impact:due,act:"go('monthly')",cta:'فهرست شهریهٔ ماهانه'});
 const curIds=new Set(cur.map(r=>r.student.id)),lost=prev.filter(r=>!curIds.has(r.student.id));
 if(lost.length){const v=lost.reduce((a,r)=>a+r.expected,0),bySub=[...group(lost,'subject').values()].sort((a,b)=>b.classes-a.classes)[0];out.push({tone:'risk',icon:'↻',title:`${fa(lost.length)} کلاس ${label(prevOf(m))} برای ${label(m)} تمدید نشده`,text:`حدود ${short(v)} تومان درآمد ماهانه در خطر است${bySub?`؛ بیشترین مورد در ${safe(bySub.name)} (${fa(bySub.classes)} کلاس)`:''}. یک تماس یادآوری قبل از شروع ماه، بیشترشان را برمی‌گرداند.`,impact:v,act:"go('monthly')",cta:'بررسی تمدیدها'});}
 const gc=group(cur,'subject'),gp=group(prev,'subject');
 const moves=[...new Set([...gc.keys(),...gp.keys()])].map(k=>({name:(gc.get(k)||gp.get(k)).name,now:gc.get(k)?.expected||0,before:gp.get(k)?.expected||0,cn:gc.get(k)?.classes||0,cb:gp.get(k)?.classes||0})).filter(x=>x.before>0||x.now>0);
 const rise=moves.filter(x=>x.before>0&&x.now>x.before).sort((a,b)=>(b.now-b.before)-(a.now-a.before))[0];
 if(rise)out.push({tone:'grow',icon:'↗',title:`تقاضای ${safe(rise.name)} رو به رشد است`,text:`از ${fa(rise.cb)} به ${fa(rise.cn)} کلاس (${short(rise.now-rise.before)} تومان بیشتر از ماه قبل). ساعت‌های خالی استاد این رشته را برای ثبت‌نام جدید تبلیغ کنید.`,impact:rise.now-rise.before,act:"go('teachers')",cta:'اساتید و ظرفیت'});
 const fall=moves.filter(x=>x.before>=2000000&&x.now<x.before*.8).sort((a,b)=>(a.now-a.before)-(b.now-b.before))[0];
 if(fall)out.push({tone:'risk',icon:'↘',title:`درآمد ${safe(fall.name)} ${fa(Math.abs(pct(fall.now,fall.before)))}٪ کم شده`,text:`از ${short(fall.before)} به ${short(fall.now)} تومان (${fa(fall.cb)} → ${fa(fall.cn)} کلاس). علت ریزش را از استاد بپرسید یا یک کارگاه/جلسهٔ آزمایشی برای این رشته بگذارید.`,impact:fall.before-fall.now,act:"go('students')",cta:'هنرجویان این رشته'});
 const gt=[...group(cur,'teacher').values()].sort((a,b)=>b.expected-a.expected);
 if(gt.length>2&&curExp){const top=gt[0],share=top.expected/curExp;if(share>=.3)out.push({tone:'info',icon:'⚖',title:`${fa(Math.round(share*100))}٪ درآمد این ماه به استاد ${safe(top.name)} وابسته است`,text:`${fa(top.classes)} کلاس از ${fa(cur.length)} کلاس ماه. اگر این استاد غیبت کند، بخش بزرگی از درآمد متوقف می‌شود؛ برای رشته‌های او استاد دوم یا کلاس گروهی در نظر بگیرید.`,impact:0,act:"go('teachers')",cta:'اساتید'});}
 const week=Array(7).fill(0);for(const r of cur)if(r.student.weekday!=null)week[r.student.weekday]++;
 const open7=week.map((n,d)=>({d,n})).filter(x=>x.d!==5),busy=Math.max(...open7.map(x=>x.n));
 const quiet=open7.filter(x=>busy&&x.n>0&&x.n<busy*.25).map(x=>typeof days!=='undefined'?days[x.d]:x.d);
 if(busy&&quiet.length)out.push({tone:'grow',icon:'◷',title:`${quiet.join('، ')} کم‌کارترین ${quiet.length>1?'روزها هستند':'روز است'}`,text:`آموزشگاه باز است اما کلاس کمی دارد، در حالی که شلوغ‌ترین روز ${fa(busy)} کلاس دارد. هزینهٔ این روزها پرداخت می‌شود؛ کلاس گروهی کودک، کارگاه یا تخفیف مخصوص همین روزها درآمد بدون هزینهٔ اضافه می‌سازد.`,impact:0,act:"go('schedule')",cta:'تقویم کلاس‌ها'});
 const disc=cur.reduce((a,r)=>a+r.discount,0);
 if(disc>=1000000)out.push({tone:'info',icon:'%',title:`${short(disc)} تومان تخفیف در ${label(m)}`,text:`${fa(cur.filter(r=>r.discount>0).length)} کلاس با تخفیف. تخفیف‌ها را با سیاست مشخص (خواهر و برادر، پرداخت دو ترم) محدود کنید.`,impact:disc,act:"go('monthly')",cta:'جدول شهریه'});
 const pend=(typeof enrollmentRows!=='undefined'?enrollmentRows:[]).filter(r=>r.status==='pending');
 if(pend.length){const avg=cur.length?curExp/cur.length:2000000;out.push({tone:'money',icon:'+',title:`${fa(pend.length)} ثبت‌نام منتظر تأیید`,text:`هر روز تأخیر احتمال انصراف را بالا می‌برد. با تأیید، حدود ${short(avg*pend.length)} تومان درآمد ماهانه اضافه می‌شود.`,impact:avg*pend.length,act:"go('enrollments')",cta:'بررسی ثبت‌نام‌ها'});}
 const rec=(typeof receiptRows!=='undefined'?receiptRows:[]).filter(r=>r.status==='pending').length+db.payments.filter(p=>p.status==='pending').length;
 if(rec)out.push({tone:'money',icon:'✓',title:`${fa(rec)} رسید پرداخت منتظر بررسی`,text:'تا تأیید نشوند در درآمد حساب نمی‌شوند و هنرجو نمی‌تواند حضور ثبت کند.',impact:0,act:"go('monthly')",cta:'بررسی رسیدها'});
 if(typeof bankReady==='function'&&!bankReady())out.push({tone:'risk',icon:'!',title:'حساب بانکی تنظیم نشده',text:'تا شماره کارت و شبا ثبت نشود، هنرجو نمی‌تواند رسید آنلاین بفرستد.',impact:0,act:"go('payments')",cta:'تنظیم حساب'});
 const weight={money:3,risk:2,grow:1,info:0};
 return out.sort((a,b)=>(b.impact-a.impact)||(weight[b.tone]-weight[a.tone]));
}

function kpi(title,value,unitText,delta,foot,tone=''){
 const d=delta==null?'':`<span class="ov-delta ${delta>=0?'up':'down'}">${delta>=0?'▲':'▼'} ${fa(Math.abs(delta))}٪</span>`;
 return `<div class="ov-kpi ${tone}"><span class="ov-kpi-label">${title}</span><strong>${value}<small>${unitText}</small></strong><span class="ov-kpi-foot">${d}${foot}</span></div>`;
}
function ranking(rows,m,by){
 const cur=group(rows.filter(r=>r.month===m),by),prev=group(rows.filter(r=>r.month===prevOf(m)),by);
 const list=[...cur.values()].sort((a,b)=>b.expected-a.expected),total=list.reduce((a,x)=>a+x.expected,0),max=Math.max(1,...list.map(x=>x.expected));
 if(!list.length)return '<p class="ov-empty">برای این ماه هنوز شهریه‌ای ثبت نشده است.</p>';
 return `<ol class="ov-rank">${list.map((x,i)=>{const p=prev.get(x.key),d=p?pct(x.expected,p.expected):null,rate=x.expected?Math.round(x.collected/x.expected*100):0;return `<li><span class="ov-rank-n">${fa(i+1)}</span><div class="ov-rank-body"><div class="ov-rank-top"><b>${by==='teacher'?'استاد ':''}${safe(x.name)}</b><span class="ov-rank-amt">${short(x.expected)} <small>تومان</small></span></div><div class="ov-bar" title="وصول‌شده ${fa(x.collected)} از ${fa(x.expected)} تومان"><i style="width:${Math.max(2,x.expected/max*100)}%"><u style="width:${Math.min(100,rate)}%"></u></i></div><div class="ov-rank-meta"><span>${fa(x.classes)} کلاس</span><span>${fa(Math.round(x.expected/total*100))}٪ کل درآمد</span><span>میانگین ${short(x.expected/x.classes)}</span>${by==='teacher'?`<span>سهم آموزشگاه ${short(x.expected*.4)}</span>`:''}<span class="${rate<70?'warn':''}">وصول ${fa(rate)}٪</span>${d==null?(prev.size?'<span class="ov-new">جدید</span>':''):`<span class="ov-delta ${d>=0?'up':'down'}">${d>=0?'▲':'▼'} ${fa(Math.abs(d))}٪</span>`}</div></div></li>`}).join('')}</ol>`;
}

function overview(){
 const rows=ledger(),ms=months(rows),now=thisMonth();if(!chosenMonth||!ms.includes(chosenMonth))chosenMonth=ms.includes(now)?now:ms[ms.length-1]||now;
 const m=chosenMonth,p=prevOf(m),cur=rows.filter(r=>r.month===m),prv=rows.filter(r=>r.month===p);
 const sum=(a,f)=>a.reduce((n,r)=>n+r[f],0),exp=sum(cur,'expected'),got=sum(cur,'collected'),pexp=sum(prv,'expected');
 const spend=(db.expenses||[]).filter(e=>norm(typeof financeMonthKey==='function'?financeMonthKey(e.expense_date):null)===m).reduce((a,e)=>a+Number(e.amount||0),0);
 const net=Math.round(exp*.4)-spend,learners=new Set(cur.map(r=>r.student.profile_id||r.student.national_id||r.student.id)).size,plearners=new Set(prv.map(r=>r.student.profile_id||r.student.national_id||r.student.id)).size;
 const t=today(),todays=db.sessions.filter(s=>String(s.starts_at).slice(0,10)===t&&live(studentOf(s.student_id))),done=todays.filter(s=>s.status!=='scheduled').length;
 const tips=insights(rows,m);
 const P=Object.fromEntries(new Intl.DateTimeFormat('fa-IR-u-ca-persian',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Tehran'}).formatToParts(new Date(t+'T12:00:00Z')).map(x=>[x.type,x.value])),when=`${P.weekday} ${P.day} ${P.month} ${P.year}`;
 return `<section class="ov">
 <div class="ov-head" role="banner"><div><span class="ov-eyebrow">${safe(when)}</span><h1>نمای کلی مدیریت</h1><p>درآمد، روند و کارهایی که بیشترین اثر را روی درآمد آموزشگاه دارند.</p></div>
  <div class="ov-actions"><button class="primary" onclick="newStudent()">+ هنرجوی جدید</button><button onclick="newPayment()">ثبت دریافت</button><button onclick="newExpense()">ثبت هزینه</button><button class="ov-offline" onclick="document.getElementById('hz-offline')?.click()" title="ثبت حضور و غیاب، پرداخت و هزینه بدون اینترنت">⇅ حالت آفلاین</button></div></div>
 <div class="ov-months" role="group" aria-label="ماه گزارش">${ms.map(k=>`<button class="${k===m?'on':''}" onclick="hzInsights.month('${k}')">${label(k)}</button>`).join('')}</div>
 <div class="ov-kpis">
  ${kpi('درآمد شهریهٔ '+label(m),short(exp),'تومان',pct(exp,pexp),'نسبت به '+label(p),'lead')}
  ${kpi('وصول‌شده',short(got),'تومان',null,`<span class="ov-meter"><i style="width:${exp?Math.min(100,got/exp*100):0}%"></i></span>${fa(exp?Math.round(got/exp*100):0)}٪ · مانده ${short(Math.max(0,exp-got))}`)}
  ${kpi('سود آموزشگاه',short(net),'تومان',null,`۴۰٪ شهریه منهای ${short(spend)} هزینه`,net<0?'neg':'')}
  ${kpi('هنرجویان فعال',fa(learners),'نفر',pct(learners,plearners),`${fa(cur.length)} کلاس · امروز ${fa(done)}/${fa(todays.length)} حضور ثبت شده`)}
 </div>
 <div class="ov-main">
  <section class="ov-card ov-tips"><div class="ov-card-head"><div><span class="ov-eyebrow">پیشنهادهای هوشمند</span><h2>برای درآمد بیشتر چه کنیم؟</h2></div><span class="ov-chip">${fa(tips.length)} پیشنهاد</span></div>
   ${tips.length?`<ul>${tips.map(x=>`<li class="tone-${x.tone}"><span class="ov-tip-icon">${x.icon}</span><div><b>${x.title}</b><p>${x.text}</p></div><button onclick="${x.act}">${x.cta} ←</button></li>`).join('')}</ul>`:'<p class="ov-empty">همه چیز مرتب است؛ پیشنهاد فوری‌ای برای این ماه نیست.</p>'}</section>
  <section class="ov-card ov-ranks"><div class="ov-card-head"><div><span class="ov-eyebrow">منبع درآمد · ${label(m)}</span><h2>کدام ${rankBy==='teacher'?'استاد':'کلاس'} بیشتر درآمد دارد؟</h2></div><div class="ov-seg" role="tablist"><button role="tab" aria-selected="${rankBy==='subject'}" class="${rankBy==='subject'?'on':''}" onclick="hzInsights.by('subject')">رشته‌ها</button><button role="tab" aria-selected="${rankBy==='teacher'}" class="${rankBy==='teacher'?'on':''}" onclick="hzInsights.by('teacher')">اساتید</button></div></div>
   ${ranking(rows,m,rankBy)}<p class="ov-legend"><i></i> شهریهٔ ماه <i class="got"></i> وصول‌شده · تغییر نسبت به ${label(p)}</p></section>
 </div>
 ${typeof dashboardFinanceChart==='function'?`<div class="ov-finance">${dashboardFinanceChart()}</div>`:''}
 ${typeof attendancePanel==='function'?attendancePanel():''}
 ${typeof teacherAllocationPanel==='function'?`<details class="ov-card ov-more"><summary>جزئیات سهم ۶۰٪ اساتید از کل دریافتی</summary>${teacherAllocationPanel()}</details>`:''}
 </section>`;
}
views.dashboard=function(){if(!admin)return legacyDashboard();try{return overview();}catch(e){console.error(e);return legacyDashboard();}};
window.hzInsights={month(k){chosenMonth=k;render();},by(k){rankBy=k;render();},ledger,insights,overview};
})();
