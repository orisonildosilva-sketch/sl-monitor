# SL Radio — plano de evolução DEV

## Objetivo
Evoluir o módulo SL Radio já existente no SL Monitor. Não criar outro sistema, repositório, banco ou integração obrigatória com UISP. Todo o trabalho começa em `develop`; `main` permanece produção.

## Escopo inicial
- Fabricante inicial: Ubiquiti.
- Famílias a catalogar: airMAX M, airMAX AC, airFiber, LTU e Wave.
- Sem equipamento físico no momento: desenvolver catálogo, documentação, simulador e contratos de integração antes da homologação em hardware.
- A interface deve distinguir claramente dados simulados, dados armazenados e telemetria real.

## Áreas funcionais
1. **Catálogo técnico**: fabricante, família, modelo, variante, bandas, interfaces, recursos suportados e matriz de compatibilidade por firmware.
2. **Inventário**: nome, site/POP, endereço de gerenciamento, MAC, modelo, firmware, papel (AP/Station), estado de credenciais e última coleta.
3. **Sites e torres**: preservar o cadastro existente e associar equipamentos aos locais.
4. **Enlaces PTP/PTMP**: pontas A/B, AP e estações, frequência, largura de canal, distância, capacidade nominal/documentada e estado.
5. **Monitoramento**: disponibilidade, uptime, RSSI por chain quando exposto, noise floor, SNR/CCQ quando expostos, modulação, taxa TX/RX, tráfego, Ethernet e clientes associados.
6. **Diagnóstico**: ping, traceroute, teste de conectividade, consulta de estado, site survey e alinhamento apenas quando o modelo/firmware oferecer esses recursos.
7. **Configuração remota**: perfil wireless, frequência, largura, potência, SSID, segurança, modo AP/Station, rede, VLAN e serviços, condicionados à compatibilidade do dispositivo.
8. **Manutenção**: exportar e versionar backup, comparar configurações, restauração controlada e gestão de firmware.
9. **Alarmes e auditoria**: regras configuráveis, eventos, reconhecimento, usuário, comando, parâmetros sanitizados, resultado e horário.
10. **Laboratório Wireless**: dispositivos/enlaces simulados, cenários de falha e dados sintéticos identificados como SIMULAÇÃO.

## Regras de compatibilidade
- Não presumir que airOS, airFiber, LTU e Wave compartilhem telas, comandos, OIDs ou APIs.
- Cada capacidade deve ter matriz por família/modelo/versão de firmware e indicar: suportada, não suportada, desconhecida ou requer homologação.
- Não inventar OIDs, comandos SSH, parâmetros de API, limites de sinal ou métricas. Registrar a fonte técnica e versão do documento que fundamenta cada implementação.
- airView/espectro, alinhamento, speed test e site survey só podem ser habilitados quando houver suporte explícito no modelo/firmware e método seguro de execução.

## Arquitetura de integração
- Adaptadores isolados por família/protocolo; domínio comum normaliza os resultados sem apagar diferenças específicas.
- SNMP para telemetria quando disponível; SSH/API apenas para operações documentadas e compatíveis.
- Coletor local dentro da rede privada inicia conexão de saída autenticada/TLS com a API. Não expor SNMP/SSH dos rádios à internet.
- Credenciais criptografadas em repouso, nunca em logs ou repositório; RBAC e auditoria para operações.
- Separar leitura de escrita. A primeira homologação real começa em modo somente leitura.

## Segurança para alterações remotas
- Pré-visualizar mudanças e validar compatibilidade antes de executar.
- Exigir permissão específica e confirmação explícita.
- Capturar backup/configuração anterior quando suportado.
- Registrar auditoria sem segredos.
- Operações que alterem canal, frequência, IP ou modo podem interromper o acesso: exigir aviso de risco e plano de recuperação.
- Verificar conectividade após a operação; não declarar sucesso sem confirmação do equipamento.
- Firmware: validar modelo, revisão, imagem oficial, checksum e procedimento de recuperação antes de habilitar.

## Etapas de entrega
### Etapa 0 — auditoria
Mapear o módulo atual, endpoints, modelos de dados, permissões e erro de rede observado na tela. Não substituir componentes existentes sem compreender dependências.

### Etapa 1 — catálogo e laboratório
Adicionar catálogo Ubiquiti, matriz de compatibilidade, simulador claramente identificado, cenários PTP/PTMP e testes automatizados sem hardware.

### Etapa 2 — inventário e monitoramento
Cadastro, descoberta controlada, coleta SNMP de leitura, normalização de métricas, histórico e alarmes. Homologar primeiro com equipamento de laboratório.

### Etapa 3 — diagnóstico
Ferramentas de conectividade e diagnósticos específicos habilitados por compatibilidade.

### Etapa 4 — configuração e manutenção
SSH/API, alterações remotas, backup, restauração e firmware, somente após testes de segurança e recuperação.

### Etapa 5 — homologação
Validar por família e firmware com rádios reais; só então considerar produção.

## Critérios de aceite
- Nenhum dado simulado é apresentado como telemetria real.
- Cada função indica modelos/firmwares compatíveis.
- Ausência de suporte é tratada como indisponível, não como zero.
- Falhas de coleta não alteram configuração do rádio.
- Operações de escrita têm autorização, confirmação e auditoria.
- Testes e validações executados em DEV; produção não é alterada.

## Próxima tarefa técnica
Auditar os arquivos atuais do módulo SL Radio e rastrear o erro `NetworkError when attempting to fetch resource`. Depois implementar a Etapa 1 reutilizando as estruturas existentes.
