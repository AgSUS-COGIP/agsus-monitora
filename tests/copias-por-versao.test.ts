import { describe, expect, it, vi } from "vitest";

/* O IndexedDB do navegador, trocado por um mapa na memória. */
vi.mock("../src/modules/cache-de-payload-indexeddb.ts", () => {
  const mapa = new Map<string, unknown>();
  return {
    armazenamentoDePayload: {
      ler: async (chave: string) => mapa.get(chave) ?? null,
      guardar: async (chave: string, valor: unknown) => {
        mapa.set(chave, valor);
        return true;
      },
      apagarTudo: async () => mapa.clear(),
      apagar: async (chave: string) => mapa.delete(chave),
    },
  };
});

const { criarCopiasPorVersao } =
  await import("../src/app/copias-por-versao.ts");

const comSessao = (id: string) => ({
  auth: {
    getSession: async () => ({ data: { session: { user: { id } } } }),
  },
});

describe("cópias por versão no navegador", () => {
  it("sem cliente com sessão, não há cópia (fica só a memória)", () => {
    expect(criarCopiasPorVersao({ rpc: () => null }, "leitura")).toBeNull();
  });

  it("payload sem schema_version só é guardado com esquemaQuandoFalta", async () => {
    const semEsquema = { linhas: [1, 2], versao: "m1:abc" };
    const padrao = criarCopiasPorVersao(comSessao("u1"), "acompanhamento")!;
    await padrao.guardar("sede", semEsquema);
    expect(await padrao.ler("sede")).toBeNull();

    const visaoGeral = criarCopiasPorVersao(comSessao("u1"), "acompanhamento", {
      esquemaQuandoFalta: 1,
    })!;
    await visaoGeral.guardar("sede", semEsquema);
    expect(await visaoGeral.ler("sede")).toEqual(semEsquema);
    // De outro usuário, a cópia não serve.
    const outro = criarCopiasPorVersao(comSessao("u2"), "acompanhamento", {
      esquemaQuandoFalta: 1,
    })!;
    expect(await outro.ler("sede")).toBeNull();
  });
});
