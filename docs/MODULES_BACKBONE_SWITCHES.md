# Módulos Backbone e Switches — SL Monitor / SEM LIMITE NETMAP

## Escopo
Construir dentro do SL Monitor os módulos de Backbone IP, Switches/Portas e Descoberta de Topologia, mantendo o foco exclusivo na rede de transporte e infraestrutura da Sem Limite Telecom.

## Regras do projeto
- Backbone representado em anéis, com POPs e enlaces ponto a ponto.
- Não cadastrar CTOs nem módulos DP/RH/ponto.
- Cabos ópticos aceitos: 12, 24, 36, 48, 60 e 72FO.
- Fibras numeradas e identificadas por cores; disponibilidade, uso, reserva e defeito.
- Rotas devem seguir traçados reais importados ou levantados. Não desenhar linhas retas presumidas entre POPs.
- Distinguir topologia lógica descoberta (LLDP/SNMP) de infraestrutura física validada.
- Integração inicial com Zabbix 4.4.10 somente leitura.
- Conector local inicia conexão de saída TLS; não expor Zabbix diretamente à internet.
- Limites de potência óptica e regras de alarme serão configuráveis e definidos com dados reais.

## Módulo 1 — Backbone IP
- Cadastro de POPs e sites.
- Cadastro de anéis e enlaces com ponta A/B.
- Equipamento e porta em cada ponta.
- Capacidade do enlace, protocolo, redundância e estado operacional.
- Mapa geográfico com rota, origem dos dados e indicação de validação em campo.
- Indicadores de capacidade, utilização, disponibilidade e histórico.

## Módulo 2 — Switches e portas
- Inventário por fabricante/modelo/IP/POP.
- Portas por switch, ifIndex, nome, descrição, velocidade, duplex e MAC.
- Estado administrativo e operacional.
- Tráfego RX/TX, erros, descartes e histórico, conforme métricas existentes no Zabbix.
- CPU, memória e temperatura quando o equipamento expuser esses dados.
- Filtros por POP, fabricante, modelo, status e uplink.

## Módulo 3 — Topologia automática
- Descoberta de vizinhos via LLDP e SNMP.
- Registro de porta local, equipamento remoto, porta remota e data da descoberta.
- Comparação entre descoberta e inventário cadastrado.
- A descoberta não cria automaticamente rota física validada.
- Tela de divergências para conferência e aprovação.

## Banco
Migração inicial: `database/migrations/001_backbone_switches.sql`.
Entidades: sites, network_devices, device_ports, backbone_rings, backbone_links, fiber_cables, fiber_strands, topology_neighbors, monitoring_samples, network_events e discovery_runs.

## Sequência de implementação
1. Aplicar e testar migração em DEV.
2. API de leitura/cadastro para POPs, equipamentos, portas, anéis, enlaces e cabos.
3. Normalização dos dados recebidos do conector Zabbix.
4. Coleta de interfaces, tráfego, erros, triggers e eventos.
5. Descoberta LLDP/SNMP com revisão humana.
6. Telas de backbone, switches, portas e topologia.
7. Testes de aceitação em DEV antes de qualquer promoção para main.

## Módulo de enlaces ópticos SFP — primeira etapa
- Modelo físico: POP A → switch A → porta/SFP A → fibra → porta/SFP B → switch B → POP B.
- Cadastro de capacidade, número/cor da fibra, tipo/velocidade/fabricante e comprimento de onda do módulo em cada ponta.
- A API disponibiliza `GET/POST /api/v1/network/engineering/fiber/optical-links`.
- Valida que cada porta pertence ao switch informado e impede reutilizar uma porta em outro enlace não encerrado.
- Portas são liberadas quando o enlace passa para `RETIRED`.
- Esta etapa registra a topologia física. A leitura automática de TX/RX dBm, temperatura, tensão, corrente do laser e estado via Zabbix depende da ampliação do conector para enviar itens/valores e do mapeamento desses itens às portas físicas.
- Não exibir valores ópticos estimados: sem item correspondente no Zabbix, a leitura deve permanecer como indisponível.

## Próximas entregas
1. Tela do módulo SFP no frontend consumindo a API de enlaces ópticos.
2. Ampliar o conector local para coletar itens de interface e telemetria óptica disponíveis no Zabbix existente.
3. Associar item/host/interface do Zabbix à porta cadastrada e mostrar TX/RX com horário da última coleta.
4. Validar os dados em DEV com MikroTik, Huawei e ZTE antes de habilitar alertas.
