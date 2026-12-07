import React, { useMemo, useState } from 'react';
import { BookOpen, Search, ChevronRight, ShieldCheck, Network, Cable, Server, MapPin, ClipboardList, Code2, RefreshCw, RadioTower, Layers, FileUp, Activity, GitBranch, HardDrive } from 'lucide-react';

const sections = [
  { id:'inicio', title:'Começando e navegação', icon:BookOpen, content:[
    'A Wiki é o manual de operação do SL Monitor. Use a busca para localizar palavras como KMZ, CEO, DIO, SFP, Zabbix ou rompimento; selecione um assunto na coluna Conteúdo para abrir as instruções.',
    'O menu lateral reúne: Visão geral; POPs e equipamentos; Fibras e enlaces; Backbone P2P; Mapa da rede; Engenharia FTTx / PTP; Importar KML / KMZ; Alarmes e eventos; Integrações; Wiki técnica.',
    'Em telas menores, abra o menu principal pelo botão Menu. Dentro de módulos com mapa, use os controles próprios do módulo e volte pelo botão Menu principal quando disponível.',
    'Recomendação: comece cadastrando POPs e equipamentos, depois documente cabos/enlaces, registre a rota no mapa e por último relacione as portas e leituras de monitoramento.'
  ]},
  { id:'visao-geral', title:'Visão geral', icon:Activity, content:[
    'A Visão geral apresenta o painel inicial e o resumo dos equipamentos recebidos pelo conector Zabbix, conforme os dados disponíveis no ambiente.',
    'Use a pesquisa para localizar equipamentos por nome, host ou endereço IP. Confira grupo, endereço e estado cadastral antes de abrir os detalhes.',
    'Os números e estados dependem do último relatório recebido. Se não houver relatório recente, confira Integrações e o conector local; não interprete ausência de dados como falha confirmada.',
    'A tela é de consulta operacional. O cadastro físico e as relações de backbone são mantidos nos módulos próprios.'
  ]},
  { id:'pops-equipamentos', title:'POPs e equipamentos', icon:RadioTower, content:[
    'Este módulo reúne os sites/POPs e os equipamentos ativos associados. Primeiro, confirme que o host aparece no último relatório do conector Zabbix.',
    'Para cadastrar um POP, informe a identificação e os dados do site solicitados pelo formulário. Use nomes consistentes com a documentação de campo e evite duplicar o mesmo local.',
    'Para registrar equipamento MPLS, selecione os hosts candidatos recebidos do Zabbix e confirme a seleção. O cadastro no SL Monitor não altera a configuração do Zabbix.',
    'Ao abrir um equipamento, confira fabricante, modelo, IP de gerência, POP e interfaces recebidas. Se não houver interfaces ou histórico, isso significa que o conector não enviou esses dados.',
    'A disponibilidade só deve ser considerada confirmada quando houver item de monitoramento correspondente. “Sem confirmação” não significa necessariamente equipamento desligado.'
  ]},
  { id:'fibras-enlaces', title:'Fibras e enlaces', icon:Cable, content:[
    'Use Fibras e enlaces para consultar os registros de enlaces físicos/lógicos cadastrados. Confira origem, destino, meio, capacidade, proteção e estado operacional.',
    'Para cadastrar ou atualizar um enlace, preencha as pontas corretas, meio de transmissão, capacidade e estado conforme projeto ou validação em campo. Não use um desenho no mapa como prova automática de que o enlace está ativo.',
    'Mantenha códigos únicos e nomes padronizados. Registre observações sobre rota, reserva, proteção e validação em campo quando o formulário oferecer esses campos.',
    'Se o enlace não aparecer, atualize a tela e confirme se foi salvo no módulo correto. O inventário de enlaces e a geometria desenhada no mapa são registros relacionados, mas distintos.'
  ]},
  { id:'backbone', title:'Backbone P2P', icon:GitBranch, content:[
    'O painel Backbone P2P apresenta a topologia POP a POP, enlaces cadastrados, estados e detalhes dos equipamentos associados às pontas.',
    'Selecione um enlace na tabela para abrir os detalhes das duas pontas. A tela pode mostrar equipamentos, itens ópticos identificados e métricas históricas quando existirem amostras armazenadas.',
    'Os gráficos de tráfego e histórico dependem das amostras já recebidas e armazenadas pelo conector. Se não houver histórico, o painel informa que está aguardando leituras.',
    'A integridade é calculada a partir do inventário e dos estados disponíveis. Não confunda rota lógica entre PEs com continuidade física comprovada do cabo.',
    'Para monitorar queda de uma porta ou enlace óptico, é necessário coletar o item correto no Zabbix e associá-lo explicitamente à porta/SFP correspondente.'
  ]},
  { id:'mapa', title:'Mapa da rede', icon:MapPin, content:[
    'O mapa permite visualizar a rede e desenhar pontos ou linhas. Escolha a ferramenta na barra do mapa; pontos recebem um clique e linhas recebem vários vértices antes de Concluir traçado.',
    'As ferramentas documentadas incluem seleção/visualização, desenho de cabo, enlace PTP, caixa de emenda (CEO), caixa subterrânea (SUB), DIO, POP/datacenter, equipamento MPLS e busca de elemento. Ferramentas auxiliares podem incluir medição, filtros/camadas, árvore, equipe técnica e zoom.',
    'Para criar um ponto: escolha o tipo, clique na posição correta do mapa, informe código e nome e salve. Para criar uma linha: inicie o desenho, marque os vértices, clique Concluir traçado, preencha os dados e salve o elemento.',
    'Use Gerar código para sugerir o próximo identificador livre. Prefixos documentados: FO (cabo óptico), PTP (enlace), POP, MPLS, DIO, CEO, SUB, RAD e BACK (outros). Confira o código antes de salvar.',
    'Para editar, abra o marcador e use Editar nome ou edite o registro no inventário. A edição de nome não muda a geometria. A edição de código/nome também não deve ser usada para alterar propriedades físicas.',
    'Para registrar rompimento, clique no traçado do cabo e escolha Registrar rompimento aqui; informe a descrição e, se souber, as fibras afetadas. O trecho é sinalizado como rompido e o ponto recebe marcador. Use Remover fibra somente quando quiser excluir definitivamente o cabo do inventário geográfico.',
    'O mapa pode ser atualizado em segundo plano. Durante desenho/edição, mantenha o modo de edição ativo e conclua ou cancele conscientemente a operação antes de trocar de ferramenta.'
  ]},
  { id:'engenharia', title:'Engenharia de rede — visão geral', icon:Layers, content:[
    'O módulo Engenharia de Rede concentra documentação de backbone, mapa de engenharia, cadastro técnico, rotas MPLS, plano de fusão e inventário físico.',
    'A tela contém áreas de trabalho como Desenhar e cadastrar no mapa, Cadastro técnico de backbone, Rotas de backbone — equipamentos MPLS / Zabbix, Plano de fusão das caixas de emenda e Inventário físico do backbone.',
    'Use o mapa para posicionar elementos; use o cadastro técnico para registrar dados e relações físicas. Um elemento geográfico, sozinho, não cria automaticamente uma conexão monitorada.',
    'Antes de alterar dados existentes, confira código, tipo, POP de origem/destino e vínculos. Faça primeiro os testes no ambiente DEV.'
  ]},
  { id:'sequencia-cadastro', title:'Ordem correta de cadastro da rede', icon:ClipboardList, content:[
    'Antes de cadastrar, reúna o projeto ou levantamento de campo: nomes dos POPs, equipamentos, percurso dos cabos, caixas, DIOs, identificação das fibras e portas. Use códigos únicos e dados confirmados. Não é recomendado começar cadastrando fusões ou enlaces SFP sem conhecer as pontas físicas.',
    'ETAPA 1 — POPs e equipamentos: cadastre primeiro os POPs/datacenters e os equipamentos ativos (roteadores/switches MPLS) e confirme os hosts recebidos do Zabbix. Eles serão as referências das pontas e do monitoramento.',
    'ETAPA 2 — Percurso e cabos: desenhe ou importe o percurso de referência; depois cadastre cada cabo óptico no Inventário de cabos e fibras com código, capacidade real, origem, destino e estado. Confira se a linha do mapa está associada ao registro correto do cabo. Se o cabo sai de um POP e chega a uma caixa, cadastre esses pontos antes de selecionar as referências.',
    'ETAPA 3 — Caixas ao longo do trajeto: cadastre as caixas CEO (emenda) e SUB (subterrâneas) nas posições corretas e confira o tipo e a identificação. Registre também os pontos intermediários e derivações existentes no projeto.',
    'ETAPA 4 — DIOs e terminações: cadastre cada DIO no POP ou site correto, com rack, posição, quantidade de portas e conector. Identifique quais fibras/cabos chegam a cada porta; não invente vínculo quando a terminação não foi conferida.',
    'ETAPA 5 — Plano de fusão: selecione a CEO correta, configure capacidade e bandejas, cadastre os grupos/derivações e depois registre cada fusão FO por FO, indicando cabo/fibra de entrada e cabo/fibra de saída. Salvar grupos não cria fusões automaticamente.',
    'ETAPA 6 — Enlaces ópticos/SFP: somente depois de conhecer as duas pontas, cadastre equipamento, interface, porta, módulo SFP, tipo de fibra e comprimento de onda de cada lado. Associe o item RX do Zabbix apenas quando o item correto existir e estiver validado em dBm.',
    'ETAPA 7 — Topologia física e conferência: registre as conexões entre portas, DIOs, cabos, fibras, caixas e equipamentos; use Traçar caminho para conferir a sequência. Corrija vínculos incompletos antes de considerar o caminho documentado.',
    'Exemplo prático: POP A/equipamento → cabo FO-001 → CEO-001 → cabo FO-002 → CEO-002 → cabo FO-003 → DIO do POP B → porta/SFP do equipamento de destino. Cadastre cada trecho e cada caixa intermediária; registre as fusões nas CEOs e as terminações nos DIOs.',
    'Importante: essa é a sequência operacional recomendada para evitar cadastros sem referência. Em redes já existentes, você pode cadastrar primeiro os elementos que já conhece e completar os vínculos depois. O sistema não deve presumir continuidade física nem criar fusões ou associações automaticamente. Faça a conferência em campo e mantenha dados desconhecidos como pendentes.'
  ]},
  { id:'tutorial-pratico', title:'Tutorial prático — cadastrar um backbone do zero', icon:ClipboardList, content:[
    'Objetivo: documentar um caminho óptico entre dois POPs sem presumir conexões que ainda não foram confirmadas. Antes de começar, tenha o KMZ/projeto, códigos dos cabos, capacidade de fibras, localização das caixas, identificação dos DIOs e dados das portas/SFPs.',
    'PASSO 1 — Preparar o mapa: abra Mapa da rede ou Engenharia de Rede. Se tiver um KMZ de referência, use a opção de carregar somente as linhas como referência visual. Essa camada não grava ativos. Confira se o percurso corresponde ao levantamento de campo.',
    'PASSO 2 — Cadastrar os POPs: crie ou confirme POP de origem e POP de destino. Informe código e nome padronizados e confira a posição no mapa. Evite criar duplicatas do mesmo site.',
    'PASSO 3 — Cadastrar os equipamentos: associe os roteadores/switches aos POPs corretos. Confira host, IP de gerência e interfaces recebidas do Zabbix. O cadastro no SL Monitor não altera o equipamento nem o Zabbix.',
    'PASSO 4 — Cadastrar o cabo: em Cabos e fibras, crie o registro com código único, capacidade real (por exemplo, 24 FO ou 72 FO), origem, destino, comprimento e estado. Desenhe ou associe o traçado geográfico correspondente. Se o trajeto tiver caixas intermediárias, não registre o cabo como se fosse um único trecho sem documentar essas passagens.',
    'PASSO 5 — Cadastrar caixas CEO/SUB: crie cada caixa no local correto e confira código, tipo e capacidade. Uma CEO é usada para documentar emendas; uma SUB identifica a caixa subterrânea conforme o inventário. Não troque os tipos para contornar validações.',
    'PASSO 6 — Cadastrar DIO e portas: no POP de destino (e também na origem, se aplicável), registre o DIO, posição/rack, portas e conector conforme a instalação real. Identifique qual cabo e fibra chegam a cada porta.',
    'PASSO 7 — Registrar as fusões: abra o plano de fusão da CEO correspondente. Configure a capacidade e bandejas; depois registre individualmente cada fibra de entrada e sua fibra de saída. Confira as cores e a numeração com o padrão usado em campo. Salvar o grupo de saída não preenche automaticamente as fusões.',
    'PASSO 8 — Cadastrar o enlace SFP: informe equipamento, interface/porta e módulo nas duas pontas. Confira tipo de fibra e comprimento de onda na etiqueta ou ficha técnica. Não selecione portas por aproximação de nome.',
    'PASSO 9 — Associar monitoramento RX: localize no snapshot do Zabbix o item que representa a recepção óptica da porta correta. Associe somente se o item existir, estiver validado como RX/Receive e usar dBm. Sem item válido, mantenha Sem dados/Não coletado.',
    'PASSO 10 — Conferir a topologia: registre as conexões físicas conhecidas e use Traçar caminho. Compare a sequência exibida com o projeto e com a documentação de campo. Corrija qualquer ponta, porta, cabo ou fibra divergente antes de considerar o caminho concluído.',
    'CHECKLIST ANTES DE FINALIZAR: POPs corretos; equipamentos associados aos POPs; cabos com capacidade real; percurso revisado; caixas CEO/SUB identificadas; DIOs e portas conferidos; fusões preenchidas FO por FO; SFPs identificados nas duas pontas; item RX validado em dBm ou marcado como não coletado; caminho físico conferido.',
    'EXEMPLO ILUSTRATIVO: POP A → equipamento A/porta 1 → DIO A/porta 1 → cabo FO-001/fibra 01 → CEO-001 (fusão 01↔01) → cabo FO-002/fibra 01 → DIO B/porta 1 → equipamento B/porta 1 → POP B. Substitua todos os códigos e números pelos dados reais da rede.',
    'Se uma informação não estiver confirmada, deixe-a pendente e registre uma observação. O desenho no mapa, o cadastro de um grupo ou a associação de um item Zabbix não comprovam, isoladamente, continuidade física.'
  ]},
  { id:'cabos-fibras', title:'Inventário de cabos e fibras', icon:Cable, content:[
    'Na área Inventário físico do backbone, a aba Cabos e fibras permite consultar e cadastrar cabos ópticos. Registre código, nome, quantidade de fibras, origem/destino, estado, comprimento e observações conforme os campos apresentados.',
    'A quantidade de fibras deve refletir a identificação real do cabo. Não escolha uma capacidade padrão sem confirmar o projeto ou a etiqueta do cabo.',
    'Associe o traçado geográfico ao registro de cabo quando o fluxo de cadastro solicitar. A linha no mapa e o cadastro físico são entidades distintas.',
    'Ao importar KMZ, as linhas podem ser criadas como cabos com quantidade padrão selecionada. Revise os dados importados antes de tratar o inventário como validado em campo.'
  ]},
  { id:'dio', title:'DIOs, portas e conexões físicas', icon:HardDrive, content:[
    'O DIO é um elemento passivo: ele organiza terminações ópticas, mas não mede potência nem gera telemetria. A leitura vem do equipamento ativo conectado à fibra.',
    'Na aba DIOs, registre identificação do DIO, porta, conexão, cabo/fibra e, quando aplicável, equipamento ativo e interface do switch. Use um identificador único e mantenha o padrão adotado pela equipe.',
    'Exemplo de identificação ilustrativa: DIO-SP1-01-P001. Confirme a numeração física no local antes de gravar.',
    'Uma conexão física deve ser cadastrada somente quando a origem e o destino forem conhecidos. Não associe automaticamente uma fibra a um SFP apenas pelo nome de uma interface.'
  ]},
  { id:'caixas', title:'Caixas de emenda (CEO) e subterrâneas', icon:MapPin, content:[
    'Na aba Caixas de emenda, consulte ou cadastre caixas CEO e SUB. Confira código, nome, tipo, capacidade de fibras, localização e observações.',
    'A caixa deve existir no mapa para facilitar a seleção geográfica. O registro de caixa usado pelo plano de fusão precisa corresponder à caixa física correta.',
    'Use Gerar código para sugerir uma identificação, mas confira etiquetas e padrão de campo. Não transforme uma caixa subterrânea em CEO ou vice-versa apenas para fazê-la aparecer no plano.',
    'Caixas importadas de KMZ podem ser sincronizadas com o inventário de caixas. Confira a classificação e a capacidade antes de cadastrar fusões.'
  ]},
  { id:'fusoes', title:'Plano de fusão por cores', icon:Cable, content:[
    'Abra Plano de fusão das caixas de emenda e selecione a CEO correta. Defina a quantidade de fibras e bandejas conforme a capacidade real da caixa.',
    'Na área Distribuição de cabos de saída por grupos, cadastre cada derivação informando nome do lado/região, código do cabo, primeira fibra de entrada, primeira fibra de saída e quantidade. Exemplo: Cabo Norte 12 FO, Cabo Sul 12 FO e Cabo Leste 12 FO.',
    'A interface permite capacidades de cabo principal até 144 FO, incluindo 72 FO, e valida se a faixa de entrada cabe na capacidade configurada. Para cada grupo, a faixa de saída deve caber nas 12 fibras do cabo de saída. Faixas de entrada sobrepostas entre grupos são rejeitadas.',
    'A ação Preparar entrada de 72 fibras cria as posições de entrada até FO 72, sem atribuir destinos automaticamente. O operador deve preencher cada fusão individualmente.',
    'Para cada FO do cabo principal, informe cabo de entrada, número da fibra de entrada, cabo de saída escolhido e número da fibra de saída (1 a 12). Deixe o cabo de saída vazio quando a fibra estiver sem atribuição/reserva. Informe também estado, ID da fusão, observação e medições quando disponíveis.',
    'Antes de salvar, a interface rejeita a repetição da mesma fibra de destino dentro do mesmo cabo de saída e exige número de saída válido quando há cabo de saída selecionado. Salve o plano e reabra para conferir os dados.',
    'Exemplo de preenchimento: entrada FO 01 → Norte FO 01; entrada FO 02 → Sul FO 02; entrada FO 03 → Leste FO 01. A distribuição é manual e não existe regra fixa de sequência.',
    'Importante: cadastrar grupos não gera automaticamente as fusões de suas fibras. O operador continua responsável por preencher as ligações FO por FO. O cadastro é documentação do plano e não comprova continuidade física.',
    'A cor identifica a fibra dentro do padrão de identificação adotado; ela não prova por si só que a fibra está conectada a determinado SFP.',
    'Para documentar um caminho óptico ponta a ponta, é necessário relacionar explicitamente: equipamento de origem, porta/SFP, cabo e fibra, fusões intermediárias, DIO/porta e equipamento/porta de destino.',
    'A associação SFP deve guardar equipamento, porta, identificação do módulo e sentido/origem-destino. RX/TX e potência só podem ser exibidos quando o Zabbix/conector enviar os itens correspondentes e a associação for validada.',
    'Status sem leitura deve permanecer como Sem dados/Não coletado. Não apresentar potência simulada como medição real.'
  ]},
  { id:'sfp', title:'Enlaces ópticos e SFP', icon:Server, content:[
    'A aba Enlaces SFP documenta a relação entre as duas pontas ativas de um enlace óptico. Use Novo enlace SFP para abrir o formulário e informar origem, destino e os identificadores disponíveis.',
    'Confira o equipamento de cada ponta, a porta física, o módulo SFP, o tipo de fibra e o comprimento de onda conforme a etiqueta/ficha técnica do módulo.',
    'Depois de cadastrar o enlace, use a ação de vínculo/monitoramento RX para associar o item RX correto recebido no snapshot do Zabbix. O sistema valida se o item existe, se representa recepção e se a unidade está em dBm.',
    'A ação Salvar vínculo e ativar leitura RX configura a associação de monitoramento; ela não cria uma conexão física automaticamente. A continuidade física deve estar documentada no inventário de cabos, DIOs e fusões.',
    'Para teste, use equipamentos e dados fictícios identificados como TESTE. Não cadastre IPs, portas ou potência fictícios como se fossem dados da rede real.'
  ]},
  { id:'topologia', title:'Topologia e conexões físicas', icon:Network, content:[
    'A aba Topologia apresenta as conexões físicas documentadas. Use Registrar conexão física para relacionar os ativos e portas conhecidos.',
    'Antes de salvar, confira a ponta A, a ponta B, a porta de cada lado e o cabo/fibra intermediário. Uma relação incompleta pode produzir um caminho visual incorreto.',
    'Use Traçar caminho para visualizar a sequência de conexões cadastradas. O caminho representa somente os vínculos registrados; trechos ausentes não devem ser presumidos.',
    'Se uma conexão estiver errada, remova o vínculo correspondente e registre novamente com os dados confirmados. A remoção de conexão não deve ser confundida com a exclusão do cabo ou do equipamento.'
  ]},
  { id:'importacao', title:'Importar KML / KMZ', icon:FileUp, content:[
    'No menu Importar KML / KMZ, selecione um arquivo .kml ou .kmz e escolha a quantidade padrão de fibras para os cabos importados. Depois clique Importar para o inventário.',
    'Os pontos importados são classificados como POPs e as linhas como traçados/cabos planejados. A importação preserva pastas e metadados de origem quando disponíveis e reimportações do mesmo conteúdo podem atualizar os mesmos elementos.',
    'A importação não cria automaticamente enlaces lógicos entre POPs. Revise nomes, classificação, códigos e quantidade de fibras antes de usar os dados em operação.',
    'Na Engenharia de Rede, a ferramenta de referência pode usar somente linhas como base visual temporária. Essa camada de referência não é a mesma coisa que importar elementos para o inventário.',
    'Remover importações KMZ exclui os ativos e arquivos criados pelo importador, preservando outros registros. A operação pode ser bloqueada quando houver conexões físicas vinculadas; nesse caso, remova ou reassocie os vínculos primeiro.',
    'Faça backup e confira o conteúdo antes de remover importações. Não use a limpeza de KMZ para apagar cabos desenhados manualmente.'
  ]},
  { id:'zabbix', title:'Integrações e Zabbix', icon:Server, content:[
    'A tela Integrações mostra o estado da integração Zabbix, modo de operação, versão e mensagem retornada pelo backend.',
    'O modelo atual utiliza conector instalado dentro da rede privada. Ele consulta o Zabbix e envia snapshots para a API do SL Monitor; a aplicação não deve expor diretamente a API do Zabbix na internet.',
    'O Zabbix é consultado em modo somente leitura. No Zabbix 4.4.10, a autenticação de referência é user.login; não presuma suporte a tokens de API sem validar a versão.',
    'Se aparecer Aguardando / indisponível, confira se o conector está instalado, configurado com URL/credenciais corretas, consegue alcançar o Zabbix e enviou um relatório recente.',
    'O estado de interface depende do dado recebido. Para potência óptica, associe o item RX correto e confirme a unidade dBm. Sem item válido, a interface deve mostrar Sem dados/Não coletado.'
  ]},
  { id:'alarmes', title:'Alarmes e eventos', icon:Activity, content:[
    'O menu Alarmes e eventos está acessível, mas o código atual informa que o módulo ainda está em desenvolvimento e que a integração de alarmes e histórico é uma etapa futura.',
    'Não use esta tela como central de alarmes operacional até que a integração esteja implementada e validada. Para estado disponível hoje, consulte os dados efetivamente exibidos nos módulos de equipamento, enlace e Backbone P2P.'
  ]},
  { id:'seguranca', title:'Ambientes, segurança e boas práticas', icon:ShieldCheck, content:[
    'Desenvolvimento usa a branch develop e produção usa main. Alterações devem ser implementadas e testadas primeiro em DEV; produção só recebe mudanças após revisão e autorização explícita.',
    'Não inserir senhas, tokens, chaves privadas ou dados pessoais no código, na Wiki ou em arquivos versionados. Configure segredos no ambiente apropriado.',
    'A integração Zabbix é somente leitura. Não alterar equipamentos ou configurações do Zabbix pelo SL Monitor.',
    'Não inventar estados, valores de potência, conexões ou rotas. Se o dado não chegou, mostrar Sem dados/Não coletado e investigar a origem.',
    'Antes de excluir cabo, conexão física, caixa ou importação, confira os vínculos e o impacto. Exclusão de ativo geográfico e remoção de vínculo físico são operações diferentes.'
  ]},
  { id:'solucao-problemas', title:'Solução de problemas', icon:ClipboardList, content:[
    'Equipamento não aparece: confira Integrações, último relatório do conector, host no Zabbix e filtros de pesquisa.',
    'Sem interfaces ou histórico: verifique se o conector enviou interfaces e amostras reconhecidas; aguarde novos relatórios e atualize a tela.',
    'Elemento não aparece no mapa: confira se foi salvo, se a camada está visível e se o filtro não está ocultando o tipo.',
    'Plano de fusão não abre: confirme que o ponto está classificado como CEO e que existe registro de caixa correspondente no inventário.',
    'SFP sem potência: confira se existe item RX no snapshot, se a direção é RX/Receive, se a unidade é dBm e se o vínculo foi salvo.',
    'Importação falhou: confira extensão KML/KMZ, integridade do arquivo, tamanho e se há geometrias válidas. Arquivos KMZ devem conter um KML.',
    'Durante desenho do mapa, não troque de ferramenta antes de concluir ou cancelar o traçado. Se o mapa for atualizado, verifique se o modo de edição continua ativo.'
  ]},
  { id:'versao', title:'Versões e atualizações', icon:RefreshCw, content:[
    'Toda atualização funcional deve incrementar a versão em frontend/package.json e atualizar a versão exibida no rodapé da aplicação, com a data da atualização.',
    'Use versionamento semântico: PATCH para correções e ajustes compatíveis (1.0.1 para 1.0.2), MINOR para novas funcionalidades compatíveis (1.0.1 para 1.1.0) e MAJOR para mudanças incompatíveis (1.0.1 para 2.0.0).',
    'Atualize também docs/WIKI.md e este manual interno com as mudanças entregues e o histórico de alterações.',
    'Faça build e deploy primeiro em develop. Só considere concluído depois de confirmar o deploy e validar o fluxo no ambiente DEV.',
    'A branch main/produção permanece intocada até autorização explícita.'
  ]},
  { id:'desenvolvimento', title:'Atualizações e validação', icon:RefreshCw, content:[
    'Toda mudança funcional deve atualizar esta Wiki e o documento docs/WIKI.md. A documentação deve refletir o que existe no código, não funcionalidades apenas planejadas.',
    'Após mudança de frontend, executar build. Após mudança de backend, executar testes correspondentes. Conferir workflows e deploy do ambiente DEV.',
    'Validar o fluxo funcional no DEV: abrir a tela, executar a operação, atualizar/reabrir e conferir persistência. Build aprovado não prova que o fluxo está correto.',
    'Registrar separadamente: implementado, testado em DEV, implantado em DEV e publicado em produção. Não declarar produção atualizada sem autorização e confirmação do deploy.'
  ]}
];

export default function Wiki() {
  const [query,setQuery]=useState('');
  const [selected,setSelected]=useState('inicio');
  const filtered=useMemo(()=>{
    const term=query.trim().toLocaleLowerCase('pt-BR');
    if(!term)return sections;
    return sections.filter(section=>(section.title+' '+section.content.join(' ')).toLocaleLowerCase('pt-BR').includes(term));
  },[query]);
  const current=filtered.find(section=>section.id===selected)||filtered[0];
  return <section className="panel module-view sl-wiki">
    <style>{`
      .sl-wiki .panel-head h2{display:flex;align-items:center;gap:10px}
      .sl-wiki-search{display:flex;align-items:center;gap:10px;margin:16px 0;padding:10px 13px;border:1px solid var(--border,#d8dee8);border-radius:10px;background:var(--surface,#fff)}
      .sl-wiki-search input{width:100%;border:0!important;outline:0;background:transparent!important;box-shadow:none!important}
      .sl-wiki-layout{display:grid;grid-template-columns:minmax(210px,270px) minmax(0,1fr);gap:18px;align-items:start}
      .sl-wiki-nav{display:flex;flex-direction:column;gap:5px;padding:12px;border:1px solid var(--border,#d8dee8);border-radius:12px;background:var(--surface,#fff);position:sticky;top:16px;max-height:68vh;overflow:auto}
      .sl-wiki-nav>b{font-size:11px;letter-spacing:.08em;color:var(--muted,#64748b);padding:5px 8px 9px}
      .sl-wiki-nav button{display:flex;align-items:center;gap:9px;text-align:left;border:0;border-radius:8px;padding:9px 8px;background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:13px}
      .sl-wiki-nav button span{flex:1}.sl-wiki-nav button:hover,.sl-wiki-nav button.active{background:var(--surface-muted,#eef3f8);color:var(--accent,#1769aa)}
      .sl-wiki-article{min-height:340px;padding:24px;border:1px solid var(--border,#d8dee8);border-radius:12px;background:var(--surface,#fff)}
      .sl-wiki-kicker{font-size:11px;letter-spacing:.1em;font-weight:700;color:var(--muted,#64748b)}
      .sl-wiki-article h3{font-size:23px;margin:9px 0 20px}
      .sl-wiki-article p{font-size:14px;line-height:1.75;margin:0 0 14px;color:var(--text,#263445)}
      .sl-wiki-note{display:flex;gap:10px;align-items:flex-start;margin-top:26px;padding:13px;border-radius:9px;background:var(--surface-muted,#eef3f8);font-size:12px;line-height:1.5}
      .sl-wiki-footer{margin-top:15px;text-align:right;color:var(--muted,#64748b);font-size:11px}
      @media(max-width:760px){.sl-wiki-layout{grid-template-columns:1fr}.sl-wiki-nav{position:static;max-height:230px}.sl-wiki-article{padding:17px}.sl-wiki-article h3{font-size:20px}}
    `}</style>
    <div className="panel-head"><div><h2><BookOpen size={21}/> Manual do SL Monitor</h2><p>Guia passo a passo dos módulos • Backbone Sem Limite Telecom</p></div><span className="tag">CENTRAL DE AJUDA</span></div>
    <div className="sl-wiki-search"><Search size={17}/><input aria-label="Buscar na Wiki" value={query} onChange={e=>{setQuery(e.target.value);setSelected('');}} placeholder="Buscar função, equipamento, procedimento ou erro..."/></div>
    <div className="sl-wiki-layout">
      <nav className="sl-wiki-nav" aria-label="Seções da Wiki">
        <b>MANUAL • {filtered.length} TÓPICOS</b>
        {filtered.map(section=>{const Icon=section.icon;return <button type="button" key={section.id} className={current?.id===section.id?'active':''} onClick={()=>setSelected(section.id)}><Icon size={16}/><span>{section.title}</span><ChevronRight size={15}/></button>;})}
        {!filtered.length&&<p>Nenhum tópico encontrado.</p>}
      </nav>
      <article className="sl-wiki-article">
        {current?<><div className="sl-wiki-kicker">MANUAL OPERACIONAL • SL MONITOR</div><h3>{current.title}</h3>{current.content.map((paragraph,index)=><p key={index}>{paragraph}</p>)}</>:<p>Nenhum conteúdo corresponde à busca.</p>}
        <div className="sl-wiki-note"><ShieldCheck size={16}/><span>Use sempre dados confirmados em campo. Funções em desenvolvimento ou sem telemetria recebida estão identificadas no manual; não trate dados ausentes como falhas confirmadas.</span></div>
      </article>
    </div>
    <div className="sl-wiki-footer">Manual do SL Monitor • SL Monitor v1.1.1 • Conteúdo baseado nas funções identificadas na branch develop • Revisão: 07/12/2026</div>
  </section>;
}
