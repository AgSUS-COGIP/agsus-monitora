/*
  VAGAS POR CARGO COM VERSÃO (01/12/2026)

  POR QUE
  A Visão geral (a tela inicial) pede, a cada abertura, public.listar_vagas_por_cargo_da_visao_geral
  (os cargos das vagas reabertas). Medido no site em 01/12/2026: 1,2 a 2,0 s, a chamada mais lenta
  da tela (as outras, ~0,2 s). No banco ela custa ~0,25 s; o resto é a resposta, ~1,4 MB na Saúde
  Indígena (2.836 vagas, 2.692 linhas de quadro, 1.585 contagens da lista), mandada de novo mesmo
  quando nada mudou. As fontes dela quase não giram (poucas mudanças por dia).

  O QUE MUDA
    - public.listar_vagas_por_cargo_da_visao_geral_se_mudou(p_area, p_editais, p_versao): as mesmas
      conferências da função de sempre (sessão, recurso dashboard, área, até 1.000 editais), depois
      a marca barata (FC_MARCA_DA_LEITURA). p_versao igual à marca devolve só
      { inalterado, versao }; senão, a resposta de sempre com { versao, schema_version: 1 }. A chave
      da marca é a área, os editais pedidos (md5, em ordem, sem repetir) e o recorte de quem chama
      ('todos' ou o md5 dos editais visíveis), como na Visão geral (20261126190200).
    - private."TD_LEITURA_POR_MARCA": a leitura vagas_por_cargo_visao_geral (função raiz
      listar_vagas_por_cargo_da_visao_geral; TB_PERFIL_USUARIO só pela permissão de quem chama).
      As fontes saem do código (FC_ATUALIZAR_FONTES_DAS_LEITURAS), com os gatilhos de versão nas
      tabelas que ainda não os têm.
    - A função de sempre, o relatório da diretoria e o contrato dela não mudam.

  GUARDA: a função de sempre existe, a nova e a leitura ainda não.
  Ensaio: supabase/ensaios/20261201160000_vagas_por_cargo_com_versao.sql
  Rollback: supabase/rollback/20261201160000_vagas_por_cargo_com_versao.sql
  Teste: tests/repositorio-e-banco.test.ts (bloco consultas-lentas-no-banco)
*/

begin;

set local lock_timeout = '5s';

do $guarda$
begin
  if to_regprocedure('public.listar_vagas_por_cargo_da_visao_geral(text, uuid[])') is null then
    raise exception 'public.listar_vagas_por_cargo_da_visao_geral(text, uuid[]) não existe' using errcode = '55000';
  end if;
  if to_regprocedure('public.listar_vagas_por_cargo_da_visao_geral_se_mudou(text, uuid[], text)') is not null then
    raise exception 'A migration 20261201160000 já está aplicada' using errcode = '55000';
  end if;
  if exists (select 1 from private."TD_LEITURA_POR_MARCA" where "NO_LEITURA" = 'vagas_por_cargo_visao_geral') then
    raise exception 'A leitura vagas_por_cargo_visao_geral já está em TD_LEITURA_POR_MARCA' using errcode = '55000';
  end if;
end
$guarda$;

create function public.listar_vagas_por_cargo_da_visao_geral_se_mudou(
  p_area text, p_editais uuid[], p_versao text default null
) returns jsonb
    language plpgsql stable security definer
    set search_path to ''
    set statement_timeout to '10s'
    as $$
declare
  v_area text := lower(btrim(coalesce(p_area, '')));
  v_visiveis uuid[];
  v_marca text;
begin
  -- As conferências da função de sempre, antes de qualquer `inalterado`.
  if (select auth.uid()) is null then
    raise exception 'Sessão não localizada.' using errcode = '28000';
  end if;
  if not private.pode_recurso('dashboard') then
    raise exception 'Sem permissão para este recurso' using errcode = '42501';
  end if;
  if not (v_area = any ((select private."FC_AREAS_USUARIO"())::text[])) then
    raise exception 'Sem permissão para esta área' using errcode = '42501';
  end if;
  if cardinality(coalesce(p_editais, '{}'::uuid[])) > 1000 then
    raise exception 'Editais demais para um relatório.' using errcode = '22023';
  end if;

  v_visiveis := (select private."FC_EDITAIS_VISIVEIS"())::uuid[];
  v_marca := private."FC_MARCA_DA_LEITURA"('vagas_por_cargo_visao_geral', concat_ws('|', v_area,
    md5(array(select distinct e from unnest(coalesce(p_editais, '{}'::uuid[])) e order by e)::text),
    case when v_visiveis is null then 'todos'
         else md5(array(select x from unnest(v_visiveis) x order by x)::text) end));

  -- Sem fontes registradas (não deveria acontecer): a versão sai do próprio conteúdo.
  if v_marca is null then
    return private."FC_SE_MUDOU"(
      public.listar_vagas_por_cargo_da_visao_geral(p_area, p_editais) || jsonb_build_object('schema_version', 1),
      p_versao);
  end if;
  if p_versao = v_marca then
    return jsonb_build_object('inalterado', true, 'versao', v_marca);
  end if;
  return public.listar_vagas_por_cargo_da_visao_geral(p_area, p_editais)
    || jsonb_build_object('schema_version', 1, 'versao', v_marca);
end;
$$;

comment on function public.listar_vagas_por_cargo_da_visao_geral_se_mudou(p_area text, p_editais uuid[], p_versao text) is
  'listar_vagas_por_cargo_da_visao_geral com versão (20261201160000): as mesmas conferências, depois a marca barata da leitura vagas_por_cargo_visao_geral (área, editais pedidos e recorte de quem chama); p_versao igual devolve só { inalterado, versao }, senão a resposta de sempre com versao e schema_version 1.';

revoke all on function public.listar_vagas_por_cargo_da_visao_geral_se_mudou(p_area text, p_editais uuid[], p_versao text) from public;
grant all on function public.listar_vagas_por_cargo_da_visao_geral_se_mudou(p_area text, p_editais uuid[], p_versao text) to authenticated;

insert into private."TD_LEITURA_POR_MARCA" ("NO_LEITURA", "DS_FUNCOES", "DS_LEITURA", "DS_FONTES_PELA_PESSOA")
values ('vagas_por_cargo_visao_geral', array['listar_vagas_por_cargo_da_visao_geral'],
        'Cargos das vagas reabertas da Visão geral (listar_vagas_por_cargo_da_visao_geral_se_mudou).',
        array['public.TB_PERFIL_USUARIO']);

-- As fontes da leitura nova e os gatilhos de versão onde ainda faltam (idempotente para as outras).
select private."FC_ATUALIZAR_FONTES_DAS_LEITURAS"(true);

do $confere$
declare
  v_fontes text[] := array(select "NO_FONTE" from private."TD_FONTE_DA_LEITURA"
                            where "NO_LEITURA" = 'vagas_por_cargo_visao_geral' order by 1);
  v_falta text;
begin
  foreach v_falta in array array['public.TB_SELECAO_VAGA', 'public.TB_QUADRO_VAGA_EDITAL',
                                 'public.TD_CARGO', 'public.TD_CARGO_APELIDO',
                                 'public.TB_LISTA_APROVADO', 'public.TB_CANDIDATO_APROVADO'] loop
    if not (v_falta = any (v_fontes)) then
      raise exception 'A leitura vagas_por_cargo_visao_geral ficou sem a fonte % (fontes: %)', v_falta, v_fontes;
    end if;
    if not exists (select 1 from pg_catalog.pg_trigger t
                    where t.tgrelid = to_regclass(format('%I.%I', split_part(v_falta, '.', 1), split_part(v_falta, '.', 2)))
                      and t.tgname = 'TG_VERSAO_FONTE_INS') then
      raise exception 'A fonte % ficou sem o gatilho de versão', v_falta;
    end if;
  end loop;
  if 'public.TB_PERFIL_USUARIO' = any (v_fontes) then
    raise exception 'TB_PERFIL_USUARIO virou fonte da leitura (o perfil dos outros mudaria a marca)';
  end if;
end
$confere$;

commit;
