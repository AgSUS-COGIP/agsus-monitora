"""Envia convocações pendentes pelo relay SMTP da AgSUS, a partir da rede autorizada."""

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


def enviar_smtp(item, *, host, porta, remetente, usuario=None, senha=None):
    if not EMAIL.fullmatch(item["email"]):
        return "DESTINATARIO_RECUSADO"
    mensagem = EmailMessage()
    mensagem["From"] = remetente
    mensagem["To"] = item["email"]
    mensagem["Subject"] = item["assunto"]
    mensagem["Message-ID"] = f"<convocacao-{item['id']}@{remetente.rsplit('@', 1)[1]}>"
    mensagem.set_content(item["mensagem"])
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
    except (OSError, smtplib.SMTPException):
        if smtp is not None:
            smtp.close()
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
    args = parser.parse_args()
    if not 1 <= args.limite <= 100:
        parser.error("Use de 1 a 100 envios por execução.")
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
