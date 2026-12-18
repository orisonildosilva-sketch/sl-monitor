# SL Radio — expansão Ubiquiti e plano de implementação

**Branch:** `develop`  
**Escopo:** ampliar o módulo SL Radio existente dentro do SL Monitor. Não criar aplicação, repositório ou banco paralelo.

## 1. Auditoria inicial do código existente

Arquivos encontrados na branch `develop`:

- `frontend/src/RadioModule.jsx`: tela atual de visão geral, inventário, sites, enlaces, mapa/documentos, integrações e alarmes.
- `frontend/src/RadioCatalog.jsx`: catálogo de referência atualmente voltado a Cambium e Mimosa.
- `frontend/src/api.js`: cliente HTTP que injeta o token de sessão.
- `backend/app/radio.py`: endpoints FastAPI do módulo.
- `backend/app/schema.sql`: tabelas `radio_sites`, `radio_devices`, `radio_links`, `radio_samples`, `radio_alarms`, `radio_documents` e `radio_integrations`.

### Bloqueios confirmados para adicionar Ubiquiti

1. O modelo Pydantic `DeviceIn.vendor` aceita apenas `MIMOSA` e `CAMBIUM`.
2. O banco restringe `radio_devices.vendor` e `radio_integrations.vendor` aos mesmos dois fabricantes.
3. A interface de cadastro e a integração também oferecem apenas Mimosa e Cambium.
4. O catálogo atual não contém famílias Ubiquiti.
5. O módulo tinha um endereço Railway DEV fixo como fallback de API. Isso podia mandar chamadas para um host antigo/inacessível quando `VITE_API_URL` não estivesse definido. O fallback foi removido no commit `f157984f20187e3212812845e178c349f3510992`; agora o módulo usa `VITE_API_URL` ou o mesmo domínio/proxy, como o restante do frontend.

**Importante:** o ajuste de URL elimina uma origem conhecida de `NetworkError`, mas ainda é necessário validar CORS, proxy, autenticação, disponibilidade da API e logs do ambiente para afirmar que o erro foi totalmente resolvido.

## 2. Fabricante e famílias no escopo

Adicionar Ubiquiti como fabricante sem remover suporte existente a Cambium/Mimosa. Famílias a catalogar:

- airMAX M
- airMAX AC
- airFiber
- LTU
- Wave

O catálogo deve separar família, modelo, variante/revisão, banda, modo de operação, interfaces, recursos e firmware. Não presumir que todos os equipamentos compartilham airOS, API, comandos, OIDs ou recursos.

## 3. Estrutura funcional da tela Rádios

### 3.1 Visão geral
- Total de rádios por fabricante/família/site.
- Online, degradados, offline, desconhecidos e em manutenção.
- Enlaces PTP/PTMP e disponibilidade.
- Alarmes por severidade e tempo em aberto.
- Última coleta e idade dos dados.
- Separação visual entre telemetria real, cadastro manual e simulação.

### 3.2 Inventário
- Código, nome, fabricante, família, modelo e variante.
- Papel: AP, Station/Cliente, PTP, PTMP, CPE ou outro papel compatível.
- MAC, número de série, IP de gerência, hostname e firmware.
- Site/torre, rack/posição quando aplicável, coordenadas, altura e azimute.
- Banda, frequência, largura de canal, polarização e antena, quando conhecidos.
- Estado operacional, origem do dado, última detecção e observações.
- Pesquisa, filtros, ordenação, importação/exportação e histórico de alterações.
- Descoberta assistida: nunca cadastrar automaticamente um dispositivo sem revisão do operador.

### 3.3 Ficha detalhada por rádio
Organizar abas inspiradas nas telas reais do equipamento, sem inventar opções:

- Resumo / Main
- Wireless
- Network
- Advanced
- Services
- System
- Interfaces e vizinhos
- Telemetria e gráficos
- Eventos e alarmes
- Configuração observada
- Histórico de mudanças
- Documentos e fotos

Cada campo precisa indicar se é lido, configurável, não suportado ou ainda não homologado para aquele modelo/firmware.

### 3.4 Telemetria normalizada
Guardar valores brutos e normalizados, unidade, timestamp, fonte, qualidade e versão do coletor. Campos possíveis, somente quando a fonte os fornecer:

- RSSI por cadeia/chain e sinal agregado.
- SNR, noise floor e qualidade/CCQ.
- TX/RX rate, modulação/MCS e capacidade PHY.
- Throughput TX/RX, bytes e pacotes.
- Frequência, canal, largura e potência configurada/observada.
- Uptime, CPU, memória, temperatura e tensão, se expostos.
- Estado Ethernet, velocidade, duplex, erros e descartes.
- Clientes associados, identificação e qualidade do cliente em PTMP.
- GPS/sincronismo e espectro/airView apenas nos modelos e firmwares que realmente suportem esses dados.

Ausência de métrica deve ser `UNSUPPORTED`, `UNKNOWN`, `STALE` ou `ERROR`, nunca zero presumido.

### 3.5 Enlaces PTP/PTMP
- Duas pontas para PTP; AP e múltiplas estações para PTMP.
- Distância, azimutes, altura, banda, frequência, canal e largura.
- Capacidade nominal, capacidade medida e tráfego real em campos separados.
- Linha geográfica somente quando houver coordenadas confirmadas.
- Perfil de enlace, polarização, zona de Fresnel e observações de projeto.
- Disponibilidade, degradação, última coleta e eventos correlacionados.
- Não calcular disponibilidade histórica antes de existir série de amostras suficiente.

### 3.6 Diagnóstico
- Teste de conectividade e latência.
- Ping e traceroute executados pelo coletor local autorizado, não pelo navegador.
- Verificação de portas/serviços sem varredura indiscriminada.
- Site survey, alinhamento e espectro apenas quando o equipamento/firmware disponibilizar.
- Comparação entre pontas e histórico de sinal.
- Diagnóstico deve registrar origem, horário, resultado e operador.

### 3.7 Configuração remota — fase protegida
- Frequência, largura de canal, potência, SSID, segurança, modo AP/Station, VLAN, IP, bridge/roteamento e serviços somente conforme matriz de suporte do modelo/firmware.
- Primeiro homologar leitura; escrita fica desabilitada até validação por modelo.
- Prévia/diff da mudança, confirmação explícita, cópia de configuração, auditoria, execução pelo coletor, teste pós-mudança e plano de rollback.
- Não oferecer comandos SSH, OIDs ou endpoints presumidos.
- Não atualizar firmware sem imagem oficial correspondente ao modelo/revisão, checksum verificado, energia estável e procedimento de recuperação.

### 3.8 Manutenção
- Backup e restauração de configuração.
- Comparação de configurações e histórico.
- Janela de manutenção e bloqueio temporário de alarmes selecionados.
- Registro de intervenção, técnico, motivo e evidências.
- Firmware atual, versão alvo homologada, checksum, resultado e recuperação.

### 3.9 Alarmes
- Rádio indisponível e perda de comunicação.
- Sinal degradado, SNR/CCQ degradado e mudança brusca de modulação.
- Saturação de tráfego, interface Ethernet down/erro, temperatura ou energia quando suportados.
- Mudança não autorizada de configuração.
- Falha/atraso de coleta.
- Limiares por modelo e perfil de enlace, com origem documentada; não usar um limite universal sem validação.

### 3.10 Laboratório
- Dispositivos e enlaces sintéticos marcados permanentemente como SIMULAÇÃO.
- Cenários de perda de sinal, queda de enlace, interferência, saturação, falha de coleta e recuperação.
- Relógio e dados simulados separados dos dados reais.
- Não permitir que simuladores executem chamadas para rádios ou alterem inventário real.

## 4. Arquitetura de integração

- Coletor local dentro da rede de gerência, iniciando conexão de saída autenticada TLS com a API.
- Não publicar SSH, SNMP ou interfaces web dos rádios na internet.
- SNMP inicialmente somente leitura e apenas com credenciais/versões autorizadas.
- APIs oficiais e interfaces documentadas por fabricante, família, modelo e firmware.
- Credenciais no armazenamento de segredos do servidor/coletor; nunca no frontend, repositório ou logs.
- Permissões por perfil e escopo de site.
- Limite de taxa, timeout, retentativas controladas, fila e observabilidade da coleta.

## 5. Matriz de compatibilidade

Cada recurso terá estado por modelo e firmware:

- `SUPPORTED`: comprovado por documentação e teste.
- `UNSUPPORTED`: não oferecido pelo equipamento.
- `UNKNOWN`: ainda não verificado.
- `REQUIRES_LAB`: precisa de homologação.
- `READ_ONLY`: leitura validada; escrita não autorizada.

Registrar fonte documental, versão de firmware testada, método de coleta, campos retornados e data do teste.

## 6. Sequência de entrega

1. **Correção e auditoria:** validar API URL, CORS, autenticação e chamadas do módulo atual.
2. **Base Ubiquiti:** ampliar validação de fabricante no backend e banco por migração idempotente; preservar dados e fabricantes atuais.
3. **Catálogo:** cadastrar famílias e modelos com campos documentados e compatibilidade explícita.
4. **Inventário:** incluir fabricante/família/variante, edição e pesquisa sem quebrar registros existentes.
5. **Laboratório:** simulador com cenários e dados sintéticos claramente marcados.
6. **Coletor somente leitura:** começar por um modelo/firmware documentado; validar descoberta, identidade e métricas.
7. **Gráficos, eventos e alarmes:** normalizar métricas reais e qualidade dos dados.
8. **Diagnóstico:** implementar ferramentas pelo coletor, com limites e auditoria.
9. **Configuração remota:** somente depois de homologação, backup, confirmação e rollback.
10. **Validação física:** testar com rádios reais antes de liberar recursos de produção.

## 7. Critérios de aceite

- Nenhum recurso existente de SL Monitor removido ou quebrado.
- Cambium e Mimosa continuam cadastráveis.
- Ubiquiti pode ser identificado sem atribuir recursos incorretos.
- DEV e PROD permanecem isolados; nenhuma alteração em `main`.
- Migração de banco repetível e sem perda de dados.
- Métricas sintéticas e reais não se misturam.
- Coleta indisponível não é confundida com rádio offline.
- Nenhuma configuração remota é executada sem confirmação e trilha de auditoria.
- Testes automatizados para validação de fabricante, migração, API e compatibilidade.

## 8. Próximo trabalho técnico

Implementar a migração aditiva para Ubiquiti nos dois pontos de validação (Pydantic e PostgreSQL), atualizar os formulários de cadastro/integração, e expandir o catálogo. Antes de habilitar coleta, fechar a matriz de compatibilidade por modelo/firmware com documentação oficial e testes em laboratório.

## 9. Entregas já aplicadas na branch develop

- Ajustado o fallback de URL da API no frontend do SL Rádio para usar `VITE_API_URL` ou origem relativa.
- Backend passou a aceitar `UBIQUITI` no inventário e em registros de integração.
- Schema passou a aceitar Ubiquiti nas tabelas de rádios e integrações, com alteração repetível das constraints existentes.
- Inventário passou a armazenar família, variante/revisão e método de gerenciamento.
- Formulários de rádio e integração passaram a oferecer Ubiquiti; método de integração Ubiquiti permanece explicitamente somente leitura/não homologado.
- Catálogo passou a listar as cinco famílias solicitadas: airMAX M, airMAX AC, airFiber, LTU e Wave. Os campos técnicos não confirmados aparecem como “a validar”, sem atribuir especificações de uma família a todos os modelos.

Essas entregas ampliam o cadastro e a estrutura de dados. Ainda não implementam conexão SNMP/SSH/API com equipamentos Ubiquiti, telemetria real, descoberta, diagnóstico nem configuração remota. A migração é executada pelo mecanismo de schema do backend na inicialização, portanto deve ser verificada no ambiente DEV e nos logs antes de considerar a versão pronta.


## 10. Primeira entrega da área de configurações (DEV)

Implementado na branch `develop`:

- Nova aba **Configurações** no SL Rádio.
- Seleção de rádio cadastrado e criação de rascunho de parâmetros em JSON.
- Campos iniciais organizados por blocos `wireless`, `network` e `system`, sem presumir que todos os modelos suportam os mesmos parâmetros.
- Observações para registrar objetivo, chamado, janela e responsável.
- Histórico de rascunhos por equipamento, com fabricante, modelo, família e data.
- Persistência na tabela `radio_config_drafts`, criada com migração idempotente.
- API `GET/POST /api/v1/radio/config-drafts`.
- Validação no backend para rejeitar chaves comuns de segredos (senha, token, comunidade SNMP e chave privada).

**Limite desta entrega:** salvar um rascunho não altera o equipamento. Ainda não há aplicação, diff automático entre configuração observada e desejada, backup remoto, aprovação, execução pelo coletor, teste pós-mudança ou rollback. Esses recursos dependem da homologação por modelo/firmware e de um agente local seguro.

**Validação pendente:** confirmar inicialização da migração no DEV, testar GET/POST com um rádio cadastrado e executar build/testes do frontend e backend no pipeline do repositório. Não considerar a entrega homologada até esses testes passarem.
