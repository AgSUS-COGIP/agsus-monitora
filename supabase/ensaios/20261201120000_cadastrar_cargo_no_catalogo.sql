-- ENSAIO de 20261201120000_cadastrar_cargo_no_catalogo.sql: o corpo da migration e as
-- conferências, com rollback no fim (nada fica gravado).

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


-- Conferências: a RPC existe, com SECURITY DEFINER, search_path vazio e só para authenticated e
-- service_role; e a grafia de um cargo que existe acha o mesmo cargo (sem gravar nada).
do $confere$
declare
  v record;
  v_achado integer;
begin
  select p.prosecdef def, p.proconfig cfg,
         has_function_privilege('anon', p.oid, 'execute') anon,
         has_function_privilege('authenticated', p.oid, 'execute') autenticado
    into v
    from pg_proc p where p.oid = to_regprocedure('public.cadastrar_cargo(text, text)');
  if not v.def or not ('search_path=""' = any (v.cfg)) or v.anon or not v.autenticado then
    raise exception 'RPC com segurança errada: definer=% cfg=% anon=% authenticated=%', v.def, v.cfg, v.anon, v.autenticado;
  end if;
  select c."CO_CARGO" into v_achado
    from public."TD_CARGO" c
   where c."CO_AREA" = 'saude-indigena' and c."ST_REGISTRO_ATIVO" = 'S'
     and private."FC_NORMALIZAR_GRAFIA_CARGO"(c."NO_CARGO") = private."FC_NORMALIZAR_GRAFIA_CARGO"('  agente de   combate a endemias ')
   limit 1;
  raise notice 'Ensaio: RPC ok (definer, search_path vazio, sem anon); "agente de combate a endemias" casa com o cargo %', v_achado;
end
$confere$;

rollback;
