// Hamnavaz for the academy portal. Nothing playable is sent until the account is checked:
// admins and teachers (academy_staff) and students with an active (non-archived) class record.
// It also carries practice assignments ({action:'assign-…'}, see assign.ts).
// bundle.json and manifest.json are built by `node hamnavaz/tools/build-gated.mjs` into ./assets.ts; the sample
// packs it makes are uploaded to the private Storage bucket hamnavaz-samples, read here with the service role.
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import {BUNDLE_JSON,MANIFEST_JSON} from './assets.ts';
import {handleAssign,Refuse} from './assign.ts';
const origins=['https://avayehezardastan.com','https://www.avayehezardastan.com','https://avaye-hezardastan.sajjadalirezaie7.chatgpt.site'];
const STAFF=new Set(['admin','teacher']);
const types:Record<string,string>={'.json':'application/json','.bin':'application/octet-stream'};
const allowed=/^(bundle|manifest\.json|pack-\d{1,2}\.bin|permit)$/;
const files:Record<string,string>={'bundle.json':BUNDLE_JSON,'manifest.json':MANIFEST_JSON};
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const cors={'Access-Control-Allow-Origin':origins.includes(origin)?origin:origins[0],'Access-Control-Allow-Headers':'apikey,content-type,authorization','Access-Control-Allow-Methods':'POST,OPTIONS','Vary':'Origin'};
 const respond=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return respond({message:'درخواست نامعتبر'},405);
 try{
  const raw=await req.text();if(raw.length>60000)return respond({message:'درخواست نامعتبر'},413);
  const input=JSON.parse(raw)??{};
  const action=typeof input.action==="string"&&input.action.startsWith("assign-")?input.action:'';
  const name=action?'':String(input.asset??'');
  if(!action&&(raw.length>200||!allowed.test(name)))return respond({message:'یافت نشد'},404);
  const token=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
  if(!token)return respond({message:'ورود لازم است'},401);
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:got,error}=await db.auth.getUser(token);
  const user=got?.user;if(error||!user)return respond({message:'ورود لازم است'},401);
  const [staff,student]=await Promise.all([
   db.from('academy_staff').select('role,teacher_id').eq('user_id',user.id),
   db.from('students').select('id').eq('user_id',user.id).is('archived_at',null).limit(1)]);
  if(staff.error||student.error)return respond({message:'ارتباط برقرار نشد'},503);
  const roles=(staff.data??[]).map(x=>String(x.role)).filter(r=>r!=='student'); // academy_staff can also list students
  // Admins and teachers; otherwise an active student who holds no other staff role (e.g. secretary).
  const ok=roles.length?roles.some(r=>STAFF.has(r)):student.data.length>0;
  if(!ok)return respond({message:'این ابزار برای مدیر، استاد و هنرجوی فعال است'},403);
  if(action){
   const staffRows=(staff.data??[]).filter(x=>String(x.role)!=='student');
   const who={uid:user.id,admin:roles.includes('admin'),staff:roles.some(r=>STAFF.has(r)),
    teacherIds:[...new Set(staffRows.filter(x=>STAFF.has(String(x.role))&&x.teacher_id).map(x=>String(x.teacher_id)))]};
   try{return respond(await handleAssign(db,who,input));}
   catch(e){if(e instanceof Refuse)return respond({message:e.message},e.status);throw e;}
  }
  if(name==='permit')return respond({ok:true});
  const file=name==='bundle'?'bundle.json':name;
  let body:BodyInit;
  if(file.endsWith('.bin')){
   const {data,error:missing}=await db.storage.from('hamnavaz-samples').download(file);
   if(missing||!data)return respond({message:'فایل صدا پیدا نشد'},503);
   body=data;
  }else body=files[file];
  return new Response(body,{headers:{...cors,'Content-Type':types[file.slice(file.lastIndexOf('.'))],'Cache-Control':'private, no-store'}});
 }catch{return respond({message:'خطا؛ دوباره تلاش کنید'},500)}
});
