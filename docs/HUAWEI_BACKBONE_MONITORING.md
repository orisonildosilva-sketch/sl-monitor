# Projeto — Monitoramento de Backbone Huawei via Zabbix

Status: especificação técnica para desenvolvimento isolado (DEV)
Branch: `feature/huawei-backbone-monitoring`
Escopo inicial: cabo físico com 12 fibras, enlace PTP entre dois POPs, equipamentos Huawei, telemetria exclusivamente via Zabbix.

## 1. Objetivo

Correlacionar os dados já coletados pelo Zabbix com os enlaces ópticos e rotas geográficas cadastrados no SL Monitor. O mapa KMZ/KML deve representar a condição observada com clareza, sem declarar rompimento físico ou coordenada exata quando os dados disponíveis só comprovam perda de comunicação.

## 2. Modelo físico e lógico

Hierarquia:

- Cabo físico: um cabo óptico com 12 fibras.
- Fibras: 01 a 12, cada uma com número, cor, situação de uso/reserva e observações.
- Enlace lógico/óptico: ponta A e ponta B, equipamento Huawei, porta/ifIndex e hostid Zabbix em cada ponta.
- Rota geográfica: geometria real do cabo importada de KMZ/KML ou validada em campo.
- Segmentos: partes da rota associadas a pontos intermediários monitorados, quando existirem.

Importante: por estarem no mesmo cabo, as 12 fibras compartilham o mesmo trajeto físico do cabo. Os comprimentos de 40 km e 30 km informados para fibras 1 e 2 devem ser guardados como comprimentos ópticos/medidos por fibra, se forem leituras distintas; não devem gerar geometrias físicas diferentes automaticamente. O comprimento físico da rota do cabo é um atributo separado. Diferenças ópticas podem decorrer de patch cords, caminhos internos, derivações ou medição e precisam ser validadas.

## 3. Dados Huawei via Zabbix

Não presumir OIDs ou nomes de itens específicos para todos os modelos Huawei. O cadastro deve associar os itens efetivamente existentes no Zabbix:

- hostid/host Huawei da ponta A e da ponta B;
- itemid de estado operacional da interface (ifOperStatus ou item equivalente);
- itemid de estado administrativo (ifAdminStatus ou equivalente);
- itemid de RX óptico em dBm, se fornecido pelo template;
- itemid de TX óptico em dBm, se fornecido pelo template;
- itens opcionais de temperatura, tensão e bias do SFP;
- triggerid e eventos associados ao enlace/porta.

O mapeamento deve validar host, interface/ifIndex, unidade e atualidade. Se o template Huawei não expuser uma métrica, exibir “Não disponível”; nunca estimar TX/RX nem inventar valores. Manter compatibilidade com a versão Zabbix já conectada ao ambiente; a especificação não exige atualização do Zabbix.

## 4. Estados e regras de correlação

Estados sugeridos:

- NORMAL: telemetria atual e interfaces relevantes operacionais.
- DEGRADED: RX/TX fora dos limites configurados para aquele SFP/enlace, com amostra válida.
- LINK_DOWN: interface monitorada em estado down ou trigger equivalente ativo.
- DEVICE_UNREACHABLE: host/POP indisponível; não atribuir automaticamente rompimento ao cabo.
- UNKNOWN: ausência, atraso ou inconsistência de dados.
- MAINTENANCE: manutenção cadastrada; suprimir alarmes operacionais conforme política.
- RECOVERING: interface/telemetria voltou, aguardando janela de estabilidade configurável.

Regras:

1. Interface administrativamente down não deve ser classificada como rompimento; registrar como desativação/configuração.
2. Se os dois equipamentos Huawei estiverem acessíveis e as interfaces correspondentes apresentarem down, classificar como falha do enlace com alta confiança.
3. Se um equipamento inteiro estiver unreachable, classificar como indisponibilidade do equipamento/POP e marcar o enlace como impacto provável, não rompimento confirmado.
4. Se houver apenas um lado com falha, classificar como falha unilateral/indeterminada até receber evidência adicional.
5. RX baixo pode indicar degradação óptica, sujeira, conector, dobra, atenuação ou rompimento; não usar RX isolado como prova de rompimento.
6. Eventos do Zabbix devem ser processados de forma idempotente, usando eventid e relação com triggerid; recuperação encerra somente o evento correlacionado.
7. Aplicar debounce/janela de estabilidade configurável para evitar oscilação de cor do mapa.
8. A falta de telemetria nunca deve ser tratada como recuperação.

## 5. Comportamento do KMZ/mapa

- Verde: enlace/segmento normal.
- Amarelo: degradação óptica ou falha unilateral em investigação.
- Vermelho: falha de enlace confirmada pela regra de correlação.
- Cinza: estado desconhecido ou dados desatualizados.
- Roxo/ícone de manutenção: intervenção programada.

Sem OTDR remoto ou medição georreferenciada, o mapa pode destacar a rota inteira do cabo afetado, mas não deve inserir um pin de rompimento em quilometragem estimada. Se houver pontos intermediários monitorados, colorir somente o segmento delimitado por eles. O popup deve mostrar: nome do cabo, POP A/B, Huawei/portas, fibra(s) associadas, estado, início do evento, última amostra, evidências Zabbix e nível de confiança.

## 6. Impacto nas 12 fibras

O evento de cabo compartilhado deve gerar uma ocorrência de impacto físico potencial sobre o conjunto de 12 fibras, mas não declarar individualmente as 12 fibras rompidas se não houver telemetria/circuitos por fibra. O painel deve separar:

- estado do cabo/rota;
- estado dos enlaces monitorados;
- estado de utilização de cada fibra (ativa, reserva, indisponível, desconhecida);
- impacto estimado do evento no conjunto de fibras.

Quando uma única interface PTP cair, só o enlace mapeado deve ser marcado como down. O cabo pode ser destacado como “suspeita de falha/impacto” até que evidências de outros circuitos ou validação em campo confirmem falha comum.

## 7. API e persistência — proposta

Reutilizar as entidades existentes de sites, network_devices, device_ports, backbone_links, fiber_cables, fiber_strands, optical_links, network_events e network_map_assets sempre que o schema atual comportar.

Novos campos/tabelas só após inspeção das migrações e do schema real. Campos conceituais necessários:

- zabbix_hostid e zabbix_itemid por métrica/ponta;
- interface_name e ifIndex;
- last_value, last_clock e unit;
- status calculado e confidence;
- eventid/triggerid, severity, acknowledged, recovery_eventid;
- relação de evento com enlace, cabo, segmento e rota.

Endpoints propostos (confirmar convenções atuais antes de codificar):

- GET /api/v1/network/backbone-monitoring/links
- GET /api/v1/network/backbone-monitoring/links/{link_id}
- GET /api/v1/network/backbone-monitoring/events
- POST /api/v1/network/backbone-monitoring/mappings/validate
- POST /api/v1/network/backbone-monitoring/simulate (somente DEV/teste, sem enviar comandos ao Zabbix)

As rotas de leitura devem manter autenticação e autorização atuais. O conector Zabbix continua com conexão de saída TLS; não expor o Zabbix diretamente na internet. Não armazenar tokens em logs.

## 8. Interface do usuário

Tela “Backbone > Monitoramento”:

- cards: enlaces normais, degradados, down, desconhecidos;
- tabela de enlaces PTP com POP A/B, modelo Huawei, porta A/B, fibras associadas, distância, RX/TX e status;
- mapa com estilo por estado e filtro por POP, cabo, fibra e severidade;
- detalhe lateral com evidências e histórico;
- botão “Simular falha” restrito a DEV, com banner permanente “SIMULAÇÃO — NÃO É ALARME REAL”.

No detalhe do cabo, mostrar as 12 fibras e distinguir fibra ativa/reserva de fibra com falha confirmada. Exibir as distâncias ópticas informadas (por exemplo, F1 40 km e F2 30 km) sem tratá-las como dois traçados físicos independentes.

## 9. Critérios de aceitação

1. Criar um cabo com 12 fibras e associar um enlace Huawei PTP a uma ou mais fibras utilizadas.
2. Associar hostid, ifIndex e itens reais do Zabbix às duas pontas.
3. Rejeitar mapeamento ambíguo, host incorreto, unidade inválida ou item desatualizado.
4. Interface down nas duas pontas, com hosts acessíveis, cria evento de enlace confirmado e colore a rota vermelha.
5. Host inteiro indisponível gera alerta de equipamento/POP e não declara rompimento confirmado.
6. RX abaixo do limite gera amarelo/degradação, conforme limites específicos do SFP.
7. Recuperação válida após janela de estabilidade retorna a rota ao verde e encerra o evento correto.
8. Sem dados suficientes, o mapa mostra cinza/UNKNOWN.
9. Nenhum pin de rompimento com coordenada exata é criado sem OTDR ou evidência georreferenciada.
10. Testes e migrações são executados em DEV; produção não é alterada.

## 10. Sequência de implementação

1. Auditar network_engineering.py, zabbix.py, network.py, schema e migrações para identificar estruturas e rotas já existentes.
2. Implementar camada de mapeamento Zabbix por host/interface/item, sem alterar a coleta atual.
3. Implementar correlator de eventos e estados com testes unitários.
4. Expor API de monitoramento e histórico.
5. Integrar a camada de estado ao mapa KMZ existente, preservando o estilo e as rotas atuais.
6. Implementar painel e detalhe das 12 fibras.
7. Testar cenários normais, falha unilateral, host offline, queda bilateral, RX degradado, dados stale e recuperação.
8. Validar em sandbox/DEV e só então propor merge/deploy.

## 11. Limites desta fase

Esta fase usa Zabbix para detectar indisponibilidade e degradação dos enlaces monitorados. Ela não mede a posição física do rompimento ao longo dos 40 km/30 km. Localização precisa exige OTDR ou outro sistema de teste óptico com distância e referência de rota.
