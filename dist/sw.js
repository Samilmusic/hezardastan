// Public pages remain network-only. The office portal gets a validated, release-consistent
// offline snapshot. No API responses or IndexedDB records are touched by this worker.
const SHELL='hz-portal-shell-v1';
const PREFIX=SHELL+'-snapshot-';
const META=self.location.origin+'/.hz-offline-shell-active';
const PORTAL=self.location.origin+'/portal', PORTAL_HTML=self.location.origin+'/portal.html';
const OFFLINE_PAGE='<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>آوای هزاردستان</title><body style="font-family:Tahoma;background:#f5f5ed;color:#315e55;padding:35px"><h2>اتصال اینترنت برقرار نیست</h2><p>برای مشاهده برنامه و ورود به پرتال دوباره به اینترنت متصل شوید.</p><button onclick="location.reload()">تلاش دوباره</button></body></html>';
let active=null,legacy=false;
const shellState=(async()=>{
 if(!await caches.has(SHELL))return;
 const control=await caches.open(SHELL);
 const meta=await control.match(META);
 if(meta){try{const value=await meta.json();if(value?.name?.startsWith(PREFIX))active=value;}catch{}}
 legacy=!!(await control.match(PORTAL_HTML)||await control.match(PORTAL));
})().catch(()=>{});
let work=Promise.resolve();
const serial=fn=>{const result=work.then(()=>shellState).then(fn);work=result.catch(()=>{});return result;};
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
const page=u=>/^\/portal(\.html)?$/.test(new URL(u).pathname);
function local(u,base=self.location.origin){
 try{const x=new URL(u,base);if(x.origin!==self.location.origin||!/^https?:$/.test(x.protocol))return null;
 x.hash='';return x.href;}catch{return null;}
}
function assets(html,base){
 const urls=new Set();
 for(const match of html.matchAll(/<(script|link)\b([^>]+)>/gi)){
  const attrs={};for(const a of match[2].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[a[1].toLowerCase()]=a[2]??a[3]??a[4];
  const value=match[1].toLowerCase()==='script'?attrs.src:/\bstylesheet\b/i.test(attrs.rel||'')?attrs.href:null;
  if(value){const u=local(value,base);if(u)urls.add(u);else throw Error('external required asset');}
 }
 if(![...urls].some(u=>new URL(u).pathname.endsWith('/offline-sync.js'))||!urls.size)throw Error('invalid portal HTML');
 return [...urls];
}
function withTimeout(p,ms){return new Promise((ok,no)=>{const t=setTimeout(()=>no(new Error('timeout')),ms);p.then(v=>{clearTimeout(t);ok(v)},e=>{clearTimeout(t);no(e)});});}
async function download(u,kind){
 const r=await withTimeout(fetch(u,{cache:'reload',credentials:'same-origin'}),12000);
 if(!r.ok)throw Error('missing '+u);
 const type=(r.headers.get('content-type')||'').toLowerCase();
 if(kind==='html'&&!type.includes('text/html'))throw Error('invalid portal response');
 if(kind==='asset'&&(type.includes('text/html')||type.includes('application/json')))throw Error('invalid asset '+u);
 return r;
}
async function complete(snapshot){
 if(!snapshot||!Array.isArray(snapshot.required)||!snapshot.required.length||!await caches.has(snapshot.name))return false;
 const c=await caches.open(snapshot.name);
 return (await Promise.all(snapshot.required.map(u=>c.match(u)))).every(Boolean);
}
async function prepare(d){
 // Fetch a single canonical fresh HTML response, not the requesting tab's stale asset list.
 // A separate cache is invisible until every required resource is written and verified.
 const html=await download(PORTAL,'html'), source=await html.clone().text(), required=assets(source,PORTAL);
 const name=PREFIX+Date.now()+'-'+Math.random().toString(36).slice(2), candidate=await caches.open(name);
 let published=false;
 try{
  await Promise.all(required.map(async u=>candidate.put(u,await download(u,'asset'))));
  await candidate.put(PORTAL,html.clone());await candidate.put(PORTAL_HTML,html.clone());
  // Non-critical same-origin resources from this device (fonts, images, etc.). Never let
  // an older tab replace the freshly discovered required URLs or the canonical page.
  const extras=[...new Set((Array.isArray(d.urls)?d.urls:[]).map(u=>local(u)).filter(u=>u&&!page(u)&&u!==META&&!required.includes(u)&&/\.(?:js|css|woff2?|ttf|otf|png|jpe?g|webp|svg|ico|gif)(?:\?|$)/i.test(u)))].slice(0,400);
  await Promise.allSettled(extras.map(async u=>candidate.put(u,await download(u,'asset'))));
  const next={name,previous:active?.name||null,required:[PORTAL,PORTAL_HTML,...required]};
  if(!await complete(next))throw Error('incomplete snapshot');
  // Reject a deployment which changed HTML while its referenced resources were fetched.
  if(await (await download(PORTAL,'html')).text()!==source)throw Error('release changed during preparation');
  const control=await caches.open(SHELL);
  // The pointer is published only after validation. A failed fetch or quota error leaves
  // the old pointer and all queued writes intact, including the legacy cache.
  await control.put(META,new Response(JSON.stringify(next),{headers:{'Content-Type':'application/json'}}));
  active=next;published=true;
  try{for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==name&&k!==next.previous)await caches.delete(k);}catch{}
  return true;
 }finally{if(!published)await caches.delete(name).catch(()=>{});}
}
self.addEventListener('message',event=>{
 const d=event.data||{},reply=ok=>event.ports?.[0]?.postMessage({ok,protocol:2});
 if(d.type==='offline-shell')event.waitUntil(serial(()=>prepare(d)).then(reply,()=>reply(false)));
 if(d.type==='offline-shell-status')event.waitUntil(serial(()=>complete(active)).then(reply,()=>reply(false)));
 if(d.type==='offline-clear')event.waitUntil(serial(async()=>{
  active=null;legacy=false;for(const k of await caches.keys())if(k===SHELL||k.startsWith(PREFIX))await caches.delete(k);
 }));
});
async function cached(request){
 const u=new URL(request.url),navigation=request.mode==='navigate'&&page(request.url);
 const keys=navigation?[u.origin+'/portal.html',u.origin+'/portal']:[request.url];
 for(const name of [active?.name,!navigation?active?.previous:null,legacy?SHELL:null].filter(Boolean)){
  if(!await caches.has(name))continue;
  const c=await caches.open(name);for(const k of keys){const r=await c.match(k);if(r)return r;}
 }
 return null;
}
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
 event.respondWith((async()=>{
  await shellState;
  const kept=await cached(request).catch(()=>null);
  if(kept)try{const fresh=await withTimeout(fetch(request),6000);return fresh.status>=500?kept:fresh;}catch{return kept;}
  if(request.mode==='navigate')return fetch(request).catch(()=>new Response(OFFLINE_PAGE,{headers:{'Content-Type':'text/html; charset=utf-8'}}));
  return fetch(request);
 })());
});
