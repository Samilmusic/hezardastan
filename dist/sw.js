// Public pages: no caching; an offline navigation gets a short "no connection" page.
// Portal offline mode (only after staff turn it on for a device, see offline-sync.js): the page
// sends the list of the portal's own files, which are kept in one cache and served network-first,
// so updates still arrive whenever the site is reachable. API responses are never cached here.
const SHELL='hz-portal-shell-v1';
const OFFLINE_PAGE='<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>آوای هزاردستان</title><body style="font-family:Tahoma;background:#f5f5ed;color:#315e55;padding:35px"><h2>اتصال اینترنت برقرار نیست</h2><p>برای مشاهده برنامه و ورود به پرتال دوباره به اینترنت متصل شوید.</p><button onclick="location.reload()">تلاش دوباره</button></body></html>';
let hasShell=false;const shellState=caches.has(SHELL).then(v=>{hasShell=v}).catch(()=>{});
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('message',event=>{
 const d=event.data||{};
 if(d.type==='offline-shell'&&Array.isArray(d.urls)){
  const same=u=>{try{return new URL(u).origin===self.location.origin}catch{return false}};
  const urls=[...new Set(d.urls.filter(same))].slice(0,400);
  const required=[...new Set((Array.isArray(d.required)?d.required:[]).filter(same))];
  const respond=ok=>event.ports?.[0]?.postMessage({ok});
  event.waitUntil((async()=>{
   // Fetch the complete snapshot before changing the cached HTML. An incomplete update must not replace a working shell.
   const cache=await caches.open(SHELL), responses=new Map();
   await Promise.all(urls.map(async u=>{try{const r=await withTimeout(fetch(u,{cache:'reload',credentials:'same-origin'}),12000);
    if(r.ok)responses.set(u,r);}catch{}}));
   if(required.some(u=>!responses.has(u))){respond(false);return;}
   // Store versioned scripts/styles before replacing any portal navigation response.
   const page=u=>/^\/portal(\.html)?$/.test(new URL(u).pathname);
   for(const [u,r] of responses)if(!page(u))await cache.put(u,r);
   for(const [u,r] of responses)if(page(u))await cache.put(u,r);
   hasShell=true;respond(true);
  })().catch(()=>respond(false)));
 }
 if(d.type==='offline-clear'){hasShell=false;event.waitUntil(caches.delete(SHELL));}
});
function withTimeout(p,ms){return new Promise((ok,no)=>{const t=setTimeout(()=>no(new Error('timeout')),ms);p.then(v=>{clearTimeout(t);ok(v)},e=>{clearTimeout(t);no(e)});});}
async function shellResponse(request){
 const cache=await caches.open(SHELL);
 const url=new URL(request.url);
 const key=request.mode==='navigate'&&/^\/portal(\.html)?$/.test(url.pathname)?[request.url.split('#')[0],url.origin+'/portal.html']:[request.url];
 let kept=null;for(const k of key){kept=await cache.match(k);if(kept)break;}
 if(!kept)return null;
 try{
  // a site reachable on the local network but not the internet must not hang the portal
  const fresh=await withTimeout(fetch(request),6000);
  if(fresh.ok)return fresh; // only a completed shell snapshot updates cached files
  return fresh.status>=500?kept:fresh;
 }catch{return kept;}
}
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
 event.respondWith((async()=>{
  await shellState;
  if(!hasShell){if(request.mode==='navigate')return fetch(request).catch(()=>new Response(OFFLINE_PAGE,{headers:{'Content-Type':'text/html; charset=utf-8'}}));return fetch(request);}
  const kept=await shellResponse(request).catch(()=>null);
  if(kept)return kept;
  if(request.mode==='navigate')return fetch(request).catch(()=>new Response(OFFLINE_PAGE,{headers:{'Content-Type':'text/html; charset=utf-8'}}));
  return fetch(request);
 })());
});
