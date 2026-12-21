/*
  A linha do quadro de vagas do edital pelo NOME da vaga: cópia fiel de
  private."FC_TOKENS_VAGA" e private."FC_QUADRO_DA_VAGA" (a regra de
  "FC_QUADRO_DAS_VAGAS" e "FC_CANDIDATAS_DO_QUADRO"), como a de
  python/monitora/classificacao/quadro_da_vaga.py. Quem mudar uma muda as
  outras: as três são conferidas contra as saídas do banco guardadas em
  tests/fixtures/quadro-da-vaga/casos-do-banco.json.

  Serve à vaga que o banco não liga ao quadro (TA_VAGA_QUADRO_EDITAL só recebe
  vaga de código numérico): a do aprovado do Cebraspe, cujo código é o próprio
  nome ("CARGO 1: … - CEARÁ").

  Semântica do Postgres reproduzida: o "em excel" e o parêntese sem fim trocam
  só a primeira ocorrência (sem 'g'), `.` casa quebra de linha e `$` é o fim do
  texto; a UF colada e o parêntese sem fim são tratados antes do lower(); só as
  letras do translate perdem o acento, o resto vira separador.
*/

const EXCEL = /\s+em\s+excel[\s\S]*$/i;
const PARENTESE_SEM_FIM = /\([^)]*$/;
// Letra minúscula + sigla de UF no fim da palavra: "OtoniMG" -> "Otoni MG".
const UF_COLADA =
  /([a-záàâãäéèêëíìîïóòôõöúùûüç])(AC|AL|AM|AP|BA|CE|DF|ES|GO|MA|MG|MS|MT|PA|PB|PE|PI|PR|RJ|RN|RO|RR|RS|SC|SE|SP|TO)(?![A-Za-zÀ-ÿ0-9])/g;
const PARENTESES = /\([^)]*\)/g;
// "Pará" (o estado) vira a sigla "pa" antes de perder o acento: sem acento seria a preposição "para".
const PARA_ESTADO =
  /(^|[^a-z0-9áàâãäéèêëíìîïóòôõöúùûüç])pará(?=[^a-z0-9áàâãäéèêëíìîïóòôõöúùûüç]|$)/g;
const SEPARADOR = /[^a-z0-9]+/g;
const NUMERO = /^\d+$/;
const COM_ACENTO = "áàâãäéèêëíìîïóòôõöúùûüç";
const SEM_ACENTO = "aaaaaeeeeiiiiooooouuuuc";
const VAZIAS = new Set([
  "a",
  "as",
  "o",
  "os",
  "e",
  "de",
  "do",
  "da",
  "dos",
  "das",
  "em",
  "no",
  "na",
  "para",
]);
const SOBRAS_ACEITAS = new Set(["vaga", "vagas", "cadastro", "reserva", "cr"]);

/** private."FC_TOKENS_VAGA": as palavras do nome, "Pará" como "pa", sem acento nem palavras vazias. */
export function tokensDaVaga(texto: unknown): ReadonlySet<string> {
  const t = (typeof texto === "string" ? texto : "")
    .replace(EXCEL, "")
    .replace(PARENTESE_SEM_FIM, " ")
    .replace(UF_COLADA, "$1 $2")
    .replace(PARENTESES, " ")
    .toLowerCase()
    .replace(PARA_ESTADO, "$1pa")
    .replace(/./gsu, (c) => {
      const i = COM_ACENTO.indexOf(c);
      return i < 0 ? c : (SEM_ACENTO[i] ?? c);
    })
    .replace(SEPARADOR, " ");
  return new Set(t.split(" ").filter((p) => p && !VAZIAS.has(p)));
}

export interface LinhaEmTokens {
  id: string;
  cargo: ReadonlySet<string>;
  lotacao: ReadonlySet<string>;
}

/** As linhas do quadro já em tokens (uma vez por linha, não por vaga). */
export const linhasEmTokens = (
  linhas: readonly { id?: unknown; cargo?: unknown; lotacao?: unknown }[],
): LinhaEmTokens[] =>
  linhas.map((l) => ({
    id: String(l.id),
    cargo: tokensDaVaga(l.cargo),
    lotacao: tokensDaVaga(l.lotacao),
  }));

const contido = (parte: ReadonlySet<string>, todo: ReadonlySet<string>) =>
  [...parte].every((t) => todo.has(t));

/**
 * private."FC_QUADRO_DA_VAGA": a linha cujo cargo inteiro está no nome (o cargo
 * mais específico; entre as do mesmo cargo, a lotação mais específica no nome),
 * ou null quando não sobra uma só.
 */
export function linhaPeloNome(
  linhas: readonly LinhaEmTokens[],
  nome: unknown,
): string | null {
  const n = tokensDaVaga(nome);
  const doCargo = linhas
    .filter((l) => l.cargo.size > 0 && contido(l.cargo, n))
    .map((l) => {
      // O que sobra do nome além do cargo não pode contradizer a lotação da linha.
      const sobra = [...n].filter(
        (t) => !l.cargo.has(t) && !NUMERO.test(t) && !SOBRAS_ACEITAS.has(t),
      );
      return {
        id: l.id,
        nc: l.cargo.size,
        nl: l.lotacao.size,
        lotacao: l.lotacao.size > 0 && contido(l.lotacao, n),
        compativel:
          l.lotacao.size === 0 || sobra.every((t) => l.lotacao.has(t)),
      };
    });
  if (!doCargo.length) return null;
  const maior = Math.max(...doCargo.map((c) => c.nc));
  const melhor = doCargo.filter((c) => c.nc === maior);
  const comLotacao = melhor.filter((c) => c.lotacao);
  const maiorLotacao = Math.max(0, ...comLotacao.map((c) => c.nl));
  const maisEspecificas = comLotacao.filter((c) => c.nl === maiorLotacao);
  if (maisEspecificas.length === 1) return maisEspecificas[0]?.id ?? null;
  if (!maisEspecificas.length && melhor.length === 1 && melhor[0]?.compativel)
    return melhor[0].id;
  return null;
}
