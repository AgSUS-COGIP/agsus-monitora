import { useState } from "react";
import { classes } from "../../../ui/index.ts";

/*
  "Organizar à mão" da lista de convocados: cada pessoa com a posição (digite
  o número e Enter), as setas e arrastar. Vale só para esta janela; nada muda
  na fila de convocação nem no status de ninguém.
*/

export interface ConvocadoNaOrdem {
  id: string;
  nome: string;
  vaga: string;
}

export function OrdemNaMao({
  candidatos,
  aoMudar,
}: {
  candidatos: readonly ConvocadoNaOrdem[];
  aoMudar: (ids: string[]) => void;
}) {
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const ids = candidatos.map((c) => c.id);

  const mover = (c: ConvocadoNaOrdem, destino: number) => {
    const lugar = Math.max(0, Math.min(destino, ids.length - 1));
    if (lugar === ids.indexOf(c.id)) return;
    const nova = ids.filter((x) => x !== c.id);
    nova.splice(lugar, 0, c.id);
    aoMudar(nova);
    setAviso(`${c.nome}: posição ${lugar + 1} de ${ids.length}`);
  };
  const posicionar = (c: ConvocadoNaOrdem, campo: HTMLInputElement) => {
    const pedido = Number.parseInt(campo.value, 10);
    // O campo volta à posição de hoje; se mudar, ele é remontado com a nova.
    campo.value = String(ids.indexOf(c.id) + 1);
    if (Number.isFinite(pedido)) mover(c, pedido - 1);
  };
  const soltar = (destino: string) => {
    const origem = candidatos.find((c) => c.id === arrastando);
    if (origem && origem.id !== destino) mover(origem, ids.indexOf(destino));
    setArrastando(null);
    setAlvo(null);
  };

  return (
    <div className="aprovados-documento-ordem">
      <p className="sr-only" role="status">
        {aviso}
      </p>
      <ol
        className="classificacao-colunas-lista"
        aria-label="Ordem dos convocados"
      >
        {candidatos.map((c, i) => (
          <li
            key={c.id}
            data-convocado={c.id}
            className={classes(
              "classificacao-colunas-item",
              arrastando === c.id && "is-arrastando",
              alvo === c.id && arrastando !== c.id && "is-alvo",
            )}
            draggable
            onDragStart={(ev) => {
              ev.dataTransfer.effectAllowed = "move";
              ev.dataTransfer.setData("text/plain", c.id);
              setArrastando(c.id);
            }}
            onDragOver={(ev) => {
              ev.preventDefault();
              setAlvo(c.id);
            }}
            onDrop={(ev) => {
              ev.preventDefault();
              soltar(c.id);
            }}
            onDragEnd={() => {
              setArrastando(null);
              setAlvo(null);
            }}
          >
            <input
              key={i}
              type="number"
              className="aprovados-documento-posicao"
              min={1}
              max={ids.length}
              defaultValue={i + 1}
              aria-label={`Posição de ${c.nome}`}
              onBlur={(ev) => posicionar(c, ev.currentTarget)}
              onKeyDown={(ev) => {
                if (ev.key !== "Enter") return;
                ev.preventDefault();
                posicionar(c, ev.currentTarget);
              }}
            />
            <span className="aprovados-documento-pessoa">
              {c.nome}
              <small>{c.vaga}</small>
            </span>
            <span className="classificacao-colunas-setas">
              <button
                type="button"
                className="btn secondary small"
                data-acao="subir-convocado"
                aria-label={`Subir ${c.nome}`}
                title="Subir"
                disabled={i === 0}
                onClick={() => mover(c, i - 1)}
              >
                <i className="fa-solid fa-arrow-up" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn secondary small"
                data-acao="descer-convocado"
                aria-label={`Descer ${c.nome}`}
                title="Descer"
                disabled={i === ids.length - 1}
                onClick={() => mover(c, i + 1)}
              >
                <i className="fa-solid fa-arrow-down" aria-hidden="true" />
              </button>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
