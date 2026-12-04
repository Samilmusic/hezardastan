import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const migration=await readFile(new URL('../db/diyar_nava_intros.sql',import.meta.url),'utf8');
const authFixture=`
create role anon;
create role authenticated;
create schema auth;
create schema academy_private;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.user_id',true),'')::uuid$$;
create function auth.jwt() returns jsonb stable language sql as $$select jsonb_build_object('email',current_setting('test.email',true))$$;
create function academy_private.is_office() returns boolean stable language sql as $$select current_setting('test.office',true)='yes'$$;
grant usage on schema auth,academy_private to anon,authenticated;
`;
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333'];
const signup="insert into public.diyar_nava_intros(display_name,audience,instrument,skill,preferred_tz,preferred_at) values ('Learner','adult','setar','first','Europe/London',now()+interval '2 days')";
test('separate learner and office access; one free request per account',async()=>{
 const path=process.env.DIYAR_PGLITE;
 const {PGlite}=await import(path?pathToFileURL(resolve(path)).href:'@electric-sql/pglite');
 const db=new PGlite();
 try{
  await db.exec(authFixture);
  for(const id of ids)await db.query('insert into auth.users(id) values ($1)',[id]);
  await db.exec(migration);
  const login=async (id,office=false)=>{
   await db.exec('reset role; set role authenticated');
   for(const [key,val] of Object.entries({'test.user_id':id,'test.email':id[0]+'@example.com','test.office':office?'yes':'no'}))await db.query('select set_config($1,$2,false)',[key,val]);
  };
  const read=async()=>(await db.query('select user_id,contact_email,status,meeting_url from public.diyar_nava_intros order by user_id')).rows;
  await db.exec('set role anon');await assert.rejects(read,{code:'42501'});
  await login(ids[0]);await db.exec(signup);
  assert.deepEqual(await read(),[{user_id:ids[0],contact_email:'1@example.com',status:'pending',meeting_url:null}]);
  await assert.rejects(()=>db.exec(signup),{code:'23505'});
  await login(ids[1]);assert.deepEqual(await read(),[]);await db.exec(signup);
  await db.exec("update public.diyar_nava_intros set status='closed'");
  assert.equal((await read())[0].status,'pending');
  await login(ids[2],true);assert.equal((await read()).length,2);
  await assert.rejects(()=>db.exec("update public.diyar_nava_intros set status='confirmed'"),{code:'23514'});
  await db.query("update public.diyar_nava_intros set status='confirmed', meeting_at=now()+interval '2 days', teacher_name='Teacher', meeting_url='https://meet.google.com/abc-defg-hij' where user_id=$1",[ids[0]]);
  await login(ids[1]);assert.equal((await read())[0].meeting_url,null);
  await login(ids[0]);assert.equal((await read())[0].meeting_url,'https://meet.google.com/abc-defg-hij');
 }finally{await db.close()}
});
test('live onboarding has no payment form or fake portal records',async()=>{
 for(const path of ['index.html','student/index.html']){
  const page=await readFile(new URL('../dist/diyar-nava/'+path,import.meta.url),'utf8');
  assert.doesNotMatch(page,/پیش‌نمایش|student@example\.com|۲۰ دلار|\$20/);
  assert.match(page,/رایگان/);
 }
 const js=await readFile(new URL('../dist/diyar-nava/student/register.mjs',import.meta.url),'utf8');
 assert.match(js,/signInWithOtp/);assert.match(js,/verifyOtp/);assert.match(js,/method:'POST'/);
});
