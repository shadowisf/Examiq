-- Who may read and change what in Examiq. Run it in the Supabase SQL editor.
-- It is safe to run again.
begin;

-- 1. Roles live in app_metadata, which only the server can change. This copies
--    the role of accounts made before that from user_metadata.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
  || jsonb_build_object('role', raw_user_meta_data ->> 'role')
where raw_user_meta_data ->> 'role' in ('admin', 'teacher', 'student')
  and not coalesce(raw_app_meta_data, '{}'::jsonb) ? 'role';

-- 2. The role of whoever is asking, read live so a change counts at once.
--    It is in a schema the API doesn't expose.
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select raw_app_meta_data ->> 'role' from auth.users where id = auth.uid()
$$;

revoke all on function private.my_role() from public;
grant execute on function private.my_role() to authenticated;

-- 3. One result per student and exam.
create unique index if not exists result_one_per_student
  on public.result (exam_id, student_id);

-- 4. Replace the old "everyone can do everything" rules.
alter table public.course enable row level security;
alter table public.exam enable row level security;
alter table public.result enable row level security;

drop policy if exists "default" on public.course;
drop policy if exists "default" on public.exam;
drop policy if exists "default" on public.result;
drop policy if exists "teachers manage their courses" on public.course;
drop policy if exists "admins read courses" on public.course;
drop policy if exists "admins update courses" on public.course;
drop policy if exists "students read their courses" on public.course;
drop policy if exists "teachers manage their exams" on public.exam;
drop policy if exists "teachers read results of their exams" on public.result;
drop policy if exists "teachers mark results of their exams" on public.result;
drop policy if exists "teachers delete results of their exams" on public.result;

create policy "teachers manage their courses" on public.course
  for all to authenticated
  using ((select private.my_role()) = 'teacher' and author = (select auth.uid()))
  with check ((select private.my_role()) = 'teacher' and author = (select auth.uid()));

-- deleting a student takes them out of their courses
create policy "admins read courses" on public.course
  for select to authenticated
  using ((select private.my_role()) = 'admin');
create policy "admins update courses" on public.course
  for update to authenticated
  using ((select private.my_role()) = 'admin')
  with check ((select private.my_role()) = 'admin');

create policy "students read their courses" on public.course
  for select to authenticated
  using (
    (select private.my_role()) = 'student'
    and students -> 'id' ? (select auth.uid())::text
  );

-- Students have no rules on exam and result on purpose. The app reads for them
-- on the server and leaves out the answers, and only the server saves a result.
create policy "teachers manage their exams" on public.exam
  for all to authenticated
  using ((select private.my_role()) = 'teacher' and author = (select auth.uid()))
  with check (
    (select private.my_role()) = 'teacher'
    and author = (select auth.uid())
    and exists (
      select 1 from public.course c
      where c.id = course_id and c.author = (select auth.uid())
    )
  );

create policy "teachers read results of their exams" on public.result
  for select to authenticated
  using (exists (
    select 1 from public.exam e
    where e.id = exam_id and e.author = (select auth.uid())
  ));
create policy "teachers mark results of their exams" on public.result
  for update to authenticated
  using (exists (
    select 1 from public.exam e
    where e.id = exam_id and e.author = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.exam e
    where e.id = exam_id and e.author = (select auth.uid())
  ));
create policy "teachers delete results of their exams" on public.result
  for delete to authenticated
  using (exists (
    select 1 from public.exam e
    where e.id = exam_id and e.author = (select auth.uid())
  ));

commit;
