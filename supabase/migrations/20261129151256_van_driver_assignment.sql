-- Passenger rows are recreated on save;
-- assignments deliberately reference the booking and ordinal, not passenger_id.
create table if not exists public.master_van_drivers (
  driver_id uuid primary key default gen_random_uuid(),
  driver_name text not null check (length(btrim(driver_name)) between 1 and 150),
  description text not null default '',
  active_flag boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.booking_van_assignments (
  booking_id uuid not null references public.bookings(booking_id) on delete restrict,
  passenger_no integer not null check (passenger_no > 0),
  direction text not null check (direction in ('outbound','return')),
  driver_id uuid not null references public.master_van_drivers(driver_id) on delete restrict,
  updated_at timestamptz not null default now(),
  primary key (booking_id, passenger_no, direction)
);

create index if not exists booking_van_assignments_driver_idx
  on public.booking_van_assignments(driver_id, booking_id);

alter table public.bookings add column if not exists van_assignment_revision bigint not null default 0;
alter table public.master_van_drivers enable row level security;
alter table public.booking_van_assignments enable row level security;
revoke all on public.master_van_drivers, public.booking_van_assignments from public, anon, authenticated;
grant select on public.master_van_drivers, public.booking_van_assignments to service_role;
grant insert, update on public.master_van_drivers to service_role;

-- All edits serialize on the Booking. Old clients cannot silently erase an
-- assignment; the replacement payload must be based on the current revision.
create or replace function public.upsert_booking_v33(p_booking jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare
  v_booking_id uuid; v_revision bigint; v_result jsonb; v_before jsonb; v_after jsonb;
  v_item jsonb; v_person integer; v_direction text; v_driver uuid; v_people integer;
  v_actor text:=nullif(btrim(p_booking->>'settlementActor'),'');
  v_role text:=nullif(btrim(p_booking->>'settlementActorRole'),'');
begin
  select booking_id,van_assignment_revision into v_booking_id,v_revision
    from public.bookings where booking_code=p_booking->>'bookingCode' for update;
  if v_booking_id is not null and exists(select 1 from public.booking_van_assignments where booking_id=v_booking_id)
      and not (p_booking ? 'vanAssignments') then
    raise exception 'Booking มีการแจกงานคนขับ กรุณาโหลดหน้าใหม่ก่อนบันทึก';
  end if;
  if p_booking ? 'vanAssignments' then
    if jsonb_typeof(p_booking->'vanAssignments') is distinct from 'array'
      or jsonb_array_length(p_booking->'vanAssignments')>1000
      or v_actor is null or v_role is null then raise exception 'Invalid van assignments'; end if;
    if coalesce(v_revision,0)<>coalesce(nullif(p_booking->>'vanAssignmentRevision','')::bigint,0) then
      raise exception 'งานคนขับถูกแก้ไขโดยผู้อื่น กรุณาเปิด Booking ใหม่';
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('passengerNo',passenger_no,'direction',direction,'driverId',driver_id) order by passenger_no,direction),'[]'::jsonb)
    into v_before from public.booking_van_assignments where booking_id=v_booking_id;
  v_result:=public.upsert_booking_v32(p_booking);
  select booking_id into strict v_booking_id from public.bookings where booking_code=v_result->>'bookingCode' for update;
  -- Any Booking edit can change the identity or route at an ordinal. Invalidate
  -- a dispatcher view even if the driver list itself is unchanged.
  update public.bookings set van_assignment_revision=van_assignment_revision+1 where booking_id=v_booking_id;
  if not (p_booking ? 'vanAssignments') then return v_result||jsonb_build_object('vanAssignmentRevision',coalesce(v_revision,0)+1); end if;
  v_people:=jsonb_array_length(coalesce(p_booking->'passengers','[]'::jsonb));
  delete from public.booking_van_assignments where booking_id=v_booking_id;
  for v_item in select value from jsonb_array_elements(p_booking->'vanAssignments') loop
    v_person:=nullif(v_item->>'passengerNo','')::integer;
    v_direction:=v_item->>'direction';v_driver:=nullif(v_item->>'driverId','')::uuid;
    if v_person is null or v_person<1 or v_person>v_people or v_direction not in ('outbound','return') or v_driver is null
      or not exists(select 1 from public.master_van_drivers where driver_id=v_driver) then raise exception 'Invalid van assignment'; end if;
    insert into public.booking_van_assignments(booking_id,passenger_no,direction,driver_id)
      values(v_booking_id,v_person,v_direction,v_driver);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('passengerNo',passenger_no,'direction',direction,'driverId',driver_id) order by passenger_no,direction),'[]'::jsonb)
    into v_after from public.booking_van_assignments where booking_id=v_booking_id;
  if v_before is distinct from v_after then
    insert into public.audit_logs(booking_code,action,detail,changed_by,actor_username,actor_role,entity_type,entity_id,success,before_json,after_json)
      values(v_result->>'bookingCode','VAN_ASSIGNMENTS_UPDATED','Updated van driver assignments',v_actor,v_actor,v_role,'booking',v_booking_id::text,true,v_before,v_after);
  end if;
  return v_result||jsonb_build_object('vanAssignmentRevision',coalesce(v_revision,0)+1);
end $$;
revoke all on function public.upsert_booking_v33(jsonb) from public, anon, authenticated;
grant execute on function public.upsert_booking_v33(jsonb) to service_role;

create or replace function public.list_bookings_json_v29() returns jsonb
language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(item || jsonb_build_object(
    'vanAssignmentRevision',coalesce(b.van_assignment_revision,0),
    'vanAssignments',coalesce((select jsonb_agg(jsonb_build_object(
      'passengerNo',a.passenger_no,'direction',a.direction,'driverId',a.driver_id,'driverName',d.driver_name
    ) order by a.passenger_no,a.direction) from public.booking_van_assignments a
      join public.master_van_drivers d on d.driver_id=a.driver_id where a.booking_id=b.booking_id),'[]'::jsonb)
  ) order by ordinality),'[]'::jsonb)
  from jsonb_array_elements(public.list_bookings_json_v28()) with ordinality x(item,ordinality)
  left join public.bookings b on b.booking_code=item->>'bookingCode';
$$;
revoke all on function public.list_bookings_json_v29() from public, anon, authenticated;
grant execute on function public.list_bookings_json_v29() to service_role;

create or replace function public.set_booking_van_assignments(p_booking_code text,p_revision bigint,p_assignments jsonb,p_actor text,p_role text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_id uuid;v_current bigint;v_count integer;v_item jsonb;v_person integer;v_direction text;v_driver uuid;v_before jsonb;v_after jsonb;
begin
  if nullif(btrim(p_actor),'') is null or nullif(btrim(p_role),'') is null or jsonb_typeof(p_assignments) is distinct from 'array' or jsonb_array_length(p_assignments)>1000 then raise exception 'Invalid van assignments';end if;
  select booking_id,van_assignment_revision into v_id,v_current from public.bookings where booking_code=p_booking_code for update;
  if v_id is null then raise exception 'Booking not found';end if;
  if p_revision is distinct from v_current then raise exception 'งานคนขับถูกแก้ไขโดยผู้อื่น กรุณาโหลดข้อมูลใหม่';end if;
  select count(*) into v_count from public.passengers where booking_id=v_id;
  select coalesce(jsonb_agg(jsonb_build_object('passengerNo',passenger_no,'direction',direction,'driverId',driver_id) order by passenger_no,direction),'[]'::jsonb) into v_before from public.booking_van_assignments where booking_id=v_id;
  delete from public.booking_van_assignments where booking_id=v_id;
  for v_item in select value from jsonb_array_elements(p_assignments) loop
    v_person:=nullif(v_item->>'passengerNo','')::integer;v_direction:=v_item->>'direction';v_driver:=nullif(v_item->>'driverId','')::uuid;
    if v_person is null or v_person<1 or v_person>v_count or v_direction not in ('outbound','return') or v_driver is null or not exists(select 1 from public.master_van_drivers where driver_id=v_driver) then raise exception 'Invalid van assignment';end if;
    insert into public.booking_van_assignments(booking_id,passenger_no,direction,driver_id) values(v_id,v_person,v_direction,v_driver);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('passengerNo',passenger_no,'direction',direction,'driverId',driver_id) order by passenger_no,direction),'[]'::jsonb) into v_after from public.booking_van_assignments where booking_id=v_id;
  if v_before is distinct from v_after then
    update public.bookings set van_assignment_revision=van_assignment_revision+1 where booking_id=v_id returning van_assignment_revision into v_current;
    insert into public.audit_logs(booking_code,action,detail,changed_by,actor_username,actor_role,entity_type,entity_id,success,before_json,after_json) values(p_booking_code,'VAN_ASSIGNMENTS_UPDATED','Updated van driver assignments',p_actor,p_actor,p_role,'booking',v_id::text,true,v_before,v_after);
  end if;
  return jsonb_build_object('revision',v_current,'assignments',v_after);
end $$;
revoke all on function public.set_booking_van_assignments(text,bigint,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.set_booking_van_assignments(text,bigint,jsonb,text,text) to service_role;
