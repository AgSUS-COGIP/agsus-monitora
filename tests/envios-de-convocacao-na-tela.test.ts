// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { EnviosDeConvocacao } from "../src/modulos/aprovados/envios-de-convocacao.tsx";
import { clicar, digitar, esperar } from "./componentes/interacoes.ts";
import { definido } from "./definido.ts";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("../src/lib/sessao/supabaseClient.ts", () => ({
  getSupabaseClient: () => ({ rpc }),
}));

const editar = () =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent === "Confirmar e colocar na fila",
  );
const corpo = document.createElement("div");
let raiz: ReturnType<typeof createRoot> | null = null;
afterEach(async () => {
  await act(async () => raiz?.unmount());
  corpo.remove();
  rpc.mockReset();
});

it("confere a mensagem e o contato antes de enfileirar e recupera a falha no histórico", async () => {
  rpc.mockImplementation(async (nome: string, p: Record<string, unknown>) => {
    if (nome === "prever_envios_convocacao")
      return {
        data: {
          assunto: p.p_assunto,
          mensagem: p.p_mensagem,
          confirmacao: "previa",
          fila_ativa: true,
          destinatarios: [
            {
              id: "c1",
              nome: "Candidato Teste",
              email: "teste@example.org",
              motivo: null,
            },
          ],
        },
        error: null,
      };
    if (nome === "enfileirar_envios_convocacao")
      return { data: p.p_lote, error: null };
    return {
      data: [
        {
          id: "e1",
          nome: "Candidato Teste",
          email: "teste@example.org",
          assunto: "Assunto revisado",
          mensagem: "Compareça no local indicado.",
          criado_em: "2026-12-03T13:00:00Z",
          atualizado_em: null,
          situacao: "FALHOU",
          resultado: "DESTINATARIO_RECUSADO",
        },
      ],
      error: null,
    };
  });
  document.body.append(corpo);
  raiz = createRoot(corpo);
  await act(async () =>
    raiz?.render(
      createElement(EnviosDeConvocacao, {
        editais: [{ id: "e1", nome: "12/2026" }],
        edital: "e1",
        tipo: "contratacao",
        convocados: [{ id: "c1", nome: "Candidato Teste" }],
        somenteHistorico: false,
        aoFechar: vi.fn(),
      }),
    ),
  );
  expect(editar()).toBeUndefined();
  await digitar(
    definido(document.querySelector("input[required]")),
    "Assunto revisado",
  );
  await digitar(
    definido(document.querySelector("textarea")),
    "Compareça no local indicado.",
  );
  await clicar(definido(document.querySelector('button[type="submit"]')));
  expect(document.body.textContent).toContain(
    "Candidato Teste · teste@example.org",
  );
  expect(document.body.textContent).toContain("Compareça no local indicado.");
  expect(rpc.mock.calls.map(([nome]) => nome)).toEqual([
    "prever_envios_convocacao",
  ]);
  await clicar(definido(editar()));
  await esperar();
  expect(rpc).toHaveBeenCalledWith(
    "enfileirar_envios_convocacao",
    expect.objectContaining({
      p_ids: ["c1"],
      p_assunto: "Assunto revisado",
      p_confirmacao: "previa",
    }),
  );
  expect(document.body.textContent).toContain(
    "Lote incluído na fila de envio.",
  );
  expect(document.body.textContent).toContain("Candidato Teste · Falhou");
  expect(document.body.textContent).toContain(
    "Endereço recusado pelo servidor de e-mail.",
  );
});
