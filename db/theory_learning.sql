-- Additive, versioned self-study course. Existing academy records are untouched.
create table academy_private.theory_lessons(id text primary key, level integer not null check(level between 1 and 10), position integer not null check(position between 1 and 5), title text not null, unique(level,position));
create table academy_private.theory_questions(id text primary key,lesson_id text not null references academy_private.theory_lessons(id),level integer not null,skill text not null check(skill in('recognize','apply','listen')),payload jsonb not null);
create table academy_private.theory_attempts(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),request_key uuid not null,kind text not null check(kind in('lesson','practice','exam','placement')),level integer not null check(level between 1 and 10),lesson_id text references academy_private.theory_lessons(id),questions jsonb not null,answers jsonb,result jsonb,created_at timestamptz not null default now(),finished_at timestamptz,unique(user_id,request_key));
create index theory_attempt_owner_date on academy_private.theory_attempts(user_id,created_at desc);
create table academy_private.theory_progress(user_id uuid not null references auth.users(id),level integer not null check(level between 1 and 10),lesson_ids text[] not null default '{}',practice_passed boolean not null default false,exam_score integer,passed_at timestamptz,placement boolean not null default false,certificate_id uuid unique,primary key(user_id,level));
create table academy_private.theory_events(id bigint generated always as identity primary key,user_id uuid not null references auth.users(id),attempt_id uuid not null references academy_private.theory_attempts(id),event text not null,created_at timestamptz not null default now());
revoke all on academy_private.theory_lessons,academy_private.theory_questions,academy_private.theory_attempts,academy_private.theory_progress,academy_private.theory_events from public,anon,authenticated;
alter table academy_private.theory_lessons enable row level security;
alter table academy_private.theory_questions enable row level security;
alter table academy_private.theory_attempts enable row level security;
alter table academy_private.theory_progress enable row level security;
alter table academy_private.theory_events enable row level security;

create function academy_private.theory_allowed() returns void language plpgsql security definer set search_path='' as $$begin
 if auth.uid() is null then raise exception 'برای ذخیرهٔ پیشرفت وارد پرتال شوید';end if;
 if exists(select 1 from public.learner_profiles where user_id=auth.uid() and archived_at is not null) and not exists(select 1 from public.learner_profiles where user_id=auth.uid() and archived_at is null) then raise exception 'پروندهٔ آموزشی غیرفعال است؛ با دفتر تماس بگیرید';end if;
end$$;
revoke all on function academy_private.theory_allowed() from public;

create function academy_private.theory_dashboard() returns jsonb language plpgsql security definer set search_path='' as $$declare unlocked integer;begin
 perform academy_private.theory_allowed();
 select least(10,coalesce(max(level) filter(where passed_at is not null),0)+1) into unlocked from academy_private.theory_progress where user_id=auth.uid();
 return jsonb_build_object('unlocked',unlocked,'progress',(select coalesce(jsonb_agg(to_jsonb(p)-'user_id' order by level),'[]') from academy_private.theory_progress p where user_id=auth.uid()),'history',(select coalesce(jsonb_agg(to_jsonb(x) order by created_at desc),'[]') from(select id,kind,level,lesson_id,created_at,finished_at,result from academy_private.theory_attempts where user_id=auth.uid() order by created_at desc limit 20)x),'active',(select jsonb_build_object('id',id,'kind',kind,'level',level,'lesson_id',lesson_id,'questions',(select jsonb_agg(q-'answer'-'explanation') from jsonb_array_elements(questions)q)) from academy_private.theory_attempts where user_id=auth.uid() and finished_at is null and created_at>now()-interval '24 hours' order by created_at desc limit 1));
end$$;
revoke all on function academy_private.theory_dashboard() from public;

create function academy_private.theory_start(kind text,target_level integer,lesson_key text,request_key uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a academy_private.theory_attempts;p academy_private.theory_progress;unlocked integer;q jsonb;expected integer;begin
 perform academy_private.theory_allowed();perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,731));
 if kind not in('lesson','practice','exam','placement') or target_level not between 1 and 10 or request_key is null then raise exception 'درخواست آزمون معتبر نیست';end if;
 select * into a from academy_private.theory_attempts where user_id=auth.uid() and theory_attempts.request_key=theory_start.request_key;
 if found then
 if a.kind<>kind or a.level<>target_level or a.lesson_id is distinct from lesson_key then raise exception 'شناسهٔ تکراری با محتوای متفاوت';end if;
 if a.finished_at is not null then return jsonb_build_object('id',a.id,'result',a.result,'finished',true);end if;
 else
 select least(10,coalesce(max(level) filter(where passed_at is not null),0)+1) into unlocked from academy_private.theory_progress where user_id=auth.uid();
 if kind<>'placement' and target_level>unlocked then raise exception 'ابتدا سطح قبلی را کامل کن';end if;
 if (select count(*) from academy_private.theory_attempts where user_id=auth.uid() and created_at>now()-interval '1 hour')>=40 then raise exception 'آزمون‌های زیادی شروع شده؛ کمی بعد دوباره تلاش کن';end if;
 if kind='placement' and exists(select 1 from academy_private.theory_attempts ta where ta.user_id=auth.uid() and ta.kind='placement' and created_at>now()-interval '1 day') then raise exception 'تعیین سطح روزی یک بار در دسترس است';end if;
 if kind='lesson' and not exists(select 1 from academy_private.theory_lessons where id=lesson_key and level=target_level) then raise exception 'درس با سطح هماهنگ نیست';end if;
 if kind<>'lesson' and lesson_key is not null then raise exception 'شناسهٔ درس در این آزمون لازم نیست';end if;
 if kind='exam' then
 select * into p from academy_private.theory_progress where user_id=auth.uid() and level=target_level;
 if p.user_id is null or cardinality(p.lesson_ids)<>5 or not p.practice_passed then raise exception 'اول تمرین پنج درس و مرور سطح را کامل کن';end if;
 end if;
 if kind in('lesson','exam') then
 select jsonb_agg(payload order by random()) into q from(select distinct on(lesson_id,skill) payload from academy_private.theory_questions where level=target_level and (kind='exam' or lesson_id=lesson_key) order by lesson_id,skill,random())x;
 expected:=case when kind='lesson' then 3 else 15 end;
 elsif kind='placement' then
 select jsonb_agg(payload order by level,id) into q from(select distinct on(level,skill) level,id,payload from academy_private.theory_questions order by level,skill,random())x;expected:=30;
 else
 select jsonb_agg(payload order by random()) into q from(select payload from academy_private.theory_questions where level=target_level order by random() limit 6)x;expected:=6;
 end if;
 if coalesce(jsonb_array_length(q),0)<>expected then raise exception 'بانک سؤال این بخش کامل نیست؛ با پشتیبانی تماس بگیرید';end if;
 -- Shuffle each answer list independently; no answer key is returned before submission.
 select jsonb_agg(case when e ? 'choices' then jsonb_set(e,'{choices}',(select jsonb_agg(v order by random()) from jsonb_array_elements(e->'choices')v)) else e end) into q from jsonb_array_elements(q)e;
 insert into academy_private.theory_attempts(user_id,request_key,kind,level,lesson_id,questions) values(auth.uid(),request_key,kind,target_level,lesson_key,q) returning * into a;
 insert into academy_private.theory_events(user_id,attempt_id,event) values(auth.uid(),a.id,'started');
 end if;
 return jsonb_build_object('id',a.id,'kind',a.kind,'level',a.level,'lesson_id',a.lesson_id,'questions',(select jsonb_agg(e-'answer'-'explanation') from jsonb_array_elements(a.questions)e));
end$$;
revoke all on function academy_private.theory_start(text,integer,text,uuid) from public;

create function academy_private.theory_submit(attempt_id uuid,responses jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a academy_private.theory_attempts;q jsonb;item jsonb;feedback jsonb:='[]';correct integer:=0;score integer;passed boolean;weak text[];placement_level integer:=0;lv integer;good integer;cert uuid;begin
 perform academy_private.theory_allowed();perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,731));
 select * into strict a from academy_private.theory_attempts where id=attempt_id and user_id=auth.uid() for update;
 if a.finished_at is not null then
 if a.answers is distinct from responses then raise exception 'این آزمون قبلاً با پاسخ‌های دیگری ثبت شده است';end if;
 return a.result||jsonb_build_object('duplicate',true);end if;
 if a.created_at<now()-interval '24 hours' then raise exception 'مهلت ادامهٔ این آزمون تمام شده؛ آزمون تازه شروع کن';end if;
 if jsonb_typeof(responses) is distinct from 'object' or octet_length(responses::text)>16000 or (select count(*) from jsonb_object_keys(responses))<>jsonb_array_length(a.questions) then raise exception 'به تمام سؤال‌ها پاسخ بده';end if;
 for q in select * from jsonb_array_elements(a.questions) loop
 if not responses ? (q->>'id') or jsonb_typeof(responses->(q->>'id')) is distinct from 'string' then raise exception 'پاسخ سؤال معتبر نیست';end if;
 if responses->>(q->>'id')='__unknown__' then passed:=false;item:=to_jsonb('__unknown__'::text);
 elsif (q->>'type')='rhythm' then
 if jsonb_typeof((responses->>(q->>'id'))::jsonb) is distinct from 'array' or jsonb_array_length((responses->>(q->>'id'))::jsonb)>16 then raise exception 'الگوی ریتم معتبر نیست';end if;
 if exists(select 1 from jsonb_array_elements_text((responses->>(q->>'id'))::jsonb)v where v not in ('0.5','1','2')) then raise exception 'کشش ریتم معتبر نیست';end if;
 select to_jsonb(coalesce(sum(v::numeric),0)::numeric) into item from jsonb_array_elements_text((responses->>(q->>'id'))::jsonb)v;
 passed:=(item #>> '{}')::numeric=(q->>'answer')::numeric;
 elsif (q->>'type')='keys' then
 if exists(select 1 from unnest(string_to_array(responses->>(q->>'id'),','))v where v !~ '^[0-9]{2}$') then raise exception 'پاسخ کلاویه معتبر نیست';end if;
 select to_jsonb(string_agg(v,',' order by v::integer)) into item from(select distinct unnest(string_to_array(responses->>(q->>'id'),','))v)x;
 else item:=to_jsonb(responses->>(q->>'id'));end if;
 if q->>'type'<>'rhythm' and responses->>(q->>'id')<>'__unknown__' then passed:=(item #>> '{}')=q->>'answer';end if;
 if passed then correct:=correct+1;end if;
 feedback:=feedback||jsonb_build_array(jsonb_build_object('id',q->>'id','lesson_id',q->>'lesson_id','skill',q->>'skill','correct',passed,'answer',q->>'answer','explanation',q->>'explanation','prompt',q->>'prompt'));
 end loop;
 score:=round(100.0*correct/jsonb_array_length(a.questions));
 select array_agg(skill) into weak from(select f->>'skill' skill from jsonb_array_elements(feedback)f group by f->>'skill' having avg(case when (f->>'correct')::boolean then 1 else 0 end)<0.7)x;
 passed:=score>=80 and (a.kind<>'exam' or weak is null);
 if a.kind='lesson' then passed:=correct>=2;end if;
 if a.kind='placement' then
 for lv in 1..10 loop
 select count(*) into good from jsonb_array_elements(feedback)f join academy_private.theory_lessons l on l.id=f->>'lesson_id' where l.level=lv and (f->>'correct')::boolean;
 exit when good<>3;placement_level:=lv;
 insert into academy_private.theory_progress(user_id,level,placement,passed_at) values(auth.uid(),lv,true,now()) on conflict(user_id,level) do update set placement=case when theory_progress.certificate_id is null then true else theory_progress.placement end,passed_at=coalesce(theory_progress.passed_at,excluded.passed_at);
 end loop;passed:=placement_level>0;
 elsif passed then
 insert into academy_private.theory_progress(user_id,level) values(auth.uid(),a.level) on conflict do nothing;
 if a.kind='lesson' then update academy_private.theory_progress set lesson_ids=array(select distinct unnest(lesson_ids||a.lesson_id)) where user_id=auth.uid() and level=a.level;
 elsif a.kind='practice' then update academy_private.theory_progress set practice_passed=true where user_id=auth.uid() and level=a.level;
 elsif a.kind='exam' then update academy_private.theory_progress set passed_at=coalesce(passed_at,now()),exam_score=greatest(coalesce(exam_score,0),score),placement=false,certificate_id=coalesce(certificate_id,gen_random_uuid()) where user_id=auth.uid() and level=a.level returning certificate_id into cert;end if;
 end if;
 a.result:=jsonb_build_object('score',score,'passed',passed,'correct',correct,'total',jsonb_array_length(a.questions),'feedback',feedback,'weak_skills',coalesce(to_jsonb(weak),'[]'),'placement_level',placement_level,'certificate_id',cert);
 update academy_private.theory_attempts set answers=responses,result=a.result,finished_at=now() where id=a.id;
 insert into academy_private.theory_events(user_id,attempt_id,event) values(auth.uid(),a.id,case when passed then 'passed' else 'review_needed' end);
 return a.result;
end$$;
revoke all on function academy_private.theory_submit(uuid,jsonb) from public;

create function public.theory_dashboard() returns jsonb language sql security invoker set search_path='' as $$select academy_private.theory_dashboard()$$;
create function public.theory_start(kind text,target_level integer,lesson_key text,request_key uuid) returns jsonb language sql security invoker set search_path='' as $$select academy_private.theory_start(kind,target_level,lesson_key,request_key)$$;
create function public.theory_submit(attempt_id uuid,responses jsonb) returns jsonb language sql security invoker set search_path='' as $$select academy_private.theory_submit(attempt_id,responses)$$;
revoke all on function public.theory_dashboard(),public.theory_start(text,integer,text,uuid),public.theory_submit(uuid,jsonb) from public,anon;
grant execute on function public.theory_dashboard(),public.theory_start(text,integer,text,uuid),public.theory_submit(uuid,jsonb),academy_private.theory_dashboard(),academy_private.theory_start(text,integer,text,uuid),academy_private.theory_submit(uuid,jsonb) to authenticated;
