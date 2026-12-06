"use strict";
const guide=document.querySelector("#guide");
const form=document.querySelector("#guide-form");
const result=document.querySelector("#guide-result");
const panels=[...form.querySelectorAll("[data-panel]")];
const track=guide.querySelector(".wizard-track");
const marks=[...track.querySelectorAll("li")];
const back=document.querySelector("#back-step");
const next=document.querySelector("#next-step");
const number=new Intl.NumberFormat("fa-IR");
let step=0, trigger;
function updateNext(){next.disabled=step===0?!form.elements.release.value:!(form.elements.assets.value&&form.elements.rights.value)}
function showStep(index,focus=true){
  step=index;
  result.hidden=true;
  track.hidden=false;
  form.hidden=false;
  panels.forEach((p,i)=>{p.hidden=i!==index;p.toggleAttribute("data-current",i===index)});
  marks.forEach((m,i)=>{m.classList.toggle("done",i<index);if(i===index)m.setAttribute("aria-current","step");else m.removeAttribute("aria-current")});
  track.querySelector("#wizard-count").textContent=`مرحلهٔ ${number.format(index+1)} از ${number.format(marks.length)}`;
  back.hidden=index===0;
  next.textContent=index===1?"دیدن چک‌لیست من":"مرحلهٔ بعد";
  updateNext();
  if(focus)panels[index].querySelector("h3").focus({preventScroll:true});
}
function openGuide(button){
  trigger=button;
  form.reset();
  const plan=button.dataset.guide;
  if(plan==="single"||plan==="album")form.elements.release.value=plan;
  showStep(0,false);
  guide.showModal();
  panels[0].querySelector("h3").focus({preventScroll:true});
}
document.querySelectorAll("[data-guide]").forEach(b=>b.addEventListener("click",()=>openGuide(b)));
guide.addEventListener("close",()=>trigger?.focus({preventScroll:true}));
form.addEventListener("change",updateNext);
back.addEventListener("click",()=>showStep(Math.max(0,step-1)));
form.addEventListener("submit",e=>{
  e.preventDefault();
  if(next.disabled)return;
  if(step===0){showStep(1);return}
  const album=form.elements.release.value==="album";
  const ready=form.elements.assets.value==="ready";
  const held=form.elements.rights.value==="clear";
  const name=album?"آلبوم":"تک‌آهنگ";
  const usd=album?20:5;
  document.querySelector("#result-title").textContent=`برنامهٔ ${name} · ${number.format(usd)} دلار`;
  document.querySelector("#selection-summary").textContent=`${held?"حقوق انتشار مشخصه":"حقوق انتشار نیاز به بررسی داره"} · ${ready?"فایل و کاور آماده‌ان":"فایل یا کاور هنوز آماده نیست"}`;
  const items=[
    ready?"کیفیت خروجی صدا و خوانایی کاور را یک بار دیگر چک کن. اطلاعات عوامل و مجوزهای لازم را کنار فایل‌ها بگذار.":"فایل نهایی را به‌صورت WAV و کاور مربع آماده کن. اعتبار عوامل و مجوزهای بیت، سمپل یا کاور را هم بررسی کن.",
    album?"ترتیب قطعه‌ها، شمارهٔ ترک‌ها و اطلاعات عوامل هر قطعه را آماده کن.":"نام قطعه، نام هنری و اطلاعات عوامل را با املایی که باید روی سرویس‌ها دیده شود مشخص کن.",
    held?"اطلاعات عوامل و مدرک مجوزها را نگه دار. اگر صفحهٔ هنرمند داری، لینک دقیق آن را هم آماده کن.":"قبل از ارسال، سهم همکارها و اجازهٔ کتبی استفاده از بیت، سمپل یا بازخوانی را روشن کن.",
    "برای ارسال تا تاریخ دلخواه زمان کافی بگذار. بعد از انتشار، لینک‌های اثر و گزارش حق پخش را بررسی کن."
  ];
  document.querySelector("#list").replaceChildren(...items.map(item=>{const li=document.createElement("li");li.textContent=item;return li}));
  track.querySelector("#wizard-count").textContent="مرحلهٔ ۳ از ۳"; marks.forEach((m,i)=>{m.classList.toggle("done",i<2);if(i===2)m.setAttribute("aria-current","step");else m.removeAttribute("aria-current")});form.hidden=true;result.hidden=false;result.focus({preventScroll:true});
});
document.querySelector("#edit").addEventListener("click",()=>showStep(0));

const ytDialog=document.querySelector("#yt-guide");
const ytForm=document.querySelector("#yt-form");
const ytResult=document.querySelector("#yt-result");
const ytOptions=document.querySelector("#yt-options");
const ytNext=ytForm.querySelector("button");
const ytSteps=[...ytDialog.querySelectorAll(".wizard-track li")];
const ytQuestion=document.querySelector("#yt-question");
let ytTrigger,ytMode;
const ytData={
  activate:{
    question:"در بخش درآمدزایی YouTube Studio چه وضعیتی می‌بینی؟",
    choices:[
      ["apply","گزینهٔ درخواست رو دارم","شرایط اولیهٔ درخواست در استودیو تکمیل شده"],
      ["build","هنوز گزینهٔ درخواست ندارم","شرایط هنوز تکمیل نشده یا مطمئن نیستم"]
    ],
    list:{
      apply:["وضعیت قوانین درآمدزایی و حقوق محتوای کانال را مرور کن.","از بخش Earn در YouTube Studio برای برنامهٔ شریک یوتیوب درخواست بده و AdSense مجاز خودت را از همان مسیر متصل کن.","یوتیوب کانال را بررسی می‌کند؛ فعال‌سازی درآمد تضمین‌شده نیست."],
      build:["بخش Earn در YouTube Studio را باز کن و شرایط فعلی کشور و کانال را بررسی کن.","فاصله تا شرایط لازم، وضعیت اخطارهای محتوا و حقوق آثار را مشخص کن.","بعد از آماده‌شدن کانال، درخواست را از همان بخش ثبت کن. سراغ بازدید یا تعامل مصنوعی نرو."]
    }
  },
  payout:{
    question:"درآمدت در حساب پرداخت نهایی شده یا هنوز تخمینیه؟",
    choices:[
      ["final","مبلغ قطعی رو دارم","مبلغ در حساب پرداخت ثبت شده"],
      ["pending","هنوز قطعی نیست یا مطمئن نیستم","فعلاً رقم YouTube Studio یا وضعیت نامشخص دارم"]
    ],
    list:{
      final:["مبلغ قطعی و وضعیت پرداخت را در حساب AdSense خودت بررسی کن.","کشور، هویت قانونی صاحب حساب و روش پرداخت مجاز باید با شرایط سرویس هم‌خوان باشند.","هزینه، زمان و روش تسویه قبل از هر توافق مشخص می‌شود. رمز، کد ورود یا مالکیت کانال را در اختیار شخص دیگری نگذار."],
      pending:["عدد تخمینی در استودیو همیشه مبلغ قابل‌تسویه نیست؛ اول گزارش قطعی حساب پرداخت را ببین.","وضعیت حد پرداخت یا توقف پرداخت را در حساب خودت بررسی کن.","تا مبلغ قطعی و مسیر مجاز مشخص نباشد، امکان و زمان تسویه اعلام نمی‌شود."]
    }
  }
};
function showYTResult(done) {
  ytForm.hidden=done;ytResult.hidden=!done;
  document.querySelector("#yt-stage").textContent=done?"مرحلهٔ ۲ از ۲":"مرحلهٔ ۱ از ۲";
  ytSteps.forEach((el,i)=>{el.classList.toggle("done",i===0&&done);if(i===Number(done))el.setAttribute("aria-current","step");else el.removeAttribute("aria-current")});
}
function openYT(button) {
  ytMode=button.dataset.revenue;ytTrigger=button;
  document.querySelector("#yt-guide-title").textContent=ytMode==="activate"?"مسیر درآمدزایی یوتیوب":"مسیر تسویهٔ یوتیوب";
  ytQuestion.textContent=ytData[ytMode].question;
  ytOptions.setAttribute("role","radiogroup");
  ytOptions.setAttribute("aria-labelledby","yt-question");
  const tileTemplate=document.querySelector('[data-panel="0"] .wizard-option');
  ytOptions.replaceChildren(...ytData[ytMode].choices.map(([value,title,caption],i)=>{
    const tile=tileTemplate.cloneNode(true), input=tile.querySelector("input");
    input.name="yt-state";input.value=value;input.checked=false;
    tile.querySelector("strong").textContent=title;
    tile.querySelector("small").textContent=caption;
    tile.querySelector("use").setAttribute("href",i===0?"#ico-check":"#ico-file");
    return tile;
  }));
  ytNext.disabled=true;showYTResult(false);
  ytDialog.showModal();
}
document.querySelectorAll("[data-revenue]").forEach(btn=>btn.addEventListener("click",()=>openYT(btn)));
ytDialog.addEventListener("close",()=>ytTrigger?.focus({preventScroll:true}));
ytForm.addEventListener("change",()=>{ytNext.disabled=!ytForm.querySelector("input:checked")});
ytForm.addEventListener("submit",event=>{
  event.preventDefault();
  const status=ytForm.querySelector("input:checked")?.value;
  const items=ytData[ytMode]?.list[status];
  if(!items)return;
  document.querySelector("#yt-result-title").textContent="چک‌لیست قدم بعدی";
  document.querySelector("#yt-list").replaceChildren(...items.map(s=>{const li=document.createElement("li");li.textContent=s;return li}));
  showYTResult(true);ytResult.focus({preventScroll:true});
});
document.querySelector("#yt-back").addEventListener("click",()=>{showYTResult(false);ytForm.querySelector("input:checked")?.focus({preventScroll:true})});
