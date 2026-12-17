/*
  A TROCA DE IDENTIDADE DA CÓPIA ANÔNIMA

  Tudo sai de um HMAC-SHA256 com uma chave sorteada na hora e nunca gravada. Hash
  simples não serve: são só 10^11 CPFs, e testar todos desfaz a troca. Sem a chave não há
  caminho de volta; com ela, a mesma pessoa recebe sempre o mesmo nome e o mesmo
  CPF em todas as tabelas da mesma geração.

  Aqui não há banco nem arquivo: só linha que entra e linha que sai.
*/
import { createHmac, randomBytes } from "node:crypto";
import { tratamentoDaColuna, tratamentoPeloNome } from "./regras.mjs";

const PRIMEIROS =
  "Ada Alda Alba Amália Anísio Antero Aurora Belmiro Benício Bento Brígida Caetana Cândida Celina Cícero Clarice Dalva Damião Décio Dora Edite Elói Elza Emílio Estela Eulália Fausto Flora Genaro Gilda Graça Heitor Hilda Horácio Iara Inácio Iracema Isaura Jacira Jonas Josefa Laerte Lauro Leda Leôncio Lídia Lina Lúcio Magda Malu Matilde Mauro Moema Nadir Nair Neide Nélio Noêmia Norma Odila Olavo Olga Onofre Otília Palmira Perla Plínio Quirino Raul Regina Rosa Rufino Salete Selma Sílvio Tadeu Tarsila Teodora Ubirajara Valdo Vera Vicente Zélia Zilda".split(
    " ",
  );
const SOBRENOMES =
  "Abreu Aguiar Alencar Amaral Andrade Aragão Arruda Assis Azevedo Bandeira Barreto Bastos Bezerra Boaventura Borges Brandão Brito Cabral Caldas Camargo Campelo Cardoso Carneiro Castelo Cavalcante Chaves Coelho Cordeiro Cordovil Coutinho Dantas Duarte Esteves Evangelista Fagundes Falcão Farias Feitosa Figueira Fonseca Fontoura Franco Freire Furtado Galvão Guedes Guerra Guimarães Jardim Lacerda Leal Linhares Lustosa Macedo Machado Magalhães Maia Marinho Medeiros Meireles Mendonça Menezes Miranda Moreira Mourão Muniz Nascente Nogueira Novais Padilha Pacheco Paiva Paranhos Peixoto Pimentel Pinheiro Prado Queiroz Quintela Rangel Rezende Ribeirão Sabino Salgado Sampaio Saraiva Seabra Serrano Siqueira Tavares Teles Torres Trindade Valadares Valente Vasconcelos Veiga Vidal Vieira Vilela Xavier".split(
    " ",
  );

export const TEXTO_FICTICIO = "Texto fictício para demonstração.";

const UUID =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const RESPOSTA_CURTA =
  /^(sim|n[ãa]o|s|n|não se aplica|ampla( concorrência)?|pcd|\d{1,3}([.,]\d{1,2})?)$/i;
const FORMATO_DE_CPF = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
/* Chaves da automação que só cuidam do próprio banco: seguem como estão. */
const CHAVES_SEM_ROBO = new Set(["paineis", "manutencao", "kpis_do_edital"]);
/* No JSON, `nome` é de pessoa, menos dentro destas listas. */
const NOME_NA_LISTA = { modalidades: "manter", titulos: "texto" };
const ENDERECO_DE_EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const CHAVE_SECRETA =
  /token|segredo|senha|secret|password|api.?key|credencial/i;

export function normalizar(valor) {
  return String(valor)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/* Nome de setor usado como nome de conta (não é de pessoa). */
const PALAVRA_DE_SETOR =
  /\b(unidade|coordenacao|setor|equipe|nucleo|diretoria|gerencia|divisao|departamento|gestao|recrutamento|selecao)\b/;

const digitos = (valor) => String(valor).replace(/\D/g, "");

/** Os dois dígitos verificadores de um CPF (para poder errá-los de propósito). */
function verificadores(base) {
  const digito = (numeros) => {
    const soma = [...numeros].reduce(
      (total, n, i) => total + Number(n) * (numeros.length + 1 - i),
      0,
    );
    return ((soma * 10) % 11) % 10;
  };
  const primeiro = digito(base);
  return `${primeiro}${digito(base + primeiro)}`;
}

export function criarAnonimizador(chave = randomBytes(32)) {
  // O que entrou de identidade, para a conferência final (só na memória).
  const vistos = { nomes: new Set(), cpfs: new Set(), emails: new Set() };
  // Coordenações: a conta do setor tem o mesmo nome, e ele não identifica ninguém.
  const setores = new Set();

  const resumo = (tipo, valor) =>
    createHmac("sha256", chave).update(`${tipo}\0${valor}`).digest();
  const hex = (tipo, valor) => resumo(tipo, valor).toString("hex");

  /** Três palavras ou mais: com duas, cidade e cargo dariam alarme falso. */
  function temNomeReal(texto) {
    const palavras = normalizar(texto).split(" ");
    for (let i = 0; i < palavras.length; i += 1)
      for (let n = 3; n <= 8 && i + n <= palavras.length; n += 1) {
        const trecho = palavras.slice(i, i + n).join(" ");
        if (vistos.nomes.has(trecho) && !setores.has(trecho)) return true;
      }
    return false;
  }

  function nome(original) {
    const base = normalizar(original);
    if (!base) return original;
    vistos.nomes.add(base);
    let novo;
    let tentativa = 0;
    // Nome sorteado que por acaso é o de alguém do banco não serve: sorteia outro.
    do {
      const r = resumo("nome", `${base}#${tentativa}`);
      const sobrenome = (i) =>
        SOBRENOMES[r.readUInt32BE(i * 4) % SOBRENOMES.length];
      novo = `${PRIMEIROS[r.readUInt32BE(0) % PRIMEIROS.length]} ${sobrenome(1)} ${sobrenome(2)} ${sobrenome(3)}`;
      tentativa += 1;
    } while (temNomeReal(novo) && tentativa < 50);
    return original === String(original).toUpperCase()
      ? novo.toUpperCase()
      : novo;
  }

  function cpf(original) {
    const base = digitos(original);
    if (!base) return null;
    vistos.cpfs.add(base.padStart(11, "0"));
    const r = resumo("cpf", base.padStart(11, "0"));
    const corpo = String(r.readUIntBE(0, 6) % 1e9).padStart(9, "0");
    const certos = verificadores(corpo);
    const errado = (Number(certos[1]) + 1 + (r[7] % 9)) % 10;
    return `${corpo}${certos[0]}${errado}`;
  }

  function email(original) {
    const base = String(original).trim().toLowerCase();
    if (!base) return original;
    vistos.emails.add(base);
    // .invalid nunca existe na internet: nenhum e-mail sai para ninguém.
    return `pessoa.${hex("email", base).slice(0, 12)}@exemplo.invalid`;
  }

  function telefone(original) {
    const base = digitos(original);
    if (!base) return null;
    const n = resumo("telefone", base).readUInt32BE(0) % 1e4;
    return `0090000${String(n).padStart(4, "0")}`;
  }

  function nascimento(original) {
    const ano = /^(\d{4})-\d{2}-\d{2}/.exec(String(original))?.[1];
    if (!ano) return null;
    const r = resumo("nascimento", String(original));
    const mes = String((r[0] % 12) + 1).padStart(2, "0");
    const data = (dia) => `${ano}-${mes}-${String(dia + 1).padStart(2, "0")}`;
    const dia = r[1] % 28;
    // O sorteio pode cair na data verdadeira: aí vale o dia seguinte.
    return String(original).startsWith(data(dia))
      ? data((dia + 1) % 28)
      : data(dia);
  }

  function uuid(original) {
    const h = hex("uuid", String(original).toLowerCase());
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
  }

  const codigo = (original) =>
    String(original).trim() ? hex("codigo", original).slice(0, 12) : original;

  function chaveDoCandidato(original) {
    const [tipo] = String(original).split(":");
    const h = hex("chave-do-candidato", original);
    return tipo === "cod" ? `cod:${h.slice(0, 12)}` : `${tipo}:${h}`;
  }

  const trocarUuids = (texto) => texto.replace(UUID, uuid);
  /**
   * Texto que fica: só identificador, e-mail e CPF com pontuação são trocados dentro dele. O
   * CPF vira zeros: é o exemplo no enunciado de uma pergunta ("Ex: …").
   */
  const manterTexto = (texto) =>
    trocarUuids(texto)
      .replace(ENDERECO_DE_EMAIL, (e) => email(e))
      .replace(FORMATO_DE_CPF, (c) =>
        /\D/.test(c) ? c.replace(/\d/g, "0") : c,
      );

  /** Regra ou modelo do sistema: fica igual, menos os identificadores. */
  function config(valor) {
    if (typeof valor === "string") return manterTexto(valor);
    if (Array.isArray(valor)) return valor.map(config);
    if (valor && typeof valor === "object")
      return Object.fromEntries(
        Object.entries(valor).map(([k, v]) => [manterTexto(k), config(v)]),
      );
    return valor;
  }

  /** Objeto com dado de candidato: cada chave segue a regra do seu nome. */
  function json(valor, nomeDaChave = "", lista = "") {
    if (Array.isArray(valor))
      return valor.map((v) => json(v, nomeDaChave, nomeDaChave));
    if (valor && typeof valor === "object")
      return Object.fromEntries(
        Object.entries(valor).map(([k, v]) => [
          manterTexto(k),
          json(v, k, v && typeof v === "object" ? "" : lista),
        ]),
      );
    if (typeof valor === "number")
      // Número solto com cara de documento (CPF, telefone) não passa.
      return Number.isInteger(valor) && Math.abs(valor) >= 1e8 ? 0 : valor;
    if (typeof valor !== "string" || !valor) return valor;
    if (valor.replace(UUID, "") === "") return uuid(valor);
    const tratamento =
      (nomeDaChave === "nome" && NOME_NA_LISTA[lista]) ||
      tratamentoPeloNome(nomeDaChave);
    if (tratamento === "texto")
      return RESPOSTA_CURTA.test(valor.trim()) ||
        /^\d{4}-\d{2}-\d{2}([T ][\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/.test(valor) ||
        /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(valor)
        ? valor
        : TEXTO_FICTICIO;
    return tratar(tratamento, valor);
  }

  /** Questionário: só resposta fechada fica; a chave (a pergunta) fica. */
  function resposta(valor) {
    if (!valor || typeof valor !== "object" || Array.isArray(valor)) return {};
    return Object.fromEntries(
      Object.entries(valor).map(([chave, r]) => {
        const pergunta = manterTexto(chave);
        if (r === null || typeof r === "boolean") return [pergunta, r];
        const texto = String(r).trim();
        return [
          pergunta,
          texto === "" || RESPOSTA_CURTA.test(texto) ? texto : TEXTO_FICTICIO,
        ];
      }),
    );
  }

  function tratar(tratamento, valor, limite = Infinity) {
    if (valor === null || valor === undefined) return valor;
    switch (tratamento) {
      case "manter":
        return typeof valor === "string" ? manterTexto(valor) : valor;
      case "nome":
        return nome(valor).slice(0, limite);
      case "cpf":
        return cpf(valor);
      case "email":
        return email(valor);
      case "telefone":
        return telefone(valor);
      case "nascimento":
        return nascimento(valor);
      case "uuid":
        return uuid(valor);
      case "codigo":
        return codigo(valor);
      case "hash":
        return hex("hash", valor).slice(0, String(valor).length);
      case "chave-do-candidato":
        return chaveDoCandidato(valor);
      case "texto":
        return String(valor).trim() ? TEXTO_FICTICIO.slice(0, limite) : valor;
      case "nulo":
        return null;
      case "vazio":
        return Array.isArray(valor) ? [] : {};
      case "config":
        return config(valor);
      case "json":
        return json(valor);
      case "resposta":
        return resposta(valor);
      case "desligada":
        return "N";
      case "iniciais":
        return "INITIALS";
      default:
        throw new Error(`Tratamento desconhecido: ${tratamento}`);
    }
  }

  /**
   * Uma linha da tabela. `colunas`: [{ nome, tipo, limite, gerada }], do banco.
   * Coluna gerada não vai (o banco calcula de novo).
   * @returns {Record<string, any>}
   */
  function linha(tabela, colunas, original) {
    const nova = {};
    if (tabela === "public.TB_COORDENACAO") {
      const setor = normalizar(original.NO_COORDENACAO ?? "");
      if (PALAVRA_DE_SETOR.test(setor)) setores.add(setor);
    }
    for (const { nome: coluna, tipo, limite, gerada } of colunas) {
      if (gerada) continue;
      const valor = original[coluna];
      let tratamento = tratamentoDaColuna(tabela, coluna, tipo);
      if (tratamento === "valor-de-configuracao")
        tratamento = CHAVE_SECRETA.test(original.chave) ? "nulo" : "manter";
      if (tratamento === "desligada" && CHAVES_SEM_ROBO.has(original.CO_CHAVE))
        tratamento = "manter";
      nova[coluna] = tratar(tratamento, valor, limite ?? Infinity);
    }
    return nova;
  }

  /**
   * A última trava: procura na linha PRONTA qualquer identidade que entrou.
   * Devolve o tipo do que achou (nunca o valor) ou null.
   */
  function vazamento(textoDaLinha) {
    for (const [achado] of textoDaLinha.matchAll(FORMATO_DE_CPF)) {
      const numero = digitos(achado);
      if (/^0+$/.test(numero)) continue;
      // O CPF fictício sai só com dígitos: um com pontuação é sempre de verdade.
      if (achado !== numero || vistos.cpfs.has(numero)) return "cpf";
    }
    for (const achado of textoDaLinha.matchAll(ENDERECO_DE_EMAIL))
      if (!achado[0].endsWith("@exemplo.invalid")) return "e-mail";
    return temNomeReal(textoDaLinha) ? "nome" : null;
  }

  return { linha, vazamento, uuid, email, nome, vistos };
}
