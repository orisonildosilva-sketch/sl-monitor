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


## Diagnóstico SFP — implementação na DEV
- O endpoint de telemetria óptica classifica RX, TX, temperatura, tensão e corrente/bias com base nos nomes, chaves, unidades e valores enviados pelo conector.
- A associação à porta é feita por ifIndex reconhecido ou pelo nome literal e inequívoco da porta presente no item Zabbix. Se não houver correspondência única, o item permanece sem associação física.
- O cadastro de monitoramento exige RX em dBm, host Zabbix correto e correspondência com a porta física cadastrada nas duas pontas.
- TX, temperatura, tensão e corrente são opcionais; quando selecionados, precisam pertencer ao host e à porta corretos e apresentar unidade compatível.
- O status RX verifica direção, host, porta, unidade e atualidade da amostra. O estado fica UNKNOWN quando a telemetria está ausente, desatualizada ou não corresponde ao SFP cadastrado.
- Limites RX são específicos por ponta e devem ser preenchidos conforme a ficha técnica do módulo e o orçamento óptico do enlace. Não há limites universais pré-configurados.
- Alarmes de RX degradado/crítico são persistidos, reconhecidos e encerrados quando há recuperação confirmada. A ausência de leitura não encerra alarme.
- Histórico numérico inclui métricas DDM/laser e associa à porta quando a identificação é inequívoca.
- Itens de erros de entrada/saída, descartes e CRC de interfaces também são classificados no painel e persistidos no histórico quando o template Zabbix os fornece.
- O conector local consulta `trigger.get` e `event.get` no Zabbix 4.4.10, envia problemas/reconhecimentos/recuperações e preserva problemas ainda ativos há mais de 24 horas por meio do último evento do trigger.
- O backend grava os eventos de forma idempotente por `eventid`, relaciona `triggerid` e associa o host ao inventário somente quando a correspondência é inequívoca. Recuperações encerram o alarme do mesmo trigger.
- A tela Alarmes e eventos consolida alarmes de triggers do Zabbix e falhas do monitor óptico, mostra contadores abertos/reconhecidos/resolvidos e permite filtrar a lista sem escrever de volta no Zabbix.
- Campos adicionais de itemid TX, temperatura, tensão e corrente são adicionados por ALTER TABLE ... ADD COLUMN IF NOT EXISTS, sem apagar dados existentes.

### Requisitos dos templates SNMP
- Para descobrir interfaces: ifName/ifDescr, estado administrativo/operacional e contadores IF-MIB quando disponíveis.
- Para telemetria SFP por porta: itens RX/TX e sensores DDM devem identificar o ifIndex ou trazer o nome literal e único da interface no nome do item.
- Se o template expuser somente um valor agregado por switch, o SL Monitor não o atribui a uma porta SFP específica.
- Sensores sem leitura ou sem unidade compatível aparecem como indisponíveis; não são estimados nem convertidos sem base técnica.


## Taxa de interface

Unidades explicitamente informadas pelo Zabbix como bps/kbps/mbps/gbps ou bytes/s são convertidas para Mbps no painel. Contadores IF-MIB `ifInOctets`/`ifOutOctets` (32 bits) e `ifHCInOctets`/`ifHCOutOctets` (64 bits) são armazenados como inteiros exatos em tabela própria. A taxa é calculada por delta de octetos × 8 / segundos, limitada a intervalos de até 5 minutos. Rollover só é aceito quando o contador anterior está acima de 75% do limite e o atual abaixo de 25%; outros recuos são marcados como reset. A primeira leitura fica em aquecimento e não exibe Mbps.


## Conciliação do inventário geográfico e operacional

- `network_map_assets` continua sendo a camada geográfica e agora possui vínculos 1:1 para POP, equipamento, cabo de rota, cabo físico, caixa, splitter, enlace backbone e enlace óptico.
- A migração relaciona automaticamente somente registros com código idêntico ou identificador explícito (ID/hostid); não faz associação por semelhança de nome.
- A tela **Conferência do inventário** apresenta ativos pendentes, candidatos compatíveis e permite confirmar o vínculo manualmente.
- Os registros originais permanecem em suas tabelas; o vínculo não apaga, move ou duplica o cadastro operacional.
- CTO, clientes e caixas subterrâneas agora possuem cadastro operacional FTTx próprio (capacidade, endereço, referência de contrato, estado e observações) e podem ser criados e vinculados diretamente na tela de conciliação.
