-- ════════════════════════════════════════════════════════════════════════════
-- 0004 · Storage: private bucket for wishlist inspiration images.
-- Objects live at  <owner-uuid>/<random>.<ext>
--   • owners upload/replace/delete inside their own folder only
--   • owners, their (revealed) Secret Santa and admins can read — via signed URLs
-- ════════════════════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wishlist-images', 'wishlist-images', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Safe path → owner parsing (never throws on malformed names).
create or replace function public.storage_owner(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_first text := split_part(p_name, '/', 1);
begin
  if v_first ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return v_first::uuid;
  end if;
  return null;
end;
$$;
grant execute on function public.storage_owner(text) to authenticated, service_role;

create policy "wishlist images: owner can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'wishlist-images' and public.storage_owner(name) = (select auth.uid()));

create policy "wishlist images: owner can update" on storage.objects
  for update to authenticated
  using (bucket_id = 'wishlist-images' and public.storage_owner(name) = (select auth.uid()))
  with check (bucket_id = 'wishlist-images' and public.storage_owner(name) = (select auth.uid()));

create policy "wishlist images: owner can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'wishlist-images' and public.storage_owner(name) = (select auth.uid()));

create policy "wishlist images: owner, santa, admin can read" on storage.objects
  for select to authenticated
  using (bucket_id = 'wishlist-images' and public.can_view_wishlist(public.storage_owner(name)));
