import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from './api.js';
import { RefreshCw, Server, RadioTower, Search, AlertTriangle, ChevronDown, ChevronRight, Activity, Thermometer, Cpu, Clock3, Wifi, WifiOff } from 'lucide-react';

const API=(import.meta.env.VITE_API_URL||'https://sl-monitor-development.up.railway.app').replace(/\/$/,'');
const BRANDS=['Todas','ZTE','Huawei','FiberHome'];
const ONU_FILTERS=['TODOS','ONLINE','OFFLINE','LOS','DYING_GASP','SEM ESTADO'];
const css = `
.olt-status-dashboard{display:grid;gap:16px}.olt-status-top{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}.olt-status-metric{background:#111827;border:1px solid #263449;border-radius:10px;padding:12px;min-width:0}.olt-status-metric span{display:block;color:#9caec3;font-size:10px;font-weight:800;letter-spacing:.06em}.olt-status-metric strong{display:block;color:#f8fafc;font-size:clamp(20px,2vw,30px);margin-top:5px}.olt-status-metric small{color:#9caec3;font-size:11px}.olt-status-section{background:#0c1422;border:1px solid #263449;border-radius:12px;padding:13px}.olt-status-section h3{margin:0 0 12px;font-size:14px;letter-spacing:.04em}.olt-status-pon-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.olt-status-pon{border:1px solid #334155;border-radius:11px;padding:13px;background:#172536;min-height:94px;display:grid;gap:9px}.olt-status-pon-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.olt-status-pon b{display:block;font-size:15px}.olt-status-pon strong{display:inline-flex;align-items:center;border-radius:999px;padding:4px 10px;font-size:11px;letter-spacing:.03em}.olt-status-pon-counts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;font-size:11px}.olt-status-pon-counts span{white-space:nowrap}.olt-status-pon-counts .olt-status-offline-count{font-weight:800}.olt-status-pon-counts .olt-status-offline-count.has-offline,.olt-status-pon-counts .olt-status-offline-count.has-offline b{color:#f87171}.olt-status-pon-counts .olt-status-offline-count.no-offline,.olt-status-pon-counts .olt-status-offline-count.no-offline b{color:#ffffff}.olt-status-pon-counts b{display:inline;font-size:13px;margin-left:3px}.olt-status-pon.up{background:linear-gradient(145deg,#064e2b,#075c31);border-color:#16a34a;color:#dcfce7}.olt-status-pon.up strong{background:#00e44f;color:#052e16}.olt-status-pon.down{background:linear-gradient(145deg,#641b25,#7f1d1d);border-color:#ef4444;color:#fee2e2}.olt-status-pon.down strong{background:#ef4444;color:#fff}.olt-status-pon.empty{background:#713f12;border-color:#eab308;color:#fef9c3}.olt-status-pon.empty strong{background:#eab308;color:#422006}.olt-status-pon.unknown{background:#253247;color:#cbd5e1}.olt-status-pon.unknown strong{background:#475569;color:#fff}.olt-status-hardware{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.olt-status-hardware>div{background:#172536;border-radius:9px;padding:11px;border:1px solid #334155}.olt-status-hardware span{display:block;color:#9caec3;font-size:10px}.olt-status-hardware b{display:block;color:#f8fafc;font-size:16px;margin-top:5px}.olt-status-note{color:#9caec3;font-size:11px;margin:10px 0 0}.olt-status-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:#9caec3;font-size:11px}.olt-status-dot{width:7px;height:7px;border-radius:50%;display:inline-block;background:#22c55e}.olt-status-online{color:#86efac}.olt-status-offline{color:#fca5a5}@media(max-width:760px){.olt-status-top{grid-template-columns:repeat(2,minmax(0,1fr))}.olt-status-pon-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.olt-status-hardware{grid-template-columns:1fr}}
`;
function onuState(item){
 const label=(String(item.name||'')+' '+String(item.key||'')).toLowerCase(),value=String(item.value??'').trim().toLowerCase();
 if(/dying.?gasp|dgi/.test(label)) return 'DYING_GASP';
 if(/(^|[^a-z])los(i)?([^a-z]|$)|loss.?of.?signal/.test(label)) return 'LOS';
 if(/offline|last_offline_reason|lastoffline/.test(label)) return 'OFFLINE';
 if(/online/.test(label)) return 'ONLINE';
 if(/onu.*(status|state)|(status|state).*onu|phase_state/.test(label)){if(['1','up','online','active','ativo','working'].includes(value))return 'ONLINE';if(['0','2','down','offline','inactive','inativo','los'].includes(value))return 'OFFLINE';}
 return 'SEM ESTADO';
}
function stateLabel(state){return ({ONLINE:'ONLINE',OFFLINE:'OFFLINE',LOS:'LOS',DYING_GASP:'DYING GASP','SEM ESTADO':'SEM ESTADO'})[state]||state;}
function valueOf(item){return String(item?.value??'').trim().toLowerCase();}
function metricNumber(item){const n=Number.parseFloat(String(item?.value??'').replace(',','.'));return Number.isFinite(n)?n:null;}
function ponState(item){
 const label=(String(item.name||'')+' '+String(item.key||'')).toLowerCase(),v=valueOf(item);
 // Alarmes/contadores LOS e Dying Gasp não representam, isoladamente, o estado administrativo/operacional da porta.
 if(/los|dying.?gasp|alert|alarm|offline.?onu|online.?onu|onu.?count|onu.?number/.test(label))return 'unknown';
 const isStatus=/(^|[^a-z])(operational.?status|oper.?status|pon.?status|status.?pon|port.?status|interface.?status|state)([^a-z]|$)/.test(label)||/(status|state)/.test(label);
 if(!isStatus)return 'unknown';
 if(/empty|vazia|no.?onu|zero.?onu/.test(label+' '+v)||v==='empty')return 'empty';
 if(['1','up','online','1.0','working','active'].includes(v))return 'up';
 if(['0','down','offline','2','los'].includes(v))return 'down';
 return 'unknown';
}
function getOnuIdentity(item){const raw=String(item.name||'')+' '+String(item.key||'');const m=raw.match(/(?:onu|ont)[^0-9]{0,12}(\d+(?:[/:]\d+){1,4})/i);return m?m[1].replace(/\s/g,''):null;}
function getPonName(item){const s=String(item.name||'')+' '+String(item.key||'');const m=s.match(/(?:gpon|epon|pon)[^0-9]{0,12}(\d+(?:[/:]\d+){1,3})/i)||s.match(/(\d+(?:[/:]\d+){1,3})/);return m?('PON '+m[1].replace(/\s/g,'')):s.trim().slice(0,34)||'PON sem identificação';}
function ponOnuCounterKind(item){const label=(String(item.name||'')+' '+String(item.key||'')).toLowerCase();if(!/(pon|gpon|epon)/.test(label)||!/(onu|ont)/.test(label))return null;if(/offline/.test(label))return 'offline';if(/online/.test(label))return 'online';return null;}
function Dashboard({olt}){
 const [ponFilter,setPonFilter]=useState('TODOS');
 const boards=olt.boards||[],pons=olt.pon_items||[],onus=olt.onu_items||[];
 const counterItems=onus.filter(item=>ponOnuCounterKind(item));
 const physicalOnus=onus.filter(item=>!ponOnuCounterKind(item));
 const states=physicalOnus.map(onuState),online=states.filter(s=>s==='ONLINE').length,offline=states.filter(s=>s==='OFFLINE').length,los=states.filter(s=>s==='LOS').length,dying=states.filter(s=>s==='DYING_GASP').length;
 const all=[...boards,...pons,...onus],cpu=all.filter(x=>/cpu/i.test(String(x.name)+' '+String(x.key))).slice(0,4),temps=all.filter(x=>/temp|temperatura/i.test(String(x.name)+' '+String(x.key))).slice(0,4);
 const ponMap=new Map();for(const item of pons){const name=getPonName(item);if(!ponMap.has(name))ponMap.set(name,{name,state:'unknown',items:0,totalOnus:0,onlineOnus:0,offlineOnus:0,statusItems:[],counterSeen:{online:false,offline:false}});const p=ponMap.get(name);p.items++;const st=ponState(item);if(st!=='unknown')p.statusItems.push(st);}
 for(const item of counterItems){const name=getPonName(item),p=ponMap.get(name),kind=ponOnuCounterKind(item),value=metricNumber(item);if(!p||value===null)continue;p[kind+'Onus']=Math.max(0,Math.trunc(value));p.counterSeen[kind]=true;}
 for(const p of ponMap.values()){const explicit=p.statusItems;if(p.counterSeen.online||p.counterSeen.offline)p.totalOnus=p.onlineOnus+p.offlineOnus;if(explicit.includes('down'))p.state='down';else if(p.counterSeen.online&&p.onlineOnus===0&&p.totalOnus>0)p.state='down';else if(p.counterSeen.online&&p.onlineOnus>0)p.state='up';else if(explicit.includes('up'))p.state='up';else if(explicit.includes('empty'))p.state='empty';}
 const seenOnus=new Map();for(const item of physicalOnus){const name=getPonName(item);const pon=ponMap.get(name);const identity=getOnuIdentity(item);if(!pon||!identity)continue;const state=onuState(item);const key=name+'|'+identity;const previous=seenOnus.get(key);if(!previous||previous==='SEM ESTADO'||state!=='SEM ESTADO')seenOnus.set(key,state);}for(const [key,state] of seenOnus){const name=key.split('|')[0],pon=ponMap.get(name);if(!pon)continue;if(!pon.counterSeen.online&&!pon.counterSeen.offline)pon.totalOnus++;if(state==='ONLINE'&&!pon.counterSeen.online)pon.onlineOnus++;else if(['OFFLINE','LOS','DYING_GASP'].includes(state)&&!pon.counterSeen.offline)pon.offlineOnus++;}
 const ponTiles=[...ponMap.values()];
 const visiblePonTiles=ponTiles.filter(p=>ponFilter==='TODOS'||(ponFilter==='VERDE'&&p.state==='up')||(ponFilter==='VERMELHO'&&p.state==='down'));
 return <div className="olt-status-dashboard">
  <style>{css}</style>
  <div className="olt-status-top">
   <div className="olt-status-metric"><span>ONUs PROVISIONADAS*</span><strong>{physicalOnus.length}</strong><small>Itens ONU recebidos</small></div>
   <div className="olt-status-metric"><span>ONU ONLINE*</span><strong className="olt-status-online">{online}</strong><small>Estado identificado</small></div>
   <div className="olt-status-metric"><span>ONU OFFLINE*</span><strong className="olt-status-offline">{offline}</strong><small>Estado identificado</small></div>
   <div className="olt-status-metric"><span>LOS / DYING GASP*</span><strong>{los+dying}</strong><small>{los} LOS · {dying} Dying Gasp</small></div>
  </div>
  <div className="olt-status-section"><h3>STATUS PORTA PON</h3><div className="olt-onu-quick-counts"><button className={'onu-status-tile onu-status-online '+(ponFilter==='VERDE'?'selected':'')} onClick={()=>setPonFilter(v=>v==='VERDE'?'TODOS':'VERDE')}><b>{ponTiles.filter(p=>p.state==='up').length}</b><span><i/>PAINÉIS VERDES · PON UP</span></button><button className={'onu-status-tile onu-status-offline '+(ponFilter==='VERMELHO'?'selected':'')} onClick={()=>setPonFilter(v=>v==='VERMELHO'?'TODOS':'VERMELHO')}><b>{ponTiles.filter(p=>p.state==='down').length}</b><span><i/>PAINÉIS VERMELHOS · PON DOWN</span></button><button className={'onu-status-tile '+(ponFilter==='TODOS'?'selected':'')} onClick={()=>setPonFilter('TODOS')}><b>{ponTiles.length}</b><span>TODAS AS PONs</span></button></div><p className="olt-status-note">Clique nos painéis verdes ou vermelhos para filtrar as portas PON.</p>{visiblePonTiles.length?<div className="olt-status-pon-grid">{visiblePonTiles.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})).map((p,i)=><div className={'olt-status-pon '+p.state} key={p.name+'-'+i}><div className="olt-status-pon-head"><b>{p.name}</b><strong>{p.state==='up'?'UP':p.state==='down'?'DOWN':p.state==='empty'?'PARCIAL':'SEM DADO'}</strong></div><div className="olt-status-pon-counts"><span>Total <b>{p.totalOnus}</b></span><span>Online <b>{p.onlineOnus}</b></span><span className={'olt-status-offline-count '+(p.offlineOnus>0?'has-offline':'no-offline')}>Offline <b>{p.offlineOnus}</b></span></div></div>)}</div>:<p className="module-message">Nenhuma PON corresponde ao filtro selecionado.</p>}<p className="olt-status-note">* A contagem por PON só é preenchida quando o nome/chave dos itens ONU e PON permitem associar a mesma porta. Caso contrário, o total pode ficar zero; não é estimado.</p></div>
  <div className="olt-status-section"><h3>STATUS DO EQUIPAMENTO</h3><div className="olt-status-hardware">
   <div><span><Cpu size={12} style={{display:'inline',marginRight:5}}/>CPU / SLOTS</span><b>{cpu.length?cpu.map(x=>x.value+' '+(x.units||'')).join(' · '):'Sem dado'}</b></div>
   <div><span><Thermometer size={12} style={{display:'inline',marginRight:5}}/>TEMPERATURA</span><b>{temps.length?temps.map(x=>x.value+' '+(x.units||'')).join(' · '):'Sem dado'}</b></div>
   <div><span><Activity size={12} style={{display:'inline',marginRight:5}}/>ITENS DE MONITORAMENTO</span><b>{all.length}</b></div>
  </div></div>
  <p className="olt-status-note">* Estes totais representam itens recebidos e estados identificados, não necessariamente ONUs físicas únicas. Não apresentamos contagens físicas estimadas como valores confirmados.</p>
 </div>;
}
export default function OltMonitoring(){
 const [olts,setOlts]=useState([]),[brand,setBrand]=useState('Todas'),[search,setSearch]=useState('');
 const [loading,setLoading]=useState(false),[error,setError]=useState(''),[connected,setConnected]=useState(false);
 const [lastSeen,setLastSeen]=useState(null),[expanded,setExpanded]=useState({}),[onuFilter,setOnuFilter]=useState({});
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  try{const response=await apiFetch(API+'/api/v1/integrations/zabbix/olts');const data=await response.json();if(!response.ok)throw new Error(data.detail||'Falha ao consultar OLTs no Zabbix.');setOlts(data.olts||[]);setConnected(Boolean(data.connected));setLastSeen(data.last_connector_seen||null);}
  catch(e){setError(e.message||'Não foi possível carregar o monitoramento de OLT.');}finally{setLoading(false);}
 },[]);
 useEffect(()=>{load();const timer=setInterval(load,15000);return()=>clearInterval(timer);},[load]);
 const shown=useMemo(()=>olts.filter(o=>(brand==='Todas'||o.brand===brand)&&[o.name,o.host,...(o.management_ips||[])].join(' ').toLowerCase().includes(search.toLowerCase())),[olts,brand,search]);
 const counts=Object.fromEntries(['ZTE','Huawei','FiberHome'].map(b=>[b,olts.filter(o=>o.brand===b).length]));
 const toggle=id=>setExpanded(v=>({...v,[id]:!v[id]}));
 const renderItems=(title,items)=><div className="olt-detail-group"><h4>{title} <small>({items.length})</small></h4>{items.length?<div className="module-list">{items.map((item,i)=><div className="module-row" key={item.itemid||item.key||i}><div><b>{item.name||item.key||'Item sem nome'}</b><small style={{display:'block',opacity:.7}}>{item.key||''}</small></div><span>{item.value??'Sem valor'} {item.units||''}</span></div>)}</div>:<p className="module-message">Nenhum item correspondente recebido do Zabbix.</p>}</div>;
 return <section className="panel module-view olt-monitor">
  <div className="panel-head"><div><span className="tag">ZABBIX • SOMENTE LEITURA</span><h2>Status da OLT</h2><p>Painel de saúde do equipamento, portas PON e clientes identificados pelo Zabbix.</p></div><button className="refresh" onClick={load} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
  {error&&<div className="error-banner"><AlertTriangle size={16}/>{error}</div>}
  <div className="monitoring-summary"><div><b>{olts.length}</b><span>OLTs IDENTIFICADAS</span></div><div><b>{counts.ZTE}</b><span>ZTE</span></div><div><b>{counts.Huawei}</b><span>HUAWEI</span></div><div><b>{counts.FiberHome}</b><span>FIBERHOME</span></div><div><b>{olts.reduce((n,o)=>n+(o.counts?.discovery_rules||0),0)}</b><span>REGRAS LLD</span></div></div>
  <div className="panel-head" style={{marginTop:22}}><div><h3>Equipamentos encontrados</h3><p>Selecione uma OLT para abrir o painel de status.</p></div><span className={'tag '+(connected?'good':'warn')}>{connected?'CONECTOR CONECTADO':'AGUARDANDO CONECTOR'}</span></div>
  <div className="engineering-toolbar" style={{marginBottom:14}}><label className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar OLT ou IP..."/></label><label className="filter-box"><span>Fabricante</span><select value={brand} onChange={e=>setBrand(e.target.value)}>{BRANDS.map(b=><option key={b}>{b}</option>)}</select></label></div>
  {loading&&!olts.length?<p className="module-message">Consultando dados do Zabbix...</p>:shown.length?shown.map(o=><article className="olt-device-card" key={o.hostid}>
   <button className="olt-device-head" onClick={()=>toggle(o.hostid)}>{expanded[o.hostid]?<ChevronDown size={18}/>:<ChevronRight size={18}/>}<Server size={18}/><span><b>{o.name}</b><small>{o.brand} • {(o.management_ips||[]).join(', ')||'IP não informado'} • Host ID {o.hostid}</small></span><span className="olt-device-count">{o.counts?.discovery_rules||0} regras LLD</span></button>
   {expanded[o.hostid]&&<div className="olt-device-body"><Dashboard olt={o}/>
    {(()=>{const states=(o.onu_items||[]).map(item=>({item,state:onuState(item)}));const totals=Object.fromEntries(ONU_FILTERS.slice(1).map(k=>[k,states.filter(x=>x.state===k).length]));const selected=onuFilter[o.hostid]||'TODOS';const filtered=states.filter(x=>selected==='TODOS'||(selected==='VERDE'?x.state==='ONLINE':selected==='VERMELHO'?['OFFLINE','LOS','DYING_GASP'].includes(x.state):x.state===selected));const greenCount=states.filter(x=>x.state==='ONLINE').length,redCount=states.filter(x=>['OFFLINE','LOS','DYING_GASP'].includes(x.state)).length;return <div className="olt-detail-group">
     <h4>FILTRO RÁPIDO DE ONUs</h4>
     <div className="olt-onu-quick-counts">
      <button className="onu-status-tile onu-status-online" onClick={()=>setOnuFilter(v=>({...v,[o.hostid]:'ONLINE'}))}><b>{totals.ONLINE}</b><span><i/>ONLINE</span></button>
      <button className="onu-status-tile onu-status-offline" onClick={()=>setOnuFilter(v=>({...v,[o.hostid]:'OFFLINE'}))}><b>{totals.OFFLINE}</b><span><i/>OFFLINE</span></button>
      <button className="onu-status-tile onu-status-los" onClick={()=>setOnuFilter(v=>({...v,[o.hostid]:'LOS'}))}><b>{totals.LOS}</b><span><i/>LOS</span></button>
      <button className="onu-status-tile onu-status-dying" onClick={()=>setOnuFilter(v=>({...v,[o.hostid]:'DYING_GASP'}))}><b>{totals.DYING_GASP}</b><span><i/>DYING GASP</span></button>
     </div>
     <label className="filter-box"><span>Filtrar clientes por estado</span><select value={['VERDE','VERMELHO'].includes(selected)?'TODOS':selected} onChange={e=>setOnuFilter(v=>({...v,[o.hostid]:e.target.value}))}>{ONU_FILTERS.map(k=><option key={k} value={k}>{k==='TODOS'?'Todos os estados':stateLabel(k)}</option>)}</select></label>
     <h4>ONUs E CLIENTES <small>({filtered.length} de {states.length} itens)</small></h4>
     {filtered.length?<div className="module-list">{filtered.map(({item,state},i)=><div className="module-row" key={item.itemid||item.key||i}><div><b>{item.name||item.key||'ONU sem identificação'}</b><small style={{display:'block',opacity:.7}}>{item.key||''}</small></div><span><b className={'olt-onu-state state-'+state.toLowerCase().replace('_','-')}>{stateLabel(state)}</b> · {item.value??'Sem valor'} {item.units||''}</span></div>)}</div>:<p className="module-message">Nenhuma ONU encontrada nesse estado.</p>}
    </div>;})()}
    {renderItems('Placas e CPU',o.boards||[])}{renderItems('Portas e métricas PON',o.pon_items||[])}{renderItems('Regras de descoberta',(o.discovery_rules||[]).map(r=>({itemid:r.itemid,name:r.name,key:r.key_,value:r.delay,units:'intervalo'})))}</div>}
  </article>):<div className="module-message" style={{padding:22,textAlign:'center'}}><RadioTower size={28}/><p>{loading?'Carregando...':'Nenhuma OLT identificada com esse filtro nos dados recebidos.'}</p><small>Verifique se o conector está enviando os dados.</small></div>}
  <div className="olt-status-bar" style={{marginTop:16}}><span className="olt-status-dot"/> Atualização automática a cada 15 segundos <span>·</span> Última comunicação do conector: {lastSeen?new Date(lastSeen).toLocaleString('pt-BR'):'não informada'}</div>
 </section>;
}
