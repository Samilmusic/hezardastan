const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync('dist/sw.js','utf8');
const origin='https://academy.example', html=fs.readFileSync('dist/portal.html','utf8');
const brandRef=/portal-brand\.css\?v=[^"']+/;const old=html.replace(brandRef,'portal-brand.css?v=20261231').replace(/portal-insights\.js\?v=[^"']+/,'portal-insights.js?v=20261231').replace(/offline-sync\.js\?v=[^"']+/,'offline-sync.js?v=20270107');
const urls=h=>[...h.matchAll(/(?:<script src|<link rel="stylesheet" href)="([^"]+)"/g)].map(m=>new URL(m[1],origin).href);
const page=origin+'/portal', cacheName='hz-portal-shell-v1';
function harness(){
 const storage=new Map(),network={online:true,html:old,missing:new Set(),bad:new Set(),quota:null,changeDuring:null};
 const cacheFor=async name=>{if(!storage.has(name))storage.set(name,new Map());const items=storage.get(name);
  return {match:async key=>items.get(typeof key==='string'?key:key.url)?.clone(),put:async(key,value)=>{if(network.quota&&String(key).includes(network.quota))throw Error('quota');items.set(key,value.clone());}};};
 const caches={open:cacheFor,has:async n=>storage.has(n),keys:async()=>[...storage.keys()],delete:async n=>storage.delete(n)};
 function start(){
  const listeners={};
  vm.runInNewContext(code,{self:{location:{origin},addEventListener:(name,fn)=>listeners[name]=fn,clients:{claim:async()=>{}},skipWaiting:()=>{}},URL,Response,caches,setTimeout,clearTimeout,fetch:async request=>{
   const u=typeof request==='string'?request:request.url;if(!network.online)throw Error('offline');
   if(network.missing.has(u))return new Response('missing',{status:404});
   if(network.bad.has(u))return new Response('<html>not a file</html>',{headers:{'Content-Type':'text/html'}});
   if([page,origin+'/portal.html'].includes(u))return new Response(network.html,{headers:{'Content-Type':'text/html'}});
   if(network.changeDuring&&u.includes('portal-brand.css')){network.html=network.changeDuring;network.changeDuring=null;}
   return new Response(u,{headers:{'Content-Type':u.includes('.css')?'text/css':'application/javascript'}});
  }});
  const message=async(data)=>{let result,p;listeners.message({data,ports:[{postMessage:r=>{result=r;}}],waitUntil:promise=>{p=promise;}});await p;return result?.ok;};
  const request=async(u,mode='same-origin')=>{let p;listeners.fetch({request:{method:'GET',url:u,mode},respondWith:x=>{p=x;}});return p;};
  return {message,request};
 }
 return {start,network,storage,caches};
}
test('old tab prepares entirely from current release HTML, then cold offline restart loads all required URLs',async()=>{
 const h=harness();h.network.html=html;
 let worker=h.start();assert.equal(await worker.message({type:'offline-shell',urls:urls(old),required:[page,...urls(old)]}),true);
 h.network.online=false;worker=h.start();assert.equal(await worker.message({type:'offline-shell-status'}),true);
 assert.equal(await (await worker.request(page,'navigate')).text(),html);
 for(const u of urls(html))assert.equal(await (await worker.request(u)).text(),u);
});
test('failed download or incorrect MIME does not replace the previous complete snapshot',async()=>{
 const h=harness();let w=h.start();assert.equal(await w.message({type:'offline-shell',urls:urls(old)}),true);
 const next=urls(html).find(u=>u.includes('portal-brand.css'));h.network.html=html;
 h.network.missing.add(next);assert.equal(await w.message({type:'offline-shell',urls:urls(old)}),false);
 h.network.missing.clear();h.network.bad.add(next);assert.equal(await w.message({type:'offline-shell',urls:urls(old)}),false);
 h.network.online=false;w=h.start();assert.equal(await w.message({type:'offline-shell-status'}),true);
 assert.equal(await (await w.request(page,'navigate')).text(),old);
});
test('a quota failure preserves the active snapshot, and explicit clear removes only portal caches',async()=>{
 const h=harness(),w=h.start();assert.equal(await w.message({type:'offline-shell',urls:urls(old)}),true);
 await h.caches.open('unrelated-cache');h.network.html=html;h.network.quota=html.match(brandRef)[0];
 assert.equal(await w.message({type:'offline-shell',urls:urls(old)}),false);
 h.network.online=false;let w2=h.start();assert.equal(await (await w2.request(page,'navigate')).text(),old);
 await w2.message({type:'offline-clear'});assert.equal(await h.caches.has(cacheName),false);assert.equal(await h.caches.has('unrelated-cache'),true);
 assert.equal(await w2.message({type:'offline-shell-status'}),false);
});
test('missing resource on disk invalidates readiness, not just local marker',async()=>{
 const h=harness(),w=h.start();h.network.html=html;assert.equal(await w.message({type:'offline-shell',urls:[]}),true);
 const key=[...h.storage.keys()].find(k=>k.startsWith(cacheName+'-snapshot-'));h.storage.get(key).delete(urls(html)[0]);
 assert.equal(await h.start().message({type:'offline-shell-status'}),false);
});

test('release changing during asset downloads leaves prior snapshot active',async()=>{
 const h=harness(),w=h.start();assert.equal(await w.message({type:'offline-shell',urls:[]}),true);
 h.network.html=html;h.network.changeDuring=html.replace(brandRef,'portal-brand.css?v=next-release');
 assert.equal(await w.message({type:'offline-shell',urls:[]}),false);
 h.network.online=false;assert.equal(await (await h.start().request(page,'navigate')).text(),old);
});
