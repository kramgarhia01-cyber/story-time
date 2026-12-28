-- Reader comments and chapter likes for The Story Room.
-- Run once in Supabase SQL Editor after reviewing this file.

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  author_name text not null check (char_length(trim(author_name)) between 1 and 40),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  status text not null default 'approved' check (status in ('pending','approved','hidden')),
  is_author_reply boolean not null default false,
  parent_id uuid references public.comments(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists comments_chapter_status_created_idx
  on public.comments(chapter_id, status, created_at);

alter table public.comments enable row level security;

drop policy if exists "Readers can view approved comments" on public.comments;
create policy "Readers can view approved comments"
  on public.comments for select
  using (
    status = 'approved'
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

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

drop policy if exists "Admin can update comments" on public.comments;
create policy "Admin can update comments"
  on public.comments for update
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admin can delete comments" on public.comments;
create policy "Admin can delete comments"
  on public.comments for delete
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admin can add author replies" on public.comments;
create policy "Admin can add author replies"
  on public.comments for insert
  with check (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and is_author_reply = true
    and status = 'approved'
  );

grant select, insert on public.comments to anon, authenticated;
grant update, delete on public.comments to authenticated;

create table if not exists public.chapter_likes (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  visitor_key text not null check (char_length(visitor_key) between 16 and 100),
  created_at timestamptz not null default now(),
  unique (chapter_id, visitor_key)
);

create index if not exists chapter_likes_chapter_idx
  on public.chapter_likes(chapter_id);

alter table public.chapter_likes enable row level security;

drop policy if exists "Anyone can count chapter likes" on public.chapter_likes;
create policy "Anyone can count chapter likes"
  on public.chapter_likes for select using (true);

drop policy if exists "Readers can like chapters" on public.chapter_likes;
create policy "Readers can like chapters"
  on public.chapter_likes for insert
  with check (char_length(visitor_key) between 16 and 100);

grant select, insert on public.chapter_likes to anon, authenticated;
