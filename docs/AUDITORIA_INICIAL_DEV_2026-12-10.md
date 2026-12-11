# Auditoria inicial — SL Monitor DEV

**Data:** 10/12/2026  
**Branch auditada:** `develop`  
**Escopo:** leitura estática do README, documentação, FastAPI, cliente Zabbix, schema SQL, rotas de rede/engenharia e entrada React.  
**Importante:** esta auditoria foi feita por inspeção do código no GitHub. Não representa execução de testes, validação do banco, nem teste de conectividade com o Zabbix ou Railway.

## Resumo

O repositório já contém uma base funcional relevante: frontend React/Vite, API FastAPI, PostgreSQL/PostGIS, cadastro de sites/equipamentos/enlaces, engenharia geográfica, conector local e cliente JSON-RPC para Zabbix 4.4.x. Portanto, a evolução deve continuar neste repositório, sem iniciar um projeto paralelo.

## Achados prioritários

### P0 — Inconsistência entre tipos de ativos e banco

- `backend/app/network_engineering.py` declara tipos como `MPLS_DEVICE`, `DIO`, `CEO` e `SUB`.
- A constraint de `network_map_assets.asset_type` em `backend/app/schema.sql` lista outro conjunto: `POP`, `OLT`, `CTO`, `SPLITTER`, `FIBER_CABLE`, `PTP_LINK`, `RADIO`, `CUSTOMER`, `MANHOLE`, `OTHER`.
- Isso pode fazer o backend aceitar um tipo que o PostgreSQL rejeita ao salvar. É necessário unificar enum/constraint e criar migração compatível com dados já existentes.

### P0 — Autorização da API precisa de auditoria completa

- O trecho inspecionado de `backend/app/main.py` mostra CORS e uma chave compartilhada específica para o conector.
- Não foi identificada, nos arquivos inspecionados, uma política central de autenticação/autorização aplicada a todas as rotas de cadastro, edição, exclusão, backup e engenharia.
- Antes de expor a API fora da rede privada, mapear todas as rotas e exigir autenticação, papéis/permissões e auditoria. CORS não substitui autenticação.

### P1 — Capacidade de cabos incompleta

- A constraint de `fiber_cables.fiber_count` aceita 12, 24, 36, 48, 60 e 72 fibras.
- A documentação e o escopo operacional também precisam contemplar 96 e 144 FO (e validar se 60 FO é realmente uma capacidade usada no inventário).
- Ajustar constraint e validações de API em migração, sem truncar nem reclassificar registros existentes.

### P1 — Indicadores do dashboard ainda são placeholders

- `/api/v1/dashboard/summary` calcula hosts e disponibilidade de interfaces a partir do último relatório do conector.
- No trecho inspecionado, `links_total` e `active_alerts` são retornados fixos como zero.
- Conectar esses indicadores às tabelas reais de enlaces e eventos, distinguindo ausência de dados de valor zero.

### P1 — Dois modelos de inventário precisam de uma fonte de verdade

- O banco possui `sites/network_devices/device_ports/backbone_links/fiber_cables`.
- Também possui `network_map_assets/network_engineering_documents`, usado pelas telas de engenharia e mapa.
- Definir o relacionamento entre os modelos e uma estratégia de migração/compatibilidade para evitar duplicidade de POPs, equipamentos, cabos e enlaces.

### P1 — Configuração do frontend ainda aponta para ambiente Railway

- `frontend/src/App.jsx` usa uma URL Railway como fallback de API.
- Para implantação Debian, a URL deve vir de variável de ambiente e o build de DEV deve falhar de forma explícita ou exibir estado de configuração ausente, em vez de chamar silenciosamente um ambiente externo.

### P2 — Integração Zabbix

- `backend/app/zabbix.py` implementa JSON-RPC, `user.login`, `host.get` e `user.logout`, compatíveis com o fluxo documentado para Zabbix 4.4.
- Manter o conector em modo somente leitura, limitar grupos/hosts consultados, tratar timeout/erros e registrar o horário da última coleta.
- A próxima etapa é validar no Zabbix real os campos disponíveis para interfaces, itens, histórico e eventos; não presumir que RX/TX óptico exista em todos os equipamentos.

## Plano de correção recomendado

1. Inventariar todas as rotas e mapear autenticação/permissões.
2. Unificar os tipos de ativos entre frontend, Pydantic e PostgreSQL.
3. Criar migrações versionadas (não depender apenas de alterações ad hoc no schema de startup).
4. Consolidar a fonte de verdade dos ativos e vínculos físicos/lógicos.
5. Ligar os KPIs do NOC aos dados reais e apresentar estados `sem dados` explicitamente.
6. Parametrizar URL da API e preparar deploy Debian separado para DEV.
7. Criar testes automatizados para modelos, migrações, endpoints, conector e regras de topologia.
8. Validar o conector com uma conta Zabbix de leitura e rede privada/VPN antes de qualquer produção.

## Regra de implantação

Todas as correções serão desenvolvidas e testadas em `develop`. Não alterar `main`, produção, banco de produção nem configuração do Zabbix sem aprovação explícita.
