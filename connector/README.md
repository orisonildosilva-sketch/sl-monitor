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

## Compilar executável Windows

Com o SDK .NET 8 instalado, abra PowerShell na raiz do repositório:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\connector\build-windows.ps1
```

O executável autocontido será gerado em `connector/artifacts/win-x64`. Copie `appsettings.example.json` para `appsettings.json` e preencha os dados do Zabbix privado, a URL da API DEV e a chave do conector. Não versionar `appsettings.json`.

## Instalar como serviço do Windows

1. Compile com `build-windows.ps1`.
2. No diretório `connector/artifacts/win-x64`, copie `appsettings.example.json` para `appsettings.json`.
3. Configure no arquivo local o endereço privado do Zabbix, a URL da API DEV e o valor da propriedade `ConnectorKey` igual ao segredo `CONNECTOR_SHARED_SECRET` do serviço API DEV na Railway. Não envie esse arquivo ao Git.
4. Abra PowerShell como Administrador e execute `./install-service.ps1`.
5. Para remover o serviço sem apagar os arquivos/configuração, execute `./remove-service.ps1`.

O serviço usa a conta LocalSystem por padrão. Garanta que a máquina tenha rota de rede/VPN para o Zabbix e saída HTTPS para a API DEV. O conector consulta somente dados; não executa comandos de configuração nos equipamentos.
