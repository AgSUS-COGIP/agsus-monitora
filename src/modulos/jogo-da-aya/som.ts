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
  | "vivo"
  | "passo"
  | "folego"
  | "portaLonge"
  | "arrasto";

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
  passo: ["triangle", 95, 55, 0.09, 0.09],
  folego: ["triangle", 320, 140, 0.45, 0.04],
  portaLonge: ["square", 75, 38, 0.3, 0.07],
  arrasto: ["sawtooth", 62, 54, 1.3, 0.035],
};

/** Onde o som está: esquerda (-1) a direita (1), o volume (0 a 1) e se vem abafado (atrás da porta). */
export interface Posicao {
  pan?: number;
  volume?: number;
  abafado?: boolean;
}

let audio: AudioContext | null = null;

/** O áudio do jogo (um só, dos efeitos e da música); null sem WebAudio. */
export function abrirAudio(): AudioContext | null {
  const Audio = globalThis.AudioContext;
  if (!Audio) return null;
  audio ??= new Audio();
  return audio;
}

export function tocar(efeito: Efeito, posicao: Posicao = {}) {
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
    const v = Math.max(0.0002, volume * (posicao.volume ?? 1));
    ganho.gain.setValueAtTime(v, agora);
    ganho.gain.exponentialRampToValueAtTime(0.0001, agora + duracao);
    let saida: AudioNode = oscilador.connect(ganho);
    if (posicao.abafado) {
      /* atrás da porta: só os graves passam */
      const filtro = audio.createBiquadFilter();
      filtro.type = "lowpass";
      filtro.frequency.value = 420;
      saida = saida.connect(filtro);
    }
    if (posicao.pan && audio.createStereoPanner) {
      const lado = audio.createStereoPanner();
      lado.pan.value = Math.max(-1, Math.min(1, posicao.pan));
      saida = saida.connect(lado);
    }
    saida.connect(audio.destination);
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
