import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from './api.js';
import { RefreshCw, Server, RadioTower, Search, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';

const API=(import.meta.env.VITE_API_URL||'https://sl-monitor-development.up.railway.app').replace(/\/$/,'');
const BRANDS=['Todas','ZTE','Huawei','FiberHome'];
const ONU_FILTERS=['TODOS','ONLINE','OFFLINE','LOS','DYING_GASP','SEM ESTADO'];
function onuState(item){
 const label=(String(item.name||'')+' '+String(item.key||'')).toLowerCase();
 const value=String(item.value??'').trim().toLowerCase();
 if(/dying.?gasp|dgi/.test(label)) return 'DYING_GASP';
 if(/(^|[^a-z])los(i)?([^a-z]|$)|loss.?of.?signal/.test(label)) return 'LOS';
 if(/offline|last_offline_reason|lastoffline/.test(label)) return 'OFFLINE';
 if(/online/.test(label)) return 'ONLINE';
 if(/onu.*(status|state)|(status|state).*onu|phase_state/.test(label)){
  if(['1','up','online','active','ativo','working'].includes(value)) return 'ONLINE';
  if(['0','2','down','offline','inactive','inativo','los'].includes(value)) return 'OFFLINE';
 }
 return 'SEM ESTADO';
}
function stateLabel(state){return ({ONLINE:'ONLINE',OFFLINE:'OFFLINE',LOS:'LOS',DYING_GASP:'DYING GASP','SEM ESTADO':'SEM ESTADO'})[state]||state;}

export default function OltMonitoring(){
 const [olts,setOlts]=useState([]),[brand,setBrand]=useState('Todas'),[search,setSearch]=useState('');
 const [loading,setLoading]=useState(false),[error,setError]=useState(''),[connected,setConnected]=useState(false);
 const [lastSeen,setLastSeen]=useState(null),[expanded,setExpanded]=useState({}),[onuFilter,setOnuFilter]=useState({});
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  try{
   const response=await apiFetch(API+'/api/v1/integrations/zabbix/olts');
   const data=await response.json();
   if(!response.ok)throw new Error(data.detail||'Falha ao consultar descoberta de OLTs no Zabbix.');
   setOlts(data.olts||[]);setConnected(Boolean(data.connected));setLastSeen(data.last_connector_seen||null);
  }catch(e){setError(e.message||'Não foi possível carregar o monitoramento de OLT.');}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{load();},[load]);
 const shown=useMemo(()=>olts.filter(o=>(brand==='Todas'||o.brand===brand)&&[o.name,o.host,...o.management_ips].join(' ').toLowerCase().includes(search.toLowerCase())),[olts,brand,search]);
 const counts=Object.fromEntries(['ZTE','Huawei','FiberHome'].map(b=>[b,olts.filter(o=>o.brand===b).length]));
 const toggle=id=>setExpanded(v=>({...v,[id]:!v[id]}));
 const renderItems=(title,items)=> <div className="olt-detail-group"><h4>{title} <small>({items.length})</small></h4>{items.length?<div className="module-list">{items.map((item,i)=><div className="module-row" key={item.itemid||item.key||i}><div><b>{item.name||item.key||'Item sem nome'}</b><small style={{display:'block',opacity:.7}}>{item.key||''}</small></div><span>{item.value??'Sem valor'} {item.units||''}</span></div>)}</div>:<p className="module-message">Nenhum item correspondente recebido do Zabbix.</p>}</div>;
 return <section className="panel module-view olt-monitor">
  <div className="panel-head"><div><span className="tag">ZABBIX • SOMENTE LEITURA</span><h2>Monitoramento de OLT</h2><p>Descoberta de OLTs e inventário óptico a partir dos dados enviados pelo Zabbix 4.4.</p></div><button className="refresh" onClick={load} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
  {error&&<div className="error-banner"><AlertTriangle size={16}/>{error}</div>}
  <div className="monitoring-summary"><div><b>{olts.length}</b><span>OLTs IDENTIFICADAS</span></div><div><b>{counts.ZTE}</b><span>ZTE</span></div><div><b>{counts.Huawei}</b><span>HUAWEI</span></div><div><b>{counts.FiberHome}</b><span>FIBERHOME</span></div><div><b>{olts.reduce((n,o)=>n+o.counts.discovery_rules,0)}</b><span>REGRAS LLD</span></div></div>
  <div className="panel-head" style={{marginTop:22}}><div><h3>Equipamentos encontrados</h3><p>Abra uma OLT para consultar os itens descobertos.</p></div><span className={'tag '+(connected?'good':'warn')}>{connected?'CONECTOR CONECTADO':'AGUARDANDO CONECTOR'}</span></div>
  <div className="engineering-toolbar" style={{marginBottom:14}}><label className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar OLT ou IP..."/></label><label className="filter-box"><span>Fabricante</span><select value={brand} onChange={e=>setBrand(e.target.value)}>{BRANDS.map(b=><option key={b}>{b}</option>)}</select></label></div>
  {loading&&!olts.length?<p className="module-message">Consultando itens e regras de descoberta do Zabbix...</p>:shown.length?shown.map(o=><article className="olt-device-card" key={o.hostid}>
   <button className="olt-device-head" onClick={()=>toggle(o.hostid)}>{expanded[o.hostid]?<ChevronDown size={18}/>:<ChevronRight size={18}/>}<Server size={18}/><span><b>{o.name}</b><small>{o.brand} • {o.management_ips.join(', ')||'IP não informado'} • Host ID {o.hostid}</small></span><span className="olt-device-count">{o.counts.discovery_rules} regras LLD</span></button>
   {expanded[o.hostid]&&<div className="olt-device-body">
    <div className="monitoring-summary olt-inventory-summary"><div title="Quantidade de itens do Zabbix relacionados a placas, slots e CPU. Não representa necessariamente placas físicas únicas."><b>{o.counts.boards}</b><span>ITENS PLACA/CPU</span></div><div title="Quantidade de itens do Zabbix relacionados a PON/GPON/EPON. Uma mesma porta pode gerar vários itens; não representa portas físicas únicas."><b>{o.counts.pon_items}</b><span>ITENS DE PON</span></div><div title="Quantidade de itens do Zabbix relacionados a ONU/ONT. Uma mesma ONU pode gerar vários itens; não representa ONUs físicas únicas."><b>{o.counts.onu_items}</b><span>ITENS DE ONU</span></div></div>
    <p className="module-message olt-count-disclaimer">Atenção: estes números são itens de monitoramento recebidos do Zabbix, não inventário físico. A contagem real de placas, portas PON e ONUs únicas depende de identificadores de descoberta (LLD) consistentes; não exibimos estimativas como se fossem quantidades reais.</p>
    {(()=>{
     const states=o.onu_items.map(item=>({item,state:onuState(item)}));
     const totals=Object.fromEntries(ONU_FILTERS.slice(1).map(k=>[k,states.filter(x=>x.state===k).length]));
     const selected=onuFilter[o.hostid]||'TODOS';
     return <div className="olt-onu-quick-filter"><div className="olt-onu-quick-counts">
      <div className="onu-status-tile onu-status-online"><b>{totals.ONLINE}</b><span><i/>ONLINE</span></div><div className="onu-status-tile onu-status-offline"><b>{totals.OFFLINE}</b><span><i/>OFFLINE</span></div><div className="onu-status-tile onu-status-los"><b>{totals.LOS}</b><span><i/>LOS</span></div><div className="onu-status-tile onu-status-dying"><b>{totals.DYING_GASP}</b><span><i/>DYING GASP</span></div>
     </div><label className="filter-box"><span>Filtrar clientes por estado</span><select value={selected} onChange={e=>setOnuFilter(v=>({...v,[o.hostid]:e.target.value}))}>{ONU_FILTERS.map(k=><option key={k} value={k}>{k==='TODOS'?'Todos os estados':stateLabel(k)}</option>)}</select></label></div>;
    })()}

    <div className="olt-detail-group">
     <h4>ONUs e clientes <small>({o.onu_items.length} itens recebidos)</small></h4>
     {(()=>{
      const selected=onuFilter[o.hostid]||'TODOS';
      const filtered=o.onu_items.map(item=>({item,state:onuState(item)})).filter(x=>selected==='TODOS'||x.state===selected);
      return filtered.length?<div className="module-list">{filtered.map(({item,state},i)=><div className="module-row" key={item.itemid||item.key||i}>
       <div><b>{item.name||item.key||'ONU sem identificação'}</b><small style={{display:'block',opacity:.7}}>{item.key||''}</small></div>
       <span><b className={'olt-onu-state state-'+state.toLowerCase().replace('_','-')}>{stateLabel(state)}</b> · {item.value??'Sem valor'} {item.units||''}</span>
      </div>)}</div>:<p className="module-message">Nenhum item encontrado para esse estado.</p>;
     })()}
    </div>
    {renderItems('Placas e CPU',o.boards)}
    {renderItems('Portas e métricas PON',o.pon_items)}
    {renderItems('Regras de descoberta',o.discovery_rules.map(r=>({itemid:r.itemid,name:r.name,key:r.key_,value:r.delay,units:'intervalo'})))}
   </div>}
  </article>):<div className="module-message" style={{padding:22,textAlign:'center'}}><RadioTower size={28}/><p>{loading?'Carregando...':'Nenhuma OLT identificada com esse filtro nos dados recebidos.'}</p><small>O conector precisa enviar o novo snapshot com regras LLD.</small></div>}
  <p className="module-message" style={{marginTop:18}}>Os filtros separam os estados identificáveis nos itens recebidos. Contagens não identificadas permanecem em “Sem estado”; nenhum cliente é contado como online/offline por suposição.</p>
  <small className="module-message">Última comunicação do conector: {lastSeen?new Date(lastSeen).toLocaleString('pt-BR'):'não informada'}</small>
 </section>;
}
