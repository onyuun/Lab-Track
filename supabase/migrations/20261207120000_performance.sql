-- Speed: security rules look up "who is signed in" once per query instead of once per row,
-- and every link between tables gets an index so lookups and deletes don't scan whole tables.
-- Nothing about who can see or change what is different.

alter policy "Read own profile, classmates' teachers and own students" on public.profiles
  using (((id = (select auth.uid())) OR ((select my_role()) = ANY (ARRAY['admin'::app_role, 'nas'::app_role])) OR (EXISTS ( SELECT 1
   FROM (class_members m
     JOIN classes c ON ((c.id = m.class_id)))
  WHERE (((m.student_id = profiles.id) AND (c.faculty_id = (select auth.uid()))) OR ((c.faculty_id = profiles.id) AND (m.student_id = (select auth.uid()))))))));

alter policy "Update own profile" on public.profiles
  using ((id = (select auth.uid())))
  with check ((id = (select auth.uid())));

alter policy "See own classes" on public.classes
  using (((faculty_id = (select auth.uid())) OR is_class_member(id) OR ((select my_role()) = ANY (ARRAY['admin'::app_role, 'nas'::app_role]))));

alter policy "Faculty create classes" on public.classes
  with check (((faculty_id = (select auth.uid())) AND ((select my_role()) = ANY (ARRAY['faculty'::app_role, 'admin'::app_role]))));

alter policy "Faculty edit own classes" on public.classes
  using ((faculty_id = (select auth.uid())))
  with check ((faculty_id = (select auth.uid())));

alter policy "See memberships of own classes" on public.class_members
  using (((student_id = (select auth.uid())) OR is_class_faculty(class_id) OR ((select my_role()) = 'admin'::app_role)));

alter policy "Group members report problems on their requests" on public.issue_reports
  with check (((reported_by = (select auth.uid())) AND (EXISTS ( SELECT 1
   FROM material_requests r
  WHERE ((r.id = issue_reports.request_id) AND is_group_member(r.group_id) AND (r.status = ANY (ARRAY['approved'::text, 'released'::text, 'returned'::text])))))));

alter policy "Students see own grades, teacher and admin see the class" on public.experiment_grades
  using (((student_id = (select auth.uid())) OR is_class_faculty(class_id) OR (select is_admin())));

alter policy "Students see own attendance, teacher and admin see the class" on public.attendance
  using (((student_id = (select auth.uid())) OR is_class_faculty(class_id) OR (select is_admin())));

alter policy "Own notifications" on public.notifications
  using ((user_id = (select auth.uid())));

alter policy "Mark own notifications read" on public.notifications
  using ((user_id = (select auth.uid())))
  with check ((user_id = (select auth.uid())));

alter policy "Class teacher posts" on public.announcements
  with check ((is_class_faculty(class_id) AND (author_id = (select auth.uid())) AND (NOT (EXISTS ( SELECT 1
   FROM classes c
  WHERE ((c.id = announcements.class_id) AND c.archived))))));

create index if not exists profiles_department_id_idx on public.profiles (department_id);
create index if not exists classes_department_id_idx on public.classes (department_id);
create index if not exists profiles_program_id_idx on public.profiles (program_id);
create index if not exists group_members_group_id_class_id_idx on public.group_members (group_id, class_id);
create index if not exists material_requests_experiment_id_idx on public.material_requests (experiment_id);
create index if not exists material_requests_requested_by_idx on public.material_requests (requested_by);
create index if not exists material_requests_handled_by_idx on public.material_requests (handled_by);
create index if not exists issue_reports_reported_by_idx on public.issue_reports (reported_by);
create index if not exists request_findings_recorded_by_idx on public.request_findings (recorded_by);
create index if not exists issue_reports_resolved_by_idx on public.issue_reports (resolved_by);
create index if not exists request_findings_report_id_idx on public.request_findings (report_id);
create index if not exists request_findings_sent_by_idx on public.request_findings (sent_by);
create index if not exists experiment_materials_item_id_idx on public.experiment_materials (item_id);
create index if not exists request_findings_dismissed_by_idx on public.request_findings (dismissed_by);
create index if not exists experiment_grades_graded_by_idx on public.experiment_grades (graded_by);
create index if not exists attendance_class_id_student_id_idx on public.attendance (class_id, student_id);
create index if not exists announcements_author_id_idx on public.announcements (author_id);
create index if not exists audit_log_actor_id_idx on public.audit_log (actor_id);
create index if not exists material_requests_pickup_checked_by_idx on public.material_requests (pickup_checked_by);
create index if not exists material_requests_checked_by_idx on public.material_requests (checked_by);
create index if not exists issue_reports_item_id_idx on public.issue_reports (item_id);
create index if not exists experiment_done_group_id_idx on public.experiment_done (group_id);
create index if not exists experiment_done_marked_by_idx on public.experiment_done (marked_by);
create index if not exists profiles_deactivated_by_idx on public.profiles (deactivated_by);
create index if not exists inventory_writeoffs_created_by_idx on public.inventory_writeoffs (created_by);
