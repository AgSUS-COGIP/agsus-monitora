/*
  ROLLBACK de supabase/migrations/20261209120000_cancelar_edital.sql

  Tira as três travas (gatilhos e funções), as RPCs do cancelamento, o predicado e a tabela
  TB_CANCELAMENTO_EDITAL. A migration não trocou função existente: não há corpo a restaurar.

  O QUE FICA (dado não se desfaz):
    - o status "Cancelado" dos editais (status e status manual excepcional), como estava antes;
    - as listas de aprovados retiradas (a do 88/2026 e as de cancelamentos feitos pela tela)
      continuam fora de circulação (vigente = false), guardadas com os candidatos. Para devolver
      uma, desfaça o cancelamento pela tela ANTES de rodar este rollback;
    - o histórico do cronograma (TH_CRONOGRAMA_MONIT_INDIG) dos cancelamentos feitos.
  O registro dos cancelamentos (quem, quando, documento, desfeitos) sai com a tabela: o rollback
  recusa rodar se houver cancelamento feito pela tela (origem SISTEMA), para não perder auditoria.

  Depois: delete from public.migracoes_aplicadas where caminho = 'migrations/20261209120000_cancelar_edital.sql';
  e volte o front antes (ele chama as RPCs novas).
*/
begin;

set local lock_timeout = '5s';

do $$
begin
  if to_regclass('public."TB_CANCELAMENTO_EDITAL"') is null then
    raise exception 'TB_CANCELAMENTO_EDITAL não existe: a migration não está aplicada.';
  end if;
  if exists (select 1 from public."TB_CANCELAMENTO_EDITAL" where "TP_ORIGEM" = 'SISTEMA') then
    raise exception 'Há cancelamento feito pela tela: exporte TB_CANCELAMENTO_EDITAL antes (auditoria) e tire esta guarda conscientemente.';
  end if;
end;
$$;

drop trigger if exists "TBA_PEDCASLISTA_CANCELADO" on public."TB_PEDIDO_CASAMENTO_LISTA";
drop trigger if exists "TBA_LISTAAPROV_CANCELADO" on public."TB_LISTA_APROVADO";
drop trigger if exists "TBA_STATUS_CANCELADO" on public."TB_MONITORAMENTO_INDIGENA";

drop function if exists public.desfazer_cancelamento_edital(uuid, text);
drop function if exists public.cancelar_edital(uuid, date, text, text);
drop function if exists public.obter_cancelamento_do_edital(uuid);
drop function if exists private."FC_TG_PEDIDO_DE_EDITAL_CANCELADO"();
drop function if exists private."FC_TG_LISTA_DE_EDITAL_CANCELADO"();
drop function if exists private."FC_TG_STATUS_CANCELADO"();
drop function if exists private."FC_EDITAL_CANCELADO"(uuid);

drop table public."TB_CANCELAMENTO_EDITAL";

commit;
