# Hospedagem própria — SL Monitor

**Destino:** VM `SL-MONITOR-PROD` no VMware ESXi/vCenter.  
**Branch de referência:** `develop` durante preparação e validação.  
**Stack:** Debian 12 amd64, Docker Engine/Compose, React/Vite, FastAPI, PostgreSQL 16 + PostGIS 3.7, Nginx e Caddy.

> Este pacote prepara a implantação. Não significa que a VM foi criada, que os containers foram iniciados, que o DNS foi alterado ou que a aplicação foi validada em produção.

## Arquitetura

- Caddy recebe HTTPS nas portas TCP 80/443 (e UDP 443 para HTTP/3) e encaminha ao frontend.
- Nginx serve o build React e encaminha `/api/`, `/health` e `/docs` ao FastAPI.
- FastAPI acessa PostgreSQL/PostGIS pela rede privada Docker.
- PostgreSQL não publica portas no host.
- O conector Windows consulta o Zabbix pela rede interna e inicia conexão HTTPS de saída para o SL Monitor.
- Os dados PostgreSQL ficam em `./data/postgres`; dados e certificados do Caddy ficam em volumes Docker persistentes.

## Arquivos de implantação

- `docker-compose.prod.yml`
- `backend/Dockerfile`
- `frontend/Dockerfile` e `frontend/nginx.conf`
- `deploy/Caddyfile`
- `.env.production.example`
- `scripts/backup-self-hosted.sh`

## 1. Preparar a VM

Instalar Debian 12 amd64, atualizar o sistema, definir hostname `sl-monitor-prod`, IP fixo/reserva DHCP, DNS e NTP. Criar usuário administrativo com sudo e permitir SSH somente pela rede administrativa/VPN. Não habilitar login SSH direto de root.

Dimensionamento inicial planejado: 8 vCPU, 12 GB RAM e disco de 300 GB, sujeito à conferência final do host e datastore. Preferir separar sistema, banco e dados em discos/partições conforme o layout aprovado no vCenter.

## 2. Instalar Docker Engine e Compose

Seguir o método oficial Docker para Debian: https://docs.docker.com/engine/install/debian/ . Não usar o script de conveniência em produção.

Comandos de preparação do repositório APT oficial:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/debian
Suites: $(. /etc/os-release && echo "$VERSION_CODENAME")
Components: stable
Signed-By: /etc/apt/keyrings/docker.asc
Architectures: $(dpkg --print-architecture)
EOF
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker run hello-world
sudo docker compose version
```

O Docker documenta Bookworm 12 e o pacote `docker-compose-plugin` como suportados. Avaliar atualização do Debian de forma planejada, sem misturar a migração do sistema com mudanças de versão do hypervisor.

## 3. Preparar o código e os segredos

Clonar o repositório e selecionar a branch de validação:

```bash
git clone https://github.com/orisonildosilva-sketch/sl-monitor.git
cd sl-monitor
git switch develop
cp .env.production.example .env
chmod 600 .env
mkdir -p data/postgres backups
```

Editar `.env` e substituir todos os valores de exemplo. Gerar segredos hexadecimais com:

```bash
openssl rand -hex 32
```

Use valores diferentes para `POSTGRES_PASSWORD`, `SLM_AUTH_SECRET` e `CONNECTOR_SHARED_SECRET`. Defina senha administrativa com pelo menos 12 caracteres. Nunca enviar o `.env` ao Git, chat ou chamados.

O domínio configurado em `DOMAIN` deve resolver para o IP público do servidor. `ACME_EMAIL` deve ser um e-mail operacional real. O provedor/firewall de borda deve encaminhar TCP 80 e 443 para a VM e permitir UDP 443 se HTTP/3 for desejado. Se não houver DNS público correto, Caddy não conseguirá emitir o certificado automaticamente.

## 4. Conferir e iniciar

Antes de subir os serviços:

```bash
docker compose -f docker-compose.prod.yml config --quiet
docker compose -f docker-compose.prod.yml build --pull
docker compose -f docker-compose.prod.yml up -d

docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs --tail=100 db backend frontend caddy
```

A primeira inicialização cria o schema, extensões PostGIS/pgcrypto e o administrador inicial, quando as variáveis de bootstrap estiverem válidas. O banco só fica acessível pela rede interna Docker.

Verificações iniciais:

```bash
curl -fsS https://SEU_DOMINIO/health
curl -fsS https://SEU_DOMINIO/api/v1/auth/status
```

A documentação interativa OpenAPI (`/docs` e `/openapi.json`) retorna 404 no domínio público por segurança. Para consulta administrativa temporária, habilite o proxy dessas rotas somente em uma janela controlada e restrinja o acesso por VPN/firewall; depois reverta a alteração.

## 5. Conector Zabbix

Depois de validar a API, configurar o conector Windows com a URL pública HTTPS da API e a chave que corresponde exatamente a `CONNECTOR_SHARED_SECRET`. Manter `ZABBIX_URL`, usuário e senha no computador local do conector; a API self-hosted não precisa receber credenciais Zabbix se o conector for a origem dos dados. Não publicar a API JSON-RPC do Zabbix na internet.

## 6. Backup e restauração

Backup lógico:

```bash
chmod +x scripts/backup-self-hosted.sh
./scripts/backup-self-hosted.sh
```

Copiar o arquivo `.dump` e seu `.sha256` para o servidor secundário. O backup deste script cobre o PostgreSQL; os volumes de Caddy guardam certificados/configuração e devem entrar no plano de backup de infraestrutura. Nunca copiar `.env` sem criptografia e controle de acesso.

Restauração deve ser testada em uma instância separada antes de qualquer uso em produção. Exemplo de restauração de dump custom-format para banco vazio (parar a API antes):

```bash
cat backups/ARQUIVO.dump | docker compose -f docker-compose.prod.yml exec -T db sh -lc \
  'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists'
```

Esse comando é destrutivo para o conteúdo do banco de destino; conferir o nome do ambiente e o arquivo antes de executá-lo.

## 7. Regras para migração

1. Validar build e funcionamento com dados de teste na VM.
2. Criar backup e testar restauração.
3. Planejar exportação/importação dos dados do ambiente atual; não apontar a VM diretamente para o banco Railway.
4. Testar autenticação, dashboard, mapas, engenharia, FTTx, backbone, documentos e conector.
5. Só depois aprovar janela de migração, sincronização final e mudança DNS.
6. Manter ambiente anterior disponível para rollback até a aceitação formal.

## Limitações conhecidas a validar

- A integração Zabbix depende do conector Windows e do segredo compartilhado correspondente.
- Google Maps requer chave e APIs habilitadas; sem chave, verificar o provedor alternativo disponível na aplicação.
- Confirmar persistência de quaisquer anexos/arquivos carregados; o banco e o backup PostgreSQL não incluem automaticamente diretórios fora do banco.
- Não considerar a migração concluída até validar backup/restauração e todos os fluxos de trabalho usados pela operação.
