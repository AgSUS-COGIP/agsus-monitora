-- O nome do responsável pela análise antes de 20261217120000 (copiado do retrato do schema).
CREATE FUNCTION private."FC_NOME_NORMALIZADO"(p_texto text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  select nullif(btrim(regexp_replace(
           translate(lower(p_texto),
                     'áàâãäéèêëíìîïóòôõöúùûüçñ',
                     'aaaaaeeeeiiiiooooouuuucn'),
           '\s+', ' ', 'g')), '');
$$;

CREATE FUNCTION private."FC_NOME_E_SOBRENOME"(p_nome text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  with t as (
    select regexp_split_to_array(btrim(regexp_replace(p_nome, '\s+', ' ', 'g')), ' ') as a
  )
  select case
           when nullif(btrim(p_nome), '') is null then null
           else t.a[1] || coalesce(' ' || (
             select u.x
               from unnest(t.a) with ordinality as u(x, i)
              where u.i > 1 and lower(u.x) not in ('de', 'da', 'do', 'dos', 'das', 'e')
              order by u.i desc
              limit 1), '')
         end
    from t;
$$;

CREATE TABLE public."TB_APELIDO_RESPONSAVEL" (
    "CO_APELIDO_RESPONSAVEL" bigint NOT NULL,
    "DS_APELIDO" character varying(120) NOT NULL,
    "DS_APELIDO_NORMALIZADO" character varying(120) GENERATED ALWAYS AS (private."FC_NOME_NORMALIZADO"(("DS_APELIDO")::text)) STORED,
    "CO_PERFIL_USUARIO" uuid NOT NULL,
    "CO_AREA" text,
    "ST_ATIVO" character varying(1) DEFAULT 'S'::character varying NOT NULL,
    "DT_CRIACAO" timestamp with time zone DEFAULT now() NOT NULL,
    "CO_USUARIO_CRIACAO" uuid,
    "DT_ATUALIZACAO" timestamp with time zone DEFAULT now() NOT NULL,
    "CO_USUARIO_ATUALIZACAO" uuid,
    CONSTRAINT "CK_APELIDORESPONSAVEL_DSAPELIDO" CHECK ((private."FC_NOME_NORMALIZADO"(("DS_APELIDO")::text) IS NOT NULL)),
    CONSTRAINT "CK_APELIDORESPONSAVEL_STATIVO" CHECK ((("ST_ATIVO")::text = ANY ((ARRAY['S'::character varying, 'N'::character varying])::text[])))
);

CREATE FUNCTION private."FC_NOME_DO_RESPONSAVEL"(p_texto text, p_grupo text DEFAULT NULL::text) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_norm text := private."FC_NOME_NORMALIZADO"(p_texto);
  v_area text;
  v_nome text;
begin
  if v_norm is null then
    return p_texto;
  end if;
  select a."CO_AREA" into v_area
    from public."TB_AREA" a
   where private."FC_NOME_NORMALIZADO"(a."NO_GRUPO_PLANILHA") = private."FC_NOME_NORMALIZADO"(p_grupo)
   limit 1;
  -- 1. apelido ativo (o da área vence o geral).
  select p.nome into v_nome
    from public."TB_APELIDO_RESPONSAVEL" ap
    join public."TB_PERFIL_USUARIO" p on p.id = ap."CO_PERFIL_USUARIO"
   where ap."DS_APELIDO_NORMALIZADO" = v_norm
     and ap."ST_ATIVO" = 'S'
     and (ap."CO_AREA" is null or ap."CO_AREA" = v_area)
   order by ap."CO_AREA" is null
   limit 1;
  -- 2. nome completo idêntico ao de um (e só um) perfil ativo.
  if v_nome is null then
    select case when count(*) = 1 then min(p.nome) end into v_nome
      from public."TB_PERFIL_USUARIO" p
     where p.ativo and private."FC_NOME_NORMALIZADO"(p.nome) = v_norm;
  end if;
  -- 3. sem cadastro: o texto original.
  return coalesce(private."FC_NOME_E_SOBRENOME"(v_nome), p_texto);
end;
$$;
