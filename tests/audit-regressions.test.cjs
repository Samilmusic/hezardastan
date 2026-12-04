const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const read=n=>fs.readFileSync('dist/'+n,'utf8');

test('offline logout closes personal views, clears only portal storage and ignores a stale token event',async()=>{
 const fields=new Map();
 const saved={ 'avaye-hezardastan.session.v1':'app token','avaye-hezardastan.session.v1-user':'app user','other-preference':'keep' };
 Object.defineProperties(saved,{getItem:{value:k=>saved[k]??null},setItem:{value:(k,v)=>saved[k]=v},removeItem:{value:k=>delete saved[k]}});
 let notify, checked=0;const auth={getSession:async()=>{checked++;return {data:{session:null}}},signOut:async()=>({error:Error('offline')}),onAuthStateChange:cb=>{notify=cb;}};
 const output=[];
 const globals={window:{addEventListener(){}},document:{addEventListener(){}},localStorage:saved,sessionStorage:{removeItem(){}},
  AcademyAuth:{createPortalAuth:()=>auth},SUPABASE_ENDPOINT:'https://example.invalid',KEY:'not-a-real-key',
  '$':id=>{if(!fields.has(id))fields.set(id,{});return fields.get(id);},setInterval(){},setTimeout(){},
  db:{students:[{id:'fake'}]},toast:t=>output.push(t),login(){},page:'dashboard',uid:'fake',token:'app token',role:'admin',
  learnerListMode:'active',admin:true,office:true,currentTeacherId:null,modal:{open:false},render(){},reload(){},};
 vm.createContext(globals);vm.runInContext(read('portal-session.js'),globals);
 await vm.runInContext('portalRestoreTask',globals);
 await vm.runInContext('portalSignOut()',globals);
 assert.equal(globals.role,'guest');assert.equal(globals.token,null);assert.equal(globals.db.students.length,0);
 assert.equal(saved['avaye-hezardastan.session.v1'],undefined); assert.equal(saved['avaye-hezardastan.session.v1-user'],undefined);
 assert.equal(saved['other-preference'],'keep');assert.match(output.at(-1),/پایان نشست در سرور تأیید نشد/);
 notify('TOKEN_REFRESHED',{access_token:'stale',user:{id:'fake'}});
 await vm.runInContext('portalRestore()',globals);
 assert.equal(globals.token,null);assert.equal(checked,1);
});

test('public copy and navigation use academy names and point to complete sections',()=>{
 const home=read('index.html'),courses=read('courses.html'),learn=read('learning.html');
 assert.ok(home.indexOf('id="discover"')<home.indexOf('id="qe-title"'));
 assert.match(home,/discover-trigger" type="button">کشف مسیر موسیقی/);
 for(const id of ['iran','world','voice','art']){
   assert.match(courses, new RegExp('href="#world-'+id+'"'));
   assert.match(courses,new RegExp('id="world-'+id+'"[^>]+aria-labelledby="world-'+id+'-title"'));
   assert.match(courses,new RegExp('id="world-'+id+'-title"'));
 }
 assert.match(learn,/href="theory.html"/);
 assert.doesNotMatch(read('enrollment.js'),/رمز اولیه همان شماره موبایل/);
 for(const f of ['index.html','courses.html','learning.html','portal.html','theory.html','enrollment.js','hezarava-assistant.js','bell-review.js'])
   assert.doesNotMatch(read(f),/chatgpt|openai|anthropic|\bclaude\b|کلاود|چت.?جی.?پی.?تی/i);
});
