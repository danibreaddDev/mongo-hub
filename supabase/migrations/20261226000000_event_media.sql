-- Fotos y vídeos de los eventos: almacén privado, con los archivos en usuario/evento/.
-- No tiene equivalente en la base local: sin Supabase no hay subidas.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-media', 'event-media', false, 52428800, array['image/webp', 'video/mp4']);

create policy "Solo archivos propios de eventos" on storage.objects for all to authenticated
  using (
    bucket_id = 'event-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'event-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
