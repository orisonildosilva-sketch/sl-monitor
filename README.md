# SL Monitor — Sem Limite Telecom

Sistema web de inventário, documentação e monitoramento de backbone, fibras ópticas e equipamentos de rede.

## Objetivos
- Documentar enlaces ponto a ponto, fibras, portas nas duas pontas, LAN-to-LAN, caixas, DIO, fusões e rotas.
- Integrar com Zabbix 4.4.10 inicialmente, em modo somente leitura.
- Exibir potência óptica RX/TX em dBm, estado de interfaces, tráfego, erros, triggers e eventos, quando disponibilizados pelos equipamentos e pelo Zabbix.
- Manter histórico de indisponibilidade e recuperação.
- Exibir mapa/topologia com estados: verde (normal), vermelho (queda), amarelo (sinal fraco/instável) e cinza (sem leitura/sem comunicação).

## Arquitetura planejada
- `backend/`: API Python/FastAPI e serviços de integração.
- `frontend/`: interface web React.
- `connector/`: conector instalado dentro da rede privada da Sem Limite. Deve iniciar conexão de saída autenticada/TLS; não expor a API do Zabbix publicamente.
- `database/`: migrações e estrutura PostgreSQL.
- `docs/`: decisões, arquitetura, implantação e operação.
- `.github/workflows/`: validações automatizadas.

## Ambientes
- `develop`: desenvolvimento e validação.
- `main`: produção, atualizada por Pull Request após revisão.
- Bancos e segredos DEV/PROD devem ser separados.
- Não colocar senhas, tokens, chaves privadas ou dados reais de clientes no Git.

## Zabbix
Versão inicial confirmada: **4.4.10**.
Endpoint previsto: `/zabbix/api_jsonrpc.php`.
Autenticação compatível com essa versão via `user.login`; não presumir suporte a API tokens.
O usuário da integração deve ter somente permissões de leitura para os grupos/hosts necessários.

## Segurança
- Somente leitura no Zabbix na primeira etapa.
- Não abrir a API do Zabbix diretamente para a internet.
- Usar VPN existente ou conector local com conexão de saída TLS.
- Guardar segredos em variáveis de ambiente/Secrets do provedor, nunca no repositório.
- Aplicar autenticação e autorização na aplicação.

## Estado do projeto
Estrutura documental e CI inicial. Backend, frontend, migrações e deploy serão implementados em etapas, com testes em DEV antes de produção.

## Desenvolvimento
Consulte [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) e [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Manual Mestre do projeto

Consulte o [Manual Mestre do SL Monitor](docs/MANUAL_MESTRE_SL_MONITOR.md) para arquitetura, infraestrutura Railway, banco de dados, Zabbix, SL Monitor Connector, instalação, operação, módulos, endpoints, diagnóstico e pendências. O documento não contém senhas ou chaves.

## Wiki e documentação técnica

Consulte a [Wiki técnica do SL Monitor](docs/WIKI.md). Toda alteração funcional deve atualizar a Wiki e seu histórico no mesmo conjunto de commits.
