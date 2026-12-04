-- LabTrack complete demo seed
--
-- Run after:
--   1. schema.sql
--   2. pm_workflows.sql
--   3. admin_role_approvals.sql
--   4. faculty_management.sql
--
-- This script does not create Auth users. Before running it, create and confirm
-- these accounts in Supabase Authentication:
--   faculty@test.com  (Faculty)
--   lab@test.com      (Laboratory Personnel)
--   admin@test.com    (Admin)
--   test@test.com     (Student / Group Leader)
--
-- The seed is safe to run repeatedly. It resolves IDs from auth.users and uses
-- fixed IDs for demo records so the same workspace is updated rather than duplicated.

begin;

create extension if not exists pgcrypto;

do $$
declare
  faculty_user uuid;
  lab_user uuid;
  admin_user uuid;
  student_user uuid;
  demo_class uuid := '10000000-0000-4000-8000-000000000001';
  demo_section uuid := '10000000-0000-4000-8000-000000000002';
  demo_group uuid := '10000000-0000-4000-8000-000000000003';
  second_group uuid := '10000000-0000-4000-8000-000000000006';
  preset_one uuid := '10000000-0000-4000-8000-000000000004';
  preset_two uuid := '10000000-0000-4000-8000-000000000005';
  arduino uuid := '20000000-0000-4000-8000-000000000001';
  multimeter uuid := '20000000-0000-4000-8000-000000000002';
  jumper uuid := '20000000-0000-4000-8000-000000000003';
  power_supply uuid := '20000000-0000-4000-8000-000000000004';
  req_pending uuid := '30000000-0000-4000-8000-000000000001';
  req_approved uuid := '30000000-0000-4000-8000-000000000002';
  req_released uuid := '30000000-0000-4000-8000-000000000003';
  req_overdue uuid := '30000000-0000-4000-8000-000000000004';
  req_returned uuid := '30000000-0000-4000-8000-000000000005';
  req_flagged uuid := '30000000-0000-4000-8000-000000000006';
  incident_resolved uuid := '40000000-0000-4000-8000-000000000001';
  incident_open uuid := '40000000-0000-4000-8000-000000000002';
  today_date date := current_date;
begin
  select id into faculty_user from auth.users where lower(email)='faculty@test.com' limit 1;
  select id into lab_user from auth.users where lower(email)='lab@test.com' limit 1;
  select id into admin_user from auth.users where lower(email)='admin@test.com' limit 1;
  select id into student_user from auth.users where lower(email)='test@test.com' limit 1;

  if faculty_user is null then raise exception 'Missing Auth user faculty@test.com'; end if;
  if lab_user is null then raise exception 'Missing Auth user lab@test.com'; end if;
  if admin_user is null then raise exception 'Missing Auth user admin@test.com'; end if;
  if student_user is null then raise exception 'Missing Auth user test@test.com'; end if;

  insert into public.profiles(id,display_name,email,role,department,student_id,requested_role,approval_status)
  values
    (faculty_user,'Dr. Maria Santos','faculty@test.com','Faculty','Computer Engineering',null,null,'Approved'),
    (lab_user,'Alex Rivera','lab@test.com','Laboratory Personnel','Engineering Laboratory',null,null,'Approved'),
    (admin_user,'Jordan Lee','admin@test.com','Admin','Engineering Department',null,null,'Approved'),
    (student_user,'Test Group Leader','test@test.com','Student','Computer Engineering','DEMO-001',null,'Not requested')
  on conflict (id) do update set
    display_name=excluded.display_name,
    email=excluded.email,
    role=excluded.role,
    department=excluded.department,
    student_id=excluded.student_id,
    requested_role=excluded.requested_role,
    approval_status=excluded.approval_status,
    updated_at=now();

  insert into public.equipment(id,name,category,description,total,available,condition,status,location,symbol)
  values
    (arduino,'Arduino Uno R3 Kit','Microcontrollers','Starter controller kit with USB cable and breadboard.',8,5,'Good','Available','Cabinet A · Shelf 01','◈'),
    (multimeter,'Digital Multimeter','Measurement','Handheld meter for voltage, current, and continuity checks.',6,5,'Good','Available','Cabinet B · Shelf 02','⌁'),
    (jumper,'Jumper Wire Set','Components','Male-to-male and male-to-female jumper wire assortment.',12,10,'Good','Available','Cabinet A · Shelf 03','≋'),
    (power_supply,'Bench Power Supply','Power','Adjustable DC bench supply for motor and circuit experiments.',3,2,'Good','Available','Bench 04','ϟ')
  on conflict (id) do update set
    name=excluded.name, category=excluded.category, description=excluded.description,
    total=excluded.total, available=excluded.available, condition=excluded.condition,
    status=excluded.status, location=excluded.location, symbol=excluded.symbol,
    archived_at=null, updated_at=now();

  insert into public.classes(id,faculty_id,subject_code,subject_name,semester,school_year,active)
  values
    (demo_class,faculty_user,'CPE 311','Embedded Systems Laboratory','1st Semester','2026–2027',true)
  on conflict (id) do update set
    faculty_id=excluded.faculty_id, subject_code=excluded.subject_code,
    subject_name=excluded.subject_name, semester=excluded.semester,
    school_year=excluded.school_year, active=true;

  insert into public.sections(id,class_id,section_code,schedule,active)
  values
    (demo_section,demo_class,'Section 04','Tue / Thu · 13:00–16:00',true)
  on conflict (id) do update set
    class_id=excluded.class_id, section_code=excluded.section_code,
    schedule=excluded.schedule, active=true;

  insert into public.groups(id,section_id,group_name,group_code,request_frozen,freeze_reason)
  values
    (demo_group,demo_section,'Group 04','G04',false,null),
    (second_group,demo_section,'Group 05','G05',true,'Damaged equipment incident · under investigation')
  on conflict (id) do update set
    section_id=excluded.section_id, group_name=excluded.group_name,
    group_code=excluded.group_code, request_frozen=excluded.request_frozen,
    freeze_reason=excluded.freeze_reason;

  insert into public.group_members(group_id,user_id,membership_role,active)
  values
    (demo_group,student_user,'Group Leader',true),
    (second_group,student_user,'Group Leader',true)
  on conflict (group_id,user_id) do update set
    membership_role=excluded.membership_role, active=true;

  insert into public.material_presets(id,class_id,name,version,status,required,created_by)
  values
    (preset_one,demo_class,'Experiment 04 · Sensor integration',2,'Published',true,faculty_user),
    (preset_two,demo_class,'Experiment 05 · PWM motor control',1,'Published',false,faculty_user)
  on conflict (id) do update set
    class_id=excluded.class_id, name=excluded.name, version=excluded.version,
    status=excluded.status, required=excluded.required, created_by=excluded.created_by,
    updated_at=now();

  insert into public.preset_items(id,preset_id,equipment_id,quantity,optional)
  values
    ('21000000-0000-4000-8000-000000000001',preset_one,arduino,1,false),
    ('21000000-0000-4000-8000-000000000002',preset_one,multimeter,1,false),
    ('21000000-0000-4000-8000-000000000003',preset_one,jumper,1,false),
    ('21000000-0000-4000-8000-000000000004',preset_two,arduino,1,false),
    ('21000000-0000-4000-8000-000000000005',preset_two,power_supply,1,false)
  on conflict (id) do update set
    preset_id=excluded.preset_id, equipment_id=excluded.equipment_id,
    quantity=excluded.quantity, optional=excluded.optional;

  insert into public.borrow_requests(id,requester_id,group_id,preset_id,purpose,notes,borrow_date,due_date,status,reviewer_id,reviewer_name,created_at,updated_at)
  values
    (req_pending,student_user,demo_group,preset_one,'CPE 311 · Experiment 04','Please prepare the sensor kit.',today_date,today_date+7,'Pending',null,null,now()-interval '2 hours',now()-interval '2 hours'),
    (req_approved,student_user,demo_group,preset_two,'CPE 311 · Experiment 05','Ready for pickup.',today_date-1,today_date+5,'Approved',lab_user,'Alex Rivera',now()-interval '2 days',now()-interval '1 day'),
    (req_released,student_user,demo_group,preset_one,'CPE 311 · Experiment 03','Currently in use.',today_date-5,today_date+2,'Released',lab_user,'Alex Rivera',now()-interval '5 days',now()-interval '4 days'),
    (req_overdue,student_user,second_group,preset_two,'CPE 311 · Experiment 02','Follow-up required.',today_date-14,today_date-7,'Overdue',lab_user,'Alex Rivera',now()-interval '14 days',now()-interval '7 days'),
    (req_returned,student_user,demo_group,preset_one,'CPE 311 · Experiment 01','Returned in good condition.',today_date-25,today_date-18,'Returned',lab_user,'Alex Rivera',now()-interval '25 days',now()-interval '18 days'),
    (req_flagged,student_user,second_group,preset_two,'CPE 311 · Experiment 06','Needs faculty review.',today_date-3,today_date+4,'Flagged',lab_user,'Alex Rivera',now()-interval '3 days',now()-interval '1 day')
  on conflict (id) do update set
    requester_id=excluded.requester_id, group_id=excluded.group_id, preset_id=excluded.preset_id,
    purpose=excluded.purpose, notes=excluded.notes, borrow_date=excluded.borrow_date,
    due_date=excluded.due_date, status=excluded.status, reviewer_id=excluded.reviewer_id,
    reviewer_name=excluded.reviewer_name, updated_at=excluded.updated_at;

  insert into public.request_items(id,request_id,equipment_id,quantity)
  values
    ('31000000-0000-4000-8000-000000000001',req_pending,arduino,1),
    ('31000000-0000-4000-8000-000000000002',req_approved,power_supply,1),
    ('31000000-0000-4000-8000-000000000003',req_released,arduino,1),
    ('31000000-0000-4000-8000-000000000004',req_overdue,multimeter,1),
    ('31000000-0000-4000-8000-000000000005',req_returned,jumper,2),
    ('31000000-0000-4000-8000-000000000006',req_flagged,power_supply,1)
  on conflict (id) do update set request_id=excluded.request_id, equipment_id=excluded.equipment_id, quantity=excluded.quantity;

  update public.borrow_requests set released_at=now()-interval '4 days', released_by=lab_user where id=req_released;
  update public.borrow_requests set released_at=now()-interval '10 days', released_by=lab_user, returned_at=today_date-18, returned_condition='Good', received_by=lab_user, return_note='No visible damage.' where id=req_returned;

  insert into public.condition_logs(id,equipment_id,request_id,condition,status,note,updated_by,created_at)
  values
    ('41000000-0000-4000-8000-000000000001',jumper,req_returned,'Good','Available','Returned clean and complete.',lab_user,now()-interval '18 days'),
    ('41000000-0000-4000-8000-000000000002',power_supply,req_flagged,'Damaged','Damaged','Front-panel knob is cracked; awaiting faculty review.',lab_user,now()-interval '1 day')
  on conflict (id) do update set condition=excluded.condition,status=excluded.status,note=excluded.note,updated_by=excluded.updated_by;

  insert into public.incident_reports(id,equipment_id,request_id,group_id,type,note,reported_by,status,resolution_note,resolved_at,resolved_by)
  values
    (incident_resolved,jumper,req_returned,demo_group,'Damaged','Minor casing scratch; inspected and cleared.',lab_user,'Resolved','Cosmetic only; equipment returned to service.',now()-interval '17 days',lab_user),
    (incident_open,power_supply,req_flagged,second_group,'Damaged','Front-panel knob is cracked and the group request is on hold.',lab_user,'Under investigation',null,null,null)
  on conflict (id) do update set
    equipment_id=excluded.equipment_id, request_id=excluded.request_id, group_id=excluded.group_id,
    type=excluded.type, note=excluded.note, reported_by=excluded.reported_by,
    status=excluded.status, resolution_note=excluded.resolution_note,
    resolved_at=excluded.resolved_at, resolved_by=excluded.resolved_by;

  insert into public.roster_notification_summaries(id,faculty_id,section_id,joined_count,summary,first_event_at,last_event_at,created_at)
  values
    ('50000000-0000-4000-8000-000000000001',faculty_user,demo_section,1,'Group 04 was assigned a Group Leader.',now()-interval '6 days',now()-interval '6 days',now()-interval '6 days'),
    ('50000000-0000-4000-8000-000000000002',faculty_user,demo_section,1,'Group 05 has an equipment incident under investigation.',now()-interval '1 day',now()-interval '1 day',now()-interval '1 day')
  on conflict (id) do update set
    faculty_id=excluded.faculty_id, section_id=excluded.section_id,
    joined_count=excluded.joined_count, summary=excluded.summary,
    last_event_at=excluded.last_event_at;

  insert into public.notifications(id,user_id,title,body,type)
  values
    ('60000000-0000-4000-8000-000000000001',faculty_user,'Demo class workspace ready','CPE 311 has two groups and a Group Leader assignment ready for review.','info'),
    ('60000000-0000-4000-8000-000000000002',faculty_user,'Equipment incident requires review','Group 05 is frozen while the damaged power supply is investigated.','incident_escalation'),
    ('60000000-0000-4000-8000-000000000003',lab_user,'Demo queue ready','Pending, approved, released, overdue, returned, and flagged requests are available.','info'),
    ('60000000-0000-4000-8000-000000000004',student_user,'Demo workspace ready','You are assigned to Group 04 as Group Leader. A pending request is waiting for staff review.','info')
  on conflict (id) do update set title=excluded.title,body=excluded.body,type=excluded.type;
end $$;

commit;

-- Verification queries
select id,name,available,total,status from public.equipment where archived_at is null order by name;
select p.display_name,p.role,c.subject_code,s.section_code,g.group_name,g.group_code,gm.membership_role
from public.group_members gm
join public.profiles p on p.id=gm.user_id
join public.groups g on g.id=gm.group_id
join public.sections s on s.id=g.section_id
join public.classes c on c.id=s.class_id
order by c.subject_code,g.group_code,p.display_name;
select id,purpose,status,borrow_date,due_date from public.borrow_requests order by created_at;
select id,name,status,required from public.material_presets order by name;
