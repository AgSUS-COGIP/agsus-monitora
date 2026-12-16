"""
Testes do job das conferências de consistência (scripts/conferencias/): o
catálogo contra o caso dourado compartilhado com o vitest
(tests/fixtures/conferencias/catalogo.json), cada regra com dados fictícios e
o fluxo de uma execução com o banco falso. Nada fala com o Supabase.

    python -m pytest tests/python
"""

import json
import pathlib
import sys
import unittest

_RAIZ = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(_RAIZ / "scripts" / "conferencias"))
sys.path.insert(0, str(_RAIZ / "python"))

import conferencias  # noqa: E402
import regras  # noqa: E402
from catalogo import CATALOGO, MODULOS, do_modulo  # noqa: E402

E1 = "00000000-0000-4000-a000-0000000000e1"
E2 = "00000000-0000-4000-a000-0000000000e2"
A1 = "00000000-0000-4000-a000-0000000000a1"
A2 = "00000000-0000-4000-a000-0000000000a2"
A3 = "00000000-0000-4000-a000-0000000000a3"
CONTEXTO = {
    "hoje": "2026-10-05",
    "editais": [
        {"id": E1, "numero": "101/2026", "area": "saude-indigena", "ativo": True},
        {"id": E2, "numero": "80/2026", "area": "saude-indigena", "ativo": True},
    ],
    "regras": [{"edital": E1, "nota_minima": 60, "teto_experiencia": 30}],
}


def _avisos(acumulador):
    return {(a["conferencia"], a["escopo"]): a for a in acumulador.avisos(regras.resumir)}


class CatalogoDourado(unittest.TestCase):
    def test_igual_ao_caso_compartilhado_com_o_vitest(self):
        dourado = json.loads((_RAIZ / "tests/fixtures/conferencias/catalogo.json").read_text(encoding="utf-8"))
        esperado = {c: (v["modulo"], v["gravidade"], v["titulo"]) for c, v in dourado["conferencias"].items()}
        self.assertEqual(CATALOGO, esperado)

    def test_todo_modulo_tem_conferencia(self):
        for modulo in MODULOS:
            self.assertTrue(do_modulo(modulo), modulo)


class Exemplos(unittest.TestCase):
    def test_so_ids_e_codigos(self):
        self.assertEqual(regras.exemplo_seguro("177979"), "177979")
        self.assertEqual(regras.exemplo_seguro(A1), A1)
        self.assertIsNone(regras.exemplo_seguro("Pessoa Fictícia"))
        self.assertIsNone(regras.exemplo_seguro("00000000191"))
        self.assertIsNone(regras.exemplo_seguro("pessoa@exemplo.invalid"))

    def test_no_maximo_vinte_exemplos(self):
        ac = regras.Acumulador()
        for i in range(30):
            ac.anotar("CARGA_VARIACAO_BRUSCA", escopo="vaga:1", exemplo=str(1000 + i))
        aviso = ac.avisos(regras.resumir)[0]
        self.assertEqual(aviso["quantidade"], 30)
        self.assertEqual(len(aviso["exemplos"]), 20)


class Casos(unittest.TestCase):
    def test_caso_so_com_ids_codigos_e_detalhe_simples(self):
        self.assertEqual(
            regras.caso_seguro({"analise": A1, "detalhe": {"nota": 50, "corte": 60.0, "inscricao": "2026-09-10"}}),
            {"analise": A1, "detalhe": {"nota": 50, "corte": 60.0, "inscricao": "2026-09-10"}},
        )
        self.assertEqual(regras.caso_seguro({"codigo": "C1"}), {"codigo": "C1"})
        self.assertIsNone(regras.caso_seguro({"codigo": "Pessoa Fictícia"}))
        self.assertIsNone(regras.caso_seguro({"analise": "nao-e-uuid"}))
        limpo = regras.caso_seguro(
            {"referencia": "x", "detalhe": {"nome": "Pessoa Fictícia", "cpf": "00000000191", "Chave": 1, "ok": True}}
        )
        self.assertEqual(limpo, {"referencia": "x", "detalhe": {"ok": True}})

    def test_numero_do_detalhe_passa_na_mesma_trava_do_banco(self):
        # O banco (gravar_avisos_conferencia) recusa o lote inteiro se o texto de qualquer
        # valor do detalhe tiver 11 dígitos seguidos, número também.
        detalhe = regras.detalhe_seguro(
            {
                "nota": 59.333333333333336,  # dízima do numeric sem escala: arredonda e fica
                "corte": 60,
                "cpf": 191,
                "documento": 12345678901,  # cara de CPF guardado como número: sai
                "grande": 1e20,  # o banco escreve 100000000000000000000: sai
                "infinito": float("inf"),  # não é JSON
                "nan": float("nan"),
            }
        )
        self.assertEqual(detalhe, {"nota": 59.3333, "corte": 60, "cpf": 191})
        for valor in detalhe.values():
            self.assertNotRegex(json.dumps(valor), r"[0-9]{11}")

    def test_tipo_da_referencia_so_conhecido_e_com_referencia(self):
        self.assertEqual(
            regras.caso_seguro({"referencia": "c1", "tipo": "candidato_aprovado"}),
            {"referencia": "c1", "tipo": "candidato_aprovado"},
        )
        self.assertEqual(regras.caso_seguro({"referencia": "c1", "tipo": "pessoa"}), {"referencia": "c1"})
        # Tipo sem referência não vai (só a entrevista, que se acha pela análise).
        self.assertEqual(regras.caso_seguro({"codigo": "C1", "tipo": "vaga"}), {"codigo": "C1"})
        self.assertEqual(
            regras.caso_seguro({"analise": A1, "tipo": "entrevista"}), {"analise": A1, "tipo": "entrevista"}
        )

    def test_todos_os_casos_alem_dos_vinte_exemplos(self):
        ac = regras.Acumulador()
        for i in range(30):
            ac.anotar("CARGA_VARIACAO_BRUSCA", escopo="vaga:1", exemplo=str(1000 + i))
        ac.anotar("CARGA_VARIACAO_BRUSCA", escopo="vaga:1", exemplo="1000")  # repetido: não duplica o caso
        aviso = ac.avisos(regras.resumir)[0]
        self.assertEqual(len(aviso["exemplos"]), 20)
        self.assertEqual(len(aviso["casos"]), 30)
        self.assertEqual(aviso["casos"][0], {"referencia": "1000"})
        self.assertNotIn("_chaves", aviso)

    def test_no_maximo_cinco_mil_casos(self):
        ac = regras.Acumulador()
        for i in range(regras.MAX_CASOS + 10):
            ac.anotar("CARGA_VARIACAO_BRUSCA", escopo="vaga:1", exemplo=f"v{i}")
        self.assertEqual(len(ac.avisos(regras.resumir)[0]["casos"]), regras.MAX_CASOS)

    def test_casos_das_analises_com_o_motivo(self):
        linhas = [
            {"id": A1, "area": "saude-indigena", "edital": E1, "status": "Aprovado", "nota": 50,
             "formacao": 10, "cursos": 10, "experiencia": 45, "etnico": 10, "codigo": "C1",
             "data_analise": "2026-09-01", "inscricao": "2026-09-10"},
            {"id": A3, "area": "saude-indigena", "edital": E2, "status": "Aprovado", "nota": 40,
             "data_analise": "2026-12-01", "codigo": "C1"},
        ]  # fmt: skip
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_analises([linhas], CONTEXTO, ac)
        avisos = _avisos(ac)
        self.assertEqual(
            avisos[("ANALISE_APROVADA_ABAIXO_DO_CORTE", f"edital:{E1}")]["casos"],
            [{"analise": A1, "detalhe": {"nota": 50.0, "corte": 60.0}}],
        )
        self.assertEqual(
            avisos[("ANALISE_NOTA_DIFERENTE_DA_SOMA", f"edital:{E1}")]["casos"][0]["detalhe"],
            {"nota": 50.0, "soma": 75.0},
        )
        self.assertEqual(
            avisos[("ANALISE_EXPERIENCIA_ACIMA_DO_TETO", f"edital:{E1}")]["casos"][0]["detalhe"],
            {"experiencia": 45.0, "teto": 30.0},
        )
        self.assertEqual(
            avisos[("ANALISE_DATA_INVALIDA", f"edital:{E1}")]["casos"][0],
            {
                "analise": A1,
                "detalhe": {"data_analise": "2026-09-01", "inscricao": "2026-09-10", "motivo": "antes_da_inscricao"},
            },
        )
        self.assertEqual(
            avisos[("ANALISE_DATA_INVALIDA", f"edital:{E2}")]["casos"][0]["detalhe"],
            {"data_analise": "2026-12-01", "motivo": "futuro"},
        )
        self.assertEqual(
            avisos[("ANALISE_EM_DOIS_EDITAIS", "area:saude-indigena")]["casos"],
            [{"codigo": "C1", "detalhe": {"editais": 2}}],
        )

    def test_lotes_por_avisos_e_por_casos(self):
        avisos = [{"casos": [{}] * n} for n in (5, 5, 5, 1)]
        self.assertEqual([len(lote) for lote in conferencias.lotes(avisos, tamanho=10, casos_por_lote=10)], [2, 2])
        self.assertEqual([len(lote) for lote in conferencias.lotes(avisos, tamanho=3, casos_por_lote=100)], [3, 1])
        # Um aviso maior que o lote vai sozinho, inteiro.
        self.assertEqual([len(lote) for lote in conferencias.lotes([{"casos": [{}] * 50}], casos_por_lote=10)], [1])


class Analises(unittest.TestCase):
    def test_regras_das_analises(self):
        linhas = [
            # aprovada abaixo do corte (60) e com soma errada
            {"id": A1, "area": "saude-indigena", "edital": E1, "status": "Aprovado", "nota": 50,
             "formacao": 10, "cursos": 10, "experiencia": 10, "etnico": 10, "codigo": "C1"},
            # experiência acima do teto (30), data no futuro
            {"id": A2, "area": "saude-indigena", "edital": E1, "status": "Reprovado", "nota": 80,
             "formacao": 10, "cursos": 10, "experiencia": 45, "etnico": 10, "data_analise": "2026-12-01",
             "codigo": "C1"},
            # data antes da inscrição; mesmo candidato no edital E2 (ativo)
            {"id": A3, "area": "saude-indigena", "edital": E2, "status": "Aprovado", "nota": 40,
             "data_analise": "2026-09-01", "inscricao": "2026-09-10", "codigo": "C1"},
        ]  # fmt: skip
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_analises([linhas[:2], linhas[2:]], CONTEXTO, ac)
        avisos = _avisos(ac)
        abaixo = avisos[("ANALISE_APROVADA_ABAIXO_DO_CORTE", f"edital:{E1}")]
        self.assertEqual((abaixo["quantidade"], abaixo["exemplos"]), (1, [A1]))
        self.assertIn("abaixo de 60", abaixo["resumo"])
        self.assertIn("101/2026", abaixo["resumo"])
        # Sem regra no E2, a A3 (nota 40) não é conferida pelo corte.
        self.assertNotIn(("ANALISE_APROVADA_ABAIXO_DO_CORTE", f"edital:{E2}"), avisos)
        self.assertEqual(avisos[("ANALISE_NOTA_DIFERENTE_DA_SOMA", f"edital:{E1}")]["exemplos"], [A1, A2])
        self.assertEqual(avisos[("ANALISE_EXPERIENCIA_ACIMA_DO_TETO", f"edital:{E1}")]["exemplos"], [A2])
        self.assertEqual(avisos[("ANALISE_DATA_INVALIDA", f"edital:{E1}")]["exemplos"], [A2])
        self.assertEqual(avisos[("ANALISE_DATA_INVALIDA", f"edital:{E2}")]["exemplos"], [A3])
        dois = avisos[("ANALISE_EM_DOIS_EDITAIS", "area:saude-indigena")]
        self.assertEqual((dois["gravidade"], dois["exemplos"]), ("INFORMATIVO", ["C1"]))

    def test_sem_inscricao_no_edital_so_confere_a_data_futura(self):
        # A inscrição vem só da candidatura no MESMO edital (20261117193000); sem ela, a data passada
        # não é acusada (antes, a 1ª candidatura em qualquer vaga dava 43 falsos "antes da inscrição").
        linhas = [
            {"id": A1, "area": "saude-indigena", "edital": E1, "data_analise": "2026-09-01", "inscricao": None},
            {"id": A2, "area": "saude-indigena", "edital": E1, "data_analise": "2026-12-01", "inscricao": None},
        ]
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_analises([linhas], CONTEXTO, ac)
        aviso = _avisos(ac)[("ANALISE_DATA_INVALIDA", f"edital:{E1}")]
        self.assertEqual(aviso["exemplos"], [A2])
        self.assertEqual(aviso["casos"][0]["detalhe"]["motivo"], "futuro")

    def test_parcial_vazia_nao_vale_zero(self):
        # Ensaio de 17/11/2026: com parcial vazia, a nota das planilhas não é a soma das quatro colunas
        # (3.991 falsos positivos se vazio valesse 0). Só confere com as quatro.
        linhas = [
            {"id": A1, "area": "saude-indigena", "edital": E1, "nota": 30, "formacao": 10, "cursos": None,
             "experiencia": 9, "etnico": 2},
            {"id": A2, "area": "saude-indigena", "edital": E1, "nota": 30, "formacao": 10, "cursos": 0,
             "experiencia": 9, "etnico": 2},
        ]  # fmt: skip
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_analises([linhas], CONTEXTO, ac)
        self.assertEqual(_avisos(ac)[("ANALISE_NOTA_DIFERENTE_DA_SOMA", f"edital:{E1}")]["exemplos"], [A2])


class EditalConferido(unittest.TestCase):
    def test_ativo_e_sem_situacao_de_fim(self):
        self.assertTrue(regras.edital_conferido({"ativo": True, "status": "Em andamento"}))
        self.assertTrue(regras.edital_conferido({"ativo": True, "status": "Suspenso"}))
        self.assertFalse(regras.edital_conferido({"ativo": True, "status": "Concluído"}))
        self.assertFalse(regras.edital_conferido({"ativo": True, "status": " concluido "}))
        self.assertFalse(regras.edital_conferido({"ativo": True, "status": "CANCELADO"}))
        self.assertFalse(regras.edital_conferido({"ativo": True, "status": "Encerrado"}))
        self.assertFalse(regras.edital_conferido({"ativo": False, "status": "Em andamento"}))
        self.assertFalse(regras.edital_conferido(None))

    def test_contexto_sem_status_vale_o_ativo(self):
        self.assertTrue(regras.edital_conferido({"ativo": True}))
        self.assertTrue(regras.edital_conferido({"ativo": True, "status": None}))

    def test_analise_em_dois_editais_ignora_o_concluido(self):
        contexto = {
            "hoje": "2026-10-05",
            "editais": [
                {"id": E1, "numero": "101/2026", "area": "saude-indigena", "ativo": True, "status": "Em andamento"},
                {"id": E2, "numero": "80/2026", "area": "saude-indigena", "ativo": True, "status": "Concluído"},
            ],
        }
        linhas = [
            {"id": A1, "edital": E1, "area": "saude-indigena", "codigo": "C1"},
            {"id": A2, "edital": E2, "area": "saude-indigena", "codigo": "C1"},
        ]
        ac = regras.Acumulador({e["id"]: e for e in contexto["editais"]})
        regras.conferir_analises([linhas], contexto, ac)
        self.assertNotIn("ANALISE_EM_DOIS_EDITAIS", {c for c, _ in _avisos(ac)})


class FichasDaAvaliacao(unittest.TestCase):
    """A conta gravada das fichas concluídas, refeita com pontuacao.py (casos dourados do 114/2026)."""

    @staticmethod
    def _pagina(gravado=None, parecer=None, analise=A1, regra="R1", versao=12, sem_regra=False):
        from monitora.avaliacao_documental import pontuacao

        dourado = json.loads(
            (_RAIZ / "tests/fixtures/avaliacao-documental/casos-de-pontuacao.json").read_text(encoding="utf-8")
        )
        caso = next(c for c in dourado["casos"] if c["regra"] == "E114-POR-CARGO")
        configuracao = dourado["regras"]["E114-POR-CARGO"]
        conta = pontuacao.calcular_avaliacao(configuracao, caso["candidato"], caso.get("opcoes"))
        resultado = {k: conta[k] for k in ("resultado", "nota_apurada", "nota_final", "nota_minima", "parciais")}
        resultado.update(gravado or {})
        linha = {
            "ficha": "00000000-0000-4000-a000-0000000000f1",
            "analise": analise,
            "edital": E1,
            "area": "projetos",
            "regra": regra,
            "versao_regra": versao,
            "lancamento": caso["candidato"],
            "resultado": resultado,
            "parecer": conta["parecer"] if parecer is None else parecer,
            "documental": {"nota_minima": 10},
        }
        regras_da_pagina = [] if sem_regra else [{"regra": regra, "versao": versao, "configuracao": configuracao}]
        return {"linhas": [linha], "regras": regras_da_pagina, "proximo": None}

    def _conferir(self, pagina):
        acumulador = regras.Acumulador({E1: {"id": E1, "numero": "114/2026", "area": "projetos"}})
        regras.conferir_fichas([pagina], acumulador)
        return _avisos(acumulador)

    def test_conta_igual_nao_avisa(self):
        self.assertEqual(self._conferir(self._pagina()), {})

    def test_nota_e_parciais_trocadas_avisam_com_o_campo_e_as_notas(self):
        avisos = self._conferir(self._pagina({"nota_final": 99, "nota_apurada": 99, "parciais": {"CURSOS": 99}}))
        aviso = avisos[("ANALISE_FICHA_CONTA_DIVERGENTE", f"edital:{E1}")]
        self.assertEqual(aviso["gravidade"], "CRITICA")
        self.assertEqual(aviso["quantidade"], 1)
        caso = aviso["casos"][0]
        self.assertEqual(caso["analise"], A1)
        self.assertTrue(caso["detalhe"]["campos"].startswith("nota_apurada/nota_final"))
        self.assertEqual(caso["detalhe"]["nota_gravada"], 99)
        self.assertIn("114/2026", aviso["resumo"])

    def test_parecer_diferente_avisa(self):
        avisos = self._conferir(self._pagina(parecer="Outro texto"))
        caso = avisos[("ANALISE_FICHA_CONTA_DIVERGENTE", f"edital:{E1}")]["casos"][0]
        self.assertEqual(caso["detalhe"], {"campos": "parecer"})

    def test_sem_analise_publicada_a_referencia_e_a_ficha(self):
        avisos = self._conferir(self._pagina({"resultado": "INAPTO_NOTA"}, analise=None))
        caso = avisos[("ANALISE_FICHA_CONTA_DIVERGENTE", f"edital:{E1}")]["casos"][0]
        self.assertEqual(caso["referencia"], "00000000-0000-4000-a000-0000000000f1")
        self.assertNotIn("analise", caso)

    def test_regra_ausente_vira_erro_na_conta(self):
        avisos = self._conferir(self._pagina(sem_regra=True))
        caso = avisos[("ANALISE_FICHA_CONTA_DIVERGENTE", f"edital:{E1}")]["casos"][0]
        self.assertEqual(caso["detalhe"], {"campos": "erro_na_conta"})

    def test_ficha_importada_da_planilha_nao_avisa(self):
        # 93/2026: a ficha importada não tem itens marcados; a conta da regra daria sempre diferente.
        pagina = self._pagina({"nota_final": 99, "nota_apurada": 99})
        linha = pagina["linhas"][0]
        linha["lancamento"] = {**linha["lancamento"], "importada_da_planilha": {"em": "2026-11-16"}}
        self.assertEqual(self._conferir(pagina), {})

    def test_campos_cabem_em_40_caracteres(self):
        texto = regras._campos_da_divergencia([{"campo": f"parciais.CAMPO_{i}"} for i in range(5)])
        self.assertLessEqual(len(texto), 40)
        self.assertTrue(texto.startswith("parciais.CAMPO_0/"))


class Entrevistas(unittest.TestCase):
    def test_regras_das_entrevistas(self):
        dados = {
            "entrevistas": [
                {"id": "en1", "edital": E1, "area": "saude-indigena", "analise": A1, "origem": "sistema", "nota": None},
                {"id": "en2", "edital": E1, "area": "saude-indigena", "analise": A2, "origem": "sistema", "nota": 8},
                {"id": "en3", "edital": E1, "area": "saude-indigena", "analise": A2, "origem": "planilha", "nota": 8},
                {"id": "en4", "edital": E1, "area": "saude-indigena", "analise": A3, "origem": "sistema", "nota": None,
                 "compareceu": "N"},
            ],
            "agenda": [
                {"edital": E1, "area": "saude-indigena", "analise": A1, "codigo": "C1", "data": "2026-10-01",
                 "inicio": "09:00:00", "fim": "09:30:00"},
                {"edital": E1, "area": "saude-indigena", "analise": A3, "codigo": "C3", "data": "2026-10-01",
                 "inicio": "10:00:00", "fim": "10:30:00"},
                {"edital": E2, "area": "saude-indigena", "analise": "x", "codigo": "C1", "data": "2026-10-01",
                 "inicio": "09:15:00", "fim": "09:45:00"},
            ],
            "competencias": [{"id": "k1", "roteiro": "r1", "maxima": 10}],
            "roteiros": [{"id": "r1", "escala": "FAIXA", "passo": 0.5}],
            "avaliacoes": [
                {"entrevista": "en2", "competencia": "k1", "nota": 12},
                {"entrevista": "en2", "competencia": "k1", "nota": 7.3},
                {"entrevista": "en2", "competencia": "k1", "nota": 7.5},
            ],
            "convocacao": [{"edital": E1, "lista": "l1", "analises": [A1, A3]}],
        }  # fmt: skip
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_entrevistas(dados, CONTEXTO, ac)
        avisos = _avisos(ac)
        self.assertEqual(avisos[("ENTREVISTA_SEM_NOTA_APOS_DATA", f"edital:{E1}")]["exemplos"], [A1])
        fora = avisos[("ENTREVISTA_NOTA_FORA_DA_ESCALA", f"edital:{E1}")]
        self.assertEqual((fora["quantidade"], fora["exemplos"]), (2, ["en2"]))
        self.assertEqual(
            fora["casos"],
            [{"analise": A2, "referencia": "en2", "tipo": "entrevista", "detalhe": {"nota": 12.0, "maxima": 10.0}}],
        )
        self.assertEqual(avisos[("ENTREVISTA_FORA_DA_CONVOCACAO", f"edital:{E1}")]["exemplos"], [A2])
        self.assertEqual(avisos[("ENTREVISTA_HORARIO_DUPLICADO", f"edital:{E1}")]["exemplos"], [A2])
        self.assertEqual(avisos[("ENTREVISTA_HORARIO_DUPLICADO", "area:saude-indigena")]["exemplos"], ["C1"])

    def test_escalas_lista_e_niveis(self):
        self.assertTrue(regras._na_escala(3, 5, {"escala": "LISTA", "permitidas": [1, 3, 5]}))
        self.assertFalse(regras._na_escala(2, 5, {"escala": "LISTA", "permitidas": [1, 3, 5]}))
        self.assertFalse(regras._na_escala(4, 5, {"escala": "NIVEIS", "niveis": [0, 2.5, 5]}))
        self.assertTrue(regras._na_escala(4, 10, {"escala": "FAIXA", "passo": None}))


class Classificacao(unittest.TestCase):
    def test_regras_da_classificacao(self):
        dados = {
            "listas": [
                {"id": "lf", "edital": E1, "area": "saude-indigena", "tipo": "FINAL",
                 "gerada_em": "2026-10-01T10:00:00+00:00", "pendencias": 2, "vagas_pendentes": ["177979", "vaga com espaço"]},
                {"id": "lp", "edital": E2, "area": "saude-indigena", "tipo": "PRELIMINAR",
                 "gerada_em": "2026-10-01T10:00:00+00:00", "pendencias": 0},
            ],
            # O quadro de E1 tem "Enfermeiro"; a vaga 180001 ("Médico") fica sem linha.
            "quadros": [{"id": "q1", "edital": E1, "cargo": "Enfermeiro", "lotacao": None}],
            "ajustes": [{"id": "aj1", "edital": E2, "area": "saude-indigena", "tipo": "PRELIMINAR",
                         "aprovado_em": "2026-10-02T00:00:00+00:00"},
                        {"id": "aj2", "edital": E1, "area": "saude-indigena", "tipo": "ENTREVISTA",
                         "aprovado_em": "2026-10-02T00:00:00+00:00"}],
        }  # fmt: skip
        editais = {e["id"]: e for e in CONTEXTO["editais"]}
        analises = regras.AnalisesDaClassificacao()
        paginas = [
            [
                {"id": A1, "area": "saude-indigena", "edital": E1, "atualizado": "2026-10-02T08:00:00+00:00",
                 "vaga": "180001", "nome_vaga": "Médico - Polo Base X"},
                {"id": A2, "area": "saude-indigena", "edital": E1, "atualizado": "2026-09-30T08:00:00+00:00",
                 "vaga": "180002", "nome_vaga": "Enfermeiro (40h)"},
            ],
            [{"id": A3, "area": "saude-indigena", "edital": E2, "atualizado": "2026-10-03T08:00:00+00:00",
              "vaga": None, "nome_vaga": None}],
        ]  # fmt: skip
        self.assertEqual(sum(len(p) for p in analises.paginas(paginas)), 3)
        ac = regras.Acumulador(editais)
        regras.conferir_classificacao(dados, ac, analises, editais)
        avisos = _avisos(ac)
        self.assertIn(("CLASSIFICACAO_LISTA_FINAL_DESATUALIZADA", f"edital:{E1}"), avisos)
        # Lista preliminar mais velha que as análises não é a final: sem aviso de desatualizada.
        self.assertNotIn(("CLASSIFICACAO_LISTA_FINAL_DESATUALIZADA", f"edital:{E2}"), avisos)
        empate = avisos[("CLASSIFICACAO_EMPATE_PENDENTE", f"edital:{E1}")]
        self.assertEqual((empate["quantidade"], empate["exemplos"]), (2, ["lf", "177979"]))
        self.assertEqual(avisos[("CLASSIFICACAO_VAGA_SEM_QUADRO", f"edital:{E1}")]["exemplos"], ["180001"])
        self.assertEqual(avisos[("CLASSIFICACAO_AJUSTE_APOS_LISTA", f"edital:{E2}")]["exemplos"], ["aj1"])
        self.assertNotIn(("CLASSIFICACAO_AJUSTE_APOS_LISTA", f"edital:{E1}"), avisos)
        # Cada caso diz o que é a referência (a tela resolve nome, edital e vaga).
        self.assertEqual(
            avisos[("CLASSIFICACAO_LISTA_FINAL_DESATUALIZADA", f"edital:{E1}")]["casos"],
            [{"referencia": "lf", "tipo": "lista_classificacao"}],
        )
        self.assertEqual(
            empate["casos"],
            [
                {"referencia": "lf", "tipo": "lista_classificacao", "detalhe": {"pendencias": 2}},
                {"referencia": "177979", "tipo": "vaga"},
            ],
        )
        self.assertEqual(
            avisos[("CLASSIFICACAO_VAGA_SEM_QUADRO", f"edital:{E1}")]["casos"],
            [{"referencia": "180001", "tipo": "vaga"}],
        )
        self.assertEqual(
            avisos[("CLASSIFICACAO_AJUSTE_APOS_LISTA", f"edital:{E2}")]["casos"],
            [{"referencia": "aj1", "tipo": "ajuste_recurso"}],
        )

    def test_vinculo_da_vaga_com_o_quadro_vem_antes_das_palavras(self):
        # Nome cortado ("Enfermeiro") com o cargo em duas lotações: pelas palavras, nenhuma vaga teria linha.
        candidatas = [
            {"id": "q1", "cargo": "Enfermeiro", "lotacao": "Polo Alfa"},
            {"id": "q2", "cargo": "Enfermeiro", "lotacao": "Polo Beta"},
        ]
        saiu = "A linha escolhida (Enfermeiro — Polo Gama) saiu do quadro em 18/11/2026."
        dados = {
            "listas": [], "ajustes": [],
            "quadros": [{**c, "edital": E1} for c in candidatas],
            "vinculos": [
                {"edital": E1, "vaga": "190001", "situacao": "CONFIRMADO", "origem": "MANUAL", "quadro": "q2"},
                {"edital": E1, "vaga": "190002", "situacao": "AMBIGUO", "origem": "AUTOMATICO", "candidatas": candidatas},
                {"edital": E1, "vaga": "190003", "situacao": "AUSENTE", "origem": "MANUAL", "pendencia": None},
                {"edital": E1, "vaga": "190004", "situacao": "AUSENTE", "origem": "MANUAL", "pendencia": saiu},
                {"edital": E1, "vaga": "190005", "situacao": "AUSENTE", "origem": "AUTOMATICO", "pendencia": None},
            ],
        }  # fmt: skip
        editais = {e["id"]: e for e in CONTEXTO["editais"]}
        analises = regras.AnalisesDaClassificacao()
        linhas = [
            {"edital": E1, "area": "saude-indigena", "atualizado": None, "vaga": v, "nome_vaga": "Enfermeiro"}
            for v in ("190001", "190002", "190003", "190004", "190005")
        ]
        # Sem vínculo (vaga nova, antes da rodada diária): as palavras de sempre acham a linha.
        linhas.append({"edital": E1, "area": "saude-indigena", "atualizado": None, "vaga": "190006",
                       "nome_vaga": "Enfermeiro - Polo Alfa"})  # fmt: skip
        list(analises.paginas([linhas]))
        ac = regras.Acumulador(editais)
        regras.conferir_classificacao(dados, ac, analises, editais)
        avisos = _avisos(ac)
        sem = avisos[("CLASSIFICACAO_VAGA_SEM_QUADRO", f"edital:{E1}")]
        self.assertEqual(sem["exemplos"], ["190004", "190005"])
        self.assertEqual(
            sem["casos"],
            [{"referencia": "190004", "tipo": "vaga", "detalhe": {"linha_saiu_do_quadro": True}},
             {"referencia": "190005", "tipo": "vaga"}],
        )  # fmt: skip
        ambigua = avisos[("CLASSIFICACAO_VAGA_QUADRO_AMBIGUO", f"edital:{E1}")]
        self.assertEqual(ambigua["exemplos"], ["190002"])
        self.assertEqual(ambigua["casos"], [{"referencia": "190002", "tipo": "vaga", "detalhe": {"candidatas": 2}}])
        self.assertEqual(
            regras.resumir({**ambigua, "quantidade": 1, "extra": {}}, "105/2026"),
            "1 vaga das análises com mais de uma linha possível no quadro de vagas no edital 105/2026.",
        )

    def test_convocacao_gerada_com_regra_anterior_a_vigente(self):
        e3 = "00000000-0000-4000-a000-0000000000e3"
        editais = {
            E1: {"id": E1, "numero": "93/2026", "area": "projetos", "ativo": True},
            E2: {"id": E2, "numero": "80/2026", "area": "projetos", "ativo": True},
            e3: {"id": e3, "numero": "70/2026", "area": "projetos", "ativo": True, "status": "Concluído"},
        }
        dados = {
            "listas": [
                {"id": "lc1", "edital": E1, "area": "projetos", "tipo": "CONVOCACAO", "versao_regra": 1,
                 "gerada_em": "2026-10-09T13:00:00+00:00"},
                # A final com regra antiga não é a convocação: fora desta conferência.
                {"id": "lf1", "edital": E1, "area": "projetos", "tipo": "FINAL", "versao_regra": 1},
                {"id": "lc2", "edital": E2, "area": "projetos", "tipo": "CONVOCACAO", "versao_regra": 3},
                {"id": "lc3", "edital": e3, "area": "projetos", "tipo": "CONVOCACAO", "versao_regra": 1},
                # Sem versão (leitura antes da migration): não confere.
                {"id": "lc4", "edital": E2, "area": "projetos", "tipo": "CONVOCACAO"},
            ],
        }  # fmt: skip
        analises = regras.AnalisesDaClassificacao()
        list(analises.paginas([]))
        ac = regras.Acumulador(editais)
        regras.conferir_classificacao(dados, ac, analises, editais, {E1: 5, E2: 3, e3: 2})
        avisos = _avisos(ac)
        self.assertEqual(
            [k for k in avisos if k[0] == "CLASSIFICACAO_CONVOCACAO_REGRA_ANTERIOR"],
            [("CLASSIFICACAO_CONVOCACAO_REGRA_ANTERIOR", f"edital:{E1}")],
        )
        aviso = avisos[("CLASSIFICACAO_CONVOCACAO_REGRA_ANTERIOR", f"edital:{E1}")]
        self.assertEqual(
            aviso["casos"],
            [
                {
                    "referencia": "lc1",
                    "tipo": "lista_classificacao",
                    "detalhe": {"versao_lista": 1, "versao_vigente": 5, "gerada_em": "2026-10-09"},
                }
            ],
        )
        self.assertIn("93/2026", aviso["resumo"])
        self.assertIn("versão 1", aviso["resumo"])
        # Sem as versões vigentes (chamada antiga), nada.
        ac = regras.Acumulador(editais)
        regras.conferir_classificacao(dados, ac, analises, editais)
        self.assertNotIn("CLASSIFICACAO_CONVOCACAO_REGRA_ANTERIOR", {c for c, _ in _avisos(ac)})

    def test_analises_da_classificacao_pelas_paginas(self):
        analises = regras.AnalisesDaClassificacao()
        linhas = [
            {"edital": E1, "area": "si", "atualizado": None, "vaga": "1", "nome_vaga": "Médico"},
            {"edital": E1, "area": "si", "atualizado": "2026-10-02T08:00:00+00:00", "vaga": "1", "nome_vaga": "Médico"},
            {"edital": E1, "area": "si", "atualizado": "2026-10-01T08:00:00+00:00", "vaga": "1", "nome_vaga": "Médico "},
            {"edital": None, "area": "si", "atualizado": "2026-10-05T08:00:00+00:00", "vaga": "9", "nome_vaga": "X"},
        ]  # fmt: skip
        self.assertFalse(analises.completa)
        list(analises.paginas([linhas]))
        self.assertTrue(analises.completa)
        # O máximo por edital (nulo não conta); sem edital, fora (como a junção do banco).
        self.assertEqual(analises.alteradas, {E1: regras.momento("2026-10-02T08:00:00+00:00")})
        # Distintas pelo nome como veio (o banco só apara para saber se é vazio).
        self.assertEqual(len(analises.vagas), 2)

    def test_vaga_sem_quadro_so_de_edital_ativo_e_sem_codigo(self):
        analises = regras.AnalisesDaClassificacao()
        list(analises.paginas([[
            {"edital": E1, "area": "si", "vaga": None, "nome_vaga": "Psicólogo"},
            {"edital": E2, "area": "si", "vaga": "7", "nome_vaga": "Psicólogo"},
        ]]))  # fmt: skip
        editais = {E1: {"ativo": True}, E2: {"ativo": False}}
        self.assertEqual(
            regras.vagas_sem_quadro(analises, [], editais),
            [{"edital": E1, "area": "si", "vaga": "sem-codigo", "situacao": "AUSENTE"}],
        )

    def test_vaga_sem_quadro_fora_de_edital_concluido_ou_cancelado(self):
        e3, e4 = "00000000-0000-4000-a000-0000000000e3", "00000000-0000-4000-a000-0000000000e4"
        analises = regras.AnalisesDaClassificacao()
        list(analises.paginas([[
            {"edital": E1, "area": "projetos", "vaga": "1", "nome_vaga": "Analista"},
            {"edital": E2, "area": "si", "vaga": "2", "nome_vaga": "Psicólogo"},
            {"edital": e3, "area": "si", "vaga": "3", "nome_vaga": "Enfermeiro"},
            {"edital": e4, "area": "si", "vaga": "4", "nome_vaga": "Médico"},
        ]]))  # fmt: skip
        editais = {
            E1: {"ativo": True, "status": "Concluído"},
            E2: {"ativo": True, "status": "Cancelado"},
            e3: {"ativo": True, "status": "Suspenso"},
            e4: {"ativo": True, "status": "Em andamento"},
        }
        self.assertEqual([v["vaga"] for v in regras.vagas_sem_quadro(analises, [], editais)], ["3", "4"])

    def test_sem_todas_as_paginas_a_classificacao_nao_confere(self):
        analises = regras.AnalisesDaClassificacao()
        paginas = analises.paginas([[{"edital": E1}], [{"edital": E2}]])
        next(paginas)  # o módulo das análises parou no meio
        with self.assertRaises(RuntimeError):
            regras.conferir_classificacao({}, regras.Acumulador({}), analises, {})


class Aprovados(unittest.TestCase):
    def test_regras_dos_aprovados(self):
        p1, p2 = "a" * 64, "b" * 64
        dados = {
            "candidatos": [
                {"id": "c1", "edital": E1, "area": "saude-indigena", "status": "Contratado", "pessoa": p1},
                {"id": "c2", "edital": E2, "area": "saude-indigena", "status": "Contratado", "pessoa": p1},
                {"id": "c3", "edital": E1, "area": "saude-indigena", "status": "Contratado", "pessoa": p2},
                {"id": "c4", "edital": E1, "area": "saude-indigena", "status": "Convocado", "convocado_em": "2026-09-01"},
                {"id": "c5", "edital": E1, "area": "saude-indigena", "status": "Convocado", "convocado_em": "2026-10-01"},
            ],
            "pendencias": [{"lista": "la", "edital": E1, "area": "saude-indigena", "candidatos": ["c9", "c8"]},
                           {"lista": "lb", "edital": E2, "area": "saude-indigena", "candidatos": []}],
        }  # fmt: skip
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_aprovados(dados, CONTEXTO, ac, dias_convocado=15)
        avisos = _avisos(ac)
        # Editais diferentes, sem matrícula repetida: recontratação, sem aviso.
        self.assertNotIn(("APROVADOS_CONTRATADO_DUPLICADO", "area:saude-indigena"), avisos)
        convocado = avisos[("APROVADOS_CONVOCADO_SEM_DESFECHO", f"edital:{E1}")]
        self.assertEqual(convocado["exemplos"], ["c4"])
        self.assertIn("15 dias", convocado["resumo"])
        pend = avisos[("APROVADOS_PENDENCIA_DA_PUBLICACAO", f"edital:{E1}")]
        self.assertEqual((pend["quantidade"], pend["exemplos"]), (2, ["c9", "c8"]))
        self.assertNotIn(("APROVADOS_PENDENCIA_DA_PUBLICACAO", f"edital:{E2}"), avisos)
        # Casos com o tipo: a tela resolve nome, edital, vaga e situação do aprovado.
        self.assertEqual(
            convocado["casos"],
            [{"referencia": "c4", "tipo": "candidato_aprovado", "detalhe": {"convocado_em": "2026-09-01"}}],
        )
        self.assertEqual(
            pend["casos"],
            [{"referencia": "c9", "tipo": "candidato_aprovado"}, {"referencia": "c8", "tipo": "candidato_aprovado"}],
        )

    def test_contratado_duplicado_so_com_duas_matriculas_no_mesmo_edital(self):
        p1, p2, p3 = "a" * 64, "b" * 64, "c" * 64
        m1, m2, m3, m4 = "1" * 64, "2" * 64, "3" * 64, "4" * 64
        dados = {
            "candidatos": [
                # p1: duas matrículas no edital E2 (saúde indígena) e outra linha no E1 (sede).
                {"id": "c1", "edital": E1, "area": "sede", "status": "Contratado", "pessoa": p1, "vinculo": m4},
                {"id": "c2", "edital": E2, "area": "saude-indigena", "status": "Contratado", "pessoa": p1, "vinculo": m1},
                {"id": "c3", "edital": E2, "area": "saude-indigena", "status": "Contratado", "pessoa": p1, "vinculo": m2},
                # p2: recontratada em outro edital, com outra matrícula: nenhum aviso.
                {"id": "c4", "edital": E1, "area": "saude-indigena", "status": "Contratado", "pessoa": p2, "vinculo": m3},
                {"id": "c5", "edital": E2, "area": "saude-indigena", "status": "Contratado", "pessoa": p2, "vinculo": "5" * 64},
                # p3: a mesma matrícula na lista da ampla e na da cota: uma contratação, não duas.
                {"id": "c6", "edital": E1, "area": "saude-indigena", "status": "Contratado", "pessoa": p3, "vinculo": "6" * 64},
                {"id": "c7", "edital": E1, "area": "saude-indigena", "status": "Contratado", "pessoa": p3, "vinculo": "6" * 64},
            ],
        }  # fmt: skip
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_aprovados(dados, CONTEXTO, ac)
        avisos = _avisos(ac)
        saude = avisos[("APROVADOS_CONTRATADO_DUPLICADO", "area:saude-indigena")]
        self.assertNotIn(("APROVADOS_CONTRATADO_DUPLICADO", "area:sede"), avisos)
        self.assertEqual(
            saude["casos"],
            [{"referencia": "c2", "tipo": "candidato_aprovado", "detalhe": {"vagas": 2, "vinculos": 2}}],
        )
        self.assertEqual((saude["quantidade"], saude["exemplos"]), (1, ["c2", "c3"]))
        self.assertEqual(saude["gravidade"], "CRITICA")
        self.assertIn("mais de uma matrícula no mesmo edital", saude["resumo"])
        mesma = avisos[("APROVADOS_MESMA_MATRICULA_EM_DUAS_LINHAS", "area:saude-indigena")]
        self.assertEqual(mesma["gravidade"], "ATENCAO")
        self.assertEqual(mesma["casos"], [{"referencia": "c6", "tipo": "candidato_aprovado", "detalhe": {"linhas": 2}}])
        self.assertEqual((mesma["quantidade"], mesma["exemplos"]), (1, ["c6", "c7"]))
        self.assertIn('como "Contratado em outra lista"', mesma["resumo"])

    def test_mesma_matricula_em_duas_areas_conta_uma_vez(self):
        # Antes, o par entre duas áreas virava um caso em cada área (contado duas vezes).
        m1 = "1" * 64
        dados = {
            "candidatos": [
                {"id": "c1", "edital": E1, "area": "sede", "status": "Contratado", "pessoa": "a" * 64, "vinculo": m1},
                {"id": "c2", "edital": E2, "area": "projetos", "status": "Contratado", "pessoa": "a" * 64, "vinculo": m1},
                # Convocado com matrícula não conta: só Contratado.
                {"id": "c3", "edital": E2, "area": "projetos", "status": "Convocado", "pessoa": "a" * 64, "vinculo": m1},
            ],
        }  # fmt: skip
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_aprovados(dados, CONTEXTO, ac)
        avisos = _avisos(ac)
        self.assertFalse(any(c == "APROVADOS_CONTRATADO_DUPLICADO" for c, _ in avisos))
        mesma = [a for (c, _), a in avisos.items() if c == "APROVADOS_MESMA_MATRICULA_EM_DUAS_LINHAS"]
        self.assertEqual(len(mesma), 1)
        # Na área da primeira linha (projetos < sede), com a outra nos exemplos.
        self.assertEqual(mesma[0]["escopo"], "area:projetos")
        self.assertEqual(mesma[0]["quantidade"], 1)
        self.assertEqual(
            mesma[0]["casos"], [{"referencia": "c2", "tipo": "candidato_aprovado", "detalhe": {"linhas": 2}}]
        )
        self.assertEqual(mesma[0]["exemplos"], ["c2", "c1"])

    def test_admitido_no_rh_com_status_desatualizado(self):
        dados = {
            "candidatos": [
                # Admitido no RH e ainda Convocado (há 34 dias): aviso novo, não "sem desfecho".
                {"id": "c1", "edital": E1, "area": "saude-indigena", "status": "Convocado",
                 "convocado_em": "2026-09-01", "admitido": True, "admissao": "2026-09-20"},
                # Admitido e sem status; e Documentação Rejeitada.
                {"id": "c2", "edital": E1, "area": "saude-indigena", "status": None, "admitido": True,
                 "admissao": "2026-09-21"},
                {"id": "c3", "edital": E1, "area": "saude-indigena", "status": "Documentação Rejeitada",
                 "admitido": True},
                # Contratado e Migração admitidos: certo, nada.
                {"id": "c4", "edital": E1, "area": "saude-indigena", "status": "Contratado", "admitido": True},
                {"id": "c5", "edital": E1, "area": "saude-indigena", "status": "Migração", "admitido": True},
                # Convocado há 34 dias sem admissão: o "sem desfecho" de sempre.
                {"id": "c6", "edital": E1, "area": "saude-indigena", "status": "Convocado",
                 "convocado_em": "2026-09-01", "admitido": False},
            ],
        }  # fmt: skip
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_aprovados(dados, CONTEXTO, ac)
        avisos = _avisos(ac)
        admitido = avisos[("APROVADOS_ADMITIDO_COM_STATUS_DESATUALIZADO", f"edital:{E1}")]
        self.assertEqual(admitido["gravidade"], "ATENCAO")
        self.assertEqual(admitido["exemplos"], ["c1", "c2", "c3"])
        self.assertEqual(
            [c["detalhe"] for c in admitido["casos"]],
            [
                {"status": "convocado", "admissao": "2026-09-20"},
                {"status": "sem_status", "admissao": "2026-09-21"},
                {"status": "documentacao_rejeitada"},
            ],
        )
        self.assertIn("3 pessoas admitidas no RH", admitido["resumo"])
        self.assertEqual(avisos[("APROVADOS_CONVOCADO_SEM_DESFECHO", f"edital:{E1}")]["exemplos"], ["c6"])
        self.assertIn("nem admissão", avisos[("APROVADOS_CONVOCADO_SEM_DESFECHO", f"edital:{E1}")]["resumo"])

    def test_linha_contratado_em_outra_lista_nao_conta(self):
        # A linha da lista pela qual a pessoa não foi contratada, já marcada "Contratado em outra
        # lista" (20261024120000): o caso da mesma matrícula em duas linhas acabou, e ela não soma
        # vínculo para o crítico. (A leitura do banco nem a traz; aqui, mesmo que trouxesse.)
        m1, m2 = "1" * 64, "2" * 64
        dados = {
            "candidatos": [
                {"id": "c1", "edital": E1, "area": "sede", "status": "Contratado", "pessoa": "a" * 64, "vinculo": m1},
                {"id": "c2", "edital": E1, "area": "sede", "status": "Contratado em outra lista", "pessoa": "a" * 64, "vinculo": m1},
                {"id": "c3", "edital": E1, "area": "sede", "status": "Contratado em outra lista", "pessoa": "a" * 64, "vinculo": m2},
            ],
        }  # fmt: skip
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_aprovados(dados, CONTEXTO, ac)
        self.assertEqual(_avisos(ac), {})

    def test_admitido_e_contratado_em_outro_edital_nao_e_status_desatualizado(self):
        # A admissão é a do outro edital (20261216150000): nada a corrigir nesta linha.
        dados = {
            "candidatos": [
                {"id": "c1", "edital": E1, "area": "sede", "status": "Contratado em outro edital", "admitido": True},
            ],
        }
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_aprovados(dados, CONTEXTO, ac)
        self.assertEqual(_avisos(ac), {})

    def test_sem_a_chave_vinculo_nao_ha_aviso(self):
        # Leitura de antes de 20261024090000 (sem o hash da matrícula): não dá para afirmar duas
        # contratações, então nenhum dos dois avisos sai (e os abertos se resolvem na rodada).
        dados = {
            "candidatos": [
                {"id": "c2", "edital": E2, "area": "saude-indigena", "status": "Contratado", "pessoa": "a" * 64},
                {"id": "c3", "edital": E2, "area": "saude-indigena", "status": "Contratado", "pessoa": "a" * 64},
            ],
        }  # fmt: skip
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_aprovados(dados, CONTEXTO, ac)
        self.assertEqual(_avisos(ac), {})


class Cargas(unittest.TestCase):
    def test_variacao_brusca(self):
        dados = {
            "vagas": [
                {"vaga": "177979", "edital": E1, "situacao": "GRAVADA", "ativos": 300, "novos": 0, "saidas": 900},
                {"vaga": "177980", "edital": E1, "situacao": "GRAVADA", "ativos": 110, "novos": 10, "saidas": 0},
                {"vaga": "177981", "edital": None, "situacao": "RECUSADA", "ativos": 1000, "arquivo": 100},
                {"vaga": "177982", "edital": E1, "situacao": "GRAVADA", "ativos": 50, "novos": 50, "saidas": 0},
            ]
        }
        ac = regras.Acumulador({e["id"]: e for e in CONTEXTO["editais"]})
        regras.conferir_cargas(dados, ac)
        avisos = _avisos(ac)
        self.assertIn(("CARGA_VARIACAO_BRUSCA", "vaga:177979"), avisos)
        self.assertIn("de 1200 para 300", avisos[("CARGA_VARIACAO_BRUSCA", "vaga:177979")]["resumo"])
        self.assertNotIn(("CARGA_VARIACAO_BRUSCA", "vaga:177980"), avisos)
        self.assertIn(("CARGA_VARIACAO_BRUSCA", "vaga:177981"), avisos)
        self.assertNotIn(("CARGA_VARIACAO_BRUSCA", "vaga:177982"), avisos)  # primeira carga
        self.assertEqual(
            avisos[("CARGA_VARIACAO_BRUSCA", "vaga:177979")]["casos"],
            [{"referencia": "177979", "tipo": "vaga_empregare", "detalhe": {"antes": 1200, "depois": 300}}],
        )


class Editais(unittest.TestCase):
    """Cronograma encerrado, status ainda em andamento (20261118150000)."""

    @staticmethod
    def _contexto(*editais):
        return {"hoje": "2026-11-18", "editais": list(editais)}

    @staticmethod
    def _edital(ident, numero, status="Em andamento", **extra):
        base = {
            "id": ident,
            "numero": numero,
            "area": "saude-indigena",
            "ativo": True,
            "status": status,
            "status_manual": False,
            "treinamento": False,
            "cronograma": {"status": "Concluído", "tem": True, "data_fim": "2026-10-31"},
        }
        base.update(extra)
        return base

    def test_um_caso_por_edital_com_o_cronograma_concluido_e_o_status_em_outra_situacao(self):
        e = lambda i: f"00000000-0000-4000-a000-00000000e0{i:02d}"  # noqa: E731
        contexto = self._contexto(
            self._edital(e(1), "93/2026"),
            self._edital(e(2), "94/2026", status="Concluído"),
            self._edital(e(3), "95/2026", status="cancelado"),
            self._edital(e(4), "96/2026", status_manual=True),
            self._edital(e(5), "97/2026", treinamento=True),
            self._edital(e(6), "98/2026", ativo=False),
            self._edital(e(7), "99/2026", cronograma={"status": "Em andamento", "tem": True, "data_fim": "2026-12-31"}),
            # Sem cronograma automático, o estado é o status gravado: não há o que comparar.
            self._edital(e(8), "100/2026", cronograma={"status": "Concluído", "tem": False}),
            self._edital(e(9), "101/2026", status="Suspenso"),
        )
        self.assertTrue(regras.leitura_dos_editais_disponivel(contexto))
        ac = regras.Acumulador({x["id"]: x for x in contexto["editais"]})
        regras.conferir_editais(contexto, ac)
        avisos = _avisos(ac)
        self.assertEqual(
            sorted(k for k in avisos),
            [("EDITAL_CRONOGRAMA_ENCERRADO", f"edital:{e(1)}"), ("EDITAL_CRONOGRAMA_ENCERRADO", f"edital:{e(9)}")],
        )
        aviso = avisos[("EDITAL_CRONOGRAMA_ENCERRADO", f"edital:{e(1)}")]
        self.assertEqual((aviso["modulo"], aviso["gravidade"], aviso["quantidade"]), ("editais", "ATENCAO", 1))
        self.assertEqual(
            aviso["casos"], [{"referencia": "93/2026", "detalhe": {"fim": "2026-10-31", "status": "em_andamento"}}]
        )
        self.assertIn("93/2026 terminou em 31/10/2026", aviso["resumo"])
        self.assertIn('"Em andamento"', aviso["resumo"])

    def test_sem_o_cronograma_no_contexto_o_modulo_nao_roda(self):
        self.assertFalse(regras.leitura_dos_editais_disponivel(CONTEXTO))
        self.assertFalse(regras.leitura_dos_editais_disponivel({"editais": []}))

    def test_com_a_leitura_o_modulo_roda_e_grava(self):
        contexto = self._contexto(self._edital(E1, "101/2026"))

        def chamar(funcao, corpo, **_):
            return contexto if funcao == "conferencia_ler_contexto" else {}

        avisos, rodadas, falhas, _pendentes = conferencias.conferir(chamar, 15)
        self.assertIn("EDITAL_CRONOGRAMA_ENCERRADO", rodadas)
        self.assertEqual(falhas, [])
        self.assertEqual(
            [a["conferencia"] for a in avisos if a["modulo"] == "editais"], ["EDITAL_CRONOGRAMA_ENCERRADO"]
        )


class _BancoFalso:
    def __init__(self, falhar=None):
        self.chamadas = []
        self.falhar = falhar or set()

    def __call__(self, _cfg, funcao, corpo, **opcoes):
        self.chamadas.append((funcao, corpo))
        self.opcoes = getattr(self, "opcoes", {})
        self.opcoes[funcao] = opcoes
        if funcao in self.falhar:
            raise RuntimeError(f"{funcao} caiu para pessoa@exemplo.invalid")
        if funcao == "conferencia_ler_contexto":
            return CONTEXTO
        if funcao == "conferencia_ler_analises":
            if corpo["p_apos"] is None:
                linha = {"id": A1, "area": "saude-indigena", "edital": E1, "status": "Aprovado", "nota": 10}
                return {"linhas": [linha], "proximo": A1}
            return {"linhas": [], "proximo": None}
        if funcao == "conferencia_ler_cargas":
            return {
                "vagas": [{"vaga": "177979", "edital": E1, "situacao": "GRAVADA", "ativos": 1, "novos": 0, "saidas": 9}]
            }
        if funcao.startswith("conferencia_ler_"):
            return {}
        if funcao == "finalizar_conferencia":
            return {
                "situacao": "PARCIAL" if corpo["p_falhas"] else "CONCLUIDA",
                "novos": 2,
                "abertos": 2,
                "resolvidos": 0,
            }
        return {}


class Fluxo(unittest.TestCase):
    def _rodar(self, banco, lista=None):
        args = conferencias.argumentos(lista or ["--disparado-por", "agenda", "--dias-convocado", "15"])
        return conferencias.principal(args, configuracao={"url": "https://x", "chave": "k"}, chamar_rpc=banco)

    def test_iniciar_nao_repete(self):
        banco = _BancoFalso()
        self._rodar(banco)
        self.assertEqual(banco.opcoes["iniciar_conferencia"], {"tentativas": 1})

    def test_paginas_de_fichas_seguem_o_cursor(self):
        chamadas = []

        def chamar(funcao, corpo):
            chamadas.append((funcao, corpo))
            return {"linhas": [], "regras": [], "proximo": "f1" if corpo["p_apos"] is None else None}

        self.assertEqual(len(list(conferencias.paginas_de_fichas(chamar))), 2)
        self.assertEqual([c[1]["p_apos"] for c in chamadas], [None, "f1"])
        self.assertTrue(all(f == "conferencia_ler_fichas" for f, _ in chamadas))

    def test_cursor_parado_encerra(self):
        def chamar(funcao, corpo):
            return {"linhas": [{"id": "a"}], "proximo": "a"}

        self.assertEqual(len(list(conferencias.paginas_de_analises(chamar))), 2)

    def test_execucao_completa(self):
        banco = _BancoFalso()
        self.assertEqual(self._rodar(banco), 0)
        funcoes = [f for f, _ in banco.chamadas]
        self.assertEqual(funcoes[0], "iniciar_conferencia")
        self.assertEqual(funcoes.count("conferencia_ler_analises"), 2)
        self.assertEqual(banco.chamadas[0][1]["p_disparo"], "AGENDA")
        gravados = [c for f, c in banco.chamadas if f == "gravar_avisos_conferencia"][0]["p_avisos"]
        self.assertEqual(
            sorted(a["conferencia"] for a in gravados), ["ANALISE_APROVADA_ABAIXO_DO_CORTE", "CARGA_VARIACAO_BRUSCA"]
        )
        fim = banco.chamadas[-1][1]
        # Sem o cronograma no contexto (banco antes de 20261118150000), o módulo editais fica de fora,
        # sem falha: um aviso dele derrubaria o lote.
        self.assertEqual(sorted(fim["p_conferencias"]), sorted(c for c in CATALOGO if c not in do_modulo("editais")))
        self.assertEqual(fim["p_falhas"], [])

    def test_modulo_que_falha_nao_resolve_os_avisos_dele(self):
        banco = _BancoFalso(falhar={"conferencia_ler_cargas"})
        self.assertEqual(self._rodar(banco), 2)
        fim = banco.chamadas[-1][1]
        self.assertEqual(fim["p_falhas"], do_modulo("cargas"))
        self.assertNotIn("CARGA_VARIACAO_BRUSCA", fim["p_conferencias"])
        gravados = [c for f, c in banco.chamadas if f == "gravar_avisos_conferencia"][0]["p_avisos"]
        self.assertNotIn("CARGA_VARIACAO_BRUSCA", [a["conferencia"] for a in gravados])

    def test_classificacao_le_a_rpc_nova_e_cai_com_as_analises(self):
        banco = _BancoFalso()
        self._rodar(banco)
        funcoes = [f for f, _ in banco.chamadas]
        self.assertIn("conferencia_ler_listas_e_quadros", funcoes)
        self.assertNotIn("conferencia_ler_classificacao", funcoes)
        # Análises que caem no meio: a classificação também não roda (os avisos dela ficam).
        banco = _BancoFalso(falhar={"conferencia_ler_analises"})
        self.assertEqual(self._rodar(banco), 2)
        self.assertTrue(set(do_modulo("classificacao")) <= set(banco.chamadas[-1][1]["p_falhas"]))

    def test_seco_nao_grava(self):
        banco = _BancoFalso()
        self.assertEqual(self._rodar(banco, ["--seco", "--dias-convocado", "15"]), 0)
        self.assertFalse(any(f in ("iniciar_conferencia", "gravar_avisos_conferencia") for f, _ in banco.chamadas))

    def test_erro_geral_fecha_como_falha_sem_dado_pessoal(self):
        banco = _BancoFalso(falhar={"conferencia_ler_contexto"})
        self.assertEqual(self._rodar(banco), 1)
        fim = banco.chamadas[-1]
        self.assertEqual(fim[0], "finalizar_conferencia")
        self.assertNotIn("pessoa@exemplo.invalid", fim[1]["p_erro"])

    def test_dias_de_convocado_pelo_ambiente(self):
        import os

        antigo = os.environ.get("CONFERENCIA_DIAS_CONVOCADO")
        try:
            os.environ["CONFERENCIA_DIAS_CONVOCADO"] = "30"
            self.assertEqual(conferencias.argumentos([]).dias_convocado, 30)
            os.environ["CONFERENCIA_DIAS_CONVOCADO"] = "0"
            with self.assertRaises(SystemExit):
                conferencias.argumentos([])
        finally:
            if antigo is None:
                os.environ.pop("CONFERENCIA_DIAS_CONVOCADO", None)
            else:
                os.environ["CONFERENCIA_DIAS_CONVOCADO"] = antigo


if __name__ == "__main__":
    unittest.main()
