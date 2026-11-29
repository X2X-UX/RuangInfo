-- Public article covers; writes are restricted to trusted RuangInfo admins.

alter table public.articles
  add column if not exists cover_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ruanginfo-covers',
  'RuangInfo article covers',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']::text[]
)
on conflict (id) do update
set name = excluded.name,
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view RuangInfo covers" on storage.objects;
drop policy if exists "Admins read RuangInfo cover objects" on storage.objects;
drop policy if exists "Admins upload RuangInfo covers" on storage.objects;
drop policy if exists "Admins update RuangInfo covers" on storage.objects;
drop policy if exists "Admins delete RuangInfo covers" on storage.objects;

-- The bucket itself is public for image delivery; only admins can list object metadata.
create policy "Admins read RuangInfo cover objects"
  on storage.objects for select to authenticated
  using (bucket_id = 'ruanginfo-covers' and public.is_admin());

create policy "Admins upload RuangInfo covers"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'ruanginfo-covers' and public.is_admin());

create policy "Admins update RuangInfo covers"
  on storage.objects for update to authenticated
  using (bucket_id = 'ruanginfo-covers' and public.is_admin())
  with check (bucket_id = 'ruanginfo-covers' and public.is_admin());

create policy "Admins delete RuangInfo covers"
  on storage.objects for delete to authenticated
  using (bucket_id = 'ruanginfo-covers' and public.is_admin());
