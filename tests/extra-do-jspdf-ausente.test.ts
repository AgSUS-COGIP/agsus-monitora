import { describe, expect, it } from "vitest";
import extraDoJspdfAusente, {
  MENSAGEM_DO_EXTRA_AUSENTE,
} from "../src/lib/base/extra-do-jspdf-ausente.ts";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

describe("extras do jsPDF fora do build", () => {
  it("chamar o html2canvas ou o canvg trocados falha com mensagem clara", () => {
    expect(() => extraDoJspdfAusente()).toThrow(MENSAGEM_DO_EXTRA_AUSENTE);
  });

  it("o build troca os dois, e nenhum código do Yeendé chama doc.html() nem addSvgAsImage", () => {
    const vite = readFileSync("vite.config.js", "utf8");
    expect(vite).toContain("html2canvas: resolve(");
    expect(vite).toContain("canvg: resolve(");
    const usos = readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((arquivo) => /\.(ts|tsx|js)$/.test(arquivo))
      // O próprio módulo vazio cita as duas funções no comentário.
      .filter((arquivo) => !arquivo.includes("extra-do-jspdf-ausente"))
      .filter((arquivo) =>
        /addSvgAsImage|\b(doc|pdf|documento)\.html\(|from ["']html2canvas["']|from ["']canvg["']/.test(
          readFileSync(join("src", arquivo), "utf8"),
        ),
      );
    expect(usos).toEqual([]);
  });
});
