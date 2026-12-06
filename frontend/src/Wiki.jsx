import React, { useMemo, useState } from 'react';
import { BookOpen, Search, ChevronRight, ShieldCheck, Network, Cable, Server, MapPin, ClipboardList, Code2, RefreshCw } from 'lucide-react';

const sections = [
  { id:'objetivo', title:'Objetivo e escopo', icon:Network, content:[
    'O SL Monitor centraliza inventário físico, documentação técnica, mapa/topologia e monitoramento do backbone.',
    'Abrange POPs e datacenters, equipamentos MPLS, enlaces ponto a ponto, cabos ópticos, fibras, caixas de emenda (CEO), caixas subterrâneas (SUB), DIOs, portas, planos de fusão e telemetria disponível no Zabbix.',
    'O foco é backbone. Não usar este módulo para fluxos de FTTH/FTTx, CTO ou assinantes.'
  ]},
  { id:'ambientes', title:'Ambientes e segurança', icon:ShieldCheck, content:[
    'Desenvolvimento: branch develop. Produção: branch main, somente após revisão e autorização.',
    'Desenvolver e validar primeiro em develop. Não alterar produção, banco de produção ou configuração do Zabbix sem autorização explícita.',
    'A integração com Zabbix é somente leitura. Não gravar senhas, tokens ou chaves privadas no Git.',
    'Não criar associações físicas automaticamente com base apenas em nomes de interfaces ou itens Zabbix. A porta e a fibra precisam ser confirmadas pela operação.',
    'Sem leitura deve aparecer como “Sem dados” ou “Não coletado”; nunca inventar valores.'
  ]},
  { id:'arquitetura', title:'Arquitetura do sistema', icon:Server, content:[
    'Frontend: React + Vite. Backend: Python + FastAPI. Banco: PostgreSQL 16 com PostGIS. O conector local envia snapshots para a API.',
    'Fluxo: equipamentos de rede → Zabbix 4.4.10 → conector local → API SL Monitor → PostgreSQL e interface web.',
    'No Zabbix 4.4.10, a autenticação de referência é user.login. Não presumir suporte a API tokens sem validar a versão.',
    'Não publicar a API do Zabbix diretamente na internet; preferir conexão de saída TLS ou VPN pelo conector local.'
  ]},
  { id:'inventario', title:'Inventário geográfico', icon:MapPin, content:[
    'POP: ponto de presença ou site. MPLS_DEVICE: roteador ou switch MPLS. DIO: distribuidor interno óptico. CEO: caixa de emenda. SUB: caixa subterrânea.',
    'FIBER_CABLE: traçado de cabo óptico. PTP_LINK: enlace ponto a ponto. RADIO: ponto de rádio. OTHER: outro elemento documentado.',
    'Pontos usam geometria Point; cabos e enlaces usam LineString. O registro geográfico não comprova, sozinho, uma associação física ou monitorada.'
  ]},
  { id:'mapa', title:'Mapa e ferramentas de desenho', icon:MapPin, content:[
    'Abra Engenharia de Rede ou Mapa da rede e selecione a ferramenta na barra superior: cabo, enlace PTP, caixa de emenda, caixa subterrânea, DIO, POP ou equipamento MPLS.',
    'Para pontos, marque a localização no mapa. Para linhas, marque os vértices do traçado e conclua o desenho.',
    'Informe código, nome e propriedades técnicas e salve o elemento. Depois confira sua presença no inventário.',
    'A janela do marcador permite editar o nome do elemento. Essa ação altera somente o campo name; código, tipo, propriedades e geometria permanecem inalterados.',
    'A geometria é armazenada em network_map_assets. A associação com o inventário de cabos ou com telemetria deve ser feita separadamente.'
  ]},
  { id:'dio', title:'DIO, portas e identificação de fibras', icon:Cable, content:[
    'O DIO é passivo e não fornece telemetria por si só. A documentação de cada porta deve identificar a conexão física.',
    'Registre porta do DIO, ID da conexão gerado automaticamente ou informado manualmente, cabo/fibra, equipamento ativo, porta/interface do switch e observações.',
    'Exemplo ilustrativo de ID: DIO-SP1-01-P001. Confirme o padrão definitivo com a operação.',
    'A associação com switch/interface deve ser explícita e validada. A telemetria vem do equipamento ativo monitorado pelo Zabbix, não do DIO.'
  ]},
  { id:'ceo', title:'Caixa de emenda e plano de fusão', icon:Cable, content:[
    'Cadastre ou importe a caixa de emenda no mapa e selecione a caixa no painel Plano de fusão.',
    'Defina a quantidade de fibras e bandejas. Para cada fibra, documente cabo/fibra de entrada, cabo/fibra de saída, estado e observação da fusão.',
    'Salve e reabra o plano para conferir a persistência. O clique no marcador da caixa deve selecionar a caixa correspondente e levar ao painel de plano de fusão.',
    'CEO é a categoria única para caixa de emenda; não criar categorias duplicadas com nomes equivalentes.'
  ]},
  { id:'cabos-rotas', title:'Cabos, enlaces e rotas MPLS', icon:Network, content:[
    'O cadastro de cabos registra código, nome, tipo, quantidade de fibras, origem, destino, estado, comprimento e observações.',
    'O desenho da rota é um elemento geográfico separado do inventário de cabo; confirme a associação entre ambos quando aplicável.',
    'Rotas MPLS devem usar equipamentos do inventário associados aos hosts do Zabbix. Pontos passivos e trechos físicos precisam ser documentados na topologia.',
    'Uma sequência de PEs não prova continuidade física do cabo.'
  ]},
  { id:'zabbix', title:'Integração Zabbix e monitoramento', icon:Server, content:[
    'O conector envia snapshots para /api/v1/connector/report. Os endpoints de integração consultam hosts e itens recebidos no snapshot.',
    'A associação de monitoramento óptico utiliza itens RX em dBm disponíveis no snapshot e valida a presença do item, direção RX/Receive e unidade dBm.',
    'Estados conceituais: verde para normal confirmado; vermelho para indisponibilidade confirmada; amarelo para sinal fraco/instabilidade confirmada; cinza para sem leitura ou sem comunicação.',
    'Limites e alertas devem usar dados reais e parâmetros validados. Não considerar alarmes ou gráficos concluídos sem validar endpoint, dados e interface.'
  ]},
  { id:'api', title:'APIs de engenharia', icon:Code2, content:[
    'Prefixo principal: /api/v1/network/engineering.',
    'GET/POST /assets: listar e criar elementos geográficos. PATCH /assets/{asset_id}: alterar o nome de um elemento.',
    'GET/POST /documents: listar e criar documentos técnicos. PUT /documents/{document_id}: atualizar registro de inventário DIO.',
    'GET/POST /fiber/ceo-plans: listar e gravar planos de fusão. GET/POST /fiber/cables, /fiber/boxes e /fiber/fusions: consultar e cadastrar registros.',
    'GET /fiber/monitoring/status: consultar estado do monitoramento óptico. PUT /fiber/optical-links/{link_id}/monitoring: configurar associação dos itens RX.',
    'A tabela é uma referência operacional; confira o código da versão implantada antes de tratar qualquer rota como contrato definitivo.'
  ]},
  { id:'desenvolvimento', title:'Desenvolvimento, testes e publicação', icon:ClipboardList, content:[
    'Confirmar a branch develop antes de alterar. Identificar os arquivos e comportamentos afetados.',
    'Executar build do frontend quando houver mudança de frontend e testes do backend quando houver mudança de backend.',
    'Verificar os workflows do GitHub. Confirmar o deploy DEV antes de dizer que a alteração está publicada.',
    'Testar o fluxo funcional no ambiente DEV, não apenas a compilação. Atualizar esta Wiki e o histórico de alterações junto com a mudança.',
    'Produção só pode receber alterações mediante autorização e revisão.'
  ]},
  { id:'status', title:'Estado funcional e validações', icon:ClipboardList, content:[
    'Inventário geográfico: endpoints de leitura e criação identificados.',
    'Desenho no mapa: ferramentas presentes no frontend; validar o fluxo completo após deploy.',
    'Plano de fusão: validar clique no mapa, gravação e reabertura do plano.',
    'DIO e portas: validar geração/manual de IDs e vínculo com fibra e porta do switch.',
    'Zabbix e telemetria óptica: validar recebimento real do conector e itens RX.',
    'Alarmes e gráficos históricos completos: não declarar concluídos sem verificação específica.'
  ]}
];

export default function Wiki() {
  const [query,setQuery]=useState('');
  const [selected,setSelected]=useState('objetivo');
  const filtered=useMemo(()=>{
    const term=query.trim().toLocaleLowerCase('pt-BR');
    if(!term)return sections;
    return sections.filter(section=>(section.title+' '+section.content.join(' ')).toLocaleLowerCase('pt-BR').includes(term));
  },[query]);
  const current=filtered.find(section=>section.id===selected)||filtered[0];
  return <section className="panel module-view sl-wiki">
    <div className="panel-head"><div><h2><BookOpen size={21}/> Wiki técnica do SL Monitor</h2><p>Documentação operacional integrada ao sistema • Backbone Sem Limite Telecom</p></div><span className="tag">DOCUMENTAÇÃO</span></div>
    <div className="sl-wiki-search"><Search size={17}/><input aria-label="Buscar na Wiki" value={query} onChange={e=>{setQuery(e.target.value);setSelected('');}} placeholder="Buscar assunto, equipamento, procedimento ou API..."/></div>
    <div className="sl-wiki-layout">
      <nav className="sl-wiki-nav" aria-label="Seções da Wiki">
        <b>CONTEÚDO</b>
        {filtered.map(section=>{const Icon=section.icon;return <button type="button" key={section.id} className={current?.id===section.id?'active':''} onClick={()=>setSelected(section.id)}><Icon size={16}/><span>{section.title}</span><ChevronRight size={15}/></button>;})}
        {!filtered.length&&<p>Nenhum tópico encontrado.</p>}
      </nav>
      <article className="sl-wiki-article">
        {current?<><div className="sl-wiki-kicker">MANUAL DO SISTEMA</div><h3>{current.title}</h3>{current.content.map((paragraph,index)=><p key={index}>{paragraph}</p>)}</>:<p>Nenhum conteúdo corresponde à busca.</p>}
        <div className="sl-wiki-note"><RefreshCw size={16}/><span>Esta documentação deve ser atualizada sempre que uma função, tela, API ou procedimento do SL Monitor for alterado.</span></div>
      </article>
    </div>
    <div className="sl-wiki-footer">Wiki do SL Monitor • Revisão documental: 06/12/2026 • Branch de desenvolvimento: develop</div>
  </section>;
}
