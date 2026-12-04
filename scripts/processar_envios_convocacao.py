"""Envia convocações pendentes pelo SMTP institucional da AgSUS.

Roda no GitHub Actions (.github/workflows/envios-de-convocacao.yml), pedido pelo banco a cada
10 minutos quando a fila está ativa e tem envio na fila (migration 20261204120000). O SMTP é o
da conta institucional (smtp.gmail.com, 587, STARTTLS, senha de app), nos segredos do repositório.
`--diagnostico` só conecta, liga o TLS e faz login: não lê a fila nem envia nada.
O repositório é público: o log só traz contagens e categorias, nunca endereço nem conteúdo.
"""

import argparse
import json
import os
import re
import smtplib
import ssl
from collections import Counter
from email.message import EmailMessage
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

EMAIL = re.compile(r"[A-Za-z0-9._%+!#$&=~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\Z")


class SemRedirecionamento(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def processar(rpc, enviar, limite):
    contagem = Counter()
    for _ in range(limite):
        item = rpc("reivindicar_envio_convocacao", {})
        if item is None:
            break
        if item.get("cancelado") is True:
            contagem["CANCELADO"] += 1
            continue
        resultado = enviar(item)
        gravado = rpc(
            "concluir_envio_convocacao",
            {
                "p_envio": item["id"],
                "p_token": item["token"],
                "p_resultado": resultado,
            },
        )
        if gravado is not True:
            raise RuntimeError("O resultado do SMTP não foi registrado.")
        contagem[resultado] += 1
        if resultado == "SMTP_INDISPONIVEL":
            break
    return dict(contagem)


def conectar_smtp(*, host, porta, usuario=None, senha=None):
    """Abre a conexão com TLS e faz login; devolve o cliente ou levanta OSError/SMTPException."""
    contexto = ssl.create_default_context()
    smtp = None
    try:
        if porta == 465:
            smtp = smtplib.SMTP_SSL(host, porta, timeout=12, context=contexto)
        else:
            smtp = smtplib.SMTP(host, porta, timeout=12)
            smtp.starttls(context=contexto)
        if usuario:
            smtp.login(usuario, senha)
        return smtp
    except (OSError, smtplib.SMTPException):
        if smtp is not None:
            smtp.close()
        raise


def diagnosticar_smtp(*, host, porta, usuario=None, senha=None):
    """Conecta, liga o TLS e faz login, sem enviar nada. Devolve só a categoria do resultado."""
    try:
        smtp = conectar_smtp(host=host, porta=porta, usuario=usuario, senha=senha)
    except smtplib.SMTPAuthenticationError:
        return "LOGIN_RECUSADO"
    except (OSError, smtplib.SMTPException):
        return "SMTP_INDISPONIVEL"
    try:
        smtp.noop()
    except (OSError, smtplib.SMTPException):
        return "SMTP_INDISPONIVEL"
    finally:
        smtp.close()
    return "SMTP_OK"


def enviar_smtp(item, *, host, porta, remetente, usuario=None, senha=None):
    if not EMAIL.fullmatch(item["email"]):
        return "DESTINATARIO_RECUSADO"
    mensagem = EmailMessage()
    mensagem["From"] = remetente
    mensagem["To"] = item["email"]
    mensagem["Subject"] = item["assunto"]
    mensagem["Message-ID"] = f"<convocacao-{item['id']}@{remetente.rsplit('@', 1)[1]}>"
    mensagem.set_content(item["mensagem"])
    try:
        smtp = conectar_smtp(host=host, porta=porta, usuario=usuario, senha=senha)
    except (OSError, smtplib.SMTPException):
        return "SMTP_INDISPONIVEL"

    try:
        recusados = smtp.send_message(mensagem, from_addr=remetente, to_addrs=[item["email"]])
        return "DESTINATARIO_RECUSADO" if recusados else "ACEITO_SMTP"
    except smtplib.SMTPRecipientsRefused:
        return "DESTINATARIO_RECUSADO"
    except (smtplib.SMTPSenderRefused, smtplib.SMTPDataError):
        return "REJEITADO_SMTP"
    except (OSError, smtplib.SMTPException):
        # Pode ter havido aceitação antes da queda. O processador nunca reenvia este item.
        return "RESPOSTA_INDETERMINADA"
    finally:
        smtp.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limite", type=int, default=25)
    parser.add_argument(
        "--diagnostico",
        action="store_true",
        help="Só testa conexão, TLS e login no SMTP; não lê a fila nem envia nada.",
    )
    args = parser.parse_args()
    if not 1 <= args.limite <= 100:
        parser.error("Use de 1 a 100 envios por execução.")
    if args.diagnostico:
        try:
            host = os.environ["CONVOCACOES_SMTP_HOST"]
            porta = int(os.environ["CONVOCACOES_SMTP_PORT"])
            usuario = os.environ.get("CONVOCACOES_SMTP_USER")
            senha = os.environ.get("CONVOCACOES_SMTP_PASSWORD")
            if not host or not 1 <= porta <= 65535 or bool(usuario) != bool(senha):
                raise ValueError
        except (KeyError, ValueError):
            parser.error("Configure o SMTP institucional antes do diagnóstico.")
        resultado = diagnosticar_smtp(host=host, porta=porta, usuario=usuario, senha=senha)
        print(json.dumps({"diagnostico": resultado}))
        return 0 if resultado == "SMTP_OK" else 1
    try:
        base = os.environ.get("SUPABASE_URL") or os.environ["VITE_SUPABASE_URL"]
        url = urlsplit(base)
        chave = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
        host = os.environ["CONVOCACOES_SMTP_HOST"]
        porta = int(os.environ["CONVOCACOES_SMTP_PORT"])
        remetente = os.environ["CONVOCACOES_SMTP_FROM"]
        usuario = os.environ.get("CONVOCACOES_SMTP_USER")
        senha = os.environ.get("CONVOCACOES_SMTP_PASSWORD")
        if (
            url.scheme != "https"
            or not url.hostname
            or url.username
            or url.query
            or url.fragment
            or url.path.rstrip("/")
            or not chave
            or not host
            or not 1 <= porta <= 65535
            or not EMAIL.fullmatch(remetente)
            or bool(usuario) != bool(senha)
        ):
            raise ValueError
    except (KeyError, ValueError):
        parser.error("Configure o Supabase e o SMTP institucional antes de processar a fila.")

    navegador_http = build_opener(SemRedirecionamento())

    def rpc(nome, parametros):
        requisicao = Request(
            f"{base.rstrip('/')}/rest/v1/rpc/{nome}",
            data=json.dumps(parametros).encode(),
            headers={"apikey": chave, "Authorization": f"Bearer {chave}", "Content-Type": "application/json"},
        )
        with navegador_http.open(requisicao, timeout=12) as resposta:
            return json.load(resposta)

    def enviar(item):
        return enviar_smtp(item, host=host, porta=porta, remetente=remetente, usuario=usuario, senha=senha)

    try:
        totais = processar(rpc, enviar, args.limite)
    except (OSError, ValueError, RuntimeError, KeyError):
        print("Processamento interrompido. Confira a situação no histórico da fila.")
        return 1
    print(json.dumps(totais))
    return 1 if totais.get("SMTP_INDISPONIVEL") else 0


if __name__ == "__main__":
    raise SystemExit(main())
