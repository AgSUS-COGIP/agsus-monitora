"""
As regras das conferências de consistência, sem rede e sem banco: entram os
dados das RPCs de leitura (conferencia_ler_*), saem avisos.

Cada aviso é UM por conferência + escopo (edital, área ou vaga), com a
quantidade de casos, até 20 exemplos e TODOS os casos (até 5000) SÓ com ids,
códigos, o tipo da referência (aprovado, entrevista, lista, ajuste, vaga) e o
dado que motivou o aviso (datas, notas, corte, teto) — nunca nome, CPF ou
e-mail (o banco também recusa). Nome, edital, vaga e situação a tela busca no
registro (análise, aprovado, entrevista…), com a permissão de quem lê
(listar_casos_aviso_conferencia, 20261007240000).
O resumo é montado aqui, com contagens e números de edital.

Testes: tests/python/test_conferencias.py.
"""

import math
import re
import unicodedata
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from catalogo import CATALOGO

from monitora.avaliacao_documental.pontuacao import conferir_ficha
from monitora.classificacao.quadro_da_vaga import preparar_quadros, quadro_da_vaga
from monitora.fuso import hoje_em_brasilia

MAX_EXEMPLOS = 20
MAX_CASOS = 5000
TOLERANCIA = 0.01
VARIACAO_BRUSCA = 0.5
_EXEMPLO_SEGURO = re.compile(r"^[A-Za-z0-9._:/-]{1,80}$")
_ONZE_DIGITOS = re.compile(r"\d{11}")
_ESCOPO_SEGURO = re.compile(r"[^A-Za-z0-9._:/|-]")
_UUID = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
_CHAVE_DO_DETALHE = re.compile(r"^[a-z_]{1,30}$")
_VALOR_DO_DETALHE = re.compile(r"^[A-Za-z0-9._:/-]{0,40}$")
# O que a referência do caso identifica (TB_CASO_AVISO_CONFERENCIA.TP_REFERENCIA).
TIPOS_DE_REFERENCIA = frozenset(
    {"candidato_aprovado", "entrevista", "lista_classificacao", "ajuste_recurso", "vaga", "vaga_empregare"}
)
# Situações do edital (TB_MONITORAMENTO_INDIGENA.status, já com a situação manual aplicada) que
# tiram o edital das conferências por edital: o processo acabou e não há o que acertar. "Suspenso"
# continua conferido (o processo volta). Sem minúscula/acento: "Concluído" e "concluido" valem.
SITUACOES_FORA_DA_CONFERENCIA = frozenset({"concluido", "cancelado", "encerrado"})


# ── Utilidades ──────────────────────────────────────────────────────────────


def edital_conferido(edital):
    """Se o edital (do contexto: {ativo, status, ...}) entra nas conferências por edital: ativo e
    sem situação de fim (SITUACOES_FORA_DA_CONFERENCIA). Sem "status" (contexto antigo, antes de
    20261106170000), vale só o "ativo"."""
    edital = edital or {}
    if not edital.get("ativo"):
        return False
    situacao = unicodedata.normalize("NFKD", str(edital.get("status") or "")).encode("ascii", "ignore").decode()
    return situacao.strip().lower() not in SITUACOES_FORA_DA_CONFERENCIA


def numero(valor):
    """Número ou None (texto vazio, nulo, NaN)."""
    if valor is None or valor == "":
        return None
    try:
        n = float(valor)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(n) else n


def dia(valor):
    """date de 'AAAA-MM-DD…' (ou date/datetime); None se não der."""
    if isinstance(valor, datetime):
        return valor.date()
    if isinstance(valor, date):
        return valor
    texto = str(valor or "")[:10]
    try:
        return date.fromisoformat(texto)
    except ValueError:
        return None


def momento(valor):
    """datetime com fuso de um timestamptz do Postgres; None se não der."""
    if not valor:
        return None
    try:
        return datetime.fromisoformat(str(valor).replace("Z", "+00:00"))
    except ValueError:
        return None


def hora(valor):
    try:
        return time.fromisoformat(str(valor)[:8])
    except ValueError:
        return None


def exemplo_seguro(valor):
    """O exemplo só entra se for id ou código (sem espaço, @ ou 11 dígitos)."""
    texto = str(valor if valor is not None else "").strip()
    if not _EXEMPLO_SEGURO.match(texto) or _ONZE_DIGITOS.search(texto):
        return None
    return texto


def _texto_do_numero(valor):
    """O número escrito como o banco o lê no jsonb (sem expoente: 1e20 tem 21 dígitos)."""
    return format(Decimal(repr(valor)), "f") if isinstance(valor, float) else str(valor)


def numero_seguro(valor):
    """
    O número do detalhe, ou None. O banco confere 11 dígitos seguidos em todo valor
    do detalhe, número também, e recusa o lote inteiro: a dízima de um numeric sem
    escala (59.333333333333336) vai com 4 casas; o que segue com cara de CPF (ou
    NaN/infinito, que não são JSON) sai.
    """
    if isinstance(valor, float):
        if not math.isfinite(valor):
            return None
        if _ONZE_DIGITOS.search(_texto_do_numero(valor)):
            valor = round(valor, 4)
    return None if _ONZE_DIGITOS.search(_texto_do_numero(valor)) else valor


def detalhe_seguro(detalhe):
    """Só chaves simples e valores número, booleano ou texto de identificador (datas, códigos)."""
    saida = {}
    for chave, valor in (detalhe or {}).items():
        if not _CHAVE_DO_DETALHE.match(str(chave)) or valor is None:
            continue
        if isinstance(valor, bool):
            saida[chave] = valor
        elif isinstance(valor, (int, float)):
            numero_ok = numero_seguro(valor)
            if numero_ok is not None:
                saida[chave] = numero_ok
        else:
            texto = valor.isoformat() if isinstance(valor, (date, datetime)) else str(valor).strip()
            if _VALOR_DO_DETALHE.match(texto) and not _ONZE_DIGITOS.search(texto):
                saida[chave] = texto
    return saida


def caso_seguro(caso):
    """
    O caso como o banco aceita: análise (uuid), código do candidato, outra
    referência, o tipo dela e o detalhe. None se não sobrar nenhum identificador.
    """
    caso = caso or {}
    analise = str(caso.get("analise") or "").strip()
    saida = {}
    if _UUID.match(analise):
        saida["analise"] = analise
    for campo in ("codigo", "referencia"):
        seguro = exemplo_seguro(caso.get(campo)) if caso.get(campo) is not None else None
        if seguro:
            saida[campo] = seguro
    if not saida:
        return None
    if caso.get("tipo") in TIPOS_DE_REFERENCIA and (saida.get("referencia") or caso["tipo"] == "entrevista"):
        saida["tipo"] = caso["tipo"]
    detalhe = detalhe_seguro(caso.get("detalhe"))
    if detalhe:
        saida["detalhe"] = detalhe
    return saida


def escopo_de(tipo, identificador):
    ident = _ESCOPO_SEGURO.sub("-", str(identificador or "sem")).strip("-")[:170] or "sem"
    return f"{tipo}:{ident}"


def plural(n, singular, varios):
    return f"{n} {singular if n == 1 else varios}"


class Acumulador:
    """Junta os casos de cada conferência + escopo num aviso só."""

    def __init__(self, editais=None):
        self._avisos = {}
        self._editais = editais or {}

    def numero_do_edital(self, edital):
        return (self._editais.get(edital) or {}).get("numero") or "sem número"

    def area_do_edital(self, edital):
        return (self._editais.get(edital) or {}).get("area")

    def anotar(self, codigo, *, edital=None, area=None, escopo=None, exemplo=None, quantidade=1, extra=None, caso=None):
        """
        Soma o caso ao aviso. `caso` ({analise, codigo, referencia, detalhe})
        diz como a tela acha o caso; sem ele, o exemplo vira a referência.
        """
        if codigo not in CATALOGO:
            raise KeyError(codigo)
        area = area or self.area_do_edital(edital)
        if escopo is None:
            escopo = escopo_de("edital", edital) if edital else escopo_de("area", area or "sem-area")
        chave = (codigo, escopo)
        aviso = self._avisos.get(chave)
        if aviso is None:
            modulo, gravidade, _titulo = CATALOGO[codigo]
            aviso = self._avisos[chave] = {
                "conferencia": codigo,
                "escopo": escopo,
                "gravidade": gravidade,
                "modulo": modulo,
                "area": area,
                "edital": edital,
                "quantidade": 0,
                "exemplos": [],
                "casos": [],
                "extra": dict(extra or {}),
                "_chaves": set(),
            }
        aviso["quantidade"] += quantidade
        self.acrescentar(aviso, exemplo, caso)
        return aviso

    @staticmethod
    def acrescentar_exemplo(aviso, exemplo):
        """Mais um exemplo (até 20, sem repetir), sem caso."""
        seguro = exemplo_seguro(exemplo) if exemplo is not None else None
        if seguro and seguro not in aviso["exemplos"] and len(aviso["exemplos"]) < MAX_EXEMPLOS:
            aviso["exemplos"].append(seguro)

    @staticmethod
    def acrescentar(aviso, exemplo=None, caso=None):
        """Mais um exemplo (até 20) e mais um caso (até 5000, sem repetir) no aviso."""
        Acumulador.acrescentar_exemplo(aviso, exemplo)
        bruto = caso if caso is not None else ({"referencia": exemplo} if exemplo is not None else None)
        limpo = caso_seguro(bruto) if bruto is not None else None
        if not limpo or len(aviso["casos"]) >= MAX_CASOS:
            return
        chave = (limpo.get("analise"), limpo.get("codigo"), limpo.get("referencia"))
        if chave in aviso["_chaves"]:
            return
        aviso["_chaves"].add(chave)
        aviso["casos"].append(limpo)

    def avisos(self, resumir):
        """Lista final, com o resumo de cada aviso (resumir(aviso, numero_do_edital) → texto)."""
        saida = []
        for aviso in self._avisos.values():
            texto = resumir(aviso, self.numero_do_edital(aviso["edital"]))
            final = {k: v for k, v in aviso.items() if k not in ("extra", "_chaves")}
            final["resumo"] = texto[:300]
            saida.append(final)
        return saida


# ── Resumos (sem dado pessoal: contagens e números de edital) ───────────────


def resumir(aviso, numero_do_edital):
    n = aviso["quantidade"]
    extra = aviso["extra"]
    onde = f"no edital {numero_do_edital}" if aviso["edital"] else "na área"
    c = aviso["conferencia"]
    if c == "ANALISE_APROVADA_ABAIXO_DO_CORTE":
        return f"{plural(n, 'análise aprovada', 'análises aprovadas')} com nota abaixo de {extra.get('corte')} {onde}."
    if c == "ANALISE_NOTA_DIFERENTE_DA_SOMA":
        return f"{plural(n, 'análise', 'análises')} com nota final diferente da soma das parciais {onde}."
    if c == "ANALISE_EXPERIENCIA_ACIMA_DO_TETO":
        return f"{plural(n, 'análise', 'análises')} com experiência acima de {extra.get('teto')} {onde}."
    if c == "ANALISE_DATA_INVALIDA":
        return f"{plural(n, 'análise', 'análises')} com data no futuro ou antes da inscrição {onde}."
    if c == "ANALISE_FICHA_CONTA_DIVERGENTE":
        return f"{plural(n, 'ficha concluída', 'fichas concluídas')} com a conta gravada diferente da regra {onde}."
    if c == "ANALISE_EM_DOIS_EDITAIS":
        return f"{plural(n, 'candidato', 'candidatos')} com análise em mais de um edital ativo."
    if c == "ENTREVISTA_SEM_NOTA_APOS_DATA":
        return f"{plural(n, 'convocado', 'convocados')} sem nota depois da data da entrevista {onde}."
    if c == "ENTREVISTA_NOTA_FORA_DA_ESCALA":
        return f"{plural(n, 'nota', 'notas')} de avaliador fora da escala do roteiro {onde}."
    if c == "ENTREVISTA_FORA_DA_CONVOCACAO":
        return f"{plural(n, 'convocado', 'convocados')} que não está na lista de convocação vigente {onde}."
    if c == "ENTREVISTA_HORARIO_DUPLICADO":
        return f"{plural(n, 'candidato', 'candidatos')} com mais de um horário de entrevista {onde}."
    if c == "CLASSIFICACAO_LISTA_FINAL_DESATUALIZADA":
        return f"A lista final {onde} foi gerada antes da última mudança nas análises: gere de novo."
    if c == "CLASSIFICACAO_EMPATE_PENDENTE":
        return f"{plural(n, 'empate', 'empates')} sem desempate registrado na última lista {onde}."
    if c == "CLASSIFICACAO_VAGA_SEM_QUADRO":
        return f"{plural(n, 'vaga', 'vagas')} das análises sem linha no quadro de vagas {onde}."
    if c == "CLASSIFICACAO_VAGA_QUADRO_AMBIGUO":
        return f"{plural(n, 'vaga', 'vagas')} das análises com mais de uma linha possível no quadro de vagas {onde}."
    if c == "CLASSIFICACAO_AJUSTE_APOS_LISTA":
        return f"{plural(n, 'ajuste', 'ajustes')} de recurso aprovado depois da última lista {onde}."
    if c == "APROVADOS_CONTRATADO_DUPLICADO":
        return (
            f"{plural(n, 'pessoa contratada', 'pessoas contratadas')} com mais de uma matrícula no mesmo edital: "
            "confira com a equipe de contratação qual vínculo vale."
        )
    if c == "APROVADOS_MESMA_MATRICULA_EM_DUAS_LINHAS":
        return (
            f"{plural(n, 'contratação marcada', 'contratações marcadas')} em mais de uma lista com a mesma matrícula, "
            "sem decisão do sistema: "
            'marque a linha pela qual a pessoa não foi contratada como "Contratado em outra lista".'
        )
    if c == "APROVADOS_CONVOCADO_SEM_DESFECHO":
        return (
            f"{plural(n, 'convocado', 'convocados')} há mais de {extra.get('dias')} dias sem desfecho "
            f"nem admissão no RH {onde}."
        )
    if c == "APROVADOS_ADMITIDO_COM_STATUS_DESATUALIZADO":
        return (
            f"{plural(n, 'pessoa admitida', 'pessoas admitidas')} no RH sem o status Contratado na lista de "
            f"aprovados {onde}."
        )
    if c == "CLASSIFICACAO_CONVOCACAO_REGRA_ANTERIOR":
        return (
            f"A convocação para entrevista {onde} foi gerada com a versão {extra.get('lista')} da regra; "
            f"a vigente é a {extra.get('vigente')}."
        )
    if c == "APROVADOS_PENDENCIA_DA_PUBLICACAO":
        return f"{plural(n, 'pessoa', 'pessoas')} da lista anterior ainda para revisão depois da publicação {onde}."
    if c == "EDITAL_CRONOGRAMA_ENCERRADO":
        fim = extra.get("fim")
        quando = f" em {fim.strftime('%d/%m/%Y')}" if isinstance(fim, date) else ""
        status = extra.get("status") or "sem status"
        return (
            f"O cronograma do edital {numero_do_edital} terminou{quando}, mas o status ainda é "
            f'"{status[:40]}": confira e marque "Concluído" no edital.'
        )
    if c == "CARGA_VARIACAO_BRUSCA":
        return (
            f"Vaga {extra.get('vaga')}: candidatos foram de {extra.get('antes')} para {extra.get('depois')} "
            f"na última carga da Empregare."
        )
    return f"{n} casos."


# ── Análises ────────────────────────────────────────────────────────────────


def conferir_analises(paginas, contexto, acumulador):
    """
    paginas: iterável de listas de linhas de conferencia_ler_analises.
    contexto: conferencia_ler_contexto (editais, regras, hoje).
    """
    hoje = dia(contexto.get("hoje")) or hoje_em_brasilia()
    editais = {e["id"]: e for e in contexto.get("editais") or []}
    regras = {r["edital"]: r for r in contexto.get("regras") or []}
    editais_por_codigo = defaultdict(set)
    areas_por_codigo = defaultdict(set)

    for linhas in paginas:
        for a in linhas:
            edital = a.get("edital")
            area = a.get("area")
            ident = a.get("id")
            regra = regras.get(edital) or {}
            nota = numero(a.get("nota"))

            corte = numero(regra.get("nota_minima"))
            aprovada = str(a.get("status") or "").strip().lower().startswith("aprovad")
            if aprovada and corte is not None and nota is not None and nota < corte - 1e-9:
                acumulador.anotar(
                    "ANALISE_APROVADA_ABAIXO_DO_CORTE",
                    edital=edital,
                    area=area,
                    exemplo=ident,
                    extra={"corte": f"{corte:g}"},
                    caso={"analise": ident, "detalhe": {"nota": nota, "corte": corte}},
                )

            # Só com as 4 parciais. Parcial vazia NÃO vale 0: no ensaio de 17/11/2026, tratar vazio como 0
            # acusava 3.991 análises em 23 editais (3.350 aprovadas), com diferença fixa por edital (+9,
            # -2, -6): nessas planilhas a nota final não é a soma das quatro colunas.
            partes = [numero(a.get(c)) for c in ("formacao", "cursos", "experiencia", "etnico")]
            if nota is not None and all(p is not None for p in partes) and abs(sum(partes) - nota) > TOLERANCIA:
                acumulador.anotar(
                    "ANALISE_NOTA_DIFERENTE_DA_SOMA",
                    edital=edital,
                    area=area,
                    exemplo=ident,
                    caso={"analise": ident, "detalhe": {"nota": nota, "soma": round(sum(partes), 4)}},
                )

            teto = numero(regra.get("teto_experiencia"))
            experiencia = numero(a.get("experiencia"))
            if teto is not None and experiencia is not None and experiencia > teto + 1e-9:
                acumulador.anotar(
                    "ANALISE_EXPERIENCIA_ACIMA_DO_TETO",
                    edital=edital,
                    area=area,
                    exemplo=ident,
                    extra={"teto": f"{teto:g}"},
                    caso={"analise": ident, "detalhe": {"experiencia": experiencia, "teto": teto}},
                )

            # A inscrição é a 1ª candidatura do candidato nas vagas do MESMO edital (conferencia_ler_analises,
            # 20261117…): sem candidatura no edital, só a data no futuro é conferida.
            data_analise = dia(a.get("data_analise"))
            inscricao = dia(a.get("inscricao"))
            if data_analise and (data_analise > hoje or (inscricao and data_analise < inscricao)):
                acumulador.anotar(
                    "ANALISE_DATA_INVALIDA",
                    edital=edital,
                    area=area,
                    exemplo=ident,
                    caso={
                        "analise": ident,
                        "detalhe": {
                            "data_analise": data_analise,
                            "inscricao": inscricao,
                            "motivo": "futuro" if data_analise > hoje else "antes_da_inscricao",
                        },
                    },
                )

            codigo = a.get("codigo")
            if codigo and edital and edital_conferido(editais.get(edital)):
                editais_por_codigo[codigo].add(edital)
                if area:
                    areas_por_codigo[codigo].add(area)

    for codigo, conjunto in editais_por_codigo.items():
        if len(conjunto) < 2:
            continue
        for area in sorted(areas_por_codigo[codigo]) or [None]:
            acumulador.anotar(
                "ANALISE_EM_DOIS_EDITAIS",
                area=area,
                exemplo=codigo,
                caso={"codigo": codigo, "detalhe": {"editais": len(conjunto)}},
            )


# ── Fichas da avaliação documental (a conta gravada) ────────────────────────


def _campos_da_divergencia(diferencas):
    """Os campos divergentes, num texto de identificador ("nota_final/parecer"), até 40 caracteres."""
    texto = ""
    for campo in (d.get("campo") for d in diferencas):
        proximo = f"{texto}/{campo}" if texto else str(campo)
        if len(proximo) > 40:
            break
        texto = proximo
    return texto


def conferir_fichas(paginas, acumulador):
    """
    paginas: iterável das páginas de conferencia_ler_fichas ({linhas, regras}).

    Refaz a conta de cada ficha concluída com a versão da regra com que foi
    concluída (pontuacao.conferir_ficha, a mesma de calcularAvaliacao da tela)
    e avisa quando o resultado, as notas, as parciais ou o parecer gravados
    (TB_FICHA_ANALISE) não batem: o banco só valida a estrutura e os limites
    do que a tela manda. A nota mínima é a que a conta gravou (a da regra de
    classificação na hora da conclusão) e, sem ela, a de agora.
    A ficha importada da planilha (DS_LANCAMENTO.importada_da_planilha) fica de fora: a análise foi
    feita lá, sem itens marcados, e a conta da regra daria sempre diferente (como em
    revisao_das_fichas.fichas_com_pendencia).
    """
    for pagina in paginas:
        pagina = pagina or {}
        regras_da_pagina = {
            (r.get("regra"), r.get("versao")): r.get("configuracao") for r in pagina.get("regras") or []
        }
        for f in pagina.get("linhas") or []:
            lancamento = f.get("lancamento") if isinstance(f.get("lancamento"), dict) else {}
            if isinstance(lancamento.get("importada_da_planilha"), dict):
                continue
            resultado = f.get("resultado") if isinstance(f.get("resultado"), dict) else {}
            documental = f.get("documental") if isinstance(f.get("documental"), dict) else {}
            minima = resultado.get("nota_minima") if "nota_minima" in resultado else documental.get("nota_minima")
            opcoes = {"notaMinima": minima, "cotas": documental.get("cotas")}
            if "nota_minima" not in resultado:
                opcoes["notaMinimaPorNivel"] = documental.get("nota_minima_por_nivel") or {}
            regra = regras_da_pagina.get((f.get("regra"), f.get("versao_regra")))
            try:
                if not isinstance(regra, dict):
                    raise ValueError("regra da ficha ausente")
                diferencas = conferir_ficha(regra, lancamento, {**resultado, "parecer": f.get("parecer") or ""}, opcoes)
            except Exception:
                diferencas = [{"campo": "erro_na_conta"}]
            if not diferencas:
                continue
            nota = next((d for d in diferencas if d.get("campo") == "nota_final"), None)
            detalhe = {"campos": _campos_da_divergencia(diferencas)}
            if nota:
                detalhe["nota_gravada"] = numero(nota.get("gravado"))
                detalhe["nota_recalculada"] = numero(nota.get("recalculado"))
            caso = {"analise": f.get("analise"), "detalhe": detalhe}
            if not f.get("analise"):
                caso["referencia"] = f.get("ficha")
            acumulador.anotar(
                "ANALISE_FICHA_CONTA_DIVERGENTE",
                edital=f.get("edital"),
                area=f.get("area"),
                exemplo=f.get("analise") or f.get("ficha"),
                caso=caso,
            )


# ── Entrevistas ─────────────────────────────────────────────────────────────


def _na_escala(nota, maxima, roteiro):
    if nota < -1e-9 or (maxima is not None and nota > maxima + 1e-9):
        return False
    escala = (roteiro or {}).get("escala") or "FAIXA"
    if escala == "LISTA":
        permitidas = [numero(v) for v in (roteiro.get("permitidas") or [])]
        permitidas = [v for v in permitidas if v is not None]
        return not permitidas or any(abs(nota - v) < 1e-6 for v in permitidas)
    if escala == "NIVEIS":
        niveis = [numero(v) for v in (roteiro.get("niveis") or [])]
        niveis = [v for v in niveis if v is not None]
        return not niveis or any(abs(nota - v) < 1e-6 for v in niveis)
    passo = numero((roteiro or {}).get("passo"))
    if passo and passo > 0:
        razao = nota / passo
        return abs(razao - round(razao)) < 1e-6
    return True


def conferir_entrevistas(dados, contexto, acumulador):
    hoje = dia(contexto.get("hoje")) or hoje_em_brasilia()
    entrevistas = dados.get("entrevistas") or []
    por_candidato = defaultdict(list)
    for e in entrevistas:
        if e.get("edital") and e.get("analise"):
            por_candidato[(e["edital"], e["analise"])].append(e)

    # Convocado sem nota depois da data marcada na agenda.
    for g in dados.get("agenda") or []:
        data = dia(g.get("data"))
        if not data or data >= hoje:
            continue
        for e in por_candidato.get((g.get("edital"), g.get("analise")), []):
            if numero(e.get("nota")) is None and e.get("compareceu") != "N":
                acumulador.anotar(
                    "ENTREVISTA_SEM_NOTA_APOS_DATA",
                    edital=g.get("edital"),
                    area=g.get("area"),
                    exemplo=g.get("analise"),
                    caso={"analise": g.get("analise"), "detalhe": {"data_entrevista": data}},
                )
                break

    # Nota de avaliador fora da escala do roteiro.
    competencias = {c["id"]: c for c in dados.get("competencias") or []}
    roteiros = {r["id"]: r for r in dados.get("roteiros") or []}
    entrevista_por_id = {e["id"]: e for e in entrevistas}
    for v in dados.get("avaliacoes") or []:
        nota = numero(v.get("nota"))
        competencia = competencias.get(v.get("competencia"))
        entrevista = entrevista_por_id.get(v.get("entrevista"))
        if nota is None or not competencia or not entrevista:
            continue
        if not _na_escala(nota, numero(competencia.get("maxima")), roteiros.get(competencia.get("roteiro"))):
            acumulador.anotar(
                "ENTREVISTA_NOTA_FORA_DA_ESCALA",
                edital=entrevista.get("edital"),
                area=entrevista.get("area"),
                exemplo=entrevista.get("id"),
                caso={
                    "analise": entrevista.get("analise"),
                    "referencia": entrevista.get("id"),
                    "tipo": "entrevista",
                    "detalhe": {"nota": nota, "maxima": numero(competencia.get("maxima"))},
                },
            )

    # Convocado pelo sistema que não está na lista de convocação vigente.
    convocacao = {c["edital"]: set(c.get("analises") or []) for c in dados.get("convocacao") or []}
    for e in entrevistas:
        if e.get("origem") != "sistema" or not e.get("edital") or not e.get("analise"):
            continue
        if e["analise"] not in convocacao.get(e["edital"], set()):
            acumulador.anotar(
                "ENTREVISTA_FORA_DA_CONVOCACAO",
                edital=e["edital"],
                area=e.get("area"),
                exemplo=e["analise"],
                caso={"analise": e["analise"]},
            )

    # Dois horários: duas entrevistas ativas no mesmo edital para a mesma análise…
    for (edital, analise), lista in por_candidato.items():
        if len(lista) > 1:
            acumulador.anotar(
                "ENTREVISTA_HORARIO_DUPLICADO",
                edital=edital,
                area=lista[0].get("area"),
                exemplo=analise,
                caso={"analise": analise, "detalhe": {"horarios": len(lista)}},
            )
    # …ou o mesmo candidato (código) em horários que se cruzam em editais diferentes.
    por_codigo_e_dia = defaultdict(list)
    for g in dados.get("agenda") or []:
        if g.get("codigo") and dia(g.get("data")):
            por_codigo_e_dia[(g["codigo"], dia(g["data"]))].append(g)
    for (codigo, _data), lista in por_codigo_e_dia.items():
        if len({g.get("edital") for g in lista}) < 2:
            continue
        cruzam = False
        for i, a in enumerate(lista):
            for b in lista[i + 1 :]:
                ia, fa, ib, fb = hora(a.get("inicio")), hora(a.get("fim")), hora(b.get("inicio")), hora(b.get("fim"))
                if a.get("edital") != b.get("edital") and ia and fa and ib and fb and ia < fb and ib < fa:
                    cruzam = True
        if cruzam:
            for area in sorted({g.get("area") for g in lista if g.get("area")}) or [None]:
                acumulador.anotar("ENTREVISTA_HORARIO_DUPLICADO", area=area, exemplo=codigo, caso={"codigo": codigo})


# ── Classificação ───────────────────────────────────────────────────────────


class AnalisesDaClassificacao:
    """
    O que a conferência da classificação usa das análises, tirado das MESMAS páginas de
    conferencia_ler_analises (antes o banco relia a tabela inteira em conferencia_ler_classificacao
    e procurava a linha do quadro de cada vaga lá: 12 a 15 s; 20261103181500):
      alteradas  edital -> a última atualização das análises dele (max de `atualizado`);
      vagas      (edital, área, código da vaga, nome da vaga) distintos, das análises com nome de vaga.
    `completa` só fica verdadeira quando todas as páginas passaram: com o módulo das análises
    interrompido, a classificação não confere vaga nenhuma (falha, e os avisos dela ficam como estão).
    """

    def __init__(self):
        self.alteradas = {}
        self.vagas = set()
        self.completa = False

    def anotar(self, linha):
        edital = linha.get("edital")
        if not edital:
            return
        quando = momento(linha.get("atualizado"))
        if edital not in self.alteradas or (
            quando and (self.alteradas[edital] is None or quando > self.alteradas[edital])
        ):
            self.alteradas[edital] = quando
        if linha.get("nome_vaga") is not None:
            self.vagas.add((edital, linha.get("area"), linha.get("vaga"), linha["nome_vaga"]))

    def paginas(self, paginas):
        """As páginas como vieram, anotando cada linha; no fim, completa."""
        for linhas in paginas:
            for linha in linhas:
                self.anotar(linha)
            yield linhas
        self.completa = True


def vagas_sem_quadro(analises, quadros, editais, vinculos=None):
    """As vagas das análises de edital conferido (edital_conferido) sem uma linha do quadro de vagas, em ordem estável.

    O vínculo da vaga (TA_VAGA_QUADRO_EDITAL, 20261118120000) vem antes das palavras: CONFIRMADO tem linha;
    AUSENTE MANUAL sem pendência é "a equipe confirmou que não há linha" (sem aviso); AMBIGUO sai com
    situacao AMBIGUO e as candidatas; o resto, AUSENTE (com a pendência, quando a linha escolhida saiu do
    quadro). Vaga sem vínculo: a regra de private."FC_QUADRO_DA_VAGA" (monitora.classificacao.quadro_da_vaga).
    """
    por_edital = preparar_quadros(quadros)
    por_vaga = {(v.get("edital"), str(v.get("vaga"))): v for v in vinculos or []}
    saida = []
    for edital, area, codigo, nome in sorted(analises.vagas, key=lambda v: tuple(str(x) for x in v)):
        if not edital_conferido(editais.get(edital)):
            continue
        base = {"edital": edital, "area": area, "vaga": codigo or "sem-codigo"}
        vinculo = por_vaga.get((edital, str(codigo).strip())) if codigo else None
        if vinculo is None:
            if quadro_da_vaga(por_edital.get(edital), nome) is None:
                saida.append({**base, "situacao": "AUSENTE"})
            continue
        situacao = vinculo.get("situacao")
        if situacao == "CONFIRMADO":
            continue
        if situacao == "AMBIGUO":
            saida.append({**base, "situacao": "AMBIGUO", "candidatas": vinculo.get("candidatas") or []})
        elif vinculo.get("origem") != "MANUAL" or vinculo.get("pendencia"):
            saida.append({**base, "situacao": "AUSENTE", "pendencia": vinculo.get("pendencia")})
    return saida


def _convocacao_com_regra_anterior(listas, versoes, editais, acumulador):
    """
    A CONVOCACAO vigente (a última gerada do edital) feita com uma versão da regra de classificação
    anterior à vigente: os convocados para a entrevista saíram de uma regra que mudou (o 93/2026 foi
    convocado em 09/10 pela v1, e a vigente é a v5). Só edital conferido (edital_conferido), com a
    versão da lista (conferencia_ler_listas_e_quadros.versao_regra, 20261117…) e a vigente
    (conferencia_ler_contexto.regras.versao).
    """
    for lista in listas:
        edital = lista.get("edital")
        if lista.get("tipo") != "CONVOCACAO" or not edital_conferido(editais.get(edital)):
            continue
        da_lista, vigente = numero(lista.get("versao_regra")), numero(versoes.get(edital))
        if da_lista is None or vigente is None or da_lista >= vigente:
            continue
        acumulador.anotar(
            "CLASSIFICACAO_CONVOCACAO_REGRA_ANTERIOR",
            edital=edital,
            area=lista.get("area"),
            exemplo=lista.get("id"),
            extra={"lista": int(da_lista), "vigente": int(vigente)},
            caso={
                "referencia": lista.get("id"),
                "tipo": "lista_classificacao",
                "detalhe": {
                    "versao_lista": int(da_lista),
                    "versao_vigente": int(vigente),
                    "gerada_em": dia(lista.get("gerada_em")),
                },
            },
        )


def conferir_classificacao(dados, acumulador, analises, editais, versoes=None):
    """
    dados: conferencia_ler_listas_e_quadros (listas, ajustes e as linhas ativas do quadro de vagas).
    analises: AnalisesDaClassificacao das páginas de conferencia_ler_analises (já lidas).
    editais: os editais do contexto (id -> {ativo, status, ...}).
    versoes: edital -> versão vigente da regra de classificação (conferencia_ler_contexto.regras).
    """
    if not analises.completa:
        raise RuntimeError("as análises não foram lidas inteiras: a classificação não confere")
    listas = dados.get("listas") or []
    ultima = {(lista.get("edital"), lista.get("tipo")): lista for lista in listas}
    alteradas = analises.alteradas

    for lista in listas:
        edital = lista.get("edital")
        gerada = momento(lista.get("gerada_em"))
        if lista.get("tipo") == "FINAL" and gerada and alteradas.get(edital) and alteradas[edital] > gerada:
            acumulador.anotar(
                "CLASSIFICACAO_LISTA_FINAL_DESATUALIZADA",
                edital=edital,
                area=lista.get("area"),
                exemplo=lista.get("id"),
                caso={"referencia": lista.get("id"), "tipo": "lista_classificacao"},
            )
        pendencias = int(numero(lista.get("pendencias")) or 0)
        if pendencias > 0:
            aviso = acumulador.anotar(
                "CLASSIFICACAO_EMPATE_PENDENTE",
                edital=edital,
                area=lista.get("area"),
                quantidade=pendencias,
                exemplo=lista.get("id"),
                caso={
                    "referencia": lista.get("id"),
                    "tipo": "lista_classificacao",
                    "detalhe": {"pendencias": pendencias},
                },
            )
            for vaga in lista.get("vagas_pendentes") or []:
                Acumulador.acrescentar(aviso, vaga, {"referencia": vaga, "tipo": "vaga"})

    _convocacao_com_regra_anterior(listas, versoes or {}, editais, acumulador)

    for v in vagas_sem_quadro(analises, dados.get("quadros"), editais, dados.get("vinculos")):
        # O detalhe só leva identificador curto (detalhe_seguro): quantas candidatas e se a linha escolhida
        # saiu do quadro; os nomes das linhas estão na fila do Quadro de vagas do edital.
        caso = {"referencia": v.get("vaga"), "tipo": "vaga"}
        if v["situacao"] == "AMBIGUO":
            codigo = "CLASSIFICACAO_VAGA_QUADRO_AMBIGUO"
            caso["detalhe"] = {"candidatas": len(v["candidatas"])}
        else:
            codigo = "CLASSIFICACAO_VAGA_SEM_QUADRO"
            if v.get("pendencia"):
                caso["detalhe"] = {"linha_saiu_do_quadro": True}
        acumulador.anotar(codigo, edital=v.get("edital"), area=v.get("area"), exemplo=v.get("vaga"), caso=caso)

    for j in dados.get("ajustes") or []:
        lista = ultima.get((j.get("edital"), j.get("tipo")))
        aprovado = momento(j.get("aprovado_em"))
        gerada = momento((lista or {}).get("gerada_em"))
        if lista and aprovado and gerada and aprovado > gerada:
            acumulador.anotar(
                "CLASSIFICACAO_AJUSTE_APOS_LISTA",
                edital=j.get("edital"),
                area=j.get("area"),
                exemplo=j.get("id"),
                caso={"referencia": j.get("id"), "tipo": "ajuste_recurso"},
            )


# ── Lista de aprovados ──────────────────────────────────────────────────────


def _um_caso_por_area(codigo, linhas, acumulador, detalhe):
    """Um caso por área: a linha dali é a referência (a tela lista as outras vagas da pessoa)."""
    for area in sorted({c.get("area") for c in linhas if c.get("area")}) or [None]:
        principal = next((c for c in linhas if c.get("area") == area), linhas[0])
        aviso = acumulador.anotar(
            codigo,
            area=area,
            exemplo=principal.get("id"),
            caso={"referencia": principal.get("id"), "tipo": "candidato_aprovado", "detalhe": detalhe},
        )
        for c in linhas:
            if c is not principal:
                Acumulador.acrescentar_exemplo(aviso, c.get("id"))


def _contratado_duplicado(lista, acumulador):
    """
    Crítico: a mesma pessoa com duas ou mais matrículas Contratado no MESMO edital.
    A mesma matrícula em duas linhas é uma contratação só (a conferência de atenção abaixo);
    editais diferentes com matrículas diferentes é recontratação, que sem as datas de admissão
    e desligamento não se distingue de acúmulo: não gera aviso.
    """
    por_edital = defaultdict(list)
    for c in lista:
        por_edital[c.get("edital")].append(c)
    linhas, vinculos = [], 0
    for do_edital in por_edital.values():
        # O vínculo é o hash da matrícula (conferencia_ler_aprovados, 20261024090000). Sem ele
        # (Contratado sempre tem matrícula; só a leitura de antes da migration não o traz), não há
        # como afirmar duas contratações: a linha não conta.
        n = len({c["vinculo"] for c in do_edital if c.get("vinculo")})
        if n >= 2:
            linhas += do_edital
            vinculos = max(vinculos, n)
    if linhas:
        detalhe = {"vagas": len({c.get("id") for c in linhas}), "vinculos": vinculos}
        _um_caso_por_area("APROVADOS_CONTRATADO_DUPLICADO", linhas, acumulador, detalhe)


def _mesma_matricula_em_duas_linhas(candidatos, acumulador):
    """
    Atenção: a mesma matrícula Contratado em mais de uma linha, uma contratação marcada em duas listas.
    Só Contratado conta: a linha "Contratado em outra lista" (20261024120000) — marcada pela equipe ou
    decidida pelo job scripts/aprovados/contratacao.py — é o desfecho do caso, e a leitura
    (conferencia_ler_aprovados) nem a traz. Sobra aqui o que a regra não decide (ambíguo) e a mesma
    matrícula em editais diferentes.
    O par conta UMA vez (antes, entre duas áreas, contava uma em cada: 17/11/2026): o caso fica na
    área da primeira linha (pela área, depois pelo id) e as outras linhas vão nos exemplos.
    """
    por_vinculo = defaultdict(list)
    for c in candidatos:
        if c.get("status") == "Contratado" and c.get("vinculo"):
            por_vinculo[c["vinculo"]].append(c)
    for linhas in por_vinculo.values():
        n = len({c.get("id") for c in linhas})
        if n < 2:
            continue
        ordenadas = sorted(linhas, key=lambda c: (str(c.get("area") or "~"), str(c.get("id") or "")))
        principal = ordenadas[0]
        aviso = acumulador.anotar(
            "APROVADOS_MESMA_MATRICULA_EM_DUAS_LINHAS",
            area=principal.get("area"),
            exemplo=principal.get("id"),
            caso={"referencia": principal.get("id"), "tipo": "candidato_aprovado", "detalhe": {"linhas": n}},
        )
        for c in ordenadas[1:]:
            Acumulador.acrescentar_exemplo(aviso, c.get("id"))


# Situações que já são o desfecho de quem foi admitido (Migração conta como contratado; "Contratado em
# outra lista" é a outra linha da mesma contratação; "Contratado em outro edital" já foi admitido por lá).
SITUACOES_DE_ADMITIDO = frozenset({"Contratado", "Migração", "Contratado em outra lista", "Contratado em outro edital"})


def codigo_do_status(status):
    """O status do aprovado como código do detalhe ("Documentação Rejeitada" → "documentacao_rejeitada"):
    o detalhe só aceita identificador, sem espaço nem acento. Vazio → "sem_status"."""
    texto = unicodedata.normalize("NFKD", str(status or "")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "_", texto.strip().lower()).strip("_") or "sem_status"


def conferir_aprovados(dados, contexto, acumulador, dias_convocado=15):
    """
    dados: conferencia_ler_aprovados. `admitido` (20261117…) diz se a linha tem admissão conciliada com o
    RH (TB_ADMISSAO_CONCILIADA); a leitura traz também a linha admitida com outro status.
      convocado sem desfecho       Convocado há mais de N dias, SEM admissão no RH;
      admitido, status desatualizado  admissão no RH e o status não é de contratado (Convocado,
                                   Desistente, Documentação Rejeitada ou vazio).
    """
    hoje = dia(contexto.get("hoje")) or hoje_em_brasilia()
    limite = hoje - timedelta(days=dias_convocado)
    candidatos = dados.get("candidatos") or []

    contratados = defaultdict(list)
    for c in candidatos:
        if c.get("status") == "Contratado" and c.get("pessoa"):
            contratados[c["pessoa"]].append(c)
        if c.get("admitido") is True and c.get("status") not in SITUACOES_DE_ADMITIDO:
            acumulador.anotar(
                "APROVADOS_ADMITIDO_COM_STATUS_DESATUALIZADO",
                edital=c.get("edital"),
                area=c.get("area"),
                exemplo=c.get("id"),
                caso={
                    "referencia": c.get("id"),
                    "tipo": "candidato_aprovado",
                    "detalhe": {"status": codigo_do_status(c.get("status")), "admissao": dia(c.get("admissao"))},
                },
            )
            continue
        convocado_em = dia(c.get("convocado_em"))
        if c.get("status") == "Convocado" and convocado_em and convocado_em < limite:
            acumulador.anotar(
                "APROVADOS_CONVOCADO_SEM_DESFECHO",
                edital=c.get("edital"),
                area=c.get("area"),
                exemplo=c.get("id"),
                extra={"dias": dias_convocado},
                caso={
                    "referencia": c.get("id"),
                    "tipo": "candidato_aprovado",
                    "detalhe": {"convocado_em": convocado_em},
                },
            )

    for lista in contratados.values():
        _contratado_duplicado(lista, acumulador)
    _mesma_matricula_em_duas_linhas(candidatos, acumulador)

    for p in dados.get("pendencias") or []:
        ids = p.get("candidatos") or []
        if not ids:
            continue
        aviso = acumulador.anotar(
            "APROVADOS_PENDENCIA_DA_PUBLICACAO",
            edital=p.get("edital"),
            area=p.get("area"),
            quantidade=len(ids),
            exemplo=ids[0],
            caso={"referencia": ids[0], "tipo": "candidato_aprovado"},
        )
        for ident in ids[1:]:
            Acumulador.acrescentar(aviso, ident, {"referencia": ident, "tipo": "candidato_aprovado"})


# ── Editais ─────────────────────────────────────────────────────────────────


def leitura_dos_editais_disponivel(contexto):
    """O contexto traz o cronograma de cada edital (20261118150000)? Sem ele, o banco ainda não aceita o
    módulo editais: a conferência dele não roda (nem conta como falha)."""
    editais = contexto.get("editais") or []
    return bool(editais) and all(isinstance(e, dict) and "cronograma" in e for e in editais)


def _sem_acento(texto):
    return unicodedata.normalize("NFKD", str(texto or "")).encode("ascii", "ignore").decode().strip().lower()


def conferir_editais(contexto, acumulador):
    """
    Cronograma encerrado e status ainda em andamento: o estado pelas datas (FC_ESTADO_DO_CRONOGRAMA, no
    contexto) é "Concluído", o edital tem cronograma, e o status gravado é outro (fora de concluído,
    cancelado e encerrado), sem status manual (status_override). Edital ativo e fora do treinamento. Um
    caso por edital, pelo número. O status NÃO é mudado aqui: a Avaliação documental e a Classificação
    leem o gravado (decisão do usuário, 18/11/2026); a equipe marca "Concluído" no edital ou dispensa.
    """
    for edital in contexto.get("editais") or []:
        cronograma = edital.get("cronograma") if isinstance(edital.get("cronograma"), dict) else {}
        if not edital.get("ativo") or edital.get("treinamento") or edital.get("status_manual"):
            continue
        if cronograma.get("tem") is not True or _sem_acento(cronograma.get("status")) != "concluido":
            continue
        if _sem_acento(edital.get("status")) in SITUACOES_FORA_DA_CONFERENCIA:
            continue
        numero_do_edital = edital.get("numero")
        acumulador.anotar(
            "EDITAL_CRONOGRAMA_ENCERRADO",
            edital=edital.get("id"),
            area=edital.get("area"),
            exemplo=numero_do_edital,
            extra={"fim": dia(cronograma.get("data_fim")), "status": str(edital.get("status") or "").strip()},
            caso={
                "referencia": numero_do_edital,
                "detalhe": {"fim": dia(cronograma.get("data_fim")), "status": codigo_do_status(edital.get("status"))},
            },
        )


# ── Cargas ──────────────────────────────────────────────────────────────────


def variacao_da_vaga(vaga):
    """(antes, depois) da última carga da vaga, ou None quando não dá para comparar."""
    ativos = int(numero(vaga.get("ativos")) or 0)
    if vaga.get("situacao") == "RECUSADA":
        arquivo = numero(vaga.get("arquivo"))
        return (ativos, int(arquivo)) if arquivo is not None else None
    antes = ativos - int(numero(vaga.get("novos")) or 0) + int(numero(vaga.get("saidas")) or 0)
    return (antes, ativos) if antes > 0 else None


def conferir_cargas(dados, acumulador):
    for vaga in dados.get("vagas") or []:
        par = variacao_da_vaga(vaga)
        if not par:
            continue
        antes, depois = par
        if antes > 0 and abs(depois - antes) / antes >= VARIACAO_BRUSCA:
            codigo = vaga.get("vaga")
            acumulador.anotar(
                "CARGA_VARIACAO_BRUSCA",
                edital=vaga.get("edital"),
                area=vaga.get("area"),
                escopo=escopo_de("vaga", codigo),
                exemplo=codigo,
                extra={"vaga": codigo, "antes": antes, "depois": depois},
                caso={"referencia": codigo, "tipo": "vaga_empregare", "detalhe": {"antes": antes, "depois": depois}},
            )
