/*
  ENSAIO de supabase/migrations/20261202180000_relatorio_por_cargo_sem_tokenizar_o_quadro_a_cada_vaga.sql: a guarda; o retrato de antes (a linha do quadro de todo
  par edital × nome de vaga da Seleção nos editais com quadro, e o relatório "editais por cargo"
  das três áreas); a mudança; a conferência (as mesmas linhas do quadro e as mesmas linhas do
  relatório, como conjunto) e o plano do relatório novo na Saúde Indígena (eram 26,3 s).
  Termina em rollback. Leva alguns minutos (o retrato de antes refaz o cálculo de hoje). Sem
  dado pessoal.
*/

begin;

set local lock_timeout = '5s';
set local statement_timeout = '15min';

do $guarda$
begin
  if md5(replace((select prosrc from pg_proc where oid = to_regprocedure('private."FC_QUADRO_DA_VAGA"(uuid, text)')), E'\r', ''))
       is distinct from '3e99e62185118b7378fde0c9ec0166ff' then
    raise exception 'FC_QUADRO_DA_VAGA mudou desde 02/12/2026: refaça a migration a partir do banco' using errcode = '55000';
  end if;
  if md5(replace((select prosrc from pg_proc where oid = to_regprocedure('private."FC_LINHAS_POR_CARGO_DO_PAINEL"(text)')), E'\r', ''))
       is distinct from '31311e61be894b561517e2f760a33a34' then
    raise exception 'FC_LINHAS_POR_CARGO_DO_PAINEL mudou desde 02/12/2026: refaça a migration a partir do banco' using errcode = '55000';
  end if;
  if to_regprocedure('private."FC_QUADRO_DAS_VAGAS"(uuid[], text[])') is not null then
    raise exception 'FC_QUADRO_DAS_VAGAS já existe: a migration já foi aplicada' using errcode = '55000';
  end if;
end
$guarda$;

create temp table quadro_antes on commit drop as
  select x.edital, x.nome, private."FC_QUADRO_DA_VAGA"(x.edital, x.nome) as quadro
    from (select distinct s."CO_MONITORAMENTO" as edital, n.nome
            from public."TB_SELECAO_VAGA" s
            cross join lateral (values (s."NO_CARGO"), (s."DS_VAGA_PLANILHA")) n(nome)
           where s."ST_REGISTRO_ATIVO" = 'S' and s."CO_MONITORAMENTO" is not null and n.nome is not null
             and exists (select 1 from public."TB_QUADRO_VAGA_EDITAL" q
                          where q."CO_MONITORAMENTO" = s."CO_MONITORAMENTO" and q."ST_REGISTRO_ATIVO" = 'S')) x;

create temp table relatorio_antes on commit drop as
  select a."CO_AREA" as area, private."FC_LINHAS_POR_CARGO_DO_PAINEL"(a."CO_AREA") as r
    from public."TB_AREA" a;

create function private."FC_QUADRO_DAS_VAGAS"(p_editais uuid[], p_nomes text[])
 RETURNS TABLE(edital uuid, nome text, quadro uuid)
 LANGUAGE sql STABLE
 SET search_path TO ''
AS $_$
  -- A linha do quadro de vagas de cada par (p_editais[i], p_nomes[i]), de uma vez: as linhas do
  -- quadro de cada edital são tokenizadas uma vez só (20261202180000). A regra é a que era de
  -- FC_QUADRO_DA_VAGA: das linhas ativas do quadro do edital, as de cargo inteiro contido no nome
  -- da vaga; fica o cargo mais específico (mais tokens); havendo lotação no nome, a da lotação mais
  -- específica; vale a linha quando é uma só (com lotação), ou quando sem lotação sobra uma linha só
  -- e o resto do nome não contradiz a lotação dela. Sem correspondência única: nula.
  with pares as (
    select distinct x.edital, x.nome from unnest(p_editais, p_nomes) as x(edital, nome)
  ),
  nomes as materialized (
    select p.edital, p.nome, private."FC_TOKENS_VAGA"(p.nome) as t from pares p
  ),
  q as materialized (
    select c."CO_MONITORAMENTO" as edital, c."CO_QUADRO_VAGA" as id,
           private."FC_TOKENS_VAGA"(c."NO_CARGO") as tc, private."FC_TOKENS_VAGA"(c."NO_LOTACAO") as tl
      from public."TB_QUADRO_VAGA_EDITAL" c
     where c."CO_MONITORAMENTO" in (select p.edital from pares p) and c."ST_REGISTRO_ATIVO" = 'S'
  ),
  -- Cargo inteiro contido no nome da vaga.
  cargo as (
    select n.edital, n.nome, q.id, cardinality(q.tc) as nc, cardinality(q.tl) as nl,
           cardinality(q.tl) > 0 and q.tl <@ n.t as lotacao,
           -- O que sobra do nome além do cargo ("polo base bauru") não pode contradizer a lotação da linha.
           cardinality(q.tl) = 0 or array(
             select t from unnest(n.t) t
              where not t = any (q.tc) and t !~ '^\d+$' and t not in ('vaga', 'vagas', 'cadastro', 'reserva', 'cr')
           ) <@ q.tl as compativel
      from nomes n
      join q on q.edital = n.edital
     where cardinality(q.tc) > 0 and q.tc <@ n.t
  ),
  -- O cargo mais específico de cada par; e, entre essas linhas, a maior lotação contida no nome.
  melhor as (
    select c.*, max(c.nl) filter (where c.lotacao) over (partition by c.edital, c.nome) as max_nl
      from (select c.*, max(c.nc) over (partition by c.edital, c.nome) as max_nc from cargo c) c
     where c.nc = c.max_nc
  ),
  por_par as (
    select m.edital, m.nome,
           count(*) as n_melhor,
           count(*) filter (where m.lotacao and m.nl = m.max_nl) as n_lotacao,
           min(m.id::text) filter (where m.lotacao and m.nl = m.max_nl) as id_lotacao,
           min(m.id::text) as id_melhor,
           bool_and(m.compativel) as compativel
      from melhor m
     group by m.edital, m.nome
  )
  select n.edital, n.nome,
         case when x.n_lotacao = 1 then x.id_lotacao::uuid
              when x.n_lotacao = 0 and x.n_melhor = 1 and x.compativel then x.id_melhor::uuid
         end
    from nomes n
    left join por_par x on x.edital = n.edital and x.nome is not distinct from n.nome;
$_$;


comment on function private."FC_QUADRO_DAS_VAGAS"(uuid[], text[]) is
  'A linha do quadro de vagas de cada par (edital, nome da vaga), de uma vez (20261202180000): a regra que era de FC_QUADRO_DA_VAGA (o cargo mais específico contido no nome e, havendo mais de uma linha, a lotação no nome; nula sem correspondência única), com cada linha do quadro tokenizada (FC_TOKENS_VAGA) uma vez só. FC_QUADRO_DA_VAGA a chama com um par; FC_LINHAS_POR_CARGO_DO_PAINEL, com todas as linhas do relatório.';

revoke all on function private."FC_QUADRO_DAS_VAGAS"(uuid[], text[]) from public, anon, authenticated;

create or replace function private."FC_QUADRO_DA_VAGA"(p_edital uuid, p_nome_vaga text) RETURNS uuid
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $_$
  -- A regra está em FC_QUADRO_DAS_VAGAS (20261202180000), que responde muitos pares de uma vez.
  select v.quadro from private."FC_QUADRO_DAS_VAGAS"(array[p_edital], array[p_nome_vaga]) v;
$_$;

create or replace function private."FC_LINHAS_POR_CARGO_DO_PAINEL"(p_area text) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $_$
declare
  v_editais uuid[];
  v_resultado json;
  v_aplicado jsonb;
begin
  -- Sem o recorte do usuário: o cálculo vale para a área inteira; o recorte é aplicado na leitura.
  v_editais := null;

  v_resultado := (
    with ed as (
      select m.id, m.edital, m.unidade, m.inscritos
        from public."TB_MONITORAMENTO_INDIGENA" m
       where m."CO_AREA" = p_area and m.ativo
         and not private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
         and (v_editais is null or m.id = any (v_editais))
    ),
    -- As vagas da Seleção (aba Resultado da Auditoria).
    sel as (
      select s."CO_SELECAO_VAGA" as id, s."CO_MONITORAMENTO" as edital_id,
             s."CO_VAGA" as vaga, s."NO_CARGO" as cargo, s."NO_UNIDADE" as unidade,
             s."QT_INSCRITO" as inscritos,
             -- A 2ª vaga de mesmo código (chave com #2…) não recebe de novo os mesmos aprovados.
             s."DS_CHAVE_ORIGEM" !~ '#[0-9]+$' as recebe_aprovados,
             btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(s."DS_VAGA_PLANILHA"), '[^a-z0-9]+', ' ', 'g')) as vaga_nome
        from public."TB_SELECAO_VAGA" s
        join ed on ed.id = s."CO_MONITORAMENTO"
       where s."ST_REGISTRO_ATIVO" = 'S'
    ),
    listas as (
      select l.id, ed.id as edital_id
        from ed
        join public."TB_LISTA_APROVADO" l on l.edital_id = ed.id::text and l.vigente is true and l.ativo
    ),
    -- Os aprovados de cada vaga da lista (o "id da vaga" da planilha importada).
    ap as (
      select l.edital_id, c.codigo_vaga, min(c.cargo) as cargo, count(*)::integer as total,
             regexp_replace(coalesce(c.codigo_vaga, ''), '[^0-9]', '', 'g') as vaga_num,
             btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(c.codigo_vaga), '[^a-z0-9]+', ' ', 'g')) as vaga_nome
        from listas l
        join public."TB_CANDIDATO_APROVADO" c on c.lista_id = l.id and c.removido_em is null
       group by l.edital_id, c.codigo_vaga
    ),
    -- Cada vaga da lista casada com a da Seleção (as regras de get_selecao_da_area).
    par as (
      select s.id as sel_id, a.edital_id, a.codigo_vaga, a.cargo, a.total
        from sel s
        join ap a on a.edital_id = s.edital_id
       where s.recebe_aprovados
         and ((s.vaga is not null and a.vaga_num = s.vaga)
           or (s.vaga is null and a.vaga_nome <> '' and a.vaga_nome = s.vaga_nome))
    ),
    linhas as (
      select s.edital_id, ed.edital, ed.unidade as unidade_do_edital,
             coalesce(nullif(btrim(s.unidade), ''), ed.unidade) as unidade,
             s.vaga as codigo_vaga,
             case when s.cargo ~ '^[0-9]+$' then coalesce(
                    (select min(p.cargo) from par p where p.sel_id = s.id),
                    (select min(e."NO_CARGO") from public."TB_ENTREVISTA" e
                      where e."CO_AREA" = p_area and e."CO_VAGA" = s.vaga),
                    s.cargo)
                  else s.cargo end as cargo,
             s.inscritos,
             case when exists (select 1 from listas l where l.edital_id = s.edital_id)
                  then coalesce((select sum(p.total) from par p where p.sel_id = s.id), 0)::integer
             end as aprovados
        from sel s
        join ed on ed.id = s.edital_id
      union all
      -- Vaga da lista que a Seleção não tem: os aprovados não somem do relatório.
      select ed.id, ed.edital, ed.unidade, ed.unidade, a.codigo_vaga, a.cargo, null::integer, a.total
        from ap a
        join ed on ed.id = a.edital_id
       where not exists (select 1 from par p
                          where p.edital_id = a.edital_id and p.codigo_vaga is not distinct from a.codigo_vaga)
      union all
      -- Edital sem vaga na Seleção: uma linha com os inscritos do próprio edital (outra fonte do
      -- funil, como a Avaliação documental), para todo edital do Resumo aparecer aqui.
      select ed.id, ed.edital, ed.unidade, ed.unidade, null, null, ed.inscritos, null::integer
        from ed
       where not exists (select 1 from sel s where s.edital_id = ed.id)
    ),
    /*
      Vagas imediatas, na ordem da Classificação (src/lib/classificacao/vagas.ts):
        1. a linha do quadro de vagas do edital (Anexo II) ligada pelo nome da vaga
           (FC_QUADRO_DA_VAGA, a ligação da Classificação), só nos editais que têm quadro;
        2. sem ela, a configuração da convocação: a vaga (TB_VAGA_IMEDIATA) ou o padrão do edital;
        3. sem ela, o local das vagas lido do edital (TB_LOCAL_VAGA_EDITAL), quando um só casa com o cargo;
        4. por último, o número no título da vaga: "2 vagas (1 AC + …)" = 2; "Cadastro Reserva" = 0.
      A ligação pelo código da vaga na Empregare (FC_QUADRO_DA_VAGA_EMPREGARE) fica de fora: na
      Saúde indígena custou ~10 s a mais por cálculo para 36 linhas (medido em 16/11/2026).
      "materialized": a ligação roda uma vez por linha (dentro do WHERE, rodaria por linha do quadro).
    */
    /*
      A linha do quadro de todas as linhas de uma vez (20261202180000): FC_QUADRO_DA_VAGA, uma vez
      por linha, tokenizava todas as linhas do quadro do edital a cada chamada (vagas × linhas do
      quadro: 181.910 vezes na Saúde Indígena, 26 s de 46 s do cálculo de hora em hora).
      FC_QUADRO_DAS_VAGAS tokeniza cada linha do quadro uma vez, com a mesma regra. Edital sem
      quadro e linha sem cargo: sem ligação, como antes.
    */
    ligacao as materialized (
      select v.edital, v.nome, v.quadro
        from (select array_agg(l.edital_id) as editais, array_agg(l.cargo) as nomes
                from linhas l where l.cargo is not null) a,
             lateral private."FC_QUADRO_DAS_VAGAS"(a.editais, a.nomes) v
    ),
    com_texto as materialized (
      select l.*,
             btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(l.cargo), '[^a-z0-9]+', ' ', 'g')) as cargo_busca,
             g.quadro as quadro_id
        from linhas l
        left join ligacao g on g.edital = l.edital_id and g.nome = l.cargo
    ),
    final as (
      select l.*,
             (select q."QT_VAGA_IMEDIATA"
                from public."TB_QUADRO_VAGA_EDITAL" q
               where q."CO_QUADRO_VAGA" = l.quadro_id and q."ST_REGISTRO_ATIVO" = 'S') as vagas_no_quadro,
             -- 10000 ou mais na convocação é "chamar todos", não vagas (o quadro vai até 9999).
             case when l.codigo_vaga is not null then coalesce(
               (select v."QT_VAGA_IMEDIATA"
                  from public."TB_VAGA_IMEDIATA" v
                 where v."CO_EDITAL" = l.edital_id::text and v."CO_VAGA" = l.codigo_vaga
                   and v."QT_VAGA_IMEDIATA" < 10000),
               (select c."QT_PADRAO_IMEDIATA"
                  from public."TB_CONVOCACAO_EDITAL" c
                 where c."CO_EDITAL" = l.edital_id::text
                   and c."QT_PADRAO_IMEDIATA" between 1 and 9999)) end as vagas_na_convocacao,
             case when l.cargo_busca <> '' then
               (select max(lv."QT_VAGA")
                  from public."TB_LOCAL_VAGA_EDITAL" lv
                 where lv."CO_MONITORAMENTO" = l.edital_id and lv."ST_REGISTRO_ATIVO" = 'S'
                   and lv."QT_VAGA" is not null
                   and btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(lv."NO_CARGO"), '[^a-z0-9]+', ' ', 'g')) <> ''
                   and position(' ' || btrim(regexp_replace(private."FC_TEXTO_BUSCA_RECURSO"(lv."NO_CARGO"), '[^a-z0-9]+', ' ', 'g')) || ' '
                                in ' ' || l.cargo_busca || ' ') > 0
                having count(*) = 1) end as vagas_no_local,
             (regexp_match(private."FC_TEXTO_BUSCA_RECURSO"(l.cargo), '\y(\d{1,4})\s*vagas?\y'))[1]::integer as vagas_no_titulo,
             private."FC_TEXTO_BUSCA_RECURSO"(l.cargo) ~ 'cadastro\s*(de\s*)?reserva' as so_cadastro_reserva
        from com_texto l
    )
    select json_build_object(
      'schema_version', 3,
      'area', p_area,
      'gerado_em', now(),
      'linhas', coalesce((
        select json_agg(json_build_object(
                 'edital_id', f.edital_id,
                 'edital', f.edital,
                 'unidade', f.unidade,
                 'codigo_vaga', f.codigo_vaga,
                 'cargo', f.cargo,
                 'vagas_imediatas', coalesce(f.vagas_no_quadro, f.vagas_na_convocacao, f.vagas_no_local,
                                           f.vagas_no_titulo, case when f.so_cadastro_reserva then 0 end),
                 'inscritos', f.inscritos,
                 'aprovados', f.aprovados
               ) order by f.unidade_do_edital, f.edital, f.unidade, f.codigo_vaga nulls last, f.cargo)
          from final f
      ), '[]'::json)
    )
  );

  -- A fonte escolhida na área para cada coluna editável (20261113220000).
  v_aplicado := private."FC_APLICAR_FONTES_DO_PAINEL"(p_area, 'editais-por-cargo', (v_resultado::jsonb) -> 'linhas');
  return v_aplicado;
end;
$_$;


do $confere$
declare
  v_quadro integer;
  v_pares integer;
  v_linhas integer;
  v_resto integer;
begin
  select count(*) filter (where private."FC_QUADRO_DA_VAGA"(q.edital, q.nome) is distinct from q.quadro), count(*)
    into v_quadro, v_pares
    from quadro_antes q;
  if v_quadro > 0 then
    raise exception 'FC_QUADRO_DA_VAGA mudou a resposta em % de % pares edital × nome', v_quadro, v_pares;
  end if;

  with depois as (
    select a."CO_AREA" as area, private."FC_LINHAS_POR_CARGO_DO_PAINEL"(a."CO_AREA") as r
      from public."TB_AREA" a
  ),
  la as (select x.area, l from relatorio_antes x, jsonb_array_elements(x.r -> 'linhas') l),
  ld as (select x.area, l from depois x, jsonb_array_elements(x.r -> 'linhas') l)
  select (select count(*) from ((select * from la except all select * from ld)
                                 union all
                                (select * from ld except all select * from la)) d),
         (select count(*) from relatorio_antes a join depois d using (area)
           where (a.r - 'linhas') is distinct from (d.r - 'linhas'))
    into v_linhas, v_resto;
  if v_linhas > 0 or v_resto > 0 then
    raise exception 'O relatório mudou: % linha(s) diferente(s), % área(s) com fontes ou avisos diferentes', v_linhas, v_resto;
  end if;
  raise notice 'Iguais: % pares edital × nome e o relatório das % áreas', v_pares, (select count(*) from relatorio_antes);
end
$confere$;

-- O relatório novo na Saúde Indígena (a última saída do SQL Editor).
explain (analyze) select private."FC_LINHAS_POR_CARGO_DO_PAINEL"('saude-indigena');

rollback;
