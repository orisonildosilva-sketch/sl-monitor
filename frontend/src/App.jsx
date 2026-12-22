import React, { useEffect, useMemo, useRef, useState } from 'react';
import packageInfo from '../package.json';
import { apiFetch } from './api.js';
import NetworkEngineering from './NetworkEngineering.jsx';
import Wiki from './Wiki.jsx';
import RackDocumentation from './RackDocumentation.jsx';
import RadioModule from './RadioModule.jsx';
import OltMonitoring from './OltMonitoring.jsx';
import { loadGoogleMaps } from './googleMapsLoader.js';
import { MAP_PROVIDERS, getMapSettings, saveMapSettings, getProviderTile, applyGoogleBaseMap } from './mapProviders.js';
import { Activity, Cable, Server, ShieldCheck, AlertTriangle, RadioTower, RefreshCw, Wifi, Search, ChevronDown, Router, Network, Clock3, Menu, X, BookOpen, MapPin, Database, Download, LockKeyhole, Upload, History, ShieldAlert, CheckCircle2, FileCheck2, Boxes } from 'lucide-react';

const API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');


function FttxModule(){
 const [tab,setTab]=useState('overview'),[items,setItems]=useState([]),[loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [form,setForm]=useState({code:'',name:'',kind:'CTO',latitude:'',longitude:'',capacity:'16',used:'0',notes:''});
 const [plans,setPlans]=useState([]),[selectedBox,setSelectedBox]=useState(''),[editor,setEditor]=useState(null),[editorLoading,setEditorLoading]=useState(false);
 const [pickerOpen,setPickerOpen]=useState(false),[pickerSearch,setPickerSearch]=useState(''),[pickerStatus,setPickerStatus]=useState(''),[pickerLoading,setPickerLoading]=useState(false);
 const pickerMapEl=useRef(null),pickerMap=useRef(null),pickerMarker=useRef(null);
 const mapSettings=getMapSettings();
 const pickerKey=mapSettings.keys?.google||import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
 useEffect(()=>{
  if(!pickerOpen||!pickerMapEl.current)return;
  let cancelled=false,clickListener=null;
  (async()=>{
   try{
    const maps=await loadGoogleMaps(pickerKey);
    if(cancelled||!pickerMapEl.current)return;
    const center=form.latitude&&form.longitude?{lat:Number(form.latitude),lng:Number(form.longitude)}:{lat:-14.235,lng:-51.925};
    const map=new maps.Map(pickerMapEl.current,{center,zoom:form.latitude&&form.longitude?16:4,mapTypeControl:true,streetViewControl:false,fullscreenControl:true});
    pickerMap.current=map;
    if(form.latitude&&form.longitude)pickerMarker.current=new maps.Marker({map,position:center});
    clickListener=map.addListener('click',event=>{
     if(!event.latLng)return;
     const point={lat:event.latLng.lat(),lng:event.latLng.lng()};
     if(!pickerMarker.current)pickerMarker.current=new maps.Marker({map,position:point});
     else pickerMarker.current.setPosition(point);
     setForm(old=>({...old,latitude:point.lat.toFixed(7),longitude:point.lng.toFixed(7)}));
     setPickerStatus('Coordenadas selecionadas no mapa. Clique em “Usar localização” para confirmar.');
    });
    setPickerStatus('Clique no mapa para marcar a posição da CTO, CEO ou outro elemento.');
   }catch(e){if(!cancelled)setPickerStatus(e.message||'Não foi possível carregar o mapa.');}
  })();
  return ()=>{cancelled=true;if(clickListener)clickListener.remove();pickerMap.current=null;pickerMarker.current=null;};
 },[pickerOpen]);
 const searchPickerAddress=async()=>{
  if(!pickerSearch.trim()){setPickerStatus('Digite um endereço, rua, número ou referência.');return;}
  setPickerLoading(true);setPickerStatus('');
  try{
   const maps=await loadGoogleMaps(pickerKey);
   const geocoder=new maps.Geocoder();
   const response=await geocoder.geocode({address:pickerSearch+', Brasil',componentRestrictions:{country:'BR'}});
   if(!response.results?.length)throw new Error('Endereço não encontrado. Tente informar rua, número e cidade.');
   const place=response.results[0],point={lat:place.geometry.location.lat(),lng:place.geometry.location.lng()};
   pickerMap.current?.setCenter(point);pickerMap.current?.setZoom(17);
   if(!pickerMarker.current)pickerMarker.current=new maps.Marker({map:pickerMap.current,position:point});
   else pickerMarker.current.setPosition(point);
   setForm(old=>({...old,latitude:point.lat.toFixed(7),longitude:point.lng.toFixed(7)}));
   setPickerStatus(place.formatted_address+' — confira o ponto no mapa antes de confirmar.');
  }catch(e){setPickerStatus(e.message||'Falha ao pesquisar endereço. Verifique se a Geocoding API está habilitada.');}
  finally{setPickerLoading(false);}
 };
 const locateDevice=()=>{
  if(!navigator.geolocation){setPickerStatus('Este navegador não oferece geolocalização.');return;}
  setPickerLoading(true);
  navigator.geolocation.getCurrentPosition(position=>{
   const point={lat:position.coords.latitude,lng:position.coords.longitude};
   pickerMap.current?.setCenter(point);pickerMap.current?.setZoom(18);
   if(!pickerMarker.current)pickerMarker.current=new window.google.maps.Marker({map:pickerMap.current,position:point});
   else pickerMarker.current.setPosition(point);
   setForm(old=>({...old,latitude:point.lat.toFixed(7),longitude:point.lng.toFixed(7)}));
   setPickerStatus('Localização do dispositivo encontrada. Confira o marcador no mapa.');
   setPickerLoading(false);
  },error=>{
   setPickerStatus(error.code===1?'Permissão de localização negada. Autorize o navegador a acessar sua localização.':'Não foi possível obter a localização. Verifique o GPS e tente novamente.');
   setPickerLoading(false);
  },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
 };
 const confirmPicker=()=>{
  const point=pickerMarker.current?.getPosition?.();
  if(point)setForm(old=>({...old,latitude:point.lat().toFixed(7),longitude:point.lng().toFixed(7)}));
  if(!form.latitude||!form.longitude){setPickerStatus('Selecione um ponto no mapa antes de confirmar.');return;}
  setPickerOpen(false);setMessage('Localização preenchida. Confira latitude e longitude antes de cadastrar.');
 };

 const boxTypes=['CTO','CEO'];
 const makeTray=(number=1)=>({id:'tray-'+number,name:'Bandeja '+number,capacity:12,positions:Array.from({length:12},(_,i)=>({position:i+1,fiber_a:'',fiber_b:'',status:'LIVRE',notes:''}))});
 const makeEditor=()=>({version:1,trays:[makeTray()],splitters:[],notes:''});
 const load=async()=>{setLoading(true);setError('');try{const [r,p]=await Promise.all([apiFetch(API+'/api/v1/network/engineering/assets'),apiFetch(API+'/api/v1/network/engineering/fiber/fttx-box-editor')]);const [d,pd]=await Promise.all([r.json(),p.json()]);if(!r.ok)throw new Error(d.detail||'Falha ao consultar inventário.');if(!p.ok)throw new Error(pd.detail||'Falha ao consultar projetos de caixas.');setItems((d.items||[]).filter(x=>['CTO','SPLITTER','CUSTOMER','FIBER_CABLE','CEO','SUB'].includes(String(x.asset_type||'').toUpperCase())));setPlans(pd.items||[]);}catch(e){setError(e.message||'Falha ao carregar.');}finally{setLoading(false);}};
 useEffect(()=>{load();},[]);
 const setField=(k,v)=>setForm(old=>({...old,[k]:v}));
 const counts={CTO:items.filter(x=>x.asset_type==='CTO').length,SPLITTER:items.filter(x=>x.asset_type==='SPLITTER').length,CUSTOMER:items.filter(x=>x.asset_type==='CUSTOMER').length,FIBER_CABLE:items.filter(x=>x.asset_type==='FIBER_CABLE').length};
 async function save(){if(!form.code.trim()||!form.name.trim()){setError('Informe código e nome.');return;}const lat=Number(form.latitude),lng=Number(form.longitude);if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<-90||lat>90||lng<-180||lng>180){setError('Informe latitude e longitude válidas.');return;}setSaving(true);setError('');setMessage('');try{const body={code:form.code.trim(),name:form.name.trim(),asset_type:form.kind,geometry:{type:'Point',coordinates:[lng,lat]},properties:{origin_module:'SL_FTTX',capacity:Number(form.capacity)||null,used_ports:Number(form.used)||0,notes:form.notes.trim(),operational_status:'PLANNED'}};const r=await apiFetch(API+'/api/v1/network/engineering/assets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw new Error(d.detail||'Falha ao cadastrar.');setMessage('Elemento cadastrado no inventário geográfico.');setForm({code:'',name:'',kind:'CTO',latitude:'',longitude:'',capacity:'16',used:'0',notes:''});await load();setTab('assets');}catch(e){setError(e.message||'Falha ao salvar.');}finally{setSaving(false);}}
 const label=v=>({CTO:'CTO',SPLITTER:'Splitter',CUSTOMER:'Cliente',FIBER_CABLE:'Cabo óptico',CEO:'CEO',SUB:'Caixa SUB'}[v]||v);
 const boxes=items.filter(x=>boxTypes.includes(String(x.asset_type||'').toUpperCase()));
 const chooseBox=id=>{setSelectedBox(id);const plan=plans.find(p=>String(p.asset_id)===String(id));const data=plan?.data||{};const defaults=makeEditor();setEditor(plan?{...defaults,...data,trays:Array.isArray(data.trays)?data.trays:defaults.trays,splitters:Array.isArray(data.splitters)?data.splitters:[]}:defaults);setError('');setMessage('');};
 const updateTray=(trayIndex,positionIndex,field,value)=>setEditor(old=>({...old,trays:old.trays.map((tray,ti)=>ti!==trayIndex?tray:{...tray,positions:tray.positions.map((pos,pi)=>pi!==positionIndex?pos:{...pos,[field]:value})})}));
 const addTray=()=>setEditor(old=>({...old,trays:[...old.trays,makeTray(old.trays.length+1)]}));
 const changeTrayCapacity=(trayIndex,capacity)=>setEditor(old=>({...old,trays:old.trays.map((tray,i)=>i!==trayIndex?tray:{...tray,capacity,positions:Array.from({length:capacity},(_,n)=>tray.positions[n]||({position:n+1,fiber_a:'',fiber_b:'',status:'LIVRE',notes:''}))})}));
 const addSplitter=()=>setEditor(old=>({...old,splitters:[...old.splitters,{id:'splitter-'+(old.splitters.length+1),name:'Splitter '+(old.splitters.length+1),ratio:'1:8',input_fiber:'',ports:Array.from({length:8},(_,i)=>({port:i+1,status:'LIVRE',customer:''}))}]}));
 const updateSplitter=(index,field,value)=>setEditor(old=>({...old,splitters:old.splitters.map((s,i)=>{if(i!==index)return s;if(field!=='ratio')return {...s,[field]:value};const count=Number(value.split(':')[1])||s.ports.length;return {...s,ratio:value,ports:Array.from({length:count},(_,n)=>s.ports[n]||({port:n+1,status:'LIVRE',customer:''}))};})}));
 const saveEditor=async()=>{const box=boxes.find(x=>String(x.id)===String(selectedBox));if(!box||!editor)return;setSaving(true);setError('');setMessage('');try{const r=await apiFetch(API+'/api/v1/network/engineering/fiber/fttx-box-editor',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({asset_id:box.id,title:'FTTx • '+(box.code||box.name),data:{...editor,kind:'CEO_FUSION_PLAN',module:'SL_FTTX',box_code:box.code,box_name:box.name}})});const d=await r.json();if(!r.ok)throw new Error(d.detail||'Falha ao salvar editor da caixa.');setPlans(old=>[...old.filter(p=>String(p.asset_id)!==String(box.id)),d]);setMessage('Estrutura da caixa salva. Nenhuma fusão física foi presumida.');}catch(e){setError(e.message||'Falha ao salvar.');}finally{setSaving(false);}};
 return <section className="panel module-view fttx-module"><div className="panel-head"><div><span className="tag">MÓDULO EXPERIMENTAL • DEV</span><h2>SL FTTx — Rede de acesso</h2><p>Engenharia de acesso, documentação de caixas, splitters e fibras. Separado do Backbone.</p></div><button className="refresh" type="button" onClick={load} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div>
 <div className="fttx-tabs"><button className={tab==='overview'?'active':''} onClick={()=>setTab('overview')}>Visão geral</button><button className={tab==='assets'?'active':''} onClick={()=>setTab('assets')}>Elementos cadastrados</button><button className={tab==='new'?'active':''} onClick={()=>setTab('new')}>Cadastrar elemento</button><button className={tab==='editor'?'active':''} onClick={()=>setTab('editor')}>Editor de caixas</button></div>
 {error&&<div className="error-banner"><AlertTriangle size={16}/>{error}</div>}{message&&<div className="import-result">{message}</div>}
 {tab==='overview'&&<><div className="monitoring-summary"><div><b>{counts.CTO}</b><span>CTOs</span></div><div><b>{counts.SPLITTER}</b><span>SPLITTERS</span></div><div><b>{counts.FIBER_CABLE}</b><span>CABOS ÓPTICOS</span></div><div><b>{counts.CUSTOMER}</b><span>CLIENTES</span></div></div><div className="fttx-cards"><article><h3>Distribuição</h3><p>Documente cabos, caixas de atendimento e splitters com códigos e coordenadas confirmadas.</p></article><article><h3>Editor de caixas</h3><p>Organize bandejas, posições de fusão, fibras e portas de splitters por caixa.</p></article><article><h3>Atendimento</h3><p>Associe clientes somente depois de confirmar CTO, porta e caminho físico.</p></article></div><p className="module-message">A estrutura salva é documentação declarada pelo operador. O sistema não acende fibras, calcula potência nem confirma continuidade física nesta etapa.</p></>}
 {tab==='assets'&&<><h3>Elementos da rede de acesso</h3><p className="module-message">{items.length} registros encontrados.</p>{loading?<p>Carregando...</p>:<div className="module-list">{items.map(x=><div className="module-row" key={x.id}><div><b>{x.code||x.name}</b><small style={{display:'block',opacity:.7}}>{x.name} • {label(x.asset_type)}</small></div><span>{x.geometry?.type==='Point'?'Posição cadastrada':'Geometria cadastrada'}</span></div>)}{!items.length&&<p className="module-message">Nenhum elemento encontrado.</p>}</div>}</>}
 {tab==='new'&&<><h3>Novo elemento da rede de acesso</h3><div className="import-tool"><label className="import-field">Tipo<select value={form.kind} onChange={e=>setField('kind',e.target.value)}><option value="CTO">CTO</option><option value="SPLITTER">Splitter</option><option value="CUSTOMER">Ponto de cliente</option><option value="FIBER_CABLE">Cabo óptico</option><option value="CEO">CEO</option><option value="SUB">Caixa SUB</option></select></label><label className="import-field">Código<input value={form.code} onChange={e=>setField('code',e.target.value)} placeholder="CTO-001"/></label><label className="import-field">Nome<input value={form.name} onChange={e=>setField('name',e.target.value)} placeholder="Identificação"/></label><label className="import-field">Latitude<input type="number" step="any" value={form.latitude} onChange={e=>setField('latitude',e.target.value)} placeholder="-23.0000000"/></label><label className="import-field">Longitude<input type="number" step="any" value={form.longitude} onChange={e=>setField('longitude',e.target.value)} placeholder="-46.0000000"/></label><button className="refresh import-button fttx-location-open" type="button" onClick={()=>{setPickerSearch('');setPickerStatus('');setPickerOpen(true);}}>📍 Localizar no mapa / GPS</button><label className="import-field">Capacidade<input type="number" min="0" value={form.capacity} onChange={e=>setField('capacity',e.target.value)}/></label><label className="import-field">Portas/fibras utilizadas<input type="number" min="0" value={form.used} onChange={e=>setField('used',e.target.value)}/></label><label className="import-field">Observações<input value={form.notes} onChange={e=>setField('notes',e.target.value)}/></label><button className="refresh import-button" onClick={save} disabled={saving}>{saving?'Salvando...':'Cadastrar no inventário'}</button></div><p className="module-message">Exige coordenadas válidas. Use “Localizar no mapa / GPS” para pesquisar um endereço, marcar o ponto no mapa ou obter a localização do dispositivo. Capacidade e ocupação são declaradas; o cadastro não cria portas ou conexões automaticamente.</p>
 {pickerOpen&&<div className="fttx-map-modal"><div className="fttx-map-dialog"><div className="fttx-map-modal-head"><div><h3>Localizador geográfico</h3><p>Pesquise o endereço ou clique diretamente no mapa para marcar a posição.</p></div><button type="button" className="refresh" onClick={()=>setPickerOpen(false)}>Fechar</button></div><div className="fttx-map-search"><input value={pickerSearch} onChange={e=>setPickerSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')searchPickerAddress();}} placeholder="Rua, número, bairro, cidade ou referência"/><button type="button" className="refresh" onClick={searchPickerAddress} disabled={pickerLoading}>{pickerLoading?'Buscando...':'Buscar endereço'}</button><button type="button" className="refresh" onClick={locateDevice} disabled={pickerLoading}>Usar GPS deste dispositivo</button></div><div ref={pickerMapEl} className="fttx-picker-map"/><div className="fttx-map-coordinates"><span><b>Latitude:</b> {form.latitude||'—'}</span><span><b>Longitude:</b> {form.longitude||'—'}</span></div>{pickerStatus&&<p className="module-message">{pickerStatus}</p>}<div className="fttx-map-modal-actions"><button type="button" className="refresh" onClick={()=>setPickerOpen(false)}>Cancelar</button><button type="button" className="refresh import-button" onClick={confirmPicker}>Usar localização</button></div></div></div>}
 </>}
 {tab==='editor'&&<div className="fttx-editor"><div className="fttx-editor-toolbar"><label className="import-field">Selecionar CTO ou CEO<select value={selectedBox} onChange={e=>chooseBox(e.target.value)}><option value="">Selecione uma caixa cadastrada</option>{boxes.map(x=><option key={x.id} value={x.id}>{x.code} • {x.name} ({label(x.asset_type)})</option>)}</select></label><span className="fttx-editor-hint">{boxes.length} caixa(s) disponível(is)</span></div>
 {!boxes.length?<p className="module-message">Cadastre primeiro uma CTO ou CEO no inventário para abrir o editor.</p>:!selectedBox?<p className="module-message">Escolha uma CTO ou CEO para documentar sua estrutura interna.</p>:editorLoading?<p className="module-message">Carregando estrutura...</p>:editor&&<>
 <div className="fttx-editor-head"><div><h3>{boxes.find(x=>String(x.id)===String(selectedBox))?.code} • {boxes.find(x=>String(x.id)===String(selectedBox))?.name}</h3><p>Editor de bandejas, fusões documentadas e splitters.</p></div><button className="refresh import-button" type="button" onClick={saveEditor} disabled={saving}>{saving?'Salvando...':'Salvar estrutura'}</button></div>
 <div className="fttx-editor-actions"><button className="refresh" type="button" onClick={addTray}>+ Adicionar bandeja</button><button className="refresh" type="button" onClick={addSplitter}>+ Adicionar splitter</button></div>
 {editor.trays.map((tray,ti)=><section className="fttx-tray" key={tray.id}><div className="fttx-tray-head"><b>{tray.name}</b><label>Posições<select value={tray.capacity} onChange={e=>changeTrayCapacity(ti,Number(e.target.value))}><option value="12">12</option><option value="24">24</option><option value="36">36</option><option value="48">48</option></select></label></div><div className="fttx-splice-grid">{tray.positions.map((pos,pi)=><article className="fttx-splice" key={pos.position}><b>Fusão {String(pos.position).padStart(2,'0')}</b><label>Fibra entrada<input value={pos.fiber_a} onChange={e=>updateTray(ti,pi,'fiber_a',e.target.value)} placeholder="Ex.: CABO-01/FO-01"/></label><label>Fibra saída<input value={pos.fiber_b} onChange={e=>updateTray(ti,pi,'fiber_b',e.target.value)} placeholder="Ex.: CABO-02/FO-01"/></label><label>Estado<select value={pos.status} onChange={e=>updateTray(ti,pi,'status',e.target.value)}><option value="LIVRE">Livre</option><option value="FUSAO">Fusão executada</option><option value="RESERVADA">Reservada</option><option value="INDISPONIVEL">Indisponível</option></select></label></article>)}</div></section>)}
 {editor.splitters.map((splitter,si)=><section className="fttx-splitter" key={splitter.id}><div className="fttx-tray-head"><b>{splitter.name}</b><label>Divisão<select value={splitter.ratio} onChange={e=>updateSplitter(si,'ratio',e.target.value)}>{['1:2','1:4','1:8','1:16','1:32','1:64'].map(v=><option key={v}>{v}</option>)}</select></label><label>Fibra de entrada<input value={splitter.input_fiber} onChange={e=>updateSplitter(si,'input_fiber',e.target.value)} placeholder="Identificação da entrada"/></label></div><div className="fttx-port-grid">{splitter.ports.map(port=><div className="fttx-port" key={port.port}><b>Porta {String(port.port).padStart(2,'0')}</b><span>{port.status==='LIVRE'?'Livre':port.status==='OCUPADA'?'Ocupada':'Reservada'}</span><input aria-label={'Identificação da porta '+port.port} value={port.customer} onChange={e=>setEditor(old=>({...old,splitters:old.splitters.map((s,i)=>i!==si?s:{...s,ports:s.ports.map(p=>p.port===port.port?{...p,customer:e.target.value,status:e.target.value?'OCUPADA':'LIVRE'}:p)})}))} placeholder="Cliente / circuito"/></div>)}</div></section>)}
 <label className="fttx-notes">Observações da caixa<textarea value={editor.notes||''} onChange={e=>setEditor(old=>({...old,notes:e.target.value}))} placeholder="Registrar informações conferidas em campo..."/></label>
 <p className="module-message">A identificação de fibras, estados e fusões é informada pelo operador. Preencher campos não prova continuidade óptica nem ativa portas automaticamente.</p>
 </>}
 </div>}
 </section>;
}
function TrafficHistoryPanel() {
  const [hours,setHours]=useState('24');
  const [items,setItems]=useState([]);
  const [selected,setSelected]=useState('');
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    let cancelled=false;
    async function load(){
      setLoading(true);setError('');
      try{
        const response=await apiFetch(API+'/api/v1/network/monitoring/history?hours='+hours+'&limit=10000');
        const payload=await response.json();
        if(!response.ok) throw new Error(payload.detail||'Não foi possível consultar o histórico. Verifique o banco e a coleta do conector.');
        if(!cancelled){
          const rows=Array.isArray(payload.items)?payload.items:[];
          setItems(rows);
          const groups=[...new Set(rows.map(x=>String(x.device_id||'')+'|'+String(x.metric_key||'')))];
          setSelected(current=>groups.includes(current)?current:(groups[0]||''));
        }
      }catch(err){if(!cancelled)setError(err.message||'Falha ao carregar histórico.');}
      finally{if(!cancelled)setLoading(false);}
    }
    load();
    return ()=>{cancelled=true;};
  },[hours,reload]);
  const groups=useMemo(()=>{
    const map=new Map();
    items.forEach(item=>{
      const key=String(item.device_id||'')+'|'+String(item.metric_key||'');
      if(!map.has(key))map.set(key,{key,label:(item.display_name||item.hostname||'Equipamento')+' • '+(item.metric_key||'Métrica'),unit:item.unit||'',rows:[]});
      map.get(key).rows.push(item);
    });
    return [...map.values()].map(group=>({...group,rows:group.rows.slice().sort((a,b)=>new Date(a.observed_at)-new Date(b.observed_at))}));
  },[items]);
  const active=groups.find(group=>group.key===selected);
  const points=active?.rows||[];
  const values=points.map(point=>Number(point.metric_value)).filter(Number.isFinite);
  const min=values.length?Math.min(...values):0, max=values.length?Math.max(...values):0;
  const span=max-min||Math.max(Math.abs(max)*.05,1);
  const chartPoints=points.map((point,index)=>{
    const value=Number(point.metric_value);
    return Number.isFinite(value)?(24+((index/Math.max(points.length-1,1))*852))+','+(216-((value-min)/span)*184):null;
  }).filter(Boolean).join(' ');
  const latest=points[points.length-1];
  return <section className="panel module-view">
    <div className="panel-head"><div><h2>Tráfego e histórico</h2><p>Telemetria numérica recebida pelo conector local e armazenada no PostgreSQL.</p></div><span className="tag">HISTÓRICO ZABBIX</span></div>
    <div className="import-tool">
      <label className="import-field">Período<select value={hours} onChange={e=>setHours(e.target.value)}><option value="6">Últimas 6 horas</option><option value="24">Últimas 24 horas</option><option value="72">Últimos 3 dias</option><option value="168">Últimos 7 dias</option><option value="720">Últimos 30 dias</option></select></label>
      <label className="import-field">Equipamento / métrica<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Selecione uma métrica</option>{groups.map(group=><option key={group.key} value={group.key}>{group.label}</option>)}</select></label>
      <button className="refresh import-button" type="button" onClick={()=>setReload(value=>value+1)} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button>
    </div>
    {error&&<div className="error-banner"><AlertTriangle size={16}/>{error}</div>}
    {loading&&<p className="module-message">Consultando amostras históricas...</p>}
    {!loading&&!error&&!items.length&&<p className="module-message">Ainda não há amostras históricas para exibir. O histórico começa a ser preenchido quando o conector envia itens numéricos e o equipamento está cadastrado no inventário do SL Monitor.</p>}
    {!loading&&!error&&items.length>0&&<>
      <div className="monitoring-summary"><div><b>{items.length}</b><span>AMOSTRAS NO PERÍODO</span></div><div><b>{groups.length}</b><span>SÉRIES DISPONÍVEIS</span></div><div><b>{points.length}</b><span>PONTOS DA SÉRIE</span></div></div>
      {active&&<><div className="panel-head"><div><h3>{active.label}</h3><p>Último valor: <b>{latest?Number(latest.metric_value).toLocaleString('pt-BR')+' '+active.unit:'—'}</b>{latest?' • '+new Date(latest.observed_at).toLocaleString('pt-BR'):''}</p></div></div>
        <div style={{width:'100%',overflowX:'auto'}}><svg viewBox="0 0 900 250" role="img" aria-label={'Gráfico histórico de '+active.label} style={{display:'block',width:'100%',minWidth:320,height:'auto'}}>
          {[32,78,124,170,216].map(y=><line key={y} x1="24" y1={y} x2="876" y2={y} stroke="currentColor" opacity=".12" strokeDasharray="4 5"/>)}
          {chartPoints&&<polyline points={chartPoints} fill="none" stroke="#2684ff" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>}
          {points.length>0&&<><text x="24" y="18" fill="currentColor" fontSize="12">{max.toLocaleString('pt-BR')} {active.unit}</text><text x="24" y="242" fill="currentColor" fontSize="12">{min.toLocaleString('pt-BR')} {active.unit}</text><text x="24" y="238" fill="currentColor" fontSize="10">{new Date(points[0].observed_at).toLocaleString('pt-BR')}</text><text x="876" y="238" textAnchor="end" fill="currentColor" fontSize="10">{new Date(latest.observed_at).toLocaleString('pt-BR')}</text></>}
        </svg></div>
      </>}
      <div className="module-list">{groups.slice(0,12).map(group=><button type="button" className="module-row" key={group.key} onClick={()=>setSelected(group.key)} style={{width:'100%',textAlign:'left',cursor:'pointer',background:group.key===selected?'rgba(38,132,255,.09)':'transparent',color:'inherit',border:0}}><b>{group.label}</b><span>{group.rows.length} amostras • {group.rows[group.rows.length-1]?.metric_value??'—'} {group.unit}</span></button>)}</div>
    </>}
    <p className="module-message">Nota: o gráfico apresenta somente valores efetivamente recebidos do Zabbix. A identificação por porta/interface depende de o conector enviar o item correspondente; não são estimados tráfego ou velocidades.</p>
  </section>;
}

function EventsPanel() {
  const [status,setStatus]=useState('ACTIVE');
  const [items,setItems]=useState([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [updated,setUpdated]=useState(null);
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    const timer=setInterval(()=>setReload(value=>value+1),30000);
    return ()=>clearInterval(timer);
  },[]);
  useEffect(()=>{
    let cancelled=false;
    async function load(){
      setLoading(true);setError('');
      try{
        const response=await apiFetch(API+'/api/v1/network/events?status='+encodeURIComponent(status)+'&limit=500');
        const payload=await response.json();
        if(!response.ok)throw new Error(payload.detail||'Não foi possível consultar os alarmes do NOC.');
        if(!cancelled){setItems(Array.isArray(payload.items)?payload.items:[]);setUpdated(new Date());}
      }catch(err){if(!cancelled)setError(err.message||'Falha ao carregar alarmes.');}
      finally{if(!cancelled)setLoading(false);}
    }
    load();
    return ()=>{cancelled=true;};
  },[status,reload]);
  const isBackboneEvent=event=>{
    const text=[event.title,event.device_name,event.hostname,event.optical_link_name,event.port_name,event.details]
      .filter(Boolean).join(' ').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();
    return /\\b(backbone|mpls|bgp|transit|core|agregacao|aggregation|uplink|pop|ponto de presenca|peer|peering|rota troncal|anel optico)\\b/.test(text);
  };
  const backboneItems=items.filter(isBackboneEvent).sort((a,b)=>{
    const rank={CRITICAL:0,WARNING:1,AVERAGE:1,INFO:2,INFORMATION:2};
    return (rank[a.severity]??3)-(rank[b.severity]??3) ||
      new Date(b.occurred_at||0)-new Date(a.occurred_at||0);
  });
  const totals={
    open:backboneItems.filter(e=>e.event_status==='OPEN').length,
    acknowledged:backboneItems.filter(e=>e.event_status==='ACKNOWLEDGED').length,
    resolved:backboneItems.filter(e=>e.event_status==='RESOLVED').length
  };
  const severityLabel=value=>value==='CRITICAL'?'CRÍTICO':value==='WARNING'||value==='AVERAGE'?'ATENÇÃO':'INFORMATIVO';
  const statusLabel=value=>value==='OPEN'?'ABERTO':value==='ACKNOWLEDGED'?'RECONHECIDO':value==='RESOLVED'?'RESOLVIDO':value||'—';
  const severityClass=value=>value==='CRITICAL'?'disabled':value==='WARNING'||value==='AVERAGE'?'warning':'enabled';
  return <section className="panel module-view">
    <div className="panel-head"><div><h2>Alarmes do Backbone</h2><p>Somente eventos identificados como backbone: MPLS, BGP, trânsito IP, core, uplinks, POPs e rotas troncais.</p></div><span className="tag">BACKBONE • ZABBIX</span></div>
    <div className="monitoring-summary">
      <div className="monitoring-down"><b>{totals.open}</b><span>ABERTOS</span></div>
      <div><b>{totals.acknowledged}</b><span>RECONHECIDOS</span></div>
      <div><b>{totals.resolved}</b><span>RESOLVIDOS</span></div>
    </div>
    <div className="import-tool">
      <label className="import-field">Exibir<select value={status} onChange={e=>setStatus(e.target.value)}><option value="ACTIVE">Ativos (abertos + reconhecidos)</option><option value="OPEN">Somente abertos</option><option value="ACKNOWLEDGED">Reconhecidos</option><option value="RESOLVED">Resolvidos</option><option value="ALL">Todos os eventos</option></select></label>
      <button className="refresh import-button" type="button" onClick={()=>setReload(value=>value+1)} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button>
      <span className="module-message">{updated?'Atualizado em '+updated.toLocaleString('pt-BR'):'Aguardando consulta'} • atualização automática a cada 30s</span>
    </div>
    {error&&<div className="error-banner"><AlertTriangle size={16}/>{error}</div>}
    {loading&&<p className="module-message">Consultando alarmes do backbone...</p>}
    {!loading&&!error&&!backboneItems.length&&<p className="module-message">Nenhum alarme de backbone identificado neste filtro. Eventos sem identificação clara de backbone são ocultados para evitar misturar alarmes de clientes.</p>}
    {!loading&&!error&&backboneItems.length>0&&<div className="module-list">
      {backboneItems.map(event=><article className="module-row" key={event.id||event.zabbix_eventid} style={{alignItems:'flex-start',gap:12}}>
        <span className={'state-pill '+severityClass(event.severity)}>{severityLabel(event.severity)}</span>
        <div style={{flex:1,minWidth:0}}>
          <b>{event.title||'Evento Zabbix sem descrição'}</b>
          <small style={{display:'block',opacity:.75,marginTop:4}}>{event.device_name||event.hostname||event.optical_link_name||'Equipamento não associado'}{event.port_name?' • '+event.port_name:''}</small>
          <small style={{display:'block',opacity:.7,marginTop:3}}>Início: {event.occurred_at?new Date(event.occurred_at).toLocaleString('pt-BR'):'—'}{event.recovered_at?' • Recuperado: '+new Date(event.recovered_at).toLocaleString('pt-BR'):''}</small>
          <small style={{display:'block',opacity:.7,marginTop:3}}>{event.source_type==='OPTICAL_LINK'?'Monitor óptico':'Zabbix'} • Evento {event.zabbix_eventid||'—'} • Trigger {event.zabbix_triggerid||'—'}</small>
        </div>
        <span className="state-pill">{statusLabel(event.event_status)}</span>
      </article>)}
    </div>}
    <p className="module-message">Filtro conservador por identificação textual. Se algum equipamento de backbone não tiver termos como MPLS, BGP, POP, core ou uplink no nome/alarme, ele poderá ficar oculto. O SL Monitor permanece somente leitura no Zabbix.</p>
  </section>;
}

function Metric({ icon: Icon, label, value, detail }) {
  return <article className="metric"><div className="metric-icon"><Icon size={20}/></div><div className="metric-copy"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div></article>;
}
function hostAddress(host) {
  const items = Array.isArray(host.interfaces) ? host.interfaces : [];
  const found = items.find(item => item.ip && item.ip !== '0.0.0.0') || items[0];
  return found?.ip || found?.dns || '—';
}
function hostGroups(host) { return (host.groups || []).map(group => group.name).filter(Boolean); }
function interfaceState(host) {
  const items = Array.isArray(host.interfaces) ? host.interfaces : [];
  if (!items.length) return 'Sem interface';
  if (items.some(item => String(item.available) === '1')) return 'Agente disponível';
  if (items.some(item => String(item.available) === '2')) return 'Agente indisponível';
  return 'Sem leitura do agente';
}


async function loadLeafletMap(container) {
  if (!window.L) {
    if (!document.querySelector('link[data-sl-leaflet]')) {
      const css=document.createElement('link'); css.rel='stylesheet'; css.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; css.dataset.slLeaflet='1'; document.head.appendChild(css);
    }
    await new Promise((resolve,reject)=>{
      if (window.L) return resolve();
      const existing=document.querySelector('script[data-sl-leaflet]');
      if(existing){existing.addEventListener('load',resolve,{once:true});existing.addEventListener('error',reject,{once:true});return;}
      const script=document.createElement('script');script.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';script.dataset.slLeaflet='1';script.onload=resolve;script.onerror=reject;document.head.appendChild(script);
    });
  }
  return window.L.map(container).setView([-23.4543,-46.5337],10);
}
async function drawLeafletNetwork(map, sites, links, assets, settings=getMapSettings()) {
  const L=window.L, bounds=[];
  const tile=getProviderTile(settings);
  if(!tile) throw new Error('Configure a chave do provedor selecionado em Configuração de mapas.');
  const streetLayer=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'});
  const satelliteLayer=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Tiles © Esri'});
  const terrainLayer=L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© OpenTopoMap contributors'});
  const initialLayer=settings.style==='satellite'?satelliteLayer:settings.style==='terrain'?terrainLayer:streetLayer;
  initialLayer.addTo(map);
  L.control.layers({'Ruas':streetLayer,'Satélite':satelliteLayer,'Relevo':terrainLayer},null,{position:'bottomleft',collapsed:false}).addTo(map);
  (sites||[]).forEach(site=>{const lat=Number(site.latitude),lng=Number(site.longitude);if(!Number.isFinite(lat)||!Number.isFinite(lng))return;L.marker([lat,lng]).addTo(map).bindPopup('<b>'+String(site.name||'POP').replace(/[&<>"]/g,'')+'</b>');bounds.push([lat,lng]);});
  (links||[]).forEach(link=>{const g=link.route_geojson;if(!g?.coordinates)return;const lines=g.type==='MultiLineString'?g.coordinates:[g.coordinates];lines.forEach(line=>{const pts=line.map(([lng,lat])=>[Number(lat),Number(lng)]).filter(p=>p.every(Number.isFinite));if(pts.length>1){L.polyline(pts,{color:'#ff8a24',weight:4}).addTo(map);bounds.push(...pts);}});});
  const colors={FIBER_CABLE:'#ff8a24',PTP_LINK:'#a855f7',POP:'#0e8a65',OLT:'#2563eb',CTO:'#0e8a65',SPLITTER:'#0891b2',RADIO:'#7c3aed'};
  (assets||[]).forEach(asset=>{const g=asset.geometry;if(!g?.coordinates)return;const color=colors[asset.asset_type]||'#64748b';if(g.type==='Point'){const [lng,lat]=g.coordinates;const p=[Number(lat),Number(lng)];if(!p.every(Number.isFinite))return;L.circleMarker(p,{radius:6,color:'#fff',weight:2,fillColor:color,fillOpacity:1}).addTo(map).bindPopup(String(asset.name||asset.asset_type||'Elemento'));bounds.push(p);}else if(g.type==='LineString'||g.type==='MultiLineString'){const lines=g.type==='MultiLineString'?g.coordinates:[g.coordinates];lines.forEach(line=>{const pts=line.map(([lng,lat])=>[Number(lat),Number(lng)]).filter(p=>p.every(Number.isFinite));if(pts.length>1){L.polyline(pts,{color,weight:4}).addTo(map);bounds.push(...pts);}});}});
  if(bounds.length)map.fitBounds(bounds,{padding:[25,25],maxZoom:15});
}

function MapProviderSettings() {
  const [settings,setSettings]=useState(()=>getMapSettings());
  const [saved,setSaved]=useState('');
  const update=(field,value)=>setSettings(old=>({...old,[field]:value}));
  const updateKey=(field,value)=>setSettings(old=>({...old,keys:{...old.keys,[field]:value}}));
  const selected=MAP_PROVIDERS.find(p=>p.id===settings.provider);
  return <section className="panel module-view">
    <div className="panel-head"><div><h2>Configuração de mapas</h2><p>Selecione o provedor padrão utilizado no Mapa da Rede e na Engenharia FTTx/PTP.</p></div><span className="tag">PROVEDORES CARTOGRÁFICOS</span></div>
    <div className="map-provider-settings">
      <label>Provedor padrão<select value={settings.provider} onChange={e=>{update('provider',e.target.value);setSaved('');}}>{MAP_PROVIDERS.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Visualização<select value={settings.style} onChange={e=>{update('style',e.target.value);setSaved('');}}><option value="street">Ruas</option><option value="satellite">Satélite / imagem</option>{settings.provider==='google'&&<><option value="hybrid">Híbrido</option><option value="terrain">Terreno</option></>}</select></label>
    </div>
    <p className="module-message">{selected?.description} {settings.provider==='google'?'O Street View permanece disponível somente no Google Maps.':''}</p>
    <div className="map-provider-keys">
      <h3>Chaves de API</h3>
      <label>Google Maps API Key<input type="password" autoComplete="off" value={settings.keys.google} onChange={e=>updateKey('google',e.target.value)} placeholder="Cole a chave Google Maps"/></label>
      <label>Mapbox access token<input type="password" autoComplete="off" value={settings.keys.mapbox} onChange={e=>updateKey('mapbox',e.target.value)} placeholder="Cole o token Mapbox"/></label>
      <label>HERE API key<input type="password" autoComplete="off" value={settings.keys.here} onChange={e=>updateKey('here',e.target.value)} placeholder="Cole a chave HERE"/></label>
      <label>Azure Maps subscription key<input type="password" autoComplete="off" value={settings.keys.azure} onChange={e=>updateKey('azure',e.target.value)} placeholder="Cole a chave Azure Maps"/></label>
    </div>
    <div className="map-provider-warning"><b>Importante sobre segurança:</b> nesta versão, as configurações ficam salvas somente neste navegador. As chaves são usadas no navegador e devem ter restrições de domínio/origem configuradas no painel de cada provedor. A chave Google também continua necessária para os recursos de desenho e edição da Engenharia FTTx/PTP.</div>
    <button className="refresh" type="button" onClick={()=>{saveMapSettings(settings);setSaved('Configurações salvas neste navegador. Abra novamente os mapas para aplicar.');}}>Salvar configuração</button>
    {saved&&<p className="module-message" role="status">{saved}</p>}
  </section>;
}

function GoogleNetworkMap() {
  const mapSettings=getMapSettings();
  const mapRef = React.useRef(null);
  const mapInstance = React.useRef(null);
  const drawing = React.useRef([]);
  const [mapError, setMapError] = useState('');
  const [mapReady, setMapReady] = useState(false);
  const [mapCounts, setMapCounts] = useState({pops:0, links:0, cables:0});
  const [file, setFile] = useState(null);
  const [fiberCount, setFiberCount] = useState('24');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [drawMode, setDrawMode] = useState(false);
  const [drawColor, setDrawColor] = useState('#ff8a24');
  const [drawWeight, setDrawWeight] = useState('4');
  const [addressQuery, setAddressQuery] = useState('');
  const [addressSearching, setAddressSearching] = useState(false);
  const [addressMessage, setAddressMessage] = useState('');
  async function searchMapAddress(event) {
    event?.preventDefault?.();
    const query = addressQuery.trim();
    if (!query) { setAddressMessage('Digite um endereço ou local para buscar.'); return; }
    setAddressSearching(true); setAddressMessage('');
    try {
      const response = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(query), { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Serviço de busca de endereços indisponível. Tente novamente.');
      const results = await response.json();
      if (!results.length) throw new Error('Endereço não encontrado. Tente informar rua, número, cidade e estado.');
      const place = results[0], lat = Number(place.lat), lng = Number(place.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error('A busca retornou uma localização inválida.');
      if (mapInstance.current?.setView) mapInstance.current.setView([lat, lng], 17);
      else if (mapInstance.current?.panTo) { mapInstance.current.panTo({ lat, lng }); mapInstance.current.setZoom(17); }
      else throw new Error('O mapa ainda está carregando. Tente novamente em instantes.');
      setAddressMessage(place.display_name || 'Local encontrado.');
    } catch (err) { setAddressMessage(err.message || 'Não foi possível localizar o endereço.'); }
    finally { setAddressSearching(false); }
  }

  useEffect(() => {
    const key = mapSettings.keys.google || import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    let cancelled = false;
    let fallbackStarted=false;
    const activateFallback = async (reason) => {
      if(cancelled||fallbackStarted||!mapRef.current)return;
      fallbackStarted=true;
      setMapError('Google Maps indisponível ('+reason+'). Exibindo mapa alternativo OpenStreetMap; os dados da rede continuam disponíveis.');
      try {
        const [sr,lr,ar]=await Promise.all([apiFetch(API+'/api/v1/network/sites'),apiFetch(API+'/api/v1/network/links'),apiFetch(API+'/api/v1/network/engineering/assets')]);
        const [sd,ld,ad]=await Promise.all([sr.json(),lr.json(),ar.json()]);
        if(!sr.ok||!lr.ok||!ar.ok)throw new Error('A API da rede não respondeu corretamente.');
        const Lmap=await loadLeafletMap(mapRef.current);
        mapInstance.current=Lmap;
        await drawLeafletNetwork(Lmap,sd.items||[],ld.items||[],ad.items||[],mapSettings);
        setMapCounts({pops:(sd.items||[]).length,links:(ld.items||[]).length,cables:(ad.items||[]).filter(x=>['LineString','MultiLineString'].includes(x.geometry?.type)).length,assetPoints:(ad.items||[]).filter(x=>x.geometry?.type==='Point').length});
        setMapReady(true);
      } catch(e){setMapError('Google Maps e mapa alternativo indisponíveis: '+(e.message||'falha ao carregar mapa')+'. Verifique a conexão com a internet.');}
    };
    const authFailure = () => { if (!cancelled) activateFallback('falha de autenticação da chave'); };
    window.gm_authFailure = authFailure;
    const load = async () => {
      try {
        await loadGoogleMaps(key);
        if (cancelled || !mapRef.current) return;
        const map = new window.google.maps.Map(mapRef.current, {
          center: {lat:-23.4543,lng:-46.5337}, zoom: 10, mapTypeId: 'roadmap',
          streetViewControl:true, streetViewControlOptions:{position:window.google.maps.ControlPosition.TOP_RIGHT}, mapTypeControl:true, fullscreenControl:true,
          mapTypeControlOptions:{mapTypeIds:['roadmap','satellite','terrain','sl-external-provider'],position:window.google.maps.ControlPosition.BOTTOM_LEFT,style:window.google.maps.MapTypeControlStyle.DROPDOWN_MENU}
        });
        mapInstance.current = map;
        applyGoogleBaseMap(map,mapSettings);
        const [sitesRes, linksRes, assetsRes] = await Promise.all([
          apiFetch(API + '/api/v1/network/sites'),
          apiFetch(API + '/api/v1/network/links'),
          apiFetch(API + '/api/v1/network/engineering/assets')
        ]);
        const [sitesData, linksData, assetsData] = await Promise.all([sitesRes.json(),linksRes.json(),assetsRes.json()]);
        if (!sitesRes.ok || !linksRes.ok || !assetsRes.ok) throw new Error('Não foi possível carregar POPs, enlaces e elementos geográficos. Verifique a API e o banco.');
        const sites = sitesData.items || [], links = linksData.items || [], assets = assetsData.items || [];
        const bounds = new window.google.maps.LatLngBounds();
        const overlays = [];
        const safe = value => String(value ?? '').replace(/[&<>"]/g,'');
        const validPoint = (lng,lat) => Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
          ? {lat:Number(lat),lng:Number(lng)} : null;
        const simplifyPath = (path, tolerance) => {
          if (path.length <= 2 || tolerance <= 0) return path;
          const sqTolerance = tolerance * tolerance;
          const getSqSegDist = (p, p1, p2) => {
            let x=p1.lng, y=p1.lat, dx=p2.lng-x, dy=p2.lat-y;
            if (dx!==0 || dy!==0) { const t=((p.lng-x)*dx+(p.lat-y)*dy)/(dx*dx+dy*dy); if(t>1){x=p2.lng;y=p2.lat;} else if(t>0){x+=dx*t;y+=dy*t;} }
            dx=p.lng-x; dy=p.lat-y; return dx*dx+dy*dy;
          };
          const simplify = (pts, first, last, sqTol, out) => {
            let max=sqTol, index;
            for(let i=first+1;i<last;i++){const d=getSqSegDist(pts[i],pts[first],pts[last]);if(d>max){max=d;index=i;}}
            if(max>sqTol && index!==undefined){if(index-first>1)simplify(pts,first,index,sqTol,out);out.push(pts[index]);if(last-index>1)simplify(pts,index,last,sqTol,out);}
          };
          const out=[path[0]]; simplify(path,0,path.length-1,sqTolerance,out); out.push(path[path.length-1]); return out;
        };
        const getSegments = geometry => geometry?.type==='MultiLineString' ? geometry.coordinates : geometry?.type==='LineString' ? [geometry.coordinates] : [];
        const geometryIntersects = (segments, view) => {
          let south=90,north=-90,west=180,east=-180,found=false;
          segments.forEach(segment=>(segment||[]).forEach(pair=>{const p=validPoint(pair?.[0],pair?.[1]);if(!p)return;found=true;south=Math.min(south,p.lat);north=Math.max(north,p.lat);west=Math.min(west,p.lng);east=Math.max(east,p.lng);}));
          if(!found)return false;
          const sw=view.getSouthWest(), ne=view.getNorthEast();
          return !(north<sw.lat()||south>ne.lat()||east<sw.lng()||west>ne.lng());
        };
        let points=0,routes=0,assetPoints=0,assetLines=0;
        sites.forEach(site=>{const p=validPoint(site.longitude,site.latitude);if(p){bounds.extend(p);points++;}});
        links.forEach(link=>getSegments(link.route_geojson).forEach(segment=>{if(segment?.length){const a=segment[0],b=segment[segment.length-1];const p1=validPoint(a?.[0],a?.[1]),p2=validPoint(b?.[0],b?.[1]);if(p1)bounds.extend(p1);if(p2)bounds.extend(p2);routes++;}}));
        assets.forEach(asset=>{
          const g=asset.geometry;
          if(g?.type==='Point'){const p=validPoint(g.coordinates?.[0],g.coordinates?.[1]);if(p){bounds.extend(p);assetPoints++;}}
          else getSegments(g).forEach(segment=>{if(segment?.length){const a=segment[0],b=segment[segment.length-1];const p1=validPoint(a?.[0],a?.[1]),p2=validPoint(b?.[0],b?.[1]);if(p1)bounds.extend(p1);if(p2)bounds.extend(p2);assetLines++;}});
        });
        const assetColors={FIBER_CABLE:'#ff8a24',PTP_LINK:'#a855f7',POP:'#0e8a65',OLT:'#2563eb',CTO:'#0e8a65',SPLITTER:'#0891b2',RADIO:'#7c3aed',CUSTOMER:'#64748b',MANHOLE:'#a16207',OTHER:'#64748b'};
        let renderTimer=null;
        let renderVersion=0;
        const yieldToBrowser=()=>new Promise(resolve=>setTimeout(resolve,0));
        const renderVisible = async () => {
          const version=++renderVersion;
          overlays.forEach(item=>item.setMap(null)); overlays.length=0;
          const view=map.getBounds(); if(!view)return;
          const zoom=map.getZoom()||10;
          const tolerance=zoom<9?0.0025:zoom<12?0.00045:zoom<15?0.00008:0.000015;
          let processed=0;
          const checkpoint=async()=>{processed++;if(processed%35===0){await yieldToBrowser();return version===renderVersion;}return version===renderVersion;};
          const addLine=async(raw,color,weight)=>{
            const path=[];
            for(let i=0;i<(raw||[]).length;i++){
              const pair=raw[i],p=validPoint(pair?.[0],pair?.[1]);if(p)path.push(p);
              if(i>0&&i%1800===0){await yieldToBrowser();if(version!==renderVersion)return;}
            }
            if(version!==renderVersion||path.length<2)return;
            const lineBounds=new window.google.maps.LatLngBounds();path.forEach(p=>lineBounds.extend(p));
            if(!lineBounds.intersects(view))return;
            const line=new window.google.maps.Polyline({path:simplifyPath(path,tolerance),map,geodesic:true,strokeColor:color,strokeOpacity:.95,strokeWeight:weight});
            overlays.push(line);
          };
          for(const site of sites){
            if(version!==renderVersion)return;
            const p=validPoint(site.longitude,site.latitude);
            if(p&&view.contains(p)){
              const marker=new window.google.maps.Marker({position:p,map,title:site.name,label:{text:'P',color:'#fff'}});
              const info=new window.google.maps.InfoWindow({content:'<strong>'+safe(site.name)+'</strong><br>'+safe(site.code||'')});
              marker.addListener('click',()=>info.open({anchor:marker,map}));overlays.push(marker);
            }
            if(!(await checkpoint()))return;
          }
          for(const link of links){
            for(const segment of getSegments(link.route_geojson)){await addLine(segment,'#ff8a24',4);if(version!==renderVersion)return;}
            if(!(await checkpoint()))return;
          }
          for(const asset of assets){
            if(version!==renderVersion)return;
            const g=asset.geometry,type=asset.asset_type||'OTHER',color=assetColors[type]||'#64748b';
            if(g?.type==='Point'){
              const p=validPoint(g.coordinates?.[0],g.coordinates?.[1]);
              if(p&&view.contains(p)){
                const marker=new window.google.maps.Marker({position:p,map,title:asset.name||type,icon:{path:window.google.maps.SymbolPath.CIRCLE,scale:6,fillColor:color,fillOpacity:1,strokeColor:'#fff',strokeWeight:1.5}});
                const props=asset.properties||{},details=Object.entries(props).slice(0,12).map(([k,v])=>safe(k)+': '+safe(v)).join('<br>');
                const info=new window.google.maps.InfoWindow({content:'<strong>'+safe(asset.name||type)+'</strong><br>'+safe(asset.code||'')+'<br>'+safe(type)+(details?'<br>'+details:'')});
                marker.addListener('click',()=>info.open({anchor:marker,map}));overlays.push(marker);
              }
            } else for(const segment of getSegments(g)){await addLine(segment,color,type==='PTP_LINK'?5:4);if(version!==renderVersion)return;}
            if(!(await checkpoint()))return;
          }
        };
        const scheduleRender=()=>{if(renderTimer)clearTimeout(renderTimer);renderTimer=setTimeout(()=>{renderVisible();},180);};
        if(!bounds.isEmpty())map.fitBounds(bounds);
        map.addListener('idle',scheduleRender);
        renderVisible();
        setMapCounts({pops:points,links:routes,cables:assetLines,assetPoints});
        setMapReady(true);
      } catch (err) { if (!cancelled) await activateFallback(err.message || 'erro ao carregar Google Maps'); }
    };
    if (key) load();
    else activateFallback('chave Google Maps não configurada');
    return () => { cancelled = true; if (window.gm_authFailure === authFailure) delete window.gm_authFailure; };
  }, []);

  async function importKml() {
    if (!file) return;
    setBusy(true); setMessage('');
    try {
      const body = new FormData(); body.append('file', file);
      const response = await apiFetch(API + '/api/v1/network/import/google-earth?fiber_count=' + fiberCount,{method:'POST',body});
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || 'Falha na importação.');
      setMessage('Importação concluída: ' + payload.pontos_importados + ' POP(s), ' + payload.linhas_importadas + ' traçado(s). Atualize o mapa para visualizar.');
      setFile(null);
      if (mapInstance.current) window.location.reload();
    } catch (err) { setMessage(err.message || 'Falha na importação.'); }
    finally { setBusy(false); }
  }

  function toggleDrawing() {
    if (!mapReady || !mapInstance.current || !window.google?.maps?.drawing) return;
    if (!drawMode) {
      mapInstance.current.setOptions({draggableCursor:'crosshair', draggingCursor:'crosshair'});
      const manager = new window.google.maps.drawing.DrawingManager({
        drawingMode: window.google.maps.drawing.OverlayType.POLYLINE,
        drawingControl: false,
        polylineOptions: {strokeColor:drawColor,strokeOpacity:1,strokeWeight:Number(drawWeight),editable:true}
      });
      manager.setMap(mapInstance.current);
      manager.addListener('overlaycomplete', event => {
        if (event.type !== 'polyline') return;
        drawing.current.push(event.overlay);
        // O duplo clique esquerdo conclui a linha no DrawingManager.
        // Ao concluir, encerra o modo de desenho e exporta o traçado final.
        manager.setDrawingMode(null);
        mapInstance.current.setOptions({draggableCursor:null, draggingCursor:null});
        setDrawMode(false);
        setMessage('Rota finalizada com duplo clique. Gerando o KML do desenho final...');
        window.setTimeout(() => exportDrawnKml(), 0);
      });
      drawing.current.push(manager);
      setDrawMode(true);
    } else {
      const manager = drawing.current.find(item => item?.setDrawingMode);
      if (manager) manager.setDrawingMode(null);
      mapInstance.current.setOptions({draggableCursor:null, draggingCursor:null});
      setDrawMode(false);
    }
  }

  function exportDrawnKml() {
    const placemarks = drawing.current.filter(item => item?.getPath).map((line,index) => {
      const coords = line.getPath().getArray().map(p => p.lng()+','+p.lat()+',0').join(' ');
      const color=line.get('strokeColor')||drawColor;
      const kmlColor='ff'+color.slice(5,7)+color.slice(3,5)+color.slice(1,3);
      const weight=Number(line.get('strokeWeight')||drawWeight);
      return '<Placemark><name>Traçado desenhado '+(index+1)+'</name><Style><LineStyle><color>'+kmlColor+'</color><width>'+weight+'</width></LineStyle></Style><LineString><tessellate>1</tessellate><coordinates>'+coords+'</coordinates></LineString></Placemark>';
    });
    if (!placemarks.length) { setMessage('Desenhe pelo menos uma linha antes de exportar.'); return; }
    const kml = '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>'+placemarks.join('')+'</Document></kml>';
    const url = URL.createObjectURL(new Blob([kml],{type:'application/vnd.google-earth.kml+xml'}));
    const a = document.createElement('a'); a.href=url; a.download='sem-limite-tracados.kml'; a.click(); window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    setMessage('Desenho final salvo em KML. Para gravar no inventário, importe o arquivo pelo painel abaixo.');
  }

  return <section className="panel module-view map-panel">
    <div className="panel-head"><div><h2>Mapa geográfico da rede</h2><p>Satélite • POPs • enlaces • cabos e pontos importados do KML/KMZ • desenho de rotas</p></div><span className="tag">MAPA DA REDE • {MAP_PROVIDERS.find(p=>p.id===mapSettings.provider)?.name||"OpenStreetMap"}</span></div>
    {mapError && <div className="error-banner"><AlertTriangle size={16}/>{mapError}</div>}
    <form onSubmit={searchMapAddress} className="map-address-search" style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',margin:'12px 0'}}>
      <input aria-label="Buscar endereço no mapa" value={addressQuery} onChange={e=>setAddressQuery(e.target.value)} placeholder="Buscar endereço, rua, bairro, cidade ou CEP..." style={{flex:'1 1 320px',minWidth:220}}/>
      <button className="refresh" type="submit" disabled={addressSearching}>{addressSearching ? 'Buscando...' : 'Buscar endereço'}</button>
    </form>
    {addressMessage && <p className="module-message" role="status">{addressMessage}</p>}
    <div ref={mapRef} className={`network-map${drawMode ? " is-drawing" : ""}`} />
    <div className="import-tool">
      <label className="import-field">Importar arquivo KML / KMZ<input type="file" accept=".kml,.kmz,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz" onChange={e=>setFile(e.target.files?.[0] || null)}/></label>
      <label className="import-field">Fibras por cabo<select value={fiberCount} onChange={e=>setFiberCount(e.target.value)}>{[12,24,36,48,60,72].map(n=><option key={n} value={n}>{n} fibras</option>)}</select></label>
      <button className="refresh import-button" type="button" disabled={!file || busy} onClick={importKml}>{busy ? 'Importando...' : 'Importar para o inventário'}</button>
    </div>
    {message && <div className="import-result"><p>{message}</p></div>}
    <div className="map-legend"><span><i className="map-pin"/> POPs: {mapCounts.pops}</span><span><i className="map-line"/> Enlaces com rota: {mapCounts.links}</span><span>Elementos importados: {mapCounts.cables} traçados / {mapCounts.assetPoints||0} pontos</span><small>Exibe também os elementos do inventário geográfico KML/KMZ.</small></div>
  </section>;
}


function BackboneP2PDashboard() {
  const [links,setLinks]=useState([]);
  const [optics,setOptics]=useState([]);
  const [devices,setDevices]=useState([]);
  const [history,setHistory]=useState([]);
  const [selected,setSelected]=useState('');
  const [historyMetric,setHistoryMetric]=useState('');
  const [term,setTerm]=useState('');
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [updated,setUpdated]=useState(null);
  const [editingLink,setEditingLink]=useState('');
  async function editLink(link){
    const name=window.prompt('Nome do enlace:',link.name||'');if(name===null)return;
    const code=window.prompt('Código do enlace:',link.code||'');if(code===null)return;
    const medium=window.prompt('Meio: FIBER, RADIO, ETHERNET ou OTHER',link.medium||'FIBER');if(medium===null)return;
    const capacity=window.prompt('Capacidade em bps (ex.: 1000000000):',String(link.capacity_bps||''));if(capacity===null)return;
    if(!name.trim()||!code.trim()||!['FIBER','RADIO','ETHERNET','OTHER'].includes(medium.toUpperCase())||(capacity.trim()&&(!Number.isFinite(Number(capacity))||Number(capacity)<=0))){setError('Dados inválidos. Confira nome, código, meio e capacidade.');return;}
    setEditingLink(link.id);setError('');
    try{
      const response=await apiFetch(API+'/api/v1/network/links/'+link.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:code.trim(),name:name.trim(),site_a_id:link.site_a_id,site_b_id:link.site_b_id,medium:medium.toUpperCase(),capacity_bps:capacity.trim()?Number(capacity):null,ring_id:link.ring_id||null,is_protected:Boolean(link.is_protected),notes:link.notes||null})});
      const out=await response.json();if(!response.ok)throw new Error(out.detail||'Falha ao atualizar enlace.');
      await load();setSelected(link.id);
    }catch(e){setError(e.message||'Falha ao atualizar enlace.');}finally{setEditingLink('');}
  }
  async function removeLink(link){
    if(!window.confirm('Remover o enlace '+(link.name||link.code)+'? Esta ação não poderá ser desfeita.'))return;
    setEditingLink(link.id);setError('');
    try{
      const response=await apiFetch(API+'/api/v1/network/links/'+link.id,{method:'DELETE'});
      const out=await response.json();if(!response.ok)throw new Error(out.detail||'Falha ao remover enlace.');
      if(selected===link.id)setSelected('');
      await load();
    }catch(e){setError(e.message||'Falha ao remover enlace.');}finally{setEditingLink('');}
  }
  async function load(){
    try{
      const [lr,or,dr,hr]=await Promise.all([
        apiFetch(API+'/api/v1/network/links'),
        apiFetch(API+'/api/v1/integrations/zabbix/optical-items'),
        apiFetch(API+'/api/v1/network/devices'),
        apiFetch(API+'/api/v1/network/monitoring/history?hours=24&limit=5000')
      ]);
      const [ld,od,dd,hd]=await Promise.all([lr.json(),or.json(),dr.json(),hr.json()]);
      if(!lr.ok) throw new Error(ld.detail||'Falha ao consultar enlaces do backbone.');
      setLinks(ld.items||[]);setOptics(od.items||[]);setDevices(dd.items||[]);setHistory(hd.items||[]);setUpdated(new Date());setError('');
    }catch(e){setError(e.message||'Falha no monitoramento do backbone.');}
    finally{setLoading(false);}
  }
  useEffect(()=>{load();const t=window.setInterval(load,30000);return()=>window.clearInterval(t);},[]);
  const up=links.filter(x=>String(x.operational_status||'').toUpperCase()==='UP');
  const down=links.filter(x=>String(x.operational_status||'').toUpperCase()==='DOWN');
  const protectedLinks=links.filter(x=>Boolean(x.is_protected));
  const alertLinks=links.filter(x=>!['UP','DOWN'].includes(String(x.operational_status||'').toUpperCase()));
  const filtered=links.filter(l=>[l.name,l.code,l.site_a,l.site_b].join(' ').toLocaleLowerCase('pt-BR').includes(term.toLocaleLowerCase('pt-BR')));
  const activeLink=links.find(l=>l.id===selected)||filtered[0]||links[0]||null;
  const endpointDevices=activeLink?devices.filter(d=>d.site_id===activeLink.site_a_id||d.site_id===activeLink.site_b_id):[];
  const endpointHostIds=new Set(endpointDevices.map(d=>String(d.zabbix_hostid||'')));
  const endpointOptics=optics.filter(m=>endpointHostIds.has(String(m.hostid||'')));
  const selectedDevice=endpointDevices[0]||null;
  const historyForLink=history.filter(x=>endpointDevices.some(d=>d.id===x.device_id));
  const metricKeys=[...new Set(historyForLink.map(x=>x.metric_key))];
  const activeMetric=metricKeys.includes(historyMetric)?historyMetric:(metricKeys[0]||'');
  const points=historyForLink.filter(x=>x.metric_key===activeMetric).sort((a,b)=>new Date(a.observed_at)-new Date(b.observed_at));
  const values=points.map(x=>Number(x.metric_value)).filter(Number.isFinite);
  const min=values.length?Math.min(...values):0,max=values.length?Math.max(...values):1;
  const polyline=points.map((x,i)=>{const v=Number(x.metric_value);const y=104-((v-min)/(max-min||1))*88;const xx=24+(i/Math.max(1,points.length-1))*752;return xx+','+y;}).join(' ');
  const fmt=(v,u)=>v===undefined||v===null||v===''?'—':String(v)+(u?' '+u:'');
  const capacity=l=>{const b=Number(l.capacity_bps||0);return b>=1e9?(b/1e9)+' Gbps':b>=1e6?(b/1e6)+' Mbps':'Não informada';};
  const statusLabel=l=>{const s=String(l.operational_status||'').toUpperCase();return s==='UP'?'OPERACIONAL':s==='DOWN'?'INDISPONÍVEL':'SEM CONFIRMAÇÃO';};
  const endpointOpticsFor=siteId=>endpointDevices.filter(d=>d.site_id===siteId).map(d=>({
    device:d,
    metrics:optics.filter(m=>String(m.hostid||'')===String(d.zabbix_hostid||''))
  }));
  return <section className="panel module-view backbone-dashboard">
    <div className="backbone-heading"><div><div className="eyebrow">CENTRAL DE OPERAÇÕES • NOC</div><h2>Backbone P2P</h2><p>Monitoramento dedicado dos enlaces de fibra entre POPs. Atualização automática a cada 30 segundos.</p></div><button className="refresh" onClick={load} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button></div>
    {error&&<div className="error-banner"><AlertTriangle size={16}/>{error}</div>}
    <div className="backbone-kpis">
      <article><span>ENLACES CADASTRADOS</span><b>{links.length}</b><small>Conexões POP a POP</small></article>
      <article><span>OPERACIONAIS</span><b className="bb-green">{up.length}</b><small>Status informado no inventário</small></article>
      <article><span>INDISPONÍVEIS</span><b className="bb-red">{down.length}</b><small>Marcados como DOWN</small></article>
      <article><span>SEM CONFIRMAÇÃO</span><b>{alertLinks.length}</b><small>Sem estado UP/DOWN confirmado</small></article>
      <article><span>ITENS ÓPTICOS</span><b>{optics.length}</b><small>Detectados no Zabbix</small></article>
      <article><span>EQUIPAMENTOS NAS PONTAS</span><b>{endpointDevices.length}</b><small>Para o enlace selecionado</small></article>
    </div>
    <div className="backbone-grid">
      <section className="bb-panel"><div className="bb-panel-head"><div><h3>Topologia do backbone • POP a POP</h3><p>Representação dos enlaces cadastrados, sem inventar rotas ou estados de sinal</p></div><span className="bb-live"><i/> ATUALIZAÇÃO 30S</span></div>
        {loading&&!links.length?<p className="module-message">Carregando enlaces...</p>:links.length?<div className="bb-topology">{links.map((l,i)=>{const s=String(l.operational_status||'').toUpperCase();return <button key={l.id} className={'bb-topology-link '+(l.id===activeLink?.id?'selected':'')} onClick={()=>setSelected(l.id)}><span className={'bb-status '+(s==='UP'?'is-up':s==='DOWN'?'is-down':'is-unknown')}></span><span className="bb-topology-pop"><small>POP A</small><b>{l.site_a}</b></span><span className="bb-topology-fiber"><i/><small>{l.name||l.code} • {capacity(l)}</small><i/></span><span className="bb-topology-pop"><small>POP B</small><b>{l.site_b}</b></span><strong className={'bb-pill '+(s==='UP'?'bb-green':s==='DOWN'?'bb-red':'')}>{statusLabel(l)}</strong></button>})}</div>:<p className="module-message">Nenhum enlace cadastrado. Cadastre os enlaces em Fibras e enlaces.</p>}
      </section>
      <section className="bb-panel"><div className="bb-panel-head"><div><h3>Alertas e estado</h3><p>Conforme status cadastrado</p></div></div>
        {down.length?down.map(l=><div className="bb-alert bb-alert-red" key={l.id}><AlertTriangle size={17}/><div><b>Enlace marcado como DOWN</b><small>{l.site_a} ↔ {l.site_b}</small></div></div>):<p className="module-message">Nenhum enlace marcado como DOWN no inventário.</p>}
        {alertLinks.length>0&&<div className="bb-alert bb-alert-amber"><AlertTriangle size={17}/><div><b>{alertLinks.length} enlace(s) sem confirmação</b><small>Configure a verificação de disponibilidade para distinguir falha de ausência de dados.</small></div></div>}
      </section>
      <section className="bb-panel bb-wide"><div className="bb-panel-head"><div><h3>Enlaces do backbone</h3><p>Selecione um enlace para abrir os detalhes das duas pontas</p></div><input className="bb-search" value={term} onChange={e=>setTerm(e.target.value)} placeholder="Buscar enlace, POP ou código..."/></div>
        <div className="bb-table-wrap"><table className="bb-table"><thead><tr><th>Enlace (POP A ↔ POP B)</th><th>Meio</th><th>Capacidade</th><th>Proteção</th><th>Status</th><th>Ação</th></tr></thead><tbody>{filtered.map(l=><tr key={l.id} className={activeLink?.id===l.id?'selected':''}><td><b>{l.site_a} ↔ {l.site_b}</b><small>{l.name} • {l.code}</small></td><td>{l.medium||'—'}</td><td>{capacity(l)}</td><td>{l.is_protected?'Sim':'Não'}</td><td><span className={'bb-pill '+(l.operational_status==='UP'?'bb-green':l.operational_status==='DOWN'?'bb-red':'')}>{statusLabel(l)}</span></td><td><div className="bb-row-actions"><button className="bb-select-link" onClick={()=>setSelected(l.id)}>Detalhes</button><button className="bb-select-link" disabled={editingLink===l.id} onClick={()=>editLink(l)} title="Editar dados do enlace">Editar</button><button className="bb-select-link bb-danger-action" disabled={editingLink===l.id} onClick={()=>removeLink(l)} title="Remover enlace">Remover</button></div></td></tr>)}</tbody></table></div>
        {!filtered.length&&<p className="module-message">Nenhum enlace corresponde à busca.</p>}
      </section>
      <section className="bb-panel"><div className="bb-panel-head"><div><h3>Detalhes do enlace: {activeLink?activeLink.site_a+' ↔ '+activeLink.site_b:'selecione um enlace'}</h3><p>Equipamentos e telemetria vinculados aos POPs de origem e destino</p></div></div>
        {activeLink?<><div className="bb-endpoints"><article><small>POP DE ORIGEM</small><b>{activeLink.site_a}</b><span>{endpointDevices.filter(d=>d.site_id===activeLink.site_a_id).map(d=>d.display_name+' • '+(d.management_ip||'IP não cadastrado')).join(' | ')||'Nenhum equipamento cadastrado neste POP'}</span></article><div className="bb-fiber-center"><Cable size={24}/><b>FIBRA ÓPTICA</b><span>{capacity(activeLink)}</span></div><article><small>POP DE DESTINO</small><b>{activeLink.site_b}</b><span>{endpointDevices.filter(d=>d.site_id===activeLink.site_b_id).map(d=>d.display_name+' • '+(d.management_ip||'IP não cadastrado')).join(' | ')||'Nenhum equipamento cadastrado neste POP'}</span></article></div>
        <div className="bb-panel-head"><div><h3>Sinal óptico SFP nas duas pontas</h3><p>TX e RX separados por equipamento; somente valores efetivamente recebidos do Zabbix</p></div></div>
        <div className="bb-optic-endpoints">{[{id:activeLink.site_a_id,name:activeLink.site_a,side:'PONTA A'},{id:activeLink.site_b_id,name:activeLink.site_b,side:'PONTA B'}].map(side=><article className="bb-optic-endpoint" key={side.id}><div className="bb-optic-endpoint-head"><span>{side.side}</span><b>{side.name}</b></div>
          {endpointOpticsFor(side.id).length?endpointOpticsFor(side.id).map(({device,metrics})=><div className="bb-optic-device" key={device.id}><div className="bb-optic-device-head"><b>{device.display_name}</b><small>{device.vendor||'Fabricante não informado'} {device.model||''} • {device.management_ip||'IP não cadastrado'}</small></div>
            {metrics.length>0?<><div className="bb-optic-all"><div className="bb-optic-device-head"><b>{metrics.length} item(ns) óptico(s) identificados no Zabbix</b><small>Leituras individuais; a porta SFP física ainda não é presumida pela interface de gerenciamento</small></div>{metrics.map((m,i)=><div className="bb-optic-row" key={m.itemid||i}><span className="bb-optic-kind">{m.metric_direction||'OUTRO'}</span><div><b>{m.name||m.key_||'Item sem nome'}</b><small>Chave: {m.key_||'—'} • Item: {m.itemid||'—'} • Dica de porta: {m.port_hint||'não informada'}</small></div><strong>{fmt(m.lastvalue,m.units)}</strong></div>)}</div></>:<p className="module-message">Nenhum item óptico identificado para este equipamento.</p>}
          </div>):<p className="module-message">Nenhum equipamento deste POP está associado a um host Zabbix com telemetria óptica identificada.</p>}
        </article>)}</div></>:<p className="module-message">Selecione um enlace na tabela.</p>}
      </section>
      <section className="bb-panel"><div className="bb-panel-head"><div><h3>Tráfego e histórico • últimas 24 horas</h3><p>Curva baseada nas amostras históricas já armazenadas</p></div>{metricKeys.length>0&&<select value={activeMetric} onChange={e=>setHistoryMetric(e.target.value)}>{metricKeys.map(k=><option key={k} value={k}>{k}</option>)}</select>}</div>
        {points.length>1?<><div className="bb-chart-meta"><b>{points[points.length-1].display_name||points[points.length-1].hostname||'Equipamento'}</b><span>{points.length} amostras • {points[0].unit||'unidade não informada'}</span></div><svg className="bb-history-chart" viewBox="0 0 800 120" role="img" aria-label="Histórico de telemetria"><line x1="24" y1="16" x2="776" y2="16"/><line x1="24" y1="60" x2="776" y2="60"/><line x1="24" y1="104" x2="776" y2="104"/><polyline points={polyline}/></svg><div className="bb-chart-values"><span>Mín. {min}</span><b>Último {values[values.length-1]}</b><span>Máx. {max}</span></div></>:<p className="module-message">Aguardando amostras históricas dos equipamentos vinculados aos POPs selecionados. O gráfico só aparecerá quando houver leituras armazenadas.</p>}
      </section>
      <section className="bb-panel"><div className="bb-panel-head"><div><h3>Integridade do backbone</h3><p>Dados reais do inventário</p></div></div><div className="bb-health-row"><span>Enlaces com rota geográfica</span><b>{links.filter(l=>l.route_geojson).length} / {links.length}</b></div><div className="bb-health-row"><span>Enlaces protegidos</span><b>{protectedLinks.length} / {links.length}</b></div><div className="bb-health-row"><span>Última atualização</span><b>{updated?updated.toLocaleTimeString('pt-BR'):'—'}</b></div><div className="bb-note">O status do enlace é o estado cadastrado no inventário. A confirmação automática de queda exige coleta ICMP/porta e associação explícita das portas SFP nas duas pontas.</div></section>
    </div>
  </section>;
}


function DeviceResourcePanel() {
  const [devices,setDevices]=useState([]);
  const [selected,setSelected]=useState('');
  const [data,setData]=useState(null);
  const [ports,setPorts]=useState([]);
  const [trafficRates,setTrafficRates]=useState([]);
  const [trafficHistory,setTrafficHistory]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [period,setPeriod]=useState('24');
  const [section,setSection]=useState('overview');
  const switches=devices.filter(d=>String(d.device_type||'').toUpperCase()==='SWITCH');
  async function loadDevices(){
    const response=await apiFetch(API+'/api/v1/network/devices?device_type=SWITCH');
    const payload=await response.json();
    if(!response.ok) throw new Error(payload.detail||'Falha ao carregar switches cadastrados.');
    const list=payload.items||[];
    setDevices(list);
    setSelected(current=>list.some(d=>d.id===current)?current:(list[0]?.id||''));
    return list;
  }
  async function loadSwitch(deviceId){
    if(!deviceId){setData(null);setPorts([]);setTrafficRates([]);setTrafficHistory([]);return;}
    const [resourceResponse,portResponse,trafficResponse]=await Promise.all([
      apiFetch(API+'/api/v1/network/devices/'+deviceId+'/resources?hours='+period),
      apiFetch(API+'/api/v1/network/devices/'+deviceId+'/ports'),
      apiFetch(API+'/api/v1/network/devices/'+deviceId+'/traffic?hours='+period)
    ]);
    const [resourcePayload,portPayload,trafficPayload]=await Promise.all([resourceResponse.json(),portResponse.json(),trafficResponse.json()]);
    if(!resourceResponse.ok) throw new Error(resourcePayload.detail||'Falha ao consultar telemetria do switch.');
    if(!portResponse.ok) throw new Error(portPayload.detail||'Falha ao consultar inventário de portas.');
    if(!trafficResponse.ok) throw new Error(trafficPayload.detail||'Falha ao consultar taxas de interface.');
    setData(resourcePayload);
    setPorts(portPayload.items||[]);
    setTrafficRates(trafficPayload.items||[]);
    setTrafficHistory(trafficPayload.history||[]);
  }
  async function refresh(){
    setLoading(true);
    try{
      const list=devices.length?devices:await loadDevices();
      const id=selected||list[0]?.id;
      if(id) await loadSwitch(id);
      setError('');
    }catch(e){setError(e.message||'Falha ao consultar switch.');}
    finally{setLoading(false);}
  }
  useEffect(()=>{loadDevices().catch(e=>setError(e.message||'Falha ao carregar switches.')).finally(()=>setLoading(false));},[]);
  useEffect(()=>{
    if(!selected)return;
    let cancelled=false;
    setLoading(true);
    Promise.all([
      apiFetch(API+'/api/v1/network/devices/'+selected+'/resources?hours='+period).then(async r=>{const p=await r.json();if(!r.ok)throw new Error(p.detail||'Falha ao consultar telemetria.');return p;}),
      apiFetch(API+'/api/v1/network/devices/'+selected+'/ports').then(async r=>{const p=await r.json();if(!r.ok)throw new Error(p.detail||'Falha ao consultar portas.');return p;}),
      apiFetch(API+'/api/v1/network/devices/'+selected+'/traffic?hours='+period).then(async r=>{const p=await r.json();if(!r.ok)throw new Error(p.detail||'Falha ao consultar taxas de interface.');return p;})
    ]).then(([resources,portPayload,trafficPayload])=>{if(!cancelled){setData(resources);setPorts(portPayload.items||[]);setTrafficRates(trafficPayload.items||[]);setTrafficHistory(trafficPayload.history||[]);setError('');}})
      .catch(e=>{if(!cancelled)setError(e.message||'Falha ao consultar switch.');})
      .finally(()=>{if(!cancelled)setLoading(false);});
    return()=>{cancelled=true;};
  },[selected,period]);
  const groups=data?.current||{};
  const cards=[
    {key:'CPU',label:'Processador',items:groups.CPU||[]},
    {key:'MEMORY',label:'Memória',items:groups.MEMORY||[]},
    {key:'TEMPERATURE',label:'Temperatura',items:groups.TEMPERATURE||[]},
    {key:'OPTICAL',label:'Óptica / SFP',items:groups.OPTICAL||[]},
    {key:'PING',label:'Disponibilidade / ICMP',items:groups.PING||[]},
    {key:'UPTIME',label:'Tempo ligado',items:groups.UPTIME||[]}
  ];
  const valueText=item=>item?.lastvalue===undefined||item?.lastvalue===null||item?.lastvalue===''?'Sem dados':String(item.lastvalue)+(item.units?' '+item.units:'');
  const device=data?.device;
  const upPorts=ports.filter(p=>String(p.oper_status).toUpperCase()==='UP').length;
  const downPorts=ports.filter(p=>String(p.oper_status).toUpperCase()==='DOWN').length;
  const unknownPorts=ports.length-upPorts-downPorts;
  const interfaceItems=groups.INTERFACE||[];
  const opticalItems=groups.OPTICAL||[];
  const fmtSpeed=value=>{const n=Number(value);if(!Number.isFinite(n)||n<=0)return 'Não cadastrada';if(n>=1e9)return (n/1e9)+' Gbps';if(n>=1e6)return (n/1e6)+' Mbps';return n+' bps';};
  const rateMbps=item=>{
    const n=Number(item?.lastvalue);
    if(!Number.isFinite(n))return null;
    const raw=String(item?.units||'').trim();
    if(['Bps','B/s','byte/s','bytes/s'].includes(raw))return n*8/1e6;
    const unit=raw.toLowerCase().replace(/\s/g,'');
    if(['bps','bit/s','bits/s'].includes(unit))return n/1e6;
    if(['kbps','kbit/s','kbits/s'].includes(unit))return n/1e3;
    if(['mbps','mbit/s','mbits/s'].includes(unit))return n;
    if(['gbps','gbit/s','gbits/s'].includes(unit))return n*1e3;
    return null;
  };
  return <section className="panel" style={{marginBottom:18}}>
    <div className="panel-head"><div><h2>Central de switches</h2><p>Visão operacional, portas, tráfego e telemetria recebida do Zabbix.</p></div><span className="tag">SWITCH NOC</span></div>
    <div className="import-tool">
      <label className="import-field">Selecionar switch
        <select value={selected} onChange={e=>setSelected(e.target.value)}>
          <option value="">Selecione um switch...</option>
          {switches.map(d=><option key={d.id} value={d.id}>{d.display_name} {d.management_ip?'— '+d.management_ip:''}</option>)}
        </select>
      </label>
      <label className="import-field">Histórico
        <select value={period} onChange={e=>setPeriod(e.target.value)}><option value="6">6 horas</option><option value="24">24 horas</option><option value="72">3 dias</option><option value="168">7 dias</option><option value="720">30 dias</option></select>
      </label>
      <button className="refresh import-button" type="button" onClick={refresh} disabled={loading||!selected}><RefreshCw size={15} className={loading?'spin':''}/> Atualizar</button>
    </div>
    {error&&<div className="error-banner"><AlertTriangle size={16}/>{error}</div>}
    {!switches.length&&!loading&&<p className="module-message">Nenhum switch cadastrado no inventário. Importe um host do Zabbix como tipo SWITCH para começar.</p>}
    {device&&<>
      <div className="module-message"><b>{device.display_name}</b> • {device.vendor||'Fabricante não informado'} {device.model||''} • IP {device.management_ip||'não informado'} • POP {device.site_name||'não associado'} • Firmware {device.firmware_version||'não informado'}</div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:10,margin:'14px 0'}}>
        <article className="metric"><div className="metric-copy"><span>Portas cadastradas</span><strong>{ports.length}</strong><small>Inventário SL Monitor</small></div></article>
        <article className="metric"><div className="metric-copy"><span>Portas UP</span><strong>{upPorts}</strong><small>Estado operacional cadastrado</small></div></article>
        <article className="metric"><div className="metric-copy"><span>Portas DOWN</span><strong>{downPorts}</strong><small>Estado operacional cadastrado</small></div></article>
        <article className="metric"><div className="metric-copy"><span>Sem confirmação</span><strong>{unknownPorts}</strong><small>Estado não informado</small></div></article>
      </div>
      <div className="toolbar" style={{marginTop:12,flexWrap:'wrap'}}>
        {[
          ['overview','Resumo'],['ports','Portas'],['traffic','Tráfego'],['optical','Óptica / SFP'],['history','Histórico'],['management','Gerenciamento']
        ].map(([key,label])=><button key={key} type="button" className={'refresh '+(section===key?'active':'')} onClick={()=>setSection(key)}>{label}</button>)}
      </div>
      {section==='overview'&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:12,marginTop:14}}>
        {cards.map(card=><article key={card.key} style={{border:'1px solid var(--border,#dfe4ea)',borderRadius:10,padding:14,minWidth:0}}>
          <div style={{fontSize:12,fontWeight:700,letterSpacing:'.04em',opacity:.7}}>{card.label.toUpperCase()}</div>
          <b style={{display:'block',fontSize:22,margin:'8px 0'}}>{card.items.length?card.items.length+' leitura(s)':'Sem dados'}</b>
          {card.items.slice(0,3).map((item,i)=><div key={item.itemid||item.key||i} style={{fontSize:12,marginTop:7,overflowWrap:'anywhere'}}><span>{item.name}</span><br/><strong>{valueText(item)}</strong></div>)}
        </article>)}
      </div>}
      {section==='ports'&&<div style={{marginTop:16}}>
        <div className="panel-head"><div><h3>Inventário de portas</h3><p>Portas cadastradas no SL Monitor. Estados desconhecidos não são presumidos.</p></div></div>
        {ports.length?<><p className="module-message">Descoberta automática a partir dos itens SNMP recebidos pelo conector Zabbix. Portas sem identificação de nome aparecem como ifIndex até o template fornecer ifName/ifDescr.</p><div className="bb-table-wrap"><table className="bb-table"><thead><tr><th>Porta</th><th>Descrição / alias</th><th>Admin.</th><th>Oper.</th><th>Velocidade</th><th>Duplex</th><th>Índice SNMP</th><th>MAC</th><th>Item RX</th><th>Item TX</th></tr></thead><tbody>
          {ports.map((p,i)=><tr key={p.id||i}><td><b>{p.port_name}</b></td><td>{p.description||'—'}</td><td>{p.admin_status||'UNKNOWN'}</td><td><b>{p.oper_status||'UNKNOWN'}</b></td><td>{fmtSpeed(p.speed_bps)}</td><td>{p.duplex||'—'}</td><td>{p.if_index??'—'}</td><td>{p.mac_address||'—'}</td><td>{p.zabbix_item_rx||'Não associado'}</td><td>{p.zabbix_item_tx||'Não associado'}</td></tr>)}
        </tbody></table></div></>:<p className="module-message">Nenhuma porta descoberta ainda. O conector precisa enviar itens SNMP de interface do switch (ifName/ifDescr, ifOperStatus e contadores ifIn/ifOut ou ifHCIn/ifHCOut). A descoberta é automática no próximo relatório do Zabbix.</p>}
      </div>}
      {section==='traffic'&&<div style={{marginTop:16}}>
        <div className="panel-head"><div><h3>Tráfego por interface</h3><p>Taxa calculada por delta dos contadores SNMP IF-MIB, sem perda de precisão dos contadores de 64 bits.</p></div></div>
        {trafficRates.length>0?<div className="bb-table-wrap"><table className="bb-table"><thead><tr><th>Porta</th><th>Direção</th><th>ifIndex</th><th>Contador</th><th>Largura</th><th>Taxa calculada</th><th>Estado da amostra</th><th>Última coleta</th></tr></thead><tbody>{trafficRates.map((rate,i)=><tr key={rate.id||rate.zabbix_itemid||i}><td><b>{rate.port_name||'Porta não associada'}</b></td><td>{rate.direction}</td><td>{rate.if_index??'—'}</td><td>{rate.counter_value??'—'}</td><td>{rate.counter_bits} bits</td><td><b>{rate.rate_status==='VALID'&&rate.rate_mbps!==null?Number(rate.rate_mbps).toFixed(3)+' Mbps':'—'}</b></td><td>{rate.rate_status==='VALID'?'Válida':rate.rate_status==='WARMUP'?'Aguardando próxima leitura':rate.rate_status==='RESET'?'Reset detectado':rate.rate_status==='STALE'?'Intervalo acima de 5 min':'Intervalo inválido'}</td><td>{rate.observed_at?new Date(rate.observed_at).toLocaleString('pt-BR'):'—'}</td></tr>)}</tbody></table></div>:<p className="module-message">Ainda não há duas leituras válidas de contadores para calcular a taxa. A taxa aparecerá após a próxima coleta SNMP compatível. Não há estimativa baseada em um único contador.</p>}
        <p className="module-message">Contadores de 32 bits e 64 bits são tratados separadamente. Rollover só é aceito quando o valor anterior está próximo do limite e o atual próximo de zero; outros recuos são marcados como reset.</p>
        <div className="panel-head" style={{marginTop:22}}><div><h3>Histórico de taxas válidas</h3><p>Registros calculados no período selecionado: {trafficHistory.length} amostra(s).</p></div></div>
        {trafficHistory.length?<div className="bb-table-wrap"><table className="bb-table"><thead><tr><th>Data/hora</th><th>Porta</th><th>Direção</th><th>Taxa</th><th>ifIndex</th></tr></thead><tbody>{trafficHistory.slice(0,200).map((sample,i)=><tr key={sample.id||i}><td>{sample.observed_at?new Date(sample.observed_at).toLocaleString('pt-BR'):'—'}</td><td>{sample.port_name||'Não associada'}</td><td>{sample.direction}</td><td><b>{Number(sample.rate_mbps).toFixed(3)} Mbps</b></td><td>{sample.if_index??'—'}</td></tr>)}</tbody></table></div>:<p className="module-message">Ainda não existem amostras de taxa válidas neste período.</p>}
        {interfaceItems.length?<div className="bb-table-wrap"><table className="bb-table"><thead><tr><th>Porta</th><th>Direção</th><th>Índice</th><th>Métrica</th><th>Chave Zabbix</th><th>Valor recebido</th><th>Taxa (Mbps)</th><th>Última coleta</th></tr></thead><tbody>{interfaceItems.map((item,i)=><tr key={item.itemid||i}><td><b>{item.port_name||'Não associada'}</b></td><td>{item.direction||'—'}</td><td>{item.if_index??'—'}</td><td>{item.name}</td><td>{item.key||'—'}</td><td><b>{valueText(item)}</b></td><td>{rateMbps(item)===null?'—':rateMbps(item).toFixed(3)+' Mbps'}</td><td>{item.lastclock?new Date(Number(item.lastclock)*1000).toLocaleString('pt-BR'):'—'}</td></tr>)}</tbody></table></div>:<p className="module-message">Sem itens de tráfego/interface recebidos para este switch. Configure no Zabbix a coleta SNMP de ifInOctets/ifOutOctets ou ifHCInOctets/ifHCOutOctets e os contadores correspondentes.</p>}
      </div>}
      {section==='optical'&&<div style={{marginTop:16}}>
        <div className="panel-head"><div><h3>Diagnóstico óptico / SFP</h3><p>Potência RX/TX, temperatura, tensão e corrente conforme os itens disponíveis no Zabbix.</p></div></div>
        {opticalItems.length?<div className="bb-table-wrap"><table className="bb-table"><thead><tr><th>Porta SFP</th><th>Direção / sensor</th><th>Leitura</th><th>Índice</th><th>Chave Zabbix</th><th>Valor</th><th>Unidade</th><th>Última coleta</th></tr></thead><tbody>{opticalItems.map((item,i)=><tr key={item.itemid||i}><td><b>{item.port_name||'Não associada'}</b></td><td>{item.direction||'—'}</td><td>{item.name}</td><td>{item.if_index??'—'}</td><td>{item.key||'—'}</td><td><b>{item.lastvalue??'—'}</b></td><td>{item.units||'—'}</td><td>{item.lastclock?new Date(Number(item.lastclock)*1000).toLocaleString('pt-BR'):'—'}</td></tr>)}</tbody></table></div>:<p className="module-message">Nenhuma leitura óptica disponível. É necessário que o template SNMP do fabricante exponha os sensores SFP.</p>}
      </div>}
      {section==='history'&&<div style={{marginTop:16}}>
        <div className="panel-head"><div><h3>Histórico de telemetria</h3><p>Últimos {period} hora(s), conforme amostras persistidas no PostgreSQL.</p></div></div>
        {loading&&!data?<p className="module-message">Carregando histórico...</p>:data?.history?.length?<div className="bb-table-wrap"><table className="bb-table"><thead><tr><th>Porta</th><th>Índice</th><th>Métrica</th><th>Valor</th><th>Unidade</th><th>Data/hora</th></tr></thead><tbody>{data.history.slice(0,100).map((item,i)=><tr key={item.id||i}><td>{item.port_name||"Equipamento"}</td><td>{item.if_index??"—"}</td><td>{item.metric_key}</td><td><b>{item.metric_value}</b></td><td>{item.unit||'—'}</td><td>{item.observed_at?new Date(item.observed_at).toLocaleString('pt-BR'):'—'}</td></tr>)}</tbody></table></div>:<p className="module-message">Ainda não há amostras históricas. O histórico começa a ser preenchido quando o conector envia itens numéricos reconhecidos.</p>}
      </div>}
      {section==='management'&&<div style={{marginTop:16,border:'1px solid var(--border,#dfe4ea)',borderRadius:10,padding:16}}>
        <h3>Gerenciamento protegido</h3>
        <p>O gerenciamento de configuração ficará separado do monitoramento. Cada alteração exigirá usuário autorizado, registro de auditoria, visualização da configuração atual e confirmação explícita antes da execução.</p>
        <div className="module-message"><b>Estado atual: somente leitura.</b> O Zabbix permanece somente leitura. Nenhum comando de configuração é enviado ao switch nesta etapa.</div>
        <ul className="steps"><li><span>1</span> Controle de acesso por perfil e permissões</li><li><span>2</span> Adaptador seguro por fabricante (Huawei, MikroTik e ZTE)</li><li><span>3</span> Pré-visualização e confirmação de cada mudança</li><li><span>4</span> Auditoria, resultado e opção de reversão quando suportada</li></ul>
      </div>}
      <p className="module-message">Último relatório do conector: {data?.last_connector_seen?new Date(data.last_connector_seen).toLocaleString('pt-BR'):'sem registro'} • Telemetria ausente permanece como “Sem dados”; nenhuma velocidade, utilização ou potência é estimada.</p>
    </>}
  </section>;
}

function OtdrRemoteTest() {
  const [fiber,setFiber]=useState('FO-01');
  const [wavelength,setWavelength]=useState('1310');
  const [range,setRange]=useState('Auto');
  const [pulse,setPulse]=useState('Auto');
  const [averaging,setAveraging]=useState('Auto');
  const [connector,setConnector]=useState('SC/APC');
  const [notes,setNotes]=useState('');
  const [exfoAddress,setExfoAddress]=useState('');
  const [exfoPorts,setExfoPorts]=useState('16');
  const [anritsuPop,setAnritsuPop]=useState('');
  const [anritsuModule,setAnritsuModule]=useState('');
  const [anritsuAddress,setAnritsuAddress]=useState('');
  const [anritsuWavelength,setAnritsuWavelength]=useState('1310 / 1550');
  const [opticalPath,setOpticalPath]=useState('guarulhos');
  const [message,setMessage]=useState('');
  const card={border:'1px solid #e3eaf1',borderRadius:10,padding:16,minWidth:0};
  const field={display:'block',width:'100%',boxSizing:'border-box',marginTop:6,padding:'10px 11px',border:'1px solid #cbd5df',borderRadius:8,background:'#fff',color:'#203a54'};
  const label={display:'block',fontSize:12,fontWeight:700,color:'#53677a',marginTop:12};
  const tag={display:'inline-flex',alignItems:'center',padding:'5px 9px',borderRadius:20,background:'#fff4df',color:'#8b5b16',fontSize:11,fontWeight:800};
  return <section className="panel module-view" style={{padding:22}}>
    <div className="panel-head"><div><div className="eyebrow">ENGENHARIA ÓPTICA • MONITORAMENTO REMOTO</div><h2 style={{fontSize:20}}>Central de testes OTDR</h2><p>Arquitetura híbrida EXFO OTH-7000 + Anritsu MT9090A</p></div><span className="tag">AMBIENTE DEV • CONFIGURAÇÃO</span></div>
    <div style={{display:'flex',gap:10,alignItems:'flex-start',padding:'12px 14px',border:'1px solid #f0d7a9',background:'#fff9ed',borderRadius:9,color:'#8b5b16',fontSize:12,marginBottom:18}}>
      <AlertTriangle size={18}/><div><b>Integração ainda não conectada</b><div>Esta etapa cadastra a topologia visualmente. Não envia comandos aos equipamentos, não salva no servidor e não executa medições.</div></div>
    </div>

    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(270px,1fr))',gap:14}}>
      <article style={card}>
        <div className="eyebrow">UNIDADE CENTRAL • GUARULHOS</div>
        <h3 style={{fontSize:16,color:'#203a54',margin:'8px 0'}}>EXFO OTH-7000</h3>
        <div style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:10}}><span style={tag}>OTDR remoto principal</span><span style={tag}>API REST documentada</span></div>
        <label style={label}>Endereço IP / hostname<input style={field} value={exfoAddress} onChange={e=>setExfoAddress(e.target.value)} placeholder="Ex.: 192.168.50.100"/></label>
        <label style={label}>Capacidade/portas ópticas<select style={field} value={exfoPorts} onChange={e=>setExfoPorts(e.target.value)}><option value="1">1 porta</option><option value="4">4 portas</option><option value="16">16 portas</option><option value="48">48 portas duplex LC/APC</option><option value="64">64 portas MPO/APC (conforme versão)</option><option value="externa">Expansão por chave óptica externa</option></select></label>
        <p style={{fontSize:11,color:'#718096',lineHeight:1.5}}>O número real de portas depende da variante adquirida. O fabricante documenta API REST e opções de chave óptica interna/externa.</p>
        <div style={{borderTop:'1px solid #edf1f5',paddingTop:10,marginTop:10,fontSize:12}}><b>Condição:</b> <span style={{color:'#a66a12'}}>Aguardando IP, ativação da API e validação de acesso</span></div>
      </article>

      <article style={card}>
        <div className="eyebrow">UNIDADE REMOTA • POP</div>
        <h3 style={{fontSize:16,color:'#203a54',margin:'8px 0'}}>Anritsu MT9090A</h3>
        <div style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:10}}><span style={tag}>Equipamento complementar</span><span style={tag}>Medição no POP</span></div>
        <label style={label}>POP onde ficará instalado<input style={field} value={anritsuPop} onChange={e=>setAnritsuPop(e.target.value)} placeholder="Informe o nome do POP"/></label>
        <label style={label}>Módulo μOTDR instalado<input style={field} value={anritsuModule} onChange={e=>setAnritsuModule(e.target.value)} placeholder="Ex.: MU909014B1"/></label>
        <label style={label}>Endereço IP (se houver)<input style={field} value={anritsuAddress} onChange={e=>setAnritsuAddress(e.target.value)} placeholder="IP de gerenciamento"/></label>
        <label style={label}>Comprimentos de onda<select style={field} value={anritsuWavelength} onChange={e=>setAnritsuWavelength(e.target.value)}><option>1310 / 1550</option><option>1625</option><option>1650</option><option>A confirmar no módulo</option></select></label>
        <div style={{borderTop:'1px solid #edf1f5',paddingTop:10,marginTop:10,fontSize:12}}><b>Condição:</b> <span style={{color:'#a66a12'}}>Módulo e interface remota não validados</span></div>
      </article>
    </div>

    <section style={{...card,marginTop:15}}>
      <div className="panel-head"><div><h3 style={{fontSize:15}}>Topologia óptica entre Guarulhos e o POP</h3><p>Defina como a fibra chegará ao equipamento central.</p></div><span className="tag">PLANEJAMENTO</span></div>
      <label style={label}>Caminho físico das fibras<select style={field} value={opticalPath} onChange={e=>setOpticalPath(e.target.value)}><option value="guarulhos">As fibras monitoradas chegam fisicamente a Guarulhos</option><option value="dedicated">Há fibras dedicadas de retorno entre o POP e Guarulhos</option><option value="separate">As fibras ficam somente no POP remoto</option><option value="unknown">Ainda não definido</option></select></label>
      <div style={{marginTop:13,padding:13,borderRadius:8,background:opticalPath==='separate'?'#fff5e8':'#f2f7fb',color:opticalPath==='separate'?'#8b5b16':'#34536e',fontSize:12,lineHeight:1.55}}>
        {opticalPath==='separate' ? <><b>Atenção:</b> se a fibra termina somente no POP remoto, o EXFO em Guarulhos não consegue testá-la diretamente. Será necessário instalar uma unidade de teste/chave óptica nesse POP ou criar um caminho óptico dedicado até Guarulhos.</> : opticalPath==='unknown' ? 'A topologia física ainda precisa ser levantada antes de definir portas e chaves ópticas.' : 'O teste centralizado só funcionará nas fibras efetivamente conectadas ao ponto de teste em Guarulhos, com a chave óptica e os acopladores adequados.'}
      </div>
    </section>

    <section style={{...card,marginTop:15}}>
      <div className="panel-head"><div><h3 style={{fontSize:15}}>Configuração do teste solicitado</h3><p>Seleção de fibra e parâmetros; ainda não enviados a nenhum equipamento.</p></div><span className="tag">NÃO EXECUTADO</span></div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:12}}>
        <label style={label}>Fibra<select style={field} value={fiber} onChange={e=>setFiber(e.target.value)}>{['FO-01','FO-02','FO-03','FO-04','FO-05','FO-06','FO-07','FO-08'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label style={label}>Equipamento para este teste<select style={field} defaultValue="exfo"><option value="exfo">EXFO OTH-7000 • Guarulhos</option><option value="anritsu">Anritsu MT9090A • POP cadastrado</option></select></label>
        <label style={label}>Comprimento de onda<select style={field} value={wavelength} onChange={e=>setWavelength(e.target.value)}><option value="1310">1310 nm</option><option value="1550">1550 nm</option><option value="1625">1625 nm</option><option value="1650">1650 nm</option></select></label>
        <label style={label}>Faixa de distância<select style={field} value={range} onChange={e=>setRange(e.target.value)}>{['Auto','5 km','10 km','25 km','50 km','100 km'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label style={label}>Largura do pulso<select style={field} value={pulse} onChange={e=>setPulse(e.target.value)}>{['Auto','5 ns','10 ns','30 ns','100 ns','300 ns','1 μs'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label style={label}>Tempo de média<select style={field} value={averaging} onChange={e=>setAveraging(e.target.value)}>{['Auto','15 s','30 s','60 s','180 s'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label style={label}>Conector de referência<select style={field} value={connector} onChange={e=>setConnector(e.target.value)}><option>SC/APC</option><option>SC/UPC</option><option>FC/APC</option><option>FC/UPC</option></select></label>
      </div>
      <label style={label}>Observações do operador<textarea style={{...field,minHeight:76}} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Suspeita de rompimento, chamado, trecho ou referência..."/></label>
      <div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:14}}>
        <button className="refresh import-button" type="button" disabled title="Aguardando integração real com a API do equipamento">Executar teste OTDR</button>
        <button className="refresh" type="button" onClick={()=>{setFiber('FO-01');setWavelength('1310');setRange('Auto');setPulse('Auto');setAveraging('Auto');setConnector('SC/APC');setNotes('');setMessage('Parâmetros do teste restaurados.');}}>Restaurar parâmetros</button>
      </div>
      {message && <p className="module-message">{message}</p>}
    </section>

    <section style={{...card,marginTop:15}}>
      <h3 style={{fontSize:15,color:'#203a54',marginTop:0}}>Próximas etapas de integração</h3>
      <div className="module-list">
        <div className="module-row"><b>1. EXFO</b><span>Obter IP, ativar modo Client API e validar /help/api</span></div>
        <div className="module-row"><b>2. Chave óptica</b><span>Confirmar portas internas ou modelo externo e compatibilidade</span></div>
        <div className="module-row"><b>3. Anritsu</b><span>Identificar módulo μOTDR, firmware e método real de comunicação</span></div>
        <div className="module-row"><b>4. Backend SL Monitor</b><span>Criar credenciais seguras, cadastro persistente e proxy de API</span></div>
        <div className="module-row"><b>5. Resultados</b><span>Importar .SOR real, analisar eventos e associar distância ao mapa</span></div>
      </div>
      <div style={{height:170,border:'1px dashed #cbd5df',borderRadius:8,display:'grid',placeItems:'center',textAlign:'center',color:'#8493a3',padding:16,marginTop:14}}>
        <div><Cable size={28}/><b style={{display:'block',marginTop:8}}>Nenhum traço OTDR disponível</b><small>O gráfico, eventos, distância e perda só aparecerão após uma medição real.</small></div>
      </div>
    </section>
  </section>;
}



function ManualBackupPanel() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('info');
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [restoreFile, setRestoreFile] = useState(null);
  const [validation, setValidation] = useState(null);
  const [restoring, setRestoring] = useState(false);

  async function request(path, options={}) {
    const response = await apiFetch(API + path, {
      ...options,
      headers: { ...(options.headers || {}) },
      cache: 'no-store'
    });
    if (!response.ok) {
      let detail = 'Não foi possível concluir a operação.';
      try { const payload = await response.json(); detail = typeof payload.detail === 'string' ? payload.detail : (payload.detail?.message || JSON.stringify(payload.detail) || detail); } catch {}
      throw new Error(detail);
    }
    return response;
  }

  async function loadHistory() {
    setHistoryLoading(true);
    try {
      const response = await request('/api/v1/admin/backup/history');
      const payload = await response.json();
      setHistory(payload.items || []);
    } catch (err) {
      setMessage(err.message || 'Falha ao consultar o histórico.');
      setMessageType('error');
    } finally { setHistoryLoading(false); }
  }

  useEffect(()=>{loadHistory();},[]);

  async function createBackup() {
    setBusy(true); setMessage('');
    try {
      const response = await request('/api/v1/admin/backup');
      const blob = await response.blob();
      const filename = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] || 'sl-monitor-backup.zip';
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
      window.URL.revokeObjectURL(url);
      setMessage('Backup gerado, registrado no histórico e baixado no computador.');
      setMessageType('success');
      await loadHistory();
    } catch (err) {
      setMessage(err.message || 'Falha ao gerar o backup.');
      setMessageType('error');
    } finally { setBusy(false); }
  }

  async function downloadHistory(id, filename) {
    try {
      const response = await request('/api/v1/admin/backup/history/' + id + '/download');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = filename || 'sl-monitor-backup.zip';
      document.body.appendChild(link); link.click(); link.remove(); window.URL.revokeObjectURL(url);
      setMessage('Backup do histórico baixado.');
      setMessageType('success');
    } catch (err) { setMessage(err.message || 'Falha ao baixar backup.'); setMessageType('error'); }
  }

  async function validateFile() {
    if (!restoreFile) { setMessage('Selecione um arquivo ZIP para validar.'); setMessageType('error'); return; }
    setBusy(true); setMessage(''); setValidation(null);
    try {
      const body = new FormData(); body.append('file', restoreFile);
      const response = await request('/api/v1/admin/backup/validate', { method: 'POST', body });
      const payload = await response.json();
      setValidation(payload);
      setMessage('Arquivo validado. A compatibilidade com o banco também será verificada antes da restauração.');
      setMessageType('success');
    } catch (err) {
      setMessage(err.message || 'Arquivo inválido.');
      setMessageType('error');
    } finally { setBusy(false); }
  }

  async function restoreBackup() {
    if (!restoreFile || !validation?.valid) return;
    const approved = window.confirm('ATENÇÃO: a restauração substituirá os dados atuais do SL Monitor pelos dados deste backup. Esta operação pode causar perda de alterações feitas depois da data do backup. Deseja continuar?');
    if (!approved) return;
    setRestoring(true); setMessage('');
    try {
      const body = new FormData(); body.append('file', restoreFile); body.append('confirm', 'true');
      const response = await request('/api/v1/admin/backup/restore', { method: 'POST', body });
      const payload = await response.json();
      setMessage(payload.message + ' Tabelas: ' + payload.restored_tables + ' • Registros: ' + payload.restored_rows + '.');
      setMessageType('success');
      setValidation(null); setRestoreFile(null);
      const input = document.getElementById('sl-backup-restore-file'); if (input) input.value = '';
      await loadHistory();
    } catch (err) {
      setMessage(err.message || 'Falha ao restaurar o backup.');
      setMessageType('error');
    } finally { setRestoring(false); }
  }

  return <section className="panel module-view backup-panel">
    <div className="panel-head"><div><h2>Central de backup e restauração</h2><p>Gere cópias, consulte o histórico, valide arquivos e restaure os dados do SL Monitor.</p></div><span className="tag"><Database size={14}/> PROTEÇÃO DE DADOS</span></div>
    <div className="backup-intro">
      <div className="backup-icon"><Database size={25}/></div>
      <div><b>Fazer backup agora</b><p>Gera um ZIP com data e hora, registra a cópia no histórico do banco e baixa o arquivo no computador.</p>
        <button className="refresh backup-action" type="button" onClick={createBackup} disabled={busy}><Download size={16}/>{busy ? 'Preparando backup...' : 'Fazer backup agora'}</button>
      </div>
    </div>
    <section className="backup-section">
      <div className="backup-section-head"><div><History size={18}/><div><b>Histórico de backups</b><small>Últimas 100 cópias registradas no servidor • acesso administrador</small></div></div><button className="refresh" type="button" onClick={loadHistory} disabled={historyLoading}><RefreshCw size={14} className={historyLoading?'spin':''}/> Atualizar</button></div>
      {!history.length ? <p className="backup-empty">{historyLoading ? 'Carregando histórico...' : 'Nenhum backup registrado nesta instalação.'}</p> :
        <div className="backup-history-list">{history.map(item=><div className="backup-history-row" key={item.id}>
          <div><b>{item.filename}</b><small>{new Date(item.created_at).toLocaleString('pt-BR')} • {item.tables_count} tabelas • {item.total_rows} registros • {(item.archive_size/1024/1024).toFixed(2)} MB</small></div>
          <button className="refresh" type="button" onClick={()=>downloadHistory(item.id,item.filename)}><Download size={14}/> Baixar</button>
        </div>)}</div>}
    </section>
    <section className="backup-section">
      <div className="backup-section-head"><div><Upload size={18}/><div><b>Restaurar backup</b><small>Selecione o ZIP e valide antes de restaurar • acesso administrador</small></div></div></div>
      <label className="backup-file-label">Arquivo de backup (.zip)
        <input id="sl-backup-restore-file" type="file" accept=".zip,application/zip" onChange={e=>{setRestoreFile(e.target.files?.[0] || null);setValidation(null);setMessage('');}}/>
      </label>
      <button className="refresh backup-action" type="button" onClick={validateFile} disabled={!restoreFile || busy}><FileCheck2 size={16}/>{busy ? 'Validando arquivo...' : 'Validar arquivo'}</button>
      
      {validation?.valid && <div className="backup-validation"><CheckCircle2 size={18}/><div><b>Arquivo íntegro e reconhecido</b><small>Data: {validation.created_at ? new Date(validation.created_at).toLocaleString('pt-BR') : 'Não informada'} • {validation.tables_count} tabelas • {validation.total_rows} registros</small></div></div>}
      <div className="backup-warning"><ShieldAlert size={20}/><div><b>Confirmação de segurança</b><p>A restauração substitui os dados atuais pelos dados do arquivo. A API verifica se tabelas e colunas são compatíveis antes de iniciar. Não feche a página durante a operação.</p></div></div>
      <button className="refresh backup-restore-action" type="button" onClick={restoreBackup} disabled={!validation?.valid || restoring}><ShieldAlert size={16}/>{restoring ? 'Restaurando dados...' : 'Confirmar restauração e substituir dados atuais'}</button>
    </section>
    {message && <div className={'backup-message '+messageType} role="status">{message}</div>}
    <div className="backup-notes"><b>Importante:</b><ul><li>Os arquivos contêm informações internas da rede. Guarde-os em local seguro.</li><li>O histórico fica armazenado no banco de dados do servidor e mantém até 100 cópias visíveis.</li><li>Antes de restaurar, faça um backup atual para preservar o estado presente do sistema.</li></ul></div>
  </section>;
}

function LoginScreen({ onLogin }) {
  const [username,setUsername]=useState('');
  const [password,setPassword]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [status,setStatus]=useState(null);
  useEffect(()=>{
    let alive=true;
    apiFetch(API+'/api/v1/auth/status').then(r=>r.json()).then(data=>{if(alive)setStatus(data);})
      .catch(()=>{if(alive)setStatus({ready:false,message:'Não foi possível consultar a configuração de autenticação.'});});
    return ()=>{alive=false;};
  },[]);
  async function submit(event){
    event.preventDefault();setBusy(true);setError('');
    try{
      const response=await apiFetch(API+'/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});
      const payload=await response.json();
      if(!response.ok)throw new Error(payload.detail||'Não foi possível entrar.');
      onLogin(payload);
    }catch(err){setError(err.message||'Falha no login.');}
    finally{setBusy(false);}
  }
  return <div style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:24,background:'var(--bg,#f3f6fa)'}}>
    <form onSubmit={submit} className="panel" style={{width:'min(100%,430px)',padding:28,boxShadow:'0 16px 48px rgba(15,35,60,.12)'}}>
      <div className="brand" style={{marginBottom:24,color:'var(--text,#152238)'}}><div className="brand-mark"><Activity size={27}/></div><div><b>SL MONITOR</b><span style={{display:'block',fontSize:11,opacity:.65}}>ACESSO SEGURO • SEM LIMITE TELECOM</span></div></div>
      <h2 style={{margin:'0 0 6px'}}>Entrar no sistema</h2>
      <p className="module-message">Use seu usuário e senha cadastrados pelo administrador.</p>
      {!status?.ready&&<div className="error-banner" style={{margin:'16px 0'}}><AlertTriangle size={17}/><span>{status?.message||'A autenticação ainda não está configurada no servidor DEV.'}</span></div>}
      <label className="import-field" style={{display:'block',marginTop:18}}>Usuário<input autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} required minLength={3} maxLength={40} style={{width:'100%'}}/></label>
      <label className="import-field" style={{display:'block',marginTop:14}}>Senha<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required style={{width:'100%'}}/></label>
      {error&&<div className="error-banner" style={{marginTop:14}}><AlertTriangle size={16}/>{error}</div>}
      <button className="refresh" type="submit" disabled={busy||!status?.ready} style={{width:'100%',justifyContent:'center',marginTop:20}}>{busy?'Validando acesso...':'Entrar'}</button>
      <p className="module-message" style={{marginTop:18,fontSize:12}}>Acesso protegido. Após cinco tentativas inválidas, a conta fica temporariamente bloqueada.</p>
    </form>
  </div>;
}

function InventoryReconciliationPanel({ currentUser }) {
  const [summary,setSummary]=useState(null);
  const [items,setItems]=useState([]);
  const [fttxRecords,setFttxRecords]=useState([]);
  const [fttxEdits,setFttxEdits]=useState({});
  const [selection,setSelection]=useState({});
  const [drafts,setDrafts]=useState({});
  const [fttxBusy,setFttxBusy]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    let alive=true;
    setLoading(true);setError('');
    Promise.all([
      apiFetch(API+'/api/v1/network/engineering/inventory/reconciliation'),
      apiFetch(API+'/api/v1/network/engineering/fttx-inventory')
    ]).then(async responses=>{
      const payloads=await Promise.all(responses.map(r=>r.json()));
      if(responses.some(r=>!r.ok))throw new Error(payloads.find((p,i)=>!responses[i].ok)?.detail||'Falha ao conferir inventário.');
      if(alive){
        const p=payloads[0],fttx=payloads[1].items||[];
        setSummary(p.summary);setItems(p.items||[]);setFttxRecords(fttx);
        setSelection(current=>{
          const next={...current};
          for(const item of p.items||[])if(!next[item.id]&&item.candidates?.length)next[item.id]=item.candidates[0].entity_type+':'+item.candidates[0].id;
          return next;
        });
        setFttxEdits(current=>{
          const next={...current};
          for(const record of fttx)if(!next[record.id])next[record.id]={status:record.status,capacity_ports:record.capacity_ports??'',address:record.address||'',service_reference:record.service_reference||''};
          return next;
        });
      }
    }).catch(e=>{if(alive)setError(e.message||'Falha ao conferir inventário.');})
      .finally(()=>{if(alive)setLoading(false);});
    return ()=>{alive=false;};
  },[reload]);
  async function link(item){
    const selected=selection[item.id];
    if(!selected)return;
    const [entity_type,entity_id]=selected.split(':');
    setBusy(item.id);setError('');setNotice('');
    try{
      const r=await apiFetch(API+'/api/v1/network/engineering/assets/'+item.id+'/link',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({entity_type,entity_id})
      });
      const p=await r.json();if(!r.ok)throw new Error(p.detail||'Não foi possível vincular o cadastro.');
      setNotice(item.code+' vinculado ao cadastro operacional '+(p.entity?.code||p.entity?.name||'selecionado')+'.');
      setReload(x=>x+1);
    }catch(e){setError(e.message||'Falha ao vincular.');}
    finally{setBusy('');}
  }
  async function createFttx(item){
    const draft=drafts[item.id]||{};
    setFttxBusy(item.id);setError('');setNotice('');
    try{
      const payload={code:item.code,name:(draft.name||item.name).trim(),asset_type:item.asset_type,status:'PLANNED',
        capacity_ports:draft.capacity_ports?Number(draft.capacity_ports):null,
        address:draft.address||null,service_reference:draft.service_reference||null,map_asset_id:item.id};
      const r=await apiFetch(API+'/api/v1/network/engineering/fttx-inventory',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const p=await r.json();if(!r.ok)throw new Error(p.detail||'Não foi possível criar o cadastro FTTx.');
      setNotice(item.code+' cadastrado e vinculado ao mapa.');setReload(x=>x+1);
    }catch(e){setError(e.message||'Falha ao criar cadastro FTTx.');}
    finally{setFttxBusy('');}
  }
  async function saveFttx(record){
    const edit=fttxEdits[record.id]||{};
    setFttxBusy(record.id);setError('');setNotice('');
    try{
      const payload={status:edit.status,capacity_ports:edit.capacity_ports===''?null:Number(edit.capacity_ports),
        address:edit.address||null,service_reference:edit.service_reference||null};
      const r=await apiFetch(API+'/api/v1/network/engineering/fttx-inventory/'+record.id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const p=await r.json();if(!r.ok)throw new Error(p.detail||'Falha ao atualizar cadastro FTTx.');
      setNotice(record.code+' atualizado.');setReload(x=>x+1);
    }catch(e){setError(e.message||'Falha ao atualizar cadastro FTTx.');}
    finally{setFttxBusy('');}
  }
  const typeLabel={POP:'POP',OLT:'OLT',RADIO:'Rádio',MPLS_DEVICE:'Equipamento MPLS',FIBER_CABLE:'Cabo de fibra',CEO:'CEO',SUB:'SUB',DIO:'DIO',SPLITTER:'Splitter',PTP_LINK:'Enlace PTP',CTO:'CTO',CUSTOMER:'Cliente',MANHOLE:'Caixa subterrânea',OTHER:'Outro'};
  const entityLabel={SITE:'Cadastro de POP',DEVICE:'Equipamento',FIBER_INVENTORY_CABLE:'Cabo físico',FIBER_ROUTE_CABLE:'Cabo com rota',SPLICE_BOX:'Caixa de emenda / DIO',SPLITTER:'Splitter',BACKBONE_LINK:'Enlace backbone',OPTICAL_LINK:'Enlace óptico',FTTX_INVENTORY:'Cadastro FTTx'};
  return <section className="panel module-view">
    <div className="panel-head"><div><h2>Conferência e conciliação do inventário</h2><p>Relaciona os elementos do mapa com POPs, equipamentos, cabos, caixas, splitters e enlaces sem duplicar registros.</p></div><span className="tag">INVENTÁRIO 1:1</span></div>
    <div className="monitoring-summary">
      <div><b>{summary?.map_assets??'—'}</b><span>ELEMENTOS NO MAPA</span></div>
      <div><b>{summary?.linked_assets??'—'}</b><span>COM VÍNCULO</span></div>
      <div className="monitoring-down"><b>{summary?.pending_assets??'—'}</b><span>PENDENTES</span></div>
    </div>
    {error&&<div className="error-banner"><AlertTriangle size={16}/>{error}</div>}
    {notice&&<p className="module-message" role="status">{notice}</p>}
    {loading?<p className="module-message">Conferindo os cadastros...</p>:items.length?<div className="module-list">
      {items.map(item=><div className="module-row" key={item.id} style={{display:'grid',gridTemplateColumns:'minmax(160px,1fr) minmax(220px,1.4fr) auto',gap:12,alignItems:'center'}}>
        <span><b>{item.code} • {item.name}</b><small style={{display:'block',opacity:.7}}>{typeLabel[item.asset_type]||item.asset_type}</small></span>
        <select value={selection[item.id]||''} onChange={e=>setSelection(old=>({...old,[item.id]:e.target.value}))} disabled={!item.candidates?.length}>
          {!item.candidates?.length&&<option value="">Sem candidato cadastrado</option>}
          {(item.candidates||[]).map(candidate=><option key={candidate.entity_type+':'+candidate.id} value={candidate.entity_type+':'+candidate.id}>{entityLabel[candidate.entity_type]||candidate.entity_type} • {candidate.code} — {candidate.name}</option>)}
        </select>
        <button className="refresh" type="button" disabled={!item.candidates?.length||busy===item.id||currentUser.role==='viewer'} onClick={()=>link(item)}>{currentUser.role==='viewer'?'Somente consulta':busy===item.id?'Vinculando...':'Vincular'}</button>
        {!item.candidates?.length&&<small style={{gridColumn:'1 / -1',opacity:.7}}>Ainda não existe um cadastro operacional compatível.</small>}
        {['CTO','CUSTOMER','MANHOLE'].includes(item.asset_type)&&<div style={{gridColumn:'1 / -1',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:8,alignItems:'end',paddingTop:8,borderTop:'1px solid var(--border,#dfe4ea)'}}>
          <label className="import-field">Nome do cadastro<input value={drafts[item.id]?.name??item.name} onChange={e=>setDrafts(old=>({...old,[item.id]:{...old[item.id],name:e.target.value}}))}/></label>
          {item.asset_type==='CTO'&&<label className="import-field">Portas<input type="number" min="1" max="4096" value={drafts[item.id]?.capacity_ports||''} onChange={e=>setDrafts(old=>({...old,[item.id]:{...old[item.id],capacity_ports:e.target.value}}))} placeholder="Ex.: 16"/></label>}
          <label className="import-field">Endereço<input value={drafts[item.id]?.address||''} onChange={e=>setDrafts(old=>({...old,[item.id]:{...old[item.id],address:e.target.value}}))} placeholder="Endereço ou referência"/></label>
          {item.asset_type==='CUSTOMER'&&<label className="import-field">Código do contrato<input value={drafts[item.id]?.service_reference||''} onChange={e=>setDrafts(old=>({...old,[item.id]:{...old[item.id],service_reference:e.target.value}}))} placeholder="Contrato/assinante"/></label>}
          <button className="refresh" type="button" disabled={fttxBusy===item.id||currentUser.role==='viewer'} onClick={()=>createFttx(item)}>{fttxBusy===item.id?'Criando...':'Criar cadastro e vincular'}</button>
        </div>}
      </div>)}
    </div>:<p className="module-message">Todos os elementos de mapa compatíveis já possuem vínculo operacional. Cadastros sem correspondência por código ou ID ficam separados até uma associação explícita.</p>}
    <div className="panel-head" style={{marginTop:24}}><div><h3>Cadastros operacionais FTTx</h3><p>CTOs, clientes e caixas subterrâneas já vinculados ou cadastrados.</p></div><span className="tag">{fttxRecords.length} REGISTRO(S)</span></div>
    {fttxRecords.length?<div className="module-list">{fttxRecords.map(record=><div className="module-row" key={record.id} style={{display:'grid',gridTemplateColumns:'minmax(120px,1fr) repeat(3,minmax(120px,1fr)) auto',gap:10,alignItems:'end'}}>
      <span><b>{record.code} • {record.name}</b><small style={{display:'block',opacity:.7}}>{typeLabel[record.asset_type]||record.asset_type}</small></span>
      <label className="import-field">Estado<select value={fttxEdits[record.id]?.status||record.status} onChange={e=>setFttxEdits(old=>({...old,[record.id]:{...old[record.id],status:e.target.value}}))}><option value="PLANNED">Planejado</option><option value="ACTIVE">Ativo</option><option value="MAINTENANCE">Manutenção</option><option value="INACTIVE">Inativo</option></select></label>
      {record.asset_type==='CTO'&&<label className="import-field">Portas<input type="number" min="1" max="4096" value={fttxEdits[record.id]?.capacity_ports??''} onChange={e=>setFttxEdits(old=>({...old,[record.id]:{...old[record.id],capacity_ports:e.target.value}}))}/></label>}
      <label className="import-field">Endereço<input value={fttxEdits[record.id]?.address??''} onChange={e=>setFttxEdits(old=>({...old,[record.id]:{...old[record.id],address:e.target.value}}))}/></label>
      {record.asset_type==='CUSTOMER'&&<label className="import-field">Contrato<input value={fttxEdits[record.id]?.service_reference??''} onChange={e=>setFttxEdits(old=>({...old,[record.id]:{...old[record.id],service_reference:e.target.value}}))}/></label>}
      <button className="refresh" type="button" disabled={fttxBusy===record.id||currentUser.role==='viewer'} onClick={()=>saveFttx(record)}>{fttxBusy===record.id?'Salvando...':'Salvar'}</button>
    </div>)}</div>:<p className="module-message">Nenhum cadastro operacional FTTx criado ainda.</p>}
    <p className="module-message">O sistema faz associação automática somente por código ou ID exato. A vinculação manual cria relação 1:1 e não apaga nem move dados entre tabelas.</p>
  </section>;
}

function PasswordPanel({ currentUser, onUpdated }) {
  const [currentPassword,setCurrentPassword]=useState('');
  const [newPassword,setNewPassword]=useState('');
  const [confirmPassword,setConfirmPassword]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  async function submit(event){
    event.preventDefault();setError('');setNotice('');
    if(newPassword.length<12){setError('A nova senha precisa ter pelo menos 12 caracteres.');return;}
    if(newPassword!==confirmPassword){setError('A confirmação não corresponde à nova senha.');return;}
    setBusy(true);
    try{
      const response=await apiFetch(API+'/api/v1/auth/change-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({current_password:currentPassword,new_password:newPassword})});
      const payload=await response.json();if(!response.ok)throw new Error(payload.detail||'Não foi possível alterar a senha.');
      onUpdated(payload);setCurrentPassword('');setNewPassword('');setConfirmPassword('');setNotice('Senha alterada. As sessões anteriores foram encerradas.');
    }catch(err){setError(err.message||'Falha ao alterar a senha.');}
    finally{setBusy(false);}
  }
  return <section className="panel module-view">
    <div className="panel-head"><div><h2>Minha conta</h2><p>Altere sua senha de acesso ao SL Monitor.</p></div><span className="tag">CONTA SEGURA</span></div>
    <div className="module-list"><div className="module-row"><b>Nome</b><span>{currentUser.display_name}</span></div><div className="module-row"><b>Login</b><span>@{currentUser.username}</span></div><div className="module-row"><b>Perfil</b><span>{currentUser.role==='admin'?'Administrador':currentUser.role==='operator'?'Operador':'Somente consulta'}</span></div></div>
    <form onSubmit={submit} style={{maxWidth:520,marginTop:20}}>
      <label className="import-field" style={{display:'block'}}>Senha atual<input type="password" autoComplete="current-password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} required style={{width:'100%'}}/></label>
      <label className="import-field" style={{display:'block',marginTop:12}}>Nova senha<input type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={12} maxLength={128} required style={{width:'100%'}}/></label>
      <label className="import-field" style={{display:'block',marginTop:12}}>Confirmar nova senha<input type="password" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} minLength={12} maxLength={128} required style={{width:'100%'}}/></label>
      {error&&<div className="error-banner" style={{marginTop:14}}><AlertTriangle size={16}/>{error}</div>}
      {notice&&<p className="module-message" role="status">{notice}</p>}
      <button className="refresh" type="submit" disabled={busy} style={{marginTop:18}}>{busy?'Atualizando senha...':'Alterar minha senha'}</button>
    </form>
  </section>;
}

function UsersPanel({ currentUser }) {
  const [items,setItems]=useState([]);
  const [audit,setAudit]=useState([]);
  const [resetFor,setResetFor]=useState('');
  const [resetPassword,setResetPassword]=useState('');
  const [username,setUsername]=useState('');
  const [displayName,setDisplayName]=useState('');
  const [password,setPassword]=useState('');
  const [role,setRole]=useState('operator');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    let alive=true;
    Promise.all([apiFetch(API+'/api/v1/auth/users'),apiFetch(API+'/api/v1/auth/audit?limit=100')]).then(async responses=>{
      const payloads=await Promise.all(responses.map(r=>r.json()));
      if(responses.some(r=>!r.ok))throw new Error(payloads.find((p,i)=>!responses[i].ok)?.detail||'Falha ao carregar administração.');
      if(alive){setItems(payloads[0].items||[]);setAudit(payloads[1].items||[]);}
    }).catch(e=>{if(alive)setError(e.message||'Falha ao carregar usuários.');});
    return ()=>{alive=false;};
  },[reload]);
  async function create(event){
    event.preventDefault();setBusy(true);setError('');setNotice('');
    try{
      const r=await apiFetch(API+'/api/v1/auth/users',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,display_name:displayName,password,role})});
      const p=await r.json();if(!r.ok)throw new Error(p.detail||'Falha ao criar usuário.');
      setUsername('');setDisplayName('');setPassword('');setRole('operator');setNotice('Usuário criado. Oriente o colaborador a manter a senha em sigilo.');setReload(x=>x+1);
    }catch(e){setError(e.message||'Falha ao criar usuário.');}
    finally{setBusy(false);}
  }
  async function update(id,patch){
    setError('');setNotice('');
    try{
      const r=await apiFetch(API+'/api/v1/auth/users/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(patch)});
      const p=await r.json();if(!r.ok)throw new Error(p.detail||'Falha ao atualizar usuário.');
      setNotice(patch.new_password?'Senha redefinida. As sessões anteriores desse usuário foram invalidadas.':'Permissões atualizadas. As sessões anteriores desse usuário foram invalidadas.');setReload(x=>x+1);
    }catch(e){setError(e.message||'Falha ao atualizar usuário.');}
  }
  const roles={admin:'Administrador',operator:'Operador',viewer:'Consulta'};
  return <section className="panel module-view">
    <div className="panel-head"><div><h2>Usuários e permissões</h2><p>Administre quem pode consultar e operar o SL Monitor.</p></div><span className="tag">ADMINISTRAÇÃO</span></div>
    <form className="import-tool" onSubmit={create} style={{alignItems:'end'}}>
      <label className="import-field">Login<input value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={40} pattern="[A-Za-z0-9._-]{3,40}" required placeholder="ex.: operador01"/></label>
      <label className="import-field">Nome<input value={displayName} onChange={e=>setDisplayName(e.target.value)} maxLength={100} required placeholder="Nome do colaborador"/></label>
      <label className="import-field">Senha inicial<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} maxLength={128} required placeholder="Mínimo 12 caracteres"/></label>
      <label className="import-field">Perfil<select value={role} onChange={e=>setRole(e.target.value)}><option value="operator">Operador</option><option value="viewer">Somente consulta</option><option value="admin">Administrador</option></select></label>
      <button className="refresh import-button" type="submit" disabled={busy}>{busy?'Criando...':'Criar usuário'}</button>
    </form>
    {error&&<div className="error-banner"><AlertTriangle size={16}/>{error}</div>}
    {notice&&<p className="module-message" role="status">{notice}</p>}
    <div className="module-list">
      {items.map(user=><div className="module-row" key={user.id} style={{gap:12,flexWrap:'wrap'}}>
        <span style={{flex:1,minWidth:160}}><b>{user.display_name}</b><small style={{display:'block',opacity:.7}}>@{user.username} • {user.last_login_at?'Último acesso '+new Date(user.last_login_at).toLocaleString('pt-BR'):'Ainda não acessou'}</small></span>
        <select value={user.role} disabled={user.id===currentUser.id} onChange={e=>update(user.id,{role:e.target.value})} aria-label={'Perfil de '+user.username}>{Object.entries(roles).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
        <span className={'state-pill '+(user.active?'enabled':'disabled')}>{user.active?'Ativo':'Desativado'}</span>
        <button className="refresh" type="button" disabled={user.id===currentUser.id} onClick={()=>update(user.id,{active:!user.active})}>{user.active?'Desativar':'Ativar'}</button>
        {user.id!==currentUser.id&&<button className="refresh" type="button" onClick={()=>{setResetFor(resetFor===user.id?'':user.id);setResetPassword('');}}>Redefinir senha</button>}
        {resetFor===user.id&&<div style={{display:'flex',gap:8,flexBasis:'100%',flexWrap:'wrap'}}><input type="password" value={resetPassword} onChange={e=>setResetPassword(e.target.value)} minLength={12} maxLength={128} placeholder="Nova senha (mín. 12 caracteres)"/><button className="refresh" type="button" disabled={resetPassword.length<12} onClick={async()=>{await update(user.id,{new_password:resetPassword});setResetFor('');setResetPassword('');}}>Salvar nova senha</button></div>}
      </div>)}
      {!items.length&&<p className="module-message">Nenhum usuário cadastrado.</p>}
    </div>
    <p className="module-message">Administrador: gerencia usuários e backup. Operador: consulta e altera inventário. Consulta: somente leitura. Senhas são armazenadas com PBKDF2 e não podem ser visualizadas.</p>
    <div className="panel-head" style={{marginTop:24}}><div><h3>Auditoria de acesso</h3><p>Últimos acessos, tentativas de login e alterações de permissões.</p></div></div>
    <div className="module-list">{audit.slice(0,30).map(entry=><div className="module-row" key={entry.id} style={{gap:12,flexWrap:'wrap'}}><b>{entry.username||'—'}</b><span>{entry.action}</span><span className={entry.success?'good':'red-text'}>{entry.success?'Sucesso':'Falha'}</span><small>{entry.source_ip||'IP não disponível'} • {entry.created_at?new Date(entry.created_at).toLocaleString('pt-BR'):'—'}</small></div>)}{!audit.length&&<p className="module-message">Nenhum registro de auditoria ainda.</p>}</div>
  </section>;
}

export default function App() {
  const [accessToken,setAccessToken]=useState(()=>sessionStorage.getItem('slm_access_token')||'');
  const [authUser,setAuthUser]=useState(null);
  const [authLoading,setAuthLoading]=useState(true);
  const [summary, setSummary] = useState(null);
  const [zabbix, setZabbix] = useState(null);
  const [hosts, setHosts] = useState([]);
  const [updated, setUpdated] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [activePage, setActivePage] = useState('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [moduleItems, setModuleItems] = useState([]);
  const [moduleError, setModuleError] = useState('');
  const [moduleLoading, setModuleLoading] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [fiberCount, setFiberCount] = useState('24');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');
  const [mplsCandidates, setMplsCandidates] = useState([]);
  const [selectedMpls, setSelectedMpls] = useState([]);
  const [mplsImporting, setMplsImporting] = useState(false);
  const [mplsMessage, setMplsMessage] = useState('');
  const [manualZabbixHost, setManualZabbixHost] = useState('');
  const [manualVendor, setManualVendor] = useState('Huawei');
  const [manualModel, setManualModel] = useState('CloudEngine S6730');
  const [manualDeviceType, setManualDeviceType] = useState('SWITCH');
  const [manualImporting, setManualImporting] = useState(false);
  const [manualMessage, setManualMessage] = useState('');

  useEffect(()=>{
    let alive=true;
    if(!accessToken){setAuthUser(null);setAuthLoading(false);return ()=>{alive=false;};}
    setAuthLoading(true);
    apiFetch(API+'/api/v1/auth/me').then(async response=>{
      const payload=await response.json();
      if(!response.ok)throw new Error(payload.detail||'Sessão inválida.');
      if(alive)setAuthUser(payload.user);
    }).catch(()=>{
      if(alive){sessionStorage.removeItem('slm_access_token');setAccessToken('');setAuthUser(null);}
    }).finally(()=>{if(alive)setAuthLoading(false);});
    return ()=>{alive=false;};
  },[accessToken]);

  useEffect(()=>{
    const expire=()=>{sessionStorage.removeItem('slm_access_token');setAccessToken('');setAuthUser(null);setAuthLoading(false);};
    window.addEventListener('slm-auth-expired',expire);
    return ()=>window.removeEventListener('slm-auth-expired',expire);
  },[]);

  function handleLogin(payload){
    sessionStorage.setItem('slm_access_token',payload.access_token);
    setAccessToken(payload.access_token);
    setAuthUser(payload.user);
    setAuthLoading(false);
  }
  function handleLogout(){
    sessionStorage.removeItem('slm_access_token');
    setAccessToken('');
    setAuthUser(null);
    setActivePage('overview');
  }

  async function exportKmz(){
    try{
      const response=await apiFetch(API+'/api/v1/network/export/google-earth.kmz');
      if(!response.ok){const payload=await response.json().catch(()=>({}));throw new Error(payload.detail||'Não foi possível exportar o KMZ.');}
      const blob=await response.blob();
      const objectUrl=URL.createObjectURL(blob);
      const anchor=document.createElement('a');anchor.href=objectUrl;anchor.download='sl-monitor-rede.kmz';
      document.body.appendChild(anchor);anchor.click();anchor.remove();URL.revokeObjectURL(objectUrl);
    }catch(err){setError(err.message||'Falha ao exportar KMZ.');}
  }

  async function refresh() {
    setLoading(true);
    try {
      const responses = await Promise.all([
        apiFetch(API + '/api/v1/dashboard/summary'),
        apiFetch(API + '/api/v1/integrations/zabbix/status'),
        apiFetch(API + '/api/v1/integrations/zabbix/hosts')
      ]);
      if (responses.some(response => !response.ok)) throw new Error('A API não conseguiu entregar todos os dados. Verifique o conector local.');
      const data = await Promise.all(responses.map(response => response.json()));
      setSummary(data[0]); setZabbix(data[1]); setHosts(Array.isArray(data[2].hosts) ? data[2].hosts : []);
      setUpdated(new Date()); setError('');
    } catch (err) { setError(err.message || 'Falha ao consultar o SL Monitor.'); }
    finally { setLoading(false); }
  }

  async function openPage(page) {
    setActivePage(page);
    setMobileNavOpen(false);
    setModuleItems([]);
    setModuleError('');
    const endpoints = { sites: '/api/v1/network/sites', devices: '/api/v1/network/devices', links: '/api/v1/network/links', integrations: '/api/v1/integrations/zabbix/status' };
    if (!endpoints[page]) return;
    setModuleLoading(true);
    try {
      const response = await apiFetch(API + endpoints[page]);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || 'Não foi possível carregar este módulo.');
      setModuleItems(page === 'integrations' ? [payload] : (payload.items || []));
      if (page === 'sites' || page === 'devices') {
        const monitorResponse = await apiFetch(API + '/api/v1/integrations/zabbix/hosts');
        const monitorPayload = await monitorResponse.json();
        if (monitorResponse.ok) setHosts(Array.isArray(monitorPayload.hosts) ? monitorPayload.hosts : []);
      }
      if (page === 'sites' || page === 'devices') {
        const candidateResponse = await apiFetch(API + '/api/v1/integrations/zabbix/mpls-pe-candidates');
        const candidatePayload = await candidateResponse.json();
        if (!candidateResponse.ok) throw new Error(candidatePayload.detail || 'Não foi possível buscar os PE do grupo MPLS.');
        setMplsCandidates(candidatePayload.items || []);
        setSelectedMpls([]);
        setMplsMessage('');
      }
    } catch (err) { setModuleError(err.message || 'Falha ao carregar módulo.'); }
    finally { setModuleLoading(false); }
  }

  useEffect(() => {
    if(!accessToken || !authUser)return;
    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => window.clearInterval(timer);
  }, [accessToken,authUser]);

  const enabled = hosts.filter(host => String(host.status) === '0').length;
  const disabled = hosts.filter(host => String(host.status) === '1').length;
  const filteredHosts = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    return hosts.filter(host => {
      const active = String(host.status) === '0';
      const matches = filter === 'all' || (filter === 'enabled' && active) || (filter === 'disabled' && !active);
      const haystack = [host.name, host.host, host.description, host.hostid, hostAddress(host), ...hostGroups(host)].join(' ').toLocaleLowerCase('pt-BR');
      return matches && (!term || haystack.includes(term));
    }).sort((a, b) => String(a.name || a.host).localeCompare(String(b.name || b.host), 'pt-BR'));
  }, [hosts, search, filter]);
  const connected = zabbix?.connected === true || summary?.source_connected === true;
  const downHosts = hosts.filter(host => host.reachability === 'DOWN');

  if(authLoading)return <div style={{minHeight:'100vh',display:'grid',placeItems:'center'}}>Verificando sessão do SL Monitor...</div>;
  if(!authUser)return <LoginScreen onLogin={handleLogin}/>;

  return <div className={"shell " + (activePage === "engineering" ? "fiberdocs-shell" : "")}>
    <aside className={"sidebar "+(mobileNavOpen ? "mobile-nav-open" : "")}>
      <div className="brand"><div className="brand-mark"><Activity size={27}/></div><div className="brand-generic-name"><b>SL MONITOR</b><span>NETWORK OPERATIONS</span></div></div>
      <div className="nav-label">OPERAÇÃO</div>
      <button type="button" className={'nav ' + (activePage === 'overview' ? 'active' : '')} onClick={() => openPage('overview')}><Activity size={18}/> Visão geral</button><button type="button" className={'nav ' + (activePage === 'sites' || activePage === 'devices' ? 'active' : '')} onClick={() => openPage('sites')}><RadioTower size={18}/> POPs e equipamentos</button><button type="button" className={'nav ' + (activePage === 'links' ? 'active' : '')} onClick={() => openPage('links')}><Cable size={18}/> Fibras e enlaces</button><button type="button" className={'nav ' + (activePage === 'backbone' ? 'active' : '')} onClick={() => openPage('backbone')}><Activity size={18}/> Backbone P2P</button><button type="button" className={'nav ' + (activePage === 'otdr' ? 'active' : '')} onClick={() => openPage('otdr')}><Cable size={18}/> Teste OTDR remoto</button><button type="button" className={'nav ' + (activePage === 'map' ? 'active' : '')} onClick={() => openPage('map')}><RadioTower size={18}/> Mapa da rede</button><button type="button" className={'nav ' + (activePage === 'mapsettings' ? 'active' : '')} onClick={() => openPage('mapsettings')}><MapPin size={18}/> Configuração de mapas</button><button type="button" className={'nav ' + (activePage === 'engineering' ? 'active' : '')} onClick={() => openPage('engineering')}><Cable size={18}/> Engenharia FTTx / PTP</button><button type="button" className={'nav '+(activePage==='fttx'?'active':'')} onClick={()=>openPage('fttx')}><Boxes size={18}/> SL FTTx</button><button type="button" className={'nav '+(activePage==='radio'?'active':'')} onClick={()=>openPage('radio')}><RadioTower size={18}/> SL Rádio</button><button type="button" className={'nav ' + (activePage === 'reconciliation' ? 'active' : '')} onClick={() => openPage('reconciliation')}><CheckCircle2 size={18}/> Conferência do inventário</button><button type="button" className={'nav ' + (activePage === 'racks' ? 'active' : '')} onClick={() => openPage('racks')}><Boxes size={18}/> Documentação de Racks</button><button type="button" className={'nav ' + (activePage === 'import' ? 'active' : '')} onClick={() => openPage('import')}><Network size={18}/> Importar KML / KMZ</button><button type="button" className={'nav ' + (activePage === 'events' ? 'active' : '')} onClick={() => openPage('events')}><AlertTriangle size={18}/> Alarmes e eventos</button><button type="button" className={'nav ' + (activePage === 'integrations' ? 'active' : '')} onClick={() => openPage('integrations')}><Server size={18}/> Integrações</button><button type="button" className={'nav ' + (activePage === 'wiki' ? 'active' : '')} onClick={() => openPage('wiki')}><BookOpen size={18}/> Manual</button>{authUser.role==='admin'&&<button type="button" className={'nav ' + (activePage === 'backup' ? 'active' : '')} onClick={() => openPage('backup')}><Database size={18}/> Backup</button>}{authUser.role==='admin'&&<button type="button" className={'nav ' + (activePage === 'users' ? 'active' : '')} onClick={() => openPage('users')}><ShieldCheck size={18}/> Usuários e permissões</button>}<button type="button" className={'nav ' + (activePage === 'account' ? 'active' : '')} onClick={() => openPage('account')}><LockKeyhole size={18}/> Minha conta</button>
      <div className="nav-label nav-label-noc" style={{marginTop:18,paddingTop:16,borderTop:"1px solid rgba(255,255,255,.14)",letterSpacing:"1.4px"}}>CENTRAL NOC</div>
      <button type="button" className={'nav nav-noc ' + (activePage === 'noc' ? 'active' : '')} onClick={() => openPage('noc')}><Activity size={18}/> Painel NOC</button>
      <button type="button" className={'nav nav-noc ' + (activePage === 'events' ? 'active' : '')} onClick={() => openPage('events')}><AlertTriangle size={18}/> Alarmes</button>
      <button type="button" className={'nav nav-noc ' + (activePage === 'availability' ? 'active' : '')} onClick={() => openPage('availability')}><Wifi size={18}/> Disponibilidade</button>
      <button type="button" className={'nav nav-noc ' + (activePage === 'traffic' ? 'active' : '')} onClick={() => openPage('traffic')}><Activity size={18}/> Tráfego e histórico</button>
      <button type="button" className={'nav nav-noc ' + (activePage === 'devices' ? 'active' : '')} onClick={() => openPage('devices')}><Server size={18}/> Switches</button>
      <button type="button" className={'nav nav-noc ' + (activePage === 'olts' ? 'active' : '')} onClick={() => openPage('olts')}><RadioTower size={18}/> Monitoramento de OLT</button>
      <button type="button" className={'nav nav-noc ' + (activePage === 'integrations' ? 'active' : '')} onClick={() => openPage('integrations')}><Network size={18}/> Integrações</button>
      <div className="sidebar-bottom"><ShieldCheck size={17}/><span>{authUser.display_name}<br/><small>@{authUser.username} • {authUser.role==='admin'?'Administrador':authUser.role==='operator'?'Operador':'Consulta'}</small><span className="app-version">Sessão protegida • 8 horas</span><button type="button" className="refresh" onClick={handleLogout} style={{marginTop:8}}>Sair do sistema</button></span></div>
    </aside>
    <main className={"main main-page-"+activePage}><button type="button" className="global-mobile-menu" aria-label="Abrir menu principal" aria-expanded={mobileNavOpen} onClick={()=>setMobileNavOpen(v=>!v)}>{mobileNavOpen ? <X size={21}/> : <Menu size={21}/>}<span>{mobileNavOpen ? "Fechar menu" : "Menu"}</span></button>{mobileNavOpen && <button type="button" className="mobile-nav-backdrop" aria-label="Fechar menu" onClick={()=>setMobileNavOpen(false)}/>}
      <header><div><div className="eyebrow">CENTRAL DE OPERAÇÕES</div><h1>Monitoramento da rede</h1><p>Inventário de equipamentos recebido do Zabbix da Sem Limite Telecom.</p></div><div className="header-actions"><span className="module-message">Olá, {authUser.display_name}</span><button className="refresh" type="button" onClick={exportKmz}>Exportar KMZ Google Earth</button><button className="refresh" onClick={refresh} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : ''}/> Atualizar agora</button></div></header>
      <div className="status-strip"><span className={'status-dot ' + (connected ? 'online' : 'offline')}></span><b className={connected ? 'good' : 'warn'}>{connected ? 'Conector recebendo dados' : 'Aguardando conector'}</b><span className="muted">{summary?.notice || zabbix?.message || 'Consultando API do SL Monitor.'}</span><span className="spacer"/><span className="version">ZABBIX {summary?.source_version || zabbix?.expected_version || '—'}</span></div>
      {error && <div className="error-banner"><AlertTriangle size={17}/>{error}</div>}
      {downHosts.length > 0 && <div className="error-banner" role="alert"><AlertTriangle size={18}/><b>ALERTA: {downHosts.length} equipamento(s) fora do ar.</b> {downHosts.slice(0,3).map(h=>h.name||h.host).join(', ')}{downHosts.length>3?' e outros':''}</div>}
      {activePage === 'noc' ? <><section className="metrics">
        <Metric icon={Server} label="Equipamentos monitorados" value={hosts.length} detail="Hosts recebidos do conector Zabbix"/>
        <Metric icon={Wifi} label="Online" value={hosts.filter(h=>h.reachability==='UP').length} detail="Disponibilidade confirmada por ICMP"/>
        <Metric icon={AlertTriangle} label="Fora do ar" value={downHosts.length} detail="Falhas confirmadas por ICMP"/>
        <Metric icon={Activity} label="Disponibilidade observada" value={hosts.length ? Math.round((hosts.filter(h=>h.reachability==='UP').length/hosts.length)*100)+'%' : '—'} detail="Cálculo sobre os hosts recebidos"/>
        <Metric icon={ShieldAlert} label="Alarmes ativos" value={summary?.active_alerts ?? '—'} detail="Zabbix + monitoramento óptico"/>
      </section><section className="panel module-view"><div className="panel-head"><div><h2>Central de Operações de Rede</h2><p>Resumo operacional consolidado do SL Monitor.</p></div><span className="tag">CENTRAL NOC</span></div>
        <div className="module-list"><div className="module-row"><b>Conector Zabbix</b><span className={connected?'good':'warn'}>{connected?'Recebendo dados':'Aguardando comunicação'}</span></div><div className="module-row"><b>Versão da origem</b><span>{summary?.source_version || zabbix?.expected_version || '—'}</span></div><div className="module-row"><b>Última atualização</b><span>{updated ? updated.toLocaleString('pt-BR') : '—'}</span></div></div>
        <h3>Equipamentos com falha confirmada</h3>{downHosts.length ? <div className="module-list">{downHosts.map(h=><div className="module-row" key={h.hostid||h.host}><b>{h.name||h.host}</b><span className="red-text">FORA DO AR</span></div>)}</div> : <p className="module-message">Nenhuma falha ICMP confirmada nos dados recebidos.</p>}
        <p className="module-message">Os indicadores refletem os dados recebidos. O histórico já armazena contadores e erros de interface; taxa em Mbps, utilização percentual e SLA dependem da normalização dos contadores e da validação dos intervalos de coleta.</p>
      </section></> : activePage === 'olts' ? <OltMonitoring/> : activePage === 'traffic' ? <TrafficHistoryPanel/> : activePage === 'availability' ? <section className="panel module-view"><div className="panel-head"><div><h2>Disponibilidade da rede</h2><p>Estado de alcance ICMP dos equipamentos recebidos do Zabbix.</p></div><span className="tag">VISÃO DE DISPONIBILIDADE</span></div><div className="monitoring-summary"><div><b>{hosts.filter(h=>h.reachability==='UP').length}</b><span>ONLINE</span></div><div className="monitoring-down"><b>{downHosts.length}</b><span>FORA DO AR</span></div><div><b>{hosts.filter(h=>h.reachability!=='UP'&&h.reachability!=='DOWN').length}</b><span>SEM CONFIRMAÇÃO</span></div></div><div className="module-list">{hosts.slice().sort((a,b)=>String(a.name||a.host).localeCompare(String(b.name||b.host),'pt-BR')).map(h=><div className="module-row" key={h.hostid||h.host}><b>{h.name||h.host}</b><span className={h.reachability==='UP'?'good':h.reachability==='DOWN'?'red-text':'warn'}>{h.reachability==='UP'?'ONLINE':h.reachability==='DOWN'?'FORA DO AR':'SEM CONFIRMAÇÃO'}</span></div>)}{!hosts.length&&<p className="module-message">Aguardando dados do conector local...</p>}</div></section> : activePage === 'events' ? <EventsPanel/> : activePage === 'users' ? <UsersPanel currentUser={authUser}/> : activePage === 'account' ? <PasswordPanel currentUser={authUser} onUpdated={payload=>{sessionStorage.setItem('slm_access_token',payload.access_token);setAccessToken(payload.access_token);setAuthUser(payload.user);}}/> : activePage === 'backup' ? <ManualBackupPanel/> : activePage === 'mapsettings' ? <MapProviderSettings/> : activePage === 'otdr' ? <OtdrRemoteTest/> : activePage === 'wiki' ? <Wiki/> : activePage === 'backbone' ? <BackboneP2PDashboard/> : activePage === 'radio' ? <RadioModule/> : activePage === 'fttx' ? <FttxModule/> : activePage === 'engineering' ? <NetworkEngineering onBack={() => openPage('overview')} onOpenRacks={() => openPage('racks')}/> : activePage === 'reconciliation' ? <InventoryReconciliationPanel currentUser={authUser}/> : activePage === 'racks' ? <RackDocumentation/> : activePage === 'map' ? <GoogleNetworkMap/> : activePage === 'import' ? <section className="panel module-view"><div className="panel-head"><div><h2>Importar mapa do Google Earth</h2><p>Envie um arquivo KML ou KMZ para carregar POPs e traçados de fibra no inventário.</p></div></div><div className="import-tool"><label className="import-field">Arquivo KML ou KMZ<input type="file" accept=".kml,.kmz,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz" onChange={e => {setImportFile(e.target.files?.[0] || null);setImportResult(null);setImportError('');}}/></label><label className="import-field">Fibras por cabo importado<select value={fiberCount} onChange={e => setFiberCount(e.target.value)}>{[12,24,36,48,60,72].map(n => <option key={n} value={n}>{n} fibras</option>)}</select></label><button className="refresh import-button" type="button" disabled={!importFile || importing} onClick={async () => {setImporting(true);setImportError('');setImportResult(null);try{const body=new FormData();body.append('file',importFile);const response=await apiFetch(API + '/api/v1/network/import/google-earth?fiber_count=' + fiberCount,{method:'POST',body});const payload=await response.json();if(!response.ok)throw new Error(payload.detail || 'Falha na importação.');setImportResult(payload);}catch(err){setImportError(err.message || 'Falha na importação.');}finally{setImporting(false);}}}>{importing ? 'Importando...' : 'Importar para o inventário'}</button></div>{importError && <div className="error-banner"><AlertTriangle size={16}/>{importError}</div>}{importResult && <div className="import-result"><h3>Importação concluída</h3><div className="import-stats"><span><b>{importResult.pontos_importados}</b> POPs importados</span><span><b>{importResult.linhas_importadas}</b> traçados importados</span><span><b>{importResult.elementos_ignorados}</b> elementos ignorados</span></div><p>{importResult.aviso}</p></div>}<p className="module-message">Os pontos viram POPs. As linhas viram cabos com status Planejado e a quantidade de fibras selecionada. A importação não cria enlaces lógicos entre POPs automaticamente.</p></section> : activePage !== 'overview' ? <section className="panel module-view">
        <div className="panel-head"><div><h2>{({sites:'POPs e equipamentos',devices:'Equipamentos',links:'Fibras e enlaces',import:'Importar KML / KMZ',events:'Alarmes e eventos',integrations:'Integrações'})[activePage]}</h2><p>{({sites:'Cadastro e consulta dos pontos de presença da rede.',import:'Importação geográfica de arquivos do Google Earth.',devices:'Inventário de switches, roteadores, OLTs e demais equipamentos.',links:'Consulta dos enlaces cadastrados entre POPs.',events:'Central de alarmes e ocorrências da rede.',integrations:'Estado da comunicação com o Zabbix e o conector local.'})[activePage]}</p></div><button className="refresh" type="button" onClick={() => openPage(activePage)} disabled={moduleLoading}><RefreshCw size={15} className={moduleLoading ? 'spin' : ''}/> Recarregar</button></div>
        {moduleLoading && <p className="module-message">Carregando informações...</p>}
        {moduleError && <div className="error-banner"><AlertTriangle size={16}/>{moduleError}</div>}
        {!moduleLoading && !moduleError && activePage === 'integrations' && <div className="module-list"><div className="module-row"><b>Integração Zabbix</b><span className={moduleItems[0]?.connected ? 'good' : 'warn'}>{moduleItems[0]?.connected ? 'Conectado' : 'Aguardando / indisponível'}</span></div><div className="module-row"><b>Modo de operação</b><span>{moduleItems[0]?.mode || '—'}</span></div><div className="module-row"><b>Versão</b><span>{moduleItems[0]?.version || moduleItems[0]?.expected_version || '—'}</span></div><div className="module-row"><b>Última comunicação</b><span>{moduleItems[0]?.last_connector_seen ? new Date(moduleItems[0].last_connector_seen).toLocaleString('pt-BR') : '—'}</span></div><div className="module-row"><b>Mensagem</b><span>{moduleItems[0]?.message || 'Status recebido da API.'}</span></div></div>}
        {!moduleLoading && !moduleError && (activePage === 'sites' || activePage === 'devices') && <section className="panel" style={{marginBottom:18}}>
          <div className="panel-head"><div><h2>Importação manual de equipamento</h2><p>Escolha qualquer host recebido do Zabbix. O equipamento selecionado será cadastrado no inventário do SL Monitor.</p></div><span className="tag">SELEÇÃO MANUAL</span></div>
          <div className="import-tool">
            <label className="import-field">Escolher equipamento do Zabbix
              <select value={manualZabbixHost} onChange={e=>{setManualZabbixHost(e.target.value);setManualMessage('');}}>
                <option value="">Selecione um equipamento...</option>
                {hosts.slice().sort((a,b)=>String(a.name||a.host).localeCompare(String(b.name||b.host),'pt-BR')).map(host=><option key={host.hostid} value={host.hostid}>{host.name||host.host} — {host.management_ips?.join(', ')||hostAddress(host)}</option>)}
              </select>
            </label>
            <label className="import-field">Fabricante
              <select value={manualVendor} onChange={e=>setManualVendor(e.target.value)}><option>Huawei</option><option>MikroTik</option><option>ZTE</option><option>Cisco</option><option>Nokia</option><option>Outro</option></select>
            </label>
            <label className="import-field">Modelo
              <input type="text" value={manualModel} onChange={e=>setManualModel(e.target.value)} placeholder="Ex.: CloudEngine S6730" list="manual-switch-models"/><datalist id="manual-switch-models"><option value="CloudEngine S6730"/><option value="CloudEngine S6720"/><option value="MikroTik CCR"/><option value="ZTE C620"/></datalist>
            </label>
            <label className="import-field">Tipo
              <select value={manualDeviceType} onChange={e=>setManualDeviceType(e.target.value)}><option value="SWITCH">Switch</option><option value="ROUTER">Roteador</option><option value="OLT">OLT</option><option value="DWDM">DWDM</option><option value="RADIO">Rádio</option><option value="OTHER">Outro</option></select>
            </label>
            <button className="refresh import-button" type="button" disabled={!manualZabbixHost || !manualModel.trim() || manualImporting} onClick={async()=>{
              setManualImporting(true);setManualMessage('');
              try {
                const response=await apiFetch(API+'/api/v1/integrations/zabbix/import-device',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hostid:manualZabbixHost,vendor:manualVendor,model:manualModel,device_type:manualDeviceType})});
                const payload=await response.json();
                if(!response.ok) throw new Error(payload.detail||'Não foi possível importar o equipamento.');
                setManualMessage((payload.created?'Equipamento importado com sucesso.':'Cadastro existente atualizado.')+' '+(payload.name||''));
                setManualZabbixHost('');
                const devicesResponse=await apiFetch(API+'/api/v1/network/devices');
                const devicesPayload=await devicesResponse.json();
                if(devicesResponse.ok) setModuleItems(devicesPayload.items||[]);
              } catch(err) { setManualMessage(err.message||'Falha na importação manual.'); }
              finally { setManualImporting(false); }
            }}>{manualImporting?'Importando...':'Importar equipamento escolhido'}</button>
          </div>
          {manualMessage && <p className="module-message" role="status">{manualMessage}</p>}
          <p className="module-message">A lista vem do último relatório recebido do conector Zabbix. A importação não altera o Zabbix.</p>
        </section>}
        {!moduleLoading && !moduleError && (activePage === 'sites' || activePage === 'devices') && <section className="panel" style={{marginBottom:18}}>
          <div className="panel-head"><div><h2>Importar switches Huawei do Zabbix</h2><p>Hosts PE identificados dentro do grupo MPLS. Os dois Huawei 6720 não entram nesta lista.</p></div><span className="tag">GRUPO MPLS</span></div>
          <div className="module-list">
            {mplsCandidates.map(host => <label className="module-row" key={host.hostid} style={{display:'flex',alignItems:'center',gap:12,cursor:host.registered?'default':'pointer'}}>
              <input type="checkbox" disabled={host.registered} checked={selectedMpls.includes(host.hostid)} onChange={e=>setSelectedMpls(current=>e.target.checked?[...current,host.hostid]:current.filter(id=>id!==host.hostid))}/>
              <span style={{flex:1}}><b>{host.name || host.host}</b><small style={{display:'block',opacity:.7}}>{host.host} • {host.management_ips?.join(', ') || 'IP não informado'} • {host.registered?'Já cadastrado':'Pendente de importação'}</small></span>
              <span>{String(host.status)==='0'?'Habilitado':'Desabilitado'}</span>
            </label>)}
            {!mplsCandidates.length && <p className="module-message">Nenhum host PE foi recebido pelo conector. Confira se os equipamentos estão identificados como PE1, PE2 etc. no Zabbix e atualize o relatório do conector.</p>}
          </div>
          <div style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap',marginTop:14}}>
            <button className="refresh" type="button" disabled={!selectedMpls.length || mplsImporting} onClick={async()=>{
              setMplsImporting(true);setMplsMessage('');
              try {
                const response=await apiFetch(API+'/api/v1/integrations/zabbix/import-mpls-pe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hostids:selectedMpls})});
                const payload=await response.json();
                if(!response.ok) throw new Error(payload.detail || 'Falha ao importar os switches.');
                setMplsMessage(`Importação concluída: ${payload.imported_count} novo(s), ${payload.updated_count} atualizado(s).`);
                setSelectedMpls([]);
                const refreshed=await apiFetch(API+'/api/v1/integrations/zabbix/mpls-pe-candidates');
                const refreshedPayload=await refreshed.json();
                if(refreshed.ok) setMplsCandidates(refreshedPayload.items || []);
                const devicesResponse=await apiFetch(API+'/api/v1/network/devices');
                const devicesPayload=await devicesResponse.json();
                if(devicesResponse.ok) setModuleItems(devicesPayload.items || []);
              } catch(err) { setMplsMessage(err.message || 'Erro ao importar.'); }
              finally { setMplsImporting(false); }
            }}>{mplsImporting?'Importando...':`Importar selecionados (${selectedMpls.length})`}</button>
            {mplsMessage && <span className="module-message">{mplsMessage}</span>}
          </div>
          <p className="module-message">Os selecionados serão cadastrados como Huawei CloudEngine S6730. A operação grava somente no inventário do SL Monitor; o Zabbix permanece em modo somente leitura.</p>
        </section>}
        {!moduleLoading && !moduleError && activePage === 'devices' && <DeviceResourcePanel/>}
        {!moduleLoading && !moduleError && (activePage === 'sites' || activePage === 'devices') && <div className="monitoring-module">
          <div className="monitoring-summary">
            <div><b>{hosts.filter(h=>h.reachability==='UP').length}</b><span>Respondendo</span></div>
            <div className="monitoring-down"><b>{hosts.filter(h=>h.reachability==='DOWN').length}</b><span>FORA DO AR</span></div>
            <div><b>{hosts.filter(h=>h.reachability==='UNKNOWN').length}</b><span>Sem ICMP</span></div>
          </div>
          <label className="search-box monitor-search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar roteador, switch, OLT ou IP..."/></label>
          <p className="module-message">Status de disponibilidade confirmado pelo item ICMP do Zabbix. Toque no IP para abrir o equipamento. Equipamentos sem ICMP ficam como “Sem confirmação”.</p>
          <div className="module-list">{hosts.filter(h=>[h.name,h.host,h.hostid,...(h.management_ips||[])].join(' ').toLowerCase().includes(search.toLowerCase())).map(host=>{
            const ips=host.management_ips?.length?host.management_ips:[hostAddress(host)];
            const down=host.reachability==='DOWN', up=host.reachability==='UP';
            return <div className={'monitor-device '+(down?'monitor-device-down':'')} key={host.hostid||host.host}>
              <span className={'monitor-light '+(down?'red':up?'green':'amber')}></span>
              <div className="monitor-device-main"><b>{host.name||host.host||'Equipamento sem nome'}</b><small>{host.host||'Chave técnica não informada'} • ID {host.hostid||'—'}</small>
              <div className="monitor-ips">{ips.map(ip=>ip&&ip!=='—'?<a key={ip} href={'http://'+ip} target="_blank" rel="noreferrer">{ip} ↗</a>:<span key="none">IP não cadastrado</span>)}</div></div>
              <strong className={'monitor-state '+(down?'red-text':up?'green-text':'amber-text')}>{down?'FORA DO AR':up?'ONLINE':'SEM CONFIRMAÇÃO'}</strong>
            </div>;
          })}</div>
          <div className="module-list registered-pops">{moduleItems.map((item,index)=><div className="module-row" key={item.id||item.code||index}><b>{item.name||item.code||'POP'}</b><span>{item.site_type||'POP cadastrado'}</span></div>)}</div>
        </div>}
        {!moduleLoading && !moduleError && activePage === 'links' && <div className="module-list">{moduleItems.length ? moduleItems.map((item,index)=><div className="module-row" key={item.id||item.code||index}><b>{item.name||item.code||'Enlace'}</b><span>{item.site_a&&item.site_b?(item.site_a+' → '+item.site_b):item.operational_status||'Cadastrado'}</span></div>):<p className="module-message">Nenhum enlace cadastrado.</p>}</div>}
      </section> : <>
      <section className="dashboard-welcome" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:18,flexWrap:'wrap',padding:'22px 24px',marginBottom:18,borderRadius:16,background:'linear-gradient(120deg,#0b2344 0%,#124b83 58%,#1675b9 100%)',color:'#fff',boxShadow:'0 12px 30px rgba(10,45,85,.18)'}}>
        <div><div style={{fontSize:11,fontWeight:800,letterSpacing:2,opacity:.8}}>SEM LIMITE TELECOM • NOC</div><h2 style={{fontSize:25,margin:'7px 0 5px',color:'#fff'}}>Visão operacional da rede</h2><p style={{margin:0,maxWidth:620,color:'rgba(255,255,255,.82)'}}>Acompanhe equipamentos, disponibilidade e comunicação com o Zabbix em um só lugar.</p></div>
        <div style={{display:'flex',gap:9,flexWrap:'wrap'}}>
          <button className="refresh" type="button" onClick={()=>openPage('noc')} style={{background:'#fff',color:'#12385e',border:0}}>Abrir painel NOC</button>
          <button className="refresh" type="button" onClick={()=>openPage('map')} style={{background:'rgba(255,255,255,.13)',color:'#fff',border:'1px solid rgba(255,255,255,.35)'}}>Mapa da rede</button>
        </div>
      </section>
      <section className="metrics">
        <Metric icon={Server} label="Equipamentos" value={hosts.length || summary?.hosts_total || 0} detail="Hosts recebidos do Zabbix"/>
        <Metric icon={Wifi} label="Online" value={hosts.filter(h=>h.reachability==='UP').length} detail="Alcance confirmado por ICMP"/>
        <Metric icon={AlertTriangle} label="Fora do ar" value={downHosts.length} detail="Falhas confirmadas por ICMP"/>
        <Metric icon={ShieldAlert} label="Alarmes ativos" value={summary?.active_alerts ?? '—'} detail="Eventos recebidos do monitoramento"/>
      </section>
      <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,340px),1fr))',gap:18,marginBottom:18}}>
        <div className="panel" style={{margin:0}}>
          <div className="panel-head"><div><h2>Saúde da infraestrutura</h2><p>Estado atual dos equipamentos recebidos pelo conector.</p></div><span className={'state-pill '+(connected?'enabled':'disabled')}>{connected?'CONECTOR ONLINE':'SEM COMUNICAÇÃO'}</span></div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:10,margin:'18px 0'}}>
            <div style={{padding:14,borderRadius:12,background:'rgba(22,163,74,.09)'}}><div style={{fontSize:25,fontWeight:800,color:'#16a34a'}}>{hosts.filter(h=>h.reachability==='UP').length}</div><small>ONLINE</small></div>
            <div style={{padding:14,borderRadius:12,background:'rgba(220,38,38,.08)'}}><div style={{fontSize:25,fontWeight:800,color:'#dc2626'}}>{downHosts.length}</div><small>OFFLINE</small></div>
            <div style={{padding:14,borderRadius:12,background:'rgba(217,119,6,.09)'}}><div style={{fontSize:25,fontWeight:800,color:'#d97706'}}>{hosts.filter(h=>h.reachability!=='UP'&&h.reachability!=='DOWN').length}</div><small>SEM LEITURA</small></div>
          </div>
          <div style={{height:9,display:'flex',overflow:'hidden',borderRadius:20,background:'rgba(120,130,145,.18)'}}>
            <span style={{width:(hosts.length?hosts.filter(h=>h.reachability==='UP').length/hosts.length*100:0)+'%',background:'#16a34a'}}/>
            <span style={{width:(hosts.length?downHosts.length/hosts.length*100:0)+'%',background:'#dc2626'}}/>
            <span style={{flex:1,background:'rgba(120,130,145,.25)'}}/>
          </div>
          <p className="module-message">{hosts.length?Math.round(hosts.filter(h=>h.reachability==='UP').length/hosts.length*100)+'% dos equipamentos com alcance confirmado.':'Aguardando inventário do conector; disponibilidade ainda não calculada.'}</p>
        </div>
        <div className="panel" style={{margin:0}}>
          <div className="panel-head"><div><h2>Conectividade e atualização</h2><p>Condição da integração que alimenta o dashboard.</p></div><span className="tag">ZABBIX</span></div>
          <div className="info-row"><span>Conector</span><b className={connected?'good':'warn'}>{connected?'Recebendo dados':'Aguardando comunicação'}</b></div>
          <div className="info-row"><span>Versão da origem</span><b>{summary?.source_version||zabbix?.expected_version||'—'}</b></div>
          <div className="info-row"><span>Última atualização</span><b>{updated?updated.toLocaleTimeString('pt-BR'):'Aguardando'}</b></div>
          <div className="info-row"><span>Próxima consulta</span><b>Automática • 60 segundos</b></div>
          <div className="info-row"><span>Ambiente</span><b>{String(summary?.environment || "development").toUpperCase()}</b></div>
        </div>
      </section>
      <section className="panel" style={{marginBottom:18}}>
        <div className="panel-head"><div><h2>Equipamentos que exigem atenção</h2><p>Somente falhas confirmadas nos dados recebidos. Nenhum status é inventado.</p></div><button className="refresh" type="button" onClick={()=>openPage('availability')}>Ver disponibilidade</button></div>
        {downHosts.length?<div className="module-list">{downHosts.slice(0,6).map(host=><div className="module-row" key={host.hostid||host.host}><div style={{display:'flex',alignItems:'center',gap:10}}><span className="monitor-light red"/><span><b>{host.name||host.host}</b><small style={{display:'block',opacity:.7}}>{hostAddress(host)} • {hostGroups(host)[0]||'Sem grupo'}</small></span></div><span className="red-text">FORA DO AR</span></div>)}</div>:<div style={{padding:'18px 4px',display:'flex',alignItems:'center',gap:12}}><span className="monitor-light green"/><div><b>Nenhuma falha ICMP confirmada</b><p className="module-message" style={{margin:'4px 0 0'}}>Quando o conector enviar uma falha, o equipamento aparecerá nesta área.</p></div></div>}
      </section>
      <section className="panel inventory">
        <div className="panel-head inventory-head"><div><h2>Inventário de equipamentos</h2><p>{filteredHosts.length} de {hosts.length} equipamentos • atualização automática a cada 60 segundos</p></div><span className="tag"><span className="tiny-dot"/> DADOS DO CONECTOR</span></div>
        <div className="toolbar">
          <label className="search-box"><Search size={17}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Pesquisar por nome, IP ou grupo..."/></label>
          <label className="filter-box"><span>Exibir</span><select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Todos os equipamentos</option><option value="enabled">Monitoramento habilitado</option><option value="disabled">Monitoramento desabilitado</option></select><ChevronDown size={15}/></label>
        </div>
        <div className="table-wrap"><table><thead><tr><th>Equipamento</th><th>Descrição do Zabbix</th><th>Endereço IP</th><th>Grupo</th><th>Estado cadastral</th><th>Interface / agente</th></tr></thead>
          <tbody>{filteredHosts.map(host => {
            const active = String(host.status) === '0'; const groups = hostGroups(host);
            return <tr key={host.hostid || host.host}>
              <td><div className="device-cell"><span className="device-icon"><Network size={16}/></span><span><b>{host.name || host.host || 'Sem nome'}</b><small>ID {host.hostid || '—'}</small></span></div></td>
              <td className="description-cell">{host.description || "Sem descrição no Zabbix"}</td><td className="ip-cell">{hostAddress(host)}</td><td><span className="group-name" title={groups.join(', ')}>{groups[0] || 'Sem grupo'}{groups.length > 1 ? ' +' + (groups.length - 1) : ''}</span></td>
              <td><span className={'state-pill ' + (active ? 'enabled' : 'disabled')}>{active ? 'Habilitado' : 'Desabilitado'}</span></td><td><span className="interface-state">{interfaceState(host)}</span></td>
            </tr>;
          })}
          {!filteredHosts.length && <tr><td colSpan="9" className="empty-state">{hosts.length ? 'Nenhum equipamento corresponde à pesquisa.' : 'Aguardando dados do conector local...'}</td></tr>}</tbody>
        </table></div>
        <div className="table-foot"><span>Exibindo {filteredHosts.length} equipamentos</span><span>Fonte: Zabbix {summary?.source_version || '4.4.10'} via conector local</span></div>
      </section>
      </>}
      <footer><Clock3 size={13}/> SL MONITOR <span>•</span> v{packageInfo.version} <span>•</span> SEM LIMITE TELECOM <span>•</span> {summary?.environment?.toUpperCase() || 'DESENVOLVIMENTO'} <span className="spacer"/> Inventário sincronizado pelo conector local</footer>
    </main>
  </div>;
}
