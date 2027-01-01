-- Office-confirmed monthly tuition payments, including the offline outbox.
-- Additive, admin-only API. No changes to existing tables or access policies.
-- The receipt UUID is the idempotency key; one transaction inserts the receipt
-- and marks just those slots paid. Unrelated tuition flags are never overwritten.
create or replace function academy_private.office_monthly_payment(data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  receipt_id uuid;
  tuition_id uuid;
  student_id uuid;
  selected_slots integer[];
  expected_dates date[];
  expected_amount bigint;
  received_at timestamptz;
  ref text;
  t public.monthly_tuition;
  stu public.students;
  existing public.monthly_receipts;
  unit bigint;
  n integer;
begin
  if actor is null or not academy_private.is_admin() then
    raise exception 'فقط مدیر مجاز به ثبت دریافت قطعی شهریه است' using errcode='42501';
  end if;
  receipt_id := (data->>'receipt_id')::uuid;
  tuition_id := (data->>'tuition_id')::uuid;
  ref := btrim(data->>'reference');
  expected_amount := (data->>'amount')::bigint;
  received_at := (data->>'received_at')::timestamptz;
  if receipt_id is null or tuition_id is null or ref is null or length(ref) not between 4 and 64 or expected_amount is null or expected_amount <= 0 or received_at is null then
    raise exception 'شناسه، مبلغ، شماره رسید و تاریخ دریافت معتبر لازم است';
  end if;
  if received_at > now()+interval '5 minutes' or received_at < now()-interval '30 days' then
    raise exception 'تاریخ دریافت خارج از محدوده مجاز است؛ ساعت دستگاه را بررسی کنید';
  end if;
  if jsonb_typeof(data->'slots') is distinct from 'array' or jsonb_typeof(data->'dates') is distinct from 'array' then
    raise exception 'جلسات و تاریخ‌های شهریه لازم است';
  end if;
  select array_agg(v::integer order by v::integer) into selected_slots
    from (select distinct value v from jsonb_array_elements_text(data->'slots')) q;
  select array_agg(value::date order by ordinality) into expected_dates
    from jsonb_array_elements_text(data->'dates') with ordinality;
  if coalesce(cardinality(selected_slots),0)=0 or cardinality(selected_slots)>5 or array_position(selected_slots,null) is not null then
    raise exception 'جلسات انتخابی معتبر نیستند';
  end if;
  -- Same lock order as the attendance guard; protects against simultaneous office changes.
  select mt.student_id into student_id from public.monthly_tuition mt where mt.id=tuition_id;
  if student_id is null then raise exception 'جدول شهریه یافت نشد'; end if;
  select * into strict stu from public.students where id=student_id for update;
  select * into strict t from public.monthly_tuition where id=tuition_id for update;
  select * into existing from public.monthly_receipts where id=receipt_id;
  if found then
    if existing.tuition_id=t.id and existing.slots=selected_slots and existing.amount=expected_amount
      and existing.reference=ref and existing.method='office' and existing.status='approved'
      and existing.reviewed_by=actor then
      return jsonb_build_object('id',receipt_id,'already_saved',true);
    end if;
    raise exception 'شناسه رسید با دریافت دیگری تداخل دارد';
  end if;
  if stu.archived_at is not null or not t.published or t.student_id<>stu.id then
    raise exception 'شهریه یا کلاس دیگر فعال نیست';
  end if;
  if t.dates is distinct from expected_dates then
    raise exception 'تقویم شهریه تغییر کرده است؛ دریافت آفلاین نیاز به بررسی دارد';
  end if;
  unit := round(t.session_price*(100-t.discount_percent)/100)::bigint - t.notex_credit/t.credit_session_count;
  if unit <= 0 or expected_amount<>unit*cardinality(selected_slots) then
    raise exception 'مبلغ شهریه تغییر کرده است؛ دریافت آفلاین نیاز به بررسی دارد';
  end if;
  foreach n in array selected_slots loop
    if n<1 or n>cardinality(t.dates) or t.paid[n] is distinct from false then
      raise exception 'جلسه قبلاً پرداخت شده یا نامعتبر است؛ دریافت را بررسی کنید';
    end if;
  end loop;
  if exists(select 1 from public.monthly_receipts r where r.tuition_id=t.id and r.status='pending' and r.slots && selected_slots) then
    raise exception 'برای این جلسه رسید در انتظار بررسی وجود دارد';
  end if;
  if exists(select 1 from public.monthly_receipts r where r.reference=ref) or exists(select 1 from public.payments p where p.reference=ref) then
    raise exception 'شماره رسید قبلاً ثبت شده است';
  end if;
  insert into public.monthly_receipts(id,tuition_id,user_id,slots,amount,method,reference,status,note,created_at,reviewed_at,reviewed_by)
    values(receipt_id,t.id,coalesce(stu.user_id,actor),selected_slots,expected_amount,'office',ref,'approved',
      'دریافت قطعی ثبت شده توسط مدیر دفتر؛ همگام‌سازی امن',received_at,now(),actor);
  foreach n in array selected_slots loop t.paid[n]:=true; end loop;
  update public.monthly_tuition set paid=t.paid where id=t.id;
  insert into public.academy_activity(actor,action,entity_id,details)
    values(actor,'office_monthly_payment',receipt_id,jsonb_build_object('tuition_id',t.id,'slots',selected_slots,'amount',expected_amount,'received_at',received_at));
  return jsonb_build_object('id',receipt_id,'already_saved',false);
end $$;
revoke all on function academy_private.office_monthly_payment(jsonb) from public,anon,authenticated,service_role;
grant execute on function academy_private.office_monthly_payment(jsonb) to authenticated;
create or replace function public.office_monthly_payment(data jsonb)
returns jsonb language sql security invoker set search_path='' as $$ select academy_private.office_monthly_payment(data) $$;
revoke all on function public.office_monthly_payment(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.office_monthly_payment(jsonb) to authenticated;
