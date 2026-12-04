export const TEHRAN='Asia/Tehran';
const cache=new Map();
export const zones=[
 ['local','ساعت دستگاه من'],
 ['Europe/London','لندن'],['Europe/Berlin','برلین'],['Europe/Paris','پاریس'],
 ['Europe/Amsterdam','آمستردام'],['Europe/Stockholm','استکهلم'],
 ['America/Toronto','تورنتو'],['America/New_York','نیویورک'],
 ['America/Los_Angeles','لس‌آنجلس / ونکوور'],['Asia/Dubai','دبی'],
 ['Australia/Sydney','سیدنی'],['Asia/Tehran','تهران']
];
export function parts(date,zone) {
 if(!cache.has(zone))cache.set(zone,new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}));
 const data=Object.fromEntries(cache.get(zone).formatToParts(date).filter(x=>x.type!=='literal').map(x=>[x.type,+x.value]));
 return data;
}
export function isoDay(date,zone) {
 const a=parts(date,zone);
 return [a.year,a.month,a.day].map(x=>String(x).padStart(2,'0')).join('-');
}
export function slots(day) {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return [];
 const [year,month,d]=day.split('-').map(Number);
 if(year<2024||year>2100)return [];
 if(isoDay(new Date(Date.UTC(year,month-1,d,12)),'UTC')!==day)return [];
 return [15,18,21].map(hour=>{
   const wanted=Date.UTC(year,month-1,d,hour);
   let guess=wanted;
   for(let i=0;i<3;i++){
    const p=parts(new Date(guess),TEHRAN);
    guess+=wanted-Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);
   }
   return new Date(guess);
 });
}
