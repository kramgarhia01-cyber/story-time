-- Reader interactions for The Story Room
-- Run this in Supabase SQL Editor after the chapters table exists.

create table if not exists public.chapter_comments (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  reader_name text not null check (char_length(trim(reader_name)) between 1 and 40),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  is_approved boolean not null default false,
  author_reply text,
  created_at timestamptz not null default now()
);

create index if not exists chapter_comments_chapter_created_idx
  on public.chapter_comments(chapter_id, created_at desc);

alter table public.chapter_comments enable row level security;

drop policy if exists "Public can read approved comments" on public.chapter_comments;
create policy "Public can read approved comments"
  on public.chapter_comments for select
  using (is_approved = true or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Visitors can submit comments for moderation" on public.chapter_comments;
create policy "Visitors can submit comments for moderation"
  on public.chapter_comments for insert
  to anon, authenticated
  with check (
    is_approved = false
    and char_length(trim(reader_name)) between 1 and 40
    and char_length(trim(body)) between 1 and 2000
  );

drop policy if exists "Admin can moderate comments" on public.chapter_comments;
create policy "Admin can moderate comments"
  on public.chapter_comments for update
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admin can delete comments" on public.chapter_comments;
create policy "Admin can delete comments"
  on public.chapter_comments for delete
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

grant select, insert on public.chapter_comments to anon, authenticated;
grant update, delete on public.chapter_comments to authenticated;

create table if not exists public.chapter_likes (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  visitor_token uuid not null,
  created_at timestamptz not null default now(),
  constraint chapter_likes_one_per_visitor unique (chapter_id, visitor_token)
);

create index if not exists chapter_likes_chapter_idx
  on public.chapter_likes(chapter_id);

alter table public.chapter_likes enable row level security;

drop policy if exists "Anyone can view chapter likes" on public.chapter_likes;
create policy "Anyone can view chapter likes"
  on public.chapter_likes for select
  to anon, authenticated
  using (true);

drop policy if exists "Visitors can like chapters" on public.chapter_likes;
create policy "Visitors can like chapters"
  on public.chapter_likes for insert
  to anon, authenticated
  with check (visitor_token is not null);

grant select, insert on public.chapter_likes to anon, authenticated;
