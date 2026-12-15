/*
  ROLLBACK de supabase/migrations/20261214160000_salvar_documentos_da_lista_de_aprovados.sql

  Tira public.obter_documento_aprovados, public.salvar_documento_aprovados e as auxiliares
  private."FC_EXIGIR_DOCUMENTO_APROVADOS" e private."FC_DOCUMENTO_APROVADOS_JSON".

  As versões da regra de classificação gravadas pelo "Salvar no edital" ficam: são versões
  válidas (DS_MOTIVO 'Documento da lista de aprovados (SEI)' ou '... de convocados (SEI)'), e as
  chaves APROVADOS e CONVOCADOS de documento.modelos e documento.colunas não atrapalham a
  Classificação.

  Depois: delete from public.migracoes_aplicadas where caminho = 'migrations/20261214160000_salvar_documentos_da_lista_de_aprovados.sql';
  e volte o front antes (ele chama as RPCs novas).
*/
begin;

set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('public.salvar_documento_aprovados(uuid,text,jsonb,jsonb,jsonb,integer)') is null then
    raise exception 'salvar_documento_aprovados não existe: a migration não está aplicada.';
  end if;
end;
$$;

drop function public.salvar_documento_aprovados(uuid, text, jsonb, jsonb, jsonb, integer);
drop function public.obter_documento_aprovados(uuid);
drop function private."FC_DOCUMENTO_APROVADOS_JSON"(uuid);
drop function private."FC_EXIGIR_DOCUMENTO_APROVADOS"(uuid, integer);

commit;
