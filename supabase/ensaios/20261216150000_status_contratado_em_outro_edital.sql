-- ENSAIO de supabase/migrations/20261216150000_status_contratado_em_outro_edital.sql: roda o corpo e desfaz (rollback). Confere que nenhum
-- candidato muda de status, que a CHECK aceita o status novo e recusa um inventado, e que as
-- quatro funções seguem com os mesmos privilégios e SECURITY DEFINER. Só contagens, sem nomes.
begin;

set local statement_timeout = '60s';
set local lock_timeout = '5s';

create temporary table ensaio_antes on commit drop as
select coalesce(c.status, '(sem status)') as status, count(*) as qt
  from public."TB_CANDIDATO_APROVADO" c group by 1;

create temporary table ensaio_acl on commit drop as
select p.oid, p.proacl::text as acl, p.prosecdef as definer, p.proconfig::text as config
  from pg_proc p
 where p.oid in ('public.alterar_status_candidato_aprovado(uuid,text,text,text,date)'::regprocedure, 'public.alterar_status_candidatos_aprovados(uuid[],text,date)'::regprocedure, 'public.marcar_candidatos_convocados(uuid[],date,uuid)'::regprocedure, 'public.registrar_exportacao_aprovados(text,text,uuid[],text[],text[],text[],boolean,integer,integer,text)'::regprocedure);

-- 1. O corpo da migration (sem o begin/commit dela) --------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('public.alterar_status_candidato_aprovado(uuid,text,text,text,date)', 'd525366f89d16f01e47a44b2c4dcc8e9'),
      ('public.alterar_status_candidatos_aprovados(uuid[],text,date)', 'e33e5f6e17d571969b3d400a59d51851'),
      ('public.marcar_candidatos_convocados(uuid[],date,uuid)', '687d018583f4ad61292cf63fe14a071b'),
      ('public.registrar_exportacao_aprovados(text,text,uuid[],text[],text[],text[],boolean,integer,integer,text)', 'e4493d25b9e3842284ffd0548087492b')
    ) as f(assinatura, esperado)
  loop
    if md5((select p.prosrc from pg_proc p where p.oid = r.assinatura::regprocedure)) is distinct from r.esperado then
      raise exception '% mudou desde o retrato do banco: refaça a migration sobre o corpo atual.', r.assinatura using errcode = '55000';
    end if;
  end loop;
end;
$$;

alter table public."TB_CANDIDATO_APROVADO" drop constraint "CK_CANDIDATO_APROVADO_STATUS";
alter table public."TB_CANDIDATO_APROVADO"
  add constraint "CK_CANDIDATO_APROVADO_STATUS" check (((status IS NULL) OR (status = ANY (ARRAY['Convocado'::text, 'Contratado'::text, 'Contratado em outra lista'::text, 'Contratado em outro edital'::text, 'Desistente'::text, 'Migração'::text, 'Documentação Rejeitada'::text]))));

COMMENT ON COLUMN public."TB_CANDIDATO_APROVADO".status IS 'Situação do candidato: Convocado (chamado para a contratação, aguardando apresentação e documentos; leva DT_CONVOCACAO), Contratado, Contratado em outra lista (fixado pela equipe: a mesma pessoa foi contratada pela outra linha do edital, ampla ou cota; não conta nos contratados nem ocupa vaga), Contratado em outro edital (já trabalha na AgSUS por outro edital: não conta nos contratados deste, continua na fila e pode ser convocado), Desistente, Migração ou Documentação Rejeitada. Nulo = sem status. Contratados (Seleção e KPIs) são Contratado e Migração, menos os Contratado que o instantâneo TB_CONTRATACAO_APROVADO dá como em outra lista.';

COMMENT ON CONSTRAINT "CK_CANDIDATO_APROVADO_STATUS" ON public."TB_CANDIDATO_APROVADO" IS 'Status válidos (Fim de Fila saiu em 20261005180000; Contratado em outra lista entrou em 20261024120000; Contratado em outro edital, em 20261216150000).';

create or replace function public.alterar_status_candidato_aprovado(p_candidato_id uuid, p_status text, p_processo_sei text DEFAULT NULL::text, p_matricula text DEFAULT NULL::text, p_data_convocacao date DEFAULT NULL::date) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_candidato public."TB_CANDIDATO_APROVADO"%rowtype;
  v_lista public."TB_LISTA_APROVADO"%rowtype;
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_matricula text := nullif(btrim(coalesce(p_matricula, '')), '');
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_data date;
begin
  -- Quem edita a Lista de aprovados (grupo ou exceção) e tem a área/edital.
  perform private."FC_EXIGIR_AREA_EDITAL"((select l.edital_id from public."TB_CANDIDATO_APROVADO" c
                                             join public."TB_LISTA_APROVADO" l on l.id = c.lista_id
                                            where c.id = p_candidato_id));
  if not private.pode_recurso('aprovados', 2) then
    raise exception 'Perfil sem permissao para alterar status' using errcode = '42501';
  end if;

  if v_status is not null and v_status not in (
    'Convocado', 'Contratado', 'Contratado em outra lista', 'Contratado em outro edital',
    'Desistente', 'Migração', 'Documentação Rejeitada'
  ) then
    raise exception 'Status invalido' using errcode = '22023';
  end if;

  if v_status in ('Contratado', 'Migração') and v_matricula is null then
    raise exception 'Matricula obrigatoria para Contratado ou Migracao';
  end if;

  if p_data_convocacao is not null and v_status is distinct from 'Convocado' then
    raise exception 'A data da convocação só vale para o status Convocado' using errcode = '22023';
  end if;
  if p_data_convocacao > v_hoje then
    raise exception 'A data da convocação não pode ser futura' using errcode = '22023';
  end if;

  select * into v_candidato
  from public."TB_CANDIDATO_APROVADO"
  where id = p_candidato_id and removido_em is null
  for update;
  if not found then raise exception 'Candidato nao encontrado'; end if;

  -- Status já definido só o admin muda; do Convocado e do Contratado em outro edital
  -- (que continua na fila), quem edita segue o fluxo (ou corrige a data), mas voltar a
  -- "sem status" continua sendo do admin.
  if not private.pode_recurso('aprovados', 3) and v_candidato.status is not null
     and not (v_candidato.status in ('Convocado', 'Contratado em outro edital') and v_status is not null) then
    raise exception 'O status deste candidato ja foi definido. Somente admin pode altera-lo';
  end if;

  select * into v_lista
  from public."TB_LISTA_APROVADO"
  where id = v_candidato.lista_id and vigente is true
  for update;
  if not found then raise exception 'Lista vigente nao encontrada'; end if;
  if not v_lista.ativo then
    raise exception 'A lista esta inativa e nao permite alterar candidatos';
  end if;

  if v_status = 'Convocado' then
    v_data := coalesce(p_data_convocacao,
                       (case when v_candidato.status = 'Convocado' then v_candidato."DT_CONVOCACAO" end),
                       v_hoje);
  elsif v_status is null then
    v_data := null;
  else
    v_data := v_candidato."DT_CONVOCACAO";
  end if;

  insert into public."TH_CANDIDATO_APROVADO"(
    candidato_id, lista_id, status_anterior, status_novo,
    processo_sei, matricula, alterado_por, "DT_CONVOCACAO"
  ) values (
    v_candidato.id, v_candidato.lista_id, v_candidato.status, v_status,
    nullif(btrim(coalesce(p_processo_sei, '')), ''), v_matricula,
    (select auth.uid()), v_data
  );

  -- Contratado em outra lista e em outro edital guardam a matrícula (a da contratação
  -- feita por lá), para o histórico mostrar qual é; neles ela é opcional.
  update public."TB_CANDIDATO_APROVADO"
  set status = v_status,
      processo_sei = nullif(btrim(coalesce(p_processo_sei, '')), ''),
      matricula = case
        when v_status in ('Contratado', 'Migração', 'Contratado em outra lista', 'Contratado em outro edital') then v_matricula
        else null
      end,
      "DT_CONVOCACAO" = v_data,
      updated_by = (select auth.uid()),
      updated_at = now()
  where id = v_candidato.id;

  -- O KPI de contratados do edital já com o status novo (20261006070000).
  if v_lista.edital_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    perform private."FC_ATUALIZAR_CONTRATADOS_DO_EDITAL"(v_lista.edital_id::uuid);
  end if;

  return jsonb_build_object(
    'ok', true,
    'candidato_id', v_candidato.id,
    'status', v_status,
    'matricula', v_matricula,
    'data_convocacao', v_data
  );
end;
$_$;

COMMENT ON FUNCTION public.alterar_status_candidato_aprovado(p_candidato_id uuid, p_status text, p_processo_sei text, p_matricula text, p_data_convocacao date) IS 'Altera o status de um candidato da lista vigente e ativa (Convocado, Contratado, Contratado em outra lista, Contratado em outro edital, Desistente, Migração, Documentação Rejeitada ou nulo), com processo SEI, matrícula (obrigatória em Contratado e Migração; opcional e guardada em Contratado em outra lista e em outro edital) e a data da convocação (Convocado; padrão hoje, nunca futura). Aprovados >= editor na área/edital; status já definido só o admin muda, exceto do Convocado e do Contratado em outro edital para outro status. Grava TH_CANDIDATO_APROVADO e recalcula os contratados do edital.';

create or replace function public.alterar_status_candidatos_aprovados(p_candidatos uuid[], p_status text, p_data_convocacao date DEFAULT NULL::date) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_admin boolean;
  v_ids uuid[];
  v_c record;
  v_data date;
  v_alterados integer := 0;
  v_ignorados jsonb := '[]'::jsonb;
begin
  if not private.pode_recurso('aprovados', 2) then
    raise exception 'Perfil sem permissao para alterar status' using errcode = '42501';
  end if;
  v_admin := private.pode_recurso('aprovados', 3);
  -- Contratado e Migração pedem a matrícula de cada um: só um por vez
  -- (alterar_status_candidato_aprovado). Contratado em outra lista também. Contratado em
  -- outro edital entra no lote: a matrícula é opcional e a que houver fica.
  if v_status is not null and v_status not in ('Convocado', 'Contratado em outro edital', 'Desistente', 'Documentação Rejeitada') then
    raise exception 'Em lote, só Convocado, Contratado em outro edital, Desistente, Documentação Rejeitada ou sem status.' using errcode = '22023';
  end if;
  if v_status is null and not v_admin then
    raise exception 'Só o admin de Aprovados deixa candidatos sem status.' using errcode = '42501';
  end if;
  if p_data_convocacao is not null and v_status is distinct from 'Convocado' then
    raise exception 'A data da convocação só vale para o status Convocado' using errcode = '22023';
  end if;
  if p_data_convocacao > v_hoje then
    raise exception 'A data da convocação não pode ser futura' using errcode = '22023';
  end if;
  select array_agg(distinct x) into v_ids from unnest(coalesce(p_candidatos, '{}'::uuid[])) x where x is not null;
  if coalesce(array_length(v_ids, 1), 0) = 0 then
    raise exception 'Escolha ao menos um candidato.' using errcode = '22023';
  end if;
  if array_length(v_ids, 1) > 500 then
    raise exception 'No máximo 500 candidatos por vez.' using errcode = '22023';
  end if;

  -- Área e recorte de cada edital antes de mudar qualquer um (tudo ou nada).
  perform private."FC_EXIGIR_AREA_EDITAL"(l.edital_id)
     from public."TB_CANDIDATO_APROVADO" c
     join public."TB_LISTA_APROVADO" l on l.id = c.lista_id
    where c.id = any (v_ids);

  for v_c in
    select c.id, c.nome, c.status, c.lista_id, c."DT_CONVOCACAO", l.vigente, l.ativo
      from public."TB_CANDIDATO_APROVADO" c
      join public."TB_LISTA_APROVADO" l on l.id = c.lista_id
     where c.id = any (v_ids) and c.removido_em is null
     order by c.id
       for update of c
  loop
    -- As regras de alterar_status_candidato_aprovado, candidato a candidato; quem
    -- não passa volta em "ignorados", com o motivo, e os demais mudam.
    if not v_c.vigente or not v_c.ativo then
      v_ignorados := v_ignorados || jsonb_build_object('candidato_id', v_c.id, 'nome', v_c.nome, 'motivo', 'Lista inativa ou substituída');
    elsif v_c.status is not distinct from v_status then
      v_ignorados := v_ignorados || jsonb_build_object('candidato_id', v_c.id, 'nome', v_c.nome,
        'motivo', coalesce('Já está como ' || v_c.status, 'Já está sem status'));
    elsif not v_admin and v_c.status is not null and v_c.status not in ('Convocado', 'Contratado em outro edital') then
      v_ignorados := v_ignorados || jsonb_build_object('candidato_id', v_c.id, 'nome', v_c.nome,
        'motivo', 'Status já definido (' || v_c.status || '): só o admin muda');
    else
      v_data := case
        when v_status = 'Convocado' then coalesce(p_data_convocacao, v_hoje)
        when v_status is null then null
        else v_c."DT_CONVOCACAO"
      end;
      insert into public."TH_CANDIDATO_APROVADO"(
        candidato_id, lista_id, status_anterior, status_novo, alterado_por, "DT_CONVOCACAO"
      ) values (
        v_c.id, v_c.lista_id, v_c.status, v_status, (select auth.uid()), v_data
      );
      -- Dos status do lote, só Contratado em outro edital guarda a matrícula: fica a
      -- que havia. O processo SEI fica como estava.
      update public."TB_CANDIDATO_APROVADO"
         set status = v_status,
             matricula = case when v_status = 'Contratado em outro edital' then matricula end, "DT_CONVOCACAO" = v_data,
             updated_by = (select auth.uid()), updated_at = now()
       where id = v_c.id;
      v_alterados := v_alterados + 1;
    end if;
  end loop;

  -- O KPI de contratados de cada edital tocado (20261006070000).
  perform private."FC_ATUALIZAR_CONTRATADOS_DO_EDITAL"(e.edital_id::uuid)
     from (select distinct l.edital_id
             from public."TB_CANDIDATO_APROVADO" c
             join public."TB_LISTA_APROVADO" l on l.id = c.lista_id
            where c.id = any (v_ids) and l.edital_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') e;

  -- Quem não existe (ou foi removido) também volta, para a tela dizer.
  v_ignorados := v_ignorados || coalesce((
    select jsonb_agg(jsonb_build_object('candidato_id', x, 'nome', null, 'motivo', 'Candidato não encontrado'))
      from unnest(v_ids) x
     where not exists (select 1 from public."TB_CANDIDATO_APROVADO" c where c.id = x and c.removido_em is null)
  ), '[]'::jsonb);

  -- "marcados" como em marcar_candidatos_convocados: a tela lê as duas respostas igual.
  return json_build_object('marcados', v_alterados, 'ignorados', v_ignorados,
                           'status', v_status, 'data_convocacao',
                           case when v_status = 'Convocado' then coalesce(p_data_convocacao, v_hoje) end);
end;
$_$;

COMMENT ON FUNCTION public.alterar_status_candidatos_aprovados(p_candidatos uuid[], p_status text, p_data_convocacao date) IS 'Status em lote na Lista de aprovados (20261111180000): Convocado (com a data), Contratado em outro edital (20261216150000; a matrícula que houver fica), Desistente, Documentação Rejeitada ou sem status (só admin), até 500 candidatos. As regras de alterar_status_candidato_aprovado candidato a candidato: lista vigente e ativa; status já definido só o admin muda, fora do Convocado e do Contratado em outro edital; quem não passa volta em ignorados com o motivo. Contratado e Migração ficam de fora (matrícula de cada um). Histórico em TH_CANDIDATO_APROVADO; o processo SEI fica. Aprovados editor.';

create or replace function public.marcar_candidatos_convocados(p_candidatos uuid[], p_data_convocacao date DEFAULT NULL::date, p_carta uuid DEFAULT NULL::uuid) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_data date := coalesce(p_data_convocacao, (now() at time zone 'America/Sao_Paulo')::date);
  v_ids uuid[];
  v_c record;
  v_marcados integer := 0;
  v_ignorados jsonb := '[]'::jsonb;
begin
  if not private.pode_recurso('aprovados', 2) then
    raise exception 'Perfil sem permissao para alterar status' using errcode = '42501';
  end if;
  select array_agg(distinct x) into v_ids from unnest(coalesce(p_candidatos, '{}'::uuid[])) x where x is not null;
  if coalesce(array_length(v_ids, 1), 0) = 0 then
    raise exception 'Escolha ao menos um candidato.' using errcode = '22023';
  end if;
  if array_length(v_ids, 1) > 500 then
    raise exception 'No máximo 500 candidatos por vez.' using errcode = '22023';
  end if;
  if v_data > v_hoje then
    raise exception 'A data da convocação não pode ser futura' using errcode = '22023';
  end if;
  if p_carta is not null and not exists (
    select 1 from public."TH_CARTA_CONVOCACAO" where "CO_CARTA_CONVOCACAO" = p_carta
  ) then
    raise exception 'Carta de convocação não encontrada' using errcode = '22023';
  end if;

  -- Área e recorte de cada edital antes de mudar qualquer um (tudo ou nada).
  perform private."FC_EXIGIR_AREA_EDITAL"(l.edital_id)
     from public."TB_CANDIDATO_APROVADO" c
     join public."TB_LISTA_APROVADO" l on l.id = c.lista_id
    where c.id = any (v_ids);

  for v_c in
    select c.id, c.nome, c.status, c.lista_id, c."DT_CONVOCACAO", l.vigente, l.ativo
      from public."TB_CANDIDATO_APROVADO" c
      join public."TB_LISTA_APROVADO" l on l.id = c.lista_id
     where c.id = any (v_ids) and c.removido_em is null
     order by c.id
       for update of c
  loop
    if not v_c.vigente or not v_c.ativo then
      v_ignorados := v_ignorados || jsonb_build_object('candidato_id', v_c.id, 'nome', v_c.nome, 'motivo', 'Lista inativa ou substituída');
    elsif v_c.status is not null and v_c.status not in ('Convocado', 'Contratado em outro edital') then
      v_ignorados := v_ignorados || jsonb_build_object('candidato_id', v_c.id, 'nome', v_c.nome, 'motivo', 'Já está como ' || v_c.status);
    else
      insert into public."TH_CANDIDATO_APROVADO"(
        candidato_id, lista_id, status_anterior, status_novo, alterado_por, "DT_CONVOCACAO", "CO_CARTA_CONVOCACAO"
      ) values (
        v_c.id, v_c.lista_id, v_c.status, 'Convocado', (select auth.uid()), v_data, p_carta
      );
      update public."TB_CANDIDATO_APROVADO"
         set status = 'Convocado', matricula = null, "DT_CONVOCACAO" = v_data,
             updated_by = (select auth.uid()), updated_at = now()
       where id = v_c.id;
      if p_carta is not null then
        update public."RL_CARTA_CANDIDATO"
           set "DT_CONVOCACAO_MARCADA" = v_data
         where "CO_CARTA_CONVOCACAO" = p_carta and "CO_CANDIDATO_APROVADO" = v_c.id;
      end if;
      v_marcados := v_marcados + 1;
    end if;
  end loop;

  -- O KPI de contratados de cada edital tocado (20261006070000).
  perform private."FC_ATUALIZAR_CONTRATADOS_DO_EDITAL"(e.edital_id::uuid)
     from (select distinct l.edital_id
             from public."TB_CANDIDATO_APROVADO" c
             join public."TB_LISTA_APROVADO" l on l.id = c.lista_id
            where c.id = any (v_ids) and l.edital_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') e;

  -- Quem não existe (ou foi removido) também volta, para a tela dizer.
  v_ignorados := v_ignorados || coalesce((
    select jsonb_agg(jsonb_build_object('candidato_id', x, 'nome', null, 'motivo', 'Candidato não encontrado'))
      from unnest(v_ids) x
     where not exists (select 1 from public."TB_CANDIDATO_APROVADO" c where c.id = x and c.removido_em is null)
  ), '[]'::jsonb);

  return json_build_object('marcados', v_marcados, 'ignorados', v_ignorados, 'data_convocacao', v_data);
end;
$_$;

COMMENT ON FUNCTION public.marcar_candidatos_convocados(p_candidatos uuid[], p_data_convocacao date, p_carta uuid) IS 'Marca como Convocado (com a data; padrão hoje, nunca futura) os candidatos sem status, já convocados ou contratados em outro edital (continuam na fila, 20261216150000), de listas vigentes e ativas — os demais voltam em ignorados com o motivo. Com p_carta, liga a alteração à carta emitida (TH_CANDIDATO_APROVADO.CO_CARTA_CONVOCACAO e RL_CARTA_CANDIDATO.DT_CONVOCACAO_MARCADA). Aprovados >= editor na área/edital de todos; até 500 por vez.';

create or replace function public.registrar_exportacao_aprovados(p_area text, p_formato text, p_editais uuid[], p_cargos text[] DEFAULT '{}'::text[], p_modalidades text[] DEFAULT '{}'::text[], p_situacoes text[] DEFAULT '{}'::text[], p_recorte_do_aviso boolean DEFAULT false, p_total_na_tela integer DEFAULT NULL::integer, p_registros integer DEFAULT NULL::integer, p_conteudo text DEFAULT 'LISTA'::text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    SET statement_timeout TO '15s'
    AS $$
declare
  c_situacoes constant text[] := array[
    '__sem_status__', 'Convocado', 'Contratado', 'Contratado em outra lista',
    'Contratado em outro edital', 'Desistente', 'Migração', 'Documentação Rejeitada'];
  v_area text := lower(btrim(coalesce(p_area, '')));
  v_formato text := upper(btrim(coalesce(p_formato, '')));
  v_conteudo text := upper(btrim(coalesce(p_conteudo, 'LISTA')));
  v_editais uuid[];
  v_cargos text[];
  v_modalidades text[];
  v_situacoes text[];
  v_visiveis uuid[];
  v_recorte integer;
  v_autor record;
  v_id uuid;
  v_emitida timestamptz;
begin
  if (select auth.uid()) is null then
    raise exception 'Sessão não localizada.' using errcode = '28000';
  end if;
  if not private.pode_recurso('aprovados', 1) then
    raise exception 'Sem permissão para exportar a lista de aprovados.' using errcode = '42501';
  end if;
  if not exists (select 1 from public."TB_AREA" a where a."CO_AREA" = v_area) then
    raise exception 'Área inválida.' using errcode = '22023';
  end if;
  if not (v_area = any ((select private."FC_AREAS_USUARIO"())::text[])) then
    raise exception 'Sem permissão para a lista de aprovados desta área.' using errcode = '42501';
  end if;
  if v_formato not in ('XLSX', 'CSV', 'PDF') then
    raise exception 'Formato inválido: escolha XLSX, CSV ou PDF.' using errcode = '22023';
  end if;
  if v_conteudo not in ('LISTA', 'RESUMO') then
    raise exception 'Conteúdo inválido: LISTA ou RESUMO.' using errcode = '22023';
  end if;

  -- Os filtros: sem nulos, sem repetir, com limite de tamanho (nada de texto livre longo).
  select coalesce(array_agg(distinct e), '{}') into v_editais
    from unnest(coalesce(p_editais, '{}'::uuid[])) e where e is not null;
  select coalesce(array_agg(distinct btrim(x)), '{}') into v_cargos
    from unnest(coalesce(p_cargos, '{}'::text[])) x where nullif(btrim(x), '') is not null;
  select coalesce(array_agg(distinct btrim(x)), '{}') into v_modalidades
    from unnest(coalesce(p_modalidades, '{}'::text[])) x where nullif(btrim(x), '') is not null;
  select coalesce(array_agg(distinct btrim(x)), '{}') into v_situacoes
    from unnest(coalesce(p_situacoes, '{}'::text[])) x where nullif(btrim(x), '') is not null;

  if cardinality(v_editais) = 0 then
    raise exception 'Nenhum edital para exportar.' using errcode = '22023';
  end if;
  if cardinality(v_editais) > 1000 or cardinality(v_cargos) > 1000 or cardinality(v_modalidades) > 200 then
    raise exception 'Filtros demais para uma exportação.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(v_cargos || v_modalidades) x where length(x) > 300) then
    raise exception 'Cargo ou modalidade com mais de 300 caracteres.' using errcode = '22023';
  end if;
  if not (v_situacoes <@ c_situacoes) then
    raise exception 'Situação inválida.' using errcode = '22023';
  end if;
  if p_total_na_tela is null or p_total_na_tela < 0 or p_registros is null or p_registros < 0 then
    raise exception 'Informe o total da tela e os registros exportados.' using errcode = '22023';
  end if;

  -- Cada edital: da área, com lista vigente, fora de treinamento e visível para a coordenação.
  v_visiveis := private."FC_EDITAIS_VISIVEIS"();
  if exists (
    select 1 from unnest(v_editais) e
     where not exists (
       select 1
         from public."TB_MONITORAMENTO_INDIGENA" m
         join public."TB_LISTA_APROVADO" l on l.edital_id = m.id::text and l.vigente is true
        where m.id = e
          and m."CO_AREA" = v_area
          and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
          and (v_visiveis is null or m.id = any (v_visiveis))
     )
  ) then
    raise exception 'Há edital fora da área, sem lista vigente ou sem permissão.' using errcode = '42501';
  end if;

  -- O total da lista vigente no recorte, contado aqui (o da tela pode estar velho).
  select count(*)::integer into v_recorte
    from public."TB_LISTA_APROVADO" l
    join public."TB_CANDIDATO_APROVADO" c on c.lista_id = l.id and c.removido_em is null
   where l.vigente is true
     and l.edital_id = any (array(select e::text from unnest(v_editais) e))
     and (cardinality(v_cargos) = 0 or btrim(coalesce(c.cargo, '')) = any (v_cargos))
     and (cardinality(v_modalidades) = 0 or btrim(coalesce(c.modalidade, '')) = any (v_modalidades));

  if v_recorte <> p_total_na_tela then
    raise exception 'A lista mudou desde que a tela foi carregada (% na tela, % no banco). Clique em Atualizar e exporte de novo.',
      p_total_na_tela, v_recorte using errcode = '40001';
  end if;
  if p_registros > v_recorte then
    raise exception 'Mais registros que o total da lista vigente.' using errcode = '22023';
  end if;
  if cardinality(v_situacoes) = 0 and not coalesce(p_recorte_do_aviso, false) and p_registros <> v_recorte then
    raise exception 'Sem filtro de situação, a exportação leva a lista vigente inteira do recorte.' using errcode = '22023';
  end if;

  select * into v_autor from private.autor_da_sessao();
  insert into public."TL_EXPORTACAO_APROVADO" (
    "CO_AREA", "TP_FORMATO", "TP_CONTEUDO", "DS_FILTRO", "QT_EDITAL", "QT_RECORTE", "QT_REGISTRO",
    "CO_USUARIO", "NO_USUARIO", "DS_EMAIL_USUARIO"
  ) values (
    v_area, v_formato, v_conteudo,
    jsonb_build_object(
      'editais', to_jsonb(v_editais), 'cargos', to_jsonb(v_cargos),
      'modalidades', to_jsonb(v_modalidades), 'situacoes', to_jsonb(v_situacoes),
      'recorte_do_aviso', coalesce(p_recorte_do_aviso, false)),
    cardinality(v_editais), v_recorte, p_registros,
    (select auth.uid()), v_autor.nome, v_autor.email
  ) returning "CO_EXPORTACAO_APROVADO", "DT_EMISSAO" into v_id, v_emitida;

  return json_build_object(
    'exportacao_id', v_id, 'emitida_em', v_emitida,
    'recorte', v_recorte, 'registros', p_registros, 'conteudo', v_conteudo);
end;
$$;

-- 2. As conferências ---------------------------------------------------------------------------
do $$
declare
  v_id uuid;
  v_recusou boolean := false;
  r record;
begin
  if exists (
    (select status, qt from ensaio_antes
      except select coalesce(c.status, '(sem status)'), count(*) from public."TB_CANDIDATO_APROVADO" c group by 1)
    union all
    (select coalesce(c.status, '(sem status)'), count(*) from public."TB_CANDIDATO_APROVADO" c group by 1
      except select status, qt from ensaio_antes)
  ) then
    raise exception 'ENSAIO REPROVADO: a contagem por status mudou.';
  end if;
  if (select count(*) from ensaio_acl) <> 4 or exists (
    select 1 from ensaio_acl a join pg_proc p on p.oid = a.oid
     where p.proacl::text is distinct from a.acl or p.prosecdef is distinct from a.definer
        or p.proconfig::text is distinct from a.config
  ) then
    raise exception 'ENSAIO REPROVADO: privilégio, SECURITY DEFINER ou configuração de função mudou.';
  end if;

  select c.id into v_id from public."TB_CANDIDATO_APROVADO" c where c.status is null and c.removido_em is null limit 1;
  if v_id is not null then
    update public."TB_CANDIDATO_APROVADO" set status = 'Contratado em outro edital' where id = v_id;
    begin
      update public."TB_CANDIDATO_APROVADO" set status = 'Status inventado' where id = v_id;
    exception when check_violation then v_recusou := true;
    end;
    if not v_recusou then raise exception 'ENSAIO REPROVADO: a CHECK aceitou um status inventado.'; end if;
  end if;

  for r in select status, qt from ensaio_antes order by status loop
    raise notice '% = %', r.status, r.qt;
  end loop;
  raise notice 'ENSAIO OK: status aceito, nenhum candidato alterado, privilégios iguais.';
end;
$$;

rollback;
