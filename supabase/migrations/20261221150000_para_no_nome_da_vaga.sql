/*
  "Pará" no nome da vaga e do quadro de vagas.

  private."FC_TOKENS_VAGA" tira o acento e depois descarta as palavras vazias; "Pará" virava
  "para" e sumia junto com a preposição. Vagas como "… - Regional do Pará" ficavam sem o lugar e
  davam AMBÍGUO entre as linhas do cargo (62/2025 e 84/2025), e a vaga do Cebraspe "… - PARÁ" não
  casava com a linha "… Pará/PA" (97/2025, pela cópia em TypeScript). Agora "pará" (palavra
  inteira, já em minúsculas) vira a sigla "pa" antes de perder o acento, nos dois lados da
  comparação. A preposição "para" (sem acento) continua descartada.

  Nenhum dado muda aqui: os vínculos AUTOMATICO se refazem na rodada diária
  (agsus_vinculos_do_quadro → FC_PREENCHER_VINCULOS_QUADRO); MANUAL nunca muda pela regra.
  Cópias da regra: python/monitora/classificacao/quadro_da_vaga.py e
  src/lib/editais/quadro-da-vaga-pelo-nome.ts (mesmos casos em
  tests/fixtures/quadro-da-vaga/casos-do-para.json).
  Ensaio: supabase/ensaios/20261221150000_para_no_nome_da_vaga.sql. Rollback: supabase/rollback/20261221150000_para_no_nome_da_vaga.sql.
*/
begin;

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

commit;
