/*
  O pacote enxuto do Painel de entrevistas (`get_entrevistas_enxutas_se_mudou`,
  migration 20261223210000): em vez de um objeto por pessoa, uma tabela com os
  nomes das colunas uma vez, os textos repetidos num dicionário por coluna e as
  linhas só com valores. Na coluna com dicionário, o valor é a posição do texto
  nele (a partir de 0) ou `null`.

  Aqui a tabela volta a ser a lista de objetos que `normalizarPayload` conhece.
*/
const ehObjeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor);
const lista = (valor: unknown): readonly unknown[] =>
  Array.isArray(valor) ? valor : [];

/** As linhas da tabela como objetos; o que já é lista de objetos passa direto. */
export function desempacotar(tabela: unknown): readonly unknown[] {
  if (!ehObjeto(tabela)) return lista(tabela);
  const dicionarios = ehObjeto(tabela.dicionarios) ? tabela.dicionarios : {};
  const colunas = lista(tabela.colunas).map((coluna) => {
    const nome = String(coluna);
    const dicionario = dicionarios[nome];
    return {
      nome,
      dicionario: Array.isArray(dicionario)
        ? (dicionario as readonly unknown[])
        : null,
    };
  });
  return lista(tabela.linhas).map((linha) => {
    const valores = lista(linha);
    const objeto: Record<string, unknown> = {};
    colunas.forEach(({ nome, dicionario }, i) => {
      const valor = valores[i] ?? null;
      objeto[nome] =
        dicionario && typeof valor === "number"
          ? (dicionario[valor] ?? null)
          : valor;
    });
    return objeto;
  });
}

/** As entrevistas, com a análise ligada de volta no objeto `analise`. */
export function desempacotarEntrevistas(tabela: unknown): readonly unknown[] {
  const linhas = desempacotar(tabela);
  if (!ehObjeto(tabela)) return linhas;
  return linhas.map((linha) => {
    const e = linha as Record<string, unknown>;
    return {
      ...e,
      analise: e.tem_analise
        ? {
            ligacao: e.analise_ligacao,
            nota: e.analise_nota,
            resultado: e.analise_resultado,
            etapa: e.analise_etapa,
            responsavel: e.analise_responsavel,
            ativo: e.analise_ativo,
          }
        : null,
    };
  });
}
