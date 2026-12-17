-- ENSAIO de supabase/migrations/20261217120000_codigo_do_candidato_na_lista_de_aprovados.sql: roda o corpo e desfaz (rollback). Confere que nenhuma linha
-- ganha código, que as funções seguem com os mesmos privilégios, e a limpeza do código. Só
-- contagens, sem nomes.
begin;

set local statement_timeout = '60s';
set local lock_timeout = '5s';

create temporary table ensaio_antes on commit drop as
select count(*) as qt from public."TB_CANDIDATO_APROVADO";

create temporary table ensaio_acl on commit drop as
select p.oid, p.proacl::text as acl, p.prosecdef as definer, p.proconfig::text as config
  from pg_proc p
 where p.oid in (
  'private."FC_PREPARAR_NOVA_VERSAO_DA_LISTA"()'::regprocedure,
  'private."FC_NOVOS_DA_CLASSIFICACAO"(uuid,uuid)'::regprocedure,
  'private."FC_GRAVAR_NOVA_VERSAO_DA_LISTA"(uuid,uuid,text,boolean,text,text,uuid,uuid,integer,text,text)'::regprocedure,
  'public.pedir_casamento_da_lista(uuid,text,jsonb,uuid,uuid,text,jsonb)'::regprocedure,
  'public.casamento_ler_pedidos(uuid)'::regprocedure,
  'public.gravar_casamento_da_lista(text,uuid,jsonb,text)'::regprocedure,
  'public.aplicar_casamento_da_lista(uuid,text,boolean,text)'::regprocedure,
  'private."FC_MONTAR_APROVADOS_AREA"(text,uuid[])'::regprocedure,
  'public.listar_candidatos_aprovados_compacto(text,text)'::regprocedure,
  'private."FC_TG_CACHE_CANDIDATO_APROVADO"()'::regprocedure);

-- 1. O corpo da migration (sem o begin/commit dela) --------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('private."FC_PREPARAR_NOVA_VERSAO_DA_LISTA"()', '3307e05b381d5ae8c19997893fe83166'),
      ('private."FC_NOVOS_DA_CLASSIFICACAO"(uuid,uuid)', '448bfe89f62c1fc2d88f8c0b633ffd64'),
      ('private."FC_GRAVAR_NOVA_VERSAO_DA_LISTA"(uuid,uuid,text,boolean,text,text,uuid,uuid,integer,text,text)', '30dd2dd15af75fc063a65d4fdf20247b'),
      ('public.pedir_casamento_da_lista(uuid,text,jsonb,uuid,uuid,text,jsonb)', '89f358eca9280d4323a9d1962a4b310c'),
      ('public.casamento_ler_pedidos(uuid)', '0d0963d4538aed51e2d005f826e7270b'),
      ('public.gravar_casamento_da_lista(text,uuid,jsonb,text)', '1e5be982218e4476b015f95b81de8859'),
      ('public.aplicar_casamento_da_lista(uuid,text,boolean,text)', '8982a7a6954e1525d8b2719239fa2b6b'),
      ('private."FC_MONTAR_APROVADOS_AREA"(text,uuid[])', 'bd67c601426692c049577c7637ffdedd'),
      ('public.listar_candidatos_aprovados_compacto(text,text)', '15c73839617a921717a2ad88b0765638'),
      ('private."FC_TG_CACHE_CANDIDATO_APROVADO"()', '7287d304f4e72ed735f3a9343c55973c')
    ) as f(assinatura, esperado)
  loop
    if md5((select p.prosrc from pg_proc p where p.oid = r.assinatura::regprocedure)) is distinct from r.esperado then
      raise exception '% mudou desde o retrato do banco: refaça a migration sobre o corpo atual.', r.assinatura using errcode = '55000';
    end if;
  end loop;
end;
$$;

alter table public."TB_CANDIDATO_APROVADO" add column if not exists "CO_CANDIDATO_EMPREGARE" character varying(60);

COMMENT ON COLUMN public."TB_CANDIDATO_APROVADO"."CO_CANDIDATO_EMPREGARE" IS 'Código do candidato na Empregare: o da planilha importada (coluna codigo_candidato) ou, na lista publicada da Classificação, o da análise (TB_ANALISE_CURRICULAR.id_origem). Nulo quando não se sabe.';

create or replace function private."FC_CODIGO_DO_CANDIDATO"(p_codigo text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case when x.codigo ~ '^[A-Za-z0-9_-]{1,60}$' then x.codigo end
    from (select regexp_replace(btrim(p_codigo), '^([0-9]+)[.]0+$', '\1') as codigo) x;
$$;

REVOKE ALL ON FUNCTION private."FC_CODIGO_DO_CANDIDATO"(text) FROM PUBLIC;

COMMENT ON FUNCTION private."FC_CODIGO_DO_CANDIDATO"(p_codigo text) IS 'O código do candidato limpo: sem espaços nas pontas e sem o ".0" da planilha; nulo se vazio ou fora do formato (até 60 letras, números, hífen ou sublinhado). 20261217120000.';

create or replace function private."FC_PREPARAR_NOVA_VERSAO_DA_LISTA"() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  create temporary table if not exists tmp_lista_nova (
    chave text not null, analise_id uuid, nome text, cargo text, codigo_vaga text,
    posicao integer, nota numeric, situacao text, modalidade text, ordem bigint,
    codigo_candidato text
  ) on commit drop;
  create temporary table if not exists tmp_lista_vinculo (
    candidato_id uuid, chave text, forma text
  ) on commit drop;
  create index if not exists tmp_lista_nova_chave on pg_temp.tmp_lista_nova (chave);
  create index if not exists tmp_lista_vinculo_chave on pg_temp.tmp_lista_vinculo (chave);
  create index if not exists tmp_lista_vinculo_candidato on pg_temp.tmp_lista_vinculo (candidato_id);
  truncate pg_temp.tmp_lista_nova;
  truncate pg_temp.tmp_lista_vinculo;
end;
$$;

COMMENT ON FUNCTION private."FC_PREPARAR_NOVA_VERSAO_DA_LISTA"() IS 'Cria (ou esvazia) pg_temp.tmp_lista_nova (quem entra, uma linha por chave) e pg_temp.tmp_lista_vinculo (quem da lista vigente é quem entra: o plano do job). 20261030090000. Código do candidato: 20261217120000.';

create or replace function private."FC_NOVOS_DA_CLASSIFICACAO"(p_lista_classificacao uuid, p_lista_vigente uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_l public."TB_LISTA_CLASSIFICACAO";
  v_novos jsonb;
begin
  select * into v_l from public."TB_LISTA_CLASSIFICACAO" where "CO_LISTA_CLASSIFICACAO" = p_lista_classificacao;
  if v_l."CO_LISTA_CLASSIFICACAO" is null then
    raise exception 'Lista de classificação não encontrada' using errcode = '22023';
  end if;
  if v_l."TP_LISTA" <> 'FINAL' then
    raise exception 'Só o resultado final vira lista de aprovados.' using errcode = '22023';
  end if;
  if v_l."QT_PENDENCIA" > 0 then
    raise exception 'A lista tem empate pendente de sorteio ou decisão; resolva e gere de novo.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public."TB_LISTA_CLASSIFICACAO" o
     where o."CO_MONITORAMENTO" = v_l."CO_MONITORAMENTO" and o."TP_LISTA" = 'FINAL'
       and o."DT_GERACAO" > v_l."DT_GERACAO"
  ) then
    raise exception 'Há um resultado final gerado depois deste; publique o mais recente.' using errcode = '22023';
  end if;
  if exists (select 1 from public."TB_LISTA_APROVADO" a
              where a.id = p_lista_vigente and a."CO_LISTA_CLASSIFICACAO" = p_lista_classificacao) then
    raise exception 'Este resultado final já é a lista de aprovados vigente.' using errcode = '22023';
  end if;
  perform private."FC_EXIGIR_CANDIDATOS_DO_EDITAL"(v_l."CO_MONITORAMENTO", v_l."DS_RESULTADO");

  -- Um por análise (a posição da geral; quem só está na lista da modalidade, a dela; a
  -- primeira vaga em que aparece) — a mesma montagem de antes (20261005160000).
  select coalesce(jsonb_agg(jsonb_build_object(
           'chave', y.analise_id::text, 'analise_id', y.analise_id, 'nome', y.nome, 'cargo', y.cargo,
           'codigo_vaga', y.codigo_vaga, 'posicao', y.posicao, 'nota', y.nota, 'situacao', y.situacao,
           'modalidade', y.modalidade, 'ordem', y.ordem,
           'codigo_candidato', y.codigo_candidato) order by y.ordem), '[]'::jsonb)
    into v_novos
    from (
      select z.*, row_number() over (order by z.vaga_ordem, z.posicao, z.nome) as ordem
        from (
          select distinct on (x.analise_id)
                 x.analise_id, x.nome,
                 coalesce(x.cargo_vaga, nullif(btrim(a.nome_vaga), ''), 'Sem cargo') as cargo,
                 coalesce(x.codigo_vaga, nullif(btrim(a.codigo_vaga), ''), x.chave) as codigo_vaga,
                 x.posicao, x.nota, x.situacao,
                 coalesce(nullif(btrim(a.modalidade_concorrencia), ''), x.modalidades, 'Ampla Concorrência') as modalidade,
                 private."FC_CODIGO_DO_CANDIDATO"(a.id_origem) as codigo_candidato,
                 x.vaga_ordem
            from (
              select (f.linha ->> 'analise_id')::uuid as analise_id,
                     btrim(f.linha ->> 'nome') as nome,
                     nullif(btrim(v.vaga ->> 'cargo'), '') as cargo_vaga,
                     nullif(btrim(v.vaga ->> 'codigo'), '') as codigo_vaga,
                     v.vaga ->> 'chave' as chave,
                     case when jsonb_typeof(f.linha -> 'posicao') = 'number' then (f.linha ->> 'posicao')::numeric::integer end as posicao,
                     case when jsonb_typeof(f.linha -> 'nota') = 'number' then (f.linha ->> 'nota')::numeric end as nota,
                     case when f.linha ->> 'situacao' in ('VAGA', 'CR') then f.linha ->> 'situacao' end as situacao,
                     (select string_agg(coalesce(md.valor ->> 'nome', c.codigo), '; ' order by c.ordem)
                        from jsonb_array_elements_text(
                               case when jsonb_typeof(f.linha -> 'modalidades') = 'array' then f.linha -> 'modalidades' else '[]'::jsonb end
                             ) with ordinality c(codigo, ordem)
                        left join jsonb_array_elements(coalesce(v_l."DS_RESULTADO" -> 'modalidades', '[]'::jsonb)) md(valor)
                          on md.valor ->> 'codigo' = c.codigo
                       where c.codigo <> 'AC') as modalidades,
                     v.ordem as vaga_ordem,
                     f.fonte
                from jsonb_array_elements(v_l."DS_RESULTADO" -> 'vagas') with ordinality v(vaga, ordem)
                cross join lateral (
                  select 0 as fonte, g.linha
                    from jsonb_array_elements(coalesce(v.vaga -> 'geral', '[]'::jsonb)) g(linha)
                  union all
                  select 1, m.linha
                    from jsonb_each(coalesce(v.vaga -> 'listas', '{}'::jsonb)) e(codigo, linhas)
                    cross join lateral jsonb_array_elements(e.linhas) m(linha)
                ) f
               where f.linha ->> 'analise_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            ) x
            left join public."TB_ANALISE_CURRICULAR" a on a.id = x.analise_id
           order by x.analise_id, x.vaga_ordem, x.fonte, x.posicao nulls last
        ) z
    ) y;

  if jsonb_array_length(v_novos) = 0 then
    raise exception 'O resultado final não tem candidatos para publicar.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(v_novos) n(v)
              where (n.v ->> 'posicao') is null or (n.v ->> 'posicao')::integer < 1
                 or (n.v ->> 'nota') is null or (n.v ->> 'nota')::numeric < 0
                 or nullif(n.v ->> 'nome', '') is null) then
    raise exception 'O resultado final tem candidato sem posição, nota ou nome; gere de novo.' using errcode = '22023';
  end if;
  return v_novos;
end;
$_$;

COMMENT ON FUNCTION private."FC_NOVOS_DA_CLASSIFICACAO"(p_lista_classificacao uuid, p_lista_vigente uuid) IS 'Quem entra pela Classificação, montado do retrato gravado do resultado final (um por análise), com as conferências de antes: só o FINAL mais recente, sem empate pendente, candidatos do edital, nem a lista que já é a vigente. 20261030090000. Código do candidato: 20261217120000.';

create or replace function private."FC_GRAVAR_NOVA_VERSAO_DA_LISTA"(p_edital uuid, p_anterior uuid, p_origem text, p_ativo boolean, p_arquivo_nome text, p_arquivo_path text, p_lista_classificacao uuid, p_regra uuid, p_versao_regra integer, p_hash text, p_motivo text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_uid uuid := (select auth.uid());
  v_autor record;
  v_nova uuid;
  v_publicacao uuid;
  v_qt integer;
  v_entra integer;
  v_sai integer;
  v_muda integer;
  v_preservado integer;
  v_mantido integer;
  v_pendencias jsonb;
  v_aplicados jsonb;
  v_c record;
begin
  if p_origem not in ('XLSX', 'CLASSIFICACAO') then
    raise exception 'Origem inválida.' using errcode = '22023';
  end if;

  -- Os vínculos, conferidos.
  if exists (select 1 from pg_temp.tmp_lista_vinculo k
              where k.candidato_id is null or k.chave is null
                 or k.forma not in ('ANALISE', 'CODIGO', 'NOME', 'NOME_VAGA', 'MANUAL')) then
    raise exception 'Vínculo inválido.' using errcode = '22023';
  end if;
  if (select count(*) <> count(distinct k.candidato_id) or count(*) <> count(distinct k.chave)
        from pg_temp.tmp_lista_vinculo k) then
    raise exception 'Cada pessoa só pode ser vinculada uma vez.' using errcode = '22023';
  end if;
  if exists (select 1 from pg_temp.tmp_lista_vinculo k
              where not exists (select 1 from public."TB_CANDIDATO_APROVADO" o
                                 where o.id = k.candidato_id and o.lista_id = p_anterior and o.removido_em is null)) then
    raise exception 'Vínculo com candidato que não está na lista vigente.' using errcode = '22023';
  end if;
  if exists (select 1 from pg_temp.tmp_lista_vinculo k
              where not exists (select 1 from pg_temp.tmp_lista_nova n where n.chave = k.chave)) then
    raise exception 'Vínculo com candidato que não está na lista nova.' using errcode = '22023';
  end if;
  if exists (select 1 from pg_temp.tmp_lista_vinculo k
               join public."TB_CANDIDATO_APROVADO" o on o.id = k.candidato_id
               join pg_temp.tmp_lista_nova n on n.chave = k.chave
              where k.forma = 'ANALISE' and (n.analise_id is null or o."CO_ANALISE_CURRICULAR" is distinct from n.analise_id)) then
    raise exception 'Vínculo pela análise com análise diferente.' using errcode = '22023';
  end if;

  -- O resumo, contra a lista vigente (a mesma conta de resumoDaPublicacao).
  select count(*) filter (where k.chave is null) into v_entra
    from pg_temp.tmp_lista_nova n
    left join pg_temp.tmp_lista_vinculo k on k.chave = n.chave;
  select count(*) filter (where not o.sub_judice),
         count(*) filter (where o.sub_judice),
         coalesce(jsonb_agg(jsonb_build_object(
           'candidato_id', o.id, 'nome', o.nome, 'cargo', o.cargo, 'codigo_vaga', o.codigo_vaga,
           'classificacao', o.classificacao, 'status', o.status, 'matricula', o.matricula,
           'processo_sei', o.processo_sei) order by o.cargo, o.classificacao nulls last, o.nome)
           filter (where not o.sub_judice
                     and (o.status is not null or nullif(btrim(coalesce(o.matricula, '')), '') is not null
                          or nullif(btrim(coalesce(o.processo_sei, '')), '') is not null)), '[]'::jsonb)
    into v_sai, v_mantido, v_pendencias
    from public."TB_CANDIDATO_APROVADO" o
   where o.lista_id = p_anterior and o.removido_em is null
     and not exists (select 1 from pg_temp.tmp_lista_vinculo k where k.candidato_id = o.id);
  select count(*) filter (where o.classificacao is distinct from n.posicao
                             or (nullif(btrim(coalesce(o.codigo_vaga, '')), '') is not null
                                 and lower(btrim(o.codigo_vaga)) <> lower(btrim(coalesce(n.codigo_vaga, ''))))),
         count(*) filter (where o.status is not null or o.sub_judice or o.alterado_judicialmente
                             or nullif(btrim(coalesce(o.matricula, '')), '') is not null
                             or nullif(btrim(coalesce(o.processo_sei, '')), '') is not null),
         coalesce(jsonb_agg(jsonb_build_object('anterior', o.id, 'chave', k.chave, 'analise_id', n.analise_id,
                                               'forma', k.forma) order by o.nome), '[]'::jsonb)
    into v_muda, v_preservado, v_aplicados
    from pg_temp.tmp_lista_vinculo k
    join public."TB_CANDIDATO_APROVADO" o on o.id = k.candidato_id
    join pg_temp.tmp_lista_nova n on n.chave = k.chave;

  -- A lista anterior sai de vigor (fica no histórico, inativa).
  select * into v_autor from private.autor_da_sessao();
  if p_anterior is not null then
    update public."TB_LISTA_APROVADO"
       set vigente = false, ativo = false, substituido_por = v_uid, substituido_em = now(), updated_at = now(),
           "DS_EMAIL_SUBSTITUICAO" = v_autor.email, "NO_USUARIO_SUBSTITUICAO" = v_autor.nome
     where id = p_anterior;
  end if;

  insert into public."TB_LISTA_APROVADO" (
    edital_id, ativo, vigente, arquivo_nome, arquivo_path, importado_por,
    "DS_EMAIL_IMPORTACAO", "NO_USUARIO_IMPORTACAO", "TP_ORIGEM", "CO_LISTA_CLASSIFICACAO"
  ) values (
    p_edital::text, coalesce(p_ativo, true), true, p_arquivo_nome, coalesce(p_arquivo_path, ''),
    v_uid, v_autor.email, v_autor.nome, p_origem, p_lista_classificacao
  ) returning id into v_nova;

  -- Quem entra, com o que é da lista de aprovados de quem casou.
  insert into public."TB_CANDIDATO_APROVADO" (
    lista_id, codigo_vaga, cargo, classificacao, nota, nome, modalidade,
    status, processo_sei, matricula, "DT_CONVOCACAO", sub_judice, alterado_judicialmente,
    nota_original, modalidade_original, classificacao_original, sub_judice_original,
    "CO_ANALISE_CURRICULAR", "TP_SITUACAO_CLASSIFICACAO", "CO_CANDIDATO_ANTERIOR",
    "CO_CANDIDATO_EMPREGARE", created_by, updated_by
  )
  select v_nova, n.codigo_vaga, n.cargo, n.posicao,
         case when o.alterado_judicialmente then o.nota else n.nota end,
         n.nome,
         case when o.alterado_judicialmente then coalesce(o.modalidade, n.modalidade) else n.modalidade end,
         o.status, o.processo_sei, o.matricula, o."DT_CONVOCACAO",
         coalesce(o.sub_judice, false), coalesce(o.alterado_judicialmente, false),
         case when o.alterado_judicialmente then n.nota end,
         case when o.alterado_judicialmente then n.modalidade end,
         case when o.alterado_judicialmente then n.posicao end,
         case when o.alterado_judicialmente then false end,
         coalesce(n.analise_id, o."CO_ANALISE_CURRICULAR"), n.situacao, o.id,
         -- O código de quem entra; sem ele, o que a linha já tinha ou o da análise dela.
         coalesce(n.codigo_candidato, o."CO_CANDIDATO_EMPREGARE",
                  (select private."FC_CODIGO_DO_CANDIDATO"(a.id_origem) from public."TB_ANALISE_CURRICULAR" a
                    where a.id = coalesce(n.analise_id, o."CO_ANALISE_CURRICULAR"))),
         v_uid, v_uid
    from pg_temp.tmp_lista_nova n
    left join pg_temp.tmp_lista_vinculo k on k.chave = n.chave
    left join public."TB_CANDIDATO_APROVADO" o on o.id = k.candidato_id
   order by n.ordem, n.posicao nulls last, n.nome;

  -- Incluídos por decisão judicial que não estão na lista nova: continuam sub judice.
  insert into public."TB_CANDIDATO_APROVADO" (
    lista_id, codigo_vaga, cargo, classificacao, nota, nome, modalidade,
    status, processo_sei, matricula, "DT_CONVOCACAO", sub_judice, alterado_judicialmente,
    nota_original, modalidade_original, classificacao_original, sub_judice_original,
    "CO_ANALISE_CURRICULAR", "CO_CANDIDATO_ANTERIOR", "CO_CANDIDATO_EMPREGARE", created_by, updated_by
  )
  select v_nova, o.codigo_vaga, o.cargo, null, o.nota, o.nome, o.modalidade,
         o.status, o.processo_sei, o.matricula, o."DT_CONVOCACAO", true, o.alterado_judicialmente,
         o.nota_original, o.modalidade_original, o.classificacao_original, o.sub_judice_original,
         o."CO_ANALISE_CURRICULAR", o.id, o."CO_CANDIDATO_EMPREGARE", v_uid, v_uid
    from public."TB_CANDIDATO_APROVADO" o
   where o.lista_id = p_anterior and o.removido_em is null and o.sub_judice
     and not exists (select 1 from pg_temp.tmp_lista_vinculo k where k.candidato_id = o.id);

  -- Os anexos vão junto (cópia; os da lista anterior ficam onde estão).
  insert into public."TB_ANEXO_CANDIDATO_APROVADO" (
    "CO_CANDIDATO", "NO_ARQUIVO", "QT_TAMANHO_BYTES", "IM_ARQUIVO", "CO_USUARIO_INCLUSAO", "DT_INCLUSAO"
  )
  select c.id, x."NO_ARQUIVO", x."QT_TAMANHO_BYTES", x."IM_ARQUIVO", x."CO_USUARIO_INCLUSAO", x."DT_INCLUSAO"
    from public."TB_CANDIDATO_APROVADO" c
    join public."TB_ANEXO_CANDIDATO_APROVADO" x on x."CO_CANDIDATO" = c."CO_CANDIDATO_ANTERIOR"
   where c.lista_id = v_nova;

  -- Sub judice com nota da decisão ou incluído: recoloca pela nota, como a lista faz.
  for v_c in
    select c.id, coalesce(c.modalidade_original, c.modalidade) as modalidade_antes
      from public."TB_CANDIDATO_APROVADO" c
     where c.lista_id = v_nova
       and (c.alterado_judicialmente
            or (c."CO_CANDIDATO_ANTERIOR" is not null
                and not exists (select 1 from pg_temp.tmp_lista_vinculo k
                                 where k.candidato_id = c."CO_CANDIDATO_ANTERIOR")))
     order by c.nota desc, c.nome
  loop
    perform private."FC_RECOLOCAR_NA_CLASSIFICACAO"(v_c.id, v_c.modalidade_antes);
  end loop;

  select count(*) into v_qt from public."TB_CANDIDATO_APROVADO" c where c.lista_id = v_nova;

  insert into public."TH_PUBLICACAO_APROVADO" (
    "CO_MONITORAMENTO", "CO_LISTA_APROVADO", "CO_LISTA_APROVADO_ANTERIOR", "TP_ORIGEM",
    "CO_LISTA_CLASSIFICACAO", "CO_REGRA_CLASSIFICACAO", "NU_VERSAO_REGRA", "DS_HASH_CLASSIFICACAO",
    "QT_CANDIDATO", "QT_ENTRA", "QT_SAI", "QT_MUDA_POSICAO", "QT_PRESERVADO", "QT_SUB_JUDICE_MANTIDO",
    "DS_VINCULO", "DS_PENDENCIA", "DS_MOTIVO", "CO_USUARIO", "DS_EMAIL_USUARIO", "NO_USUARIO"
  ) values (
    p_edital, v_nova, p_anterior, p_origem,
    p_lista_classificacao, p_regra, p_versao_regra, p_hash,
    v_qt, coalesce(v_entra, 0), coalesce(v_sai, 0), coalesce(v_muda, 0), coalesce(v_preservado, 0),
    coalesce(v_mantido, 0),
    (select coalesce(jsonb_agg(a.valor || jsonb_build_object('novo', c.id)), '[]'::jsonb)
       from jsonb_array_elements(v_aplicados) a(valor)
       join public."TB_CANDIDATO_APROVADO" c
         on c.lista_id = v_nova and c."CO_CANDIDATO_ANTERIOR" = (a.valor ->> 'anterior')::uuid),
    v_pendencias, nullif(btrim(coalesce(p_motivo, '')), ''), v_uid, v_autor.email, v_autor.nome
  ) returning "CO_PUBLICACAO" into v_publicacao;

  -- O KPI de contratados do edital já com a lista nova.
  perform private."FC_ATUALIZAR_CONTRATADOS_DO_EDITAL"(p_edital);

  return jsonb_build_object(
    'ok', true, 'lista_id', v_nova, 'publicacao_id', v_publicacao, 'lista_anterior', p_anterior,
    'candidatos', v_qt, 'entram', coalesce(v_entra, 0), 'saem', coalesce(v_sai, 0),
    'mudam', coalesce(v_muda, 0), 'preservados', coalesce(v_preservado, 0),
    'sub_judice_mantidos', coalesce(v_mantido, 0),
    'casados', (select count(*) from pg_temp.tmp_lista_vinculo),
    'pendencias', v_pendencias,
    'importado_por_email', v_autor.email, 'importado_por_nome', v_autor.nome
  );
end;
$$;

COMMENT ON FUNCTION private."FC_GRAVAR_NOVA_VERSAO_DA_LISTA"(p_edital uuid, p_anterior uuid, p_origem text, p_ativo boolean, p_arquivo_nome text, p_arquivo_path text, p_lista_classificacao uuid, p_regra uuid, p_versao_regra integer, p_hash text, p_motivo text) IS 'A nova versão da lista de aprovados (XLSX ou Classificação), a partir de pg_temp.tmp_lista_nova e tmp_lista_vinculo: confere os vínculos, tira a anterior de vigor, leva o estado de quem casou (status, processo SEI, matrícula, DT_CONVOCACAO, sub judice, alteração judicial, análise, CO_CANDIDATO_ANTERIOR, anexos), mantém os sub judice sem par, grava TH_PUBLICACAO_APROVADO e recalcula os contratados. 20261030090000. Código do candidato: 20261217120000.';

create or replace function public.pedir_casamento_da_lista(p_edital uuid, p_origem text, p_candidatos jsonb DEFAULT NULL::jsonb, p_lista_classificacao uuid DEFAULT NULL::uuid, p_lista_vigente uuid DEFAULT NULL::uuid, p_arquivo_nome text DEFAULT NULL::text, p_manuais jsonb DEFAULT '{}'::jsonb) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_uid uuid := (select auth.uid());
  v_anterior uuid;
  v_novos jsonb;
  v_manuais jsonb := coalesce(p_manuais, '{}'::jsonb);
  v_pedido uuid;
  v_disparo bigint;
  v_situacao text;
begin
  perform private."FC_EXIGIR_PEDIR_NOVA_VERSAO"(p_edital, p_origem);
  if not exists (select 1 from public."TB_MONITORAMENTO_INDIGENA" m where m.id = p_edital) then
    raise exception 'Edital nao encontrado' using errcode = '22023';
  end if;
  if jsonb_typeof(v_manuais) <> 'object'
     or exists (select 1 from jsonb_each(v_manuais) e
                 where e.key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                    or jsonb_typeof(e.value) <> 'string') then
    raise exception 'Revisão inválida.' using errcode = '22023';
  end if;

  select l.id into v_anterior from public."TB_LISTA_APROVADO" l
   where l.edital_id = p_edital::text and l.vigente is true;
  if p_origem = 'CLASSIFICACAO' and v_anterior is distinct from p_lista_vigente then
    raise exception 'A lista de aprovados do edital mudou desde a prévia; abra a publicação de novo.' using errcode = 'PT409';
  end if;
  -- A mesma regra nos dois caminhos (o motivo é pedido ao aplicar).
  perform private."FC_EXIGIR_PODE_SUBSTITUIR_LISTA"(p_edital::text, v_anterior, p_origem, null, false);

  if p_origem = 'XLSX' then
    if p_lista_classificacao is not null then
      raise exception 'A planilha não traz resultado da Classificação.' using errcode = '22023';
    end if;
    if nullif(btrim(coalesce(p_arquivo_nome, '')), '') is null then
      raise exception 'Arquivo XLSX nao informado' using errcode = '22023';
    end if;
    if jsonb_typeof(p_candidatos) is distinct from 'array' or jsonb_array_length(p_candidatos) = 0 then
      raise exception 'A lista precisa conter pelo menos um candidato' using errcode = '22023';
    end if;
    if jsonb_array_length(p_candidatos) > 20000 then
      raise exception 'A planilha passa de 20.000 linhas.' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(p_candidatos) x(valor)
                where nullif(btrim(x.valor ->> 'codigo_candidato'), '') is not null
                  and private."FC_CODIGO_DO_CANDIDATO"(x.valor ->> 'codigo_candidato') is null) then
      raise exception 'A planilha tem código do candidato inválido (até 60 letras, números, hífen ou sublinhado).' using errcode = '22023';
    end if;
    select jsonb_agg(jsonb_build_object(
             'chave', x.linha::text, 'analise_id', null,
             'nome', nullif(btrim(x.valor ->> 'nome'), ''), 'cargo', nullif(btrim(x.valor ->> 'cargo'), ''),
             'codigo_vaga', nullif(btrim(x.valor ->> 'codigo_vaga'), ''),
             'posicao', (x.valor ->> 'classificacao')::integer, 'nota', (x.valor ->> 'nota')::numeric,
             'situacao', null, 'modalidade', nullif(btrim(x.valor ->> 'modalidade'), ''), 'ordem', x.linha,
             'codigo_candidato', private."FC_CODIGO_DO_CANDIDATO"(x.valor ->> 'codigo_candidato'))
           order by x.linha)
      into v_novos
      from jsonb_array_elements(p_candidatos) with ordinality x(valor, linha);
  else
    if p_lista_classificacao is null or p_candidatos is not null then
      raise exception 'Informe só o resultado final da Classificação.' using errcode = '22023';
    end if;
    if not exists (select 1 from public."TB_LISTA_CLASSIFICACAO" c
                    where c."CO_LISTA_CLASSIFICACAO" = p_lista_classificacao and c."CO_MONITORAMENTO" = p_edital) then
      raise exception 'Lista de classificação de outro edital.' using errcode = '22023';
    end if;
    v_novos := private."FC_NOVOS_DA_CLASSIFICACAO"(p_lista_classificacao, v_anterior);
  end if;

  -- Os pedidos velhos saem; os abertos da pessoa neste edital ficam para trás.
  delete from public."TB_PEDIDO_CASAMENTO_LISTA" p where p."DT_PEDIDO" < now() - interval '2 days';
  update public."TB_PEDIDO_CASAMENTO_LISTA" p set "TP_SITUACAO" = 'DESCARTADO', "DS_PLANO" = null
   where p."CO_MONITORAMENTO" = p_edital and p."CO_USUARIO" = v_uid
     and p."TP_SITUACAO" in ('PENDENTE', 'CALCULADO', 'ERRO');

  -- Sem lista vigente não há o que casar: o plano sai na hora.
  v_situacao := case when v_anterior is null then 'CALCULADO' else 'PENDENTE' end;
  insert into public."TB_PEDIDO_CASAMENTO_LISTA" (
    "CO_MONITORAMENTO", "CO_LISTA_APROVADO_ANTERIOR", "TP_ORIGEM", "CO_LISTA_CLASSIFICACAO", "DS_NOVOS",
    "DS_MANUAIS", "NO_ARQUIVO", "DS_BASE", "TP_SITUACAO", "DS_PLANO", "CO_EXECUCAO", "DT_CALCULO", "CO_USUARIO"
  ) values (
    p_edital, v_anterior, p_origem, p_lista_classificacao, v_novos, v_manuais,
    nullif(btrim(coalesce(p_arquivo_nome, '')), ''), private."FC_BASE_DA_LISTA"(v_anterior), v_situacao,
    case when v_anterior is null then jsonb_build_object(
      'versao', 1, 'vinculos', '[]'::jsonb, 'pendencias', '[]'::jsonb, 'mudam', '[]'::jsonb, 'revisar', '[]'::jsonb,
      'resumo', jsonb_build_object('casados', 0, 'entram', jsonb_array_length(v_novos), 'sem_par', 0, 'sem_dono', 0,
                                   'preservados', 0, 'mudam', 0, 'sub_judice_mantidos', 0, 'ambiguos', 0)) end,
    case when v_anterior is null then 'banco' end,
    case when v_anterior is null then now() end,
    v_uid
  ) returning "CO_PEDIDO" into v_pedido;

  if v_anterior is not null then
    v_disparo := private."FC_DISPARAR_ROBO"('casamento-da-lista.yml',
                   jsonb_build_object('modo', 'normal', 'pedido', v_pedido::text), v_uid);
    update public."TB_PEDIDO_CASAMENTO_LISTA" set "CO_DISPARO" = v_disparo where "CO_PEDIDO" = v_pedido;
  end if;

  return json_build_object('pedido_id', v_pedido, 'situacao', v_situacao,
                           'candidatos', jsonb_array_length(v_novos), 'lista_vigente', v_anterior);
end;
$_$;

COMMENT ON FUNCTION public.pedir_casamento_da_lista(p_edital uuid, p_origem text, p_candidatos jsonb, p_lista_classificacao uuid, p_lista_vigente uuid, p_arquivo_nome text, p_manuais jsonb) IS 'A prévia de uma nova versão da lista de aprovados (XLSX: p_candidatos e p_arquivo_nome; Classificação: p_lista_classificacao e p_lista_vigente), com a revisão à mão (p_manuais). Guarda o pedido e pede o job Python do casamento; sem lista vigente, o plano sai na hora. Mesma permissão nos dois caminhos (FC_EXIGIR_PEDIR_NOVA_VERSAO, FC_EXIGIR_PODE_SUBSTITUIR_LISTA). 20261030090000. Código do candidato: 20261217120000.';

create or replace function public.casamento_ler_pedidos(p_pedido uuid DEFAULT NULL::uuid) RETURNS json
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select json_build_object('schema_version', 1, 'pedidos', coalesce(json_agg(json_build_object(
           'pedido', p."CO_PEDIDO",
           'novos', p."DS_NOVOS",
           'manuais', p."DS_MANUAIS",
           'anteriores', (select coalesce(json_agg(json_build_object(
                             'id', c.id, 'analise_id', c."CO_ANALISE_CURRICULAR", 'nome', c.nome, 'cargo', c.cargo,
                             'codigo_vaga', c.codigo_vaga, 'classificacao', c.classificacao, 'status', c.status,
                             'matricula', c.matricula, 'processo_sei', c.processo_sei, 'sub_judice', c.sub_judice,
                             'alterado_judicialmente', c.alterado_judicialmente,
                             'codigo_candidato', coalesce(c."CO_CANDIDATO_EMPREGARE",
                               (select private."FC_CODIGO_DO_CANDIDATO"(a.id_origem) from public."TB_ANALISE_CURRICULAR" a
                                 where a.id = c."CO_ANALISE_CURRICULAR")))
                           order by c.cargo, c.classificacao nulls last, c.nome, c.id), '[]'::json)
                            from public."TB_CANDIDATO_APROVADO" c
                           where c.lista_id = p."CO_LISTA_APROVADO_ANTERIOR" and c.removido_em is null))
         order by p."DT_PEDIDO"), '[]'::json))
    from (select * from public."TB_PEDIDO_CASAMENTO_LISTA" x
           where x."TP_SITUACAO" = 'PENDENTE' and x."CO_LISTA_APROVADO_ANTERIOR" is not null
             and (p_pedido is null or x."CO_PEDIDO" = p_pedido)
           order by x."DT_PEDIDO" limit 20) p;
$$;

COMMENT ON FUNCTION public.casamento_ler_pedidos(p_pedido uuid) IS 'Job do casamento (Python, só service_role): os pedidos pendentes (ou o p_pedido), com quem entra, a revisão à mão e a lista vigente (na ordem da tela). 20261030090000. Código do candidato: 20261217120000.';

create or replace function public.gravar_casamento_da_lista(p_execucao text, p_pedido uuid, p_plano jsonb, p_erro text DEFAULT NULL::text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_p public."TB_PEDIDO_CASAMENTO_LISTA";
  v_vinculos jsonb;
  v_falha text;
begin
  if p_execucao is null or p_execucao !~ '^casam-[0-9]{8}T[0-9]{6}-[0-9a-f]{8}$' then
    raise exception 'Execução inválida.' using errcode = '22023';
  end if;
  select * into v_p from public."TB_PEDIDO_CASAMENTO_LISTA" where "CO_PEDIDO" = p_pedido for update;
  if v_p."CO_PEDIDO" is null then
    raise exception 'Pedido não encontrado.' using errcode = '22023';
  end if;
  -- Já respondido (ou descartado): não muda nada.
  if v_p."TP_SITUACAO" <> 'PENDENTE' then
    return json_build_object('ok', false, 'situacao', v_p."TP_SITUACAO");
  end if;

  if nullif(btrim(coalesce(p_erro, '')), '') is not null then
    v_falha := left(btrim(p_erro), 300);
  elsif private."FC_BASE_DA_LISTA"(v_p."CO_LISTA_APROVADO_ANTERIOR") is distinct from v_p."DS_BASE"
        or not exists (select 1 from public."TB_LISTA_APROVADO" l
                        where l.id = v_p."CO_LISTA_APROVADO_ANTERIOR" and l.vigente is true) then
    v_falha := 'A lista vigente mudou desde o pedido; peça a prévia de novo.';
  elsif jsonb_typeof(p_plano) is distinct from 'object' or (p_plano ->> 'versao') is distinct from '1'
        or jsonb_typeof(p_plano -> 'vinculos') is distinct from 'array'
        or jsonb_typeof(p_plano -> 'resumo') is distinct from 'object'
        or jsonb_typeof(p_plano -> 'pendencias') is distinct from 'array'
        or jsonb_typeof(p_plano -> 'mudam') is distinct from 'array'
        or jsonb_typeof(p_plano -> 'revisar') is distinct from 'array'
        or exists (select 1 from jsonb_each(p_plano -> 'resumo') r
                    where r.key not in ('casados', 'entram', 'sem_par', 'sem_dono', 'preservados', 'mudam',
                                        'sub_judice_mantidos', 'ambiguos')
                       or jsonb_typeof(r.value) <> 'number' or (r.value)::text::numeric < 0) then
    raise exception 'Plano em formato desconhecido.' using errcode = '22023';
  end if;

  if v_falha is not null then
    update public."TB_PEDIDO_CASAMENTO_LISTA"
       set "TP_SITUACAO" = 'ERRO', "DS_ERRO" = v_falha, "CO_EXECUCAO" = p_execucao, "DT_CALCULO" = now()
     where "CO_PEDIDO" = p_pedido;
    return json_build_object('ok', false, 'situacao', 'ERRO');
  end if;

  -- Os vínculos, conferidos: cada um da lista vigente e de quem entra, uma vez, na forma certa,
  -- e a revisão à mão respeitada.
  v_vinculos := p_plano -> 'vinculos';
  if exists (select 1 from jsonb_array_elements(v_vinculos) v(x)
              where jsonb_typeof(v.x) <> 'object'
                 or (v.x ->> 'candidato_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                 or nullif(v.x ->> 'chave', '') is null
                 or (v.x ->> 'forma') not in ('ANALISE', 'CODIGO', 'NOME', 'NOME_VAGA', 'MANUAL')) then
    raise exception 'Vínculo inválido.' using errcode = '22023';
  end if;
  if (select count(*) <> count(distinct v.x ->> 'candidato_id') or count(*) <> count(distinct v.x ->> 'chave')
        from jsonb_array_elements(v_vinculos) v(x)) then
    raise exception 'Cada pessoa só pode ser vinculada uma vez.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(v_vinculos) v(x)
              where not exists (select 1 from public."TB_CANDIDATO_APROVADO" c
                                 where c.id = (v.x ->> 'candidato_id')::uuid
                                   and c.lista_id = v_p."CO_LISTA_APROVADO_ANTERIOR" and c.removido_em is null)) then
    raise exception 'Vínculo com candidato que não está na lista vigente.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(v_vinculos) v(x)
              where not exists (select 1 from jsonb_array_elements(v_p."DS_NOVOS") n(y)
                                 where n.y ->> 'chave' = v.x ->> 'chave')) then
    raise exception 'Vínculo com candidato que não está na lista nova.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(v_vinculos) v(x)
               join public."TB_CANDIDATO_APROVADO" c on c.id = (v.x ->> 'candidato_id')::uuid
              where v.x ->> 'forma' = 'ANALISE'
                and c."CO_ANALISE_CURRICULAR"::text is distinct from (
                      select n.y ->> 'analise_id' from jsonb_array_elements(v_p."DS_NOVOS") n(y)
                       where n.y ->> 'chave' = v.x ->> 'chave' limit 1)) then
    raise exception 'Vínculo pela análise com análise diferente.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(v_vinculos) v(x)
               join public."TB_CANDIDATO_APROVADO" c on c.id = (v.x ->> 'candidato_id')::uuid
               join jsonb_array_elements(v_p."DS_NOVOS") n(y) on n.y ->> 'chave' = v.x ->> 'chave'
              where v.x ->> 'forma' = 'CODIGO'
                and (n.y ->> 'codigo_candidato' is null
                     or n.y ->> 'codigo_candidato' is distinct from coalesce(c."CO_CANDIDATO_EMPREGARE",
                          (select private."FC_CODIGO_DO_CANDIDATO"(a.id_origem) from public."TB_ANALISE_CURRICULAR" a
                            where a.id = c."CO_ANALISE_CURRICULAR")))) then
    raise exception 'Vínculo pelo código com código diferente.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_each_text(v_p."DS_MANUAIS") m
              where (m.value = '' and exists (select 1 from jsonb_array_elements(v_vinculos) v(x)
                                                where v.x ->> 'candidato_id' = m.key))
                 or (m.value <> '' and exists (select 1 from jsonb_array_elements(v_p."DS_NOVOS") n(y)
                                                 where n.y ->> 'chave' = m.value)
                     and not exists (select 1 from jsonb_array_elements(v_vinculos) v(x)
                                      where v.x ->> 'candidato_id' = m.key and v.x ->> 'chave' = m.value
                                        and v.x ->> 'forma' = 'MANUAL'))) then
    raise exception 'O plano não respeita a revisão à mão.' using errcode = '22023';
  end if;
  if ((p_plano -> 'resumo' ->> 'casados')::integer) <> jsonb_array_length(v_vinculos) then
    raise exception 'O resumo não bate com os vínculos.' using errcode = '22023';
  end if;

  update public."TB_PEDIDO_CASAMENTO_LISTA"
     set "TP_SITUACAO" = 'CALCULADO', "DS_PLANO" = p_plano, "CO_EXECUCAO" = p_execucao, "DT_CALCULO" = now()
   where "CO_PEDIDO" = p_pedido;
  return json_build_object('ok', true, 'situacao', 'CALCULADO', 'casados', jsonb_array_length(v_vinculos));
end;
$_$;

COMMENT ON FUNCTION public.gravar_casamento_da_lista(p_execucao text, p_pedido uuid, p_plano jsonb, p_erro text) IS 'Job do casamento (Python, só service_role): grava o plano do pedido pendente — ou o erro. Só valida (formato, cada vínculo da lista vigente e de quem entra, uma vez, análise igual na forma ANALISE, revisão à mão respeitada, lista vigente igual à do pedido) e guarda. 20261030090000. Código do candidato: 20261217120000.';

create or replace function public.aplicar_casamento_da_lista(p_pedido uuid, p_motivo text DEFAULT NULL::text, p_ativo boolean DEFAULT true, p_arquivo_path text DEFAULT NULL::text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_p public."TB_PEDIDO_CASAMENTO_LISTA";
  v_l public."TB_LISTA_CLASSIFICACAO";
  v_vigente uuid;
  v_resultado jsonb;
begin
  select * into v_p from public."TB_PEDIDO_CASAMENTO_LISTA" where "CO_PEDIDO" = p_pedido for update;
  if v_p."CO_PEDIDO" is null
     or (v_p."CO_USUARIO" is distinct from (select auth.uid())
         and not private."FC_ADMIN_GLOBAL_ATIVO"((select auth.uid()))) then
    raise exception 'Pedido não encontrado.' using errcode = '22023';
  end if;
  if v_p."TP_SITUACAO" <> 'CALCULADO' then
    raise exception 'A prévia não está pronta (situação %).', v_p."TP_SITUACAO" using errcode = '22023';
  end if;
  perform private."FC_EXIGIR_PEDIR_NOVA_VERSAO"(v_p."CO_MONITORAMENTO", v_p."TP_ORIGEM");

  select l.id into v_vigente from public."TB_LISTA_APROVADO" l
   where l.edital_id = v_p."CO_MONITORAMENTO"::text and l.vigente is true for update;
  if v_vigente is distinct from v_p."CO_LISTA_APROVADO_ANTERIOR"
     or private."FC_BASE_DA_LISTA"(v_vigente) is distinct from v_p."DS_BASE" then
    raise exception 'A lista de aprovados do edital mudou desde a prévia; peça a prévia de novo.' using errcode = 'PT409';
  end if;
  perform private."FC_EXIGIR_PODE_SUBSTITUIR_LISTA"(v_p."CO_MONITORAMENTO"::text, v_vigente, v_p."TP_ORIGEM", p_motivo, true);

  if v_p."TP_ORIGEM" = 'XLSX' then
    if nullif(btrim(coalesce(p_arquivo_path, '')), '') is null then
      raise exception 'Arquivo XLSX nao informado' using errcode = '22023';
    end if;
  else
    -- O resultado final ainda é o mais recente e não virou lista por outro caminho.
    perform private."FC_NOVOS_DA_CLASSIFICACAO"(v_p."CO_LISTA_CLASSIFICACAO", v_vigente);
    select * into v_l from public."TB_LISTA_CLASSIFICACAO" where "CO_LISTA_CLASSIFICACAO" = v_p."CO_LISTA_CLASSIFICACAO";
  end if;

  perform private."FC_PREPARAR_NOVA_VERSAO_DA_LISTA"();
  insert into pg_temp.tmp_lista_nova (chave, analise_id, nome, cargo, codigo_vaga, posicao, nota, situacao, modalidade, ordem,
                                      codigo_candidato)
  select n.y ->> 'chave', (n.y ->> 'analise_id')::uuid, n.y ->> 'nome', n.y ->> 'cargo', n.y ->> 'codigo_vaga',
         (n.y ->> 'posicao')::integer, (n.y ->> 'nota')::numeric, n.y ->> 'situacao', n.y ->> 'modalidade',
         (n.y ->> 'ordem')::bigint, n.y ->> 'codigo_candidato'
    from jsonb_array_elements(v_p."DS_NOVOS") n(y);
  insert into pg_temp.tmp_lista_vinculo (candidato_id, chave, forma)
  select (v.x ->> 'candidato_id')::uuid, v.x ->> 'chave', v.x ->> 'forma'
    from jsonb_array_elements(v_p."DS_PLANO" -> 'vinculos') v(x);
  -- Tabelas temporárias sem estatística levam o planejador a laços aninhados (milhares × milhares).
  analyze pg_temp.tmp_lista_nova;
  analyze pg_temp.tmp_lista_vinculo;

  v_resultado := private."FC_GRAVAR_NOVA_VERSAO_DA_LISTA"(
    v_p."CO_MONITORAMENTO", v_vigente, v_p."TP_ORIGEM",
    case when v_p."TP_ORIGEM" = 'XLSX' then coalesce(p_ativo, true) else true end,
    case when v_p."TP_ORIGEM" = 'XLSX' then v_p."NO_ARQUIVO"
         else 'Classificação — resultado final (regra v' || v_l."NU_VERSAO_REGRA" || ')' end,
    case when v_p."TP_ORIGEM" = 'XLSX' then btrim(p_arquivo_path) else '' end,
    v_p."CO_LISTA_CLASSIFICACAO", v_l."CO_REGRA_CLASSIFICACAO", v_l."NU_VERSAO_REGRA", v_l."DS_HASH", p_motivo);

  update public."TB_PEDIDO_CASAMENTO_LISTA"
     set "TP_SITUACAO" = 'APLICADO', "CO_LISTA_APROVADO" = (v_resultado ->> 'lista_id')::uuid, "DT_APLICACAO" = now()
   where "CO_PEDIDO" = p_pedido;
  return (v_resultado || jsonb_build_object('pedido_id', p_pedido, 'edital_id', v_p."CO_MONITORAMENTO"))::json;
end;
$$;

COMMENT ON FUNCTION public.aplicar_casamento_da_lista(p_pedido uuid, p_motivo text, p_ativo boolean, p_arquivo_path text) IS 'Aplica a prévia calculada: confere de novo a permissão (a mesma nos dois caminhos), a lista vigente e a assinatura dela (PT409 se mudaram), o motivo (com estado na lista) e, na Classificação, o resultado final; grava a nova versão pela função comum (FC_GRAVAR_NOVA_VERSAO_DA_LISTA) com os vínculos do plano do job. XLSX: p_ativo e p_arquivo_path. 20261030090000. Código do candidato: 20261217120000.';

create or replace function private."FC_MONTAR_APROVADOS_AREA"(p_area text, p_editais uuid[], OUT p_listas json, OUT p_dicionarios json, OUT p_linhas json, OUT p_total integer) RETURNS record
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    SET work_mem TO '64MB'
    SET jit TO 'off'
    AS $$
begin
  with listas as (
    select l.id, l.edital_id, m.edital, m.unidade, l.ativo, l.arquivo_nome, l.importado_em,
           (row_number() over (order by m.edital, l.id) - 1)::integer as i
      from public."TB_LISTA_APROVADO" l
      join public."TB_MONITORAMENTO_INDIGENA" m on m.id::text = l.edital_id
     where l.vigente is true
       and m."CO_AREA" = p_area
       and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
       and (p_editais is null or m.id = any (p_editais))
  ), cand as materialized (
    select c.id, li.i as lista, li.edital, c.cargo, c.classificacao, c.nota, c.nome,
           c.modalidade, c.status, c.processo_sei, c.matricula, c.sub_judice, c.codigo_vaga,
           c.alterado_judicialmente, c.nota_original, c.modalidade_original, c.classificacao_original,
           c."CO_CANDIDATO_EMPREGARE" as codigo_candidato
      from listas li
      join public."TB_CANDIDATO_APROVADO" c on c.lista_id = li.id
     where c.removido_em is null
  ), d_cargo as (
    select x.v, (row_number() over (order by x.v) - 1)::integer as i
      from (select distinct cargo as v from cand where cargo is not null) x
  ), d_modalidade as (
    select x.v, (row_number() over (order by x.v) - 1)::integer as i
      from (select distinct modalidade as v from cand where modalidade is not null) x
  ), d_status as (
    select x.v, (row_number() over (order by x.v) - 1)::integer as i
      from (select distinct status as v from cand where status is not null) x
  ), d_codigo as (
    select x.v, (row_number() over (order by x.v) - 1)::integer as i
      from (select distinct codigo_vaga as v from cand where codigo_vaga is not null) x
  )
  select
    (select coalesce(json_agg(json_build_array(
              li.id, li.edital_id, li.edital, li.unidade, li.ativo, li.arquivo_nome, li.importado_em
            ) order by li.i), '[]'::json)
       from listas li),
    json_build_object(
      'cargo', (select coalesce(json_agg(d.v order by d.i), '[]'::json) from d_cargo d),
      'modalidade', (select coalesce(json_agg(d.v order by d.i), '[]'::json) from d_modalidade d),
      'status', (select coalesce(json_agg(d.v order by d.i), '[]'::json) from d_status d),
      'codigo_vaga', (select coalesce(json_agg(d.v order by d.i), '[]'::json) from d_codigo d),
      -- Contratado em outra lista (20261024120000): id → [situação, motivo], só das linhas Contratado
      -- que o job decidiu (CONTRATACAO, OUTRA_LISTA ou AMBIGUO).
      'contratacao', (select coalesce(json_object_agg(x."CO_CANDIDATO_APROVADO", json_build_array(
                         x."TP_SITUACAO", x."DS_MOTIVO")), '{}'::json)
                        from public."TB_CONTRATACAO_APROVADO" x
                        join cand c on c.id = x."CO_CANDIDATO_APROVADO"
                       where c.status = 'Contratado')
    ),
    -- A ordem da função antiga; o id só desempata (antes o empate saía em qualquer ordem).
    (select coalesce(json_agg(
              case when c.alterado_judicialmente then json_build_array(
                c.id, c.lista, dc.i, c.classificacao, c.nota, c.nome, dm.i,
                ds.i, c.processo_sei, c.matricula, c.sub_judice, dv.i,
                true, c.nota_original, c.modalidade_original, c.classificacao_original, c.codigo_candidato
              ) when c.codigo_candidato is not null then json_build_array(
                c.id, c.lista, dc.i, c.classificacao, c.nota, c.nome, dm.i,
                ds.i, c.processo_sei, c.matricula, c.sub_judice, dv.i,
                false, null, null, null, c.codigo_candidato
              ) else json_build_array(
                c.id, c.lista, dc.i, c.classificacao, c.nota, c.nome, dm.i,
                ds.i, c.processo_sei, c.matricula, c.sub_judice, dv.i
              ) end
            order by c.edital, c.cargo, c.classificacao nulls last, c.nome, c.id), '[]'::json)
       from cand c
       left join d_cargo dc on dc.v = c.cargo
       left join d_modalidade dm on dm.v = c.modalidade
       left join d_status ds on ds.v = c.status
       left join d_codigo dv on dv.v = c.codigo_vaga)
  into p_listas, p_dicionarios, p_linhas;

  p_total := json_array_length(p_linhas);
end;
$$;

COMMENT ON FUNCTION private."FC_MONTAR_APROVADOS_AREA"(p_area text, p_editais uuid[], OUT p_listas json, OUT p_dicionarios json, OUT p_linhas json, OUT p_total integer) IS 'Lista de aprovados da área no formato 2 (listas em array, dicionários, linhas com índices). p_editais nulo = área inteira. NÃO checa permissão. Código do candidato: 20261217120000.';

create or replace function public.listar_candidatos_aprovados_compacto(p_area text DEFAULT NULL::text, p_versao text DEFAULT NULL::text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    SET work_mem TO '64MB'
    SET jit TO 'off'
    AS $$
declare
  v_listas json;
  v_linhas json;
  v_area text;
  v_visiveis uuid[];
  v_versao text;
  v_cache private."TA_CANDIDATO_APROVADO_AREA";
  v_tem_cache boolean := false;
  v_sujo boolean;
  v_dicionarios json;
  v_total integer;
  v_gerado_em timestamptz := now();
begin
  if not (private.pode_recurso('aprovados',1)) then raise exception 'Sem permissão para este recurso' using errcode='42501'; end if;
  if private.papel_recurso('aprovados') = '' then
    raise exception 'Perfil sem acesso ao sistema';
  end if;

  -- Sem área: a resposta de antes (formato 1), para o front publicado até o deploy.
  if p_area is null then
    -- Dados da lista vão uma vez por lista (≈110), não repetidos em cada candidato.
    select coalesce(json_object_agg(l.id, json_build_array(
             l.edital_id, m.edital, m.unidade, l.ativo, l.arquivo_nome, l.importado_em
           )), '{}'::json)
      into v_listas
    from public."TB_LISTA_APROVADO" l
    join public."TB_MONITORAMENTO_INDIGENA" m on m.id::text = l.edital_id
    where l.vigente is true
      and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
      and m."CO_AREA" = any ((select private."FC_AREAS_USUARIO"())::text[])
        and ((select private."FC_EDITAIS_VISIVEIS"()) is null or m.id = any ((select private."FC_EDITAIS_VISIVEIS"())::uuid[]));

    select coalesce(json_agg(
             case when c.alterado_judicialmente then json_build_array(
               c.id, l.id, c.cargo, c.classificacao, c.nota, c.nome, c.modalidade,
               c.status, c.processo_sei, c.matricula, c.sub_judice, c.codigo_vaga,
               true, c.nota_original, c.modalidade_original, c.classificacao_original
             ) else json_build_array(
               c.id, l.id, c.cargo, c.classificacao, c.nota, c.nome, c.modalidade,
               c.status, c.processo_sei, c.matricula, c.sub_judice, c.codigo_vaga
             ) end
           order by m.edital, c.cargo, c.classificacao nulls last, c.nome), '[]'::json)
      into v_linhas
    from public."TB_LISTA_APROVADO" l
    join public."TB_MONITORAMENTO_INDIGENA" m on m.id::text = l.edital_id
    join public."TB_CANDIDATO_APROVADO" c on c.lista_id = l.id
    where l.vigente is true
      and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
      and m."CO_AREA" = any ((select private."FC_AREAS_USUARIO"())::text[])
        and ((select private."FC_EDITAIS_VISIVEIS"()) is null or m.id = any ((select private."FC_EDITAIS_VISIVEIS"())::uuid[]))
      and c.removido_em is null;

    return json_build_object(
      'colunas_da_lista', json_build_array(
        'edital_id', 'edital', 'unidade', 'lista_ativa', 'arquivo_nome', 'importado_em'
      ),
      'listas', v_listas,
      'colunas', json_build_array(
        'candidato_id', 'lista_id', 'cargo', 'classificacao', 'nota', 'nome',
        'modalidade', 'status', 'processo_sei', 'matricula', 'sub_judice',
        'codigo_vaga', 'alterado_judicialmente', 'nota_original',
        'modalidade_original', 'classificacao_original'
      ),
      'linhas', v_linhas,
      'total', json_array_length(v_linhas)
    );
  end if;

  -- Área válida e do usuário: 22023/42501 antes de qualquer leitura.
  v_area := lower(btrim(p_area));
  if not exists (select 1 from public."TB_AREA" a where a."CO_AREA" = v_area) then
    raise exception 'Área inválida: %', p_area using errcode = '22023';
  end if;
  if not (v_area = any ((select private."FC_AREAS_USUARIO"())::text[])) then
    raise exception 'Sem permissão para a lista de aprovados desta área' using errcode = '42501';
  end if;

  v_visiveis := private."FC_EDITAIS_VISIVEIS"();
  select * into v_cache from private."TA_CANDIDATO_APROVADO_AREA" c where c."CO_AREA" = v_area;
  v_tem_cache := found;
  v_sujo := private."FC_CACHE_DESATUALIZADO"('APROVADOS', v_area);

  -- Sem pacote nenhum (a 1ª vez da área), quem vê a área inteira monta e grava. Com o
  -- pacote vencido, não grava (20261203120000): a remontagem com gravação levava até 3,5 s
  -- na mão de quem abria a lista (Projetos, 03/12/2026), e quase toda abertura vinha depois
  -- de uma mudança. Monta na hora abaixo (como quem tem recorte) e a rodada agendada
  -- remonta o pacote; quem já recebeu essa versão recebe "inalterado" sem montar.
  if v_visiveis is null and not v_tem_cache
     and pg_try_advisory_xact_lock(hashtext('aprovados_area:' || v_area)::bigint) then
    perform public.atualizar_cache_aprovados(v_area);
    select * into v_cache from private."TA_CANDIDATO_APROVADO_AREA" c where c."CO_AREA" = v_area;
    v_tem_cache := found;
    v_sujo := private."FC_CACHE_DESATUALIZADO"('APROVADOS', v_area);
  end if;

  -- Versão: a do pacote; com mudança pendente, mais a contagem e a última marca
  -- (a cópia do navegador não vale); com recorte por coordenação, mais o recorte.
  v_versao := coalesce(v_cache."DS_VERSAO_DADOS", '0')
    || case when v_sujo then
         '+' || (select count(*)::text || '.' || max(t."CO_ALTERACAO_CACHE")::text
                   from private."TL_ALTERACAO_CACHE" t
                  where t."TP_CACHE" = 'APROVADOS' and t."CO_AREA" = v_area)
       else '' end
    || case when v_visiveis is null then ''
            else ':' || md5(array(select x from unnest(v_visiveis) x order by x)::text) end;

  if p_versao is not null and p_versao = v_versao then
    return json_build_object('formato', 2, 'area', v_area, 'versao', v_versao, 'inalterado', true);
  end if;

  if v_visiveis is null and v_tem_cache and not v_sujo then
    v_listas := v_cache."DS_LISTAS";
    v_dicionarios := v_cache."DS_DICIONARIOS";
    v_linhas := v_cache."DS_LINHAS";
    v_total := v_cache."QT_CANDIDATOS";
    v_gerado_em := v_cache."DT_GERACAO";
  else
    -- Com recorte, ou pacote ainda sem a mudança de agora: montada na hora.
    v_tem_cache := false;
    select m.p_listas, m.p_dicionarios, m.p_linhas, m.p_total
      into v_listas, v_dicionarios, v_linhas, v_total
      from private."FC_MONTAR_APROVADOS_AREA"(v_area, v_visiveis) m;
  end if;

  return json_build_object(
    'formato', 2,
    'area', v_area,
    'versao', v_versao,
    'inalterado', false,
    'cache', json_build_object('hit', v_tem_cache, 'gerado_em', v_gerado_em),
    'colunas_da_lista', json_build_array(
      'lista_id', 'edital_id', 'edital', 'unidade', 'lista_ativa', 'arquivo_nome', 'importado_em'
    ),
    'listas', v_listas,
    'colunas', json_build_array(
      'candidato_id', 'lista_id', 'cargo', 'classificacao', 'nota', 'nome',
      'modalidade', 'status', 'processo_sei', 'matricula', 'sub_judice',
      'codigo_vaga', 'alterado_judicialmente', 'nota_original',
      'modalidade_original', 'classificacao_original', 'codigo_candidato'
    ),
    'dicionarios', v_dicionarios,
    'linhas', v_linhas,
    'total', v_total
  );
end;
$$;

COMMENT ON FUNCTION public.listar_candidatos_aprovados_compacto(p_area text, p_versao text) IS 'Candidatos vigentes das listas de aprovados numa chamada só. Com p_area: só a área (formato 2: dicionários + índices, pacote pronto para quem vê a área inteira, versão para a cópia do navegador; p_versao igual = inalterado). Sem p_area: formato 1, todas as áreas do usuário. Mesma permissão e recortes de listar_candidatos_aprovados. Código do candidato: 20261217120000.';

create or replace function private."FC_TG_CACHE_CANDIDATO_APROVADO"() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_listas uuid[];
begin
  -- No UPDATE, só as linhas em que muda uma coluna que FC_MONTAR_APROVADOS_AREA lê
  -- (20261103171500): a data da convocação, quem atualizou etc. não vencem o pacote.
  if tg_op = 'INSERT' then
    select array_agg(distinct n.lista_id) into v_listas from novas n;
  elsif tg_op = 'DELETE' then
    select array_agg(distinct o.lista_id) into v_listas from antigas o;
  else
    select array_agg(distinct u.lista) into v_listas
      from novas n
      full join antigas o on o.id = n.id
     cross join lateral unnest(array[n.lista_id, o.lista_id]) as u(lista)
     where u.lista is not null
       and (n.id is null or o.id is null
            or (n.lista_id, n.cargo, n.classificacao, n.nota, n.nome, n.modalidade, n.status,
                n.processo_sei, n.matricula, n.sub_judice, n.codigo_vaga, n.alterado_judicialmente,
                n.nota_original, n.modalidade_original, n.classificacao_original, n.removido_em,
                n."CO_CANDIDATO_EMPREGARE")
               is distinct from
               (o.lista_id, o.cargo, o.classificacao, o.nota, o.nome, o.modalidade, o.status,
                o.processo_sei, o.matricula, o.sub_judice, o.codigo_vaga, o.alterado_judicialmente,
                o.nota_original, o.modalidade_original, o.classificacao_original, o.removido_em,
                o."CO_CANDIDATO_EMPREGARE"));
  end if;
  if v_listas is null then
    return null;
  end if;
  perform private."FC_MARCAR_CACHE"(
    array['APROVADOS'],
    array(select m."CO_AREA"
            from public."TB_LISTA_APROVADO" l
            join public."TB_MONITORAMENTO_INDIGENA" m on m.id::text = l.edital_id
           where l.id = any (v_listas)),
    tg_table_name);
  return null;
end;
$$;

COMMENT ON FUNCTION private."FC_TG_CACHE_CANDIDATO_APROVADO"() IS 'Gatilho por comando de TB_CANDIDATO_APROVADO: marca APROVADOS da área da lista. Desde 20261103171500, no UPDATE só quando muda uma coluna que FC_MONTAR_APROVADOS_AREA lê. Código do candidato: 20261217120000.';

-- 2. As conferências ---------------------------------------------------------------------------
do $$
begin
  if (select count(*) from public."TB_CANDIDATO_APROVADO") <> (select qt from ensaio_antes)
     or exists (select 1 from public."TB_CANDIDATO_APROVADO" where "CO_CANDIDATO_EMPREGARE" is not null) then
    raise exception 'A migration mexeu em linhas da lista.';
  end if;
  if (select count(*) from ensaio_acl) <> 10
     or exists (select 1 from ensaio_acl e left join pg_proc p on p.oid = e.oid
                 where p.oid is null or p.proacl::text is distinct from e.acl
                    or p.prosecdef is distinct from e.definer or p.proconfig::text is distinct from e.config) then
    raise exception 'Privilégio, SECURITY DEFINER ou configuração de função mudou.';
  end if;
  if private."FC_CODIGO_DO_CANDIDATO"(' 123.0 ') is distinct from '123' or private."FC_CODIGO_DO_CANDIDATO"('AB-1') is distinct from 'AB-1'
     or private."FC_CODIGO_DO_CANDIDATO"('') is not null or private."FC_CODIGO_DO_CANDIDATO"('000.000.000-00') is not null then
    raise exception 'A limpeza do código não está como o esperado.';
  end if;
end;
$$;

select 'ensaio ok' as resultado, (select qt from ensaio_antes) as linhas_da_lista;

rollback;
