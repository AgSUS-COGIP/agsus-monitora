import type { MunicipioDoMapa } from "../../modulos/mapa-de-projetos/tipos.ts";

/**
 * Os lugares com a coordenada nova de um lugar (o que a RPC de gravação
 * devolveu), sem mudar o resto — para o mapa e o cache do carregador.
 */
export function aplicarCoordenada(
  municipios: readonly MunicipioDoMapa[],
  lugar: string,
  latitude: number,
  longitude: number,
): readonly MunicipioDoMapa[];
export function aplicarCoordenada(
  municipios: readonly MunicipioDoMapa[] | undefined,
  lugar: string,
  latitude: number,
  longitude: number,
): readonly MunicipioDoMapa[] | undefined;
export function aplicarCoordenada(
  municipios: readonly MunicipioDoMapa[] | undefined,
  lugar: string,
  latitude: number,
  longitude: number,
): readonly MunicipioDoMapa[] | undefined {
  if (!Array.isArray(municipios)) return municipios;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude))
    return municipios;
  const lugares: readonly MunicipioDoMapa[] = municipios ?? [];
  return lugares.map((item) =>
    item?.lugar === lugar
      ? {
          ...item,
          coordenada: {
            latitude,
            longitude,
            origem: "MANUAL",
          },
        }
      : item,
  );
}
