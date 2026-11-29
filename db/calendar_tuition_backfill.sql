-- Append only a missing fifth occurrence when the existing dates are an exact prefix.
-- Retain index meaning for existing receipts and every existing paid flag.
with expanded as (
 select t.id,array_agg(d::date order by d) as ds
 from public.monthly_tuition t join public.students s on s.id=t.student_id
 join public.academy_months m on m.key=t.month_key
 cross join lateral generate_series(m.starts_on::timestamp,m.ends_on::timestamp,interval '1 day') d
 where t.month_key>='1405/09' and s.archived_at is null and extract(dow from d)=extract(dow from t.dates[1])
 group by t.id
), targets as (
 select t.id,e.ds from public.monthly_tuition t join expanded e on e.id=t.id
 where cardinality(t.dates)=4 and cardinality(e.ds)=5 and t.dates=e.ds[1:4]
)
update public.monthly_tuition t set dates=x.ds,paid=t.paid||false from targets x where t.id=x.id;
-- Reprice absences with the same audited mechanism as completed sessions.
do $fix$ declare t record;begin
 for t in select distinct mt.id from public.monthly_tuition mt join public.academy_months m on m.key=mt.month_key
 join public.sessions c on c.student_id=mt.student_id and (c.starts_at at time zone 'Asia/Tehran')::date between m.starts_on and m.ends_on
 where mt.published and c.status='absent' loop
 perform academy_private.reprice_teacher_month(t.id,'student_absence_share_policy');end loop;
end $fix$;
