/*
  A trilha do Arquivo Sem Fim: uma música curta, em laço, para cada ambiente
  e outra para o chefe. Composição própria, só números: escala, melodia em
  colcheias (graus da escala), baixo por compasso e a batida. O tocador
  (src/modulos/jogo-da-aya/musica.ts) agenda as notas no WebAudio.

  Cada tema tem 4 compassos de 16 semicolcheias. O grau passa da escala e
  sobe de oitava (grau 7 numa escala de 7 notas = a tônica, uma oitava acima).
*/

export type Tema =
  "triagem" | "documentos" | "recursos" | "entrevistas" | "chefe" | "escuro";

export type Voz = "melodia" | "baixo" | "bumbo" | "chimbal";

export interface Nota {
  /** Em semicolcheias desde o começo do laço. */
  passo: number;
  /** Duração, em semicolcheias. */
  passos: number;
  /** Nota MIDI (60 = dó central); 0 na percussão. */
  midi: number;
  voz: Voz;
}

export interface Musica {
  bpm: number;
  /** Semicolcheias no laço inteiro. */
  passos: number;
  notas: Nota[];
}

const ESCALAS = {
  dorico: [0, 2, 3, 5, 7, 9, 10],
  lidio: [0, 2, 4, 6, 7, 9, 11],
  frigio: [0, 1, 3, 5, 7, 8, 10],
  pentatonica: [0, 3, 5, 7, 10],
  menorHarmonica: [0, 2, 3, 5, 7, 8, 11],
} as const;

interface Partitura {
  bpm: number;
  tonica: number;
  escala: readonly number[];
  /** 4 compassos de 8 colcheias: grau, "-" pausa, "=" segura a anterior. */
  melodia: readonly string[];
  /** O grau do baixo em cada compasso. */
  baixo: readonly number[];
  /** Baixo em colcheias (tenso) ou em semínimas (calmo). */
  baixoCorrido: boolean;
  chimbal: boolean;
  /** Sem bumbo: só o modo no escuro, onde o coração da Aya faz a batida. */
  semBatida?: boolean;
}

const PARTITURAS: Readonly<Record<Tema, Partitura>> = {
  /* calmo, de começo: ré dórico */
  triagem: {
    bpm: 100,
    tonica: 62,
    escala: ESCALAS.dorico,
    melodia: [
      "0 2 4 2 5 4 2 -",
      "0 2 4 6 5 = 4 -",
      "3 4 5 4 2 1 0 -",
      "1 2 4 2 1 = 0 -",
    ],
    baixo: [0, 3, 5, 4],
    baixoCorrido: false,
    chimbal: false,
  },
  /* papel no ar: fá lídio, flutuante */
  documentos: {
    bpm: 92,
    tonica: 65,
    escala: ESCALAS.lidio,
    melodia: [
      "4 = 3 4 6 = 4 -",
      "3 = 2 3 5 = 3 -",
      "2 3 4 6 7 6 4 3",
      "2 = 1 = 0 = = -",
    ],
    baixo: [0, 1, 5, 4],
    baixoCorrido: false,
    chimbal: false,
  },
  /* brasa e pressa: mi frígio */
  recursos: {
    bpm: 128,
    tonica: 64,
    escala: ESCALAS.frigio,
    melodia: [
      "0 0 1 0 4 = 3 1",
      "0 0 1 0 5 4 3 -",
      "4 4 5 4 3 1 0 1",
      "3 = 1 = 0 = 0 -",
    ],
    baixo: [0, 0, 5, 6],
    baixoCorrido: true,
    chimbal: true,
  },
  /* frio e espaço: lá pentatônica menor */
  entrevistas: {
    bpm: 110,
    tonica: 69,
    escala: ESCALAS.pentatonica,
    melodia: [
      "0 1 2 - 3 2 1 -",
      "2 3 4 - 3 = 2 -",
      "4 3 2 3 2 1 0 1",
      "2 = 1 = 0 = = -",
    ],
    baixo: [0, 2, 3, 1],
    baixoCorrido: false,
    chimbal: true,
  },
  /* o Arquivo-Vivo: dó menor harmônica, rápido */
  chefe: {
    bpm: 150,
    tonica: 60,
    escala: ESCALAS.menorHarmonica,
    melodia: [
      "0 3 4 3 0 3 5 4",
      "0 3 4 3 6 5 4 -",
      "7 6 5 4 5 4 3 2",
      "3 2 1 0 6 = 0 -",
    ],
    baixo: [0, 0, 5, 4],
    baixoCorrido: true,
    chimbal: true,
  },
  /* o Arquivo no Escuro: ré frígio, lento, notas longas e o meio-tom que incomoda */
  escuro: {
    bpm: 56,
    tonica: 50,
    escala: ESCALAS.frigio,
    melodia: [
      "0 = = = 1 = = =",
      "0 = = = - - - -",
      "4 = = = 5 = = =",
      "4 = 1 = 0 = = -",
    ],
    baixo: [0, 1, 0, 1],
    baixoCorrido: false,
    chimbal: false,
    semBatida: true,
  },
};

/** A nota MIDI do grau `g` da escala, subindo de oitava quando passa do fim. */
export function notaDoGrau(
  tonica: number,
  escala: readonly number[],
  g: number,
) {
  const n = escala.length;
  const oitava = Math.floor(g / n);
  return tonica + 12 * oitava + (escala[((g % n) + n) % n] ?? 0);
}

/** Frequência em Hz de uma nota MIDI (lá 440 = 69). */
export const frequencia = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Duração de uma semicolcheia, em segundos. */
export const duracaoDoPasso = (bpm: number) => 60 / bpm / 4;

export function musicaDoTema(tema: Tema): Musica {
  const p = PARTITURAS[tema];
  const notas: Nota[] = [];
  p.melodia.forEach((compasso, c) => {
    const marcas = compasso.split(" ");
    marcas.forEach((marca, i) => {
      if (marca === "-" || marca === "=") return;
      let dura = 2;
      for (let k = i + 1; marcas[k] === "="; k += 1) dura += 2;
      notas.push({
        passo: c * 16 + i * 2,
        passos: dura,
        midi: notaDoGrau(p.tonica, p.escala, Number(marca)),
        voz: "melodia",
      });
    });
    const raiz = notaDoGrau(p.tonica - 24, p.escala, p.baixo[c] ?? 0);
    const passo = p.baixoCorrido ? 2 : 4;
    for (let k = 0; k < 16; k += passo)
      notas.push({
        passo: c * 16 + k,
        passos: passo - 1,
        midi: raiz + (p.baixoCorrido && k % 8 === 6 ? 12 : 0),
        voz: "baixo",
      });
    if (!p.semBatida)
      for (const k of [0, 8])
        notas.push({ passo: c * 16 + k, passos: 1, midi: 0, voz: "bumbo" });
    if (p.chimbal)
      for (let k = 2; k < 16; k += 4)
        notas.push({ passo: c * 16 + k, passos: 1, midi: 0, voz: "chimbal" });
  });
  notas.sort((a, b) => a.passo - b.passo);
  return { bpm: p.bpm, passos: p.melodia.length * 16, notas };
}

/** O tema do andar: o do chefe, ou o do ambiente (que gira a cada 4 andares). */
export function temaDoAndar(andar: number, deChefe: boolean): Tema {
  if (deChefe) return "chefe";
  const temas: Tema[] = ["triagem", "documentos", "recursos", "entrevistas"];
  return temas[(andar - 1) % temas.length] ?? "triagem";
}
