import {
  duracaoDoPasso,
  frequencia,
  musicaDoTema,
} from "../../lib/jogo-da-aya/musica.ts";
import type { Musica, Nota, Tema } from "../../lib/jogo-da-aya/musica.ts";
import { abrirAudio } from "./som.ts";

/*
  O tocador da trilha (as notas em src/lib/jogo-da-aya/musica.ts): agenda no
  WebAudio, um pouco à frente do relógio do áudio, as notas do laço, sem
  arquivo de som. Melodia em onda quadrada suave, baixo triangular e a
  batida de ruído. Volume baixo: a música fica por baixo dos efeitos. Sem
  WebAudio, ou com o som desligado, não toca nada.
*/

const ADIANTE = 0.25;
const VOLUME = 0.6;

export function criarTocador(janela: Window | null) {
  let tema: Tema | null = null;
  let musica: Musica | null = null;
  let relogio: number | null = null;
  let proximo = 0;
  let inicio = 0;
  let saida: GainNode | null = null;
  let ruido: AudioBuffer | null = null;

  function obterRuido(audio: AudioContext) {
    if (ruido) return ruido;
    const n = Math.round(audio.sampleRate * 0.2);
    ruido = audio.createBuffer(1, n, audio.sampleRate);
    const dados = ruido.getChannelData(0);
    let semente = 7;
    for (let i = 0; i < n; i += 1) {
      semente = (semente * 16807) % 2147483647;
      dados[i] = (semente / 2147483647) * 2 - 1;
    }
    return ruido;
  }

  function tocarNota(
    audio: AudioContext,
    n: Nota,
    quando: number,
    passo: number,
  ) {
    if (!saida) return;
    const dura = Math.max(0.05, n.passos * passo);
    const ganho = audio.createGain();
    ganho.connect(saida);
    if (n.voz === "bumbo" || n.voz === "chimbal") {
      const fonte = audio.createBufferSource();
      fonte.buffer = obterRuido(audio);
      const filtro = audio.createBiquadFilter();
      filtro.type = n.voz === "bumbo" ? "lowpass" : "highpass";
      filtro.frequency.value = n.voz === "bumbo" ? 160 : 6000;
      const forca = n.voz === "bumbo" ? 0.5 : 0.08;
      ganho.gain.setValueAtTime(forca, quando);
      ganho.gain.exponentialRampToValueAtTime(0.0001, quando + 0.12);
      fonte.connect(filtro).connect(ganho);
      fonte.start(quando);
      fonte.stop(quando + 0.15);
      return;
    }
    const osc = audio.createOscillator();
    osc.type = n.voz === "melodia" ? "square" : "triangle";
    osc.frequency.setValueAtTime(frequencia(n.midi), quando);
    const pico = n.voz === "melodia" ? 0.05 : 0.11;
    ganho.gain.setValueAtTime(0.0001, quando);
    ganho.gain.exponentialRampToValueAtTime(pico, quando + 0.01);
    ganho.gain.exponentialRampToValueAtTime(0.0001, quando + dura * 0.95);
    if (n.voz === "melodia") {
      /* a quadrada fica mais macia com um passa-baixa */
      const filtro = audio.createBiquadFilter();
      filtro.type = "lowpass";
      filtro.frequency.value = 2400;
      osc.connect(filtro).connect(ganho);
    } else osc.connect(ganho);
    osc.start(quando);
    osc.stop(quando + dura);
  }

  /* Agenda o que cai nos próximos ADIANTE segundos. */
  function agendar() {
    const audio = abrirAudio();
    if (!audio || !musica) return;
    const passo = duracaoDoPasso(musica.bpm);
    const laco = musica.passos * passo;
    const ate = audio.currentTime + ADIANTE;
    while (proximo < ate) {
      const volta = Math.floor((proximo - inicio) / laco);
      const passoNoLaco = Math.round((proximo - inicio - volta * laco) / passo);
      for (const n of musica.notas)
        if (n.passo === passoNoLaco) tocarNota(audio, n, proximo, passo);
      proximo += passo;
    }
  }

  function parar() {
    if (relogio !== null) janela?.clearInterval(relogio);
    relogio = null;
    tema = null;
    musica = null;
    const s = saida;
    saida = null;
    const audio = abrirAudio();
    if (s && audio) {
      /* some em 0,2 s, sem estalo */
      s.gain.setTargetAtTime(0, audio.currentTime, 0.05);
      janela?.setTimeout(() => s.disconnect(), 400);
    }
  }

  return {
    /** Toca o tema (o mesmo que já toca, segue sem recomeçar). */
    tocar(novo: Tema) {
      if (novo === tema || !janela) return;
      parar();
      try {
        const audio = abrirAudio();
        if (!audio) return;
        void audio.resume?.().catch(() => undefined);
        tema = novo;
        musica = musicaDoTema(novo);
        saida = audio.createGain();
        saida.gain.value = VOLUME;
        saida.connect(audio.destination);
        inicio = audio.currentTime + 0.08;
        proximo = inicio;
        agendar();
        relogio = janela.setInterval(agendar, 60);
      } catch {
        parar();
      }
    },
    parar,
    tocando: () => tema,
  };
}

export type Tocador = ReturnType<typeof criarTocador>;
