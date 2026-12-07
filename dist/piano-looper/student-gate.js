/* No playback module or samples are sent before the server checks enrolment. */
(() => {
const endpoint='https://azastzjxnzjaloxmnbfd.supabase.co';
const key='sb_publishable_BPYP79Lh70nWiwxExhRBvw_dRgVsed7';
const note=document.getElementById('gate-note');
let auth,mounted=false,identity='',picture='',checkBusy=false;
const fail=status=>{
 if(!mounted)note.textContent=status===403?'این ابزار فقط برای حساب هنرجوی فعال باز می‌شود.':status===401?'برای استفاده، با حساب هنرجو وارد پرتال شو.':'ارتباط برقرار نشد. صفحه را دوباره باز کن.';
};
async function asset(name){
 const got=await auth.getSession();
 const session=got.data?.session;
 if(got.error||!session||identity&&session.user.id!==identity){const e=new Error('login');e.status=401;throw e;}
 const r=await fetch(endpoint+'/functions/v1/student-piano-looper',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({asset:name}),cache:'no-store',signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(20000):undefined});
 if(!r.ok){const e=new Error('unavailable');e.status=r.status;throw e;}
 return r;
}
async function verify(){
 if(!mounted||checkBusy||document.hidden)return;
 checkBusy=true;
 try{await asset('permit');}catch(e){if([401,403].includes(e.status))location.reload();}
 finally{checkBusy=false;}
}
async function start(){
 try{
  auth=AcademyAuth.createPortalAuth(endpoint,key);
  const current=(await auth.getSession()).data?.session;
  if(!current){fail(401);return;}
  identity=current.user.id;if(!/^[0-9a-f-]{36}$/i.test(identity)){fail(401);return;}
  const reply=await asset('bundle');
  const p=await reply.json();
  if(!p||typeof p.html!=='string'||typeof p.js!=='string'||typeof p.css!=='string')throw Error('invalid bundle');
  window.HamnavazAssets={fetch:asset};
  const style=document.createElement('style');style.textContent=p.css;document.head.append(style);
  // The gated response contains only this academy's fixed build, never user input.
  document.body.innerHTML=p.html;
  document.title='هم‌نواز | پرتال هنرجویی';
  const script=document.createElement('script');script.textContent=p.js.replaceAll('hamnavaz-score-v1','hamnavaz-score-v2:'+identity);document.body.append(script);
  mounted=true;
  asset('grand-stage.webp').then(r=>r.blob()).then(b=>{picture=URL.createObjectURL(b);const img=document.getElementById('grand-photo');if(img)img.src=picture;}).catch(()=>{});
  auth.onAuthStateChange((event,session)=>{if(mounted&&(event==='SIGNED_OUT'||session&&session.user.id!==identity))location.reload();});
  document.addEventListener('visibilitychange',verify);setInterval(verify,45000);
  addEventListener('pagehide',()=>{if(picture)URL.revokeObjectURL(picture);});
 }catch(e){fail(e.status);}
}
start();
})();
