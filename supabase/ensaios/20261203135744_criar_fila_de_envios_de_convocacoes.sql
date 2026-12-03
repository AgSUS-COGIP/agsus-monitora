-- Executar com a migration carregada. Só inspeciona privilégios e não cria envios.
begin;
do $$ begin
  if has_function_privilege('anon', 'public.prever_envios_convocacao(uuid,text,uuid[],text,text)', 'execute')
    or has_function_privilege('authenticated', 'public.reivindicar_envio_convocacao()', 'execute')
    or has_function_privilege('authenticated', 'public.concluir_envio_convocacao(uuid,uuid,text)', 'execute')
    or has_table_privilege('authenticated', 'private."TL_ENVIO_CONVOCACAO"', 'select')
    or not has_function_privilege('service_role', 'public.reivindicar_envio_convocacao()', 'execute')
    or not has_function_privilege('authenticated', 'public.listar_envios_convocacao(uuid,text,integer)', 'execute')
  then
    raise exception 'Privilégios inesperados na fila de convocações.';
  end if;
end $$;
rollback;
