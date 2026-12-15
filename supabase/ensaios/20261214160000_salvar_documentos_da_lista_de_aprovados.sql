-- ENSAIO de supabase/migrations/20261214160000_salvar_documentos_da_lista_de_aprovados.sql: roda o
-- corpo e desfaz (rollback). Confere os pré-requisitos, os privilégios das RPCs, a recusa sem
-- sessão e a leitura do documento de uma regra de classificação real (só contagens e nomes de
-- chave na saída: nada pessoal).
begin;

set local statement_timeout = '60s';

set local lock_timeout = '5s';

-- 0. Pré-requisitos ---------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.salvar_documento_aprovados(uuid,text,jsonb,jsonb,jsonb,integer)') is not null then
    raise exception 'salvar_documento_aprovados já existe: esta migration já foi aplicada.';
  end if;
  if to_regclass('public."TB_REGRA_CLASSIFICACAO"') is null
     or to_regclass('public."TH_REGRA_CLASSIFICACAO"') is null
     or to_regclass('public."RL_REGRA_CRITERIO_DESEMPATE"') is null
     or to_regclass('public."TB_MONITORAMENTO_INDIGENA"') is null
     or to_regprocedure('private.pode_recurso(text,integer)') is null
     or to_regprocedure('private."FC_AREAS_USUARIO"()') is null
     or to_regprocedure('private."FC_EDITAIS_VISIVEIS"()') is null
     or to_regprocedure('private."FC_VALIDAR_REGRA_CLASSIFICACAO"(jsonb)') is null then
    raise exception 'Faltam tabelas ou funções de que esta migration depende.';
  end if;
end;
$$;

-- 1. O corpo da migration (sem o begin/commit dela) --------------------------------------------
create or replace function private."FC_EXIGIR_DOCUMENTO_APROVADOS"(p_edital uuid, p_minimo integer)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_visiveis uuid[];
begin
  if (select auth.uid()) is null then
    raise exception 'Sessão não localizada.' using errcode = '28000';
  end if;
  if not private.pode_recurso('aprovados', p_minimo) then
    raise exception 'Sem permissão para os documentos da lista de aprovados.' using errcode = '42501';
  end if;
  if p_edital is null then
    raise exception 'Informe o edital.' using errcode = '22023';
  end if;
  v_visiveis := private."FC_EDITAIS_VISIVEIS"();
  if not exists (
    select 1
      from public."TB_MONITORAMENTO_INDIGENA" m
     where m.id = p_edital
       and m."CO_AREA" = any ((select private."FC_AREAS_USUARIO"())::text[])
       and (v_visiveis is null or m.id = any (v_visiveis))
  ) then
    raise exception 'Edital fora da sua área ou sem permissão.' using errcode = '42501';
  end if;
end;
$$;

comment on function private."FC_EXIGIR_DOCUMENTO_APROVADOS"(uuid, integer) is
  'Barra quem não tem aprovados no nível pedido (1 leitor, 2 editor; 42501), sem sessão (28000) ou sem a área e o recorte do edital (42501).';

revoke all on function private."FC_EXIGIR_DOCUMENTO_APROVADOS"(uuid, integer) from public, anon, authenticated;

-- O que a Lista de aprovados lê do documento da regra (sem a data e sem os
-- modelos e colunas das publicações da Classificação).
create or replace function private."FC_DOCUMENTO_APROVADOS_JSON"(p_edital uuid)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  with regra as (
    select r."NU_VERSAO_VIGENTE" as versao,
           coalesce(v."DS_CONFIGURACAO" -> 'documento', '{}'::jsonb) as doc
      from public."TB_REGRA_CLASSIFICACAO" r
      join public."TH_REGRA_CLASSIFICACAO" v
        on v."CO_REGRA_CLASSIFICACAO" = r."CO_REGRA_CLASSIFICACAO"
       and v."NU_VERSAO" = r."NU_VERSAO_VIGENTE"
     where r."CO_MONITORAMENTO" = p_edital
  )
  select json_build_object(
           'tem_regra', exists (select 1 from regra),
           'versao', coalesce((select versao from regra), 0),
           'documento', json_build_object(
             'edital', coalesce((select doc ->> 'edital' from regra), ''),
             'processo', coalesce((select doc ->> 'processo' from regra), ''),
             'unidade', coalesce((select doc ->> 'unidade' from regra), ''),
             'autoridade', coalesce((select doc ->> 'autoridade' from regra), ''),
             'local', coalesce((select doc ->> 'local' from regra), ''),
             'modelos', coalesce((
               select jsonb_object_agg(k, v)
                 from regra, jsonb_each(case when jsonb_typeof(doc -> 'modelos') = 'object' then doc -> 'modelos' else '{}'::jsonb end) e(k, v)
                where k in ('APROVADOS', 'CONVOCADOS')), '{}'::jsonb),
             'colunas', coalesce((
               select jsonb_object_agg(k, v)
                 from regra, jsonb_each(case when jsonb_typeof(doc -> 'colunas') = 'object' then doc -> 'colunas' else '{}'::jsonb end) e(k, v)
                where k in ('APROVADOS', 'CONVOCADOS')), '{}'::jsonb)));
$$;

comment on function private."FC_DOCUMENTO_APROVADOS_JSON"(uuid) is
  'O documento da regra de classificação vigente que a Lista de aprovados usa: tem_regra, versao (0 sem regra) e documento (campos do edital; modelos e colunas só de APROVADOS e CONVOCADOS).';

revoke all on function private."FC_DOCUMENTO_APROVADOS_JSON"(uuid) from public, anon, authenticated;

create or replace function public.obter_documento_aprovados(p_edital uuid)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private."FC_EXIGIR_DOCUMENTO_APROVADOS"(p_edital, 1);
  return private."FC_DOCUMENTO_APROVADOS_JSON"(p_edital);
end;
$$;

comment on function public.obter_documento_aprovados(uuid) is
  'Os ajustes salvos dos documentos da Lista de aprovados (lista de aprovados e de convocados para o SEI), da regra de classificação vigente do edital: {tem_regra, versao, documento}. Exige aprovados >= leitor, a área e o recorte do edital.';

revoke all on function public.obter_documento_aprovados(uuid) from public, anon;
grant execute on function public.obter_documento_aprovados(uuid) to authenticated;

create or replace function public.salvar_documento_aprovados(
  p_edital uuid,
  p_tipo text,
  p_campos jsonb,
  p_textos jsonb,
  p_colunas jsonb,
  p_versao_atual integer
)
returns json
language plpgsql
security definer
set search_path = ''
set statement_timeout = '15s'
as $$
declare
  v_tipo text := upper(btrim(coalesce(p_tipo, '')));
  v_regra public."TB_REGRA_CLASSIFICACAO";
  v_config jsonb;
  v_empate varchar;
  v_doc jsonb;
  v_campo text;
  v_valor text;
  v_limite integer;
  v_textos jsonb := '{}'::jsonb;
  v_colunas jsonb;
  v_nova integer;
  v_uid uuid := (select auth.uid());
begin
  perform private."FC_EXIGIR_DOCUMENTO_APROVADOS"(p_edital, 2);
  if v_tipo not in ('APROVADOS', 'CONVOCADOS') then
    raise exception 'Documento inválido: APROVADOS ou CONVOCADOS.' using errcode = '22023';
  end if;
  if p_campos is not null and jsonb_typeof(p_campos) <> 'object' then
    raise exception 'Campos inválidos: envie um objeto.' using errcode = '22023';
  end if;
  if p_textos is not null and jsonb_typeof(p_textos) not in ('object', 'null') then
    raise exception 'Textos inválidos: envie um objeto.' using errcode = '22023';
  end if;
  if p_colunas is not null and jsonb_typeof(p_colunas) not in ('array', 'null') then
    raise exception 'Colunas inválidas: envie uma lista.' using errcode = '22023';
  end if;

  select * into v_regra from public."TB_REGRA_CLASSIFICACAO" where "CO_MONITORAMENTO" = p_edital for update;
  if v_regra."CO_REGRA_CLASSIFICACAO" is null then
    raise exception 'O edital ainda não tem regra de classificação; os documentos se salvam nela.' using errcode = '22023';
  end if;
  if p_versao_atual is distinct from v_regra."NU_VERSAO_VIGENTE" then
    raise exception 'A regra mudou desde que você abriu (versão %); recarregue.', v_regra."NU_VERSAO_VIGENTE" using errcode = 'PT409';
  end if;
  select "DS_CONFIGURACAO", "TP_EMPATE_FINAL" into v_config, v_empate
    from public."TH_REGRA_CLASSIFICACAO"
   where "CO_REGRA_CLASSIFICACAO" = v_regra."CO_REGRA_CLASSIFICACAO" and "NU_VERSAO" = v_regra."NU_VERSAO_VIGENTE";
  v_doc := case when jsonb_typeof(v_config -> 'documento') = 'object' then v_config -> 'documento' else '{}'::jsonb end;

  -- Os campos do edital (comuns às publicações): vazio tira.
  foreach v_campo in array array['edital', 'processo', 'unidade', 'autoridade', 'local'] loop
    if p_campos is not null and p_campos ? v_campo then
      if jsonb_typeof(p_campos -> v_campo) not in ('string', 'null') then
        raise exception 'Campo % inválido.', v_campo using errcode = '22023';
      end if;
      v_valor := btrim(coalesce(p_campos ->> v_campo, ''));
      v_limite := case when v_campo = 'autoridade' then 1000 else 300 end;
      if length(v_valor) > v_limite then
        raise exception 'Campo % longo demais.', v_campo using errcode = '22023';
      end if;
      v_doc := case when v_valor = '' then v_doc - v_campo else jsonb_set(v_doc, array[v_campo], to_jsonb(v_valor)) end;
    end if;
  end loop;

  -- Os textos do documento: só os que diferem do padrão; nenhum = o padrão.
  foreach v_campo in array array['titulo', 'preliminares', 'finais'] loop
    if jsonb_typeof(p_textos) = 'object' and p_textos ? v_campo then
      if jsonb_typeof(p_textos -> v_campo) not in ('string', 'null') then
        raise exception 'Texto % inválido.', v_campo using errcode = '22023';
      end if;
      v_valor := btrim(coalesce(p_textos ->> v_campo, ''));
      if length(v_valor) > 10000 then
        raise exception 'Texto % longo demais.', v_campo using errcode = '22023';
      end if;
      if v_valor <> '' then
        v_textos := v_textos || jsonb_build_object(v_campo, v_valor);
      end if;
    end if;
  end loop;
  if jsonb_typeof(v_doc -> 'modelos') is distinct from 'object' then
    v_doc := jsonb_set(v_doc, '{modelos}', '{}'::jsonb);
  end if;
  v_doc := case
    when v_textos = '{}'::jsonb then jsonb_set(v_doc, '{modelos}', (v_doc -> 'modelos') - v_tipo)
    else jsonb_set(v_doc, array['modelos', v_tipo], v_textos)
  end;

  -- As colunas, na ordem: códigos distintos; nenhuma lista = o padrão.
  if jsonb_typeof(p_colunas) = 'array' then
    if jsonb_array_length(p_colunas) not between 1 and 20 then
      raise exception 'Escolha de 1 a 20 colunas.' using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_array_elements(p_colunas) c
       where jsonb_typeof(c) <> 'string' or (c #>> '{}') !~ '^[A-Z][A-Z0-9_]{1,40}$'
    ) then
      raise exception 'Coluna inválida.' using errcode = '22023';
    end if;
    if (select count(distinct c #>> '{}') from jsonb_array_elements(p_colunas) c) <> jsonb_array_length(p_colunas) then
      raise exception 'Coluna repetida.' using errcode = '22023';
    end if;
    v_colunas := p_colunas;
  end if;
  if jsonb_typeof(v_doc -> 'colunas') is distinct from 'object' then
    v_doc := jsonb_set(v_doc, '{colunas}', '{}'::jsonb);
  end if;
  v_doc := case
    when v_colunas is null then jsonb_set(v_doc, '{colunas}', (v_doc -> 'colunas') - v_tipo)
    else jsonb_set(v_doc, array['colunas', v_tipo], v_colunas)
  end;

  v_config := jsonb_set(v_config, '{documento}', v_doc);
  perform private."FC_VALIDAR_REGRA_CLASSIFICACAO"(v_config);
  v_nova := v_regra."NU_VERSAO_VIGENTE" + 1;

  insert into public."TH_REGRA_CLASSIFICACAO"
    ("CO_REGRA_CLASSIFICACAO", "NU_VERSAO", "DS_CONFIGURACAO", "TP_EMPATE_FINAL", "DS_MOTIVO", "CO_USUARIO", "NO_VERSAO")
  values (
    v_regra."CO_REGRA_CLASSIFICACAO", v_nova, v_config, v_empate,
    case v_tipo when 'APROVADOS' then 'Documento da lista de aprovados (SEI)' else 'Documento da lista de convocados (SEI)' end,
    v_uid, null);

  -- Os critérios de desempate não mudam: os da versão anterior.
  insert into public."RL_REGRA_CRITERIO_DESEMPATE"
    ("CO_REGRA_CLASSIFICACAO", "NU_VERSAO", "NU_ORDEM", "CO_CRITERIO", "TP_DIRECAO")
  select "CO_REGRA_CLASSIFICACAO", v_nova, "NU_ORDEM", "CO_CRITERIO", "TP_DIRECAO"
    from public."RL_REGRA_CRITERIO_DESEMPATE"
   where "CO_REGRA_CLASSIFICACAO" = v_regra."CO_REGRA_CLASSIFICACAO" and "NU_VERSAO" = v_regra."NU_VERSAO_VIGENTE";

  update public."TB_REGRA_CLASSIFICACAO"
     set "NU_VERSAO_VIGENTE" = v_nova, "DT_ATUALIZACAO" = now(), "CO_USUARIO_ATUALIZACAO" = v_uid
   where "CO_REGRA_CLASSIFICACAO" = v_regra."CO_REGRA_CLASSIFICACAO";

  return private."FC_DOCUMENTO_APROVADOS_JSON"(p_edital);
end;
$$;

comment on function public.salvar_documento_aprovados(uuid, text, jsonb, jsonb, jsonb, integer) is
  'Salva no edital os ajustes de um documento da Lista de aprovados (p_tipo APROVADOS ou CONVOCADOS): p_campos (edital, processo, unidade, autoridade, local; vazio tira), p_textos (titulo, preliminares, finais; null ou vazio = o padrão) e p_colunas (códigos na ordem; null = o padrão). Grava na regra de classificação como versão nova (motivo automático); p_versao_atual = a versão que a tela abriu (outra = PT409); sem regra = 22023. Devolve o mesmo que obter_documento_aprovados. Exige aprovados >= editor, a área e o recorte do edital.';

revoke all on function public.salvar_documento_aprovados(uuid, text, jsonb, jsonb, jsonb, integer) from public, anon;
grant execute on function public.salvar_documento_aprovados(uuid, text, jsonb, jsonb, jsonb, integer) to authenticated;

-- 2. Conferências ------------------------------------------------------------------------------
do $$
declare
  v_edital uuid;
  v_doc json;
  v_erro text;
begin
  if has_function_privilege('anon', 'public.obter_documento_aprovados(uuid)', 'execute')
     or has_function_privilege('anon', 'public.salvar_documento_aprovados(uuid,text,jsonb,jsonb,jsonb,integer)', 'execute')
     or not has_function_privilege('authenticated', 'public.obter_documento_aprovados(uuid)', 'execute')
     or not has_function_privilege('authenticated', 'public.salvar_documento_aprovados(uuid,text,jsonb,jsonb,jsonb,integer)', 'execute')
     or has_function_privilege('authenticated', 'private."FC_DOCUMENTO_APROVADOS_JSON"(uuid)', 'execute') then
    raise exception 'Privilégios fora do esperado.';
  end if;

  -- Sem sessão: recusa (28000).
  begin
    perform public.obter_documento_aprovados(gen_random_uuid());
    raise exception 'obter_documento_aprovados aceitou sem sessão.';
  exception when sqlstate '28000' then null;
  end;
  begin
    perform public.salvar_documento_aprovados(gen_random_uuid(), 'APROVADOS', '{}', null, null, 1);
    raise exception 'salvar_documento_aprovados aceitou sem sessão.';
  exception when sqlstate '28000' then null;
  end;

  -- A leitura de uma regra real (a mais recente): só a forma.
  select "CO_MONITORAMENTO" into v_edital from public."TB_REGRA_CLASSIFICACAO"
   order by "DT_ATUALIZACAO" desc limit 1;
  if v_edital is not null then
    v_doc := private."FC_DOCUMENTO_APROVADOS_JSON"(v_edital);
    if (v_doc ->> 'tem_regra')::boolean is not true
       or (v_doc ->> 'versao')::integer < 1
       or json_typeof(v_doc -> 'documento' -> 'modelos') <> 'object'
       or json_typeof(v_doc -> 'documento' -> 'colunas') <> 'object' then
      raise exception 'Leitura do documento fora do esperado.';
    end if;
  end if;
  raise notice 'Ensaio ok: funções criadas, privilégios certos, sem sessão recusa; % regra(s) de classificação no banco.',
    (select count(*) from public."TB_REGRA_CLASSIFICACAO");
end;
$$;

rollback;
