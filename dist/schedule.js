/* Schedule page: the week as classes (subject + teacher + teaching days), each one a step away from online
   registration. No times, students or bookings are shown here; free times are picked inside the registration. */
(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const faDigits=n=>String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const normalize=s=>String(s||'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c\u200f/،,-]/g,'').toLowerCase();

const root=$('#week');if(!root)return;
const dayBar=$('.wk-days',root),panel=$('#wk-panel'),status=$('#wk-status'),search=$('#wk-search'),who=$('#wk-teacher');
/* Source: the public registration endpoint (teachers + subject_days), the same data the online registration uses.
   Fallback: the academy's published weekly poster. */
const ENDPOINT='https://azastzjxnzjaloxmnbfd.supabase.co/functions/v1/student-enrollment',KEY='sb_publishable_BPYP79Lh70nWiwxExhRBvw_dRgVsed7';
// weekday index as used by the server: 0 = یکشنبه … 6 = شنبه
const NAMES=['یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه','شنبه'],SHORT=['ی','د','س','چ','پ','ج','ش'],ORDER=[6,0,1,2,3,4];
const POSTER=[[6,['هنگ درام','داربوکا','جیمبی','دف','ارف','ویولن','نقاشی','عکاسی و فیلم‌برداری']],[0,['دف','کاخن','کالیمبا','موسیقی کودک','سازشناسی کودکان']],[1,['گیتار فلامنکو','ویولن','ترومپت','آهنگسازی','تنظیم','صدابرداری','فن بیان','نقاشی','دف','دی جی']],[2,['گیتار','سلفژ','آواز','کلارینت','ترومپت','نی','ویولن','تئوری موسیقی']],[3,['تنبک','پیانو','درام','ملودیکا','کیبورد','ویولن','ترومپت','نقاشی']],[4,['سنتور','تار','سه‌تار','عود','دف','تنبک','ویولن','موسیقی کودک']]];
const PAGES={'گیتار فلامنکو':'flamenco-guitar','گیتار':'guitar','ویولن':'violin','نی':'ney','کلارینت':'clarinet','ترومپت':'trumpet','پیانو':'piano','کیبورد':'keyboard','ملودیکا':'melodica','دف':'daf','هنگ درام':'handpan','جیمبی':'djembe','داربوکا':'darbuka','تنبک':'tombak','کاخن':'cajon','سنتور':'santoor','عود':'oud','تار':'tar','سه‌تار':'setar','درام':'drums','کالیمبا':'kalimba'};
// line marks for subjects without an instrument photo
const GLYPHS=[[/آواز|سلفژ|صدا|بیان/,'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6'],[/نقاشی|آب‌رنگ|آبرنگ|سیاه/,'M4 20c3 0 4-1.5 4-3.5a2.5 2.5 0 0 0-5 0M9.5 14.5 19 5a1.8 1.8 0 0 1 2.5 2.5L12 17Z'],[/عکاسی|فیلم|فتوشاپ/,'M4 8h3l1.5-2h7L17 8h3v11H4ZM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z'],[/./,'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z']];
const key=normalize;
const words=s=>String(s||'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[‌‏\s]+/g,' ').trim().split(' ').filter(w=>w&&w!=='و');
const same=(a,b)=>{const A=words(a),B=words(b);return key(a)===key(b)||A.length>0&&A.every(w=>B.includes(w))||B.length>0&&B.every(w=>A.includes(w))&&B.length>1;};
const pageFor=s=>{const k=key(s);const hit=Object.keys(PAGES).find(n=>key(n)===k);return hit?PAGES[hit]:null;};
let TD=[];try{TD=JSON.parse($('#teacher-data').textContent);}catch{}
const faces={};TD.forEach(t=>{faces[t.name]=t.photo;});

/* A class is {subject, teachers:[{id?,name}], days:[weekday…]}. */
let classes=[],source='',day='all',loaded=false;
const byDay=d=>ORDER.indexOf(d);
function fromPoster(skip){const map=new Map();
  for(const [d,subs] of POSTER)for(const sub of subs){if(skip&&skip(d,sub))continue;const k=key(sub);
    if(!map.has(k))map.set(k,{subject:sub,teachers:TD.filter(t=>t.subjects.some(x=>same(sub,x))).map(t=>({name:t.name})),days:[]});map.get(k).days.push(d);}
  return [...map.values()];}
function fromLive(list){const out=[];
  for(const t of list){if(!t||typeof t.name!=='string')continue;
    for(const sub of (Array.isArray(t.subjects)?t.subjects:[])){const days=(t.subject_days?.[sub]||[]).filter(d=>Number.isInteger(d)&&ORDER.includes(d));if(!days.length)continue;
      out.push({subject:String(sub).slice(0,60),teachers:[{id:typeof t.id==='string'?t.id:'',name:t.name.slice(0,40)}],days:[...new Set(days)]});}}
  // keep poster subjects that no teacher record covers, so the published day list stays complete
  const rest=fromPoster((d,sub)=>out.some(c=>c.days.includes(d)&&same(sub,c.subject))).map(c=>({...c,teachers:[]}));
  return out.concat(rest);}
function tidy(list){for(const c of list)c.days.sort((a,b)=>byDay(a)-byDay(b));
  return list.sort((a,b)=>a.subject.localeCompare(b.subject,'fa')||(a.teachers[0]?.name||'').localeCompare(b.teachers[0]?.name||'','fa'));}

const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
const svg=(d,c)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');if(c)s.setAttribute('class',c);const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',d);s.append(p);return s;};
const enrolUrl=c=>'portal.html?subject='+encodeURIComponent(c.subject)+(c.teachers.length===1&&c.teachers[0].id?'&teacher='+encodeURIComponent(c.teachers[0].id):'')+'#register';
const dayText=days=>days.length===ORDER.length?'شنبه تا پنجشنبه':days.map(d=>NAMES[d]).join('، ');

function tabs(){dayBar.replaceChildren();const today=new Date().getDay();
  [['all','همه'],...ORDER.map(d=>[String(d),NAMES[d]])].forEach(([v,label])=>{const b=el('button','',null);b.type='button';b.setAttribute('role','tab');b.id='wk-tab-'+v;b.dataset.day=v;b.setAttribute('aria-controls','wk-panel');
    const n=v==='all'?classes.length:classes.filter(c=>c.days.includes(Number(v))).length;b.append(el('span','',label),el('small','',faDigits(n)));
    if(v===String(today)){b.classList.add('is-today');b.append(el('i','st-sr','، امروز'));}dayBar.append(b);});
  $$('button',dayBar).forEach((b,i,all)=>{b.addEventListener('click',()=>select(b.dataset.day));
    b.addEventListener('keydown',e=>{const k={ArrowLeft:1,ArrowRight:-1}[e.key];let j=null;if(k)j=(i+k+all.length)%all.length;else if(e.key==='Home')j=0;else if(e.key==='End')j=all.length-1;if(j!=null){e.preventDefault();select(all[j].dataset.day);all[j].focus();}});});}
function select(v){day=v;$$('button',dayBar).forEach(b=>{const on=b.dataset.day===v;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;if(on&&b.scrollIntoView&&dayBar.scrollWidth>dayBar.clientWidth)b.scrollIntoView({block:'nearest',inline:'center'});});
  panel.setAttribute('aria-labelledby','wk-tab-'+v);draw();}

function card(c){const li=el('li','wk-card lg');const page=pageFor(c.subject);
  if(page){const a=el('a','wk-art');a.href='instruments/'+page+'.html';a.setAttribute('aria-label','معرفی '+c.subject);const im=el('img');im.src='instrument-photos/'+page+'.webp';im.alt='';im.loading='lazy';im.width=72;im.height=72;a.append(im);li.append(a);}
  else{const s=el('span','wk-art wk-art--glyph rg-icon');s.setAttribute('aria-hidden','true');s.append(svg(GLYPHS.find(g=>g[0].test(c.subject))[1]));li.append(s);}
  const body=el('div','wk-body');body.append(el('h3','wk-subject',c.subject));
  const t=el('div','wk-teachers');
  if(c.teachers.length)for(const p of c.teachers){const s=el('span','wk-person');if(faces[p.name]){const im=el('img');im.src=faces[p.name];im.alt='';im.loading='lazy';im.width=28;im.height=28;s.append(im);}s.append(el('span','','استاد '+p.name));t.append(s);}
  else t.append(el('span','wk-ask','استاد را در ثبت‌نام انتخاب می‌کنی'));
  body.append(t);
  const week=el('div','wk-week');week.setAttribute('role','img');week.setAttribute('aria-label','روزهای کلاس: '+dayText(c.days));
  for(const d of ORDER){const pip=el('i',c.days.includes(d)?'on':'',SHORT[d]);if(String(d)===day)pip.classList.add('now');week.append(pip);}
  body.append(week);li.append(body);
  const go=el('a','st-btn st-btn--primary wk-go','ثبت‌نام');go.href=enrolUrl(c);go.setAttribute('aria-label','ثبت‌نام '+c.subject+(c.teachers.length===1?' با استاد '+c.teachers[0].name:''));go.append(svg('M15 6l-6 6 6 6','sx-li'));li.append(go);
  return li;}

function draw(){if(!loaded)return;const q=key(search.value),w=who?who.value:'';
  const list=classes.filter(c=>(day==='all'||c.days.includes(Number(day)))&&(!w||c.teachers.some(t=>t.name===w))&&(!q||key(c.subject).includes(q)||c.teachers.some(t=>key(t.name).includes(q))));
  panel.replaceChildren();
  if(!list.length){const e=el('div','wk-empty lg');e.append(el('b','',q||w?'کلاسی با این مشخصات پیدا نشد.':'برای این روز کلاسی منتشر نشده است.'),el('p','',q?'نام را کوتاه‌تر بنویس یا «همه» را انتخاب کن.':'روز دیگری را انتخاب کن.'));
    if(q||w||day!=='all'){const rb=el('button','st-btn st-btn--secondary','نمایش همهٔ کلاس‌ها');rb.type='button';rb.addEventListener('click',()=>{search.value='';if(who)who.value='';select('all');});e.append(rb);}
    panel.append(e);status.textContent=q||w?'نتیجه‌ای پیدا نشد':'';return;}
  const ul=el('ul','wk-grid');for(const c of list)ul.append(card(c));panel.append(ul);
  status.textContent=faDigits(list.length)+' کلاس'+(day==='all'?' در هفته':' · '+NAMES[Number(day)])+(q?' · «'+search.value.trim().slice(0,40)+'»':'')+(w?' · استاد '+w:'');}

async function load(){status.textContent='در حال دریافت برنامه…';panel.setAttribute('aria-busy','true');
  const sk=el('ul','wk-grid');sk.setAttribute('aria-hidden','true');for(let i=0;i<4;i++)sk.append(el('li','wk-card wk-card--ghost lg'));panel.replaceChildren(sk);
  try{const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),9000);
    const r=await fetch(ENDPOINT,{method:'POST',signal:ctl.signal,headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'teachers'})});clearTimeout(tm);
    if(!r.ok)throw Error('status');const data=await r.json();if(!Array.isArray(data)||!data.length)throw Error('empty');classes=tidy(fromLive(data));source='live';}
  catch{classes=tidy(fromPoster());source='poster';}
  loaded=true;panel.setAttribute('aria-busy','false');
  if(who){const names=[...new Set(classes.flatMap(c=>c.teachers.map(t=>t.name)))].sort((a,b)=>a.localeCompare(b,'fa'));for(const n of names){const o=document.createElement('option');o.value=n;o.textContent='استاد '+n;who.append(o);}}
  tabs();const today=new Date().getDay();select(ORDER.includes(today)?String(today):'all');
  if(source==='poster')panel.before(el('p','wk-fallback','برنامهٔ منتشرشدهٔ آموزشگاه نمایش داده شده است؛ استاد و ساعت‌های آزاد را در ثبت‌نام می‌بینی.'));}
search.addEventListener('input',draw);if(who)who.addEventListener('change',draw);
load();
})();
