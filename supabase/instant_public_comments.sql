-- The Story Room: publish reader comments immediately.
-- Run this script in the existing project's Supabase SQL Editor before testing the new preview.
-- Existing pending comments on published chapters become public; hidden comments are unchanged.
begin;

alter table public.comments alter column status set default 'approved';

-- Compatibility with older open pages that still submit status='pending'.
-- This trigger does not grant any additional permissions: RLS still checks the final row.
create or replace function public.publish_new_reader_comment()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.is_author_reply = false and new.parent_id is null and new.status = 'pending' then
    new.status := 'approved';
  end if;
  return new;
end;
$$;

drop trigger if exists publish_new_reader_comment on public.comments;
create trigger publish_new_reader_comment
before insert on public.comments
for each row execute function public.publish_new_reader_comment();

drop policy if exists "Readers can submit pending comments" on public.comments;
drop policy if exists "Readers can submit public comments" on public.comments;
create policy "Readers can submit public comments"
  on public.comments for insert
  with check (
    status = 'approved'
    and is_author_reply = false
    and parent_id is null
    and char_length(trim(author_name)) between 1 and 40
    and char_length(trim(body)) between 1 and 2000
    and exists (select 1 from public.chapters where chapters.id = comments.chapter_id and chapters.status = 'published')
  );

update public.comments
set status = 'approved'
where status = 'pending'
and is_author_reply = false
and exists (select 1 from public.chapters where chapters.id = comments.chapter_id and chapters.status = 'published');

commit;
