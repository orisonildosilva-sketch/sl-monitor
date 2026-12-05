# Arquitetura inicial

## Componentes
1. Frontend React: dashboard, inventário, topologia e histórico.
2. API FastAPI: autenticação, inventário, regras de estado e endpoints para o frontend.
3. PostgreSQL 16: topologia, cadastro físico, eventos normalizados e auditoria.
4. Conector local: comunica-se com o Zabbix pela rede privada/VPN e envia dados à API usando conexão de saída TLS.
5. Zabbix 4.4.10: fonte de telemetria existente, somente leitura.

## Princípio de segurança de rede
Não publicar `177.91.165.47/zabbix/api_jsonrpc.php` para acesso irrestrito. A aplicação hospedada não deve depender de uma conexão inbound aberta até a rede interna. O conector local inicia a sessão segura para fora, ou usa a VPN já existente.

## Domínio dos dados
- Sites/POPs e equipamentos
- Interfaces e portas
- Enlaces físicos e lógicos
- Pontas A/B dos enlaces
- Cabos, fibras, DIO, caixas, fusões e rotas
- Leituras ópticas RX/TX, tráfego, erros e estados (se monitorados)
- Eventos, alarmes, reconhecimentos e histórico

## Estados visuais
- Verde: normal
- Vermelho: indisponibilidade/queda confirmada
- Amarelo: sinal fraco ou instabilidade confirmada
- Cinza: sem leitura ou equipamento sem comunicação

A política de debounce e os limites ópticos devem ser configuráveis por interface/equipamento e definidos com dados reais, evitando limites inventados.
