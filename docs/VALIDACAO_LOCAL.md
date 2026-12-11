# Validação local do SL Monitor (Windows)

O GitHub Actions está sem runner disponível no momento (jobs encerram com `runner_id=0` e zero etapas). Para executar os mesmos testes na estação Windows, use o script incluído no repositório.

## Pré-requisitos

- Windows PowerShell 5.1 ou PowerShell 7.
- Python 3.12 ou superior compatível com as dependências do backend.
- Node.js LTS e npm.
- Acesso à internet para instalar dependências na primeira execução.

## Executar

Abra o PowerShell na raiz do repositório e rode:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\validate-dev.ps1
```

O script:
1. limpa variáveis de conexão e segredos no processo de teste para impedir uso acidental de produção;
2. instala dependências Python e executa `pytest` em `backend/tests`;
3. instala dependências npm e executa o build Vite do frontend;
4. interrompe a execução no primeiro erro.

O script não conecta ao Zabbix, não altera o banco da empresa e não publica em produção. A validação de integração real continua dependendo do conector local e de um ambiente Zabbix DEV/controle de leitura.
