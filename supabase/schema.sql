-- Run this in Supabase SQL Editor.
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  chapter_number integer not null unique check (chapter_number > 0),
  title text not null,
  content text not null,
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.chapters enable row level security;

-- Public readers can only see published chapters.
create policy "Anyone can read published chapters"
on public.chapters for select
using (status = 'published' or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- Only the designated admin can create, edit, or delete chapters.
create policy "Admin can insert chapters"
on public.chapters for insert
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "Admin can update chapters"
on public.chapters for update
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "Admin can delete chapters"
on public.chapters for delete
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create index if not exists chapters_status_number_idx
on public.chapters(status, chapter_number);