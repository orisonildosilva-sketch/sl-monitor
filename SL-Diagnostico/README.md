# SL Diagnóstico — Sem Limite Telecom

Aplicativo Windows independente para diagnóstico sob demanda a partir do computador do técnico.

## Build automático
O GitHub Actions compila o aplicativo para Windows x64, publica como executável self-contained e cria o instalador Inno Setup `SL_Diagnostico_Setup.exe`.

## Testes incluídos nesta primeira compilação
- Ping com 10 tentativas, perda e estatísticas de latência.
- Resolução DNS e consulta PTR quando o destino é um IP.
- Traceroute.
- Informações locais de IP, gateway e interfaces.
- Tabela de rotas.
- Teste de portas TCP comuns (somente destinos autorizados).
- Teste básico de MTU IPv4 com DF.
- Acesso HTTP/HTTPS e código de resposta.
- Exportação de relatório TXT.

## Limitações transparentes
- Os testes são originados no computador do técnico; não equivalem a uma medição feita dentro da rede do cliente.
- IPs privados só serão alcançados se houver conectividade, VPN, rota ou acesso à mesma LAN.
- UDP genérico não permite determinar com segurança se uma porta está aberta.
- ICMP pode ser bloqueado ou limitado por roteadores e servidores.
- Esta versão inicial ainda não inclui PDF, MTR real, benchmark de velocidade ou consulta automatizada de blacklist.
- Não execute varreduras contra destinos sem autorização.

## Requisitos de build
O build é realizado em runner Windows do GitHub Actions com .NET 8 SDK e Inno Setup. O aplicativo final é self-contained e não exige instalar .NET no computador do técnico.
