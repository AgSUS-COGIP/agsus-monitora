-- Prévia de convocação, fila de e-mails e histórico. O processador SMTP é separado.
begin;

create table if not exists private."TB_CONFIG_ENVIO_CONVOCACAO" (
  "CO_CONFIG" boolean primary key check ("CO_CONFIG"),
  "ST_FILA_ATIVA" boolean not null default false
);
comment on table private."TB_CONFIG_ENVIO_CONVOCACAO" is 'Ativação operacional da fila após disponibilizar o processador no relay SMTP autorizado.';
insert into private."TB_CONFIG_ENVIO_CONVOCACAO" ("CO_CONFIG") values (true) on conflict do nothing;

create table if not exists private."TB_LOTE_ENVIO_CONVOCACAO" (
  "CO_LOTE" uuid primary key,
  "CO_EDITAL" uuid not null,
  "CO_AUTOR" uuid not null,
  "TP_CONVOCACAO" text not null check ("TP_CONVOCACAO" in ('contratacao', 'entrevista')),
  "DS_ASSUNTO" text not null check (length("DS_ASSUNTO") between 1 and 200),
  "DS_MENSAGEM" text not null check (length("DS_MENSAGEM") between 1 and 10000),
  "DS_PREVIA" text not null,
  "DT_CRIACAO" timestamptz not null default now()
);
comment on table private."TB_LOTE_ENVIO_CONVOCACAO" is 'Mensagem e escopo revisados pelo operador antes de colocar uma convocação na fila.';

create table if not exists private."TL_ENVIO_CONVOCACAO" (
  "CO_ENVIO" uuid primary key default gen_random_uuid(),
  "CO_LOTE" uuid not null references private."TB_LOTE_ENVIO_CONVOCACAO" ("CO_LOTE"),
  "CO_ORIGEM" uuid not null,
  "NO_DESTINATARIO" text not null,
  "DS_EMAIL" text not null check (length("DS_EMAIL") between 3 and 254),
  "DS_ENVIO" text not null unique,
  "TP_SITUACAO" text not null default 'NA_FILA'
    check ("TP_SITUACAO" in ('NA_FILA', 'PROCESSANDO', 'ENVIADO', 'FALHOU', 'INCERTO', 'CANCELADO')),
  "DS_RESULTADO" text,
  "CO_PROCESSAMENTO" uuid,
  "DT_PROCESSAMENTO" timestamptz,
  "DT_RESULTADO" timestamptz
);
comment on table private."TL_ENVIO_CONVOCACAO" is 'Resultado individual da tentativa SMTP. ENVIADO indica aceitação pelo servidor de correio.';

alter table private."TB_LOTE_ENVIO_CONVOCACAO" enable row level security;
alter table private."TL_ENVIO_CONVOCACAO" enable row level security;
alter table private."TB_CONFIG_ENVIO_CONVOCACAO" enable row level security;
revoke all on private."TB_CONFIG_ENVIO_CONVOCACAO", private."TB_LOTE_ENVIO_CONVOCACAO", private."TL_ENVIO_CONVOCACAO" from public, anon, authenticated, service_role;
create index if not exists "IX_LOTE_ENVIO_CONVOCACAO_EDITAL" on private."TB_LOTE_ENVIO_CONVOCACAO" ("CO_EDITAL", "TP_CONVOCACAO", "DT_CRIACAO" desc, "CO_LOTE");
create index if not exists "IX_ENVIO_CONVOCACAO_LOTE" on private."TL_ENVIO_CONVOCACAO" ("CO_LOTE");
create index if not exists "IX_ENVIO_CONVOCACAO_FILA" on private."TL_ENVIO_CONVOCACAO" ("TP_SITUACAO", "DT_PROCESSAMENTO", "CO_ENVIO") where "TP_SITUACAO" in ('NA_FILA', 'PROCESSANDO');

create or replace function private."FC_EXIGIR_ENVIO_CONVOCACAO"(p_edital uuid, p_tipo text)
returns void language plpgsql stable set search_path = '' as $$
begin
  if p_edital is null or (select auth.uid()) is null then
    raise exception 'Sessão ou edital indisponível.' using errcode = '42501';
  end if;
  if p_tipo = 'entrevista' then
    perform private."FC_EXIGIR_ENTREVISTAS_EDITAL"(p_edital, 2);
  elsif p_tipo = 'contratacao' and coalesce(private.pode_recurso('aprovados', 2), false) then
    perform private."FC_EXIGIR_AREA_EDITAL"(p_edital::text);
  else
    raise exception 'Sem permissão para as convocações deste edital.' using errcode = '42501';
  end if;
end;
$$;

create or replace function private."FC_DESTINATARIOS_ENVIO_CONVOCACAO"(p_edital uuid, p_tipo text, p_ids uuid[])
returns table(id uuid, nome text, email text, motivo text)
language sql stable set search_path = '' as $$
  with elegiveis as (
    select c.id, c.nome, c."CO_ANALISE_CURRICULAR" as analise
      from public."TB_CANDIDATO_APROVADO" c
      join public."TB_LISTA_APROVADO" l on l.id = c.lista_id
     where p_tipo = 'contratacao' and l.edital_id = p_edital::text and l.ativo and l.vigente
       and c.id = any(p_ids) and c.removido_em is null and (c.status is null or c.status = 'Convocado')
    union all
    select e."CO_ENTREVISTA", e."NO_CANDIDATO", e."CO_ANALISE_CURRICULAR"
      from public."TB_ENTREVISTA" e
     where p_tipo = 'entrevista' and e."CO_MONITORAMENTO" = p_edital
       and e."CO_ENTREVISTA" = any(p_ids) and e."ST_ATIVO" = 'S' and e."TP_ORIGEM" = 'sistema'
       and e."ST_COMPARECEU" is null and e."DT_CONCLUSAO" is null
       and e."CO_ANALISE_CURRICULAR" in (select c.analise from private."FC_CONVOCADOS_DA_LISTA"(private."FC_LISTA_CONVOCACAO_VIGENTE"(p_edital)) as c(analise))
  ), enderecos as (
    select e.id, e.nome, contatos.email, contatos.quantidade
      from elegiveis e
      left join public."TB_ANALISE_CURRICULAR" a on a.id = e.analise and a.ativo
      left join public."TB_MONITORAMENTO_INDIGENA" m on m.id = p_edital
      cross join lateral (
        select min(lower(btrim(c."DS_EMAIL"))) as email, count(distinct lower(btrim(c."DS_EMAIL"))) as quantidade
          from public."TB_EMPREGARE_CANDIDATO" c
         where c."CO_VAGA" = a.codigo_vaga and c."CO_CANDIDATO_EMPREGARE" = a.id_origem
           and a."CO_AREA" = m."CO_AREA" and c."ST_REGISTRO_ATIVO" = 'S'
           and length(btrim(c."DS_EMAIL")) <= 254 and btrim(c."DS_EMAIL") ~* '^[a-z0-9._%+!#$&=~-]+@[a-z0-9.-]+\.[a-z]{2,}$'
           and lower(btrim(c."DS_EMAIL")) !~ '\.(invalid|test|localhost)$'
      ) contatos
  )
  select pedido.id, coalesce(e.nome, 'Registro indisponível'),
         case when e.quantidade = 1 then e.email end,
         case when e.id is null then 'Fora da convocação vigente'
              when e.quantidade = 0 then 'Sem e-mail verificável no Empregare'
              when e.quantidade > 1 then 'Contatos divergentes no Empregare' end
    from (select distinct u.id from unnest(p_ids) u(id)) pedido
    left join enderecos e on e.id = pedido.id;
$$;

create or replace function public.prever_envios_convocacao(p_edital uuid, p_tipo text, p_ids uuid[], p_assunto text, p_mensagem text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_assunto text := btrim(coalesce(p_assunto, ''));
  v_mensagem text := btrim(coalesce(p_mensagem, ''));
  v_destinatarios jsonb;
begin
  perform private."FC_EXIGIR_ENVIO_CONVOCACAO"(p_edital, p_tipo);
  if coalesce(cardinality(p_ids), 0) not between 1 and 100 or array_position(p_ids, null) is not null
     or length(v_assunto) not between 1 and 200 or v_assunto ~ '[[:cntrl:]]'
     or length(v_mensagem) not between 1 and 10000 then
    raise exception 'Revise os destinatários, o assunto e a mensagem.' using errcode = '22023';
  end if;
  select jsonb_agg(jsonb_build_object('id', d.id, 'nome', d.nome, 'email', d.email, 'motivo',
         coalesce(d.motivo, case when count_email > 1 then 'Mesmo e-mail em mais de uma linha da seleção' end)) order by d.id)
    into v_destinatarios
    from (select d.*, count(*) over (partition by d.email) as count_email
            from private."FC_DESTINATARIOS_ENVIO_CONVOCACAO"(p_edital, p_tipo, p_ids) d) d;
  return jsonb_build_object('assunto', v_assunto, 'mensagem', v_mensagem, 'destinatarios', v_destinatarios,
    'fila_ativa', coalesce((select "ST_FILA_ATIVA" from private."TB_CONFIG_ENVIO_CONVOCACAO"), false),
    'confirmacao', encode(sha256(convert_to(jsonb_build_array(p_edital, p_tipo, v_assunto, v_mensagem, v_destinatarios)::text, 'UTF8')), 'hex'));
end;
$$;

create or replace function public.enfileirar_envios_convocacao(p_lote uuid, p_edital uuid, p_tipo text, p_ids uuid[], p_assunto text, p_mensagem text, p_confirmacao text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_previa jsonb;
  v_lote private."TB_LOTE_ENVIO_CONVOCACAO";
begin
  perform private."FC_EXIGIR_ENVIO_CONVOCACAO"(p_edital, p_tipo);
  if p_lote is null or p_confirmacao is null then raise exception 'Confira a prévia antes de enfileirar.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_lote::text, 0));
  select * into v_lote from private."TB_LOTE_ENVIO_CONVOCACAO" l where l."CO_LOTE" = p_lote;
  if found then
    if v_lote."CO_EDITAL" = p_edital and v_lote."TP_CONVOCACAO" = p_tipo and v_lote."CO_AUTOR" = (select auth.uid()) and v_lote."DS_PREVIA" = p_confirmacao then return p_lote; end if;
    raise exception 'Identificação de lote já usada.' using errcode = 'PT409';
  end if;
  if not coalesce((select "ST_FILA_ATIVA" from private."TB_CONFIG_ENVIO_CONVOCACAO"), false) then
    raise exception 'Processamento de e-mails ainda indisponível.' using errcode = 'PT503';
  end if;
  v_previa := public.prever_envios_convocacao(p_edital, p_tipo, p_ids, p_assunto, p_mensagem);
  if (v_previa ->> 'confirmacao') is distinct from p_confirmacao then
    raise exception 'A prévia mudou. Confira novamente os destinatários e a mensagem.' using errcode = 'PT409';
  end if;
  if exists (select 1 from jsonb_array_elements(v_previa -> 'destinatarios') d where d ->> 'motivo' is not null or d ->> 'email' is null) then
    raise exception 'Há destinatários impedidos. Revise a seleção.' using errcode = '22023';
  end if;
  insert into private."TB_LOTE_ENVIO_CONVOCACAO" values (p_lote, p_edital, (select auth.uid()), p_tipo, v_previa ->> 'assunto', v_previa ->> 'mensagem', p_confirmacao);
  begin
    insert into private."TL_ENVIO_CONVOCACAO" ("CO_LOTE", "CO_ORIGEM", "NO_DESTINATARIO", "DS_EMAIL", "DS_ENVIO")
    select p_lote, d.id, d.nome, d.email,
           encode(sha256(convert_to(jsonb_build_array(p_edital, p_tipo, d.email, v_previa ->> 'assunto', v_previa ->> 'mensagem')::text, 'UTF8')), 'hex')
      from jsonb_to_recordset(v_previa -> 'destinatarios') as d(id uuid, nome text, email text);
  exception when unique_violation then
    raise exception 'Uma mensagem idêntica já foi registrada para um dos destinatários. Consulte o histórico.' using errcode = 'PT409';
  end;
  return p_lote;
end;
$$;

create or replace function public.listar_envios_convocacao(p_edital uuid, p_tipo text, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private."FC_EXIGIR_ENVIO_CONVOCACAO"(p_edital, p_tipo);
  return (select coalesce(jsonb_agg(to_jsonb(linha) order by linha.criado_em desc, linha.id), '[]'::jsonb)
    from (
      select e."CO_ENVIO" as id, e."NO_DESTINATARIO" as nome, e."DS_EMAIL" as email,
             l."DS_ASSUNTO" as assunto, l."DS_MENSAGEM" as mensagem, l."DT_CRIACAO" as criado_em,
             e."DT_RESULTADO" as atualizado_em,
             case when e."TP_SITUACAO" = 'PROCESSANDO' and e."DT_PROCESSAMENTO" < now() - interval '15 minutes' then 'INCERTO' else e."TP_SITUACAO" end as situacao,
             e."DS_RESULTADO" as resultado
        from private."TB_LOTE_ENVIO_CONVOCACAO" l join private."TL_ENVIO_CONVOCACAO" e using ("CO_LOTE")
       where l."CO_EDITAL" = p_edital and l."TP_CONVOCACAO" = p_tipo
       order by l."DT_CRIACAO" desc, e."CO_ENVIO" offset greatest(coalesce(p_offset, 0), 0) limit 51
    ) linha);
end;
$$;

create or replace function public.reivindicar_envio_convocacao()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_envio private."TL_ENVIO_CONVOCACAO";
  v_lote private."TB_LOTE_ENVIO_CONVOCACAO";
  v_token uuid := gen_random_uuid();
begin
  if not coalesce((select "ST_FILA_ATIVA" from private."TB_CONFIG_ENVIO_CONVOCACAO"), false) then return null; end if;
  select e.* into v_envio from private."TL_ENVIO_CONVOCACAO" e
    join private."TB_LOTE_ENVIO_CONVOCACAO" l using ("CO_LOTE")
   where e."TP_SITUACAO" = 'NA_FILA'
   order by l."DT_CRIACAO", e."CO_ENVIO" limit 1 for update of e skip locked;
  if not found then return null; end if;
  select * into strict v_lote from private."TB_LOTE_ENVIO_CONVOCACAO" l where l."CO_LOTE" = v_envio."CO_LOTE";
  if not exists (select 1 from private."FC_DESTINATARIOS_ENVIO_CONVOCACAO"(v_lote."CO_EDITAL", v_lote."TP_CONVOCACAO", array[v_envio."CO_ORIGEM"]) d
                  where d.motivo is null and d.email = v_envio."DS_EMAIL") then
    update private."TL_ENVIO_CONVOCACAO" set "TP_SITUACAO" = 'CANCELADO', "DS_RESULTADO" = 'DESTINATARIO_ALTERADO', "DT_RESULTADO" = now()
     where "CO_ENVIO" = v_envio."CO_ENVIO";
    return jsonb_build_object('cancelado', true);
  end if;
  update private."TL_ENVIO_CONVOCACAO" set "TP_SITUACAO" = 'PROCESSANDO', "CO_PROCESSAMENTO" = v_token, "DT_PROCESSAMENTO" = now()
   where "CO_ENVIO" = v_envio."CO_ENVIO";
  return jsonb_build_object('id', v_envio."CO_ENVIO", 'token', v_token, 'email', v_envio."DS_EMAIL", 'assunto', v_lote."DS_ASSUNTO", 'mensagem', v_lote."DS_MENSAGEM");
end;
$$;

create or replace function public.concluir_envio_convocacao(p_envio uuid, p_token uuid, p_resultado text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_resultado is null or p_resultado not in ('ACEITO_SMTP', 'REJEITADO_SMTP', 'DESTINATARIO_RECUSADO', 'SMTP_INDISPONIVEL', 'RESPOSTA_INDETERMINADA') then
    raise exception 'Resultado inválido.' using errcode = '22023';
  end if;
  update private."TL_ENVIO_CONVOCACAO"
     set "DS_RESULTADO" = p_resultado, "DT_RESULTADO" = now(),
         "TP_SITUACAO" = case p_resultado when 'ACEITO_SMTP' then 'ENVIADO' when 'RESPOSTA_INDETERMINADA' then 'INCERTO' else 'FALHOU' end
   where "CO_ENVIO" = p_envio and "CO_PROCESSAMENTO" = p_token and "TP_SITUACAO" = 'PROCESSANDO';
  return found or exists (select 1 from private."TL_ENVIO_CONVOCACAO" where "CO_ENVIO" = p_envio and "CO_PROCESSAMENTO" = p_token and "DS_RESULTADO" = p_resultado);
end;
$$;

revoke all on function private."FC_EXIGIR_ENVIO_CONVOCACAO"(uuid, text), private."FC_DESTINATARIOS_ENVIO_CONVOCACAO"(uuid, text, uuid[]) from public, anon, authenticated, service_role;
revoke all on function public.prever_envios_convocacao(uuid, text, uuid[], text, text), public.enfileirar_envios_convocacao(uuid, uuid, text, uuid[], text, text, text), public.listar_envios_convocacao(uuid, text, integer) from public, anon, authenticated, service_role;
grant execute on function public.prever_envios_convocacao(uuid, text, uuid[], text, text), public.enfileirar_envios_convocacao(uuid, uuid, text, uuid[], text, text, text), public.listar_envios_convocacao(uuid, text, integer) to authenticated;
revoke all on function public.reivindicar_envio_convocacao(), public.concluir_envio_convocacao(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.reivindicar_envio_convocacao(), public.concluir_envio_convocacao(uuid, uuid, text) to service_role;

commit;
