import smtplib
from unittest.mock import Mock

from scripts.processar_envios_convocacao import enviar_smtp, processar

ITEM = {
    "id": "00000000-0000-4000-a000-000000000002",
    "token": "00000000-0000-4000-a000-000000000004",
    "email": "destino@example.org",
    "assunto": "Convocação de teste",
    "mensagem": "Mensagem sintética.",
}


def test_processa_um_por_vez_e_registra_so_o_resultado():
    rpc = Mock(side_effect=[{"cancelado": True}, ITEM, True, None])
    enviar = Mock(return_value="DESTINATARIO_RECUSADO")
    assert processar(rpc, enviar, 10) == {"CANCELADO": 1, "DESTINATARIO_RECUSADO": 1}
    enviar.assert_called_once_with(ITEM)
    assert rpc.call_args_list[2].args == (
        "concluir_envio_convocacao",
        {
            "p_envio": ITEM["id"],
            "p_token": ITEM["token"],
            "p_resultado": "DESTINATARIO_RECUSADO",
        },
    )


def test_envia_individualmente_com_tls_e_trata_queda_como_incerteza(monkeypatch):
    cliente = Mock()
    cliente.send_message.side_effect = [{}, smtplib.SMTPServerDisconnected("queda simulada")]
    monkeypatch.setattr(smtplib, "SMTP", Mock(return_value=cliente))
    opcoes = {"host": "relay.example.org", "porta": 587, "remetente": "convocacao@example.org"}
    assert enviar_smtp(ITEM, **opcoes) == "ACEITO_SMTP"
    assert cliente.starttls.called
    assert cliente.send_message.call_args.kwargs["to_addrs"] == [ITEM["email"]]
    assert enviar_smtp(ITEM, **opcoes) == "RESPOSTA_INDETERMINADA"


def test_para_o_lote_se_o_smtp_estiver_indisponivel():
    rpc = Mock(side_effect=[ITEM, True])
    assert processar(rpc, Mock(return_value="SMTP_INDISPONIVEL"), 10) == {"SMTP_INDISPONIVEL": 1}
    assert rpc.call_count == 2


def test_diagnostico_conecta_e_faz_login_sem_enviar(monkeypatch):
    from scripts.processar_envios_convocacao import diagnosticar_smtp

    cliente = Mock()
    monkeypatch.setattr(smtplib, "SMTP", Mock(return_value=cliente))
    opcoes = {"host": "smtp.example.org", "porta": 587, "usuario": "conta@example.org", "senha": "x"}
    assert diagnosticar_smtp(**opcoes) == "SMTP_OK"
    assert cliente.starttls.called
    cliente.login.assert_called_once_with("conta@example.org", "x")
    assert not cliente.send_message.called
    assert cliente.close.called


def test_diagnostico_separa_login_recusado_de_servidor_fora(monkeypatch):
    from scripts.processar_envios_convocacao import diagnosticar_smtp

    cliente = Mock()
    cliente.login.side_effect = smtplib.SMTPAuthenticationError(535, b"recusado")
    monkeypatch.setattr(smtplib, "SMTP", Mock(return_value=cliente))
    opcoes = {"host": "smtp.example.org", "porta": 587, "usuario": "conta@example.org", "senha": "x"}
    assert diagnosticar_smtp(**opcoes) == "LOGIN_RECUSADO"
    monkeypatch.setattr(smtplib, "SMTP", Mock(side_effect=OSError("sem rota")))
    assert diagnosticar_smtp(**opcoes) == "SMTP_INDISPONIVEL"
