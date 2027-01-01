const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const manifest=JSON.parse(fs.readFileSync('dist/portal.webmanifest','utf8'));
const html=fs.readFileSync('dist/portal.html','utf8'),js=fs.readFileSync('dist/portal-install.js','utf8');
test('portal app has separate identity, standalone start URL, scope and existing icon files',()=>{
 assert.equal(manifest.id,'/portal');assert.equal(manifest.start_url,'/portal');assert.equal(manifest.scope,'/portal');assert.equal(manifest.display,'standalone');
 assert.match(html,/rel="manifest" href="\/portal.webmanifest"/);assert.match(html,/portal-install\.js\?v=/);assert.match(html,/portal-install\.css\?v=/);
 assert.deepEqual(manifest.icons.map(i=>i.sizes),['192x192','512x512']);
 for(const i of manifest.icons)assert.ok(fs.existsSync('dist'+i.src));
});
function sandbox(standalone=false,desktop=true){
 const nodes=new Map(),events={};const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,open:false,disabled:false,handlers:{},addEventListener(k,f){this.handlers[k]=f},showModal(){this.open=true},close(){this.open=false}});return nodes.get(id)};
 let registerCount=0;
 const context={document:{getElementById:node,body:{classList:{toggle(){}}}},window:{addEventListener(k,f){events[k]=f}},matchMedia:q=>({matches:q.includes('display-mode: standalone')?standalone:q.includes('pointer: fine')?desktop:false,addEventListener(){}}),navigator:{userAgent:desktop?'Windows NT':'iPhone',serviceWorker:{register(u){assert.equal(u,'/sw.js');registerCount++;return Promise.resolve({})}}},location:{protocol:'https:'}};
 vm.runInNewContext(js,context);return {node,events,registerCount:()=>registerCount};
}
test('install help appears on desktop; browser registration does not activate offline mode',async()=>{
 const s=sandbox();assert.equal(s.node('portal-install').hidden,false);assert.equal(s.node('portal-install-confirm').hidden,true);
 s.node('portal-install').handlers.click();assert.equal(s.node('portal-install-guide').open,true);s.events.load();assert.equal(s.registerCount(),1);
 s.node('portal-install-done').handlers.click();assert.equal(s.node('portal-install-guide').open,false);
});
test('native prompt is called only on click and accepted install hides controls',async()=>{
 const s=sandbox();let prompted=0,prevented=0;s.events.beforeinstallprompt({preventDefault(){prevented++},prompt:async()=>{prompted++},userChoice:Promise.resolve({outcome:'accepted'})});
 assert.equal(prevented,1);assert.equal(prompted,0);assert.equal(s.node('portal-install-confirm').hidden,false);
 s.node('portal-install').handlers.click();await s.node('portal-install-confirm').handlers.click();assert.equal(prompted,1);assert.equal(s.node('portal-install').hidden,true);assert.equal(s.node('portal-install-guide').open,false);
});
test('dismissed prompt falls back to instructions and app mode hides install control',async()=>{
 const s=sandbox();s.events.beforeinstallprompt({preventDefault(){},prompt:async()=>{},userChoice:Promise.resolve({outcome:'dismissed'})});
 s.node('portal-install').handlers.click();await s.node('portal-install-confirm').handlers.click();assert.equal(s.node('portal-install-guide').open,true);assert.equal(s.node('portal-install-confirm').hidden,true);
 const installed=sandbox(true);assert.equal(installed.node('portal-install').hidden,true);
 const mobile=sandbox(false,false);assert.equal(mobile.node('portal-install').hidden,true);
});
