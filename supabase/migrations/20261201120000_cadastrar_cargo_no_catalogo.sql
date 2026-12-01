/*
  CADASTRAR CARGO NO CATÁLOGO (01/12/2026)

  POR QUE
  No quadro de vagas do edital, "Acrescentar vaga" e "Editar" escolhem o cargo na lista dos
  cargos oficiais da área (public.listar_cargos, TD_CARGO). O que não está nela entra por "Outro
  cargo (fora da lista)" e fica só no quadro: o catálogo não tinha como receber um cargo novo (só
  carga por migration). Ex.: o Monitor de Água, Saneamento e Higiene da 1ª retificação do
  120/2026.

  O QUE MUDA
    - public.cadastrar_cargo(p_area text, p_nome text) RETURNS jsonb: põe o cargo no catálogo da
      área e devolve {codigo, nome, area, novo}. Quem pode: quem grava o quadro de vagas (Núcleo
      ou Calendário, editor) e vê a área (ou o administrador global). O nome fica em maiúsculas,
      com espaços únicos, de 2 a 150 caracteres; sem código SIP (CO_CARGO pela identidade), não
      sintético, ativo, com quem cadastrou.
    - Mesma grafia na área (FC_NORMALIZAR_GRAFIA_CARGO, o índice IN_TDCARGO_AREA_NOME): devolve o
      que já existe (novo = false); se ele estiver desativado, recusa (22023), porque reativar é
      decisão de quem cuida do catálogo.
    - Nenhuma tabela nova nem coluna nova.

  Ensaio: supabase/ensaios/20261201120000_cadastrar_cargo_no_catalogo.sql
  Rollback: supabase/rollback/20261201120000_cadastrar_cargo_no_catalogo.sql
  Teste: tests/repositorio-e-banco.test.ts (bloco cadastrar-cargo-no-banco)
*/

begin;

set local lock_timeout = '5s';

create or replace function public.cadastrar_cargo(p_area text, p_nome text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_area text := lower(btrim(coalesce(p_area, '')));
  v_nome text := upper(regexp_replace(btrim(coalesce(p_nome, '')), '\s+', ' ', 'g'));
  v_grafia text := private."FC_NORMALIZAR_GRAFIA_CARGO"(p_nome);
  v_uid uuid := (select auth.uid());
  v_codigo integer;
  v_existente record;
begin
  if v_uid is null then
    raise exception 'Sessão não localizada.' using errcode = '28000';
  end if;
  if not (private.pode_recurso('nucleo', 2) or private.pode_recurso('calendario', 2)) then
    raise exception 'Sem permissão para este recurso' using errcode = '42501';
  end if;
  if not exists (select 1 from public."TB_AREA" a where a."CO_AREA" = v_area) then
    raise exception 'Área inválida' using errcode = '22023';
  end if;
  if not (private.is_master() or private."FC_PODE_AREA"(v_area)) then
    raise exception 'Sem acesso a esta área' using errcode = '42501';
  end if;
  if v_grafia is null or char_length(v_nome) < 2 or char_length(v_nome) > 150 then
    raise exception 'Nome do cargo inválido (de 2 a 150 caracteres)' using errcode = '22023';
  end if;

  for tentativa in 1..2 loop
    select c."CO_CARGO", c."NO_CARGO", c."ST_REGISTRO_ATIVO" into v_existente
      from public."TD_CARGO" c
     where c."CO_AREA" = v_area
       and private."FC_NORMALIZAR_GRAFIA_CARGO"(c."NO_CARGO") = v_grafia;
    if found then
      if v_existente."ST_REGISTRO_ATIVO" <> 'S' then
        raise exception 'O cargo % já está no catálogo, desativado', v_existente."NO_CARGO"
          using errcode = '22023';
      end if;
      return jsonb_build_object('codigo', v_existente."CO_CARGO", 'nome', v_existente."NO_CARGO",
                                'area', v_area, 'novo', false);
    end if;
    begin
      insert into public."TD_CARGO"
        ("NO_CARGO", "CO_AREA", "ST_SINTETICO", "ST_REGISTRO_ATIVO", "CO_USUARIO_CRIACAO", "CO_USUARIO_ATUALIZACAO")
      values (v_nome, v_area, 'N', 'S', v_uid, v_uid)
      returning "CO_CARGO" into v_codigo;
      return jsonb_build_object('codigo', v_codigo, 'nome', v_nome, 'area', v_area, 'novo', true);
    exception when unique_violation then
      -- Outra pessoa cadastrou a mesma grafia no mesmo instante: a volta seguinte a devolve.
      null;
    end;
  end loop;
  raise exception 'Não foi possível cadastrar o cargo; tente de novo' using errcode = '40001';
end;
$$;

comment on function public.cadastrar_cargo(p_area text, p_nome text) is
  'Põe um cargo no catálogo da área (TD_CARGO, sem código SIP) a partir do "Outro cargo" do quadro de vagas; a mesma grafia devolve o que existe (novo = false), desativado recusa. Núcleo ou Calendário (editor) com acesso à área. 20261201120000.';

revoke all on function public.cadastrar_cargo(p_area text, p_nome text) from public;
grant all on function public.cadastrar_cargo(p_area text, p_nome text) to authenticated;
grant all on function public.cadastrar_cargo(p_area text, p_nome text) to service_role;

commit;
