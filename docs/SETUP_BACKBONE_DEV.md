# SL Monitor — Sem Limite Telecom

Plataforma de inventário e monitoramento da infraestrutura de rede.

## Desenvolvimento
- Backend: FastAPI
- Banco: PostgreSQL 16 + PostGIS 3.x
- Monitoramento: Zabbix 4.4.x via conector local
- Frontend: React + Vite

## Configuração do banco em DEV
1. Crie um banco PostgreSQL de desenvolvimento com PostGIS 3.x habilitado.
2. Aplique database/migrations/001_backbone_switches.sql nesse banco.
3. Configure DATABASE_URL no serviço do backend. Exemplo: postgresql://usuario:senha@host:5432/sl_monitor_dev
4. Instale as dependências de backend/requirements.txt e reinicie a API.
5. Confira GET /api/v1/network/status e a documentação interativa em /docs.

## Endpoints de inventário
- GET /api/v1/network/status
- GET|POST /api/v1/network/sites
- GET|POST /api/v1/network/devices
- GET /api/v1/network/devices/{device_id}/ports
- GET|POST /api/v1/network/links
- GET /api/v1/network/rings

## Regras importantes
- Execute a migração primeiro em DEV, nunca diretamente em produção.
- Não cadastre rotas físicas presumidas: route_geom só deve ser preenchido com traçado importado ou validado.
- A descoberta LLDP/SNMP representa vizinhança lógica e precisa de conferência antes de ser tratada como infraestrutura física.
- Credenciais e chaves ficam em variáveis de ambiente, nunca no Git.
- O conector local deve iniciar comunicação de saída TLS; não exponha a API do Zabbix à internet.

## Estado
Os endpoints iniciais de inventário estão implementados. As telas de gestão, coleta completa de métricas/portas e descoberta LLDP/SNMP ainda precisam ser desenvolvidas e testadas em DEV.