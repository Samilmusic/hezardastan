(() => {
  'use strict';
  const data = [
    {
      platform:'spotify', kicker:'از جست‌وجو تا هدفون', title:'شنونده می‌تونه آهنگت رو پیدا کنه و ذخیره‌اش کنه.',
      copy:'با انتشار روی صفحهٔ درست هنرمند، شنونده اسم تو رو جست‌وجو می‌کنه، قطعه رو گوش می‌ده و می‌تونه به کتابخونه یا پلی‌لیست خودش اضافه‌اش کنه.',
      payTitle:'درآمد از پخش واجد شرایط', pay:'مبلغ ثابتی برای هر بار پخش وجود نداره. حق پخش از مسیر دارندهٔ حقوق و طبق سهم‌ها و قرارداد اثر گزارش می‌شه.',
      source:'https://artists.spotify.com/royalties-guide', sourceTitle:'راهنمای رسمی Spotify',
      imageSource:'https://apps.apple.com/us/app/spotify-music-and-podcasts/id324684580', alt:'اسکرین‌شات رسمی اسپاتیفای از صفحهٔ پخش و پلی‌لیست'
    },{
      platform:'youtube', kicker:'پخش صوتی با کاور، بدون ساخت موزیک‌ویدیو', title:'آهنگت در یوتیوب هم نسخهٔ قابل پخش داره.',
      copy:'بعد از تأیید انتشار، آهنگ در YouTube Music پیدا می‌شه. یوتیوب می‌تونه از صدای اصلی و کاور خودت یک Art Track بسازه؛ نسخه‌ای از آهنگ که همراه کاور پخش می‌شه.',
      payTitle:'درآمد اثر با درآمد کانال فرق داره', pay:'حق پخش اثر طبق شرایط توزیع گزارش می‌شه. درآمد تبلیغاتی کانال خودت جداست و به شرایط برنامهٔ شریک یوتیوب بستگی داره.',
      source:'https://support.google.com/youtube/answer/6007071?hl=en', sourceTitle:'راهنمای رسمی Art Track',
      imageSource:'https://apps.apple.com/us/app/youtube-music/id1017492454', alt:'اسکرین‌شات رسمی از اپ یوتیوب موزیک'
    },{
      platform:'itunes', kicker:'خرید قطعه و آلبوم', title:'طرفدار می‌تونه نسخهٔ دیجیتال آهنگت رو بخره.',
      copy:'آی‌تونز فروشگاه خرید موسیقیه. طرفدار در کشورهایی که خرید در دسترسه، می‌تونه یک قطعه یا کل آلبوم رو بخره. اپل موزیک، سرویس شنیدن موسیقی با اشتراکه.',
      payTitle:'درآمد از فروش واجد شرایط', pay:'فروش دیجیتال با استریم فرق داره. سهم خالص فروش طبق گزارش و شرایط توزیع مشخص می‌شه.',
      source:'https://support.apple.com/en-us/guide/iphone/iph3df0adef/ios', sourceTitle:'راهنمای رسمی خرید موسیقی در iTunes',
      imageSource:'https://apps.apple.com/us/app/itunes-store/id915061235', alt:'اسکرین‌شات رسمی از بخش موسیقی فروشگاه آی‌تونز'
    },{
      platform:'instagram', kicker:'از آهنگ تو تا ویدیوهای دیگران', title:'صدای تو می‌تونه روی ریلز بعدی طرفدارت باشه.',
      copy:'وقتی قطعه در کتابخانهٔ موسیقی اینستاگرام در دسترس باشه، کاربر می‌تونه اسمش رو در بخش افزودن آهنگ پیدا کنه و روی ریلز یا استوری خودش بذاره؛ از یک کلیپ سفر تا اجرای زنده.',
      payTitle:'دیده‌شدن، نه مبلغ ثابت برای هر ریلز', pay:'دسترسی به آهنگ به کشور، نوع حساب و مجوزها بستگی داره. استفاده در ویدیو به‌خودی‌خود پرداخت یا مبلغ مشخصی رو تضمین نمی‌کنه.',
      source:'https://about.fb.com/news/2020/08/introducing-instagram-reels/', sourceTitle:'راهنمای رسمی صدای ریلز',
      imageSource:'https://about.fb.com/news/2023/04/instagram-reels-trending-audio-and-gifts-updates/', alt:'تصویر رسمی متا از بخش صدا در ریلز اینستاگرام'
    }
  ];
  const $=id=>document.getElementById(id);
  const panel=$('journey-panel');
  if(!panel)return;
  const tabs=[...document.querySelectorAll('.journey-tabs [role=tab]')];
  const marker=[...document.querySelectorAll('.journey-meter i')];
  const photo=$('journey-photo'), timerButton=$('journey-play');
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let index=0,timer;
  function show(n,{focus=false,animate=true,announce=true}={}) {
    index=n;
    const d=data[n];
    tabs.forEach((tab,i)=>{
      tab.setAttribute('aria-selected',String(i===n));
      tab.tabIndex=i===n?0:-1;
    });
    marker.forEach((m,i)=>m.classList.toggle('current',i===n));
    panel.dataset.platform=d.platform;
    panel.setAttribute('aria-labelledby',tabs[n].id);
    $('journey-kicker').textContent=d.kicker;
    $('journey-story-title').textContent=d.title;
    $('journey-story-copy').textContent=d.copy;
    $('journey-pay-title').textContent=d.payTitle;
    $('journey-pay-copy').textContent=d.pay;
    $('journey-source').href=d.source;
    $('journey-source').textContent=d.sourceTitle;
    $('journey-image-source').href=d.imageSource;
    const path='/darvazeh-seda/assets/journey/'+d.platform+'.webp';
    if(photo.getAttribute('src')!==path)photo.src=path;
    photo.alt=d.alt;
    panel.classList.remove('is-switching');
    if(!reduced.matches&&animate){void panel.offsetWidth;panel.classList.add('is-switching')}
    if(announce)$('journey-status').textContent='مقصد '+(n+1).toLocaleString('fa-IR')+' از ۴';
    if(focus)tabs[n].focus();
  }
  function stop(){
    if(timer){clearInterval(timer);timer=undefined}
    timerButton.setAttribute('aria-pressed','false');
    $('journey-play-label').textContent='پخش سفر آهنگ';
    timerButton.querySelector('.journey-play-icon').textContent='▷';
  }
  tabs.forEach((tab,i)=>{
    tab.addEventListener('click',()=>{stop();show(i)});
    tab.addEventListener('keydown',e=>{
      const next={ArrowLeft:(i+1)%4,ArrowRight:(i+3)%4,Home:0,End:3}[e.key];
      if(next===undefined)return;
      e.preventDefault();stop();show(next,{focus:true});
    });
  });
  timerButton.addEventListener('click',()=>{
    if(timer){stop();return}
    if(reduced.matches){show((index+1)%data.length);return}
    show(0);
    timerButton.setAttribute('aria-pressed','true');
    $('journey-play-label').textContent='توقف سفر آهنگ';
    timerButton.querySelector('.journey-play-icon').textContent='Ⅱ';
    timer=setInterval(()=>{if(index===data.length-1){stop();return;}show(index+1,{announce:false})},5700);
  });
  document.querySelector('.motion-toggle')?.addEventListener('click',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  reduced.addEventListener('change',stop);
  show(0,{animate:false});
})();
