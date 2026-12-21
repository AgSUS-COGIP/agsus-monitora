-- ENSAIO de supabase/migrations/20261221150000_para_no_nome_da_vaga.sql: roda o corpo e desfaz (rollback).
-- Mede o efeito na rodada diária dos vínculos: para cada vínculo AUTOMATICO, a resposta de
-- FC_CANDIDATAS_DO_QUADRO (situação e linha) antes e depois. Só contagens por edital, sem nomes.
begin;

set local statement_timeout = '120s';

create temporary table ensaio_acl on commit drop as
select p.proacl::text as acl, p.provolatile as volatil, p.proconfig::text as config
  from pg_proc p where p.oid = 'private."FC_TOKENS_VAGA"(text)'::regprocedure;

create temporary table ensaio_antes on commit drop as
select v."CO_VAGA_QUADRO_EDITAL" as id, v."CO_MONITORAMENTO" as edital, v."TP_VINCULO" as gravado,
       private."FC_CANDIDATAS_DO_QUADRO"(v."CO_MONITORAMENTO", v."NO_VAGA") as r
  from public."TA_VAGA_QUADRO_EDITAL" v
 where v."TP_ORIGEM" = 'AUTOMATICO';

-- 1. O corpo da migration (sem o begin/commit dela) --------------------------------------------
set local lock_timeout = '5s';

do $$
begin
  if md5((select p.prosrc from pg_proc p where p.oid = 'private."FC_TOKENS_VAGA"(text)'::regprocedure)) is distinct from 'ad1e76868509405c8baa1a50458aeb5b' then
    raise exception 'FC_TOKENS_VAGA mudou desde o retrato do banco: refaça a migration sobre o corpo atual.' using errcode = '55000';
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION private."FC_TOKENS_VAGA"(p_texto text) RETURNS text[]
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select coalesce(array_agg(distinct t), '{}')
    from regexp_split_to_table(
           regexp_replace(
             translate(regexp_replace(lower(
               regexp_replace(
                 regexp_replace(
                   regexp_replace(regexp_replace(coalesce(p_texto, ''), '\s+em\s+excel.*$', '', 'i'),
                                  '\([^)]*$', ' '),
                   '([a-záàâãäéèêëíìîïóòôõöúùûüç])(AC|AL|AM|AP|BA|CE|DF|ES|GO|MA|MG|MS|MT|PA|PB|PE|PI|PR|RJ|RN|RO|RR|RS|SC|SE|SP|TO)(?![A-Za-zÀ-ÿ0-9])',
                   '\1 \2', 'g'),
                 '\([^)]*\)', ' ', 'g')),
               -- "Pará" (o estado) vira a sigla "pa" antes de perder o acento: sem acento, seria a
               -- preposição "para", que é descartada.
               '(^|[^a-z0-9áàâãäéèêëíìîïóòôõöúùûüç])pará(?=[^a-z0-9áàâãäéèêëíìîïóòôõöúùûüç]|$)', '\1pa', 'g'),
               'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),
             '[^a-z0-9]+', ' ', 'g'),
           ' ') t
   where t <> '' and t not in ('a', 'as', 'o', 'os', 'e', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'para');
$_$;

COMMENT ON FUNCTION private."FC_TOKENS_VAGA"(p_texto text) IS 'Palavras de um nome de cargo/lotação para comparar a vaga da análise com o quadro do edital: UF colada na cidade separada ("OtoniMG" → otoni mg), minúsculas, "Pará" (o estado) como a sigla "pa", sem acento, sem "em Excel (questionário…", sem parêntese que não fecha, sem o que está entre parênteses e sem artigos/preposições. Cópias em python/monitora/classificacao/quadro_da_vaga.py e src/lib/editais/quadro-da-vaga-pelo-nome.ts. 20261221150000.';

-- 2. O que mudaria (avisos; só contagens e números de edital) ---------------------------------
create temporary table ensaio_depois on commit drop as
select a.id, a.edital, a.r as antes, private."FC_CANDIDATAS_DO_QUADRO"(a.edital, v."NO_VAGA") as depois
  from ensaio_antes a join public."TA_VAGA_QUADRO_EDITAL" v on v."CO_VAGA_QUADRO_EDITAL" = a.id;

do $$
declare
  v_md5 text;
  v_iguais boolean;
  v_linha record;
begin
  select md5(p.prosrc),
         (p.proacl::text, p.provolatile, p.proconfig::text) is not distinct from (select (a.acl, a.volatil, a.config) from ensaio_acl a)
    into v_md5, v_iguais
    from pg_proc p where p.oid = 'private."FC_TOKENS_VAGA"(text)'::regprocedure;
  raise notice 'md5 depois: % (esperado 55d7ef1cb658073bc53f9a9087f2cf3f); privilégios iguais: %', v_md5, v_iguais;
  raise notice 'vínculos AUTOMATICO: %, dos quais mudam: %',
    (select count(*) from ensaio_depois),
    (select count(*) from ensaio_depois
      where (antes->>'situacao', antes->>'quadro') is distinct from (depois->>'situacao', depois->>'quadro'));
  for v_linha in
    select m.edital, (d.antes->>'situacao') || ' → ' || (d.depois->>'situacao') as mudanca,
           ((d.antes->>'quadro') is not null and (d.depois->>'quadro') is not null) as troca_de_linha, count(*) as n
      from ensaio_depois d join public."TB_MONITORAMENTO_INDIGENA" m on m.id = d.edital
     where (d.antes->>'situacao', d.antes->>'quadro') is distinct from (d.depois->>'situacao', d.depois->>'quadro')
     group by 1, 2, 3 order by 1, 2
  loop
    raise notice 'edital % | % | troca de linha confirmada: % | %', v_linha.edital, v_linha.mudanca, v_linha.troca_de_linha, v_linha.n;
  end loop;
end;
$$;

rollback;
