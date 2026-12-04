-- Vary internal IDs for visual rhythm choices without changing correct patterns.
-- The twelve original official items are the only eligible rows.
-- Existing attempts own independent snapshots and are intentionally untouched.
with targets(id, correct_slot) as (
 values ('3-2-listen-1',1), ('3-2-listen-2',2), ('3-2-listen-3',0),
        ('3-3-listen-1',1), ('3-3-listen-2',2), ('3-3-listen-3',0),
        ('4-5-listen-1',1), ('4-5-listen-2',2), ('4-5-listen-3',0),
        ('10-1-listen-1',1), ('10-1-listen-2',2), ('10-1-listen-3',0)
), remap as (
 select q.id,t.correct_slot,q.payload->'choice_visuals' as original
 from academy_private.theory_questions q
 join targets t using (id)
 where q.payload->>'answer'='الف'
   and q.payload->'choices'='["الف","ب","ج"]'::jsonb
   and (q.payload->'choice_visuals') ?& array['الف','ب','ج']
), replacement as (
 select id,jsonb_build_object(
  'answer','rhythm-'||(correct_slot+1)::text,
  'choices',jsonb_build_array('rhythm-1','rhythm-2','rhythm-3'),
  'choice_visuals',jsonb_build_object(
   'rhythm-1', original->(case when correct_slot=0 then 'الف' else 'ب' end),
   'rhythm-2', original->(case correct_slot when 0 then 'ب' when 1 then 'الف' else 'ج' end),
   'rhythm-3', original->(case when correct_slot=2 then 'الف' else 'ج' end)
  )
 ) as fields
 from remap
)
update academy_private.theory_questions q
set payload=q.payload||r.fields
from replacement r
where q.id=r.id;
