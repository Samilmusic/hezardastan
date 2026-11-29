-- Calendar-based tuition and discounted teacher earnings for student absences.
-- Existing receipt amounts, settled payments, attendance and payroll are retained.
alter table public.monthly_tuition add column credit_session_count integer not null default 4 check(credit_session_count between 4 and 5);
alter table public.monthly_tuition drop constraint monthly_tuition_dates_check;
alter table public.monthly_tuition drop constraint monthly_tuition_paid_check;
alter table public.monthly_tuition add constraint monthly_tuition_dates_check check(cardinality(dates) between 4 and 5);
alter table public.monthly_tuition add constraint monthly_tuition_paid_check check(cardinality(paid)=cardinality(dates) and array_position(paid,null) is null);

CREATE OR REPLACE FUNCTION academy_private.enrollment_action(op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.enrollment_requests;t public.monthly_tuition;p public.monthly_receipts;s public.students;sid uuid;tid uuid;m public.academy_months;ds date[];flags boolean[];sl int[];n int;discount numeric;price bigint;begin
if auth.uid() is null then raise exception 'ورود لازم است';end if;
if op in('approve','reject','month','review') and not academy_private.is_admin() then raise exception 'فقط مدیر مجاز است';end if;
if op in('approve','reject') then
 select * into strict r from public.enrollment_requests where id=(data->>'id')::uuid for update;
 if r.status<>'pending' then raise exception 'این درخواست قبلاً بررسی شده است';end if;
 if op='reject' then update public.enrollment_requests set status='rejected',review_note=data->>'note',reviewed_at=now() where id=r.id;
 else
 tid:=(data->>'teacher_id')::uuid;
 if not exists(select 1 from public.teachers where id=tid and (data->>'subject')=any(subjects)) then raise exception 'رشته و استاد هماهنگ نیستند';end if;
 if (data->>'weekday')::int not between 0 and 6 or extract(minute from (data->>'class_time')::time)::int%(case when academy_private.class_minutes(tid,data->>'subject')=30 then 10 else 20 end)<>0 or extract(second from (data->>'class_time')::time)<>0 then raise exception 'زمان باید در گام‌های ۲۰ دقیقه باشد';end if;
 select * into s from public.students where national_id=r.national_id order by (teacher_id=tid and subject=data->>'subject') desc,created_at,id limit 1 for update;
 if found then
 if s.archived_at is not null then raise exception 'هنرجو حذف شده است؛ ابتدا بازیابی کنید';end if;
 if exists(select 1 from public.academy_staff where user_id=s.user_id) then raise exception 'پرونده به حساب کارکنان متصل است؛ بررسی هویت لازم است';end if;
 update public.students set user_id=r.user_id,teacher_id=tid,subject=data->>'subject',weekday=(data->>'weekday')::int,class_time=(data->>'class_time')::time where id=s.id returning id into sid;
 else
 insert into public.students(user_id,first_name,last_name,father_name,national_id,mobile,birth_date,home_phone,address,teacher_id,subject,weekday,class_time,rules_accepted_at) values(r.user_id,r.details->>'first_name',r.details->>'last_name',r.details->>'father_name',r.national_id,r.details->>'mobile',(r.details->>'birth_date')::date,r.details->>'home_phone',r.details->>'address',tid,data->>'subject',(data->>'weekday')::int,(data->>'class_time')::time,now()) returning id into sid;
 end if;
 update public.enrollment_requests set status='approved',student_id=sid,review_note=coalesce(data->>'note',''),reviewed_at=now() where id=r.id;
 end if;
 insert into public.academy_activity(actor,action,entity_id,details) values(auth.uid(),op,r.id,data);return jsonb_build_object('student_id',sid);
elsif op='month' then
 discount:=case when data ? 'discount_percent' then (data->>'discount_percent')::numeric else null end;
 if data ? 'discount_percent' and (discount is null or discount<0 or discount>100 or discount<>round(discount,2)) then raise exception 'درصد تخفیف باید بین صفر و صد و حداکثر دو رقم اعشار باشد';end if;
 sid:=(data->>'student_id')::uuid;select * into strict s from public.students where id=sid for update;if s.archived_at is not null then raise exception 'برای هنرجوی حذف‌شده شهریه جدید ثبت نکنید';end if;select * into strict m from public.academy_months where key=data->>'month_key';
 select array_agg(d::date order by d) into ds from(select d from generate_series(m.starts_on::timestamp,m.ends_on::timestamp,interval '1 day') d where extract(dow from d)=s.weekday order by d) q;
 select array_agg(value::boolean order by ordinality) into flags from jsonb_array_elements_text(data->'paid') with ordinality;
 if cardinality(flags) not between 4 and cardinality(ds) or array_position(flags,null) is not null then raise exception 'وضعیت پرداخت تمام جلسات تقویم لازم است';end if; if cardinality(flags)<cardinality(ds) then flags:=flags||array_fill(false,array[cardinality(ds)-cardinality(flags)]);end if;
 if discount=100 then flags:=array_fill(true,array[cardinality(ds)]);end if;select * into t from public.monthly_tuition where student_id=sid and month_key=m.key for update;
 price:=coalesce((data->>'session_price')::bigint,t.session_price,s.session_price);if price not between 1000 and 10000000 then raise exception 'مبلغ جلسه معتبر نیست';end if;
 if found then
 if exists(select 1 from public.monthly_receipts where tuition_id=t.id and status in('approved','pending')) then raise exception 'ماه دارای رسید است؛ ابتدا رسید را بررسی کنید و از دوباره‌شماری جلوگیری کنید';end if;
 update public.monthly_tuition set dates=ds,session_price=price,discount_percent=coalesce(discount,t.discount_percent),paid=flags,published=true,note=coalesce(data->>'note','') where id=t.id returning id into tid;
 else insert into public.monthly_tuition(student_id,month_key,dates,paid,published,session_price,discount_percent,note,credit_session_count) values(sid,m.key,ds,flags,true,price,coalesce(discount,0),coalesce(data->>'note',''),cardinality(ds)) returning id into tid;end if;
 if data ? 'session_price' then update public.students set session_price=price where id=sid;end if;
 insert into public.academy_activity(actor,action,entity_id,details) values(auth.uid(),op,tid,data||jsonb_build_object('session_price',price,'previous_session_price',t.session_price));return jsonb_build_object('id',tid);
elsif op='submit' then
 select * into strict t from public.monthly_tuition where id=(data->>'id')::uuid and published for update;
 if not exists(select 1 from public.students where id=t.student_id and user_id=auth.uid()) then raise exception 'فقط پرونده خودتان';end if;
 select array_agg(v::int order by v::int) into sl from (select distinct value v from jsonb_array_elements_text(data->'slots')) q;
 if coalesce(cardinality(sl),0)<1 or exists(select 1 from unnest(sl) k where k not between 1 and cardinality(t.dates) or t.paid[k]) then raise exception 'جلسات انتخابی نامعتبر یا پرداخت‌شده‌اند';end if;
 if exists(select 1 from public.monthly_receipts where tuition_id=t.id and status='pending' and slots&&sl) then raise exception 'برای این جلسات رسید در انتظار دارید';end if;
 insert into public.monthly_receipts(tuition_id,user_id,slots,amount,method,reference) values(t.id,auth.uid(),sl,cardinality(sl)*(round(t.session_price*(100-t.discount_percent)/100)-t.notex_credit/t.credit_session_count),data->>'method',btrim(data->>'reference')) returning id into tid;
 insert into public.academy_activity(actor,action,entity_id) values(auth.uid(),'receipt_submitted',tid);return jsonb_build_object('id',tid);
elsif op='review' then
 select * into strict p from public.monthly_receipts where id=(data->>'id')::uuid for update;
 if p.status<>'pending' then raise exception 'رسید قبلاً بررسی شده است';end if;
 select * into strict t from public.monthly_tuition where id=p.tuition_id for update;
 if data->>'status' not in('approved','rejected') then raise exception 'وضعیت نامعتبر';end if;
 if data->>'status'='approved' then foreach n in array p.slots loop if t.paid[n] then raise exception 'این جلسه قبلاً تسویه شده است';end if;t.paid[n]:=true;end loop;update public.monthly_tuition set paid=t.paid where id=t.id;end if;
 update public.monthly_receipts set status=data->>'status',note=coalesce(data->>'note',''),reviewed_at=now(),reviewed_by=auth.uid() where id=p.id;
 insert into public.academy_activity(actor,action,entity_id,details) values(auth.uid(),'receipt_review',p.id,data);return '{}';
end if;raise exception 'عملیات نامعتبر';end$function$

;
CREATE OR REPLACE FUNCTION academy_private.learner_action(op text, data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare source public.students;p public.learner_profiles;course uuid;tuition jsonb;reason text;begin
if auth.uid() is null or not academy_private.is_admin() then raise exception 'فقط مدیر مجاز است';end if;
select * into strict source from public.students where id=(data->>'student_id')::uuid;
select * into strict p from public.learner_profiles where id=source.profile_id for update;
if op='add_class' then
 if p.archived_at is not null then raise exception 'هنرجو حذف شده است؛ ابتدا بازیابی کنید';end if;
 if jsonb_typeof(data->'paid') is distinct from 'array' then raise exception 'وضعیت جلسات ماه لازم است';end if;
 if jsonb_array_length(data->'paid') not between 4 and 5 or exists(select 1 from jsonb_array_elements(data->'paid') v where jsonb_typeof(v)<>'boolean') then raise exception 'وضعیت پرداخت معتبر لازم است';end if;
 if nullif(data->>'month_key','') is null then raise exception 'ماه شهریه را انتخاب کنید';end if;
 insert into public.students(profile_id,user_id,national_id,first_name,last_name,father_name,mobile,birth_date,home_phone,address,email,rules_accepted_at,teacher_id,subject,weekday,class_time,opening_note)
 values(p.id,p.user_id,p.national_id,source.first_name,source.last_name,source.father_name,source.mobile,source.birth_date,source.home_phone,source.address,source.email,source.rules_accepted_at,(data->>'teacher_id')::uuid,data->>'subject',(data->>'weekday')::int,(data->>'class_time')::time,'کلاس جدید؛ ماندهٔ قبلی منتقل نشده است') returning id into course;
 tuition:=academy_private.enrollment_action('month',jsonb_build_object('student_id',course,'month_key',data->>'month_key','discount_percent',coalesce(data->'discount_percent','0'::jsonb),'paid',data->'paid','session_price',data->'session_price','note',coalesce(data->>'note','')));
 insert into public.academy_activity(actor,action,entity_id,details) values(auth.uid(),'add_class',p.id,jsonb_build_object('student_name',source.first_name||' '||source.last_name,'class_id',course,'teacher_id',data->>'teacher_id','month_key',data->>'month_key'));
 return jsonb_build_object('student_id',course,'profile_id',p.id,'tuition_id',tuition->>'id');
elsif op in('archive','restore') then
 reason:=btrim(coalesce(data->>'reason',''));if length(reason) not between 3 and 1000 then raise exception 'دلیل را بین ۳ تا ۱۰۰۰ حرف وارد کنید';end if;
 if op='archive' then
  if p.archived_at is not null then raise exception 'هنرجو قبلاً حذف شده است';end if;
  update public.learner_profiles set archived_at=now(),archived_by=auth.uid(),archive_reason=reason where id=p.id;
  update public.students set archived_at=now() where profile_id=p.id;
 else
  if p.archived_at is null then raise exception 'هنرجو فعال است';end if;
  update public.learner_profiles set archived_at=null,archived_by=null,archive_reason=null where id=p.id;
  update public.students set archived_at=null where profile_id=p.id;
 end if;
 insert into public.academy_activity(actor,action,entity_id,details) values(auth.uid(),case when op='archive' then 'archive_student' else 'restore_student' end,p.id,jsonb_build_object('student_name',source.first_name||' '||source.last_name,'reason',reason,'class_count',(select count(*) from public.students where profile_id=p.id)));
 return jsonb_build_object('profile_id',p.id);
end if;raise exception 'عملیات نامعتبر';end $function$

;
CREATE OR REPLACE FUNCTION public.approve_enrollment_with_tuition(data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare approved jsonb; tuition jsonb;
begin
 if jsonb_typeof(data->'paid') is distinct from 'array' then
  raise exception 'وضعیت جلسات ماه را مشخص کنید';
 end if;
 if jsonb_array_length(data->'paid') not between 4 and 5 or exists (
  select 1 from jsonb_array_elements(data->'paid') value
  where jsonb_typeof(value) <> 'boolean'
 ) then raise exception 'وضعیت جلسات ماه باید پرداخت‌شده یا پرداخت‌نشده باشد';end if;
 if nullif(data->>'month_key','') is null then raise exception 'ماه شهریه را انتخاب کنید';end if;
 approved := academy_private.enrollment_action('approve',data);
 tuition := academy_private.enrollment_action('month',jsonb_build_object(
  'student_id',approved->>'student_id','month_key',data->>'month_key',
  'discount_percent',coalesce(data->'discount_percent','0'::jsonb),'paid',data->'paid','session_price',data->'session_price','note',coalesce(data->>'note','')));
 return approved || jsonb_build_object('tuition_id',tuition->>'id');
end $function$

;
CREATE OR REPLACE FUNCTION public.session_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare t public.monthly_tuition;i int;credits int;debt bigint;begin
if TG_OP='UPDATE' and (to_jsonb(new)-'teacher_share')=(to_jsonb(old)-'teacher_share') and exists(select 1 from academy_private.teacher_share_reprice_context x where x.tx=txid_current() and x.session_id=old.id) then
 new.teacher_share:=case when new.status in ('completed','absent') then academy_private.discounted_teacher_share(new.student_id,new.starts_at) else 0 end;return new;
end if;
if TG_OP='UPDATE' and old.status<>'scheduled' then
 if old.status<>'absent' or new.status<>'completed' or not academy_private.is_admin() or not exists(select 1 from academy_private.attendance_correction_context where tx=txid_current() and session_id=old.id and actor=auth.uid()) or (to_jsonb(new)-array['status','teacher_share']) is distinct from (to_jsonb(old)-array['status','teacher_share']) then raise exception 'جلسه نهایی فقط از مسیر اصلاح حضور مدیر قابل تغییر است';end if;
end if;
if new.status in('completed','absent') then
 perform 1 from public.students where id=new.student_id for update;
 select mt.* into t from public.monthly_tuition mt join public.academy_months m on m.key=mt.month_key where mt.student_id=new.student_id and mt.published and (new.starts_at at time zone 'Asia/Tehran')::date between m.starts_on and m.ends_on;
 if found then i:=array_position(t.dates,(new.starts_at at time zone 'Asia/Tehran')::date);if i is null or not t.paid[i] then raise exception 'شهریه این جلسه تأیید نشده است';end if;
 else
 if exists(select 1 from public.monthly_tuition where student_id=new.student_id) then raise exception 'جدول شهریه این ماه هنوز تأیید نشده است';end if;
 select s.opening_credit+coalesce((select sum(p.terms*4) from public.payments p where p.student_id=s.id and p.status='approved' and p.purpose='tuition'),0)-(select count(*) from public.sessions c where c.student_id=s.id and c.status in('completed','absent') and c.id<>new.id),s.opening_debt-coalesce((select sum(p.amount) from public.payments p where p.student_id=s.id and p.status='approved' and p.purpose='opening_debt'),0) into credits,debt from public.students s where s.id=new.student_id;
 if credits<=0 or debt>0 then raise exception 'شهریه تأییدشده کافی نیست';end if;
 end if;
end if;new.teacher_share:=case when new.status in ('completed','absent') then academy_private.discounted_teacher_share(new.student_id,new.starts_at) else 0 end;return new;end$function$

;
CREATE OR REPLACE FUNCTION public.payroll_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare earned bigint;paid bigint;begin
 perform pg_advisory_xact_lock(hashtext(new.teacher_id::text));
 select coalesce(sum(c.teacher_share),0) into earned from public.sessions c join public.students s on s.id=c.student_id
 left join public.session_instructors i on i.session_id=c.id where c.status in ('completed','absent') and coalesce(i.teacher_id,s.teacher_id)=new.teacher_id;
 select coalesce(sum(p.amount),0) into paid from public.payroll p where p.teacher_id=new.teacher_id;
 if new.amount>earned-paid then raise exception 'مبلغ بیشتر از دستمزد تسویه‌نشده استاد است';end if;return new;
end$function$

;
CREATE OR REPLACE FUNCTION academy_private.reprice_teacher_month(target_tuition uuid, why text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t public.monthly_tuition;m public.academy_months;s public.sessions;new_share bigint;n integer:=0;
begin
 select * into strict t from public.monthly_tuition where id=target_tuition;
 if not t.published then return 0;end if;
 select * into strict m from public.academy_months where key=t.month_key;
 -- Archived classes remain immutable. New tuition and attendance for them are already forbidden.
 if not exists(select 1 from public.students where id=t.student_id and archived_at is null) then return 0;end if;
 for s in select c.* from public.sessions c where c.student_id=t.student_id and c.status in ('completed','absent')
 and (c.starts_at at time zone 'Asia/Tehran')::date between m.starts_on and m.ends_on order by c.id for update loop
  new_share:=academy_private.discounted_teacher_share(s.student_id,s.starts_at);
  if new_share=s.teacher_share then continue;end if;
  insert into academy_private.teacher_share_reprice_context values(txid_current(),s.id);
  update public.sessions set teacher_share=new_share where id=s.id;
  delete from academy_private.teacher_share_reprice_context where tx=txid_current() and session_id=s.id;
  insert into academy_private.teacher_share_revisions(session_id,tuition_id,actor,previous_share,new_share,session_price,discount_percent,reason)
  values(s.id,t.id,auth.uid(),s.teacher_share,new_share,t.session_price,t.discount_percent,why);
  insert into public.academy_activity(actor,action,entity_id,details) values(auth.uid(),'teacher_share_recalculated',s.id,
  jsonb_build_object('tuition_id',t.id,'month_key',t.month_key,'before_share',s.teacher_share,'after_share',new_share,'session_price',t.session_price,'discount_percent',t.discount_percent,'reason',why));
  n:=n+1;
 end loop;return n;
end$function$

;
CREATE OR REPLACE FUNCTION academy_private.notex_quote(kind text, data jsonb, ignore_request uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare policy public.notex_policy;s public.students;m public.monthly_tuition;item public.notex_catalog;n integer;cash bigint:=0;points bigint;value bigint;avg_score numeric;ids uuid[];keys text[]:='{}';dates date[]:='{}';first_paid date;last_paid date;receipt_cash bigint;expected bigint;
begin
 if auth.uid() is null then raise exception 'ورود لازم است';end if;select * into strict policy from public.notex_policy where id; if not policy.enabled then raise exception 'ثبت درخواست نوتکس موقتاً متوقف است';end if;
 select * into strict s from public.students where id=(data->>'student_id')::uuid and archived_at is null;
 if not(academy_private.is_admin() or (s.user_id=auth.uid() and not exists(select 1 from public.academy_staff where user_id=auth.uid()))) then raise exception 'فقط کلاس خود هنرجو یا مدیر';end if;
 if kind in('prepaid','ontime','grade') then
 select array_agg(distinct v::uuid) into ids from jsonb_array_elements_text(data->'tuition_ids') v;n:=coalesce(cardinality(ids),0);
 if (kind='prepaid' and n not in(2,3,4,12)) or (kind<>'prepaid' and n<>1) then raise exception 'تعداد ماه‌های انتخابی معتبر نیست';end if;
 for m in select * from public.monthly_tuition where id=any(ids) order by month_key loop
 if m.student_id<>s.id or not m.published then raise exception 'ماه متعلق به این کلاس نیست یا منتشر نشده';end if;
 if kind='grade' then
 select avg(r.score),count(distinct r.lesson_date) into avg_score,n from public.lesson_reviews r join public.sessions c on c.id=r.session_id and c.student_id=r.student_id and c.status='completed' where r.student_id=s.id and r.lesson_date=any(m.dates) and r.lesson_date=(c.starts_at at time zone 'Asia/Tehran')::date and r.lesson_date<=(now() at time zone 'Asia/Tehran')::date;
 if n<>cardinality(m.dates) or avg_score<8 then raise exception 'تمام جلسات ماه برگزارشده با ارزیابی میانگین حداقل ۸ لازم است';end if;
 points:=case when avg_score>=9 then 40 else 20 end;value:=points*1000;keys:=array_append(keys,'grade:'||m.id::text);
 else
 if m.paid<>array_fill(true,array[cardinality(m.dates)]) then raise exception 'شهریه تمام جلسات ماه باید تأیید شده باشد';end if;
 expected:=cardinality(m.dates)*(round(m.session_price*(100-coalesce(m.discount_percent,0))/100.0)-m.notex_credit/m.credit_session_count);
 select coalesce(sum(r.amount),0),min((r.created_at at time zone 'Asia/Tehran')::date),max((r.created_at at time zone 'Asia/Tehran')::date) into receipt_cash,first_paid,last_paid from public.monthly_receipts r where r.tuition_id=m.id and r.status='approved' and r.reviewed_at is not null;
 if receipt_cash<>expected or last_paid>(select min(d) from unnest(m.dates) d) then raise exception 'رسید نقدی کامل و به‌موقع تأییدشده برای این ماه لازم است؛ تسویه دستی کافی نیست';end if;
 cash:=cash+receipt_cash;keys:=array_append(keys,'payment:'||m.id::text);select array_append(dates,starts_on) into dates from public.academy_months where key=m.month_key;
 end if;
 end loop;
 if cardinality(keys)<>cardinality(ids) then raise exception 'ماه یافت نشد';end if;
 if kind='prepaid' then
 -- All months must belong to one advance purchase, before the first month starts.

 if (select count(*) from public.academy_months where starts_on between (select min(x) from unnest(dates)x) and (select max(x) from unnest(dates)x))<>cardinality(ids) then raise exception 'ماه‌ها باید پیوسته باشند';end if;
 if exists(select 1 from public.monthly_receipts r where r.tuition_id=any(ids) and r.status='approved' and (r.created_at at time zone 'Asia/Tehran')::date>(select min(x) from unnest(dates)x)) then raise exception 'پرداخت باید پیش از شروع اولین ماه بسته باشد';end if;
 points:=floor(case cardinality(ids) when 2 then cash*policy.prepaid2 when 3 then cash*policy.prepaid3 when 4 then cash*policy.prepaid4 when 12 then cash/12.0 end/1000);value:=points*1000;
 elsif kind='ontime' then points:=20;value:=20000;end if;
 elsif kind in('cafe','studio') then
 select * into strict item from public.notex_catalog where id=(data->>'catalog_id')::uuid and active and notex_catalog.kind=notex_quote.kind;
 points:=case when kind='cafe' then ceil(item.price/1000.0) else (data->>'points')::bigint end;value:=points*case when kind='studio' then 2000 else 1000 end;
 if points<=0 or value>item.price or (kind='studio' and value>floor(item.price*policy.studio_cap)) then raise exception 'تعداد امتیاز از سقف مجاز مصرف استودیو بیشتر است';end if;
 if kind='cafe' and not exists(select 1 from public.academy_months where (now() at time zone 'Asia/Tehran')::date between starts_on and ends_on) then raise exception 'تقویم ماه جاری تعریف نشده است';end if;
 if kind='cafe' and points+coalesce((select sum(q.points) from public.notex_requests q where q.id is distinct from ignore_request and q.profile_id=s.profile_id and q.kind='cafe' and q.status<>'rejected' and (q.created_at at time zone 'Asia/Tehran')::date between (select starts_on from public.academy_months where (now() at time zone 'Asia/Tehran')::date between starts_on and ends_on) and (select ends_on from public.academy_months where (now() at time zone 'Asia/Tehran')::date between starts_on and ends_on)),0)>policy.cafe_monthly then raise exception 'سقف ماهانه کافه تکمیل شده است';end if;
 elsif kind='tuition' then
 select * into strict m from public.monthly_tuition where id=(data->>'tuition_id')::uuid and student_id=s.id and published;
 if m.paid<>array_fill(false,array[cardinality(m.dates)]) or exists(select 1 from public.monthly_receipts where tuition_id=m.id and status in('pending','approved')) then raise exception 'ماه دارای پرداخت یا رسید است؛ ماه آینده بدون رسید انتخاب شود';end if;
 points:=(data->>'points')::bigint;value:=points*1000;expected:=cardinality(m.dates)*(round(m.session_price*(100-coalesce(m.discount_percent,0))/100.0)-m.notex_credit/m.credit_session_count);
 if points<=0 or value>floor(expected*policy.tuition_cap) or expected-value<greatest(1200000,cardinality(m.dates)*m.session_price*0.75) then raise exception 'تعداد امتیاز از سقف مجاز شهریه این ماه بیشتر است';end if;keys:=array_append(keys,'redeem:'||m.id::text);
 else raise exception 'نوع عملیات معتبر نیست';end if;
 if points is null or points<=0 then raise exception 'امتیاز معتبر نیست';end if;
 if exists(select 1 from academy_private.notex_sources where source_key=any(keys) and request_id is distinct from ignore_request) then raise exception 'برای این ماه قبلاً پاداش یا مصرف رزرو شده است';end if;
 return jsonb_build_object('student_id',s.id,'profile_id',s.profile_id,'kind',kind,'points',points,'value_toman',value,'source_keys',keys,'data',data,'catalog_name',item.name,'price',item.price,'remaining_cash',item.price-value);
end$function$

;
CREATE OR REPLACE FUNCTION academy_private.notex_grade_queue()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.students;m public.monthly_tuition;average numeric;n integer;points bigint;rid uuid;q jsonb;k text;payload jsonb;
begin
 select * into s from public.students where id=new.student_id and archived_at is null;
 if not found or s.user_id is null or not exists(select 1 from public.notex_policy where id and enabled) then return new;end if;
 perform pg_advisory_xact_lock(hashtextextended(s.profile_id::text,28));
 for m in select * from public.monthly_tuition where student_id=s.id and published and new.lesson_date=any(dates) loop
 k:='grade:'||m.id::text;if exists(select 1 from academy_private.notex_sources where source_key=k) then continue;end if;
 select avg(r.score),count(distinct r.lesson_date) into average,n from public.lesson_reviews r join public.sessions c on c.id=r.session_id and c.student_id=r.student_id and c.status='completed' where r.student_id=s.id and r.lesson_date=any(m.dates) and r.lesson_date=(c.starts_at at time zone 'Asia/Tehran')::date and r.lesson_date<=(now() at time zone 'Asia/Tehran')::date;
 if n<>cardinality(m.dates) or average<8 then continue;end if;
 points:=case when average>=9 then 40 else 20 end;
 payload:=jsonb_build_object('student_id',s.id,'tuition_ids',jsonb_build_array(m.id));
 q:=jsonb_build_object('student_id',s.id,'profile_id',s.profile_id,'kind','grade','points',points,'value_toman',points*1000,'source_keys',jsonb_build_array(k),'data',payload,'catalog_name',null,'price',null,'remaining_cash',null);
 insert into public.notex_requests(user_id,profile_id,student_id,kind,data,points,value_toman,request_key) values(s.user_id,s.profile_id,s.id,'grade',q,points,points*1000,gen_random_uuid()) returning id into rid;
 insert into academy_private.notex_sources values(k,rid);
 insert into public.academy_activity(actor,action,entity_id,details) values(auth.uid(),'notex_grade_queued',rid,jsonb_build_object('student_id',s.id,'points',points));
 end loop;return new;
end$function$
;
