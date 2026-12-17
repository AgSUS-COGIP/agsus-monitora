/*
  DOCUMENTOS DA LISTA DE APROVADOS PARA O SEI E A PUBLICAÇÃO

  Pedido da coordenação (12/2026): gerar, no padrão do documento da Classificação, a lista de
  aprovados e a lista de convocados de um edital, para os comunicados no SEI e as publicações.
  O documento é montado no navegador (Copiar para o SEI, DOCX ou PDF); antes de sair, a geração
  é registrada no banco, como as exportações da Lista de aprovados.

  O QUE MUDA
    1. public."TL_EXPORTACAO_APROVADO" aceita os novos conteúdos e formatos:
       - TP_CONTEUDO: + APROVADOS (lista de aprovados) e CONVOCADOS (lista de convocados);
       - TP_FORMATO: + DOCX e SEI (copiado para o editor do SEI). PDF já existia.
    2. public.registrar_documento_aprovados(area, edital, conteudo, formato, candidatos): confere
       sessão, Editor em Aprovados (o mesmo da carta de convocação), área do usuário, edital da
       área com lista vigente e visível, e que todos os candidatos são da lista vigente dele (não
       removidos). Na lista de aprovados, os candidatos são a lista inteira (senão, 40001: a lista
       mudou). Grava TL_EXPORTACAO_APROVADO sem dado de candidato (só o edital e o conteúdo) e
       devolve exportacao_id, emitida_em, registros e treinamento (o documento do edital de
       treinamento leva a marca "sem valor oficial").

  Dependentes: src/modulos/aprovados/documentos/estado.ts (a tela), src/lib/rpc-contrato.ts.
  Rollback: supabase/rollback/20261214120000_documentos_da_lista_de_aprovados.sql
  Ensaio: supabase/ensaios/20261214120000_documentos_da_lista_de_aprovados.sql
*/
begin;

set local lock_timeout = '5s';

-- 1. Conteúdos e formatos novos ----------------------------------------------------------------
alter table public."TL_EXPORTACAO_APROVADO"
  drop constraint if exists "CK_EXPAPROV_TPCONTEUDO",
  drop constraint if exists "CK_EXPAPROV_TPFORMATO";
alter table public."TL_EXPORTACAO_APROVADO"
  add constraint "CK_EXPAPROV_TPCONTEUDO" check (
    "TP_CONTEUDO"::text = any (array['LISTA', 'RESUMO', 'DIRETORIA', 'APROVADOS', 'CONVOCADOS'])),
  add constraint "CK_EXPAPROV_TPFORMATO" check (
    "TP_FORMATO"::text = any (array['XLSX', 'CSV', 'PDF', 'DOCX', 'SEI']));

comment on constraint "CK_EXPAPROV_TPCONTEUDO" on public."TL_EXPORTACAO_APROVADO" is
  'Conteúdos válidos: LISTA, RESUMO, DIRETORIA, APROVADOS e CONVOCADOS.';
comment on constraint "CK_EXPAPROV_TPFORMATO" on public."TL_EXPORTACAO_APROVADO" is
  'Formatos válidos: XLSX, CSV, PDF, DOCX e SEI (copiado para o editor do SEI).';
comment on column public."TL_EXPORTACAO_APROVADO"."TP_FORMATO" is
  'Formato do arquivo: XLSX, CSV, PDF, DOCX ou SEI (copiado para o editor do SEI).';
comment on column public."TL_EXPORTACAO_APROVADO"."TP_CONTEUDO" is
  'O que saiu: LISTA (nominal, aba Aprovados), RESUMO (contagem por cargo e status), DIRETORIA (relatório da diretoria), APROVADOS ou CONVOCADOS (documento para o SEI e a publicação).';

-- 2. O registro do documento -------------------------------------------------------------------
create or replace function public.registrar_documento_aprovados(
  p_area text,
  p_edital uuid,
  p_conteudo text,
  p_formato text,
  p_candidatos uuid[]
) returns json
language plpgsql
security definer
set search_path = ''
set statement_timeout = '15s'
as $$
declare
  v_area text := lower(btrim(coalesce(p_area, '')));
  v_conteudo text := upper(btrim(coalesce(p_conteudo, '')));
  v_formato text := upper(btrim(coalesce(p_formato, '')));
  v_candidatos uuid[];
  v_visiveis uuid[];
  v_lista uuid;
  v_treinamento boolean;
  v_total integer;
  v_da_lista integer;
  v_autor record;
  v_id uuid;
  v_emitida timestamptz;
begin
  if (select auth.uid()) is null then
    raise exception 'Sessão não localizada.' using errcode = '28000';
  end if;
  if not private.pode_recurso('aprovados', 2) then
    raise exception 'Sem permissão para gerar documentos da lista de aprovados.' using errcode = '42501';
  end if;
  if not exists (select 1 from public."TB_AREA" a where a."CO_AREA" = v_area) then
    raise exception 'Área inválida.' using errcode = '22023';
  end if;
  if not (v_area = any ((select private."FC_AREAS_USUARIO"())::text[])) then
    raise exception 'Sem permissão para a lista de aprovados desta área.' using errcode = '42501';
  end if;
  if v_conteudo not in ('APROVADOS', 'CONVOCADOS') then
    raise exception 'Documento inválido: APROVADOS ou CONVOCADOS.' using errcode = '22023';
  end if;
  if v_formato not in ('SEI', 'DOCX', 'PDF') then
    raise exception 'Formato inválido: SEI, DOCX ou PDF.' using errcode = '22023';
  end if;
  if p_edital is null then
    raise exception 'Informe o edital.' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct c), '{}') into v_candidatos
    from unnest(coalesce(p_candidatos, '{}'::uuid[])) c where c is not null;
  if cardinality(v_candidatos) = 0 then
    raise exception 'Nenhum candidato no documento.' using errcode = '22023';
  end if;
  if cardinality(v_candidatos) > 20000 then
    raise exception 'Candidatos demais para um documento.' using errcode = '22023';
  end if;

  -- O edital: da área, com lista vigente e visível para a coordenação.
  v_visiveis := private."FC_EDITAIS_VISIVEIS"();
  select l.id, private."FC_EH_TREINAMENTO"(m."ST_TREINAMENTO")
    into v_lista, v_treinamento
    from public."TB_MONITORAMENTO_INDIGENA" m
    join public."TB_LISTA_APROVADO" l on l.edital_id = m.id::text and l.vigente is true
   where m.id = p_edital
     and m."CO_AREA" = v_area
     and (v_visiveis is null or m.id = any (v_visiveis))
   limit 1;
  if v_lista is null then
    raise exception 'Edital fora da área, sem lista vigente ou sem permissão.' using errcode = '42501';
  end if;

  -- Os candidatos: todos da lista vigente do edital, não removidos.
  select count(*)::integer,
         count(*) filter (where c.id = any (v_candidatos))::integer
    into v_total, v_da_lista
    from public."TB_CANDIDATO_APROVADO" c
   where c.lista_id = v_lista and c.removido_em is null;
  if v_da_lista <> cardinality(v_candidatos) then
    raise exception 'Há candidato fora da lista vigente do edital. Clique em Atualizar e gere de novo.'
      using errcode = '40001';
  end if;
  if v_conteudo = 'APROVADOS' and v_da_lista <> v_total then
    raise exception 'A lista mudou desde que a tela foi carregada (% no documento, % no banco). Clique em Atualizar e gere de novo.',
      v_da_lista, v_total using errcode = '40001';
  end if;

  select * into v_autor from private.autor_da_sessao();
  insert into public."TL_EXPORTACAO_APROVADO" (
    "CO_AREA", "TP_FORMATO", "TP_CONTEUDO", "DS_FILTRO", "QT_EDITAL", "QT_RECORTE", "QT_REGISTRO",
    "CO_USUARIO", "NO_USUARIO", "DS_EMAIL_USUARIO"
  ) values (
    v_area, v_formato, v_conteudo,
    jsonb_build_object('editais', jsonb_build_array(p_edital), 'documento', v_conteudo),
    1, v_total, v_da_lista,
    (select auth.uid()), v_autor.nome, v_autor.email
  ) returning "CO_EXPORTACAO_APROVADO", "DT_EMISSAO" into v_id, v_emitida;

  return json_build_object(
    'exportacao_id', v_id, 'emitida_em', v_emitida, 'registros', v_da_lista,
    'treinamento', coalesce(v_treinamento, false));
end;
$$;

comment on function public.registrar_documento_aprovados(text, uuid, text, text, uuid[]) is
  'Registra a geração de um documento da Lista de aprovados para o SEI e a publicação (APROVADOS ou CONVOCADOS; SEI, DOCX ou PDF, montado no navegador): sessão, aprovados >= editor, área do usuário, edital da área com lista vigente e visível, candidatos todos da lista vigente (na lista de aprovados, a lista inteira; senão 40001). Grava TL_EXPORTACAO_APROVADO sem dado de candidato e devolve exportacao_id, emitida_em, registros e treinamento.';

revoke all on function public.registrar_documento_aprovados(text, uuid, text, text, uuid[]) from public, anon;
grant execute on function public.registrar_documento_aprovados(text, uuid, text, text, uuid[]) to authenticated;

commit;
