/*
  ROLLBACK de supabase/migrations/20261214120000_documentos_da_lista_de_aprovados.sql

  Tira public.registrar_documento_aprovados e volta as checagens de TL_EXPORTACAO_APROVADO aos
  conteúdos LISTA, RESUMO e DIRETORIA e aos formatos XLSX, CSV e PDF (e os comentários de antes).

  O registro dos documentos já gerados (TP_CONTEUDO APROVADOS ou CONVOCADOS) não cabe nas
  checagens antigas: o rollback recusa rodar se houver algum, para não apagar auditoria. Exporte
  essas linhas antes e tire a guarda conscientemente.

  Depois: delete from public.migracoes_aplicadas where caminho = 'migrations/20261214120000_documentos_da_lista_de_aprovados.sql';
  e volte o front antes (ele chama a RPC nova).
*/
begin;

set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('public.registrar_documento_aprovados(text,uuid,text,text,uuid[])') is null then
    raise exception 'registrar_documento_aprovados não existe: a migration não está aplicada.';
  end if;
  if exists (select 1 from public."TL_EXPORTACAO_APROVADO"
              where "TP_CONTEUDO" in ('APROVADOS', 'CONVOCADOS')
                 or "TP_FORMATO" in ('DOCX', 'SEI')) then
    raise exception 'Há documento registrado: exporte essas linhas de TL_EXPORTACAO_APROVADO antes (auditoria) e tire esta guarda conscientemente.';
  end if;
end;
$$;

drop function if exists public.registrar_documento_aprovados(text, uuid, text, text, uuid[]);

alter table public."TL_EXPORTACAO_APROVADO"
  drop constraint if exists "CK_EXPAPROV_TPCONTEUDO",
  drop constraint if exists "CK_EXPAPROV_TPFORMATO";
alter table public."TL_EXPORTACAO_APROVADO"
  add constraint "CK_EXPAPROV_TPCONTEUDO" check (
    "TP_CONTEUDO"::text = any (array['LISTA', 'RESUMO', 'DIRETORIA'])),
  add constraint "CK_EXPAPROV_TPFORMATO" check (
    "TP_FORMATO"::text = any (array['XLSX', 'CSV', 'PDF']));

comment on constraint "CK_EXPAPROV_TPFORMATO" on public."TL_EXPORTACAO_APROVADO" is 'Formatos válidos.';
comment on column public."TL_EXPORTACAO_APROVADO"."TP_FORMATO" is 'Formato do arquivo: XLSX, CSV ou PDF.';
comment on column public."TL_EXPORTACAO_APROVADO"."TP_CONTEUDO" is
  'O que saiu no arquivo: LISTA (nominal, aba Aprovados) ou RESUMO (contagem por cargo e status, sem dado de candidato).';

commit;
