const endpoint="https://azastzjxnzjaloxmnbfd.supabase.co", key="sb_publishable_BPYP79Lh70nWiwxExhRBvw_dRgVsed7";
const separate={getItem:k=>localStorage.getItem('diyar:'+k),setItem:(k,v)=>localStorage.setItem('diyar:'+k,v),removeItem:k=>localStorage.removeItem('diyar:'+k)};
export const authFor=(office=false)=>AcademyAuth.createPortalAuth(endpoint,key,office?{}:{storage:separate});
export async function request(auth,path,options={}){
 const {data,error}=await auth.getSession();
 if(error||!data.session)throw Object.assign(new Error('برای ادامه دوباره وارد شوید.'),{status:401});
 const response=await fetch(endpoint+'/rest/v1/'+path,{method:options.method||'GET',credentials:'omit',cache:'no-store',headers:{apikey:key,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json',Prefer:'return=representation'},body:options.body?JSON.stringify(options.body):undefined});
 const payload=await response.json().catch(()=>null);
 if(!response.ok)throw Object.assign(new Error('ارتباط با سامانه برقرار نشد. دوباره تلاش کنید.'),{status:response.status,code:payload?.code});
 return payload;
}
export const normalizeCode=value=>value.replace(/[۰-۹]/g,x=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(x)).replace(/[٠-٩]/g,x=>'٠١٢٣٤٥٦٧٨٩'.indexOf(x)).replace(/\s/g,'');
export const instrumentNames={unsure:'هنوز انتخاب نکردم',setar:'سه‌تار',tar:'تار',santur:'سنتور',ney:'نی',kamancheh:'کمانچه',daf:'دف',tombak:'تمبک',piano:'پیانو',guitar:'گیتار',violin:'ویولن'};
export const states={pending:'در انتظار هماهنگی',confirmed:'زمان جلسه تأیید شد',completed:'جلسهٔ آشنایی برگزار شد',closed:'درخواست بسته شد'};
export function formatTime(iso,timeZone){
 if(!iso)return 'تعیین نشده';
 const date=new Date(iso); if(!Number.isFinite(+date))return 'تعیین نشده';
 const opts={dateStyle:'full',timeStyle:'short'};
 try{return new Intl.DateTimeFormat('fa-IR',{...opts,timeZone}).format(date)}catch{return new Intl.DateTimeFormat('fa-IR',{...opts,timeZone:'Asia/Tehran'}).format(date)}
}
export const safeMeeting=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(u.hostname==='meet.google.com'||u.hostname==='zoom.us'||/^[a-z0-9-]+\.zoom\.us$/.test(u.hostname))?u.href:null}catch{return null}};
