# Conector local

Componente executado dentro da rede/VPN da Sem Limite. Deve iniciar conexões de saída autenticadas com TLS até a API do SL Monitor e consultar o Zabbix 4.4.10 pela rede privada. Não abrir porta pública para a API do Zabbix. Não registrar senhas nos logs.

## Dados coletados

A cada ciclo configurado, o conector consulta em modo somente leitura:
- Hosts, interfaces e grupos;
- Itens monitorados e valores atuais;
- Triggers e seus hosts associados;
- Eventos de problema e recuperação das últimas 24 horas;
- Último evento de triggers que continuam em estado de problema, mesmo quando começaram há mais de 24 horas.

A API do SL Monitor associa eventos a equipamentos do inventário somente quando a relação trigger/host é inequívoca. Eventos repetidos são processados de forma idempotente por `eventid`; eventos de recuperação encerram os alarmes abertos do mesmo `triggerid`.

## Segurança e operação

- Usar uma conta Zabbix dedicada com permissões somente de leitura.
- Manter `ZABBIX_URL`, usuário, senha e `CONNECTOR_KEY` no arquivo local protegido do Windows; nunca versionar `appsettings.json`.
- Preferir HTTPS/TLS para o endpoint do SL Monitor e rede privada/VPN para o Zabbix.
- O conector não envia comandos de configuração aos equipamentos nem altera hosts, itens, triggers ou eventos no Zabbix.
- Se a consulta de triggers ou eventos falhar, o ciclo continua enviando hosts/itens; a falha é registrada sem expor credenciais.
