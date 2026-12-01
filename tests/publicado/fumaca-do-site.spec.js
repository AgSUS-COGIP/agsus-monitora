import { expect, test } from "@playwright/test";

/*
  Teste de fumaça do SITE PUBLICADO (não do build local): roda depois de cada publicação na
  Vercel (.github/workflows/fumaca-do-site.yml) ou à mão, com
    SITE_URL=https://yeende.vercel.app npm run test:publicado
  Confere o que quebra para todo mundo de uma vez: a versão nova no ar (versao.json com o
  commit publicado, VERSAO_ESPERADA), a entrada abrindo sem erro de JavaScript nem arquivo
  faltando, o retorno do login, o service worker, o manifesto e as funções da Vercel vivas
  (sem login, 401/405 — nunca 5xx). Não entra no sistema: o login é do Google e senha não vai
  para o CI.
*/

const SITE = (process.env.SITE_URL || "").replace(/\/+$/, "");
const VERSAO = (process.env.VERSAO_ESPERADA || "").trim().slice(0, 12);

test.skip(!SITE, "Só contra o site publicado: defina SITE_URL.");

test("o site publicado está na versão nova", async ({ request }) => {
  test.skip(!VERSAO, "Sem VERSAO_ESPERADA: a versão não é conferida.");
  // O endereço de produção passa para o deploy novo alguns segundos depois do aviso da Vercel.
  await expect
    .poll(
      async () => {
        const resposta = await request.get(
          `${SITE}/versao.json?fumaca=${Date.now()}`,
        );
        if (!resposta.ok()) return `HTTP ${resposta.status()}`;
        return String((await resposta.json()).versao || "");
      },
      { timeout: 180_000, intervals: [5_000] },
    )
    .toBe(VERSAO);
});

test("a entrada abre sem erro de JavaScript e sem arquivo faltando", async ({
  page,
}) => {
  const erros = [];
  const faltando = [];
  page.on("pageerror", (erro) => erros.push(erro.message));
  page.on("response", (resposta) => {
    const url = resposta.url();
    if (url.startsWith(SITE) && resposta.status() >= 400)
      faltando.push(`${resposta.status()} ${url.slice(SITE.length)}`);
  });

  await page.goto(`${SITE}/`, { waitUntil: "load" });

  await expect(page).toHaveTitle("Yeendé");
  await expect(page.locator("#loginScreen")).toBeVisible();
  await expect(page.locator("#googleLoginBtn")).toBeVisible();
  await expect(page.locator("#appScreen")).toBeAttached();
  expect(erros, "erro de JavaScript na entrada").toEqual([]);
  expect(faltando, "arquivo do site com erro").toEqual([]);
});

test("retorno do login, service worker, manifesto e funções respondem", async ({
  request,
}) => {
  const callback = await request.get(`${SITE}/auth/callback.html`);
  expect(callback.status(), "/auth/callback.html").toBe(200);
  expect(await callback.text()).toMatch(
    /src="\/assets\/authCallback-[^"]+\.js"/,
  );

  for (const caminho of ["/sw.js", "/manifest.webmanifest"]) {
    const resposta = await request.get(`${SITE}${caminho}`);
    expect(resposta.status(), caminho).toBe(200);
  }

  // Funções da Vercel (TypeScript e Python): sem login respondem 401/405; 5xx é a função caída.
  for (const caminho of ["/api/editais", "/api/anexos-do-edital"]) {
    const resposta = await request.get(`${SITE}${caminho}`);
    expect(resposta.status(), caminho).toBeLessThan(500);
    expect(resposta.status(), caminho).not.toBe(404);
  }
});
