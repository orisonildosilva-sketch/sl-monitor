import React, { useMemo } from 'react';
import { Cable, MapPin, Network, Server, Activity, Route, Boxes, Radio, ArrowRight, RefreshCw } from 'lucide-react';

const card = { border:'1px solid var(--border-color, rgba(128,128,128,.22))', borderRadius:12, padding:14, background:'var(--card-bg, transparent)' };
const button = { display:'inline-flex', alignItems:'center', justifyContent:'space-between', gap:10, width:'100%', padding:'12px 14px', border:'1px solid var(--border-color, rgba(128,128,128,.25))', borderRadius:10, background:'var(--card-bg, transparent)', color:'inherit', cursor:'pointer', textAlign:'left', fontWeight:700 };
function go(id){ document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'}); }

export default function BackboneDocumentation({docs=[],assets=[],onReload=()=>{}}) {
  const stats = useMemo(()=>{
    const count = type => assets.filter(x=>x.asset_type===type).length;
    return {
      assets:assets.length, ceos:count('CEO')+count('SPLICE_BOX'), pops:count('POP'),
      switches:assets.filter(x=>/switch/i.test([x.name,x.asset_type,x.properties?.role].join(' '))).length,
      fibers:count('FIBER_CABLE'), ptp:count('PTP_LINK'),
      links:docs.filter(x=>['PTP','BACKBONE'].includes(x.document_type)&&x.data?.kind!=='BACKBONE_ROUTE').length
    };
  },[assets,docs]);
  const actions = [
    {title:'Mapa, KMZ e elementos',desc:'Importar traçados, localizar ativos, desenhar cabos, POPs, CEOs e equipamentos.',icon:MapPin,target:'engineering-grid',count:stats.assets+' ativos'},
    {title:'Desenho de rota de fibra',desc:'Barra compacta no canto inferior esquerdo do mapa PTP, afastada da coluna de ferramentas de medição, com seletor de capacidade do cabo (12FO, 24FO, 36FO, 48FO, 72FO, 96FO ou 144FO), cor, espessura e desenho. Ao ativar o desenho, o ponteiro muda para um lápis; ao arrastar o mapa, aparece uma mão maior e mais visível; ao sair do modo de desenho, o cursor volta ao normal. A capacidade é salva nas propriedades fiber_count do cabo.',icon:Cable,target:'engineering-route-draw',count:'Lápis · cor · espessura · traçado'},
    {title:'Rotas de backbone',desc:'Organizar o caminho entre POPs e equipamentos MPLS já importados do inventário.',icon:Route,target:'backbone-routes',count:stats.ptp+' enlaces PTP'},
    {title:'CEOs, cabos e fusões',desc:'Consultar caixas, fibras, bandejas, fusões e continuidade física da rede.',icon:Boxes,target:'ceo-fusion-plans',count:stats.ceos+' caixas · '+stats.fibers+' cabos'},
    {title:'Topologia, DIO e switches',desc:'Relacionar portas, DIOs, fibras e equipamentos nas duas pontas do circuito.',icon:Network,target:'fiber-inventory',count:'Inventário físico'},
    {title:'SFP e potência óptica',desc:'Vincular módulos e portas dos switches, consultar TX/RX e monitoramento Zabbix.',icon:Activity,target:'fiber-inventory',count:'Enlaces ópticos'}
  ];
  return <section className="engineering-card fiber-tools" id="backbone-operations" style={{scrollMarginTop:80}}>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
      <div><h3 style={{marginBottom:5}}><Network size={18} style={{verticalAlign:'-3px',marginRight:7}}/>Engenharia de Backbone — operação integrada</h3>
      <p style={{margin:0}}>A engenharia conecta mapa, KMZ, CEOs, fibras, POPs, switches, DIOs, SFPs e monitoramento. Não é uma ficha isolada para preencher.</p></div>
      <button type="button" className="refresh" onClick={onReload}><RefreshCw size={15}/> Atualizar inventário</button>
    </div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(125px,1fr))',gap:9,margin:'14px 0'}}>
      {[['Ativos',stats.assets],['POPs',stats.pops],['CEOs / caixas',stats.ceos],['Cabos de fibra',stats.fibers],['Enlaces PTP',stats.ptp],['Fichas antigas',stats.links]].map(([label,value])=><div key={label} style={card}><div style={{fontSize:12,opacity:.72}}>{label}</div><div style={{fontSize:23,fontWeight:800,marginTop:3}}>{value}</div></div>)}
    </div>
    <h4 style={{margin:'16px 0 9px'}}>Acessar ferramentas da rede</h4>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:9}}>
      {actions.map(({title,desc,icon:Icon,target,count})=><button key={title} type="button" style={button} onClick={()=>go(target)}>
        <span style={{display:'flex',gap:11,alignItems:'flex-start'}}><Icon size={19} style={{flexShrink:0,marginTop:2,color:'var(--accent, #2563eb)'}}/><span><span style={{display:'block'}}>{title}</span><span style={{display:'block',fontSize:12,fontWeight:400,opacity:.75,marginTop:4,lineHeight:1.45}}>{desc}</span><span style={{display:'block',fontSize:11,opacity:.65,marginTop:7}}>{count}</span></span></span><ArrowRight size={16}/>
      </button>)}
    </div>
    <div style={{...card,marginTop:12,display:'flex',gap:10,alignItems:'flex-start'}}>
      <Server size={18} style={{flexShrink:0,marginTop:2}}/><div><b>Como deve funcionar</b><div style={{fontSize:12,opacity:.78,marginTop:4,lineHeight:1.5}}>Cada elemento deve ter um vínculo com o inventário real. Ao selecionar uma CEO, POP, switch, DIO ou enlace, a engenharia deve mostrar os cabos, fibras, portas, SFPs e medições relacionados. Os módulos existentes são os pontos de operação; esta tela passa a ser apenas o painel de acesso e visão geral.</div></div>
    </div>
  </section>;
}
