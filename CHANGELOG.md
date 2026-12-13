## Preparação de hospedagem própria — 13/12/2026
- Adicionada configuração inicial de implantação própria para VM Debian 12 amd64: Docker Compose, PostgreSQL 16 + PostGIS, API FastAPI, frontend React/Nginx e Caddy para HTTPS.
- Adicionados arquivos Docker para backend e frontend, proxy interno de API, modelo de variáveis de produção sem segredos reais e script de backup lógico do PostgreSQL.
- Frontend passa a usar o mesmo domínio para chamadas à API quando VITE_API_URL não é informado; ambiente exibido no dashboard passa a vir de APP_ENV.
- Documentação operacional em docs/SELF_HOSTING.md, incluindo preparação da VM, instalação Docker, DNS, TLS, conector e restauração.
- Preparação registrada somente em develop. Build, execução em VM, integração, migração de dados e publicação em produção ainda não foram validados.

## 1.5.3 — 12/12/2026 — Editor inicial de caixas no SL FTTx
- Adicionada a aba **Editor de caixas** para selecionar CTOs e CEOs já cadastradas no inventário geográfico.
- Criada documentação visual de bandejas com 12, 24, 36 ou 48 posições, identificadores de fibra de entrada/saída e estado declarado por posição.
- Adicionado cadastro documental de splitters, razão de divisão, fibra de entrada e identificação das portas/atendimentos.
- Persistência usa o documento independente `FTTX_BOX_EDITOR`, vinculado ao ativo e separado dos planos CEO do Backbone; não exige nova tabela ou migração.
- O editor não altera o cadastro geográfico, não cria fusões operacionais, não ativa portas e não confirma continuidade física. Dados anteriores são preservados.
- Implementação direcionada somente à branch `develop`; publicação em produção não realizada.

## 1.5.2 — 12/12/2026 — Aba experimental SL FTTx
- Criada aba lateral independente **SL FTTx — Rede de acesso**, separada dos módulos Backbone e Engenharia.
- Adicionadas visão geral, contadores de CTOs/splitters/cabos/clientes, consulta de elementos do inventário geográfico e formulário para cadastrar CTO, splitter, ponto de cliente, cabo óptico, CEO e SUB com coordenadas.
- Os cadastros são identificados com origem `SL_FTTX` nas propriedades e utilizam a API geográfica existente; não criam portas, fusões, reservas ou conexões automaticamente.
- Módulo marcado como experimental para avaliação do usuário, restrito à branch `develop`. Produção não foi alterada.

## 1.5.1 — 12/12/2026 — Tutorial guiado para implantação do projeto de rede
- Reorganizado o tutorial da Wiki para deixar explícito por onde começar e a ordem de cadastramento do projeto.
- Adicionado resumo das 12 etapas: preparação, mapa, POPs, equipamentos, cabos, caixas, DIOs, fusões, SFP, RX/Zabbix, conexões físicas e validação ponta a ponta.
- Adicionado checklist de preparação antes do primeiro cadastro.
- Reforçado o uso de um trecho-piloto e a separação entre referência cartográfica, inventário físico e monitoramento.
- Alteração restrita à branch `develop`; produção não foi alterada.

## 1.2.17 — 09/12/2026 — Documentação das derivações de cabos e fibras
- Explicado o significado de “FO inicial no cabo principal”, “FO inicial no cabo de saída” e “Quantidade de fibras neste grupo”.
- Incluído exemplo de cabo principal 72 FO distribuído em três grupos de 12 FO (Norte, Sul e Leste), com faixas de entrada e numeração de saída.
- Reforçado que cadastrar grupos não cria fusões automaticamente nem comprova continuidade física.
- Atualizadas a Manual exibida no frontend, a Wiki técnica e o Manual Mestre.
- Alteração documental na branch `develop`; produção não foi alterada.

## 1.2.16 — 08/12/2026 — Correção do encaixe visual no rack
- Ajustado o empilhamento visual das unidades U para que equipamentos de múltiplas unidades apareçam sobre as linhas correspondentes, sem faixas de rack atravessando o aparelho.
- Imagens frontais passam a preencher a largura e a altura reservadas ao equipamento no rack.
- Adicionada seleção de imagem de referência para equipamentos A10 identificados pela família.
- A imagem continua sendo apenas visual; portas, slots, altura U e conexões permanecem derivados dos registros cadastrados.
- Alteração restrita à branch `develop`.

## 1.2.15 — 08/12/2026 — Equipamentos individualizados na vista frontal do rack
- A vista frontal do rack passa a exibir a imagem frontal de cada equipamento dentro da área correspondente às suas unidades U cadastradas.
- Imagens de referência são selecionadas por modelo conhecido; fotos enviadas pelo usuário dos Huawei NE20 e NE40 são mantidas separadas.
- Modelos sem referência confiável permanecem com representação neutra, sem atribuir indevidamente o painel de outro modelo.
- A imagem é somente visual: não cria portas, slots, cabos ou conexões. Os registros de portas e ligações continuam independentes.
- A lista de equipamentos instalados mantém os controles de edição e exclusão existentes.
- Alteração restrita à branch `develop`; produção não foi alterada.

## 1.2.14 — 08/12/2026 — Aplicação do padrão visual aprovado para equipamentos de rack
- Aplicado o modelo visual azul, comprido e uniforme aprovado pelo usuário nos cartões de equipamentos.
- Mantidos o nome e os dados de cada equipamento acima da ilustração.
- Ilustração sem LEDs, indicadores ou portas desenhadas; fixações laterais discretas.
- Preservados os registros, posições U, portas funcionais e conexões.
- Alteração restrita à branch `develop`; produção não foi alterada.

## 1.2.13 — 08/12/2026 — Desenho do equipamento mais largo e sem indicadores
- Ampliada a largura visual do módulo genérico no cartão do rack.
- Removidos do desenho os LEDs, indicadores e formas de portas/conectores.
- Mantidas as funções de cadastro e seleção das portas reais fora da ilustração, bem como as conexões já cadastradas.
- Alteração restrita à branch `develop`; produção não foi alterada.

## 1.2.12 — 08/12/2026 — Ajuste de tamanho da ilustração e moldura do rack
- Reduzida a ilustração genérica nos cartões de equipamentos.
- Afinada a moldura e reduzidos espaçamentos internos para deixar o cartão mais discreto.
- Mantidas a identificação, as posições U, as portas e as conexões cadastradas.
- Alteração restrita à branch `develop`; produção não foi alterada.

## 1.2.11 — 08/12/2026 — Remoção do texto genérico da ilustração do rack
- Removidos da ilustração os textos “Equipamento” e “Genérico”.
- Removida a descrição visível “Representação visual genérica”; permanece somente a identificação real cadastrada no equipamento.
- Mantidos desenho, portas, posições no rack e conexões.
- Alteração restrita à branch `develop`; produção não foi alterada.

## 1.2.10 — 08/12/2026 — Correção da exibição da ilustração genérica
- Corrigida a exibição do desenho genérico no painel dos equipamentos do rack.
- A ilustração passou a ser SVG inline no componente, eliminando a dependência de carregamento de um arquivo externo.
- Mantidas a identificação dos equipamentos, as posições U, os rótulos de portas, as portas PON configuradas e as conexões.
- Correção restrita à branch `develop`; produção não foi alterada.

## 1.2.9 — 08/12/2026 — Identidade visual genérica única para equipamentos de rack
- A visualização frontal dos equipamentos cadastrados passa a utilizar uma única ilustração genérica, sem marca ou semelhança com um fabricante/modelo específico.
- Mantidos os nomes, modelos, tipos, posições U, cadastros de portas, portas PON configuradas e conexões existentes.
- As portas cadastradas e PON configuradas continuam selecionáveis para registrar ligações.
- A alteração afeta somente a apresentação visual no rack; não altera registros do inventário nem a topologia física.
- Alteração restrita à branch `develop`; produção não foi alterada.

## 1.2.8 — 08/12/2026 — Correção de identificação da fotografia Huawei NE20F
- A identificação do modelo para as fotografias do rack agora considera também o campo **Identificação/Nome**, além dos campos Modelo e Tipo.
- Equipamentos cadastrados como NE20F no nome passam a receber a fotografia própria do NE20, mesmo quando o campo Modelo estiver vazio ou com outro texto.
- Atualizada a referência de cache das fotografias NE20 e NE40 para evitar reaproveitamento de miniaturas antigas.
- Mantidos os arquivos de fotografia independentes: `huawei-ne20-user-photo.webp` e `huawei-ne40-user-photo.webp`.
- Alteração restrita à branch `develop`; produção não foi alterada.

## 1.2.5 — 08/12/2026 — Painéis ZTE C320 e C350
- Painel esquemático do ZXA10 C320 com posições frontais: slots 0–1 para controle/switching e alimentação conforme variante, slots 2–3 de serviço e FAN 4.
- Painel esquemático do ZXA10 C350 com uplink 0–1, serviço 2–5 e 8–10, controle 6–7, alimentação 11–12 e FAN.
- Cadastro de slots com placa PON: GTGH com 16 portas GPON por placa, com portas individuais clicáveis e identificadores SLOT n/PON 01–16.
- Slots sem placa cadastrada não exibem portas. A configuração física final deve ser conferida com a variante e os módulos efetivamente instalados.
- Alteração restrita à branch `develop`.

## 1.2.4 — 08/12/2026 — Expansão do catálogo de OLTs
- Incluídos perfis configuráveis para ZTE C320, ZTE C350 e OLT FiberHome.
- Perfis não criam slots ou portas presumidos; exigem confirmação da revisão e das placas instaladas antes da representação física.
- Mantido o padrão de placas PON configuráveis com 16 portas no fluxo de documentação quando aplicável à placa cadastrada.
- Alteração restrita à branch `develop`.

## 1.2.3 — 08/12/2026 — Placas OLT com 16 portas PON
- Painel do Huawei MA5800-X7 agora permite informar os slots que possuem placa PON instalada.
- Cada slot PON configurado exibe 16 portas individuais clicáveis, identificadas como `SLOT n/PON 01–16`, para iniciar o cadastro de conexões.
- Slots sem placa PON cadastrada não exibem portas fictícias. A configuração permanece editável por equipamento.
- Atualização restrita à branch `develop`.

## 1.2.2 — 08/12/2026 — Painel frontal do Huawei MA5800-X7
- Adicionada representação frontal esquemática específica do MA5800-X7, com slot universal 0, slots de serviço 1–7, controle 8–9, alimentação 10–11 e bandeja de ventilação.
- Layout baseado na documentação de hardware Huawei; placas efetivamente instaladas e interfaces PON/uplink permanecem não identificadas até cadastro da configuração física.
- Perfil diferenciado pelo modelo SmartAX MA5800-X7; outros equipamentos mantêm o painel configurável genérico.
- Alteração somente na branch `develop`; produção preservada.

## 1.2.1 — 08/12/2026 — Perfis Cisco ASR1002-X e MikroTik CCR2116
### Biblioteca de equipamentos
- Adicionados perfis específicos para Cisco ASR 1002-X e MikroTik CCR2116-12G-4S+.
- Mantidos os perfis de OLT Huawei SmartAX MA5800-X7 e famílias de OLT FiberHome/ZTE já previstas no catálogo.
- Os perfis permanecem configuráveis até a conferência das variantes, componentes instalados e referências visuais; portas e detalhes físicos não são presumidos.
- Alterações realizadas somente em `develop`; produção não foi alterada.

## 1.1.9 — 08/12/2026 — Biblioteca visual de equipamentos de rack
### Perfis e portas configuráveis
- Adicionada representação frontal esquemática dos equipamentos cadastrados, com identificação, indicadores visuais e ventilação ilustrativa.
- Adicionado cadastro manual de rótulos de portas por equipamento; portas cadastradas tornam-se clicáveis e preenchem a origem da nova ligação.
- Ampliado o catálogo de famílias para OLT Huawei/ZTE e MikroTik CCR.
- Perfis são explicitamente configuráveis/modelos-base, não desenhos certificados de hardware. Não são geradas portas, slots, fontes ou dimensões sem confirmação do modelo/part number.
- Corrigida a validação de identificação ao editar um equipamento, permitindo manter o próprio ID.
- Compatibilidade mantida com documentos antigos: os novos campos são opcionais e não exigem migração de banco.
- Alterações realizadas somente na branch `develop`; produção não foi alterada.

## 1.1.8 — 08/12/2026 — Documentação de Racks
### Inventário físico e patch cords
- Novo menu **Documentação de Racks**, separado da Engenharia FTTx / PTP.
- Cadastro de POP/datacenter, identificação do rack e altura em unidades U.
- Vista frontal do rack com posicionamento dos equipamentos por U e altura ocupada.
- Cadastro de DIO, switches Huawei S6730, OLTs, Huawei NE20/NE40, MikroTik CCR1009, A10, servidores Dell e equipamentos adicionais.
- Registro de ligações físicas entre equipamentos e portas, incluindo patch cords ópticos, Ethernet/UTP, DAC/AOC, console e alimentação.
- Campos para etiqueta, portas de origem/destino, cor, tipo de fibra, status e observações.
- Dados persistidos no PostgreSQL pela API do SL Monitor.
- Alterações somente na branch `develop`; produção não foi alterada.

## 1.1.7 — 08/12/2026 — Ajuste do mapa na Engenharia PTP para iPhone
### Mapa base e Street View
- Adicionado recálculo do canvas do Google Maps quando o iPhone altera o tamanho/viewport, muda orientação, retorna à página ou recupera foco.
- Preserva o centro e o tipo de mapa durante a atualização visual.
- Ajuste aplicado somente na branch `develop`. A validação de chave, faturamento e restrições da API do Google continua necessária caso as imagens do mapa não carreguem.

## 1.1.6 — 08/12/2026 — Menu de camadas recolhível
### Mapa e engenharia
- O painel **Camadas e filtros** passa a iniciar oculto para ampliar a área útil do mapa.
- Botão de abrir/fechar disponível no iPhone, Android e computador.
- Painel abre sobre o mapa, sem deslocar ou redimensionar a visualização; pode ser fechado pelo botão ou pelo controle do próprio painel.
- Alterações aplicadas somente na branch `develop`; produção permanece intocada.

# Histórico de versões — SL Monitor

## Rack — miniaturas nas ligações
- As caixas de origem e destino em “Ligações e patch cords” exibem miniaturas dos equipamentos cadastrados quando há foto associada ao modelo.
- Equipamentos sem fotografia disponível mantêm o ícone padrão. Portas, interfaces e patch cords permanecem visíveis.


## 1.2.7 — 08/12/2026 — Fotografias de equipamentos identificados em DEV
- Fotografias de produto para modelos identificados: Huawei S6730-H48X6C/H24X6C, Huawei NE40E/NE20E, ZTE C320/C350, FiberHome AN5516-01, A10 Thunder TH1060 e DIO 72 fibras UPC.
- A imagem é exibida somente quando o modelo cadastrado corresponde ao identificador reconhecido; variantes genéricas permanecem configuráveis.
- Portas e conexões permanecem em camada separada e não são inferidas da fotografia.
- Alteração somente em `develop`; produção permanece intacta.


## 1.2.6 — 08/12/2026 — Imagens de equipamentos em DEV
- Atualizada a apresentação visual do MikroTik CCR2116-12G-4S+ com imagem oficial do fabricante.
- Mantidos os rótulos de portas cadastrados, a seleção clicável e as ligações existentes; nenhuma porta foi criada automaticamente a partir da foto.
- Equipamentos sem identificação exata continuam com perfil configurável, sem receber imagem de outro modelo ou fabricante.
- Alteração restrita à branch `develop`; produção não foi alterada.


## 1.1.5 — 08/12/2026 — Aplicativo móvel instalável em DEV
### iPhone e Android
- Preparada instalação do SL Monitor na tela inicial dos dois sistemas por meio de PWA.
- Adicionado manifesto, ícone do aplicativo, metadados iOS e service worker.
- Recursos estáticos podem ser reutilizados em cache; endpoints da API não são armazenados, preservando dados atualizados e segurança operacional.
- Adicionada tela informativa para ausência de conexão.
- Criado guia de instalação para iPhone e Android em `docs/MOBILE_APP.md`.
- Primeira etapa é instalação direta pelo navegador; publicação nas lojas oficiais depende de empacotamento nativo e aprovação das lojas.
- Alterações somente na branch `develop`; produção permanece intocada.

Este arquivo registra as alterações funcionais e as publicações do SL Monitor. As versões e datas abaixo se referem ao frontend e ao ambiente DEV, salvo indicação expressa.

## 1.1.4 — 08/12/2026 — Em desenvolvimento
- Indicadores de conexão ativa destacados em verde na Central de Operações e na tela Integrações; estados aguardando/indisponíveis destacados em âmbar.
### Integração Zabbix
- Mensagem de status corrigida para informar que o conector local está ativo quando há dados recebidos.
- Exibição da data e hora da última comunicação do conector na tela Integrações.
- Mensagem de espera mantida somente quando ainda não houve comunicação do conector.
- Alterações realizadas somente na branch `develop`; produção permanece sem alterações.

## 1.1.3 — 07/12/2026 — Em desenvolvimento
### Inteligência de falhas de fibra
- Separação visual entre o trecho com falha (vermelho) e os demais cabos da mesma pasta/zona KMZ impactada (laranja).
- Histórico persistente de alarmes ópticos, com severidade de atenção/crítico, valores RX das duas pontas e motivo da ocorrência.
- Alarmes são abertos nas transições para RX degradado/crítico, atualizados enquanto persistirem e encerrados somente após recuperação confirmada (UP).
- Ausência ou atraso de dados mantém o estado UNKNOWN e não é interpretado como recuperação.
- Central de alertas na Engenharia, com identificação de POP, switch, porta SFP, RX A/B, horário e reconhecimento do alarme.
- Tabela de eventos criada no schema idempotente do backend e aplicada no início da API.
### Validação e publicação
- Alterações realizadas somente na branch `develop`; produção permanece sem alterações.
- A versão permanece em desenvolvimento até a conclusão dos testes automatizados e validação funcional no Railway DEV.

## 1.1.2 — 08/12/2026
### Engenharia PTP e desenho de fibra
- Barra compacta de desenho movida para o canto inferior esquerdo do mapa de Engenharia PTP, afastada das ferramentas de medição.
- Seletor de capacidade do cabo no desenho: 12FO, 24FO, 36FO, 48FO, 72FO, 96FO e 144FO; a capacidade é registrada em `fiber_count`.
- Controles compactos para cor e espessura da rota.
- Cursor de lápis ao ativar o desenho e cursor de mão ampliado ao arrastar o mapa; o cursor retorna ao normal ao sair do modo.
### Monitoramento e mapa
- Destaque de toda a rota da Zona Norte em vermelho quando um trecho monitorado da zona apresenta estado DOWN ou há ruptura manual aberta.
- Controles de mapa restaurados: Street View e seletor de mapa (ruas, satélite e relevo), conforme o provedor configurado.
### Backup e restauração
- Backup manual ZIP com data/hora, cópia persistida no histórico e opção de baixar backups anteriores.
- Validação de integridade do arquivo antes da restauração.
- Restauração com confirmação explícita e validação da estrutura do banco.
- Correção da ordem de restauração para respeitar dependências de chaves estrangeiras.
### Publicação
- Identificação visual da versão atualizada para 1.1.2 no rodapé do sistema.
- Alterações realizadas na branch `develop` e destinadas ao ambiente DEV. Esta versão não autoriza nem representa publicação em produção.

## 1.1.1 — 07/12/2026
- Introdução do identificador de versão no rodapé do SL Monitor.
- Exibição do ambiente ativo (desenvolvimento ou produção) para facilitar a identificação do ambiente utilizado.
- Marco inicial do controle visível de versão da aplicação.

## Critério de registro
Cada nova versão deve atualizar o número exibido no sistema, o `frontend/package.json` e este histórico. Registrar separadamente o que foi desenvolvido, o que foi validado e em qual ambiente foi implantado. Não marcar como publicado algo que esteja apenas em desenvolvimento ou com deploy pendente.
