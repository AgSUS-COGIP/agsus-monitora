--
-- BANCO NOVO, PARTE 1: o que precisa existir antes da estrutura.
--
-- Montado por `npm run db:banco-novo` em supabase/banco-novo/estrutura-completa.sql.
-- Só para um Supabase VAZIO (docs/biblioteca/ambiente-da-agsus.md). Nunca na produção.
--
do $$
begin
  if to_regclass('public."TB_MONITORAMENTO_INDIGENA"') is not null then
    raise exception 'Este banco já tem o Yeendé: a estrutura só se aplica em banco vazio.';
  end if;
end;
$$;

-- Extensões: as que o servidor tiver. Sem pg_cron não há tarefas agendadas; sem pg_net e
-- Vault o banco não chama os robôs. As telas abrem sem as três.
do $$
declare
  v_extensao text;
begin
  foreach v_extensao in array array['pg_cron', 'pg_net', 'supabase_vault'] loop
    if exists (select 1 from pg_catalog.pg_available_extensions where name = v_extensao) then
      begin
        execute format('create extension if not exists %I', v_extensao);
      exception when others then
        raise notice 'Extensão % não instalada: %', v_extensao, sqlerrm;
      end;
    else
      raise notice 'Extensão % ausente neste servidor.', v_extensao;
    end if;
  end loop;
end;
$$;

-- Um Supabase novo dá a anon, authenticated e service_role TODO objeto criado em public. Em
-- produção cada permissão é dada à mão, e o retrato só traz as dadas: sem tirar o padrão
-- antes, função restrita nasceria aberta a quem não entrou no sistema.
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;

