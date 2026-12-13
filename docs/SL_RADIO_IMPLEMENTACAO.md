# SL Rádio — implementação em DEV

## Decisões aprovadas
- Projeto: repositório existente `orisonildosilva-sketch/sl-monitor`.
- Base de desenvolvimento: `develop`; branch de trabalho: `feature/sl-radio-dev`.
- Não criar projeto Railway, serviço, banco PostgreSQL ou ambiente novo.
- Fabricantes: Mimosa (B5, B5c, B5x e demais famílias compatíveis) e Cambium (ePMP, Force, PTP e PMP).
- Estratégia inicial de monitoramento: APIs dos fabricantes. Não habilitar SNMP/Zabbix como caminho primário nesta entrega.
- Escopo: inventário, documentação, mapa, enlaces PTP/PTMP, indicadores, alarmes e relatórios.

## Integração e limites técnicos
### Mimosa
Implementar adaptador isolado por fabricante/modelo. A API local REST deve ser usada somente nos modelos e firmwares cuja documentação/endpoint seja confirmado. A integração deve consultar status, identificação do dispositivo, dados Ethernet e informações do enlace quando disponíveis. O acesso deve ser HTTPS sempre que suportado. Não presumir que todos os rádios Mimosa expõem os mesmos campos ou endpoints. A integração com MMP poderá ser adicionada depois se houver API e autorização disponíveis.

### Cambium
Implementar adaptador cnMaestro REST API com OAuth2 Client Credentials quando a conta/plano e a instalação disponibilizarem a API. Alarmes e KPIs devem ser obtidos pelos endpoints documentados e disponíveis na instância do cliente. Não armazenar client secret no navegador. Não presumir que recursos REST/webhook estejam habilitados em toda instalação cnMaestro.

### Regra de integridade
Campo sem suporte no modelo, firmware ou API deve aparecer como “Não disponível”, nunca como zero ou valor estimado. Falha de autenticação, timeout e ausência de amostra devem ser estados distintos. Nenhum dado de telemetria será inventado.

## Arquitetura no SL Monitor atual
- Frontend: novo módulo lateral independente “SL Rádio”, sem misturar com Backbone P2P ou SL FTTx.
- Backend: novo router FastAPI incluído na aplicação existente.
- Persistência: tabelas novas no PostgreSQL atual, via migration SQL idempotente; não criar banco.
- Autenticação: reutilizar middleware e perfis existentes. Viewer consulta; operador administra inventário e documentação conforme permissões existentes; segredos somente no backend.
- Mapa: reutilizar infraestrutura geográfica e provedor de mapas já existentes.
- Coleta: serviço de polling controlado no backend, com intervalo configurável e limites por equipamento; sem executar chamadas a IPs arbitrários fornecidos pelo navegador.
- Integrações: conectividade de gerência por VLAN/VPN e allowlist de destinos; HTTPS e timeouts; credenciais criptografadas ou armazenadas em mecanismo de segredo do ambiente, nunca em logs/respostas.

## Modelo de dados proposto
1. `radio_sites`: torre/site, código, nome, endereço, latitude/longitude, altura, observações e estado.
2. `radio_devices`: site, fabricante, família/modelo, papel (AP, SM/CPE, PTP A/B), MAC, IP de gerência, firmware, serial, coordenadas/altura, azimute, polarização, frequência, largura de canal, estado cadastral e referência segura à credencial.
3. `radio_links`: código, nome, tecnologia (PTP/PTMP), ponta A/B, AP associado quando PTMP, distância, capacidade nominal, geometria, estado operacional, responsável e notas.
4. `radio_samples`: dispositivo/enlace, chave da métrica, valor, unidade, timestamp, fonte e qualidade/validade da amostra.
5. `radio_alarms`: origem, dispositivo/enlace, severidade, código, mensagem, abertura, atualização, encerramento e reconhecimento.
6. `radio_documents`: vínculo com site/dispositivo/enlace, tipo, referência/arquivo, versão, observações e auditoria.
7. `radio_integrations`: fabricante, tipo de integração, URL/base de API, identificador não secreto, estado e última sincronização. Segredos ficam fora de campos legíveis pela API.

## Telas do módulo
- Visão geral: total de rádios, enlaces PTP/PTMP, online, degradados, offline, sem coleta e alarmes ativos.
- Mapa: torres/sites e enlaces; cores por estado confirmado; filtros por fabricante, tecnologia e região.
- Inventário: busca, filtros, cadastro e ficha técnica do rádio.
- Enlaces: cadastro das pontas, associação AP/SM, capacidade, distância, documentação e histórico.
- Monitoramento: RSSI, SNR, noise floor, MCS, modulação, TX/RX, throughput, utilização/airtime, uptime, latência e perda somente quando expostos pela API daquele modelo.
- Alarmes: perda de comunicação, enlace down, degradação RF, capacidade/uso e latência/perda, com limites configuráveis e janela mínima para evitar flapping.
- Documentação: fotos, croquis, coordenadas, altura, azimute, frequência, canal, largura, polarização, responsável, histórico de manutenção e anexos.
- Relatórios: inventário, disponibilidade, qualidade RF, histórico de alarmes e manutenção; exportação CSV/PDF em etapa própria.

## API interna prevista
- `GET/POST /api/v1/radio/sites`
- `GET/POST /api/v1/radio/devices`, `GET/PATCH/DELETE /api/v1/radio/devices/{id}`
- `GET/POST /api/v1/radio/links`, `GET/PATCH/DELETE /api/v1/radio/links/{id}`
- `GET /api/v1/radio/dashboard`
- `GET /api/v1/radio/telemetry`
- `GET /api/v1/radio/alarms`, `POST /api/v1/radio/alarms/{id}/acknowledge`
- `GET/POST /api/v1/radio/integrations`, `POST /api/v1/radio/integrations/{id}/test`, `POST /api/v1/radio/integrations/{id}/sync`
- `GET/POST /api/v1/radio/documents`

## Fases de entrega
1. Fundação: migration, modelos/validação, router autenticado, navegação e telas de inventário/documentação.
2. Mapa e enlaces: sites georreferenciados, PTP/PTMP e associação de rádios.
3. Adaptadores: Mimosa e cnMaestro, teste de conexão e coleta sob demanda.
4. Monitoramento: histórico, dashboard, limites e alarmes.
5. Relatórios e validação: testes unitários/API, responsividade móvel e validação DEV.

## Critérios de aceite
- Todas as operações usam o PostgreSQL existente e a autenticação atual.
- Nenhum deploy/merge em produção.
- Testes verificam isolamento entre usuários/perfis, validação de IP/URL, proteção de segredos, timeout, API indisponível, campos não suportados e dados antigos.
- Teste real de cada adaptador depende de modelos/firmwares, endereços de gerência e credenciais de teste fornecidos pelo operador. Sem esses dados, telas e cadastro podem ser validados, mas telemetria real permanece “Não configurada”.
