import {TEHRAN,zones,isoDay,slots} from './dates.mjs';
import {zonesByRegion} from './regions.mjs';
const $=(s,p=document)=>p.querySelector(s);
const today=isoDay(new Date(),TEHRAN);
const tomorrow=isoDay(new Date(Date.parse(today+'T12:00:00Z')+86400000),'UTC');
const local=new Intl.DateTimeFormat().resolvedOptions().timeZone||TEHRAN;
const state=new Map();
const planner=$('#planner');
const form=$('#plan-form');
const panels=[...form.querySelectorAll('[data-step]')];
const back=$('#back'),next=$('#next'),result=$('#plan-result');
const steps=[...planner.querySelectorAll('.progress li')];
const count=new Intl.NumberFormat('fa-IR');
const regionFormatter=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames(['fa'],{type:'region'}):null;
const regionName=(id)=>id==='XK'?'کوزوو':regionFormatter?.of(id)||id;
const frequent=['AE','CA','US','GB','DE','FR','AU','SE','NL','TR','IR'];
const knownZones=new Map(zones.filter(([id])=>id!=='local'));
knownZones.set('America/Los_Angeles','لس‌آنجلس');
for(const [id,name] of Object.entries({'America/Vancouver':'ونکوور','America/Montreal':'مونترال','America/Edmonton':'ادمونتون','America/Chicago':'شیکاگو','America/Denver':'دنور','America/Phoenix':'فینیکس','America/Winnipeg':'وینیپگ','America/Halifax':'هلیفکس','Asia/Tokyo':'توکیو','Asia/Tbilisi':'تفلیس','Asia/Istanbul':'استانبول','Europe/Istanbul':'استانبول','Europe/Warsaw':'ورشو','Asia/Kolkata':'کلکته','Pacific/Auckland':'آکلند','Asia/Singapore':'سنگاپور','America/Sao_Paulo':'سائو پائولو','America/Mexico_City':'مکزیکوسیتی','Australia/Perth':'پرث','Australia/Melbourne':'ملبورن','Africa/Johannesburg':'ژوهانسبورگ','Asia/Seoul':'سئول','Europe/Zurich':'زوریخ','Asia/Riyadh':'ریاض','Asia/Doha':'دوحه','Asia/Kuwait':'کویت','Asia/Baghdad':'بغداد','Asia/Muscat':'مسقط'}))knownZones.set(id,name);
const cityName=id=>knownZones.get(id)||id.split('/').at(-1).replaceAll('_',' ');
const collator=new Intl.Collator('fa');
const allRegions=Object.keys(zonesByRegion).filter(k=>!frequent.includes(k)).sort((a,b)=>collator.compare(regionName(a),regionName(b)));
function fillCountries(el){
 el.add(new Option('ساعت دستگاه من','auto'));
 for(const [title,ids] of [['انتخاب سریع',frequent],['همهٔ کشورها و منطقه‌ها',allRegions]]){
  const group=document.createElement('optgroup');group.label=title;
  for(const id of ids)group.append(new Option(regionName(id),id));
  el.append(group);
 }
}
function countryZones(id){
  return (zonesByRegion[id]||[]).filter(z=>{try{new Intl.DateTimeFormat('en',{timeZone:z});return true}catch{return false}});
}

const formatters=new Map();
let current=0,trigger;
function format(z,d){
 if(!formatters.has(z))formatters.set(z,new Intl.DateTimeFormat('fa-IR-u-ca-persian',{timeZone:z,weekday:'long',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
 return formatters.get(z).format(d);
}
function timePanel(controls,choose){
 const country=$('[data-country]',controls),zone=$('[data-zone]',controls),day=$('[data-date]',controls),out=$('[data-times]',controls);
 fillCountries(country);
 day.min=today;day.value=tomorrow;country.value='auto';
 function fillZone(preferred){
   zone.replaceChildren();
   const list=countryZones(country.value);
   if(list.length===0){
     zone.add(new Option(cityName(local),'local'));
     zone.disabled=true;
   }else{
     zone.disabled=false;
     for(const id of list)zone.add(new Option(cityName(id),id));
     if(list.includes(preferred))zone.value=preferred;
     else if(list.includes(local))zone.value=local;
   }
 }
 function render(){
   const actual=zone.value==='local'?local:zone.value;
   const chosen=zone.value==='local'?('ساعت دستگاه ('+cityName(actual)+')'):(regionName(country.value)+'، '+cityName(actual));
   const dates=day.validity.valid?slots(day.value):[];
   state.set(out,{actual,chosen,dates});
   out.replaceChildren();
   if(!dates.length){const t=document.createElement('p');t.className='no-time';t.textContent='یک تاریخ معتبر انتخاب کن.';out.append(t);}
   for(const [i,d] of dates.entries()){
     const row=document.createElement(choose?'label':'div');row.className='time-row';
     if(choose){const rd=document.createElement('input');rd.type='radio';rd.name='session';rd.value=String(i);row.append(rd);}
     const text=document.createElement('span');text.className='slot-info';
     const localDate=document.createElement('b');localDate.textContent=format(actual,d);
     const tehranDate=document.createElement('small');tehranDate.textContent='تهران: '+format(TEHRAN,d);
     text.append(localDate,tehranDate);row.append(text);out.append(row);
   }
   if(choose)updateButton();
 }
 country.addEventListener('change',()=>{fillZone();render()});
 zone.addEventListener('change',render);day.addEventListener('change',render);
 fillZone();render();
 return {country,zone,day,out,render,fillZone};
}
function updateButton(){
 const value=(current===0&&!form.elements.audience.value)||(current===2&&!form.querySelector('input[name=session]:checked'));
 next.disabled=Boolean(value);
}
const publicClock=timePanel($('.calendar'),false);
const dialogClock=timePanel(panels[2],true);
function setStep(n,focus=true){
 current=n;result.hidden=true;form.hidden=false;
 $('.progress',planner).hidden=false;$('.meter',planner).hidden=false;
 panels.forEach((x,i)=>{x.hidden=i!==n});
 steps.forEach((x,i)=>{x.classList.toggle('done',i<n);if(i===n)x.setAttribute('aria-current','step');else x.removeAttribute('aria-current')});
 $('.meter',planner).textContent=`مرحلهٔ ${count.format(n+1)} از ۳`;
 back.hidden=n===0;next.textContent=n===2?'ادامهٔ ثبت‌نام رایگان':'ادامه';updateButton();
 if(focus)$(`[data-step="${n}"] h3`,form).focus({preventScroll:true});
}
function beginPlan(b,instrument='unsure',audience='',level='first'){
 trigger=b;form.reset();
 form.elements.instrument.value=instrument;
 form.elements.audience.value=audience;
 form.elements.level.value=level;
 dialogClock.country.value=publicClock.country.value;
 dialogClock.fillZone(publicClock.zone.value);
 dialogClock.day.value=publicClock.day.value||tomorrow;
 dialogClock.render();
 const start=audience?1:0;
 setStep(start,false);planner.showModal();$('h3',panels[start]).focus({preventScroll:true});
}
for(const b of document.querySelectorAll('[data-plan]'))b.addEventListener('click',()=>beginPlan(b,b.dataset.plan||'unsure'));
document.addEventListener('diyar:guide-pick',({detail})=>beginPlan(detail.trigger,detail.instrument,detail.audience,detail.level));
planner.addEventListener('close',()=>trigger?.focus({preventScroll:true}));
form.addEventListener('change',updateButton);
back.addEventListener('click',()=>setStep(current-1));
$('#edit').addEventListener('click',()=>setStep(0));
form.addEventListener('submit',e=>{
 e.preventDefault();if(next.disabled)return;
 if(current<2){setStep(current+1);return;}
 const picked=form.querySelector('input[name=session]:checked');
 const record=state.get(dialogClock.out), d=record.dates[Number(picked?.value)];
 if(!d)return;
 try{sessionStorage.setItem('diyar.pending.intro.v1',JSON.stringify({audience:form.elements.audience.value,instrument:form.elements.instrument.value,skill:form.elements.level.value,preferred_tz:record.actual,preferred_at:d.toISOString()}));}catch{}
 const instrument=form.elements.instrument.selectedOptions[0].textContent;
 const level=form.elements.level.selectedOptions[0].textContent;
 $('#summary').textContent=`${instrument} · ${level} | ${record.chosen}: ${format(record.actual,d)} | تهران: ${format(TEHRAN,d)}`;
 $('#guidance').textContent=(form.elements.audience.value==='child'?'هماهنگی جلسهٔ اول با والد یا سرپرست انجام می‌شه. ':'')+'بعد از ثبت‌نام رایگان با ایمیل و تأیید نوبت، ساعت و لینک کلاس آشنایی رو در پرتال می‌بینی. برای جلسهٔ اول هیچ پرداختی لازم نیست.';
 $('.progress',planner).hidden=true;$('.meter',planner).hidden=true;
 form.hidden=true;result.hidden=false;result.focus({preventScroll:true});
});
