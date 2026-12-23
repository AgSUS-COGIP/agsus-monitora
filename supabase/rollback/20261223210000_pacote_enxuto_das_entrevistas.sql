-- ROLLBACK de supabase/migrations/20261223210000_pacote_enxuto_das_entrevistas.sql: tira a leitura, a coluna e a função do pacote enxuto.
-- O site que usa get_entrevistas_enxutas_se_mudou tem de voltar ANTES. Nenhum dado se perde.
begin;

set local lock_timeout = '5s';

drop function public.get_entrevistas_enxutas_se_mudou(text, text);
alter table private."TA_PAINEL_ENTREVISTA" drop column "DS_PAYLOAD_ENXUTO";
drop function private."FC_ENXUGAR_ENTREVISTAS"(json);

commit;
