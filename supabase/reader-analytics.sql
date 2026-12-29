create table if not exists public.reader_analytics (
 visitor uuid not null,
 day date not null default (now() at time zone 'UTC')::date,
 chapter text not null default '',
 progress integer not null default 0 check (progress between 0 and 100),
 primary key(visitor, day, chapter)
);
alter table public.reader_analytics enable row level security;
revoke all on public.reader_analytics from anon, authenticated;
grant select on public.reader_analytics to authenticated;
create policy "Author reads analytics" on public.reader_analytics for select to authenticated using ((auth.jwt()->'app_metadata'->>'role') = 'admin');
create or replace function public.record_reader_activity(p_visitor uuid,p_chapter uuid default null,p_progress integer default 0)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if (auth.jwt()->'app_metadata'->>'role') = 'admin' then return; end if;
 if p_visitor is null or p_progress is null or p_progress not between 0 and 100 then return; end if;
 if p_chapter is not null and not exists(select 1 from public.chapters where id=p_chapter and status='published') then return; end if;
 insert into public.reader_analytics(visitor,chapter,progress) values(p_visitor,coalesce(p_chapter::text,''),p_progress)
 on conflict(visitor,day,chapter) do update set progress=greatest(public.reader_analytics.progress,excluded.progress);
end;
$$;
revoke all on function public.record_reader_activity(uuid,uuid,integer) from public;
grant execute on function public.record_reader_activity(uuid,uuid,integer) to anon, authenticated;
