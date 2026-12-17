"""
Serviço que lê o PDF de anexos do edital fora da Vercel.

Sobe o mesmo código de api/anexos-do-edital.py (sessão e permissão conferidas lá)
como um servidor HTTP interno. Quem chama é o server/servidor.ts, no endereço de
ANEXOS_URL; a porta não deve ser publicada para fora.

    python server/anexos.py        # HOST (127.0.0.1) e PORT (8001)
"""

import importlib.util
import os
from http.server import ThreadingHTTPServer
from pathlib import Path

ROTA = "/api/anexos-do-edital"
ARQUIVO = Path(__file__).resolve().parent.parent / "api" / "anexos-do-edital.py"


def carregar_rota():
    especificacao = importlib.util.spec_from_file_location("anexos_do_edital", ARQUIVO)
    modulo = importlib.util.module_from_spec(especificacao)
    especificacao.loader.exec_module(modulo)
    return modulo.handler


class Servico(carregar_rota()):
    # Pedido parado não prende a linha de execução para sempre.
    timeout = 30

    def _fora_da_rota(self):
        return self.path.split("?", 1)[0] != ROTA

    def do_GET(self):
        if self.path == "/up":
            return self._responder(200, {"ok": True})
        if self._fora_da_rota():
            return self._responder(404, {"erro": "Não encontrado."})
        return super().do_GET()

    def do_POST(self):
        if self._fora_da_rota():
            return self._responder(404, {"erro": "Não encontrado."})
        return super().do_POST()


def criar_servico(host, porta):
    return ThreadingHTTPServer((host, porta), Servico)


if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1")
    porta = int(os.environ.get("PORT", "8001"))
    print(f"Leitura de anexos em http://{host}:{porta}", flush=True)
    criar_servico(host, porta).serve_forever()
