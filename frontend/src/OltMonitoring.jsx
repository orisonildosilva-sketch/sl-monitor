import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from './api.js';
import { RefreshCw, Server, RadioTower, Activity, Search, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';

const API=(import.meta.env.VITE_API_URL||'https://sl-monitor-development.up.railway.app').replace(/\\/$/,'');
const BRANDS=['Todas','ZTE','Huawei','FiberHome'];
const stamp=value=>value?new Date(Number(value)*1000).toLocaleString('pt-BR'):'—';

export default function OltMonitoring(){
 const [olts,setOlts]=useState([]),[brand,setBrand]=useState('Todas'),[search,setSearch]=useState('');
 const [loading,setLoading]=useState(false),[error,setError]=useState(''),[connected,setConnected]=useState(false);
 const [lastSeen,setLastSeen]=useState(null),[expanded,setExpanded]=useState({});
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
  <div className="panel-head"><div><span className="tag">ZABBIX • SOMENTE LEITURA</span><h2>Monitoramento de OLT</h2><p>Descoberta de equipamentos, placas, portas PON e ONUs conforme os itens reais do Zabbix 4.4.</p></div><button className="refresh" onClick={load} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
  {error&&<div className="error-banner"><AlertTriangle size={16}/>{error}</div>}
  <div className="monitoring-summary"><div><b>{olts.length}</b><span>OLTs IDENTIFICADAS</span></div><div><b>{counts.ZTE}</b><span>ZTE</span></div><div><b>{counts.Huawei}</b><span>HUAWEI</span></div><div><b>{counts.FiberHome}</b><span>FIBERHOME</span></div><div><b>{olts.reduce((n,o)=>n+o.counts.discovery_rules,0)}</b><span>REGRAS LLD</span></div></div>
  <div className="panel-head" style={{marginTop:22}}><div><h3>Equipamentos encontrados</h3><p>Abra uma OLT para consultar os itens descobertos.</p></div><span className={'tag '+(connected?'good':'warn')}>{connected?'CONECTOR CONECTADO':'AGUARDANDO CONECTOR'}</span></div>
  <div className="engineering-toolbar" style={{marginBottom:14}}><label className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar OLT ou IP..."/></label><label className="filter-box"><span>Fabricante</span><select value={brand} onChange={e=>setBrand(e.target.value)}>{BRANDS.map(b=><option key={b}>{b}</option>)}</select></label></div>
  {loading&&!olts.length?<p className="module-message">Consultando itens e regras de descoberta do Zabbix...</p>:shown.length?shown.map(o=><article className="olt-device-card" key={o.hostid}>
   <button className="olt-device-head" onClick={()=>toggle(o.hostid)}>{expanded[o.hostid]?<ChevronDown size={18}/>:<ChevronRight size={18}/>}<Server size={18}/><span><b>{o.name}</b><small>{o.brand} • {o.management_ips.join(', ')||'IP não informado'} • Host ID {o.hostid}</small></span><span className="olt-device-count">{o.counts.discovery_rules} regras LLD</span></button>
   {expanded[o.hostid]&&<div className="olt-device-body">
    <div className="monitoring-summary"><div><b>{o.counts.boards}</b><span>ITENS DE PLACA/CPU</span></div><div><b>{o.counts.pon_items}</b><span>ITENS PON</span></div><div><b>{o.counts.onu_items}</b><span>ITENS ONU</span></div></div>
    {renderItems('Regras de descoberta',o.discovery_rules.map(r=>({itemid:r.itemid,name:r.name,key:r.key_,value:r.delay,units:'intervalo'})))}
    {renderItems('Placas e CPU',o.boards)}{renderItems('Portas e métricas PON',o.pon_items)}{renderItems('ONUs e clientes',o.onu_items)}
   </div>}
  </article>):<div className="module-message" style={{padding:22,textAlign:'center'}}><RadioTower size={28}/><p>{loading?'Carregando...':'Nenhuma OLT identificada com esse filtro nos dados recebidos.'}</p><small>O conector precisa enviar o novo snapshot com regras LLD.</small></div>}
  <p className="module-message" style={{marginTop:18}}>Os dados exibidos são lidos do Zabbix, sem comandos de alteração. Online/offline e níveis RX serão apresentados quando os itens descobertos correspondentes estiverem no snapshot.</p>
  <small className="module-message">Última comunicação do conector: {lastSeen?new Date(lastSeen).toLocaleString('pt-BR'):'não informada'}</small>
 </section>;
}
