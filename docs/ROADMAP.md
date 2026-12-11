# Roadmap — SL Monitor

Última revisão: 10/12/2026  
Branch de trabalho: `develop`  
Regra: não publicar em `main` nem alterar o ambiente de produção sem autorização explícita.

## Fase 1 — Fundação
- [x] Repositório privado e documentação de arquitetura.
- [x] Branch `develop` separada da `main`.
- [x] Backend FastAPI, frontend React/Vite e PostgreSQL/PostGIS.
- [x] Workflows de CI e testes automatizados definidos.
- [x] Script PowerShell para executar testes backend e build frontend localmente em Windows, sem usar produção.
- [ ] Execução confirmada dos testes: os runners do GitHub Actions estão encerrando os jobs antes de iniciar qualquer etapa (`runner_id=0`, sem steps).

## Fase 2 — Inventário e engenharia
- [x] Cadastro de POPs, equipamentos, interfaces e portas.
- [x] Inventário de cabos, fibras, DIO, caixas, fusões, splitters e enlaces ópticos.
- [x] Importação e exportação KMZ/KML, desenho e edição de rotas no mapa.
- [x] Topologia física com origem, destino, portas e fibras.
- [x] Correção de compatibilidade entre tipos de ativos do backend e a constraint PostGIS.
- [x] Capacidades de cabos até 288 FO aceitas pelo inventário; constraint da tabela legada alinhada até 288 FO.

## Fase 3 — Integração Zabbix
- [x] Cliente JSON-RPC e conector local compatíveis com o ambiente Zabbix 4.4.10.
- [x] Script PowerShell para gerar executável autocontido do conector Windows x64 com .NET 8 SDK.
- [x] Scripts para instalar/remover o conector como serviço Windows, mantendo segredos em appsettings.json local.
- [x] Importação de hosts e descoberta de portas por itens SNMP/ifIndex.
- [x] Coleta e histórico de métricas numéricas recebidas do Zabbix.
- [x] Associação conservadora de tráfego e telemetria óptica às portas físicas.
- [x] Diagnóstico SFP: RX/TX, temperatura, tensão e corrente de bias, quando os templates entregarem os itens.
- [x] Persistência de itens de erros, descartes e CRC de interfaces, sem inventar valores.
- [x] Coleta de triggers e eventos de problema/reconhecimento/recuperação no conector local; persistência idempotente por eventid e associação por triggerid.
- [ ] Validar no Zabbix real a semântica de reconhecimento/recuperação e a associação de hosts em eventos reais.
- [ ] Validar templates SNMP/DDM reais para MikroTik, Huawei e ZTE; métricas ausentes devem permanecer como indisponíveis.

## Fase 4 — Operação NOC
- [x] Mapa/topologia e módulos de switches, portas, tráfego e SFP.
- [x] Histórico de amostras numéricas e alarmes de enlaces ópticos por limites configurados.
- [x] Central NOC de alarmes com filtros de ativos/abertos/reconhecidos/resolvidos e vínculo com equipamento quando confirmado.
- [x] KPIs do dashboard ligados às tabelas de enlaces e eventos; sem banco, o valor fica indisponível em vez de zero.
- [x] Converter para Mbps itens cuja unidade Zabbix identifica explicitamente bps/kbps/mbps/gbps ou bytes por segundo.
- [x] Calcular taxa a partir de contadores IF-MIB ifIn/ifOutOctets e ifHCIn/ifHCOutOctets, com precisão inteira, janela máxima de 5 minutos, rollover plausível e detecção de reset.
- [ ] Validar as taxas calculadas contra tráfego real de switches e os intervalos de coleta do template Zabbix.
- [x] Política central de autenticação Bearer, perfis admin/operador/consulta, auditoria, bloqueio de tentativas e invalidação de sessões nas rotas protegidas.
- [x] Configurar as variáveis privadas de bootstrap do administrador no serviço API da Railway DEV.
- [ ] Validar o primeiro login e a troca de senha no navegador da DEV.
- [x] Criar vínculos 1:1 entre ativos geográficos e cadastros operacionais (POP, equipamento, cabo, caixa, splitter e enlaces), com backfill somente por código/ID exato.
- [x] Disponibilizar tela de conciliação para associações manuais explícitas, sem mover nem apagar registros.
- [x] Criar cadastro operacional FTTx para CTO, cliente e caixa subterrânea, com capacidade, endereço, referência de contrato e vínculo 1:1 ao mapa.
- [ ] Teste de aceitação ponta a ponta com dados reais do conector, sem comandos de configuração nos equipamentos.

## Fase 5 — Publicação
- [x] Ambiente DEV hospedado separadamente na Railway.
- [x] Frontend e backend da DEV atualizados a partir da branch `develop`.
- [x] Branch `main` preservada sem alterações nesta etapa.
- [ ] Corrigir/normalizar disponibilidade dos runners do GitHub Actions e obter execução verde dos testes.
- [ ] Validar operação contínua, alertas e backup/restauração no ambiente DEV.
- [ ] Revisão de segurança e aprovação formal antes de qualquer publicação em produção.

## Critérios para considerar o núcleo pronto
1. CI executa testes backend e build frontend sem falhas.
2. Banco aplica o schema de forma idempotente em uma base DEV de teste.
3. Zabbix real fornece amostras de portas, contadores, erros e DDM para os modelos presentes na rede.
4. Alarmes abrem, atualizam, reconhecem e resolvem com histórico consistente.
5. Perfis e autenticação protegem todas as operações de escrita.
6. Backup é validado e restauração testada em DEV.
7. Produção permanece isolada até aprovação explícita.
