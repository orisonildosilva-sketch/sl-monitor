# SL Monitor para iPhone e Android

## Primeira etapa: aplicativo instalável (PWA)

O frontend React pode ser instalado na tela inicial de iPhone e Android sem manter dois aplicativos separados. O aplicativo usa a mesma API e os mesmos dados do SL Monitor.

### Recursos preparados
- Manifesto com nome, cores, orientação e modo de exibição standalone.
- Ícone próprio do SL Monitor.
- Metadados para instalação no iOS.
- Service worker para carregar a estrutura do aplicativo e recursos estáticos em cache.
- Tela de aviso quando o aparelho estiver sem internet.
- Chamadas `/api/` não são armazenadas em cache; dados de monitoramento permanecem dependentes da API online.

### Como instalar no iPhone
1. Abrir https://sl-monitor-frontend-development.up.railway.app/ no Safari.
2. Tocar em Compartilhar.
3. Escolher **Adicionar à Tela de Início**.
4. Confirmar **Adicionar**. O ícone SL Monitor aparecerá na tela inicial.

### Como instalar no Android
1. Abrir https://sl-monitor-frontend-development.up.railway.app/ no Chrome.
2. Abrir o menu do navegador.
3. Escolher **Instalar aplicativo** ou **Adicionar à tela inicial**.
4. Confirmar a instalação.

### Observação sobre lojas
Esta etapa disponibiliza instalação direta pelo navegador. Publicação na App Store e Google Play exige empacotamento nativo, contas de desenvolvedor, certificados e processos de revisão das lojas. Não declarar o aplicativo publicado nas lojas até concluir essas etapas.

### Ambiente
A implantação inicial é exclusivamente no Railway DEV, pela branch `develop`. A produção (`main`) permanece intocada.
