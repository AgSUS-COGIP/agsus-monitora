import {
  avisoDoEditalForaDaLista,
  idDoEditalPedido,
  type EditalDaLista,
} from "../../lib/editais/edital-na-lista.ts";
import type { EtapaDasRegras } from "../../lib/regras-do-edital/regras-do-edital.ts";
import { BlocosEsqueleto, EstadoVazio } from "../../ui/index.ts";
import RegrasDoEdital, {
  type PropriedadesDasRegras,
} from "./regras-do-edital.tsx";

/*
  As Regras do edital abertas pelo endereço, que traz o id ou o número
  ("105-2026"). As etapas (e o banco) usam o id: aqui o número vira id, com a
  lista de Editais. Fica no pacote sob demanda, fora da entrada do app.
*/
export interface PropriedadesPeloEndereco extends Omit<
  PropriedadesDasRegras,
  "editalId" | "titulo" | "aoMudarEtapa"
> {
  /** O pedaço do endereço: o id ou o número do edital. */
  pedido: string;
  editais: readonly EditalDaLista[];
  carregado: boolean;
  tituloDe: (id: string) => string;
  aoMudarEtapa: (id: string, etapa: EtapaDasRegras) => void;
}

export default function RegrasPeloEndereco({
  pedido,
  editais,
  carregado,
  tituloDe,
  aoMudarEtapa,
  ...regras
}: PropriedadesPeloEndereco) {
  const id = idDoEditalPedido(pedido, editais);
  if (id)
    return (
      <RegrasDoEdital
        {...regras}
        key={id}
        editalId={id}
        titulo={tituloDe(id)}
        aoMudarEtapa={(etapa) => aoMudarEtapa(id, etapa)}
      />
    );
  if (!carregado) return <BlocosEsqueleto quantos={3} />;
  return (
    <EstadoVazio>
      {avisoDoEditalForaDaLista(pedido)}{" "}
      <button
        type="button"
        className="btn outline small"
        onClick={regras.aoVoltar}
      >
        Ver os editais
      </button>
    </EstadoVazio>
  );
}
