/*
  MONTA AS ROTAS DE `api/` PARA O SERVIDOR PRÓPRIO

      npm run build:api

  Cada `api/<nome>.ts` vira `dist-api/<nome>.mjs`; o que elas importam de `src/`
  vai junto (o que é de mais de uma, em `dist-api/comum/`). Assim `server/servidor.ts` as carrega sem
  `node_modules`. A Vercel não usa isto: ela monta as funções dela.
*/
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "vite";

const raiz = resolve(import.meta.dirname, "..");

/** As rotas em TypeScript de `api/` (o que começa com "_" não é rota). */
export function rotasParaMontar(arquivos) {
  return arquivos
    .filter((nome) => /^[a-z0-9][a-z0-9-]*\.ts$/.test(nome))
    .map((nome) => nome.replace(/\.ts$/, ""))
    .sort();
}

export async function montarApi(destino = resolve(raiz, "dist-api")) {
  const rotas = rotasParaMontar(readdirSync(resolve(raiz, "api")));
  await build({
    configFile: false,
    root: raiz,
    publicDir: false,
    logLevel: "warn",
    ssr: { noExternal: true },
    build: {
      ssr: true,
      target: "node24",
      outDir: destino,
      emptyOutDir: true,
      minify: false,
      rollupOptions: {
        input: Object.fromEntries(
          rotas.map((nome) => [nome, resolve(raiz, "api", `${nome}.ts`)]),
        ),
        output: {
          format: "es",
          entryFileNames: "[name].mjs",
          chunkFileNames: "comum/[name]-[hash].mjs",
        },
      },
    },
  });
  return rotas;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(import.meta.filename)
) {
  const rotas = await montarApi();
  console.log(`Rotas montadas em dist-api/: ${rotas.join(", ")}`);
}
