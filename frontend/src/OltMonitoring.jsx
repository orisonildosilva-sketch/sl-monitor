import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from './api.js';
import { RefreshCw, Server, RadioTower, Activity, Search, AlertTriangle } from 'lucide-react';

const API=(import.meta.env.VITE_API_URL||'https://sl-monitor-development.up.railway.app').replace(/\/$/,'');
const BRANDS=['Todas','ZTE','Huawei','FiberHome'];
const brandOf=value=>{
  const s=String(value||'').toLowerCase().replace(/[\s_-]/g,'');
  if(s.includes('fiberhome')||s.includes('fiberhome')) return 'FiberHome';
  if(s.includes('huawei')) return 'Huawei';
  if(s.includes('zte')) return 'ZTE';
  return 'Não identificada';
};
const hostText=h=>[h.name,h.host,h.description,...(h.groups||[]).map(g=>typeof g==='string'?g:g?.name)].filter(Boolean).join(' ');

export default function OltMonitoring(){
 const [hosts,setHosts]=useState([]),[optics,setOptics]=useState([]),[brand,setBrand]=useState('Todas');
 const [search,setSearch]=useState(''),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const [connected,setConnected]=useState(false),[lastSeen,setLastSeen]=useState(null);
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  try{
   const [hr,or]=await Promise.all([
    apiFetch(API+'/api/v1/integrations/zabbix/hosts'),
    apiFetch(API+'/api/v1/integrations/zabbix/optical-items')
   ]);
   const [hd,od]=await Promise.all([hr.json(),or.json()]);
   if(!hr.ok)throw new Error(hd.detail||'Falha ao consultar equipamentos do Zabbix.');
   if(!or.ok)throw new Error(od.detail||'Falha ao consultar itens ópticos do Zabbix.');
   setHosts(hd.hosts||[]);setOptics(od.items||[]);
   setConnected(Boolean(hd.connected));setLastSeen(hd.last_connector_seen||od.last_connector_seen||null);
  }catch(e){setError(e.message||'Não foi possível carregar o monitoramento de OLT.');}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{load();},[load]);
 const olts=useMemo(()=>hosts.map(h=>({...h,brand:brandOf(hostText(h))})).filter(h=>h.brand!=='Não identificada'&&(/olt|pon|gpon|epon/i.test(hostText(h))||h.brand!=='Não identificada')), [hosts]);
 const shown=olts.filter(h=>(brand==='Todas'||h.brand===brand)&&hostText(h).toLowerCase().includes(search.toLowerCase()));
 const opticalCount=optics.filter(x=>olts.some(h=>String(h.hostid)===String(x.hostid))).length;
 const brandCounts=Object.fromEntries(['ZTE','Huawei','FiberHome'].map(b=>[b,olts.filter(h=>h.brand===b).length]));
 return <section className="panel module-view olt-monitor">
  <div className="panel-head"><div><span className="tag">MÓDULO INICIAL • DEV</span><h2>Monitoramento de OLT</h2><p>Visão inicial das OLTs ZTE, Huawei e FiberHome usando a integração Zabbix já existente.</p></div><button className="refresh" onClick={load} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
  {error&&<div className="error-banner"><AlertTriangle size={16}/>{error}</div>}
  <div className="monitoring-summary">
   <div><b>{olts.length}</b><span>OLTs IDENTIFICADAS</span></div>
   <div><b>{brandCounts.ZTE}</b><span>ZTE</span></div>
   <div><b>{brandCounts.Huawei}</b><span>HUAWEI</span></div>
   <div><b>{brandCounts.FiberHome}</b><span>FIBERHOME</span></div>
   <div><b>{opticalCount}</b><span>ITENS ÓPTICOS</span></div>
  </div>
  <div className="panel-head" style={{marginTop:22}}><div><h3>Equipamentos encontrados</h3><p>Selecione o fabricante ou pesquise pelo nome do equipamento.</p></div><span className={'tag '+(connected?'good':'warn')}>{connected?'CONECTOR CONECTADO':'AGUARDANDO CONECTOR'}</span></div>
  <div className="engineering-toolbar" style={{marginBottom:14}}>
   <label className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar OLT, nome ou IP..."/></label>
   <label className="filter-box"><span>Fabricante</span><select value={brand} onChange={e=>setBrand(e.target.value)}>{BRANDS.map(b=><option key={b}>{b}</option>)}</select></label>
  </div>
  {loading&&!hosts.length?<p className="module-message">Consultando a API existente...</p>:shown.length?<div className="module-list">{shown.map(h=><div className="module-row" key={h.hostid||h.host}>
    <div style={{display:'flex',alignItems:'center',gap:12}}><span className="device-icon"><Server size={17}/></span><div><b>{h.name||h.host||'OLT sem nome'}</b><small style={{display:'block',opacity:.7}}>{h.brand} • {h.management_ips?.join(', ')||'IP não informado'} • ID {h.hostid||'—'}</small></div></div>
    <span className={h.reachability==='UP'?'good':h.reachability==='DOWN'?'red-text':'warn'}>{h.reachability==='UP'?'ALCANÇÁVEL':h.reachability==='DOWN'?'SEM ALCANCE':'SEM CONFIRMAÇÃO'}</span>
   </div>)}</div>:<div className="module-message" style={{padding:22,textAlign:'center'}}><RadioTower size={28}/><p>Nenhuma OLT identificada com esse filtro nos dados recebidos do Zabbix.</p><small>Confira se os nomes ou grupos dos hosts contêm ZTE, Huawei ou FiberHome.</small></div>}
  <div className="backbone-cards" style={{marginTop:22}}>
   <article><h3><Activity size={17}/> Portas PON</h3><b>—</b><p>Aguardando identificação dos itens PON no snapshot do conector.</p></article>
   <article><h3><Server size={17}/> ONUs online / offline</h3><b>— / —</b><p>Estado ainda não confirmado pelos dados disponíveis. Não serão estimados números.</p></article>
   <article><h3><Activity size={17}/> Potência óptica RX/TX</h3><b>{opticalCount} itens</b><p>Itens ópticos existentes detectados; associação detalhada por porta será validada na próxima etapa.</p></article>
  </div>
  <p className="module-message" style={{marginTop:18}}>Fonte: API atual do SL Monitor e conector Zabbix existente, somente leitura. O status de alcance do equipamento não representa o estado das ONUs. Contagens de PON e ONU permanecerão indisponíveis até confirmarmos as chaves e os valores enviados pelo Zabbix.</p>
  <small className="module-message">Última comunicação do conector: {lastSeen?new Date(lastSeen).toLocaleString('pt-BR'):'não informada'}</small>
 </section>;
}
