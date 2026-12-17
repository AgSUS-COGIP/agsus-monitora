/*
  AS ROTAS `/api/*` NO SERVIDOR PRÓPRIO

  Na Vercel cada arquivo de `api/` é uma função. Aqui o mesmo código atende
  dentro do servidor: `scripts/montar-api-do-servidor.mjs` monta cada
  rota em `dist-api/<nome>.mjs` e este módulo as carrega e acrescenta ao pedido e à resposta do Node o que a Vercel acrescenta (`query` e `status()`).

  `/api/anexos-do-edital` é Python: o pedido é repassado ao serviço de
  `server/anexos.py`, no endereço de ANEXOS_URL. Sem ANEXOS_URL, responde 503.

  Só módulos nativos: a imagem do servidor não tem `node_modules`.
*/
import { readdir } from "node:fs/promises";
import { request } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export type QueryDaRota = Partial<Record<string, string | string[]>>;
export type PedidoDaRota = IncomingMessage & { query?: QueryDaRota };
export type RespostaDaRota = ServerResponse & {
  status(codigo: number): RespostaDaRota;
};
export type RotaDaApi = (
  req: PedidoDaRota,
  res: RespostaDaRota,
) => Promise<void> | void;

const PREFIXO = "/api/";
const ARQUIVO_DE_ROTA = /^([a-z0-9][a-z0-9-]*)\.mjs$/;
const ESPERA_DOS_ANEXOS_MS = 30_000;

/** O nome da rota (`/api/dseis` → `dseis`), ou null se o caminho não é de rota. */
export function nomeDaRotaDaApi(pathname: string): string | null {
  if (!pathname.startsWith(PREFIXO)) return null;
  const nome = pathname.slice(PREFIXO.length).replace(/\/$/, "");
  return /^[a-z0-9][a-z0-9-]*$/.test(nome) ? nome : null;
}

/** A query como a Vercel entrega: parâmetro repetido vem em lista. */
export function queryDoEndereco(busca: URLSearchParams): QueryDaRota {
  const query: QueryDaRota = {};
  for (const chave of new Set(busca.keys())) {
    const valores = busca.getAll(chave);
    query[chave] = valores.length > 1 ? valores : (valores[0] ?? "");
  }
  return query;
}

/** As rotas montadas na pasta; pasta ausente é servidor sem API (nenhuma rota). */
export async function carregarRotasDaApi(
  pasta: string,
): Promise<Map<string, RotaDaApi>> {
  const rotas = new Map<string, RotaDaApi>();
  const arquivos = await readdir(pasta).catch(() => []);
  for (const arquivo of arquivos) {
    const nome = ARQUIVO_DE_ROTA.exec(arquivo)?.[1];
    if (!nome) continue;
    const modulo = (await import(pathToFileURL(join(pasta, arquivo)).href)) as {
      default?: unknown;
    };
    if (typeof modulo.default !== "function")
      throw new Error(`A rota ${arquivo} não exporta a função padrão.`);
    rotas.set(nome, modulo.default as RotaDaApi);
  }
  return rotas;
}

function erro(res: ServerResponse, status: number, codigo: string): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify({ erro: codigo }));
}

/** Repassa o pedido ao serviço que lê o PDF; só vão os cabeçalhos que ele usa. */
export function rotaDosAnexos(endereco: string | undefined): RotaDaApi {
  return (req, res) => {
    if (!endereco) return erro(res, 503, "leitura_de_anexos_desligada");
    const destino = new URL(endereco);
    destino.pathname = "/api/anexos-do-edital";
    destino.search = new URL(req.url ?? "/", "http://monitora.local").search;
    const headers: Record<string, string> = {};
    for (const nome of ["authorization", "content-type", "content-length"]) {
      const valor = req.headers[nome];
      if (typeof valor === "string") headers[nome] = valor;
    }
    return new Promise<void>((fim) => {
      res.once("close", fim);
      const repasse = request(
        destino,
        { method: req.method ?? "GET", headers, timeout: ESPERA_DOS_ANEXOS_MS },
        (resposta) => {
          res.writeHead(resposta.statusCode ?? 502, {
            "Content-Type":
              resposta.headers["content-type"] ??
              "application/json; charset=utf-8",
            "Cache-Control": "no-store",
          });
          resposta.pipe(res);
        },
      );
      repasse.on("timeout", () => repasse.destroy(new Error("tempo esgotado")));
      repasse.on("error", (falha) => {
        console.error("[api] anexos-do-edital:", falha.message);
        if (res.headersSent) res.destroy();
        else erro(res, 502, "leitura_de_anexos_indisponivel");
      });
      // Quem fechou a tela no meio da leitura não deixa o repasse pendurado.
      res.once("close", () => repasse.destroy());
      req.pipe(repasse);
    });
  };
}

/** Atende a rota com o `query` e o `status()` que o código de `api/` espera. */
export async function atenderRota(
  rota: RotaDaApi,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const endereco = new URL(req.url ?? "/", "http://monitora.local");
  const pedido: PedidoDaRota = Object.assign(req, {
    query: queryDoEndereco(endereco.searchParams),
  });
  const resposta: RespostaDaRota = Object.assign(res, {
    status(codigo: number): RespostaDaRota {
      res.statusCode = codigo;
      return resposta;
    },
  });
  await rota(pedido, resposta);
}
