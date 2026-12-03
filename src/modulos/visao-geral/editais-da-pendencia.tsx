import {
  ACAO_DA_PENDENCIA,
  editaisDaPendencia,
  PENDENCIAS_POS_RESULTADO,
  vagasSemAprovado,
} from "../../lib/visao-geral/visao-geral.ts";
import { formatNumberBR } from "../../lib/base/formatters";
import { Gaveta } from "../../ui/index.ts";
import type { LinhaDaVisaoGeral, Pendencia } from "./tipos.ts";

/*
  "Pede ação" › uma pendência do pós-resultado (paineis.tsx): os editais dela,
  do mesmo recorte da página, cada um com a ação que a resolve ("Importar
  lista", "Atualizar status" ou "Abrir a lista"). A ação é da tela
  (visao-geral.tsx): sai pela linha (a volta à Visão geral a destaca) e vai à
  tela já no edital. Quem não pode agir vê só a lista. "Mostrar só esses na
  página" é o filtro de antes.
  Lista curta e poucos aptos (02/12/2026) mostram, em cada edital, os cargos
  que faltam (até MAXIMO_DE_CARGOS; o resto vira "e mais N cargos").
*/

const MAXIMO_DE_CARGOS = 4;
const plural = (n: number, um: string, varios: string) =>
  `${formatNumberBR(n)} ${n === 1 ? um : varios}`;

export interface PropsDosEditaisDaPendencia {
  codigo: Pendencia;
  /** As linhas do recorte da página (`e.filtradas`). */
  linhas: readonly LinhaDaVisaoGeral[];
  podeAgir: boolean;
  aoAgir: (linha: LinhaDaVisaoGeral) => void;
  /** O atalho da pendência está filtrando a página. */
  filtrando: boolean;
  aoFiltrar: () => void;
  aoFechar: () => void;
}

/* Os cargos da linha na pendência, em frases curtas ("Enfermeiro: 3 vagas, 1 aprovado"). */
function cargosDaLinha(linha: LinhaDaVisaoGeral, codigo: Pendencia): string[] {
  const curta = linha.lista_curta;
  if (!curta) return [];
  const frases =
    codigo === "lista_curta"
      ? curta.cargos.map(
          (c) =>
            `${c.cargo}: ${plural(c.vagas, "vaga", "vagas")}, ${plural(c.aprovados, "aprovado", "aprovados")}`,
        )
      : codigo === "poucos_aptos"
        ? curta.poucosAptos.map(
            (c) =>
              `${c.cargo}: ${plural(c.vagas, "vaga", "vagas")}, ${plural(c.aptos, "apto", "aptos")}`,
          )
        : [];
  if (frases.length <= MAXIMO_DE_CARGOS) return frases;
  const resto = frases.length - (MAXIMO_DE_CARGOS - 1);
  return [
    ...frases.slice(0, MAXIMO_DE_CARGOS - 1),
    `e mais ${plural(resto, "cargo", "cargos")}`,
  ];
}

/*
  Lista curta com vagas já reabertas num edital mais novo (pedido de 02/12/2026):
  o "N vagas sem aprovado" do edital já as desconta (elas contam no edital
  novo), mas os cargos mostram o que a lista deixou sem aprovado. Sem esta
  linha, "29 vagas, 10 aprovados" e "8 vagas sem aprovado" não fechavam
  (Altamira 79/2026). O edital novo vem do texto das reabertas da linha.
*/
function reabertasDaLinha(linha: LinhaDaVisaoGeral): string {
  const curta = linha.lista_curta;
  if (!curta) return "";
  const nosCargos = curta.cargos.reduce((soma, c) => soma + c.faltam, 0);
  const reabertas = nosCargos - curta.faltam;
  if (reabertas <= 0) return "";
  const onde =
    (linha.textos_da_reabertura || [])
      .map((texto) => texto.match(/\b(no edital .+|nos editais .+)$/)?.[1])
      .find(Boolean) ?? "em edital mais novo";
  return `${plural(nosCargos, "vaga", "vagas")} sem aprovado nos cargos; ${formatNumberBR(reabertas)} já ${reabertas === 1 ? "reaberta" : "reabertas"} ${onde}`;
}

export function EditaisDaPendencia({
  codigo,
  linhas,
  podeAgir,
  aoAgir,
  filtrando,
  aoFiltrar,
  aoFechar,
}: PropsDosEditaisDaPendencia) {
  const editais = editaisDaPendencia(linhas, codigo);
  const titulo =
    PENDENCIAS_POS_RESULTADO.find((p) => p.codigo === codigo)?.rotulo || "";
  const acao = ACAO_DA_PENDENCIA[codigo];
  const quantosEditais = plural(editais.length, "edital", "editais");
  const resumo =
    codigo === "lista_curta"
      ? `${plural(vagasSemAprovado(editais), "vaga", "vagas")} sem aprovado para chamar · ${quantosEditais}`
      : quantosEditais;
  return (
    <Gaveta
      id="visaoGeralEditaisDaPendencia"
      tituloId="visaoGeralEditaisDaPendenciaTitulo"
      sobretitulo="Pede ação"
      titulo={titulo}
      resumo={resumo}
      aoFechar={aoFechar}
      className="visao-geral-pendencia-gaveta"
    >
      {/* O corpo padrão da Gaveta dá o recuo lateral (sem ele, a lista colava na borda). */}
      <div className="ui-gaveta-corpo">
        <ul className="visao-geral-pendencia-editais" data-pendencia={codigo}>
          {editais.map((linha) => {
            const cargos = cargosDaLinha(linha, codigo);
            const faltam =
              codigo === "lista_curta" ? (linha.lista_curta?.faltam ?? 0) : 0;
            const reabertas =
              codigo === "lista_curta" ? reabertasDaLinha(linha) : "";
            return (
              <li key={String(linha.id)} data-edital={String(linha.id)}>
                <span className="visao-geral-pendencia-edital">
                  <strong>{linha.edital || "Edital"}</strong>
                  {linha.unidade ? (
                    <span className="ui-texto-secundario">{linha.unidade}</span>
                  ) : null}
                  {faltam ? (
                    <span className="visao-geral-pendencia-faltam">
                      {plural(faltam, "vaga", "vagas")} sem aprovado
                    </span>
                  ) : null}
                  {reabertas ? (
                    <span className="visao-geral-pendencia-reabertas">
                      {reabertas}
                    </span>
                  ) : null}
                  {cargos.length ? (
                    <ul className="visao-geral-pendencia-cargos">
                      {cargos.map((frase) => (
                        <li key={frase}>{frase}</li>
                      ))}
                    </ul>
                  ) : null}
                </span>
                {podeAgir && acao ? (
                  <button
                    type="button"
                    className="btn contorno small"
                    data-acao={
                      codigo === "sem_lista"
                        ? "importar-lista"
                        : codigo === "lista_curta"
                          ? "abrir-lista"
                          : "atualizar-status"
                    }
                    onClick={() => aoAgir(linha)}
                  >
                    {acao.rotulo}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div className="ui-acoes">
          <button
            type="button"
            className="btn ghost small"
            aria-pressed={filtrando}
            onClick={aoFiltrar}
          >
            Mostrar só esses na página
          </button>
        </div>
      </div>
    </Gaveta>
  );
}
