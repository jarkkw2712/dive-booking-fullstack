const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');

test('draft migration creates isolated assignments with revision conflicts and audit',async()=>{
  const db=new PGlite();
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role;
      create table public.bookings(booking_id uuid primary key,booking_code text unique,marker integer not null default 0);
      create table public.passengers(booking_id uuid,passenger_no integer);
      create table public.audit_logs(booking_code text,action text,detail text,changed_by text,actor_username text,actor_role text,entity_type text,entity_id text,success boolean,before_json jsonb,after_json jsonb);
      create function public.upsert_booking_v32(p jsonb) returns jsonb language plpgsql as $$begin update bookings set marker=marker+1 where booking_code=p->>'bookingCode';return jsonb_build_object('bookingCode',p->>'bookingCode');end$$;
      create function public.list_bookings_json_v28() returns jsonb language sql as $$select coalesce(jsonb_agg(jsonb_build_object('bookingCode',booking_code)),'[]'::jsonb) from bookings$$;`);
    const sql=fs.readFileSync(path.join(__dirname,'../../supabase/migrations/20261129151256_van_driver_assignment.sql'),'utf8');
    await db.exec(sql);
    const privileges=await db.query("select has_table_privilege('anon','public.booking_van_assignments','select') as anon_read,has_function_privilege('authenticated','public.upsert_booking_v33(jsonb)','execute') as auth_execute,has_function_privilege('service_role','public.upsert_booking_v33(jsonb)','execute') as service_execute");
    assert.deepEqual(privileges.rows[0],{anon_read:false,auth_execute:false,service_execute:true});
    const bid='10000000-0000-4000-8000-000000000001',did='20000000-0000-4000-8000-000000000001';
    await db.query('insert into bookings(booking_id,booking_code) values($1,$2)',[bid,'BK-TEST']);
    await db.query('insert into passengers values($1,1),($1,2)',[bid]);
    await db.query('insert into master_van_drivers(driver_id,driver_name) values($1,$2)',[did,'คนขับ']);
    const assignments=[{passengerNo:2,direction:'outbound',driverId:did}];
    const saved=await db.query('select set_booking_van_assignments($1,$2,$3,$4,$5) result',['BK-TEST',0,JSON.stringify(assignments),'test','admin']);
    assert.equal(saved.rows[0].result.revision,1);
    const listed=await db.query('select list_bookings_json_v29() result');assert.equal(listed.rows[0].result[0].vanAssignments[0].driverName,'คนขับ');assert.equal(Number(listed.rows[0].result[0].vanAssignmentRevision),1);
    await assert.rejects(db.query('select set_booking_van_assignments($1,$2,$3,$4,$5)',['BK-TEST',0,'[]','test','admin']),/โหลดข้อมูลใหม่/);
    await assert.rejects(db.query('select upsert_booking_v33($1)',[JSON.stringify({bookingCode:'BK-TEST',passengers:[{},{}],settlementActor:'test',settlementActorRole:'admin'})]),/โหลดหน้าใหม่/);
    const audit=await db.query('select action from audit_logs');assert.equal(audit.rows.length,1);
    const savedBooking=await db.query('select upsert_booking_v33($1) result',[JSON.stringify({bookingCode:'BK-TEST',passengers:[{},{}],vanAssignments:assignments,vanAssignmentRevision:1,settlementActor:'test',settlementActorRole:'admin'})]);
    assert.equal(savedBooking.rows[0].result.vanAssignmentRevision,2);
    await assert.rejects(db.query('select set_booking_van_assignments($1,$2,$3,$4,$5)',['BK-TEST',1,'[]','test','admin']),/โหลดข้อมูลใหม่/);
    await assert.rejects(db.query('select upsert_booking_v33($1)',[JSON.stringify({bookingCode:'BK-TEST',passengers:[{}],vanAssignments:[{passengerNo:2,direction:'return',driverId:did}],vanAssignmentRevision:2,settlementActor:'test',settlementActorRole:'admin'})]),/Invalid van assignment/);
    const record=await db.query('select marker,van_assignment_revision from bookings where booking_code=$1',['BK-TEST']);assert.equal(record.rows[0].marker,1);assert.equal(Number(record.rows[0].van_assignment_revision),2);
    const invalid=[{passengerNo:3,direction:'outbound',driverId:did}];
    await assert.rejects(db.query('select set_booking_van_assignments($1,$2,$3,$4,$5)',['BK-TEST',2,JSON.stringify(invalid),'test','admin']),/Invalid van assignment/);
    const remains=await db.query('select passenger_no,direction from booking_van_assignments');assert.equal(remains.rows.length,1);assert.equal(remains.rows[0].passenger_no,2);
    const codeSql=fs.readFileSync(path.join(__dirname,'../../supabase/migrations/20261130002201_van_driver_code.sql'),'utf8');await db.exec(codeSql);await db.exec(codeSql);
    await db.query('update master_van_drivers set driver_code=$1 where driver_id=$2',['VAN-A',did]);
    await assert.rejects(db.query('insert into master_van_drivers(driver_name,driver_code) values($1,$2)',['อื่น',' van-a ']),/unique/i);
    const linked=await db.query('select d.driver_code from booking_van_assignments a join master_van_drivers d on d.driver_id=a.driver_id');assert.equal(linked.rows[0].driver_code,'VAN-A');
  }finally{await db.close()}
});
