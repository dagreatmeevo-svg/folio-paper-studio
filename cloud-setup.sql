-- Run once in a dedicated Supabase SQL editor. Use one verified Auth user per library.
create table public.folio_snapshots (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 payload text not null check(octet_length(payload) between 50 and 67108864)
);
create index folio_owner_time on public.folio_snapshots(owner,created_at desc);
alter table public.folio_snapshots enable row level security;
revoke all on public.folio_snapshots from anon,authenticated,public;
grant select,insert(payload),delete on public.folio_snapshots to authenticated;
create policy own_read on public.folio_snapshots for select to authenticated using ((select auth.uid())=owner);
create policy own_write on public.folio_snapshots for insert to authenticated with check ((select auth.uid())=owner);
create policy own_remove on public.folio_snapshots for delete to authenticated using ((select auth.uid())=owner);
create function public.folio_limit_backups() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 delete from public.folio_snapshots where owner=new.owner and id in
 (select id from public.folio_snapshots where owner=new.owner order by created_at desc offset 12);
 return new;
end;
$$;
revoke execute on function public.folio_limit_backups() from public,anon,authenticated;
create trigger limit_backups after insert on public.folio_snapshots for each row execute function public.folio_limit_backups();
