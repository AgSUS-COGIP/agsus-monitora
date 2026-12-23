/*
  Um Supabase recém-criado, no que a estrutura do Yeendé encosta: papéis, login,
  arquivos, agenda, e o padrão dele de dar a anon/authenticated/service_role tudo
  o que nasce em `public`.
*/
import { PGlite } from "@electric-sql/pglite";
import { lembrarBanco } from "./bancos-abertos.ts";

export const PERMISSOES_PADRAO_DO_SUPABASE = `
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

export async function supabaseVazio(): Promise<PGlite> {
  const db = lembrarBanco(new PGlite());
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls; create role supabase_auth_admin;
    grant usage on schema public to anon, authenticated, service_role;
    create schema auth;
    create table auth.users (
      instance_id uuid, id uuid primary key, aud text, role text, email text,
      confirmation_token text, recovery_token text, email_change_token_new text, email_change text,
      raw_user_meta_data jsonb, raw_app_meta_data jsonb,
      last_sign_in_at timestamptz, created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
    create function auth.role() returns text language sql stable as $$ select current_user::text $$;
    create schema storage;
    create table storage.buckets (
      id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (
      id uuid primary key default gen_random_uuid(), bucket_id text, name text,
      owner_id text, created_at timestamptz default now(), metadata jsonb);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    create publication supabase_realtime;
    create schema cron;
    create table cron.job (
      jobid bigint generated always as identity primary key, jobname text unique,
      schedule text, command text, active boolean default true);
    create function cron.schedule(nome text, agenda text, comando text) returns bigint language sql as
      $$ insert into cron.job (jobname, schedule, command) values (nome, agenda, comando) returning jobid $$;
    create function cron.alter_job(job_id bigint, active boolean) returns void language sql as
      $$ update cron.job set active = $2 where jobid = $1 $$;
    create function cron.unschedule(job_id bigint) returns boolean language sql as
      $$ delete from cron.job where jobid = $1 returning true $$;
  `);
  return db;
}
