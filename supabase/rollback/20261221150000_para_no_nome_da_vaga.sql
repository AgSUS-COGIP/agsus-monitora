/*
  ROLLBACK de supabase/migrations/20261221150000_para_no_nome_da_vaga.sql

  Volta FC_TOKENS_VAGA e o comentário ao que eram (copiados de supabase/esquema-atual.sql). Volte
  junto as cópias em Python e TypeScript. Nenhum dado a desfazer: os vínculos AUTOMATICO voltam na
  rodada diária seguinte.

  Depois: delete from public.migracoes_aplicadas where caminho = 'migrations/20261221150000_para_no_nome_da_vaga.sql';
*/
begin;

set local lock_timeout = '5s';

do $$
begin
  if md5((select p.prosrc from pg_proc p where p.oid = 'private."FC_TOKENS_VAGA"(text)'::regprocedure)) is distinct from '55d7ef1cb658073bc53f9a9087f2cf3f' then
    raise exception 'FC_TOKENS_VAGA não está como a migration a deixou: não há o que desfazer, ou ela mudou depois.' using errcode = '55000';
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
             translate(lower(
               regexp_replace(
                 regexp_replace(
                   regexp_replace(regexp_replace(coalesce(p_texto, ''), '\s+em\s+excel.*$', '', 'i'),
                                  '\([^)]*$', ' '),
                   '([a-záàâãäéèêëíìîïóòôõöúùûüç])(AC|AL|AM|AP|BA|CE|DF|ES|GO|MA|MG|MS|MT|PA|PB|PE|PI|PR|RJ|RN|RO|RR|RS|SC|SE|SP|TO)(?![A-Za-zÀ-ÿ0-9])',
                   '\1 \2', 'g'),
                 '\([^)]*\)', ' ', 'g')),
               'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),
             '[^a-z0-9]+', ' ', 'g'),
           ' ') t
   where t <> '' and t not in ('a', 'as', 'o', 'os', 'e', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'para');
$_$;

COMMENT ON FUNCTION private."FC_TOKENS_VAGA"(p_texto text) IS 'Palavras de um nome de cargo/lotação para comparar a vaga da análise com o quadro do edital: UF colada na cidade separada ("OtoniMG" → otoni mg), minúsculas, sem acento, sem "em Excel (questionário…", sem parêntese que não fecha, sem o que está entre parênteses e sem artigos/preposições. Cópia em python/monitora/classificacao/quadro_da_vaga.py.';

commit;
