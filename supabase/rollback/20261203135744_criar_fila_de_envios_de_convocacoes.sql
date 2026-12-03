-- Só desfaz a instalação antes do primeiro lote; o histórico é preservado.
begin;
lock table private."TB_LOTE_ENVIO_CONVOCACAO" in access exclusive mode;
do $$ begin
  if exists (select 1 from private."TB_LOTE_ENVIO_CONVOCACAO") then
    raise exception 'Há lotes registrados. Preserve o histórico dos envios.';
  end if;
end $$;
drop function public.concluir_envio_convocacao(uuid, uuid, text);
drop function public.reivindicar_envio_convocacao();
drop function public.listar_envios_convocacao(uuid, text, integer);
drop function public.enfileirar_envios_convocacao(uuid, uuid, text, uuid[], text, text, text);
drop function public.prever_envios_convocacao(uuid, text, uuid[], text, text);
drop function private."FC_DESTINATARIOS_ENVIO_CONVOCACAO"(uuid, text, uuid[]);
drop function private."FC_EXIGIR_ENVIO_CONVOCACAO"(uuid, text);
drop table private."TL_ENVIO_CONVOCACAO";
drop table private."TB_LOTE_ENVIO_CONVOCACAO";
drop table private."TB_CONFIG_ENVIO_CONVOCACAO";
commit;
