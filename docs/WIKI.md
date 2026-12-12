# Manual técnica — SL Monitor

> **Projeto:** Sem Limite Telecom · **Escopo:** documentação e monitoramento de backbone  
> **Repositório:** `orisonildosilva-sketch/sl-monitor` · **Branch de trabalho:** `develop`  
> **Última revisão desta página:** 07/12/2026

Esta Manual é a referência operacional do projeto. Ela deve acompanhar a implementação real do código, não apenas o planejamento. Sempre que uma alteração mudar telas, fluxos, APIs, dados, integrações, segurança ou implantação, atualizar esta Manual e o histórico de alterações no mesmo conjunto de commits.

## Acesso à Manual dentro do SL Monitor

A documentação também está disponível dentro da aplicação: no menu lateral, selecionar **Manual técnica**. A tela `frontend/src/Manual.jsx` apresenta os tópicos por seção, pesquisa textual e histórico de atualizações. O conteúdo deve acompanhar este documento e ser atualizado junto com as alterações funcionais.

## 1. Objetivo e escopo

O SL Monitor centraliza inventário físico, documentação técnica, mapa/topologia e monitoramento do backbone:

- POPs, datacenters e equipamentos MPLS;
- enlaces ponto a ponto e rotas de backbone;
- cabos ópticos, fibras, caixas de emenda e caixas subterrâneas;
- DIOs, portas, identificação de fibras e interligações com switches;
- planos de fusão e continuidade de fibras;
- telemetria disponível no Zabbix: estado de interface, tráfego, erros, ping e potência óptica RX/TX, quando coletados.

**Fora do escopo atual:** ferramentas de acesso FTTH/FTTx, CTO e fluxo de assinantes. O sistema é voltado ao backbone.

## 2. Ambientes e regras de segurança

| Ambiente | Branch | Finalidade |
|---|---|---|
| Desenvolvimento | `develop` | Implementação, testes e validação |
| Produção | `main` | Operação estável, somente após revisão e aprovação |

Regras obrigatórias:
1. Desenvolver e validar primeiro em `develop`.
2. Não alterar `main`, produção, banco de produção ou configuração do Zabbix sem autorização explícita.
3. A integração com Zabbix é somente leitura.
4. Não publicar a API do Zabbix diretamente na internet; preferir conector local com conexão de saída TLS ou VPN.
5. Nunca gravar senhas, tokens, chaves privadas ou dados pessoais de clientes no Git.
6. Não criar associações físicas automaticamente com base apenas em nomes de interfaces ou itens Zabbix. A porta e a fibra devem ser confirmadas por quem conhece a instalação.
7. Se não houver leitura, exibir “Sem dados”/“Não coletado”; nunca inventar valores.

## 3. Arquitetura

- **Frontend:** React + Vite em `frontend/`.
- **Backend:** Python + FastAPI em `backend/`.
- **Banco:** PostgreSQL 16 com PostGIS para dados geográficos.
- **Conector:** componente dentro da rede privada que coleta snapshots do Zabbix e envia para a API.
- **Zabbix:** versão de referência 4.4.10, consultada em modo somente leitura.

### Fluxo de telemetria

```text
Equipamentos de rede → Zabbix 4.4.10
                         ↓ leitura
                 Conector na rede privada
                         ↓ HTTPS/TLS de saída
                   API SL Monitor
                         ↓
                 PostgreSQL / Frontend
```

No Zabbix 4.4.10, a autenticação de referência é `user.login`. Não presumir suporte a API tokens sem validar a versão.

## 4. Elementos do inventário geográfico

Tipos aceitos pelo backend em `network_engineering.py`:

| Tipo interno | Uso | Geometria |
|---|---|---|
| `POP` | Ponto de presença / site | Ponto |
| `MPLS_DEVICE` | Roteador ou switch MPLS | Ponto |
| `DIO` | Distribuidor interno óptico | Ponto |
| `CEO` | Caixa de emenda | Ponto |
| `SUB` | Caixa subterrânea | Ponto |
| `FIBER_CABLE` | Traçado de cabo óptico | Linha |
| `PTP_LINK` | Enlace ponto a ponto | Linha |
| `RADIO` | Ponto de rádio | Ponto |
| `OTHER` | Outro elemento documentado | Ponto |

CEO significa caixa de emenda e SUB significa caixa subterrânea. São categorias únicas no cadastro; não criar categorias duplicadas com nomes equivalentes.

## 5. Fluxos operacionais

### 5.0 Sequência recomendada para cadastrar a rede física

A ordem abaixo reduz cadastros sem referência e ajuda a manter o caminho óptico coerente. Antes de começar, reúna projeto/levantamento de campo, códigos, capacidades, identificação de fibras, localização das caixas, DIOs e portas. Use dados confirmados; mantenha desconhecidos como pendentes.

1. **POPs e equipamentos ativos:** cadastre POPs/datacenters e equipamentos MPLS; confira os hosts disponíveis no Zabbix.
2. **Percurso e cabos:** desenhe/importa o traçado de referência e cadastre cada cabo com código, capacidade real, origem, destino e estado. Confirme a associação entre geometria e registro do cabo.
3. **Caixas CEO e SUB:** cadastre as caixas intermediárias no local correto e confira tipo, código e identificação.
4. **DIOs e terminações:** cadastre DIO, POP/site, rack, posição, portas e conectores; relacione cabo/fibra às portas somente quando confirmado.
5. **Plano de fusão:** selecione a CEO correta, configure capacidade/bandejas e registre cada fusão individualmente, da fibra de entrada à fibra de saída. Cadastrar grupos não cria fusões automaticamente.
6. **Enlaces ópticos/SFP:** documente as duas pontas ativas, equipamentos, interfaces, portas e módulos. Associe telemetria RX do Zabbix somente após validar item e unidade dBm.
7. **Topologia e conferência:** registre as conexões físicas entre equipamentos, portas, DIOs, cabos, fibras e caixas; trace o caminho e corrija lacunas.

**Exemplo:** POP A/equipamento → cabo FO-001 → CEO-001 → cabo FO-002 → CEO-002 → cabo FO-003 → DIO do POP B → porta/SFP do equipamento de destino. Cada trecho de cabo é cadastrado individualmente; cada CEO recebe seu plano de fusão; cada terminação deve ser documentada no DIO.

Essa sequência é uma recomendação de implantação, não uma dependência rígida do sistema. Em rede existente, cadastre o que já estiver confirmado e complete os vínculos depois. Não presumir continuidade física nem criar fusões/associações automaticamente.

### 5.1 Mapa e desenho

A barra superior do mapa apresenta botões com ícone, nome completo e dica de uso. As ações são: **Visualizar / selecionar**, **Desenhar cabo**, **Enlace PTP**, **Caixa de emenda**, **Caixa subterrânea**, **Cadastrar DIO**, **POP / datacenter**, **Equipamento MPLS** e **Buscar elemento**. A barra reorganiza os botões em várias linhas para evitar sobreposição em telas estreitas. A orientação exibida informa: pontos recebem um clique; cabos e enlaces recebem vários pontos e exigem concluir o traçado.

1. Abrir Engenharia de Rede / mapa.
2. Escolher a ferramenta na barra superior: cabo, enlace PTP, caixa de emenda, caixa subterrânea, DIO, POP ou equipamento MPLS.
3. Para pontos, marcar a localização no mapa. Para linhas, marcar os vértices do traçado e concluir o desenho.
4. Informar código, nome e propriedades técnicas no formulário.
5. Salvar o elemento e conferir sua presença no inventário/mapa.

Os elementos geográficos são armazenados em `network_map_assets`. A geometria do mapa não representa, sozinha, uma associação monitorada.

**Editar nome pelo mapa:** clicar no marcador de um elemento abre a janela de informações com a opção **Editar nome**. A alteração atualiza somente o campo `name` do elemento; código, tipo, propriedades e geometria permanecem inalterados. O endpoint `PATCH /api/v1/network/engineering/assets/{asset_id}` recebe `{ "name": "..." }`.

### 5.2 DIO, portas e switch

O DIO é passivo e não fornece telemetria por si só. Sua documentação deve identificar as portas e os circuitos físicos.

Modelo de associação desejado por porta:
- identificação da porta do DIO;
- ID da conexão gerado automaticamente ou informado manualmente;
- identificação do cabo/fibra;
- equipamento ativo associado;
- porta/interface correspondente no switch;
- observações e estado da conexão.

Exemplo ilustrativo de ID automático: `DIO-SP1-01-P001`. O padrão definitivo deve respeitar o padrão de identificação adotado pela operação. A identificação manual deve continuar disponível.

A associação com switch/interface deve ser explícita e validada. A telemetria vem do equipamento ativo no Zabbix, não do DIO passivo.

### 5.3 Caixa de emenda e plano de fusão

1. Cadastrar ou importar a caixa de emenda no mapa.
2. Selecionar a caixa no módulo de plano de fusão.
3. Definir quantidade de fibras e bandejas.
4. Para cada fibra, documentar cabo/fibra de entrada, cabo/fibra de saída, estado e observação da fusão.
5. Salvar e reabrir o plano para conferir persistência.

O clique no marcador de caixa de emenda no mapa deve selecionar a caixa correspondente e levar ao painel **Plano de fusão**. Se o clique não abrir o plano, verificar se o elemento está classificado como `CEO` ou se código/nome/propriedades permitem reconhecê-lo como caixa de emenda.

### 5.4 Cabos e enlaces

O cadastro de cabos registra código, nome, tipo, quantidade de fibras, origem, destino, estado, comprimento e observações. O desenho da rota é um elemento geográfico separado do inventário de cabo; confirmar a associação entre ambos quando aplicável.

### 5.6 Ficha técnica profissional de backbone — documentação PTP / FTTx

A tela **Engenharia PTP / FTTx — documentação profissional de backbone** mantém fichas técnicas para circuitos BACKBONE e enlaces PTP. A ficha usa o armazenamento JSONB já existente em `network_engineering_documents`, com `schema_version: 2`; não exige migração de banco para os novos campos.

Grupos disponíveis na interface:
- **Identificação e operação:** código do circuito, meio físico (fibra, rádio, misto ou Ethernet), estado operacional, prioridade, origem/destino, POP A/B, capacidade, banda contratada e distância.
- **Equipamentos e interfaces:** fabricante, modelo, equipamento e interface em cada ponta, MTU e VLAN.
- **Endereçamento:** IPs, máscara/prefixo e gateways das duas pontas.
- **Fibra óptica:** identificação do cabo, quantidade e número da fibra, cor e tipo de conector em cada ponta.
- **Rádio PTP:** fabricante/modelo, frequência, canal, largura de canal, polarização, potência TX, ganho e altura das antenas, modulação, sinal recebido A/B e capacidade esperada.
- **Redundância e operação:** tipo de proteção, rota alternativa, SLA, fornecedor, contrato, ativação, revisão e contato de suporte.
- **Notas de engenharia:** topologia/caminho físico, observações operacionais, histórico de alterações e referências/anexos.

A biblioteca permite pesquisar por circuito, POP, IP e equipamento; filtrar por estado; abrir detalhes; editar; duplicar como novo registro; imprimir a ficha; e remover com confirmação. A validação impede origem/destino iguais, VLAN fora de 1–4094, capacidade não positiva e distância negativa. A impressão usa a janela do navegador e pode exigir permissão de pop-ups.

**Compatibilidade:** documentos antigos continuam sendo carregados com os campos existentes; campos novos ficam vazios quando não foram preenchidos. Rotas MPLS com `data.kind='BACKBONE_ROUTE'` não entram nesta biblioteca e não são editadas/excluídas por ela. O backend continua usando `POST /documents`, `PUT /documents/{id}/manage` e `DELETE /documents/{id}/manage` para os registros PTP/BACKBONE.

**Limitação atual:** a ficha documenta os dados declarados pelo operador. Ela não comprova automaticamente a continuidade física, não mede OTDR, não calcula enlace de rádio nem sincroniza todos os parâmetros com o Zabbix. Valores não coletados devem permanecer em branco e ser validados em campo.

## 5.5 Rotas MPLS

As rotas devem usar equipamentos do inventário associados aos hosts do Zabbix. Pontos passivos e trechos físicos precisam ser documentados na topologia; não tratar uma sequência de PEs como prova de continuidade física do cabo.

## 6. Integração Zabbix e estados

A API recebe snapshots do conector em `/api/v1/connector/report`. Há endpoints de consulta de hosts e itens do snapshot e candidatos de equipamentos MPLS.

A associação de monitoramento de enlace óptico usa itens RX em dBm disponíveis no snapshot. O backend valida:
- presença do item no snapshot atual;
- identificação como RX/Receive;
- unidade em dBm;
- limites críticos abaixo dos limites de degradação (valores mais negativos).

Estados visuais definidos na arquitetura:
- **Verde:** normal confirmado.
- **Vermelho:** indisponibilidade/queda confirmada.
- **Amarelo:** sinal fraco ou instabilidade confirmada.
- **Cinza:** sem leitura ou sem comunicação.

Limites e alertas devem usar dados reais e parâmetros validados. Não afirmar que um alarme, gráfico histórico ou métrica está implementado sem verificar endpoint, dados e interface.

## 7. APIs de engenharia atualmente identificadas

Prefixo: `/api/v1/network/engineering`

| Método | Caminho | Finalidade |
|---|---|---|
| GET | `/assets` | Listar elementos geográficos |
| POST | `/reference/google-earth` | Ler somente linhas de KML/KMZ para camada temporária de referência, sem gravar no banco |
| POST | `/assets` | Criar elemento geográfico |
| PATCH | `/assets/{asset_id}` | Alterar somente o nome de um elemento geográfico |
| GET | `/documents` | Listar documentos técnicos |
| POST | `/documents` | Criar documento técnico |
| PUT | `/documents/{document_id}` | Atualizar registro de inventário DIO |
| GET | `/fiber/ceo-plans` | Listar planos de fusão |
| POST | `/fiber/ceo-plans` | Criar/atualizar plano de fusão |
| GET / POST | `/fiber/cables` | Consultar/cadastrar cabos |
| GET / POST | `/fiber/boxes` | Consultar/cadastrar caixas |
| GET / POST | `/fiber/fusions` | Consultar/cadastrar fusões |
| GET | `/fiber/monitoring/status` | Consultar estado do monitoramento óptico |
| PUT | `/fiber/optical-links/{link_id}/monitoring` | Configurar associação dos itens RX |

A documentação de API deve ser atualizada junto com qualquer alteração de rota, método, payload, validação ou resposta. Consultar o código atual antes de usar esta tabela como contrato definitivo.


## Manual operacional detalhado — implantação e validação de backbone

Esta seção é o procedimento de execução. Ela complementa o inventário de funcionalidades e deve ser utilizada por quem cadastra, revisa ou mantém a documentação da rede.

### A. Preparação e controle da informação

Antes de abrir o formulário, reúna o projeto/KMZ/KML, diagrama óptico, relação de POPs, inventário de equipamentos, identificação de cabos e capacidades, localização de caixas, mapa de portas dos DIOs, plano de fusão e identificação dos módulos SFP. Para cada dado, identifique sua origem: projeto, etiqueta, leitura de equipamento ou confirmação em campo.

Use três classificações operacionais nas anotações da equipe:
- **Confirmado:** informação conferida em campo, etiqueta ou fonte técnica confiável.
- **Planejado:** informação prevista em projeto, ainda não conferida na instalação.
- **Pendente:** informação ausente, conflitante ou que exige vistoria.

Não preencha campos com valores estimados para concluir o cadastro. Quando a tela não oferecer um estado de pendência específico, registre a ressalva nas observações técnicas.

### B. Mapa: desenhar, salvar e editar

1. Abra **Engenharia de Rede** e aguarde o mapa carregar. Se a tela informar que o mapa ainda não está pronto, não inicie o desenho.
2. Na barra de ferramentas, selecione o tipo de elemento. Os tipos de ponto incluem POP/datacenter, equipamento MPLS, DIO, CEO e SUB; cabo de backbone e enlace PTP são elementos lineares.
3. Para um ponto, clique uma vez na posição correta. Para uma linha, marque os vértices ao longo da rota e conclua o traçado pelo comando exibido ou pelo duplo clique.
4. No formulário **Desenhar e cadastrar no mapa**, confira o tipo, informe código e nome e preencha as propriedades técnicas exibidas para aquele tipo.
5. Use **Gerar código** apenas como sugestão de próximo identificador. Antes de salvar, confira se o código corresponde ao padrão de identificação da equipe e se não existe outro ativo com o mesmo código.
6. Acione **Salvar elemento no mapa**. Depois da confirmação, confira o elemento no mapa e na relação de elementos geográficos.
7. Para editar, abra o marcador ou utilize a ação de edição na lista. A edição de código/nome não altera automaticamente geometria, propriedades técnicas ou vínculos físicos. Para mudar o percurso de um cabo ou PTP, utilize o modo de edição de geometria e confira o resultado no mapa.

**Importante:** o elemento geográfico é um registro de localização/traçado. Ele não cria automaticamente cabo no inventário físico, conexão entre portas, fusão ou enlace monitorado.

### C. Importar KMZ/KML: referência ou inventário

O módulo oferece operações com finalidades diferentes:

- **Usar somente linhas como referência:** carrega as geometrias lineares como camada visual de apoio. Não cria ativos no inventário e não deve ser tratada como cadastro de cabo.
- **Importar para o inventário:** grava os elementos reconhecidos pelo importador. Depois da importação, revise nomes, códigos, classificação e quantidade padrão de fibras aplicada aos cabos.

Procedimento:
1. Selecione o arquivo KML/KMZ e aguarde a leitura.
2. Escolha conscientemente entre camada de referência e importação para inventário.
3. Acompanhe o progresso e aguarde a mensagem de conclusão ou erro.
4. Confira o total importado e examine os elementos no mapa.
5. Corrija classificações e dados técnicos antes de associar cabos a caixas, DIOs ou enlaces.

A limpeza de elementos importados deve ser tratada como operação destrutiva. Antes de remover, confirme que os ativos foram criados pela importação e verifique se existem conexões físicas dependentes. Não utilize a limpeza de KMZ como substituta da remoção de um cabo desenhado manualmente.

### D. Inventário de cabos e caixas

Na área **Inventário físico do backbone**, a aba **Cabos e fibras** reúne os registros de cabo. Os campos do cadastro incluem código, descrição/nome, tipo de cabo, quantidade de fibras, origem, destino, estado, comprimento e observações. A capacidade deve corresponder ao cabo real; o estado disponível no modelo inclui planejado, instalado, manutenção, danificado e retirado.

Na aba de caixas, informe código, nome, tipo (CEO ou SUB), capacidade, descrição da localização e observações. CEO representa caixa de emenda; SUB representa caixa subterrânea. Confira o tipo antes de salvar, pois a seleção da caixa no plano de fusão depende do ativo reconhecido como caixa.

Após cadastrar, confira a listagem: código, nome, tipo/capacidade e localização. Se o elemento geográfico e o registro de inventário forem entidades separadas, confirme que ambos representam o mesmo ativo físico.

### E. DIO e vínculo de portas

O formulário de DIO utiliza código, identificação/nome, POP/datacenter, rack, posição, quantidade de portas, conector padrão e observações. Ao cadastrar, o sistema gera a estrutura das portas de acordo com a quantidade informada. O padrão de conector disponível inclui SC/APC, SC/UPC, LC/UPC, LC/APC, E2000/APC e Outro.

Para vincular uma porta:
1. Selecione o DIO cadastrado.
2. Escolha a porta física correta.
3. Confira ou informe o ID da conexão. O sistema permite ID sugerido e identificação manual.
4. Informe a identificação do cabo/fibra que chega à porta.
5. Selecione o equipamento ativo/switch relacionado.
6. Selecione a porta do switch recebida do inventário ou informe a identificação manual quando necessário.
7. Salve o vínculo e confira a relação na lista de portas atribuídas.

O DIO é passivo. A potência óptica e demais métricas são coletadas na interface do equipamento ativo, quando o Zabbix fornece o item correspondente.

### F. Plano de fusão da CEO

1. Selecione a CEO/SUB que corresponde ao ativo físico correto.
2. Defina a quantidade de fibras e bandejas de acordo com a caixa e o projeto.
3. Em **Distribuição dos cabos**, informe região/derivação, código do cabo de saída, FO inicial no cabo principal, FO inicial no cabo de saída e quantidade de fibras.
4. Confira se a faixa de entrada não ultrapassa a capacidade configurada e se a faixa de saída cabe na capacidade do cabo de saída.
5. No diagrama, preencha cada fibra individualmente: cabo de entrada, fibra de entrada, cabo de saída, fibra de saída, estado, ID da fusão e observações.
6. Registre perda da fusão em dB somente quando houver medição disponível. Não confunda perda de fusão (dB) com potência óptica RX/TX (dBm).
7. Associe itens RX/TX do Zabbix somente quando o item corresponder à porta e ao sentido corretos.
8. Salve o plano, reabra a mesma caixa e confira as fibras e derivações.

O cadastro de grupos não cria as fusões automaticamente. O operador precisa identificar a continuidade FO por FO. Fibra sem destino definido deve permanecer sem atribuição, com observação apropriada.

### G. Topologia física e traçar caminho

Na aba **Topologia**, a conexão física possui descrição, tipo de conexão, origem, porta/fibra de origem, destino, porta/fibra de destino, referências de cabo e observações. Os tipos disponíveis incluem fibra óptica, cordão/patch e outros tipos definidos na tela.

Para cadastrar, selecione os ativos reais nas duas extremidades, preencha as portas/fibras correspondentes e confira a descrição. Salve somente após validar a relação em projeto ou campo.

Em **Traçar caminho físico**, selecione o ativo inicial e o ativo final e execute **Traçar caminho**. O resultado representa os vínculos existentes no inventário. Se não houver caminho, isso indica ausência de uma sequência cadastrada ou conexão inconsistente; não significa necessariamente rompimento físico. Compare o resultado com o diagrama e investigue cada salto ausente.

### H. Enlaces SFP e monitoramento RX

No cadastro de enlace óptico, informe código e nome, POP A/B, equipamento A/B, porta de cada lado, capacidade, identificação/número e cor da fibra, tipo/velocidade/fabricante dos módulos e comprimento de onda de cada ponta, conforme os campos disponíveis.

Para ativar monitoramento:
1. Selecione o enlace SFP cadastrado.
2. Associe o traçado de cabo ou PTP correspondente.
3. Selecione o item RX da ponta A e, quando disponível, o item RX da ponta B.
4. Configure limites de degradação e criticidade com base na ficha técnica do módulo, orçamento óptico e padrão de engenharia aprovado.
5. Salve o vínculo e confira o estado apresentado.

O vínculo de telemetria relaciona um item do Zabbix ao enlace; ele não cria a conexão física. Não use item TX como RX, nem tráfego ou potência em unidade diferente de dBm como leitura RX. Sem item válido ou amostra, mantenha o resultado como sem leitura/sem dados. Limites não devem ser copiados entre módulos diferentes sem validação.

### I. Rotas MPLS e documentação PTP/Backbone

A área de rotas de backbone seleciona equipamentos MPLS já importados e vinculados ao inventário. Monte a sequência de PEs conforme a rota lógica conhecida, dê um nome identificável ao circuito e salve. A rota representa a sequência lógica de equipamentos; não substitui o inventário de cabos, caixas, DIOs e fusões.

A biblioteca **Engenharia PTP / FTTx — documentação profissional de backbone** registra informações de circuito, meio físico, capacidade, banda contratada, POPs, equipamentos, interfaces, VLAN/MTU, endereçamento, fibra, redundância, SLA, fornecedor, datas e notas de engenharia. Use **BACKBONE** para circuito/backbone e **PTP** para enlace ponto a ponto. Pesquise antes de cadastrar para evitar duplicidade. A biblioteca permite consultar, editar, duplicar, imprimir e remover registros; revise o título e a categoria antes de salvar alterações ou excluir.

### J. Rotina de validação e encerramento

Antes de considerar um trecho documentado:
- POPs e equipamentos correspondem aos locais e hosts reais;
- geometria do mapa foi comparada com o projeto/levantamento;
- cada cabo possui código, capacidade e extremidades coerentes;
- CEO/SUB estão classificados e posicionados corretamente;
- DIO, rack, posição, portas e conectores correspondem à instalação;
- fusões foram registradas individualmente e reabertas para conferência;
- enlaces SFP possuem duas pontas identificadas;
- itens RX/TX correspondem à interface, sentido e unidade;
- topologia foi traçada e comparada com o caminho esperado;
- pendências e divergências foram registradas.

O responsável pelo cadastro deve registrar quem conferiu, quando conferiu e qual documento/fonte foi utilizado. O SL Monitor organiza a documentação; a validação física final continua dependendo de projeto, etiqueta, medição ou vistoria técnica.

## 8. Estrutura do repositório

- `frontend/src/`: telas e componentes React.
- `backend/app/`: API, regras de negócio e integração.
- `database/`: migrações e estrutura de dados.
- `connector/`: agente/conector local.
- `docs/`: Manual, arquitetura e procedimentos.
- `.github/workflows/`: validações automatizadas.

## 9. Desenvolvimento, testes e publicação

1. Confirmar branch atual: `develop`.
2. Identificar arquivos e comportamento afetados.
3. Implementar a alteração sem modificar produção.
4. Executar build do frontend quando houver mudança de frontend.
5. Executar testes do backend quando houver mudança de backend.
6. Verificar workflows do GitHub.
7. Confirmar deploy DEV no Railway antes de dizer que está publicado.
8. Testar o fluxo funcional no DEV, não apenas a compilação.
9. Atualizar esta Manual e o histórico de alterações no mesmo commit ou em commit documental imediatamente associado.
10. Só promover para produção mediante autorização e revisão.

### URLs DEV conhecidas

- Frontend: https://sl-monitor-frontend-development.up.railway.app
- Backend: https://sl-monitor-development.up.railway.app

Essas URLs são referências de desenvolvimento; não garantem que o serviço esteja ativo ou que a última alteração esteja implantada.

## 10. Estado funcional e itens que exigem validação

A existência de código não significa que a função esteja operacional em produção. Antes de marcar um item como concluído, validar interface, API, persistência e deploy DEV.

| Área | Situação documental |
|---|---|
| Inventário geográfico de backbone | Endpoints de leitura/criação identificados |
| Desenho no mapa | Ferramentas de desenho presentes no frontend; validar fluxo completo após deploy |
| Plano de fusão | Endpoint de gravação e listagem implementado; validar clique no mapa e persistência |
| Inventário DIO e portas | Estrutura de cadastro/associação em evolução; validar geração/manual de IDs e vínculo switch/fibra |
| Integração Zabbix | Conector e snapshots previstos/implementados em partes; validar recebimento real |
| Telemetria óptica RX | Endpoint de configuração com validação de item RX em dBm; validar dados reais |
| Alarmes e gráficos históricos completos | Não declarar concluídos sem verificação específica |
| Exportação KMZ | Endpoint de exportação presente no backend |

## 11. Padrão obrigatório para manter esta Manual atualizada

Sempre que uma alteração for feita no projeto:

- atualizar a seção correspondente desta Manual;
- registrar a mudança no histórico abaixo;
- documentar novos endpoints, campos, validações e efeitos sobre dados;
- registrar testes executados e seus resultados reais;
- distinguir **implementado**, **testado em DEV**, **implantado em DEV** e **produção**;
- anotar limitações, migrações necessárias e compatibilidade com dados antigos;
- não remover instruções antigas importantes sem registrar a mudança.

### Histórico de alterações

| Data | Commit | Alteração |
|---|---|---|
| 07/12/2026 | `ab8e2fa` | Manual da Manual ampliado com procedimentos detalhados de implantação, mapa, importação KMZ/KML, cabos, CEO/SUB, DIO/portas, plano de fusão, topologia, SFP/RX, rotas MPLS e validação operacional. |\n| 07/12/2026 | `847c5e7`, `962e24f`, `04a0672` | Criada a biblioteca profissional de documentação de backbone com formulários por categoria, campos de fibra/rádio/IP/VLAN/interfaces, busca, filtros, detalhes, edição, duplicação, impressão e exclusão confirmada; integrada à tela de Engenharia. |
| 06/12/2026 | Inicial | Criação da Manual técnica consolidando arquitetura, inventário backbone, DIO, plano de fusão, Zabbix, APIs e fluxo de desenvolvimento. |
| 06/12/2026 | Em desenvolvimento | Adicionada edição do nome do elemento diretamente pela janela aberta ao clicar no marcador do mapa; atualização restrita ao campo nome. |
| 06/12/2026 | `89ccb9eff423fbae2b6e83aa1ed3931f715a49c1` | Barra superior do mapa reorganizada com botões nomeados, ícones legíveis, quebra automática de linha e instruções de uso para pontos e traçados. |
| 06/12/2026 | `4d56f1e3c71718bc051d6cb9db5561ad042ed351` | Corrigido conflito de CSS que reduzia os botões da barra do mapa a 34 px e sobrepunha os rótulos; aplicada largura automática e quebra responsiva. |
| 06/12/2026 | `24264fccce45b92ce7bcaf868b03f906f003c368` | Manual interna do sistema atualizada com histórico da correção visual e acesso pelo menu Manual técnica. |\n| 06/12/2026 | `c640558`, `cc7d72a`, `0a38ce2` | Manual técnica integrada ao frontend do SL Monitor, com entrada própria no menu lateral, busca por conteúdo, navegação por tópicos e layout responsivo. |


## Identidade visual do sistema

O cabeçalho lateral utiliza uma identidade genérica própria do produto: ícone de rede em azul e identificação **SL MONITOR — NETWORK OPERATIONS**. A logomarca Sem Limite Telecom não é exibida no menu.


## Barra de ferramentas de desenho do mapa — 06/12/2026

As ferramentas de seleção, desenho de cabo, enlace PTP, CEO, SUB, DIO, POP, equipamento MPLS e busca ficam em uma coluna compacta sobre o lado esquerdo do mapa. Os botões usam ícones com dicas de identificação (tooltip), sem ocupar uma faixa horizontal nem reduzir a altura útil do mapa. A ação de desenho informa quando o mapa ainda não está pronto; traçados lineares exibem o comando de concluir após os pontos serem marcados. A barra deve permanecer sobre o mapa e não alterar o tamanho do canvas geográfico.


## Correção da captura de pontos — 06/12/2026

A seleção de CEO, SUB, DIO, POP e equipamento MPLS inicia o modo de desenho de ponto. Um clique no mapa captura longitude/latitude, exibe um marcador temporário verde e leva o usuário ao formulário para informar código e nome. O tipo selecionado é definido dentro da rotina de desenho para evitar divergência causada por atualização assíncrona de estado. O marcador temporário é removido após salvar ou ao iniciar outro desenho. Cabos e enlaces PTP continuam usando traçado de múltiplos pontos e botão Concluir.


## Fluxo de cadastro de cabos e enlaces — 06/12/2026

Após marcar pelo menos dois pontos e acionar **Concluir traçado**, o sistema grava a geometria no estado do formulário e rola automaticamente até **Desenhar e cadastrar no mapa**, posicionando o foco no campo Código. O usuário informa Código e Nome, preenche os dados técnicos (quantidade de fibras para cabo; frequência/capacidade para PTP, conforme aplicável) e seleciona **Salvar elemento no mapa**. O salvamento exige geometria, código e nome; após resposta de sucesso, a lista de elementos é recarregada.


## Gerador de códigos e edição do inventário — 06/12/2026

O formulário de desenho oferece **Gerar código** para todos os tipos de ativos geográficos. Os prefixos são FO (cabo óptico), PTP (enlace), POP, MPLS, DIO, CEO, SUB, RAD e BACK (outros). A numeração procura o próximo código livre na lista carregada. O inventário apresenta ação **Editar** em cada registro, permitindo alterar código e nome; o mesmo recurso está disponível ao abrir um marcador no mapa. O endpoint `PATCH /api/v1/network/engineering/assets/{asset_id}` atualiza código e nome, sem alterar geometria ou propriedades técnicas.


## Remoção da camada de rádios — 06/12/2026

A interface de documentação de backbone não oferece mais a camada/toggle **Rádios**, nem a opção Rádio no cadastro de novos ativos, nem campos específicos de fabricante/modelo de rádio no formulário de documentação. Registros legados do tipo `RADIO` não são apagados do banco; a camada inicia oculta para preservar o histórico. A operação não altera a infraestrutura monitorada no Zabbix.


## Geração retroativa de códigos para caixas CEO — 06/12/2026

Na inicialização do backend, após aplicar o schema, o SL Monitor procura ativos `CEO` cujo código esteja vazio ou nulo e atribui identificadores sequenciais `CEO-001`, `CEO-002` etc. A rotina consulta todos os códigos existentes antes de gerar cada identificador, evita colisões globais e preserva códigos já preenchidos. É idempotente: caixas já identificadas não são renumeradas nas próximas inicializações. A criação de novas caixas continua usando o botão **Gerar código** no formulário. O CORS também permite o método `PATCH` utilizado pela edição de código/nome.


## Rompimento e remoção de cabo óptico — 06/12/2026

Ao clicar sobre um cabo de fibra no mapa, o SL Monitor oferece duas ações. **Registrar rompimento aqui** grava latitude/longitude do clique, descrição, fibras afetadas (opcional), data/hora e status `OPEN` em `properties.ruptures`, marcando o ativo como `operational_status=BROKEN`. O trecho passa a ser desenhado em vermelho e o ponto do rompimento recebe marcador vermelho. **Remover fibra** solicita confirmação e exclui o ativo `FIBER_CABLE` do inventário geográfico; a API bloqueia exclusão por esse endpoint de outros tipos de ativo. Endpoints: `POST /api/v1/network/engineering/assets/{asset_id}/ruptures` e `DELETE /api/v1/network/engineering/assets/{asset_id}`. A remoção é definitiva no inventário geográfico; não deve ser usada para registrar rompimento. A ação não altera configurações nem dados do Zabbix.


## Ação de rompimento com botão direito — 06/12/2026

No mapa, o usuário pode clicar com o botão direito diretamente sobre o traçado do cabo óptico para abrir o mesmo menu contextual disponível no clique esquerdo. A posição `event.latLng` do evento do Google Maps é usada como coordenada do rompimento; assim, o registro fica no ponto escolhido sobre a linha, não apenas associado genericamente ao cabo. O menu mantém as ações **Registrar rompimento aqui** e **Remover fibra**. O clique direito é tratado pelo evento `rightclick` da Polyline do Google Maps.


## Verificações de CI para a ferramenta de rompimento — 06/12/2026

Após adicionar o evento `rightclick` na Polyline do cabo óptico, o build do frontend foi aprovado. Foram corrigidos dois pontos de configuração dos workflows: o filtro de higiene agora permite `.env.example` em qualquer diretório sem permitir `.env` real; os testes pytest do backend recebem `PYTHONPATH=.` para importar `app` a partir da pasta `backend`. Essas mudanças ajustam apenas o ambiente de validação, não alteram configurações de produção ou do Zabbix.


## 12. Histórico recente de alterações

- **06/12/2026 — Validação do status Zabbix:** o endpoint sem credenciais diretas informa `mode: local-connector`, pois a operação aguarda snapshots enviados pelo conector local. O teste automatizado foi alinhado a esse contrato: `configured=false`, `connected=false` e `mode=local-connector` quando ainda não há relatório recebido.
- **06/12/2026 — CI:** corrigido o caminho de importação dos testes backend com `PYTHONPATH=.`; a execução passou a alcançar os testes. O build do frontend já estava passando. A suíte backend ainda precisa de nova execução após o ajuste da expectativa do status Zabbix.

## Topologia física do backbone — 06/12/2026

Foi criada a tabela `backbone_physical_connections` para registrar conexões físicas entre ativos existentes no inventário geográfico. Cada registro guarda código, descrição, tipo de conexão, ativo de origem/destino, porta/posição em cada ponta, identificação opcional do cabo do mapa ou do inventário, estado de validação e observações. Os estados são `PENDING`, `FIELD_VALIDATED` e `INFERRED`; somente `FIELD_VALIDATED` representa conferência em campo. A topologia não inventa caminhos entre equipamentos e não altera a configuração do Zabbix.

API:
- `GET /api/v1/network/engineering/topology/connections`: lista conexões e identifica os ativos/cabos associados.
- `POST /api/v1/network/engineering/topology/connections`: registra conexão, valida origem/destino e referências de cabo.
- `DELETE /api/v1/network/engineering/topology/connections/{connection_id}`: remove somente o vínculo topológico.

A aba **Topologia** foi adicionada ao inventário físico do backbone. O formulário permite selecionar origem, destino, portas, cabo geográfico e estado de validação. Próxima evolução: incluir fibra por ponta, integração automática com portas do inventário de DIO/switch e visualização do caminho físico no mapa. A migration é idempotente e aplicada pelo schema do backend na inicialização em DEV.

### Complemento da topologia — 06/12/2026

O formulário de conexão física também registra o tipo (fibra, patch cord, fusão ou outro) e a identificação da fibra em cada ponta, além das portas/posições. O backend valida números positivos e, quando um cabo do inventário é selecionado, impede informar uma fibra acima da capacidade cadastrada.

### Correção do workflow de CI — 06/12/2026

Corrigida a sintaxe do filtro de `.env.example` no workflow `.github/workflows/ci.yml`. O filtro agora exclui somente os arquivos de exemplo e continua sinalizando arquivos locais de ambiente que possam conter segredos.


## Traçado de caminho físico — 06/12/2026

Foi adicionado o endpoint `GET /api/v1/network/engineering/topology/trace?from_asset_id={uuid}&to_asset_id={uuid}`. Ele percorre o grafo formado exclusivamente por registros de `backbone_physical_connections`, tratando cada conexão documentada como adjacência física entre duas pontas. O algoritmo retorna a cadeia ordenada de ativos e conexões, com portas, fibras, cabos associados e estado de validação. Entre caminhos com o mesmo número de segmentos, prioriza conexões `FIELD_VALIDATED`, depois `PENDING` e por último `INFERRED`.

A aba **Topologia** agora permite associar também um cabo do inventário de fibras, registrar observações e selecionar origem/destino para **Traçar caminho**. Quando não há continuidade cadastrada, a API retorna `found=false`; não cria ligações ausentes, não estima rotas e não altera o Zabbix. O resultado sinaliza se todas as conexões do caminho foram validadas em campo.

Validação técnica desta alteração: aguardando execução dos workflows e confirmação do deploy DEV.


## Edição e reposicionamento de traçados de fibra — 06/12/2026

No mapa, ao clicar ou clicar com o botão direito em um cabo de fibra, a janela de ações oferece **Editar / mover traçado**. A linha entra em modo editável e seus vértices podem ser arrastados para ajustar o caminho lateralmente, incluir pontos intermediários ou reposicionar curvas. O usuário pode salvar ou cancelar; cancelar restaura a geometria original em memória.

A persistência é feita por `PUT /api/v1/network/engineering/assets/{asset_id}/geometry`, que aceita somente `LineString` com pelo menos dois vértices e coordenadas dentro dos limites geográficos. O endpoint permite alterar geometria apenas de `FIBER_CABLE` e `PTP_LINK`; não modifica código, nome, propriedades, rupturas, inventário físico ou configuração do Zabbix. Após salvar, o mapa recarrega os dados do backend.


## Mover uma fibra inteira sem deformar o traçado — 06/12/2026

A ação **Editar / mover traçado** agora apresenta dois modos independentes:
- **Editar pontos:** permite arrastar vértices individualmente e ajustar curvas.
- **Mover linha inteira:** exibe um marcador azul arrastável. O deslocamento desse marcador translada todos os vértices pelo mesmo delta de latitude/longitude, preservando o formato e o espaçamento relativo do traçado.

Nos dois modos, **Salvar traçado** persiste a geometria pelo endpoint `PUT /api/v1/network/engineering/assets/{asset_id}/geometry`; **Cancelar** restaura a geometria original. O marcador auxiliar de movimentação é removido ao salvar ou cancelar. A operação altera somente a geometria do ativo e não modifica inventário físico, rupturas, propriedades técnicas ou configuração do Zabbix.

Validação funcional em DEV e deploy: aguardando CI e confirmação do Railway.


## Ajuste da interface de edição no mapa — 06/12/2026

As opções de edição da fibra e os comandos **Salvar traçado**/**Cancelar** deixam de abrir janelas InfoWindow sobre a linha. Os controles passam a aparecer em um painel compacto fixo na parte superior central do mapa, reduzindo a obstrução da visualização do traçado durante o ajuste. Os modos **Editar pontos** e **Mover linha inteira** mantêm o mesmo comportamento de geometria e persistência. A alteração é somente de interface; não modifica dados físicos nem integração Zabbix.

Validação e publicação em DEV: aguardando CI e confirmação do Railway.

## Melhoria da edição e movimentação de fibras — 06/12/2026

A edição do traçado passa a oferecer controles mais diretos no painel sobre o mapa:
- **Editar pontos / curvas:** ativa os vértices e pontos intermediários editáveis do Google Maps. Arrastar um vértice ajusta o caminho; arrastar um ponto intermediário insere um novo vértice para contornar ruas, postes e obstáculos.
- **Mover linha inteira:** ativa o arraste da própria polilinha, preservando o formato do traçado, sem depender de um marcador auxiliar no meio da fibra.
- **Salvar alterações:** grava a geometria atual pelo endpoint PUT /api/v1/network/engineering/assets/{asset_id}/geometry.
- **Restaurar original:** retorna a linha à geometria carregada antes da edição.
- **Cancelar / fechar:** descarta alterações não salvas e encerra o modo de edição.

O painel continua compacto no topo do mapa. A operação altera somente a geometria do ativo; não modifica código, nome, propriedades, rompimentos, conexões físicas ou configuração do Zabbix. Build, testes funcionais e publicação DEV precisam ser confirmados antes de considerar a melhoria validada.

## Exportação KMZ organizada como no Google Earth — 06/12/2026

O endpoint \`/api/v1/network/engineering/export/google-earth.kmz\` exporta o inventário em um KMZ com \`doc.kml\`, pastas por categoria e estilos KML por tipo de ativo. As pastas incluem POPs/datacenters, equipamentos MPLS, DIOs, CEOs, caixas subterrâneas, cabos de fibra, enlaces PTP, rádios e outros elementos. Linhas recebem cores e espessuras próprias; pontos recebem ícones e cores. Cada Placemark leva nome, código, tipo e propriedades em ExtendedData, permitindo consultar os dados no Google Earth.

A exportação representa os ativos existentes no inventário geográfico; não cria associações físicas nem inventa trechos ausentes. A publicação e a abertura do KMZ no Google Earth ainda precisam ser verificadas após o deploy DEV.


## Camada de referência de linhas do Google Earth — 06/12/2026

Na seção **Importar e exportar KMZ / KML**, o botão **Usar somente linhas como referência** envia o arquivo selecionado para `POST /api/v1/network/engineering/reference/google-earth`. A API lê KML/KMZ, extrai exclusivamente geometrias `LineString` e devolve nome, pasta e coordenadas para exibição temporária no mapa. Pontos, ícones, imagens e demais marcadores são ignorados.

As linhas de referência aparecem em cinza, sem interação e em camada independente. O controle **Linhas de referência KMZ** permite ocultar ou exibir a camada. Ao carregar, o mapa enquadra a extensão dos traçados. A camada serve de guia visual para desenhar novos cabos e enlaces; ela não cria ativos, não altera geometrias existentes e não grava dados no inventário. Para cadastrar um traçado definitivo, o usuário deve usar as ferramentas normais de desenho e salvar o elemento.

O botão **Importar para inventário** permanece separado e mantém o fluxo de importação existente. Não usar esse botão quando a intenção for apenas desenhar com base nas linhas.

Validação de código e deploy DEV: pendentes. Não considerar a funcionalidade publicada até confirmar CI, build e implantação no Railway DEV.


## Gerenciar importações KMZ/KML — 06/12/2026

Na seção **Importar e exportar KMZ / KML** há a ação **Remover importações KMZ**. Ela remove somente ativos geográficos identificados pelo importador (properties.source = Google Earth KMZ), os arquivos originais registrados em network_kmz_sources e seus anexos associados. Não apaga cadastros manuais, POPs, equipamentos, documentos, configurações nem dados do Zabbix. A interface exige confirmação antes da limpeza.

API: DELETE /api/v1/network/import/google-earth. A operação verifica vínculos em backbone_physical_connections; se houver conexão física ligada a ativo importado, responde HTTP 409 e não apaga nada, evitando perda de topologia documentada. A limpeza ocorre em transação no banco.

Durante **Importar para inventário**, a interface exibe barra de progresso: percentual de envio do arquivo, etapa de processamento/gravacão e 100% somente após resposta de sucesso da API. Em caso de erro, a barra não é marcada como concluída e a mensagem de falha é exibida. A limpeza também remove a camada de referência carregada na sessão atual.

Validação de CI, testes e deploy DEV: pendentes.

A rota de limpeza também funciona quando ainda não existe tabela de arquivos KMZ (nenhuma importação anterior), retornando contagem zero sem interromper a operação.


# Manual operacional ampliado — menus e procedimentos

Esta seção complementa a referência técnica acima e descreve o uso dos menus apresentados na interface atual da branch `develop`. A disponibilidade de cada leitura depende dos dados efetivamente recebidos pelo conector.

## Menu Visão geral

Use o painel inicial para consultar o resumo dos equipamentos recebidos do Zabbix. Pesquise por nome, host ou IP e confira grupo, endereço e estado cadastral. Se não houver relatório recente, investigue o conector em Integrações; ausência de dados não confirma indisponibilidade.

## Menu POPs e equipamentos

1. Confirme que o host foi recebido pelo conector.
2. Cadastre ou selecione o POP/site correto.
3. Associe os equipamentos ativos ao local correto.
4. Confira fabricante, modelo, IP de gerência e interfaces disponíveis.
5. Abra o equipamento para consultar interfaces e histórico, quando enviados.

O cadastro no SL Monitor não altera o Zabbix. Estado sem confirmação não deve ser interpretado como equipamento desligado.

## Menu Fibras e enlaces

Consulte e mantenha os enlaces cadastrados, conferindo as duas pontas, meio, capacidade, proteção e estado. Mantenha códigos únicos. O enlace lógico/físico cadastrado e a linha desenhada no mapa são registros distintos; relacione-os quando o fluxo oferecer essa associação.

## Menu Backbone P2P

Selecione um enlace na tabela para abrir os detalhes das duas pontas. O painel pode apresentar equipamentos, itens ópticos e gráficos das amostras históricas armazenadas. Se não houver amostras, o gráfico não deve ser interpretado como tráfego zero. Uma sequência lógica de PEs não comprova a continuidade física do cabo.

## Menu Mapa da rede

- Pontos: escolha POP, DIO, CEO, SUB ou equipamento MPLS, clique no local e preencha código/nome.
- Linhas: escolha cabo ou PTP, marque os vértices, clique em Concluir traçado e preencha os dados técnicos.
- Gerar código: sugere um identificador disponível; confira o padrão antes de salvar.
- Editar: use a janela do marcador ou o inventário para corrigir os campos permitidos.
- Rompimento: clique sobre o cabo e registre o rompimento no ponto selecionado, com descrição e fibras afetadas quando conhecidas.
- Remover fibra: exclui o ativo de cabo do inventário geográfico. Não é a forma de registrar rompimento.

A geometria do mapa não cria automaticamente inventário físico, fusões ou monitoramento.

## Engenharia de Rede

O módulo reúne desenho/cadastro no mapa, cadastro técnico de backbone, rotas MPLS/Zabbix, plano de fusão e inventário físico. Use cada área para a finalidade correspondente e confira a persistência após salvar.

### Cabos e fibras

Registre código, nome, quantidade real de fibras, origem/destino, estado, comprimento e observações. Associe o traçado geográfico ao cadastro físico quando aplicável. Não use uma quantidade padrão sem conferir o projeto ou a identificação em campo.

### DIOs e conexões

O DIO é passivo e não fornece telemetria. Registre DIO, porta, ID da conexão, cabo/fibra e equipamento/porta ativa correspondente, somente quando a relação física for conhecida. Exemplo de ID ilustrativo: `DIO-SP1-01-P001`.

### Caixas CEO e SUB

Cadastre tipo, código, nome, capacidade e localização. A caixa usada no plano de fusão deve corresponder à caixa física correta. Não altere a classificação para contornar um problema de associação.

### Plano de fusão por cores

1. Selecione a CEO correta.
2. Defina fibras e bandejas conforme a capacidade real.
3. Para cada posição, informe cabo/fibra de entrada e saída, cor, bandeja, posição, estado e observação.
4. Salve e reabra o plano para validar persistência.

A cor identifica a fibra; não identifica automaticamente o SFP. Para documentar o caminho óptico, associe explicitamente equipamento/porta/SFP de origem, cabo/fibra, fusões intermediárias, DIO/porta e equipamento/porta/SFP de destino.

### Enlaces SFP e monitoramento RX

Cadastre as duas pontas ativas e confirme equipamento, porta física, identificação do módulo, tipo de fibra e comprimento de onda conforme etiqueta/ficha técnica. Depois associe o item RX correto do snapshot Zabbix. A validação exige item recebido, direção RX/Receive e unidade dBm. O vínculo de telemetria não cria por si só a conexão física. Sem leitura válida, mostrar Sem dados/Não coletado.

### Topologia e conexões físicas

Use Registrar conexão física para documentar as duas pontas, portas e cabo/fibra. Use Traçar caminho para visualizar a sequência efetivamente cadastrada. Trechos ausentes não devem ser presumidos. Remover um vínculo não é o mesmo que excluir o cabo ou equipamento.

## Menu Importar KML / KMZ

1. Selecione arquivo .kml ou .kmz.
2. Escolha a quantidade padrão de fibras para linhas importadas.
3. Clique Importar para o inventário.
4. Confira pontos, linhas, pastas, classificações e metadados preservados.
5. Revise a classificação e quantidade antes de considerar os dados validados.

Pontos são importados como POPs e linhas como cabos/traçados planejados. A importação não cria enlaces lógicos automaticamente. A ferramenta de referência que usa somente linhas como base visual é temporária e diferente da importação para inventário.

Remover importações KMZ remove os ativos e arquivos criados pelo importador, preservando outros registros. A operação pode ser bloqueada se houver conexões físicas ligadas aos ativos importados. Não use essa ação para apagar desenhos manuais.

## Menu Integrações — Zabbix

A tela apresenta estado, modo, versão e mensagem da integração. O conector local consulta o Zabbix e envia snapshots à API do SL Monitor. A integração é somente leitura. Se estiver aguardando, verifique instalação/configuração do conector, conectividade com o Zabbix e horário do último relatório.

Para telemetria óptica, associe o item RX correto, valide a direção RX/Receive e a unidade dBm. Não exponha a API do Zabbix diretamente na internet.

## Menu Alarmes e eventos

Na versão documentada, a tela informa que o módulo ainda está em desenvolvimento. Não usar como central operacional de alarmes até que a integração de alarmes e histórico esteja implementada e validada.

## Solução de problemas rápida

| Sintoma | Verificação |
|---|---|
| Equipamento não aparece | Último relatório do conector, host no Zabbix e filtros |
| Sem interfaces/histórico | Dados efetivamente enviados pelo conector |
| Elemento não aparece no mapa | Salvamento, camada visível e filtros |
| Plano de fusão não abre | Classificação CEO e registro de caixa correspondente |
| SFP sem potência | Item RX no snapshot, direção, unidade dBm e vínculo salvo |
| KMZ falha | Extensão, arquivo íntegro, KML interno e geometrias válidas |
| Desenho interrompido | Concluir ou cancelar o modo de desenho antes de trocar de ferramenta |

## Regras de operação

- Fazer mudanças primeiro em `develop`; produção `main` somente após revisão e autorização.
- Não inserir segredos no código ou na documentação.
- Não inventar potência, status, conexões ou rotas.
- Conferir vínculos antes de excluir qualquer ativo.
- Após salvar, atualizar/reabrir a tela e conferir a persistência.
- Atualizar esta Manual sempre que menus, campos, APIs ou fluxos mudarem.


## Atualização — Plano de fusão com distribuição individual (07/12/2026)

A interface do plano de fusão na branch `develop` recebeu campos para documentar derivações do cabo principal para cabos de saída independentes.

### Cadastro dos cabos de saída

- Cada grupo de saída recebe nome e código próprios.
- O operador informa a primeira fibra do cabo de entrada, a primeira fibra do cabo de saída e a quantidade de fibras do grupo.
- A interface valida se a faixa de entrada cabe na capacidade configurada do cabo principal.
- A interface valida se a faixa de saída cabe no limite de 12 fibras por cabo de saída neste fluxo.
- A interface impede sobreposição de faixas de fibras de entrada entre grupos cadastrados.
- A lista de grupos pode ser revisada e removida antes de salvar o plano.
- A ação **Preparar entrada de 72 fibras** amplia o plano para 72 posições, sem criar fusões automaticamente.

### Preenchimento fibra por fibra

Para cada fibra do cabo principal, o operador pode preencher:
1. Cabo de entrada e número da fibra de entrada.
2. Cabo de saída escolhido entre os grupos cadastrados, ou deixar sem atribuição para reserva/disponível.
3. Número da fibra de saída, de 1 a 12.
4. Estado da fibra, ID da fusão, observação e campos de medição disponíveis na tela.

Antes de salvar, a interface verifica se há destino repetido no mesmo cabo de saída e se toda fibra atribuída a um cabo possui número de saída válido. O plano é enviado ao endpoint existente `POST /api/v1/network/engineering/fiber/ceo-plans`, no objeto `data`, junto com os demais campos do plano.

**Importante — limite da implementação documentada:** o cadastro de grupos e o preenchimento individual são campos de documentação do plano. A inclusão de um grupo não preenche automaticamente as 12 fusões correspondentes; o operador ainda deve informar as fusões fibra por fibra. A interface não comprova, por si só, continuidade física ou medição óptica.

### Exemplo de uso

Cabo principal de 72 FO e três saídas de 12 FO:
- FO 01 da entrada → Cabo Norte, FO 01.
- FO 02 da entrada → Cabo Sul, FO 02.
- FO 03 da entrada → Cabo Leste, FO 01.

As demais fibras podem permanecer sem destino ou ser atribuídas individualmente conforme o projeto real. O exemplo não é uma regra automática de distribuição.

### Estado de publicação

- **Implementado no código:** commit `deca04f116011291da44cf66840aba146f185ef5` na branch `develop`.
- **Deploy DEV:** em compilação na última verificação; ainda não confirmado como concluído.
- **Teste funcional e persistência após reabrir:** pendentes.
- **Produção:** não alterada; `main` permanece fora deste trabalho.

### Histórico de alterações — complemento

| Data | Commit | Alteração |
|---|---|---|
| 07/12/2026 | `4d2192e44354f10f0ecf3e1e47b2d8daa1866f0f` | Incluídos grupos de cabos de saída no plano de fusão, com nome, código e faixas de fibras. |
| 07/12/2026 | `deca04f116011291da44cf66840aba146f185ef5` | Incluído preenchimento individual de fibras, seleção do cabo de saída, número da fibra de destino e validação de faixas/destinos duplicados. |


## Política de versionamento

A partir da versão 1.0.1, toda atualização funcional do SL Monitor deve:
- Incrementar a versão do frontend em `frontend/package.json` seguindo versionamento semântico.
- Atualizar a identificação de versão exibida no rodapé da aplicação, incluindo data.
- Atualizar esta Manual e o histórico de alterações com resumo do que mudou.
- Validar build e deploy no ambiente `develop` antes de considerar a atualização entregue.
- Manter `main`/produção sem alterações até autorização explícita.

Correções compatíveis e pequenas melhorias incrementam o PATCH (ex.: 1.0.1 → 1.0.2); novas funcionalidades compatíveis incrementam MINOR (ex.: 1.0.1 → 1.1.0); mudanças incompatíveis incrementam MAJOR (ex.: 1.0.1 → 2.0.0).


## Versão 1.0.2 — 07/12/2026
- Reorganizada a tela de distribuição de cabos de saída por grupos.
- Formulário dividido em identificação da derivação, faixas de fibras e lista de grupos cadastrados.
- Melhorada a leitura das faixas de entrada e saída e das ações de remoção.
- Mantida a regra de não criar fusões automaticamente.


## Versão 1.0.3 — 07/12/2026
- Navegação do módulo Documentação de Backbone reorganizada em menu vertical à esquerda.
- Atalhos permanecem acessíveis em coluna no desktop e se reorganizam em faixa horizontal em telas menores.


## Versão 1.0.4 — 07/12/2026
- Menu lateral reordenado em sequência recomendada de implantação: importar KMZ, cadastrar elementos, rotas backbone, DIOs, cabos e fibras, caixas e fusões, plano de fusão, enlaces ópticos e inventário.
- Adicionados números de etapa e orientação para seguir a ordem de configuração.


## Versão 1.0.5 — 07/12/2026
- Corrigido o layout do menu lateral de engenharia para reservar espaço horizontal para os formulários e a área de trabalho, evitando sobreposição dos campos.
- Em telas menores, o conteúdo volta a ocupar toda a largura disponível.


## Versão 1.0.6 — 07/12/2026
- Menu principal lateral fixo durante a navegação no desktop.
- Rolagem vertical independente no conteúdo principal e, quando necessário, dentro do próprio menu.
- Mantida a navegação móvel e excluída a tela de mapa em tela cheia desse comportamento global.


## Versão 1.0.7 — 07/12/2026
- Menu de implantação ganhou grupos expansíveis com indicador +, permitindo abrir submenus sem ocupar espaço até serem necessários.
- Subitens direcionam para as seções existentes de importação, cadastro, rotas, DIOs, cabos, topologia, caixas, fusões, planos, enlaces e inventário.


## Versão 1.0.8 — 07/12/2026
- Adicionadas dicas contextuais ao passar o mouse nos grupos e subitens do menu de engenharia, explicando a finalidade de cada opção e a ação esperada.


## Versão 1.0.9 — 07/12/2026
- A inclusão de derivação agora exige todos os cinco campos preenchidos.
- Campos vazios ou inválidos ficam destacados em vermelho, o foco vai para o primeiro campo pendente e uma mensagem explica como corrigir.
- Valores vazios não são mais convertidos silenciosamente para números padrão.


## Versão 1.1.0 — 07/12/2026
- Ao adicionar uma derivação, a confirmação informa nome, código, faixas de entrada e saída e quantidade de fibras; esclarece que ainda é necessário salvar o plano.
- Ao salvar o plano, a mensagem confirma explicitamente que foi aplicado e gravado no banco, com resumo de derivações e fusões identificadas.


## Versão 1.1.1 — 07/12/2026
- Backbone P2P: operações de edição e remoção de enlaces com confirmação.
- Engenharia FTTx / PTP: edição e remoção de documentação técnica PTP e Backbone, com carregamento dos dados no formulário.
- Exclusões restritas aos registros selecionados; operações protegidas contra remoção de documentos de inventário e rotas MPLS.


## Manual — sequência de cadastro da rede — 07/12/2026
- Incluído guia operacional em etapas: POPs/equipamentos, percurso e cabos, caixas CEO/SUB, DIOs, plano de fusão, enlaces SFP e topologia física.
- Adicionado exemplo de caminho óptico ponta a ponta e alerta para não presumir fusões ou conexões não confirmadas.
- Atualizada a Manual exibida no frontend e o documento docs/WIKI.md.


# Tutorial prático — cadastrar um backbone do zero

Este roteiro é um procedimento operacional de exemplo para documentar um caminho óptico entre dois POPs. Use sempre os dados confirmados no projeto e em campo; os nomes e números abaixo são ilustrativos.

## Antes de começar
Reúna o KMZ/projeto, identificação dos POPs e equipamentos, códigos e capacidades dos cabos, percurso, localização e tipo das caixas, DIOs/portas, plano de fusão e identificação dos módulos SFP. A documentação de fibra deve registrar o caminho de cada fibra, as interconexões e os resultados de teste disponíveis; isso facilita manutenção e localização de falhas. Referência técnica: [FOA — Fiber Optic Installation](https://thefoa.org/tech/ref/OSP/install.html).

## Procedimento passo a passo

1. **Preparar o mapa.** Abra Mapa da rede ou Engenharia de Rede. Se necessário, carregue o KMZ somente como referência visual de linhas. A camada de referência não cria ativos no inventário.
2. **Cadastrar os POPs.** Crie ou confirme POP de origem e destino, com códigos únicos, nomes padronizados e posições corretas.
3. **Cadastrar equipamentos.** Associe roteadores/switches aos POPs. Confira host, IP de gerência e interfaces recebidas do Zabbix. O cadastro não altera a configuração dos equipamentos.
4. **Cadastrar cabos.** Em Cabos e fibras, informe código, capacidade real, origem, destino, comprimento e estado. Desenhe ou associe o traçado correto. Documente trechos separados quando houver caixas intermediárias.
5. **Cadastrar caixas CEO/SUB.** Registre cada caixa na localização correta, com tipo, código e capacidade. Use CEO para o ponto de emenda e SUB para a caixa subterrânea conforme o inventário.
6. **Cadastrar DIOs e portas.** Registre o DIO, rack/posição, portas e conectores. Associe cabo/fibra a cada porta somente quando a terminação estiver confirmada.
7. **Registrar fusões.** Abra o plano da CEO correta, configure capacidade e bandejas e registre cada fusão individualmente, com fibra de entrada e fibra de saída. Confira a identificação por cores e números. Grupos de saída não criam fusões automaticamente.
8. **Cadastrar enlaces SFP.** Informe equipamento, interface/porta e módulo nas duas pontas. Confirme tipo de fibra e comprimento de onda na etiqueta ou ficha técnica.
9. **Associar RX do Zabbix.** Selecione somente o item que representa RX/Receive da porta correta e cuja unidade esteja validada em dBm. Sem item válido, mantenha Sem dados/Não coletado.
10. **Conferir a topologia.** Registre as conexões físicas conhecidas e use Traçar caminho. Compare o caminho exibido com o projeto e o levantamento de campo. Corrija divergências antes de finalizar.

## Checklist de conclusão

- [ ] POPs de origem e destino conferidos.
- [ ] Equipamentos associados aos POPs corretos.
- [ ] Cabos com capacidade real, códigos e percurso revisados.
- [ ] Caixas CEO/SUB cadastradas e classificadas corretamente.
- [ ] DIOs, portas e terminações conferidos.
- [ ] Fusões registradas fibra por fibra.
- [ ] SFPs identificados nas duas pontas.
- [ ] Item RX validado em dBm ou marcado como não coletado.
- [ ] Caminho físico conferido com a documentação de campo.

## Exemplo ilustrativo

`POP A → equipamento A/porta 1 → DIO A/porta 1 → cabo FO-001/fibra 01 → CEO-001 (fusão 01↔01) → cabo FO-002/fibra 01 → DIO B/porta 1 → equipamento B/porta 1 → POP B`.

Substitua códigos e numerações pelos dados reais. Se uma informação não estiver confirmada, deixe-a pendente e registre uma observação. Um desenho, um grupo de saída ou um vínculo de monitoramento não comprovam isoladamente a continuidade física.



## Derivações de cabos e identificação das fibras

Na área **Distribuição de cabos de saída por grupos**, os campos indicam como uma faixa de fibras do cabo principal será numerada e direcionada para um cabo de saída. **FO** significa fibra óptica.

- **FO inicial no cabo principal:** número da primeira fibra que será retirada/associada no cabo principal. Exemplo: valor `13` com quantidade `12` representa a faixa FO 13 a FO 24 do cabo principal.
- **FO inicial no cabo de saída:** número usado para iniciar a numeração das fibras no cabo derivado. Exemplo: valor `1` significa que a primeira fibra desse grupo será identificada como FO 1 no cabo de saída.
- **Quantidade de fibras neste grupo:** número de fibras que pertencem à derivação. Exemplo: `12` indica um grupo de 12 fibras.
- **Nome da região / derivação:** identificação do destino ou trecho, como Norte, Sul ou Leste.
- **Código do cabo de saída:** identificação única do cabo físico derivado, conforme etiqueta/projeto.

### Exemplo: cabo principal de 72 FO dividido em três cabos de 12 FO

| Região | FO inicial no principal | FO inicial na saída | Quantidade | Faixa no principal | Faixa na saída |
|---|---:|---:|---:|---|---|
| Norte | 1 | 1 | 12 | 1–12 | 1–12 |
| Sul | 13 | 1 | 12 | 13–24 | 1–12 |
| Leste | 25 | 1 | 12 | 25–36 | 1–12 |

Neste exemplo, Norte utiliza as fibras 1 a 12 do cabo principal; Sul utiliza 13 a 24; Leste utiliza 25 a 36. Em cada cabo de saída, a numeração começa em FO 1. As fibras restantes do cabo principal não estão destinadas por esse exemplo.

**Atenção:** esses campos documentam a distribuição/numeração planejada. Adicionar uma derivação não cria fusões automaticamente e não comprova a continuidade física. Registre cada fusão individualmente, fibra por fibra, conforme o plano executado e confirmado em campo. Não suponha que a fibra de entrada e a de saída tenham a mesma numeração.


## Tutorial operacional — por onde começar

Acesse no SL Monitor: **Wiki → Tutorial passo a passo — montar o projeto da rede**. O tutorial orienta a implantação em 12 etapas, do planejamento do trecho-piloto até a validação física e o monitoramento RX. A recomendação é concluir primeiro um trecho entre dois POPs, conferindo cada registro antes de ampliar a documentação.


## Versão 1.5.4 — configuração contextual de CEO (12/12/2026)

- Ao clicar em **Configurar fibras e fusões** no marcador CEO/SUB reconhecido como caixa, o plano de fusão abre em uma sobreposição central sobre o mapa.
- A configuração mantém o mapa ao fundo, sem navegar para outra aba ou rolar a página até a seção inferior.
- A CEO selecionada é carregada diretamente no formulário; os controles existentes de capacidade, bandejas, derivações, fibras e fusões são reutilizados.
- O botão **Fechar** encerra a sobreposição e retorna à visualização anterior do mapa. O fechamento não descarta alterações não salvas; salve o plano antes de fechar.
- **Estado:** implementação em branch isolada para revisão. Build, testes funcionais e persistência ainda precisam ser executados; não publicada em DEV nem produção.

### Histórico de alterações — 12/12/2026
| Versão | Alteração | Validação |
|---|---|---|
| 1.5.4 | Abrir o plano de fusão da CEO como painel sobreposto ao mapa, com fechamento contextual. | Pendente de build e teste funcional. |


## Versão 1.5.5 — estabilidade da configuração CEO sobre o mapa (12/12/2026)

- Enquanto a janela **Configurar fibras e fusões** estiver aberta, o redesenho automático dos marcadores e traçados do mapa fica suspenso.
- A atualização periódica de estado óptico continua recebendo dados, mas não pode reconstruir os overlays e fechar/interromper a configuração aberta.
- O evento de mapa ocioso (idle) também respeita a janela de configuração aberta.
- Ao fechar a janela, o mapa volta a permitir a atualização normal dos elementos.
- A referência é controlada imediatamente por ref para evitar corrida entre o clique de abertura/fechamento e eventos do mapa.
- **Estado:** correção em branch isolada; testes automatizados e funcionais pendentes. Não publicada em DEV ou produção.
