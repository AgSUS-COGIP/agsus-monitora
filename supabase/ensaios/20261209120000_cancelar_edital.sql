-- ENSAIO de supabase/migrations/20261209120000_cancelar_edital.sql: roda o corpo e desfaz (rollback).
-- Confere o registro dos cancelados de hoje, a retirada da lista do 88/2026, as três travas e, na
-- sessão de um administrador global ativo (só o id, nada pessoal na saída), desfazer e cancelar de
-- novo o 88/2026 pelas RPCs. Tudo desfeito no fim.
begin;

set local statement_timeout = '120s';

set local lock_timeout = '5s';

-- 0. Pré-requisitos ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('public."TB_CANCELAMENTO_EDITAL"') is not null then
    raise exception 'TB_CANCELAMENTO_EDITAL já existe: esta migration já foi aplicada.';
  end if;
  if to_regclass('public."TB_MONITORAMENTO_INDIGENA"') is null
     or to_regclass('public."TB_LISTA_APROVADO"') is null
     or to_regclass('public."TB_CANDIDATO_APROVADO"') is null
     or to_regclass('public."TB_PEDIDO_CASAMENTO_LISTA"') is null
     or to_regclass('public."TH_CRONOGRAMA_MONIT_INDIG"') is null
     or to_regprocedure('private."FC_PODE_VER_EDITAL"(uuid)') is null
     or to_regprocedure('private."FC_PODE_SUBSTITUIR_LISTA"()') is null
     or to_regprocedure('private."FC_ATUALIZAR_CONTRATADOS_DO_EDITAL"(uuid)') is null
     or to_regprocedure('private."FC_TEXTO_SEGURO_DO_AVISO"(text)') is null
     or to_regprocedure('private."FC_EH_TREINAMENTO"(text)') is null
     or to_regprocedure('private.autor_da_sessao()') is null
     or to_regprocedure('private.snapshot_monitoramento_cronograma(uuid)') is null
     or to_regprocedure('private.pode_recurso(text,integer)') is null then
    raise exception 'Faltam tabelas ou funções de que esta migration depende.';
  end if;
  -- A trava do status exige que nenhuma outra lista vigente de edital cancelado exista além da do 88.
  if (select count(*)
        from public."TB_MONITORAMENTO_INDIGENA" m
        join public."TB_LISTA_APROVADO" l on l.edital_id = m.id::text and l.vigente is true
       where lower(coalesce(m.status_override, m.status, '')) like '%cancel%'
         and m.id <> '8db4e70a-e4fa-48e5-a1f8-1f914deca6b2') > 0 then
    raise exception 'Há lista vigente de outro edital cancelado além do 88/2026: confira antes de aplicar.';
  end if;
end;
$$;

-- 1. A tabela ----------------------------------------------------------------------------------
create table public."TB_CANCELAMENTO_EDITAL" (
  "CO_CANCELAMENTO_EDITAL" uuid not null default gen_random_uuid(),
  "CO_MONITORAMENTO" uuid not null,
  "DT_DECISAO" date not null,
  "DS_MOTIVO" character varying(500) not null,
  "DS_DOCUMENTO" character varying(200),
  "TP_ORIGEM" character varying(10) not null default 'SISTEMA',
  "DS_STATUS_ANTERIOR" jsonb not null default '{}'::jsonb,
  "CO_LISTA_APROVADO" uuid,
  "ST_LISTA_ATIVA" character varying(1),
  "QT_CANDIDATO_LISTA" integer,
  "CO_USUARIO" uuid,
  "DS_EMAIL_USUARIO" character varying(320),
  "NO_USUARIO" character varying(255),
  "DT_REGISTRO" timestamptz not null default now(),
  "DT_DESFEITO" timestamptz,
  "DS_MOTIVO_DESFEITO" character varying(500),
  "CO_USUARIO_DESFEITO" uuid,
  "DS_EMAIL_USUARIO_DESFEITO" character varying(320),
  "NO_USUARIO_DESFEITO" character varying(255),
  constraint "PK_TB_CANCELAMENTO_EDITAL" primary key ("CO_CANCELAMENTO_EDITAL"),
  constraint "FK_MONITINDIG_CANCELEDITAL" foreign key ("CO_MONITORAMENTO")
    references public."TB_MONITORAMENTO_INDIGENA" (id),
  constraint "FK_LISTAAPROV_CANCELEDITAL" foreign key ("CO_LISTA_APROVADO")
    references public."TB_LISTA_APROVADO" (id),
  constraint "CK_CANCELEDITAL_DSMOTIVO" check (length(btrim("DS_MOTIVO")) between 10 and 500),
  constraint "CK_CANCELEDITAL_DTDECISAO" check ("DT_DECISAO" between date '2015-01-01' and date '2100-12-31'),
  constraint "CK_CANCELEDITAL_TPORIGEM" check ("TP_ORIGEM" in ('SISTEMA', 'MIGRACAO')),
  constraint "CK_CANCELEDITAL_STLISTAATIVA" check (
    ("CO_LISTA_APROVADO" is null and "ST_LISTA_ATIVA" is null)
    or ("CO_LISTA_APROVADO" is not null and "ST_LISTA_ATIVA" in ('S', 'N'))
  ),
  constraint "CK_CANCELEDITAL_STATUSANTERIOR" check (jsonb_typeof("DS_STATUS_ANTERIOR") = 'object'),
  constraint "CK_CANCELEDITAL_DESFEITO" check (
    ("DT_DESFEITO" is null and "DS_MOTIVO_DESFEITO" is null and "CO_USUARIO_DESFEITO" is null)
    or ("DT_DESFEITO" is not null and length(btrim("DS_MOTIVO_DESFEITO")) between 10 and 500)
  ),
  constraint "CK_CANCELEDITAL_AUTOR" check ("TP_ORIGEM" = 'MIGRACAO' or "CO_USUARIO" is not null)
);

create unique index "UK_CANCELEDITAL_ABERTO"
  on public."TB_CANCELAMENTO_EDITAL" ("CO_MONITORAMENTO") where "DT_DESFEITO" is null;
create index "IN_FKCANCELEDITAL_MONIT"
  on public."TB_CANCELAMENTO_EDITAL" ("CO_MONITORAMENTO", "DT_REGISTRO" desc);
create index "IN_FKCANCELEDITAL_LISTAAPROV"
  on public."TB_CANCELAMENTO_EDITAL" ("CO_LISTA_APROVADO") where "CO_LISTA_APROVADO" is not null;

comment on table public."TB_CANCELAMENTO_EDITAL" is
  'Cancelamentos de edital (20261209120000): a decisão (data, motivo, documento), quem registrou, o status de antes e a lista de aprovados retirada; desfazer fecha a linha com quem, quando e o motivo. Um aberto por edital (UK_CANCELEDITAL_ABERTO); nada se apaga. Escrita só por cancelar_edital e desfazer_cancelamento_edital.';
comment on column public."TB_CANCELAMENTO_EDITAL"."CO_CANCELAMENTO_EDITAL" is 'Identificador do cancelamento.';
comment on column public."TB_CANCELAMENTO_EDITAL"."CO_MONITORAMENTO" is 'Edital cancelado (TB_MONITORAMENTO_INDIGENA.id).';
comment on column public."TB_CANCELAMENTO_EDITAL"."DT_DECISAO" is 'Data da decisão de cancelar (a do ato), copiada para status_override_data do edital.';
comment on column public."TB_CANCELAMENTO_EDITAL"."DS_MOTIVO" is 'Motivo do cancelamento (10 a 500 caracteres, sem CPF nem e-mail), copiado para status_override_motivo do edital.';
comment on column public."TB_CANCELAMENTO_EDITAL"."DS_DOCUMENTO" is 'Documento que formaliza o cancelamento (ofício, processo SEI), opcional, até 200 caracteres.';
comment on column public."TB_CANCELAMENTO_EDITAL"."TP_ORIGEM" is 'SISTEMA (pela tela de Editais) ou MIGRACAO (edital que já estava "Cancelado" em 09/12/2026, sem autor registrado).';
comment on column public."TB_CANCELAMENTO_EDITAL"."DS_STATUS_ANTERIOR" is 'O status do edital antes do cancelamento (status, etapa_override e status_override com motivo, data e previsão de retomada), devolvido ao desfazer. JSON objeto.';
comment on column public."TB_CANCELAMENTO_EDITAL"."CO_LISTA_APROVADO" is 'Lista de aprovados vigente retirada pelo cancelamento (TB_LISTA_APROVADO.id); nulo se o edital não tinha lista.';
comment on column public."TB_CANCELAMENTO_EDITAL"."ST_LISTA_ATIVA" is 'S/N: a lista retirada estava ativa; ao desfazer, ela volta assim. Nulo sem lista.';
comment on column public."TB_CANCELAMENTO_EDITAL"."QT_CANDIDATO_LISTA" is 'Candidatos (não removidos) da lista retirada, no momento do cancelamento.';
comment on column public."TB_CANCELAMENTO_EDITAL"."CO_USUARIO" is 'Quem registrou o cancelamento (auth.uid); nulo só na origem MIGRACAO.';
comment on column public."TB_CANCELAMENTO_EDITAL"."DS_EMAIL_USUARIO" is 'E-mail de quem registrou, copiado da sessão.';
comment on column public."TB_CANCELAMENTO_EDITAL"."NO_USUARIO" is 'Nome de quem registrou, copiado do perfil.';
comment on column public."TB_CANCELAMENTO_EDITAL"."DT_REGISTRO" is 'Quando o cancelamento foi registrado no sistema.';
comment on column public."TB_CANCELAMENTO_EDITAL"."DT_DESFEITO" is 'Quando o cancelamento foi desfeito; nulo = edital cancelado.';
comment on column public."TB_CANCELAMENTO_EDITAL"."DS_MOTIVO_DESFEITO" is 'Motivo de desfazer o cancelamento (10 a 500 caracteres).';
comment on column public."TB_CANCELAMENTO_EDITAL"."CO_USUARIO_DESFEITO" is 'Quem desfez o cancelamento (auth.uid).';
comment on column public."TB_CANCELAMENTO_EDITAL"."DS_EMAIL_USUARIO_DESFEITO" is 'E-mail de quem desfez, copiado da sessão.';
comment on column public."TB_CANCELAMENTO_EDITAL"."NO_USUARIO_DESFEITO" is 'Nome de quem desfez, copiado do perfil.';
comment on constraint "PK_TB_CANCELAMENTO_EDITAL" on public."TB_CANCELAMENTO_EDITAL" is 'Um identificador por cancelamento.';
comment on constraint "FK_MONITINDIG_CANCELEDITAL" on public."TB_CANCELAMENTO_EDITAL" is 'Edital cancelado.';
comment on constraint "FK_LISTAAPROV_CANCELEDITAL" on public."TB_CANCELAMENTO_EDITAL" is 'Lista de aprovados retirada.';
comment on constraint "CK_CANCELEDITAL_DSMOTIVO" on public."TB_CANCELAMENTO_EDITAL" is 'Motivo de 10 a 500 caracteres.';
comment on constraint "CK_CANCELEDITAL_DTDECISAO" on public."TB_CANCELAMENTO_EDITAL" is 'Data da decisão entre 2015 e 2100, como as datas do edital.';
comment on constraint "CK_CANCELEDITAL_TPORIGEM" on public."TB_CANCELAMENTO_EDITAL" is 'SISTEMA ou MIGRACAO.';
comment on constraint "CK_CANCELEDITAL_STLISTAATIVA" on public."TB_CANCELAMENTO_EDITAL" is 'Com lista retirada, S ou N; sem lista, nulo.';
comment on constraint "CK_CANCELEDITAL_STATUSANTERIOR" on public."TB_CANCELAMENTO_EDITAL" is 'O status de antes é um objeto JSON.';
comment on constraint "CK_CANCELEDITAL_DESFEITO" on public."TB_CANCELAMENTO_EDITAL" is 'Desfazer exige data e motivo de 10 a 500 caracteres; aberto não tem nada do desfazer.';
comment on constraint "CK_CANCELEDITAL_AUTOR" on public."TB_CANCELAMENTO_EDITAL" is 'Pela tela sempre há autor; só a origem MIGRACAO fica sem.';
comment on index public."UK_CANCELEDITAL_ABERTO" is 'No máximo um cancelamento aberto (não desfeito) por edital.';
comment on index public."IN_FKCANCELEDITAL_MONIT" is 'Histórico dos cancelamentos de um edital, do mais recente.';
comment on index public."IN_FKCANCELEDITAL_LISTAAPROV" is 'Índice da FK da lista retirada.';

alter table public."TB_CANCELAMENTO_EDITAL" enable row level security;
revoke all on public."TB_CANCELAMENTO_EDITAL" from public, anon, authenticated, service_role;

-- 2. O predicado -------------------------------------------------------------------------------
create function private."FC_EDITAL_CANCELADO"(p_edital uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public."TB_CANCELAMENTO_EDITAL" c
     where c."CO_MONITORAMENTO" = p_edital and c."DT_DESFEITO" is null
  );
$$;

comment on function private."FC_EDITAL_CANCELADO"(uuid) is
  'Verdadeiro se o edital tem cancelamento aberto em TB_CANCELAMENTO_EDITAL (20261209120000).';
revoke all on function private."FC_EDITAL_CANCELADO"(uuid) from public, anon, authenticated;

-- 3. As travas ---------------------------------------------------------------------------------
create function private."FC_TG_STATUS_CANCELADO"()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_novo boolean := lower(coalesce(new.status_override, new.status, '')) like '%cancel%';
  v_antigo boolean := tg_op = 'UPDATE'
                      and lower(coalesce(old.status_override, old.status, '')) like '%cancel%';
begin
  if v_novo is distinct from v_antigo
     and not private."FC_EH_TREINAMENTO"(new."ST_TREINAMENTO")
     and coalesce(current_setting('agsus.cancelamento_edital', true), '') <> 'sim' then
    raise exception 'Cancelar um edital, ou desfazer o cancelamento, só por Editais (Cancelar edital), com a data e o motivo.'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

comment on function private."FC_TG_STATUS_CANCELADO"() is
  'Gatilho TBA_STATUS_CANCELADO: recusa pôr ou tirar "Cancelado" no status de um edital (status manual excepcional ou status) fora de cancelar_edital e desfazer_cancelamento_edital, que ligam agsus.cancelamento_edital na transação. O edital de treinamento passa (o reinício dele limpa o status). 20261209120000.';
revoke all on function private."FC_TG_STATUS_CANCELADO"() from public, anon, authenticated;

create trigger "TBA_STATUS_CANCELADO"
  before insert or update of status, status_override on public."TB_MONITORAMENTO_INDIGENA"
  for each row execute function private."FC_TG_STATUS_CANCELADO"();
comment on trigger "TBA_STATUS_CANCELADO" on public."TB_MONITORAMENTO_INDIGENA" is
  'Pôr ou tirar "Cancelado" no status só pelas RPCs do cancelamento (private."FC_TG_STATUS_CANCELADO"). 20261209120000.';

create function private."FC_TG_LISTA_DE_EDITAL_CANCELADO"()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.vigente is true
     and (tg_op = 'INSERT' or old.vigente is not true or (new.ativo and not old.ativo))
     and exists (select 1 from public."TB_CANCELAMENTO_EDITAL" c
                  where c."CO_MONITORAMENTO"::text = new.edital_id and c."DT_DESFEITO" is null) then
    raise exception 'Edital cancelado: não recebe lista de aprovados. Para publicar, desfaça o cancelamento em Editais.'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

comment on function private."FC_TG_LISTA_DE_EDITAL_CANCELADO"() is
  'Gatilho TBA_LISTAAPROV_CANCELADO: edital com cancelamento aberto não recebe lista vigente nova (XLSX, Classificação, robô ou SQL), nem volta a dele a vigente ou ativa. 20261209120000.';
revoke all on function private."FC_TG_LISTA_DE_EDITAL_CANCELADO"() from public, anon, authenticated;

create trigger "TBA_LISTAAPROV_CANCELADO"
  before insert or update of vigente, ativo on public."TB_LISTA_APROVADO"
  for each row execute function private."FC_TG_LISTA_DE_EDITAL_CANCELADO"();
comment on trigger "TBA_LISTAAPROV_CANCELADO" on public."TB_LISTA_APROVADO" is
  'Edital cancelado não recebe nem reativa lista de aprovados (private."FC_TG_LISTA_DE_EDITAL_CANCELADO"). 20261209120000.';

create function private."FC_TG_PEDIDO_DE_EDITAL_CANCELADO"()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private."FC_EDITAL_CANCELADO"(new."CO_MONITORAMENTO") then
    raise exception 'Edital cancelado: não recebe lista de aprovados. Para publicar, desfaça o cancelamento em Editais.'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

comment on function private."FC_TG_PEDIDO_DE_EDITAL_CANCELADO"() is
  'Gatilho TBA_PEDCASLISTA_CANCELADO: recusa o pedido de nova versão da lista (pedir_casamento_da_lista, XLSX ou Classificação) de edital cancelado, antes de o robô do casamento rodar. 20261209120000.';
revoke all on function private."FC_TG_PEDIDO_DE_EDITAL_CANCELADO"() from public, anon, authenticated;

create trigger "TBA_PEDCASLISTA_CANCELADO"
  before insert on public."TB_PEDIDO_CASAMENTO_LISTA"
  for each row execute function private."FC_TG_PEDIDO_DE_EDITAL_CANCELADO"();
comment on trigger "TBA_PEDCASLISTA_CANCELADO" on public."TB_PEDIDO_CASAMENTO_LISTA" is
  'Pedido de lista nova de edital cancelado é recusado (private."FC_TG_PEDIDO_DE_EDITAL_CANCELADO"). 20261209120000.';

-- 4. Leitura para a tela -------------------------------------------------------------------------
create function public.obter_cancelamento_do_edital(p_edital uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_m public."TB_MONITORAMENTO_INDIGENA"%rowtype;
  v_lista jsonb;
  v_atual jsonb;
  v_historico jsonb;
  v_edita boolean;
begin
  if (select auth.uid()) is null then
    raise exception 'Sessão necessária' using errcode = '42501';
  end if;
  if not (private.pode_recurso('nucleo', 1) or private.pode_recurso('calendario', 1)) then
    raise exception 'Sem permissão para este recurso' using errcode = '42501';
  end if;
  select * into v_m from public."TB_MONITORAMENTO_INDIGENA" where id = p_edital;
  if not found or not private."FC_PODE_VER_EDITAL"(p_edital) then
    raise exception 'Edital não encontrado' using errcode = '22023';
  end if;
  v_edita := private.pode_recurso('nucleo', 2) or private.pode_recurso('calendario', 2);

  select jsonb_build_object(
           'id', l.id,
           'ativa', l.ativo,
           'origem', l."TP_ORIGEM",
           'importada_em', l.importado_em,
           'candidatos', count(c.id),
           'com_situacao', count(c.id) filter (where c.status is not null
                                                  or nullif(btrim(c.matricula), '') is not null
                                                  or c.sub_judice))
    into v_lista
    from public."TB_LISTA_APROVADO" l
    left join public."TB_CANDIDATO_APROVADO" c on c.lista_id = l.id and c.removido_em is null
   where l.edital_id = p_edital::text and l.vigente is true
   group by l.id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c."CO_CANCELAMENTO_EDITAL",
           'data_decisao', c."DT_DECISAO",
           'motivo', c."DS_MOTIVO",
           'documento', c."DS_DOCUMENTO",
           'origem', c."TP_ORIGEM",
           'registrado_em', c."DT_REGISTRO",
           'registrado_por', c."NO_USUARIO",
           'lista_retirada', c."CO_LISTA_APROVADO" is not null,
           'candidatos_da_lista', c."QT_CANDIDATO_LISTA",
           'desfeito_em', c."DT_DESFEITO",
           'motivo_desfeito', c."DS_MOTIVO_DESFEITO",
           'desfeito_por', c."NO_USUARIO_DESFEITO"
         ) order by c."DT_REGISTRO" desc), '[]'::jsonb)
    into v_historico
    from public."TB_CANCELAMENTO_EDITAL" c
   where c."CO_MONITORAMENTO" = p_edital;

  select h.value into v_atual
    from jsonb_array_elements(v_historico) h
   where h.value ->> 'desfeito_em' is null
   limit 1;

  return jsonb_build_object(
    'edital_id', v_m.id,
    'edital', v_m.edital,
    'treinamento', private."FC_EH_TREINAMENTO"(v_m."ST_TREINAMENTO"),
    'cancelado', v_atual is not null,
    'atual', v_atual,
    'historico', v_historico,
    'lista_vigente', v_lista,
    'pode_cancelar', v_edita and v_atual is null and not private."FC_EH_TREINAMENTO"(v_m."ST_TREINAMENTO"),
    'pode_desfazer', v_edita and v_atual is not null,
    'pode_retirar_lista_com_situacao', private."FC_PODE_SUBSTITUIR_LISTA"()
  );
end;
$$;

comment on function public.obter_cancelamento_do_edital(uuid) is
  'Para a tela de Editais (20261209120000): o cancelamento aberto (atual) e o histórico do edital, a lista de aprovados vigente (id, ativa, origem, importada_em, candidatos, com_situacao = com status, matrícula ou sub judice) e o que quem chama pode fazer (pode_cancelar, pode_desfazer, pode_retirar_lista_com_situacao). Exige Núcleo ou Calendário (leitor) e ver o edital.';
revoke all on function public.obter_cancelamento_do_edital(uuid) from public, anon;
grant execute on function public.obter_cancelamento_do_edital(uuid) to authenticated;

-- 5. Cancelar ----------------------------------------------------------------------------------
create function public.cancelar_edital(
  p_edital uuid,
  p_data_decisao date,
  p_motivo text,
  p_documento text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
  v_documento text := nullif(btrim(coalesce(p_documento, '')), '');
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_m public."TB_MONITORAMENTO_INDIGENA"%rowtype;
  v_lista public."TB_LISTA_APROVADO"%rowtype;
  v_candidatos integer := 0;
  v_com_situacao integer := 0;
  v_autor record;
  v_id uuid;
  v_cronograma jsonb;
begin
  if v_uid is null then
    raise exception 'Sessão necessária' using errcode = '42501';
  end if;
  -- A mesma permissão de salvar o edital e, abaixo, a área.
  if not (private.pode_recurso('nucleo', 2) or private.pode_recurso('calendario', 2)) then
    raise exception 'Sem permissão para este recurso' using errcode = '42501';
  end if;
  if v_motivo is null or length(v_motivo) not between 10 and 500 then
    raise exception 'Escreva o motivo (10 a 500 caracteres)' using errcode = '22023';
  end if;
  if v_documento is not null and length(v_documento) > 200 then
    raise exception 'O documento tem até 200 caracteres' using errcode = '22023';
  end if;
  if not private."FC_TEXTO_SEGURO_DO_AVISO"(v_motivo)
     or (v_documento is not null and not private."FC_TEXTO_SEGURO_DO_AVISO"(v_documento)) then
    raise exception 'O motivo e o documento não podem ter CPF nem e-mail' using errcode = '22023';
  end if;
  if p_data_decisao is null or p_data_decisao < date '2015-01-01' or p_data_decisao > v_hoje then
    raise exception 'Informe a data da decisão (até hoje)' using errcode = '22023';
  end if;

  select * into v_m from public."TB_MONITORAMENTO_INDIGENA" where id = p_edital for update;
  if not found or not private."FC_PODE_VER_EDITAL"(p_edital) then
    raise exception 'Edital não encontrado' using errcode = '22023';
  end if;
  if private."FC_EH_TREINAMENTO"(v_m."ST_TREINAMENTO") then
    raise exception 'O edital de treinamento não se cancela: use Reiniciar treinamento' using errcode = '22023';
  end if;
  -- A mesma trava do salvar do edital.
  if not pg_try_advisory_xact_lock(hashtext('cronograma:' || p_edital::text)::bigint) then
    raise exception 'Outra alteração deste edital está em andamento' using errcode = '55P03';
  end if;
  if private."FC_EDITAL_CANCELADO"(p_edital) then
    raise exception 'O edital já está cancelado' using errcode = '22023';
  end if;

  select * into v_lista
    from public."TB_LISTA_APROVADO" l
   where l.edital_id = p_edital::text and l.vigente is true
   for update;
  if found then
    select count(*), count(*) filter (where c.status is not null
                                         or nullif(btrim(c.matricula), '') is not null
                                         or c.sub_judice)
      into v_candidatos, v_com_situacao
      from public."TB_CANDIDATO_APROVADO" c
     where c.lista_id = v_lista.id and c.removido_em is null;
    if v_com_situacao > 0 and not private."FC_PODE_SUBSTITUIR_LISTA"() then
      raise exception 'A lista de aprovados tem candidato com status, matrícula ou sub judice: só quem substitui listas (administrador ou Importação nível administrador) cancela este edital.'
        using errcode = '42501';
    end if;
  end if;

  select * into v_autor from private.autor_da_sessao();

  insert into public."TB_CANCELAMENTO_EDITAL" (
    "CO_MONITORAMENTO", "DT_DECISAO", "DS_MOTIVO", "DS_DOCUMENTO", "TP_ORIGEM",
    "DS_STATUS_ANTERIOR", "CO_LISTA_APROVADO", "ST_LISTA_ATIVA", "QT_CANDIDATO_LISTA",
    "CO_USUARIO", "DS_EMAIL_USUARIO", "NO_USUARIO")
  values (
    p_edital, p_data_decisao, v_motivo, v_documento, 'SISTEMA',
    jsonb_build_object(
      'status', v_m.status,
      'etapa_override', v_m.etapa_override,
      'status_override', v_m.status_override,
      'status_override_motivo', v_m.status_override_motivo,
      'status_override_data', v_m.status_override_data,
      'status_override_previsao_retomada', v_m.status_override_previsao_retomada),
    v_lista.id,
    case when v_lista.id is null then null when v_lista.ativo then 'S' else 'N' end,
    case when v_lista.id is null then null else v_candidatos end,
    v_uid, v_autor.email, v_autor.nome)
  returning "CO_CANCELAMENTO_EDITAL" into v_id;

  -- A lista sai de circulação como em "remover lista": guardada, sem ser a vigente.
  if v_lista.id is not null then
    update public."TB_LISTA_APROVADO"
       set vigente = false, ativo = false, substituido_por = v_uid, substituido_em = now(),
           updated_at = now(),
           "DS_EMAIL_SUBSTITUICAO" = v_autor.email, "NO_USUARIO_SUBSTITUICAO" = v_autor.nome
     where id = v_lista.id;
  end if;

  perform set_config('agsus.cancelamento_edital', 'sim', true);
  update public."TB_MONITORAMENTO_INDIGENA"
     set status = 'Cancelado',
         status_override = 'Cancelado',
         status_override_motivo = v_motivo,
         status_override_data = p_data_decisao,
         status_override_previsao_retomada = null,
         updated_by = v_uid,
         updated_at = now()
   where id = p_edital;
  perform set_config('agsus.cancelamento_edital', '', true);

  if v_lista.id is not null then
    perform private."FC_ATUALIZAR_CONTRATADOS_DO_EDITAL"(p_edital);
  end if;

  v_cronograma := private.snapshot_monitoramento_cronograma(p_edital);
  insert into public."TH_CRONOGRAMA_MONIT_INDIG" (
    monitoramento_id, acao, motivo, created_by, created_by_email,
    cronograma_antes, cronograma_depois, alteracoes, total_alteracoes)
  values (
    p_edital, 'status', 'Edital cancelado: ' || v_motivo, v_uid, v_autor.email,
    v_cronograma, v_cronograma,
    jsonb_build_array(jsonb_build_object('tipo', 'status', 'campo', 'status',
                                         'antes', coalesce(v_m.status_override, v_m.status),
                                         'depois', 'Cancelado')),
    1);

  return jsonb_build_object(
    'id', v_id,
    'edital_id', p_edital,
    'edital', v_m.edital,
    'data_decisao', p_data_decisao,
    'cancelado_em', now(),
    'lista_retirada', case when v_lista.id is null then null
                           else jsonb_build_object('id', v_lista.id, 'candidatos', v_candidatos) end
  );
end;
$$;

comment on function public.cancelar_edital(uuid, date, text, text) is
  'Cancela o edital (20261209120000): grava TB_CANCELAMENTO_EDITAL (data da decisão até hoje, motivo de 10 a 500 e documento até 200, sem CPF nem e-mail), põe status e status manual excepcional "Cancelado" com o motivo e a data, retira a lista de aprovados vigente (vigente e ativo = false, guardada; contratados recalculados) e registra no histórico do cronograma (ação status). Exige quem edita editais (Núcleo ou Calendário, editor) e ver o edital; lista com candidato com status, matrícula ou sub judice exige também FC_PODE_SUBSTITUIR_LISTA. Recusa edital de treinamento e o já cancelado. Devolve {id, edital_id, edital, data_decisao, cancelado_em, lista_retirada: {id, candidatos} | null}.';
revoke all on function public.cancelar_edital(uuid, date, text, text) from public, anon;
grant execute on function public.cancelar_edital(uuid, date, text, text) to authenticated;

-- 6. Desfazer ----------------------------------------------------------------------------------
create function public.desfazer_cancelamento_edital(p_edital uuid, p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
  v_m public."TB_MONITORAMENTO_INDIGENA"%rowtype;
  v_c public."TB_CANCELAMENTO_EDITAL"%rowtype;
  v_antes jsonb;
  v_autor record;
  v_lista_devolvida boolean := false;
  v_cronograma jsonb;
begin
  if v_uid is null then
    raise exception 'Sessão necessária' using errcode = '42501';
  end if;
  if not (private.pode_recurso('nucleo', 2) or private.pode_recurso('calendario', 2)) then
    raise exception 'Sem permissão para este recurso' using errcode = '42501';
  end if;
  if v_motivo is null or length(v_motivo) not between 10 and 500 then
    raise exception 'Escreva o motivo (10 a 500 caracteres)' using errcode = '22023';
  end if;
  if not private."FC_TEXTO_SEGURO_DO_AVISO"(v_motivo) then
    raise exception 'O motivo não pode ter CPF nem e-mail' using errcode = '22023';
  end if;

  select * into v_m from public."TB_MONITORAMENTO_INDIGENA" where id = p_edital for update;
  if not found or not private."FC_PODE_VER_EDITAL"(p_edital) then
    raise exception 'Edital não encontrado' using errcode = '22023';
  end if;
  if not pg_try_advisory_xact_lock(hashtext('cronograma:' || p_edital::text)::bigint) then
    raise exception 'Outra alteração deste edital está em andamento' using errcode = '55P03';
  end if;
  select * into v_c from public."TB_CANCELAMENTO_EDITAL"
   where "CO_MONITORAMENTO" = p_edital and "DT_DESFEITO" is null
   for update;
  if not found then
    raise exception 'O edital não está cancelado' using errcode = '22023';
  end if;

  select * into v_autor from private.autor_da_sessao();

  -- Fecha primeiro: a trava da lista olha o cancelamento aberto.
  update public."TB_CANCELAMENTO_EDITAL"
     set "DT_DESFEITO" = now(), "DS_MOTIVO_DESFEITO" = v_motivo, "CO_USUARIO_DESFEITO" = v_uid,
         "DS_EMAIL_USUARIO_DESFEITO" = v_autor.email, "NO_USUARIO_DESFEITO" = v_autor.nome
   where "CO_CANCELAMENTO_EDITAL" = v_c."CO_CANCELAMENTO_EDITAL";

  -- A lista retirada volta a ser a vigente, se nenhuma outra tomou o lugar.
  if v_c."CO_LISTA_APROVADO" is not null
     and not exists (select 1 from public."TB_LISTA_APROVADO" l
                      where l.edital_id = p_edital::text and l.vigente is true) then
    update public."TB_LISTA_APROVADO"
       set vigente = true, ativo = (v_c."ST_LISTA_ATIVA" = 'S'), substituido_por = null,
           substituido_em = null, "DS_EMAIL_SUBSTITUICAO" = null, "NO_USUARIO_SUBSTITUICAO" = null,
           updated_at = now()
     where id = v_c."CO_LISTA_APROVADO" and vigente is false;
    v_lista_devolvida := found;
  end if;

  -- O status de antes; sem ele (origem MIGRACAO), sai o status manual e fica "Em andamento" até o
  -- próximo salvar do edital recalcular pelas datas.
  v_antes := v_c."DS_STATUS_ANTERIOR";
  perform set_config('agsus.cancelamento_edital', 'sim', true);
  update public."TB_MONITORAMENTO_INDIGENA"
     set status = case when v_antes ? 'status' then v_antes ->> 'status' else 'Em andamento' end,
         etapa_override = case when v_antes ? 'etapa_override' then v_antes ->> 'etapa_override'
                               else etapa_override end,
         status_override = v_antes ->> 'status_override',
         status_override_motivo = v_antes ->> 'status_override_motivo',
         status_override_data = (v_antes ->> 'status_override_data')::date,
         status_override_previsao_retomada = (v_antes ->> 'status_override_previsao_retomada')::date,
         updated_by = v_uid,
         updated_at = now()
   where id = p_edital;
  perform set_config('agsus.cancelamento_edital', '', true);

  if v_lista_devolvida then
    perform private."FC_ATUALIZAR_CONTRATADOS_DO_EDITAL"(p_edital);
  end if;

  v_cronograma := private.snapshot_monitoramento_cronograma(p_edital);
  insert into public."TH_CRONOGRAMA_MONIT_INDIG" (
    monitoramento_id, acao, motivo, created_by, created_by_email,
    cronograma_antes, cronograma_depois, alteracoes, total_alteracoes)
  values (
    p_edital, 'status', 'Cancelamento desfeito: ' || v_motivo, v_uid, v_autor.email,
    v_cronograma, v_cronograma,
    jsonb_build_array(jsonb_build_object('tipo', 'status', 'campo', 'status',
                                         'antes', 'Cancelado',
                                         'depois', coalesce(v_antes ->> 'status_override',
                                                            v_antes ->> 'status', 'Em andamento'))),
    1);

  return jsonb_build_object(
    'id', v_c."CO_CANCELAMENTO_EDITAL",
    'edital_id', p_edital,
    'edital', v_m.edital,
    'desfeito_em', now(),
    'lista_devolvida', v_lista_devolvida
  );
end;
$$;

comment on function public.desfazer_cancelamento_edital(uuid, text) is
  'Desfaz o cancelamento aberto do edital (20261209120000): fecha a linha de TB_CANCELAMENTO_EDITAL com o motivo (10 a 500, sem CPF nem e-mail), devolve a lista retirada (vigente, com o ativo de antes) se nenhuma outra for a vigente, volta o status de antes (DS_STATUS_ANTERIOR; sem ele, sai o status manual e fica "Em andamento") e registra no histórico do cronograma. Mesma permissão de cancelar_edital. Devolve {id, edital_id, edital, desfeito_em, lista_devolvida}.';
revoke all on function public.desfazer_cancelamento_edital(uuid, text) from public, anon;
grant execute on function public.desfazer_cancelamento_edital(uuid, text) to authenticated;

-- 7. Os cancelados de hoje -----------------------------------------------------------------------
-- Entram no registro com o motivo e a data do status excepcional, sem autor (origem MIGRACAO). O
-- status de antes não é conhecido: fica vazio, e desfazer cai no "Em andamento".
insert into public."TB_CANCELAMENTO_EDITAL" (
  "CO_MONITORAMENTO", "DT_DECISAO", "DS_MOTIVO", "TP_ORIGEM", "DS_STATUS_ANTERIOR",
  "CO_LISTA_APROVADO", "ST_LISTA_ATIVA", "QT_CANDIDATO_LISTA")
select m.id,
       coalesce(m.status_override_data, m.updated_at::date),
       btrim(m.status_override_motivo),
       'MIGRACAO',
       '{}'::jsonb,
       l.id,
       case when l.id is null then null when l.ativo then 'S' else 'N' end,
       case when l.id is null then null
            else (select count(*) from public."TB_CANDIDATO_APROVADO" c
                   where c.lista_id = l.id and c.removido_em is null)::integer end
  from public."TB_MONITORAMENTO_INDIGENA" m
  left join public."TB_LISTA_APROVADO" l on l.edital_id = m.id::text and l.vigente is true
 where lower(coalesce(m.status_override, m.status, '')) like '%cancel%'
   and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO");

-- A lista do 88/2026 sai de circulação, como faria o cancelar.
update public."TB_LISTA_APROVADO" l
   set vigente = false, ativo = false, substituido_em = now(), updated_at = now(),
       "NO_USUARIO_SUBSTITUICAO" = 'Cancelamento do edital (migration 20261209120000)'
  from public."TB_CANCELAMENTO_EDITAL" c
 where c."CO_LISTA_APROVADO" = l.id and l.vigente is true;

select private."FC_ATUALIZAR_CONTRATADOS_DO_EDITAL"(c."CO_MONITORAMENTO")
  from public."TB_CANCELAMENTO_EDITAL" c
 where c."CO_LISTA_APROVADO" is not null;

-- 8. Conferência ---------------------------------------------------------------------------------
do $$
declare
  v_registrados integer;
  v_listas integer;
begin
  select count(*) into v_registrados from public."TB_CANCELAMENTO_EDITAL";
  if v_registrados <> (select count(*) from public."TB_MONITORAMENTO_INDIGENA" m
                        where lower(coalesce(m.status_override, m.status, '')) like '%cancel%'
                          and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")) then
    raise exception 'Nem todo edital cancelado entrou no registro.';
  end if;
  select count(*) into v_listas
    from public."TB_LISTA_APROVADO" l
    join public."TB_CANCELAMENTO_EDITAL" c on c."CO_MONITORAMENTO"::text = l.edital_id
   where l.vigente is true and c."DT_DESFEITO" is null;
  if v_listas > 0 then
    raise exception 'Ainda há lista vigente de edital cancelado.';
  end if;
end;
$$;

-- 9. Ensaio: as travas e as RPCs ---------------------------------------------------------------------
do $$
declare
  v_88 constant uuid := '8db4e70a-e4fa-48e5-a1f8-1f914deca6b2';
  v_lista uuid;
  v_admin uuid;
  v_r jsonb;
  v_falhou boolean;
begin
  if (select count(*) from public."TB_CANCELAMENTO_EDITAL") <> 7 then
    raise exception 'Esperava 7 cancelados no registro, há %', (select count(*) from public."TB_CANCELAMENTO_EDITAL");
  end if;
  select "CO_LISTA_APROVADO" into v_lista from public."TB_CANCELAMENTO_EDITAL" where "CO_MONITORAMENTO" = v_88;
  if v_lista is null then raise exception 'O cancelamento do 88 não anotou a lista.'; end if;
  if (select "QT_CANDIDATO_LISTA" from public."TB_CANCELAMENTO_EDITAL" where "CO_MONITORAMENTO" = v_88) <> 57 then
    raise exception 'O 88 devia ter 57 candidatos na lista retirada.';
  end if;
  if exists (select 1 from public."TB_LISTA_APROVADO" where edital_id = v_88::text and vigente) then
    raise exception 'O 88 ainda tem lista vigente.';
  end if;
  if (select count(*) from public."TB_CANDIDATO_APROVADO" where lista_id = v_lista and removido_em is null) <> 57 then
    raise exception 'Os candidatos da lista retirada não ficaram guardados.';
  end if;
  if not private."FC_EDITAL_CANCELADO"(v_88) then raise exception 'FC_EDITAL_CANCELADO falso para o 88.'; end if;

  -- Trava do status: tirar o "Cancelado" pelo caminho do formulário (update direto) é recusado.
  v_falhou := false;
  begin
    update public."TB_MONITORAMENTO_INDIGENA" set status_override = null, status = 'Em andamento' where id = v_88;
  exception when sqlstate '22023' then v_falhou := true;
  end;
  if not v_falhou then raise exception 'A trava do status deixou tirar o Cancelado.'; end if;
  v_falhou := false;
  begin
    update public."TB_MONITORAMENTO_INDIGENA" set status_override = 'Cancelado', status = 'Cancelado'
     where id = (select id from public."TB_MONITORAMENTO_INDIGENA"
                  where ativo and not private."FC_EH_TREINAMENTO"("ST_TREINAMENTO")
                    and not private."FC_EDITAL_CANCELADO"(id) limit 1);
  exception when sqlstate '22023' then v_falhou := true;
  end;
  if not v_falhou then raise exception 'A trava do status deixou pôr Cancelado.'; end if;

  -- Trava da lista: a retirada não volta a vigente com o edital cancelado.
  v_falhou := false;
  begin
    update public."TB_LISTA_APROVADO" set vigente = true where id = v_lista;
  exception when sqlstate '22023' then v_falhou := true;
  end;
  if not v_falhou then raise exception 'A trava da lista deixou voltar a vigente.'; end if;

  -- Trava do pedido: o pedido de lista nova é recusado.
  v_falhou := false;
  begin
    insert into public."TB_PEDIDO_CASAMENTO_LISTA" ("CO_MONITORAMENTO", "TP_ORIGEM")
    values (v_88, 'XLSX');
  exception when sqlstate '22023' then v_falhou := true;
            when others then raise exception 'O pedido falhou por outro motivo: %', sqlerrm;
  end;
  if not v_falhou then raise exception 'A trava do pedido deixou pedir lista.'; end if;

  -- As RPCs, na sessão de um administrador global ativo.
  select p.user_id into v_admin from public."TB_PERFIL_USUARIO" p
   where p.user_id is not null and private."FC_ADMIN_GLOBAL_ATIVO"(p.user_id) limit 1;
  if v_admin is null then raise exception 'Sem administrador global ativo para o ensaio.'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_admin::text, true);

  v_r := public.obter_cancelamento_do_edital(v_88);
  if not (v_r ->> 'cancelado')::boolean or (v_r ->> 'pode_desfazer')::boolean is not true
     or v_r -> 'lista_vigente' <> 'null'::jsonb then
    raise exception 'obter_cancelamento_do_edital inesperado: cancelado %, pode_desfazer %, lista %',
      v_r ->> 'cancelado', v_r ->> 'pode_desfazer', v_r -> 'lista_vigente';
  end if;

  v_r := public.desfazer_cancelamento_edital(v_88, 'Ensaio da migration: desfazer o cancelamento.');
  if (v_r ->> 'lista_devolvida')::boolean is not true then raise exception 'Desfazer não devolveu a lista.'; end if;
  if not exists (select 1 from public."TB_LISTA_APROVADO" where id = v_lista and vigente and ativo) then
    raise exception 'A lista não voltou vigente e ativa.';
  end if;
  if (select status_override from public."TB_MONITORAMENTO_INDIGENA" where id = v_88) is not null
     or (select status from public."TB_MONITORAMENTO_INDIGENA" where id = v_88) <> 'Em andamento' then
    raise exception 'Desfazer não limpou o status (origem MIGRACAO).';
  end if;
  if private."FC_EDITAL_CANCELADO"(v_88) then raise exception 'Continua cancelado depois de desfazer.'; end if;

  v_r := public.cancelar_edital(v_88, date '2026-10-22',
           'Ensaio da migration: cancelar de novo pela RPC.', 'Documento do ensaio');
  if (v_r -> 'lista_retirada' ->> 'candidatos')::integer <> 57 then raise exception 'Cancelar não retirou a lista.'; end if;
  if exists (select 1 from public."TB_LISTA_APROVADO" where edital_id = v_88::text and vigente) then
    raise exception 'Cancelar deixou lista vigente.';
  end if;
  if (select status_override from public."TB_MONITORAMENTO_INDIGENA" where id = v_88) <> 'Cancelado' then
    raise exception 'Cancelar não pôs o status.';
  end if;
  v_falhou := false;
  begin
    perform public.cancelar_edital(v_88, date '2026-10-22', 'Ensaio: o segundo cancelamento é recusado.');
  exception when sqlstate '22023' then v_falhou := true;
  end;
  if not v_falhou then raise exception 'Cancelou duas vezes.'; end if;
  if (select count(*) from public."TB_CANCELAMENTO_EDITAL" where "CO_MONITORAMENTO" = v_88) <> 2 then
    raise exception 'O histórico do 88 devia ter 2 linhas (a desfeita e a nova).';
  end if;

  raise notice 'Ensaio ok: 7 cancelados registrados, lista do 88 retirada (57 guardados), travas e RPCs conferidas.';
end;
$$;

rollback;
