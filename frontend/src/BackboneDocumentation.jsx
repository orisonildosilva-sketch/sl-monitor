import React, { useMemo, useState } from 'react';
import { apiFetch } from './api.js';
const API=(import.meta.env.VITE_API_URL||'https://sl-monitor-development.up.railway.app').replace(/\/$/,'');
import { Cable, MapPin, Network, Server, Activity, Route, Boxes, Radio, ArrowRight, RefreshCw } from 'lucide-react';

const card = { border:'1px solid var(--border-color, rgba(128,128,128,.22))', borderRadius:12, padding:14, background:'var(--card-bg, transparent)' };
const button = { display:'inline-flex', alignItems:'center', justifyContent:'space-between', gap:10, width:'100%', padding:'12px 14px', border:'1px solid var(--border-color, rgba(128,128,128,.25))', borderRadius:10, background:'var(--card-bg, transparent)', color:'inherit', cursor:'pointer', textAlign:'left', fontWeight:700 };
function go(id){ document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'}); }

export default function BackboneDocumentation({docs=[],assets=[],onReload=()=>{}}) {
  const [managementAssetId,setManagementAssetId]=useState('');
  const [managementForm,setManagementForm]=useState({});
  const [managementBusy,setManagementBusy]=useState(false);
  const [managementMessage,setManagementMessage]=useState('');
  const [managementHistory,setManagementHistory]=useState([]);
  const [historyLoading,setHistoryLoading]=useState(false);
  const selectedManagementAsset=assets.find(item=>String(item.id)===String(managementAssetId));
  const managementKind=selectedManagementAsset?.asset_type==='POP'?'POP':'ROUTE';
  const loadManagementAsset=(id)=>{
    setManagementAssetId(id);
    const item=assets.find(asset=>String(asset.id)===String(id));
    setManagementForm({...((item?.properties||{}).sl_monitor_360||{})});
    setManagementMessage('');
    setManagementHistory([]);
    if(id){
      setHistoryLoading(true);
      apiFetch(API+'/api/v1/network/engineering/assets/'+id+'/history')
        .then(response=>response.ok?response.json():Promise.reject(new Error('Histórico indisponível.')))
        .then(result=>setManagementHistory(result.items||[]))
        .catch(()=>setManagementHistory([]))
        .finally(()=>setHistoryLoading(false));
    }
  };
  const saveManagement=async()=>{
    if(!selectedManagementAsset)return;
    setManagementBusy(true);setManagementMessage('');
    try{
      const response=await apiFetch(API+'/api/v1/network/engineering/assets/'+selectedManagementAsset.id,{
        method:'PATCH',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({code:selectedManagementAsset.code,name:selectedManagementAsset.name,
          properties:{sl_monitor_360:managementForm}})
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.detail||'Não foi possível salvar os detalhes.');
      setManagementMessage('Detalhes complementares salvos. Os dados geográficos e vínculos existentes foram preservados.');
      onReload();
    }catch(error){setManagementMessage(error.message||'Falha ao salvar.');}
    finally{setManagementBusy(false);}
  };
  const setManagementField=(key,value)=>setManagementForm(current=>({...current,[key]:value}));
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
      <p style={{margin:0}}>A engenharia conecta mapa, KMZ, CEOs, fibras, POPs, switches, DIOs, SFPs, documentação e histórico. Não é uma ficha isolada para preencher.</p></div>
      <button type="button" className="refresh" onClick={onReload}><RefreshCw size={15}/> Atualizar inventário</button>
    </div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(125px,1fr))',gap:9,margin:'14px 0'}}>
      {[['Ativos',stats.assets],['POPs',stats.pops],['CEOs / caixas',stats.ceos],['Cabos de fibra',stats.fibers],['Enlaces PTP',stats.ptp],['Fichas antigas',stats.links]].map(([label,value])=><div key={label} style={card}><div style={{fontSize:12,opacity:.72}}>{label}</div><div style={{fontSize:23,fontWeight:800,marginTop:3}}>{value}</div></div>)}
    </div>
    <div style={{...card,marginTop:14}}>
      <h4 style={{margin:'0 0 8px'}}>Gestão de Backbone · Cadastro complementar</h4>
      <p style={{fontSize:12,opacity:.75,margin:'0 0 12px'}}>Cadastre dados operacionais e administrativos dos POPs e das rotas. Nenhuma coordenada, geometria ou vínculo operacional será substituído.</p>
      <label style={{display:'block',fontSize:13,fontWeight:600}}>Selecionar POP ou rota existente
        <select style={{display:'block',width:'100%',marginTop:5,padding:9,borderRadius:8}} value={managementAssetId} onChange={event=>loadManagementAsset(event.target.value)}>
          <option value="">Selecione um elemento cadastrado</option>
          {assets.filter(item=>['POP','FIBER_CABLE','PTP_LINK'].includes(item.asset_type)).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(item=><option key={item.id} value={item.id}>{item.asset_type==='POP'?'POP':'ROTA'} · {item.code} · {item.name}</option>)}
        </select>
      </label>
      {selectedManagementAsset&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:9,marginTop:12}}>
        {(managementKind==='POP'?[
          ['address','Endereço'],['contact_name','Responsável / contato'],['contact_phone','Telefone'],['site_type','Tipo de POP'],['access_notes','Orientações de acesso'],['power_backup','Tipo de energia / autonomia'],['equipment_summary','Equipamentos instalados']
        ]:[
          ['origin','Origem / POP A'],['destination','Destino / POP B'],['installation_type','Tipo de instalação (aérea, subterrânea...)'],['ownership','Propriedade (própria, compartilhada, locada)'],['fiber_count','Quantidade de fibras'],['length_km','Extensão real (km)'],['cable_type','Tipo de cabo'],['route_reference','Referência / identificação da rota'],['maintenance_contact','Responsável pela manutenção']
        ]).map(([key,label])=><label key={key} style={{fontSize:12,fontWeight:600}}>{label}<input value={managementForm[key]??''} onChange={event=>setManagementField(key,event.target.value)} style={{display:'block',width:'100%',boxSizing:'border-box',marginTop:4,padding:9,borderRadius:7,border:'1px solid var(--border-color, #bbb)',background:'transparent',color:'inherit'}}/></label>)}
        <label style={{fontSize:12,fontWeight:600,gridColumn:'1/-1'}}>Observações adicionais<textarea rows={3} value={managementForm.notes??''} onChange={event=>setManagementField('notes',event.target.value)} style={{display:'block',width:'100%',boxSizing:'border-box',marginTop:4,padding:9,borderRadius:7,border:'1px solid var(--border-color, #bbb)',background:'transparent',color:'inherit'}}/></label>
        <div style={{gridColumn:'1/-1',display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}>
          <button type="button" className="refresh" disabled={managementBusy} onClick={saveManagement}>{managementBusy?'Salvando...':'Salvar informações complementares'}</button>
          {managementMessage&&<span role="status" style={{fontSize:12}}>{managementMessage}</span>}
        </div>
        <div style={{gridColumn:'1/-1',borderTop:'1px solid var(--border-color, #bbb)',paddingTop:12,marginTop:4}}>
          <b style={{fontSize:13}}>Histórico de alterações</b>
          <div style={{fontSize:12,opacity:.7,margin:'4px 0 8px'}}>Registro de quem alterou e dos dados modificados. O histórico começa a ser preenchido a partir desta versão.</div>
          {historyLoading?<span style={{fontSize:12}}>Carregando histórico...</span>:managementHistory.length===0?<span style={{fontSize:12,opacity:.7}}>Nenhuma alteração registrada ainda.</span>:<div style={{display:'grid',gap:7}}>
            {managementHistory.map(item=><div key={item.id} style={{padding:9,border:'1px solid var(--border-color, #bbb)',borderRadius:8,fontSize:12}}>
              <b>{item.username}</b> · {new Date(item.created_at).toLocaleString('pt-BR')}
              <div style={{opacity:.8,marginTop:4,overflowWrap:'anywhere'}}>{Object.entries(item.changes||{}).map(([field,change])=>field==='properties'?'Dados complementares atualizados':field+' atualizado').join(' · ')}</div>
            </div>)}
          </div>}
        </div>
      </div>}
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
