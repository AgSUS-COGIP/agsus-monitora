
--
-- BANCO NOVO, PARTE 3: o que fica fora dos schemas do retrato.
--
reset search_path;
reset row_security;

-- Tempos dos papéis da API (como na produção).
alter role authenticated set statement_timeout = '8s';
alter role anon set statement_timeout = '3s';
alter role service_role set statement_timeout = '30s';

-- Primeiro acesso: liga a conta criada no login ao perfil com o mesmo e-mail.
drop trigger if exists ligar_perfil_do_monitora on auth.users;
create trigger ligar_perfil_do_monitora
  after insert on auth.users
  for each row execute function public.link_auth_user_profile();

-- Tempo real: a tela relê quando um edital muda.
do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_catalog.pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public'
          and tablename = 'TB_MONITORAMENTO_INDIGENA') then
    alter publication supabase_realtime add table public."TB_MONITORAMENTO_INDIGENA";
  end if;
end;
$$;

-- Arquivos: os dois espaços em uso, vazios.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('platform-assets', 'platform-assets', true, 6291456,
   array['image/jpeg', 'image/png', 'image/webp']),
  ('recursos-anexos', 'recursos-anexos', false, 20971520,
   array['application/pdf',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
         'application/msword', 'image/jpeg', 'image/png',
         'application/vnd.oasis.opendocument.text'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists monitora_branding_select_master on storage.objects;
create policy monitora_branding_select_master on storage.objects
for select to authenticated
using (bucket_id = 'platform-assets' and (storage.foldername(name))[1] = 'branding'
       and (select private.is_master()));

drop policy if exists monitora_branding_insert_master on storage.objects;
create policy monitora_branding_insert_master on storage.objects
for insert to authenticated
with check (bucket_id = 'platform-assets' and (storage.foldername(name))[1] = 'branding'
            and (select private.is_master()));

drop policy if exists monitora_branding_update_master on storage.objects;
create policy monitora_branding_update_master on storage.objects
for update to authenticated
using (bucket_id = 'platform-assets' and (storage.foldername(name))[1] = 'branding'
       and (select private.is_master()))
with check (bucket_id = 'platform-assets' and (storage.foldername(name))[1] = 'branding'
            and (select private.is_master()));

drop policy if exists monitora_branding_delete_master on storage.objects;
create policy monitora_branding_delete_master on storage.objects
for delete to authenticated
using (bucket_id = 'platform-assets' and (storage.foldername(name))[1] = 'branding'
       and (select private.is_master()));

drop policy if exists recursos_anexos_storage_select on storage.objects;
create policy recursos_anexos_storage_select on storage.objects
for select to authenticated
using (
  bucket_id = 'recursos-anexos'
  and (
    private."FC_PODE_BAIXAR_ANEXO_RECURSO"(name)
    or (owner_id = (select auth.uid())::text
        and created_at > now() - interval '10 minutes'
        and private."FC_PODE_ANEXO_RECURSO"(name, 2))
  )
);

drop policy if exists recursos_anexos_storage_insert on storage.objects;
create policy recursos_anexos_storage_insert on storage.objects
for insert to authenticated
with check (bucket_id = 'recursos-anexos' and private."FC_PODE_ANEXO_RECURSO"(name, 2));
