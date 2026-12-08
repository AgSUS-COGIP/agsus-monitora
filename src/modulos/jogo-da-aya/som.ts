/*
  Os sons do Arquivo Sem Fim, sintetizados com WebAudio (sem arquivo): uma
  nota curta por efeito, em onda quadrada, triangular ou dente-de-serra, que
  desliza de uma frequência a outra. O jogo começa sem som; o botão liga.
*/

export type Efeito =
  | "bica"
  | "pena"
  | "dash"
  | "acerto"
  | "queda"
  | "dano"
  | "porta"
  | "chefe"
  | "rebate"
  | "surge"
  | "coracao"
  | "rangido"
  | "chave"
  | "trancado"
  | "vivo";

/* tipo de onda, frequência inicial e final (Hz), duração (s), volume */
const NOTAS: Readonly<
  Record<Efeito, readonly [OscillatorType, number, number, number, number]>
> = {
  bica: ["square", 520, 150, 0.07, 0.04],
  pena: ["triangle", 760, 1300, 0.08, 0.04],
  dash: ["sawtooth", 300, 70, 0.14, 0.035],
  acerto: ["square", 240, 90, 0.05, 0.05],
  queda: ["square", 420, 50, 0.2, 0.05],
  dano: ["sawtooth", 190, 45, 0.32, 0.07],
  porta: ["triangle", 300, 900, 0.5, 0.05],
  chefe: ["sawtooth", 110, 35, 0.7, 0.07],
  rebate: ["square", 1200, 1700, 0.06, 0.035],
  surge: ["triangle", 200, 500, 0.12, 0.025],
  /* o modo no escuro */
  coracao: ["sine", 62, 40, 0.14, 0.16],
  rangido: ["sawtooth", 150, 95, 0.7, 0.022],
  chave: ["triangle", 880, 1760, 0.3, 0.05],
  trancado: ["square", 120, 80, 0.12, 0.04],
  vivo: ["sawtooth", 70, 38, 1.1, 0.05],
};

let audio: AudioContext | null = null;

/** O áudio do jogo (um só, dos efeitos e da música); null sem WebAudio. */
export function abrirAudio(): AudioContext | null {
  const Audio = globalThis.AudioContext;
  if (!Audio) return null;
  audio ??= new Audio();
  return audio;
}

export function tocar(efeito: Efeito) {
  try {
    const audio = abrirAudio();
    if (!audio) return;
    const [onda, de, ate, duracao, volume] = NOTAS[efeito];
    const agora = audio.currentTime;
    const oscilador = audio.createOscillator();
    const ganho = audio.createGain();
    oscilador.type = onda;
    oscilador.frequency.setValueAtTime(de, agora);
    oscilador.frequency.exponentialRampToValueAtTime(ate, agora + duracao);
    ganho.gain.setValueAtTime(volume, agora);
    ganho.gain.exponentialRampToValueAtTime(0.0001, agora + duracao);
    oscilador.connect(ganho).connect(audio.destination);
    oscilador.start(agora);
    oscilador.stop(agora + duracao + 0.02);
  } catch {
    /* Sem áudio (navegador bloqueou ou não tem): o jogo segue mudo. */
  }
}

/** Fecha o áudio quando o jogo fecha. */
export function fecharSom() {
  const aberto = audio;
  audio = null;
  void aberto?.close().catch(() => undefined);
}
