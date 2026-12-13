## Atualização 1.5.3 — editor inicial de caixas SL FTTx
A aba SL FTTx possui a seção **Editor de caixas**, que permite selecionar CTOs e CEOs existentes, documentar bandejas de 12/24/36/48 posições, informar fibra de entrada e saída em cada posição, registrar estado declarado e cadastrar splitters com razão e identificação de portas. A estrutura é persistida como documento independente `FTTX_BOX_EDITOR`, associado ao ativo e separado dos planos CEO do Backbone. Não há criação automática de fusões operacionais, ativação de portas, cálculo de potência ou confirmação de continuidade física. A implementação é experimental e restrita à branch `develop`.

# Manual Mestre do SL Monitor — Sem Limite Telecom

**Documento de referência do projeto**  
**Revisão:** 08/12/2026  
**Repositório:** `orisonildosilva-sketch/sl-monitor`  
**Branch de desenvolvimento:** `develop`  
**Versão funcional registrada no frontend:** `1.5.3`  
**Ambiente de validação:** Railway `development`

> Este manual consolida as decisões e os detalhes técnicos confirmados no código e nas configurações do repositório. Ele não substitui os segredos guardados no Railway nem o arquivo de configuração privado do computador que executa o conector. Não armazenar senhas, tokens ou chaves neste documento.

---

## Atualização 1.2.9 — visual genérico de equipamentos de rack
A vista frontal dos equipamentos utiliza uma única ilustração genérica, sem marca ou referência a um fabricante/modelo. Identificação, posicionamento no rack, rótulos de portas, portas PON configuradas e conexões permanecem associados aos registros cadastrados. A alteração é somente visual e foi direcionada à branch `develop`.

## Atualização 1.2.10 — correção da ilustração genérica
O desenho genérico dos equipamentos é renderizado como SVG inline no componente de rack, sem depender de arquivo externo. Isso evita falhas de caminho/carregamento da imagem. Os registros de equipamentos, portas e conexões permanecem preservados.

## Atualização 1.2.11 — identificação visual do rack
A ilustração não exibe mais os termos “Equipamento” ou “Genérico”. O cartão apresenta a identificação real cadastrada, mantendo o desenho e os registros de portas e conexões.

## Atualização 1.2.12 — compactação visual do rack
A ilustração genérica foi reduzida e a moldura dos cartões ficou mais fina, com menor espaçamento interno. Os dados funcionais dos equipamentos permanecem inalterados.

## Atualização 1.2.13 — ilustração neutra do rack
O módulo ilustrado foi alargado e não apresenta LEDs, indicadores nem portas/conectores. Os controles de cadastro e seleção das portas reais permanecem funcionais e separados da ilustração.

## Atualização 1.2.14 — padrão visual aprovado do rack
Os cartões de equipamentos usam o desenho azul uniforme aprovado pelo usuário, com corpo comprido, fixações laterais discretas e sem LEDs ou portas ilustradas. Nome e dados permanecem acima do desenho; os controles e vínculos funcionais de portas/conexões continuam separados.

## Atualização 1.2.16 — ajuste de encaixe no rack
Os equipamentos ocupam visualmente toda a largura frontal e a altura U cadastrada, com sobreposição correta das linhas de unidades adjacentes. A imagem não cria portas, slots nem conexões.

## Atualização 1.2.15 — equipamentos ilustrados dentro do rack
A vista frontal mostra a imagem do equipamento na faixa correspondente à altura U cadastrada. São usadas imagens de referência por modelo quando identificáveis; na ausência de referência confiável, permanece um módulo neutro. Imagens não definem topologia, portas, slots ou cabos. As conexões e os controles de inventário permanecem vinculados aos registros existentes.

## 1. Regras fundamentais do projeto

1. Desenvolver e testar primeiro na branch `develop`.
2. A branch `main` representa produção. Não publicar nela nem alterar o banco de produção sem autorização explícita.
3. DEV e PROD devem manter bancos, URLs, credenciais e chaves separados.
4. O conector consulta o Zabbix em modo somente leitura.
5. O Zabbix não deve ser exposto diretamente à internet para receber chamadas da aplicação. O conector local inicia a comunicação de saída HTTPS/TLS para o Railway.
6. Não inventar dados de rede, rotas físicas, portas, fusões, leituras ópticas ou valores de telemetria. Quando não houver dado confirmado, indicar “Não informado”, “Sem dados” ou “Não coletado”.
7. Toda alteração funcional deve atualizar o código, o CHANGELOG e a documentação correspondente.
8. Registrar separadamente: implementado, validado, implantado em DEV e publicado em produção. Um commit não significa que o deploy terminou.

## 2. Visão geral da arquitetura

O SL Monitor é uma aplicação web para inventário, documentação e monitoramento da infraestrutura de backbone da Sem Limite Telecom.

```text
Equipamentos de rede
        |
        v
   Zabbix 4.4.10
        ^
        | JSON-RPC de leitura pela rede privada
        |
SL Monitor Connector (Windows local)
        |
        | HTTPS de saída + chave compartilhada
        v
API SL Monitor (FastAPI / Railway)
        |
        v
PostgreSQL 16 + PostGIS
        ^
        |
Frontend SL Monitor (React / Vite / Railway)
```

### Componentes

| Componente | Tecnologia | Responsabilidade |
|---|---|---|
| Frontend | React + Vite + JavaScript | Telas, mapa, inventário, documentação e visualização |
| Backend | Python + FastAPI | API, regras de negócio, autenticação do conector e integração |
| Banco | PostgreSQL 16 + PostGIS 3.x | Inventário, documentos, geometrias, eventos e histórico |
| Conector local | C# / .NET 8 Worker | Consultar Zabbix e enviar snapshots para a API |
| Monitoramento | Zabbix 4.4.10 | Fonte de hosts, interfaces e itens monitorados |
| Repositório/CI | GitHub | Código, histórico e validações automatizadas |
| Hospedagem | Railway | Frontend, backend e PostgreSQL nos ambientes configurados |

## 3. Repositório e fluxo de desenvolvimento

- Repositório: https://github.com/orisonildosilva-sketch/sl-monitor
- Branch DEV: https://github.com/orisonildosilva-sketch/sl-monitor/tree/develop
- Histórico: [CHANGELOG.md](../CHANGELOG.md)
- Manual técnico existente: [WIKI.md](WIKI.md)

### Pastas principais

| Caminho | Conteúdo |
|---|---|
| `frontend/` | Aplicação React, mapa, telas, PWA e estilos |
| `backend/app/` | API FastAPI, integração, banco e regras de rede |
| `connector/` | Agente Windows, configuração de exemplo e instalador |
| `database/migrations/` | Migrações SQL versionadas |
| `docs/` | Arquitetura, operação, guias e histórico técnico |
| `.github/workflows/` | CI, verificações e build do instalador Windows |

### Fluxo correto de mudança

1. Alterar somente `develop`.
2. Conferir o diff e executar as verificações aplicáveis.
3. Aguardar GitHub Actions e Railway terminarem.
4. Conferir o estado do frontend, backend e banco.
5. Testar a funcionalidade na URL DEV.
6. Atualizar CHANGELOG e documentação.
7. Somente com autorização, revisar e promover para `main`.

## 4. Railway — ambiente DEV

**Projeto Railway:** `cc9d4ae1-9e8c-44b3-b8a3-adbcb8bfc9e9`  
**Ambiente:** `development`  
**ID do ambiente:** `d93192a7-8f8c-426d-872a-1b47225fee39`

| Serviço | Nome no Railway | ID |
|---|---|---|
| Frontend | `sl-monitor-frontend` | `e057a478-93f5-4c45-aa9d-571c05f2f2e3` |
| Backend/API | `sl-monitor` | `efedc5f8-bb45-4a9e-9416-123733a0750f` |
| Banco | `Postgres` | `f8f36157-79ee-4768-9e58-ca49e33d1e08` |

### Endereços DEV

- Aplicação: https://sl-monitor-frontend-development.up.railway.app/
- API: https://sl-monitor-development.up.railway.app/
- Verificação de saúde da API: https://sl-monitor-development.up.railway.app/health
- Documentação OpenAPI/FastAPI: https://sl-monitor-development.up.railway.app/docs

### Situação observada em 08/12/2026

Na última consulta ao Railway, frontend, backend e PostgreSQL estavam com estado **Online** e implantação ativa com status **SUCCESS**. O histórico do frontend também mostrava falhas de tentativas anteriores; isso não alterava o estado Online da implantação ativa observada. Sempre consultar o painel/status antes de afirmar que uma nova alteração está publicada.

**Importante:** os IDs acima são identificadores do ambiente DEV. Não usar esses IDs para fazer alterações em produção.

## 5. Banco de dados

- Tecnologia: PostgreSQL 16.
- Extensão geográfica: PostGIS 3.x.
- Driver Python: `psycopg[binary]`.
- Variável de conexão no backend: `DATABASE_URL`.
- O backend aplica o schema de rede no início da aplicação por meio de `apply_network_schema()`, quando `DATABASE_URL` está configurada.
- Migrações SQL ficam em `database/migrations/`.

### Entidades principais documentadas

- `sites`: POPs, datacenters e sites.
- `network_devices`: roteadores, switches, OLTs e outros equipamentos.
- `device_ports`: portas e interfaces.
- `backbone_rings`: anéis de backbone.
- `backbone_links`: enlaces entre sites/equipamentos.
- `fiber_cables` e `fiber_strands`: cabos e fibras.
- `topology_neighbors`: vizinhança descoberta.
- `monitoring_samples`: amostras numéricas recebidas.
- `network_events`: eventos e alarmes.
- `network_map_assets`: elementos geográficos do mapa.
- `network_engineering_documents`: documentos de engenharia e documentação de rack.
- `connector_state`: último snapshot/heartbeat recebido do conector.

A documentação de rack, no código atual, é armazenada como documento do tipo `GENERAL`, com `data.kind = RACK_DOCUMENTATION`; os campos do rack, equipamentos e conexões ficam no JSONB `data`. Não confundir esse módulo com as tabelas normalizadas de equipamentos monitorados (`network_devices` / `device_ports`).

### Cuidados com dados

- Fazer backup antes de alterações estruturais.
- Testar migrações em DEV primeiro.
- Não apagar documentos, conexões ou dados de produção durante testes.
- Não guardar credenciais em SQL, arquivos versionados ou capturas de tela.

## 6. Zabbix e SL Monitor Connector

### Zabbix

- Versão de referência configurada: **4.4.10**.
- Endpoint JSON-RPC: `/zabbix/api_jsonrpc.php`, acessível pelo computador do conector na rede privada.
- Usuário de integração documentado no exemplo: `sl-monitor-api`.
- A autenticação usada para Zabbix 4.4 é `user.login`; não presumir compatibilidade com API tokens de versões mais novas.
- Permissões recomendadas: leitura apenas dos grupos e hosts necessários.
- O conector consulta `apiinfo.version`, `user.login`, `host.get` e `item.get`.
- Hosts são consultados com identificadores, nome, status, descrição, interfaces e grupos.
- Itens são consultados com identificadores, host, interface, nome, chave, último valor, unidade, horário e tipo de valor.
- O código limita o relatório a 5.000 hosts e 20.000 itens na API.

### SL Monitor Connector — computador local

**Nome do serviço Windows:** `SLMonitorConnector`  
**Nome exibido:** `SL Monitor Connector`  
**Tecnologia:** C# / .NET 8 Worker Service  
**Sistema-alvo:** Windows 10/11 de 64 bits  
**Versão do agente informada no payload do código:** `0.2.0`  
**Computador:** precisa permanecer ligado e com acesso à rede do Zabbix e à internet para enviar os relatórios ao Railway.

**Caminho de configuração confirmado no computador:**

`C:\Program Files\Sem Limite\SL Monitor Connector\appsettings.json`

O arquivo versionado `connector/config/appsettings.example.json` é apenas um modelo. O arquivo real `appsettings.json` contém os valores locais e secretos e não deve ser enviado ao GitHub nem compartilhado em capturas de tela.

### Parâmetros de configuração

| Chave | Finalidade |
|---|---|
| `SLMONITOR_API` | URL base da API do SL Monitor no ambiente correspondente |
| `CONNECTOR_KEY` | Chave compartilhada que autentica o conector perante a API |
| `ZABBIX_URL` | URL JSON-RPC do Zabbix acessível na rede local |
| `ZABBIX_USERNAME` | Usuário de leitura do Zabbix |
| `ZABBIX_PASSWORD` | Senha local desse usuário |
| `POLL_INTERVAL_SECONDS` | Intervalo de sincronização; configuração atual de referência: 60 segundos |

A chave `CONNECTOR_KEY` do computador deve corresponder ao segredo `CONNECTOR_SHARED_SECRET` configurado no backend Railway DEV. Nunca colocar o valor dessas chaves neste manual.

### Endpoint de comunicação

- Método: `POST`
- Caminho: `/api/v1/connector/report`
- Cabeçalho de autenticação: `X-Connector-Key`
- URL base DEV: `https://sl-monitor-development.up.railway.app`
- Resposta confirmada no teste anterior: HTTP `200 OK`.
- Intervalo esperado: aproximadamente 60 segundos.

O backend valida a chave compartilhada, registra a hora de recebimento, mantém o snapshot atual e tenta persistir o estado no PostgreSQL. A API não deve aceitar relatórios sem autenticação.

### Instalação e build do agente

- Projeto .NET: `connector/src/SLMonitor.Connector.csproj`.
- Runtime alvo: `net8.0-windows`.
- Publicação: `win-x64`, self-contained, single-file.
- Instalador: Inno Setup, script `connector/installer/SLMonitor.Connector.iss`.
- Nome de saída previsto: `SL-Monitor-Connector-Setup.exe`.
- Workflow GitHub Actions: `.github/workflows/connector-windows.yml`.
- Artefato Actions: `SL-Monitor-Connector-Windows-x64`.

**Atenção à versão:** o código envia `agent_version = 0.2.0`, enquanto o script Inno Setup atualmente informa `AppVersion=0.1.0`. Alinhar esses dois números numa próxima atualização do instalador; não assumir que são a mesma versão.

### Comandos úteis no Windows

Executar Prompt de Comando como administrador quando a ação exigir privilégio:

```bat
sc query SLMonitorConnector
sc stop SLMonitorConnector
sc start SLMonitorConnector
```

- `sc query`: consultar o estado do serviço.
- `sc stop`: parar o serviço antes de uma manutenção.
- `sc start`: iniciar novamente após corrigir a configuração.

Se o serviço não iniciar, verificar o arquivo `appsettings.json`, conectividade até o Zabbix, conectividade HTTPS até o Railway e permissões da conta do serviço. Não copiar a senha ou a chave para logs.

## 7. O que o conector entrega hoje e limites atuais

O código do conector atualmente envia:
- Versão do agente e versão do Zabbix.
- Lista de hosts.
- Interfaces e grupos de hosts.
- Itens monitorados e seus últimos valores/unidades/horários.

O backend pode:
- Exibir status e horário da última comunicação.
- Listar hosts e candidatos de itens ópticos.
- Importar hosts selecionados para o inventário.
- Persistir snapshot/heartbeat e amostras numéricas associadas a equipamentos que já tenham vínculo pelo Zabbix Host ID.

**Limites que não devem ser confundidos com recursos concluídos:**
- O envio de itens pelo conector não significa que todos os itens já estejam mapeados a portas físicas.
- TX/RX óptico só deve aparecer quando houver item real no Zabbix, unidade correta e vínculo validado à interface física.
- Descoberta LLDP/SNMP completa e aprovação de topologia lógica ainda são etapas de evolução; não tratar vizinhança descoberta como rota física confirmada.
- A ausência de leitura não significa recuperação de alarme.
- Não estimar dBm, tráfego, disponibilidade ou estado de enlace.

## 8. Módulos e funcionalidades do SL Monitor

### 8.1 Backbone e inventário de rede

Escopo de backbone:
- POPs/datacenters e sites.
- Equipamentos de rede e seus endereços de gerenciamento.
- Portas, interfaces e vínculos com Zabbix.
- Anéis, enlaces, capacidade e redundância.
- Cabos e fibras ópticas.
- CEO (caixa de emenda), SUB (caixa subterrânea), DIO e terminações.
- Mapa e documentação de rotas reais.

Regras:
- Não cadastrar CTOs ou fluxo de assinantes FTTH como parte do escopo de backbone.
- Não desenhar linha reta presumida entre POPs.
- Separar descoberta lógica LLDP/SNMP de infraestrutura física validada.
- Capacidades de cabo devem refletir o cabo instalado e os padrões habilitados na tela correspondente.

### 8.2 Engenharia de rede / mapa

Arquivos principais:
- `frontend/src/NetworkEngineering.jsx`
- `frontend/src/mapProviders.js`
- `frontend/src/googleMapsLoader.js`
- `backend/app/network_engineering.py`

Elementos documentados:
- POP/datacenter, equipamento MPLS, DIO, CEO, SUB, cabo de fibra, enlace PTP e outros.
- Geometrias de ponto e linha.
- Importação de KML/KMZ para referência, desenho e edição de rotas.
- Camadas e filtros com painel recolhível.
- Controles de mapa: ruas, satélite, relevo e Street View, conforme o provedor e as APIs disponíveis.
- Ferramentas de seleção, desenho, medição e cadastro.

Cuidados:
- Chave, faturamento, restrições e permissões das APIs de mapas devem ser conferidos no provedor.
- Se o Google Maps ou Street View não carregar, verificar chave/API habilitada, faturamento, domínio autorizado, conexão e suporte do navegador/PWA.
- O mapa alternativo usa bibliotecas/tiles externos; disponibilidade e termos dos provedores também devem ser respeitados.

### 8.3 Documentação de Racks

### Modelos específicos adicionados ao catálogo
- Huawei SmartAX MA5800-X7.
- Cisco ASR 1002-X.
- MikroTik CCR2116-12G-4S+.
- OLT FiberHome e ZTE ZXA10 C350/C320 permanecem no escopo aprovado da biblioteca.

Os perfis específicos são referências de cadastro, não desenhos técnicos certificados. Confirmar part number, revisão e módulos instalados antes de validar portas, slots, fontes, ventilação, dimensões ou vista traseira.



Arquivo principal: `frontend/src/RackDocumentation.jsx`  
Catálogo de famílias: `frontend/src/rackEquipmentCatalog.js`  
API: `/api/v1/network/engineering/racks`  
Persistência: `network_engineering_documents`, JSONB.

Recursos:
- Cadastro de POP/datacenter, identificação do rack, altura em U e posicionamento dos equipamentos.
- Famílias disponíveis: DIO, Huawei S6730, OLT Huawei/ZTE, Huawei NE20/NE40, MikroTik CCR, A10, servidor Dell, patch panel, conversor óptico e equipamento personalizado.
- Painel frontal esquemático por equipamento, com identificação, LEDs e ventilação ilustrativos.
- Cadastro manual dos rótulos físicos das portas; cada rótulo cadastrado aparece como controle clicável.
- Ao selecionar uma porta no painel, ela é preenchida como origem no formulário de ligação/patch cord; o usuário completa equipamento/porta de destino e demais dados.
- Ligações preservam etiqueta, interface de origem/destino, tipo de cabo, cor, tipo de fibra, status e observações.
- Novos campos são opcionais no JSON existente; documentos antigos continuam legíveis sem migração de banco.

**Limite técnico importante:** os perfis atuais são modelos visuais configuráveis, não réplicas certificadas de cada part number. O painel é esquemático; LEDs, ventilação e aparência são ilustrativos. Não são inferidos quantidade, posição ou tipo de portas, fontes, slots, dimensões nem layout traseiro. O operador deve cadastrar rótulos conforme a etiqueta/manual do hardware real. Para tornar um perfil fiel ao equipamento, é necessário informar fabricante, modelo completo e part number/revisão, além de validar a documentação técnica correspondente.

Tipos de interface existentes:
- SFP 100/1000 Mbps (FE/GE), SFP 1G, SFP+ 10G, SFP28 25G, XFP 10G.
- QSFP+ 40G, QSFP28 100G, QSFP-DD 400G.
- RJ45 10/100/1000 Mbps, RJ45 2.5G e RJ45 10G.
- DAC/AOC 10G, 40G e 100G; porta óptica PON; outro.

As portas e interfaces das duas pontas são cadastradas separadamente. Nunca presumir equivalência entre portas ou compatibilidade de transceptores. A identificação deve seguir o equipamento real.

### 8.4 Integração Zabbix na interface

Rotas relevantes no backend incluem:
- `GET /api/v1/integrations/zabbix/status`
- `GET /api/v1/integrations/zabbix/optical-items`
- `POST /api/v1/connector/report`
- Rotas de listagem/importação de hosts e equipamentos.

A integração inicial é somente leitura. O usuário escolhe explicitamente os hosts a importar. Um host importado é relacionado pelo `zabbix_hostid`; não criar vínculos com base apenas em nomes parecidos.

### 8.5 Aplicativo instalável (PWA)

O frontend possui preparação PWA:
- `frontend/public/manifest.webmanifest`
- `frontend/public/app-icon.svg`
- `frontend/public/sw.js`
- `frontend/public/offline.html`
- Registro do service worker em `frontend/src/main.jsx`.

Instalação DEV:
- iPhone: abrir a URL DEV no Safari → Compartilhar → Adicionar à Tela de Início.
- Android: abrir a URL DEV no Chrome → menu → Instalar aplicativo / Adicionar à tela inicial.

O cache é voltado à estrutura e aos arquivos estáticos; chamadas `/api/` não devem ser armazenadas em cache. A PWA não é o mesmo que aplicativo publicado na App Store ou Google Play. Publicação em lojas exige empacotamento nativo, contas, certificados e revisão.

## 9. Tecnologias e versões identificadas no repositório

| Área | Dependência/versão identificada |
|---|---|
| Frontend | React, React DOM, Vite (dependências declaradas como `latest` no package atual) |
| Ícones | `lucide-react ^0.468.0` |
| Backend | FastAPI `0.115.12` |
| Servidor ASGI | Uvicorn `0.34.2` |
| Pydantic Settings | `2.9.1` |
| HTTP Python | httpx `0.28.1` |
| PostgreSQL driver | psycopg binary `3.2.6` |
| .NET | .NET 8 |
| Serviço Windows | Microsoft.Extensions.Hosting.WindowsServices `8.0.1` |
| Instalador | Inno Setup |
| Banco | PostgreSQL 16 + PostGIS 3.x |

**Atenção:** o frontend usa dependências `latest` no `package.json`; isso pode alterar versões resolvidas em builds futuros. Para builds reprodutíveis, manter lockfile e avaliar fixar versões.

## 10. Variáveis de ambiente — nomes e finalidade

### Backend Railway

| Variável | Finalidade |
|---|---|
| `DATABASE_URL` | Conexão PostgreSQL |
| `FRONTEND_ORIGIN` | Origem permitida no CORS |
| `CONNECTOR_SHARED_SECRET` | Segredo para autenticar o conector |
| `ZABBIX_URL` | Acesso direto opcional; usar conector local como arquitetura preferencial |
| `ZABBIX_USERNAME` | Usuário de leitura |
| `ZABBIX_PASSWORD` | Senha de leitura |
| `ZABBIX_TIMEOUT` | Timeout do cliente direto Zabbix |
| `APP_ENV` | Identificação do ambiente |

### Frontend

| Variável | Finalidade |
|---|---|
| `VITE_API_URL` | URL base da API utilizada pelo frontend |

Os valores reais devem ser consultados no Railway ou no computador local com autorização. Este manual lista somente os nomes e suas finalidades.

## 11. Endpoints de referência

### Sistema e integração
- `GET /health`
- `GET /api/v1/dashboard/summary`
- `GET /api/v1/integrations/zabbix/status`
- `GET /api/v1/integrations/zabbix/optical-items`
- `POST /api/v1/connector/report`

### Inventário de rede
- `GET /api/v1/network/status`
- `GET|POST /api/v1/network/sites`
- `GET|POST /api/v1/network/devices`
- `GET /api/v1/network/devices/{device_id}/ports`
- `GET|POST /api/v1/network/links`
- `GET /api/v1/network/rings`
- `GET /api/v1/network/monitoring/history`

### Engenharia e racks
- `/api/v1/network/engineering` — rotas de ativos, documentos e engenharia.
- `GET /api/v1/network/engineering/racks`
- `POST /api/v1/network/engineering/racks`
- `PUT /api/v1/network/engineering/racks/{rack_id}`
- `DELETE /api/v1/network/engineering/racks/{rack_id}`

Consultar a documentação OpenAPI em `/docs` para o contrato atualizado e os parâmetros exatos.

## 12. Diagnóstico rápido

### Conector aparece desconectado
1. Consultar o serviço: `sc query SLMonitorConnector`.
2. Confirmar que o computador está ligado e conectado à rede do Zabbix.
3. Verificar se o Zabbix responde no endereço configurado localmente.
4. Verificar `SLMONITOR_API` e a conectividade HTTPS com Railway DEV.
5. Conferir se `CONNECTOR_KEY` local corresponde a `CONNECTOR_SHARED_SECRET` do backend DEV.
6. Conferir usuário e senha do Zabbix localmente.
7. Reiniciar o serviço após corrigir a configuração.
8. Confirmar atualização do horário da última comunicação na tela de Integrações.

Não registrar ou enviar senhas/chaves durante o diagnóstico.

### API indisponível
1. Abrir `/health`.
2. Consultar estado do serviço backend no Railway.
3. Verificar logs de deploy/runtime.
4. Conferir `DATABASE_URL` e conectividade PostgreSQL.
5. Consultar `/docs` após a API voltar.

### Dados ópticos não aparecem
1. Confirmar se o host está sendo recebido pelo conector.
2. Confirmar se o Zabbix possui itens SNMP/ópticos reais para aquele equipamento.
3. Conferir nome, chave, unidade e último valor do item.
4. Mapear o item ao host/equipamento/porta física correta.
5. Não estimar RX/TX se o item não existir ou não estiver associado.

### Ligação de rack aparece “Interface não informada”
Editar a ligação e preencher separadamente a interface da origem, a porta da origem, a interface do destino e a porta do destino. Salvar a documentação do rack.

### Mapa/Street View não carrega
Conferir chave de API, APIs habilitadas, faturamento, restrições de domínio, rede e suporte do navegador. No iPhone/PWA, testar também pelo Safari normal para separar problema do mapa de problema do modo instalado.

## 13. Histórico resumido de versões

O histórico completo fica em [CHANGELOG.md](../CHANGELOG.md). Marcos consultados:

| Versão | Data | Marco |
|---|---|---|
| 1.1.1 | 07/12/2026 | Identificação de versão e ambiente no rodapé |
| 1.1.2 | 08/12/2026 | Engenharia PTP, desenho de fibra, controles de mapa e backup |
| 1.1.3 | 08/12/2026 | Histórico e central de alarmes ópticos |
| 1.1.4 | 08/12/2026 | Status e última comunicação do conector |
| 1.1.5 | 08/12/2026 | PWA instalável |
| 1.1.6 | 08/12/2026 | Camadas e filtros recolhíveis |
| 1.1.7 | 08/12/2026 | Ajustes do mapa para iPhone |
| 1.1.8 | 08/12/2026 | Documentação de Racks |

A versão exibida no frontend deve ser comparada ao CHANGELOG e ao estado do deploy. Mudanças menores feitas depois do marco 1.1.8 devem ser adicionadas ao histórico e receber versão formal conforme o processo do projeto.

## 14. Pendências e pontos que exigem conferência

1. Confirmar e registrar o estado final do build do instalador Windows e o link do artefato mais recente.
2. Alinhar `AppVersion` do Inno Setup com `agent_version` enviado pelo conector.
3. Fixar versões do frontend e manter lockfile para builds repetíveis.
4. Confirmar que a tela de Manual técnica e o arquivo documental apontam para o mesmo conteúdo; a árvore do repositório consultada contém `frontend/src/Wiki.jsx`, enquanto a WIKI.md histórica menciona `Manual.jsx`.
5. Validar no navegador as últimas alterações de edição de equipamentos/conexões e rótulos de porta, depois de cada deploy.
6. Completar o mapeamento de itens ópticos do Zabbix às portas físicas e validar unidades/dBm com dados reais.
7. Implementar/validar descoberta LLDP/SNMP e revisão humana antes de usar topologia lógica como documentação física.
8. Confirmar os requisitos de chave e faturamento do Google Maps/Street View para o domínio DEV e para o modo PWA.
9. Manter documentação e CHANGELOG sincronizados a cada nova funcionalidade.

## 15. Política de segredos e recuperação

**Nunca colocar neste repositório:**
- Senha do Zabbix.
- `CONNECTOR_KEY` ou `CONNECTOR_SHARED_SECRET`.
- `DATABASE_URL` com usuário/senha.
- Tokens, chaves privadas ou arquivos reais de configuração.
- Backups de produção sem proteção e autorização.

Guardar esses valores nos Secrets/Variables do Railway e no arquivo local protegido do conector. Fazer backup antes de reinstalar o agente ou trocar de computador. Manter o computador do conector ligado e conectado à rede do Zabbix para que a sincronização periódica continue.

---

## 16. Referências do próprio projeto

- [Repositório GitHub](https://github.com/orisonildosilva-sketch/sl-monitor)
- [Branch develop](https://github.com/orisonildosilva-sketch/sl-monitor/tree/develop)
- [CHANGELOG](../CHANGELOG.md)
- [Arquitetura](ARCHITECTURE.md)
- [Desenvolvimento](DEVELOPMENT.md)
- [Wiki técnica](WIKI.md)
- [Guia PWA iPhone/Android](MOBILE_APP.md)
- [Módulos Backbone e Switches](MODULES_BACKBONE_SWITCHES.md)
- [Configuração DEV](SETUP_BACKBONE_DEV.md)


### Painel específico Huawei MA5800-X7 — versão 1.2.2
A documentação de racks apresenta um painel frontal esquemático para o MA5800-X7, baseado na documentação de hardware: slot universal 0; slots de serviço 1 a 7; slots de controle 8 e 9; slots de alimentação 10 e 11; bandeja de ventilação. O desenho representa o arranjo de slots, não a aparência fotográfica nem as placas instaladas. Interfaces PON/uplink só devem ser representadas após cadastro da placa real e seus dados.


### Placas PON de 16 portas — versão 1.2.3
No painel do Huawei MA5800-X7, o cadastro permite informar os números dos slots que possuem placa PON instalada (por exemplo, `1, 2, 3`). Cada slot informado exibe 16 portas individuais, identificadas como `SLOT n/PON 01` a `SLOT n/PON 16`. As portas são clicáveis para iniciar o registro de ligação. Slots não informados não exibem portas PON. A capacidade de 16 portas é o padrão cadastrado para este fluxo e deve ser conferida com a placa efetivamente instalada.


### Catálogo OLT ZTE C320, ZTE C350 e FiberHome — versão 1.2.4
Foram adicionados perfis configuráveis para ZTE C320, ZTE C350 e OLT FiberHome. Os perfis não presumem quantidade ou disposição de slots, placas, fontes ou interfaces. Antes de representar fielmente o painel, deve-se confirmar a revisão/part number e a configuração física instalada. O cadastro de placas PON deve seguir a capacidade real da placa; o padrão de 16 portas pode ser usado quando confirmado para a placa instalada.


### Painéis ZTE ZXA10 C320 e C350 — versão 1.2.5
**C320:** painel frontal esquemático 2U; duas posições de serviço (slots 2 e 3), posições 0 e 1 para controle/switching e alimentação conforme variante, e unidade FAN 4. O C320 aceita placas GPON GTGH de 16 portas e GTGO de 8 portas; o painel de 16 PON é gerado somente quando o operador configura GTGH em um slot de serviço.

**C350:** painel frontal esquemático 6U; posições 0–1 para uplink, 2–5 e 8–10 para serviço (slot 10 também pode receber placa comum), 6–7 para controle, 11–12 para alimentação e unidade FAN. A GTGH fornece 16 portas GPON; somente slots configurados como GTGH exibem as 16 portas clicáveis. A posição do slot e os módulos instalados devem ser confirmados na unidade real antes de considerar o desenho validado.


### Imagens dos equipamentos — versão 1.2.6
- O painel do MikroTik CCR2116-12G-4S+ utiliza imagem oficial do fabricante para a vista frontal.
- A imagem é apenas referência visual. As portas clicáveis continuam sendo os rótulos cadastrados no equipamento; a foto não cria nem altera conexões.
- Os demais modelos sem imagem oficial inequivocamente identificada permanecem com perfil configurável até confirmação do modelo/revisão e da imagem correspondente.
- A atualização não modifica registros de racks, equipamentos, posições U, portas ou ligações já salvos.


### Fotografias por modelo identificado — versão 1.2.7
Fotografias de produto são exibidas apenas para identificadores reconhecidos: S6730-H48X6C/H24X6C, NE40E, NE20E-S4, ZTE C320/C350, FiberHome AN5516-01, A10 Thunder TH1060 e DIO 72 fibras UPC. Modelos genéricos sem identificador suficiente permanecem configuráveis e não recebem automaticamente a imagem de uma variante específica. As fotografias são referência visual; portas e conexões são mantidas em camada independente.


### Miniaturas nas ligações e patch cords
Na aba “Ligações e patch cords”, cada caixa de origem e destino exibe uma miniatura do equipamento cadastrado quando existir imagem associada ao modelo. Os dados da porta, interface, tipo e status do cabo continuam apresentados separadamente. Equipamentos sem imagem mantêm o ícone padrão.


## Registro de correção — Rack Huawei NE20F (1.2.8)

A seleção da fotografia do Huawei NE20F considera os campos Identificação/Nome, Modelo e Tipo do equipamento. Isso cobre cadastros em que `NE20F` está apenas no nome e o campo Modelo não foi preenchido. A fotografia do NE20F permanece separada da fotografia do NE40. As fotos não definem portas nem conexões; o mapeamento de portas continua sendo cadastrado independentemente.


## Guia de preenchimento — Derivações de cabos e fibras

**FO** é a abreviação de fibra óptica. Na distribuição de cabos de saída por grupos, os campos têm funções diferentes:

1. **FO inicial no cabo principal:** primeira fibra do cabo principal usada naquela derivação. Exemplo: 13 com quantidade 12 corresponde às fibras 13–24.
2. **FO inicial no cabo de saída:** número da primeira fibra no cabo derivado. Exemplo: 1 significa que a numeração do cabo de saída começa em FO 1.
3. **Quantidade de fibras neste grupo:** quantidade de fibras destinadas ao cabo derivado.

Exemplo ilustrativo para um cabo principal de 72 FO:

| Derivação | Início no principal | Início na saída | Quantidade | Faixa principal | Faixa de saída |
|---|---:|---:|---:|---|---|
| Norte | 1 | 1 | 12 | 1–12 | 1–12 |
| Sul | 13 | 1 | 12 | 13–24 | 1–12 |
| Leste | 25 | 1 | 12 | 25–36 | 1–12 |

Assim, Norte usa a faixa 1–12 do principal; Sul usa 13–24; Leste usa 25–36. Cada cabo de saída inicia sua própria numeração em FO 1. O exemplo não atribui destino às fibras 37–72.

**Importante:** a derivação cadastra o planejamento da distribuição, não uma fusão realizada. O sistema não deve criar fusões automaticamente. As fusões devem ser lançadas individualmente, fibra por fibra, e conferidas com o plano e a execução em campo. Não assumir continuidade física apenas pelo cadastro do grupo.


## Tutorial operacional — por onde começar a montar o projeto da rede

Use o item **Wiki → Tutorial passo a passo — montar o projeto da rede** dentro do SL Monitor. O roteiro foi organizado nesta sequência:

1. Planejar o trecho-piloto e reunir a documentação.
2. Preparar o mapa e importar KMZ/KML como referência ou inventário, conforme a finalidade.
3. Cadastrar e validar os POPs.
4. Associar os equipamentos ativos aos POPs.
5. Cadastrar os cabos e dividir o percurso em trechos físicos.
6. Cadastrar CEO e SUB nos pontos de passagem.
7. Cadastrar DIOs, bandejas e terminações.
8. Construir o plano de fusão, registrando cada fibra individualmente.
9. Cadastrar as duas pontas ópticas e os módulos SFP.
10. Associar e validar RX do Zabbix somente com item correto e unidade confirmada.
11. Registrar as conexões físicas conhecidas.
12. Traçar e validar o caminho ponta a ponta.

Comece por um trecho entre dois POPs e só amplie o cadastro depois de conferir esse piloto. Não transforme linhas de mapa em conexões físicas, não crie fusões por inferência e não apresente leituras não recebidas como medições.


## Módulo experimental SL FTTx — versão 1.5.2

Foi adicionada uma aba lateral independente chamada **SL FTTx — Rede de acesso**, disponível na branch `develop` para avaliação. Ela apresenta visão geral e contadores, lista os elementos geográficos do inventário relacionados a CTO, splitter, cabo óptico, cliente, CEO e SUB e permite cadastrar um elemento pontual com código, nome, tipo, latitude, longitude, capacidade, utilização informada e observações.

**Importante:** o módulo utiliza o inventário geográfico compartilhado do SL Monitor e marca a origem do cadastro como `SL_FTTX`. Ele não implementa ainda gestão de assinantes, autenticação PPPoE/Radius, portas de CTO, splitters em cascata, reservas, provisionamento ou conexões físicas automáticas. Capacidade e ocupação são valores declarados e precisam ser verificados em campo. A aba pode ser removida sem retirar os módulos Backbone existentes.


## Atualização — preparação de hospedagem própria (13/12/2026)
Foi adicionada uma estrutura inicial de implantação própria na branch develop: Docker Compose, imagem do backend FastAPI, build do frontend React com Nginx, PostgreSQL 16 + PostGIS e Caddy para HTTPS. O guia operacional está em [SELF_HOSTING.md](SELF_HOSTING.md). O pacote inclui modelo de ambiente sem credenciais reais e script de backup lógico do PostgreSQL.

**Estado:** arquivos preparados no repositório DEV. Ainda não houve build validado, instalação em VM, migração de dados, troca de DNS ou publicação em produção. A branch main e o ambiente Railway não foram alterados por esta preparação.
