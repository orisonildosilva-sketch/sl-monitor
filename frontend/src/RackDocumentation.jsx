import React, { useEffect, useMemo, useState } from 'react';
import { RACK_EQUIPMENT_CATALOG } from './rackEquipmentCatalog';
import { Plus, Save, Trash2, Cable, Server, Network, Boxes, RefreshCw, X, Pencil, Link2, CheckCircle2 } from 'lucide-react';

const API=(import.meta.env.VITE_API_URL||'https://sl-monitor-development.up.railway.app').replace(/\/$/,'');
const TYPES=[...RACK_EQUIPMENT_CATALOG.map(x=>x.label),'Switch Huawei S6730','OLT'];
const INTERFACES=['SFP 100/1000 Mbps (FE/GE)','SFP 1G','SFP+ 10G','SFP28 25G','XFP 10G','QSFP+ 40G','QSFP28 100G','QSFP-DD 400G','RJ45 10/100/1000 Mbps','RJ45 2.5G','RJ45 10G','DAC/AOC 10G','DAC/AOC 40G','DAC/AOC 100G','Porta óptica PON','Outro'];
const fresh=()=>({title:'',site:'',rack_code:'',rack_units:42,notes:'',equipment:[],connections:[]});
const uid=()=>globalThis.crypto?.randomUUID?.()||String(Date.now()+Math.random());
const emptyDevice=()=>({id:uid(),name:'',type:'Switch Huawei S6730',model:'',ru_start:1,ru_height:1,side:'FRONT',ports:'',port_labels:'',interface_type:'SFP+ 10G',notes:''});
const emptyLink=()=>({id:uid(),label:'',kind:'Fibra óptica',from_device:'',from_port:'',from_interface:'SFP+ 10G',to_device:'',to_port:'',to_interface:'SFP+ 10G',cable_color:'Amarelo',fiber_type:'Monomodo',status:'Conectado',notes:''});

function equipmentPhoto(device){
 const m=(String(device?.name||'')+' '+String(device?.model||'')+' '+String(device?.type||'')).toUpperCase();
 if(/CCR2116-12G-4S\+/.test(m))return '/equipment/mikrotik-ccr2116.webp';
 if(/S6730/.test(m))return '/equipment/huawei-s6730-reference.webp';
 if(/NE40/.test(m))return '/equipment/huawei-ne40-user-photo.webp?v=20261208-4';
 if(/NE20/.test(m))return '/equipment/huawei-ne20-user-photo.webp?v=20261208-4';
 if(/C320/.test(m))return 'https://www.fiberopticom.com/wp-content/uploads/2020/03/ZTE-C320-OLT.jpg';
 if(/C350/.test(m))return 'https://www.fiberopticom.com/wp-content/uploads/2020/03/ZTE-C350-OLT.jpg';
 if(/FIBERHOME/.test(m))return 'https://www.conectwi.com.br/media/catalog/product/cache/1/image/800x/9df78eab33525d08d6e5fb8d27136e95/o/l/olt_gpon_1.jpg';
 if(/TH1060|A10/.test(m))return 'https://viettuans.vn/uploads/2025/06/a10-networks-thunder-adc-th1060s-0010-adc-m.jpg';
 if(/ASR.?1002.?X/.test(m))return 'https://www.etb-tech.com/media/catalog/category/Cisco_ASR1002-X_Front_Zoom.jpg';
 if(/72.*UPC|DIO.?72/.test(m))return 'https://static.wixstatic.com/media/8290b4_60c5a675128241619d6db7e73ced4532~mv2.png/v1/fill/w_500%2Ch_500%2Cal_c%2Cq_85%2Cenc_avif%2Cquality_auto/8290b4_60c5a675128241619d6db7e73ced4532~mv2.png';
 return null;
}
function DeviceFrontPanel({device,onPortClick,disabled=false}) {
 const labels=String(device.port_labels||'').split(',').map(x=>x.trim()).filter(Boolean);
 const ponSlots=String(device.pon_slots||'').split(',').map(x=>Number(x.trim())).filter(n=>Number.isInteger(n)&&n>=1&&n<=12);
 const ponPorts=ponSlots.flatMap(slot=>Array.from({length:16},(_,i)=>({slot,port:i+1,label:`SLOT ${slot}/PON ${String(i+1).padStart(2,'0')}`})));
 const modelText=String(device.name||'')+' '+String(device.model||'')+' '+String(device.type||'');
 const genericPorts=[...new Set([...ponPorts.map(p=>p.label),...labels])];
 return <div className="rackdoc-device-panel rackdoc-generic-device">
  <div className="rackdoc-generic-art">
   <svg className="rackdoc-generic-svg" viewBox="0 0 1200 360" role="img" aria-label="Desenho genérico de equipamento" xmlns="http://www.w3.org/2000/svg">
    <defs>
     <linearGradient id="genericBody" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#31577f"/><stop offset=".5" stopColor="#102d4d"/><stop offset="1" stopColor="#071a31"/></linearGradient>
     <linearGradient id="genericFace" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#09213d"/><stop offset=".6" stopColor="#123d68"/><stop offset="1" stopColor="#061a33"/></linearGradient>
    </defs>
    <ellipse cx="600" cy="326" rx="520" ry="16" fill="#183a5c" opacity=".18"/>
    <path d="M92 74 176 22h848l84 52v214H92z" fill="url(#genericBody)" stroke="#07182b" strokeWidth="5"/>
    <path d="M176 22h848l84 52H92z" fill="#29496c" stroke="#456b91" strokeWidth="3"/>
    <rect x="16" y="78" width="1168" height="206" rx="17" fill="#061a30" stroke="#4e7195" strokeWidth="4"/>
    <rect x="28" y="90" width="1144" height="182" rx="12" fill="url(#genericFace)" stroke="#0c75c8" strokeWidth="3"/>
    <path d="M30 102h1140v9H30z" fill="#16aaff" opacity=".8"/>
    <path d="M30 254c210 20 370 8 520-18 188-32 360-44 620-8v44H30z" fill="#0877d8" opacity=".95"/>
    <g fill="none" stroke="#f2f8ff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
     <rect x="100" y="132" width="112" height="36" rx="10"/><rect x="100" y="177" width="112" height="36" rx="10"/><rect x="100" y="222" width="112" height="30" rx="10"/>
     <path d="M120 150h18m-18 45h18m-18 36h18"/><circle cx="188" cy="150" r="5" fill="#f2f8ff"/><circle cx="188" cy="195" r="5" fill="#f2f8ff"/>
    </g>
    <path d="M260 126v132" stroke="#12aaff" strokeWidth="5"/>
    <text x="302" y="190" fill="#fff" fontFamily="Arial,sans-serif" fontSize="54" fontWeight="700">Equipamento</text>
    <text x="304" y="235" fill="#c8ddf2" fontFamily="Arial,sans-serif" fontSize="34">Genérico</text>
    <g fontFamily="Arial,sans-serif" fontSize="22" fontWeight="700" fill="#e9f4ff">
     <circle cx="910" cy="146" r="13" fill="#20e56b" stroke="#8dffb8" strokeWidth="3"/><text x="938" y="154">PWR</text>
     <circle cx="910" cy="190" r="13" fill="#ffc928" stroke="#ffe58c" strokeWidth="3"/><text x="938" y="198">ALM</text>
     <circle cx="910" cy="234" r="13" fill="#22baff" stroke="#9be5ff" strokeWidth="3"/><text x="938" y="242">SYS</text>
    </g>
    <g fill="#081a2d" stroke="#7293b4" strokeWidth="2"><rect x="1060" y="130" width="78" height="18" rx="5"/><rect x="1060" y="158" width="78" height="18" rx="5"/><rect x="1060" y="186" width="78" height="18" rx="5"/></g>
   </svg>
  </div>
  <div className="rackdoc-device-profile"><b>{device.name||device.model||device.type||'Equipamento'}</b><small>Representação visual genérica. Identificação, cadastro de portas e conexões permanecem vinculados ao equipamento.</small></div>
  {genericPorts.length>0?<div className="rackdoc-device-ports">{genericPorts.map((port,i)=><button key={port+'-'+i} type="button" className="rackdoc-port" title={`Selecionar porta ${port}`} disabled={disabled} onClick={()=>onPortClick(device,port)}><span className="rackdoc-port-led"/><span>{port}</span></button>)}</div>:<div className="rackdoc-port-empty">Cadastre os rótulos das portas reais para habilitar as conexões.</div>}
 </div>;
 const isZteC320=/C320/i.test(modelText);
 const isZteC350=/C350/i.test(modelText);
 const isMa5800X7=/MA5800.?X7|SmartAX X7/i.test(modelText);
 const realImage=(()=>{
  const m=modelText.toUpperCase();
  // Quando o cadastro informa apenas a família, mostrar referência visual identificada como tal.
  if(/CCR2116-12G-4S\+/.test(m))return {src:'https://cdn.mikrotik.com/web-assets/rb_images/2625_lg.webp',alt:'MikroTik CCR2116-12G-4S+',caption:'Imagem oficial · CCR2116-12G-4S+'};
  if(/S6730/.test(m))return {src:'/equipment/huawei-s6730-reference.webp',alt:'Huawei S6730 — fotografia enviada pelo usuário',caption:'Fotografia de referência enviada pelo usuário · confirme o part number'};
  if(/NE40/.test(m))return {src:'/equipment/huawei-ne40-user-photo.webp?v=20261208-4',alt:'Huawei NE40 — fotografia enviada pelo usuário',caption:'Fotografia enviada pelo usuário · Huawei NE40'};
  if(/NE20/.test(m))return {src:'/equipment/huawei-ne20-user-photo.webp?v=20261208-4',alt:'Huawei NE20 — fotografia enviada pelo usuário',caption:'Fotografia enviada pelo usuário · Huawei NE20'};
  if(/C320/.test(m))return {src:'https://www.fiberopticom.com/wp-content/uploads/2020/03/ZTE-C320-OLT.jpg',alt:'ZTE C320 OLT',caption:'Imagem de referência do ZTE C320'};
  if(/C350/.test(m))return {src:'https://www.fiberopticom.com/wp-content/uploads/2020/03/ZTE-C350-OLT.jpg',alt:'ZTE C350 OLT',caption:'Imagem de referência do ZTE C350'};
  if(/FIBERHOME/.test(m))return {src:'https://www.conectwi.com.br/media/catalog/product/cache/1/image/800x/9df78eab33525d08d6e5fb8d27136e95/o/l/olt_gpon_1.jpg',alt:'OLT FiberHome AN5116',caption:/AN5116/.test(m)?'Imagem de produto · FiberHome AN5116':'Imagem de referência da família FiberHome · confirme o modelo'};
  if(/TH1060|A10/.test(m))return {src:'https://viettuans.vn/uploads/2025/06/a10-networks-thunder-adc-th1060s-0010-adc-m.jpg',alt:'A10 Networks Thunder ADC',caption:/TH1060/.test(m)?'Imagem de produto · Thunder TH1060':'Imagem de referência A10 Thunder · confirme o modelo'};
  if(/ASR.?1002.?X/.test(m))return {src:'https://www.etb-tech.com/media/catalog/category/Cisco_ASR1002-X_Front_Zoom.jpg',alt:'Cisco ASR 1002-X',caption:'Imagem de produto · Cisco ASR 1002-X'};
  if(/72.*UPC|DIO.?72/.test(m))return {src:'https://static.wixstatic.com/media/8290b4_60c5a675128241619d6db7e73ced4532~mv2.png/v1/fill/w_500%2Ch_500%2Cal_c%2Cq_85%2Cenc_avif%2Cquality_auto/8290b4_60c5a675128241619d6db7e73ced4532~mv2.png',alt:'DIO óptico 72 fibras',caption:'Imagem de referência · DIO 72 fibras'};
  return null;
 })();
 if(/CCR2116-12G-4S\+/i.test(modelText)){
  return <div className="rackdoc-device-panel rackdoc-real-device">
   <div className="rackdoc-real-device-image">
    <img src="https://cdn.mikrotik.com/web-assets/rb_images/2625_lg.webp" alt="MikroTik CCR2116-12G-4S+ — imagem oficial do fabricante" loading="lazy"/>
    <span>Imagem oficial do fabricante · vista frontal</span>
   </div>
   <div className="rackdoc-device-profile"><b>CCR2116-12G-4S+</b><small>13 portas Gigabit Ethernet e 4 SFP+ conforme especificação do fabricante. As portas clicáveis abaixo continuam sendo as identificações cadastradas neste rack.</small></div>
   {labels.length>0&&<div className="rackdoc-device-ports">{labels.map((port,i)=><button key={port+'-'+i} type="button" className="rackdoc-port" title={`Selecionar porta ${port}`} disabled={disabled} onClick={()=>onPortClick(device,port)}><span className="rackdoc-port-led"/><span>{port}</span></button>)}</div>}
   {labels.length===0&&<div className="rackdoc-port-empty">Cadastre os rótulos das portas reais para habilitar as conexões.</div>}
  </div>;
 }
 if(isZteC320||isZteC350){
  const c320Slots=[{n:0,t:'Controle / switching'},{n:1,t:'Controle / alimentação'},{n:2,t:'Serviço PON / P2P'},{n:3,t:'Serviço PON / P2P'},{n:4,t:'Ventilação'}];
  const c350Slots=[{n:0,t:'Uplink'},{n:1,t:'Uplink'},{n:2,t:'Serviço'},{n:3,t:'Serviço'},{n:4,t:'Serviço'},{n:5,t:'Serviço'},{n:6,t:'Controle / switching'},{n:7,t:'Controle / switching'},{n:8,t:'Serviço'},{n:9,t:'Serviço'},{n:10,t:'Comum / serviço'},{n:11,t:'Alimentação'},{n:12,t:'Alimentação'}];
  const allowed=isZteC320?[2,3]:[2,3,4,5,8,9,10];
  const configured=ponSlots.filter(n=>allowed.includes(n));
  const boardPorts=configured.flatMap(slot=>Array.from({length:16},(_,i)=>({slot,port:i+1,label:`SLOT ${slot}/PON ${String(i+1).padStart(2,'0')}`})));
  const slotCard=(n,t)=> <div className={'zte-slot zte-slot-'+n} key={n}><b>SLOT {n}</b><span>{t}</span><small>{configured.includes(n)?'GTGH · 16 GPON':t.includes('Serviço')?'Placa configurável':t.includes('Controle')?'SMXA / SCXN / SCTM':t}</small></div>;
  return <div className="rackdoc-device-panel zte-panel">
   <div className={'zte-chassis '+(isZteC320?'zte-c320':'zte-c350')}>
    {realImage&&<div className="rackdoc-real-device-image zte-real-photo"><img src={realImage.src} alt={realImage.alt} loading="lazy"/><span>{realImage.caption}</span></div>}
    <div className="zte-brand"><b>ZTE</b><span>ZXA10 {isZteC320?'C320 · 2U':'C350 · 6U'}</span><i>RUN ● ALM ● PWR</i></div>
    {isZteC320?<div className="zte-c320-layout"><div className="zte-fan">FAN<br/>UNIT</div><div className="zte-c320-service">{c320Slots.filter(s=>s.n===2||s.n===3).map(s=>slotCard(s.n,s.t))}</div><div className="zte-c320-control">{c320Slots.filter(s=>s.n===0||s.n===1).map(s=>slotCard(s.n,s.t))}</div></div>:<div className="zte-c350-layout">{c350Slots.map(s=>slotCard(s.n,s.t))}<div className="zte-c350-fan">FAN TRAY</div></div>}
    <div className="zte-foot"><span>ZXA10 {isZteC320?'C320':'C350'}</span><span>PAINEL FRONTAL ESQUEMÁTICO · POSIÇÕES DE SLOTS</span></div>
   </div>
   <div className="rackdoc-device-profile"><b>{isZteC320?'2 slots de serviço':'7 posições de serviço / uplink / controle / energia'}</b><small>{isZteC320?'2 slots de serviço (2–3), controle/switching (0–1) e FAN (4).':'Uplink (0–1), serviço (2–5 e 8–10), controle (6–7), alimentação (11–12) e FAN.'} Placas instaladas devem ser cadastradas.</small></div>
   {configured.length>0&&<div className="ma5800-pon-area"><b>Placas GTGH · 16 portas GPON por placa</b>{configured.map(slot=><div className="ma5800-pon-board" key={slot}><strong>SLOT {slot} · GTGH</strong><div className="ma5800-pon-grid">{boardPorts.filter(p=>p.slot===slot).map(p=><button key={p.label} type="button" className="ma5800-pon-port" disabled={disabled} title={p.label} onClick={()=>onPortClick(device,p.label)}><span>{String(p.port).padStart(2,'0')}</span><small>PON</small></button>)}</div></div>)}</div>}
   {labels.length>0&&<div className="rackdoc-device-ports">{labels.map((port,i)=><button key={port+'-'+i} type="button" className="rackdoc-port" disabled={disabled} onClick={()=>onPortClick(device,port)}>{port}</button>)}</div>}
  </div>;
 }
 if(isMa5800X7){
  const slots=[{n:0,t:'Interface universal'},{n:1,t:'Serviço'},{n:2,t:'Serviço'},{n:3,t:'Serviço'},{n:4,t:'Serviço'},{n:5,t:'Serviço'},{n:6,t:'Serviço'},{n:7,t:'Serviço'},{n:8,t:'Controle'},{n:9,t:'Controle'},{n:10,t:'Alimentação'},{n:11,t:'Alimentação'}];
  const slot=(n,t)=> <div className={'ma5800-slot ma5800-slot-'+n} key={n}><b>SLOT {n}</b><span>{t}</span><small>{n===0?'H901':n>=1&&n<=7?'Placa de serviço':n===8||n===9?'Controle': 'Power'}</small></div>;
  return <div className="rackdoc-device-panel ma5800-panel">
   <div className="ma5800-chassis">
    <div className="ma5800-brand"><b>HUAWEI</b><span>SmartAX MA5800-X7 · 6U</span><i>STATUS ● RUN ● ALM</i></div>
    <div className="ma5800-layout">
     <div className="ma5800-universal">{slot(0,'Universal')}</div>
     <div className="ma5800-service">{slots.filter(s=>s.n>=1&&s.n<=7).map(s=>slot(s.n,s.t))}</div>
     <div className="ma5800-control">{slots.filter(s=>s.n===8||s.n===9).map(s=>slot(s.n,s.t))}</div>
     <div className="ma5800-power">{slots.filter(s=>s.n===10||s.n===11).map(s=>slot(s.n,s.t))}</div>
     <div className="ma5800-fans"><span>FAN TRAY</span><div>||||||||||||</div><small>Ventilação</small></div>
    </div>
    <div className="ma5800-foot"><span>MA5800-X7</span><span>VISTA FRONTAL ESQUEMÁTICA BASEADA NA DOCUMENTAÇÃO HUAWEI</span></div>
   </div>
   <div className="rackdoc-device-profile"><b>Layout de slots identificado</b><small>7 serviço · 2 controle · 2 alimentação · 1 universal. Configure os slots com placa PON abaixo.</small></div>
   {ponSlots.length>0&&<div className="ma5800-pon-area"><b>Placas PON instaladas · 16 portas por placa</b>{ponSlots.map(slot=><div className="ma5800-pon-board" key={slot}><strong>SLOT {slot} · PLACA PON</strong><div className="ma5800-pon-grid">{ponPorts.filter(p=>p.slot===slot).map(p=><button key={p.label} type="button" className="ma5800-pon-port" disabled={disabled} title={p.label} onClick={()=>onPortClick(device,p.label)}><span>{String(p.port).padStart(2,'0')}</span><small>PON</small></button>)}</div></div>)}</div>}
   {labels.length>0&&<div className="rackdoc-device-ports">{labels.map((port,i)=><button key={port+'-'+i} type="button" className="rackdoc-port" disabled={disabled} onClick={()=>onPortClick(device,port)}>{port}</button>)}</div>}
  </div>;
 }
 if(realImage){
  return <div className="rackdoc-device-panel rackdoc-real-device">
   <div className="rackdoc-real-device-image"><img src={realImage.src} alt={realImage.alt} loading="lazy"/><span>{realImage.caption}</span></div>
   <div className="rackdoc-device-profile"><b>{device.model||device.type}</b><small>Fotografia enviada para este equipamento. Portas e conexões permanecem independentes da fotografia.</small></div>
   {labels.length>0&&<div className="rackdoc-device-ports">{labels.map((port,i)=><button key={port+'-'+i} type="button" className="rackdoc-port" title={`Selecionar porta ${port}`} disabled={disabled} onClick={()=>onPortClick(device,port)}><span className="rackdoc-port-led"/><span>{port}</span></button>)}</div>}
   {labels.length===0&&<div className="rackdoc-port-empty">Portas não mapeadas. Cadastre os rótulos reais para habilitar a seleção.</div>}
  </div>;
 }
 return <div className="rackdoc-device-panel">
  <div className="rackdoc-device-face">
   <div className="rackdoc-device-brand"><span className="rackdoc-led"/> SEM LIMITE · {device.model||device.type}</div>
   <div className="rackdoc-device-vent" aria-hidden="true"/>
   <div className="rackdoc-device-ports">
    {labels.length ? labels.map((port,i)=><button key={port+'-'+i} type="button" className="rackdoc-port" title={`Selecionar porta ${port}`} disabled={disabled} onClick={()=>onPortClick(device,port)}><span className="rackdoc-port-led"/><span>{port}</span></button>) : <div className="rackdoc-port-empty">Portas não mapeadas. Cadastre os rótulos reais do equipamento para habilitar a seleção.</div>}
   </div>
   <div className="rackdoc-device-face-foot"><span>{device.name}</span><span>{device.side==='REAR'?'VISTA TRASEIRA':'VISTA FRONTAL'} · U{device.ru_start}</span></div>
  </div>
  <div className="rackdoc-device-profile"><b>{device.profile_status==='validated'?'Perfil técnico validado':'Perfil configurável'}</b><small>{labels.length} porta(s) cadastrada(s) manualmente · {device.ports||'Quantidade não informada'}</small></div>
 </div>;
}

export default function RackDocumentation(){
 const [items,setItems]=useState([]),[selected,setSelected]=useState(''),[rack,setRack]=useState(fresh()),[editing,setEditing]=useState(false);
 const [device,setDevice]=useState(emptyDevice()),[link,setLink]=useState(emptyLink()),[tab,setTab]=useState('rack');
 const [devicePrefix,setDevicePrefix]=useState(''),[editingDeviceId,setEditingDeviceId]=useState(''),[editingLinkId,setEditingLinkId]=useState('');
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function load(){
  setLoading(true);setError('');
  try{const r=await fetch(API+'/api/v1/network/engineering/racks');const p=await r.json();if(!r.ok)throw new Error(p.detail||'Falha ao carregar racks.');setItems(p.items||[]);}
  catch(e){setError(e.message||'Falha ao carregar documentação.');}finally{setLoading(false);}
 }
 useEffect(()=>{load();},[]);
 const active=items.find(x=>x.id===selected);
 const units=useMemo(()=>Array.from({length:Number(rack.rack_units)||42},(_,i)=>Number(rack.rack_units)-i),[rack.rack_units]);
 function startNew(){setSelected('');setRack(fresh());setEditing(true);setTab('rack');setNotice('');}
 function open(item){setSelected(item.id);setRack({...fresh(),...(item.data||{}),equipment:item.data?.equipment||[],connections:item.data?.connections||[]});setEditing(false);setTab('rack');setNotice('');}
 async function save(){
  if(!rack.title.trim()){setError('Informe o nome do rack.');setTab('rack');return;}
  setSaving(true);setError('');setNotice('');
  try{const url=API+'/api/v1/network/engineering/racks'+(selected?'/'+selected:'');const r=await fetch(url,{method:selected?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(rack)});const p=await r.json();if(!r.ok)throw new Error(p.detail||'Não foi possível salvar.');await load();setSelected(p.id);setRack({...fresh(),...p.data});setEditing(false);setNotice('Documentação salva com sucesso.');}
  catch(e){setError(e.message||'Falha ao salvar.');}finally{setSaving(false);}
 }
 async function remove(){
  if(!selected||!window.confirm('Remover esta documentação de rack?'))return;
  try{const r=await fetch(API+'/api/v1/network/engineering/racks/'+selected,{method:'DELETE'});const p=await r.json();if(!r.ok)throw new Error(p.detail||'Falha ao remover.');setSelected('');setRack(fresh());setEditing(false);setNotice('Rack removido.');await load();}
  catch(e){setError(e.message||'Falha ao remover.');}
 }
 const suggestedEquipmentId=(rawPrefix=devicePrefix)=>{
  const prefix=String(rawPrefix||'').trim().toUpperCase().replace(/[^A-Z0-9]+/g,'-').replace(/^-|-$/g,'');
  if(!prefix)return '';
  const all=[...items.flatMap(x=>x.data?.equipment||[]),...(rack.equipment||[])];
  const used=all.map(x=>String(x.name||'').trim().toUpperCase()).filter(name=>name.startsWith(prefix+'-')).map(name=>Number(name.slice(prefix.length+1))).filter(n=>Number.isInteger(n)&&n>0);
  return prefix+'-'+String(Math.max(0,...used)+1).padStart(2,'0');
 };
 function addDevice(){
  const prefix=String(devicePrefix||'').trim().toUpperCase().replace(/[^A-Z0-9]+/g,'-').replace(/^-|-$/g,'');
  if(!prefix&&!editingDeviceId){setError('Informe uma abreviação, por exemplo DUTRA.');return;}
  const identification=String(device.name||'').trim()||suggestedEquipmentId(prefix);
  const all=[...items.flatMap(x=>x.data?.equipment||[]),...(rack.equipment||[])];
  if(!editingDeviceId&&all.some(x=>String(x.name||'').trim().toLowerCase()===identification.toLowerCase())){setError('Esta identificação já está cadastrada. Gere outro ID ou informe uma identificação exclusiva.');return;}
  if(device.ru_start<1||Number(device.ru_start)+Number(device.ru_height)-1>Number(rack.rack_units)){setError('A posição U do equipamento ultrapassa a altura do rack.');return;}
  if(editingDeviceId){setRack(v=>({...v,equipment:v.equipment.map(x=>x.id===editingDeviceId?{...device,id:editingDeviceId,name:identification}:x)}));}else{setRack(v=>({...v,equipment:[...v.equipment,{...device,name:identification}]}));}setDevice(emptyDevice());setDevicePrefix('');setEditingDeviceId('');setError('');
 }
 function selectPanelPort(e,port){
  setLink({...emptyLink(),from_device:e.id,from_port:port,from_interface:e.interface_type||'Outro'});
  setTab('connections');setEditingLinkId('');setNotice(`Porta ${port} selecionada em ${e.name}. Complete o destino para registrar a ligação.`);
 }
 function addLink(){
  if(!link.label.trim()||!link.from_device||!link.to_device||!link.from_port.trim()||!link.to_port.trim()){setError('Preencha identificação, equipamento e porta de origem e destino.');return;}
  if(link.from_device===link.to_device&&link.from_port===link.to_port){setError('Origem e destino não podem ser a mesma porta.');return;}
  if(editingLinkId){setRack(v=>({...v,connections:v.connections.map(c=>c.id===editingLinkId?{...link,id:editingLinkId}:c)}));}else{setRack(v=>({...v,connections:[...v.connections,link]}));}setLink(emptyLink());setEditingLinkId('');setError('');
 }
 const field=(label,control,wide=false)=><label className={'rack-field'+(wide?' wide':'')}><span>{label}</span>{control}</label>;
 const input=(value,onChange,placeholder='',type='text')=><input type={type} value={value??''} placeholder={placeholder} onChange={e=>onChange(type==='number'?Number(e.target.value):e.target.value)}/>;
 const select=(value,onChange,options)=><select value={value} onChange={e=>onChange(e.target.value)}>{options.map(x=>typeof x==='string'?<option key={x} value={x}>{x}</option>:<option key={x.value} value={x.value}>{x.label}</option>)}</select>;
 const equipmentName=id=>rack.equipment.find(x=>x.id===id)?.name||'Equipamento removido';
 return <section className="rackdoc-page">
  <div className="rackdoc-heading"><div><div className="eyebrow">DOCUMENTAÇÃO FÍSICA DA REDE</div><h2>Documentação de Racks</h2><p>Registre a montagem dos racks e o caminho físico de cada patch cord e conexão óptica.</p></div><button className="refresh" onClick={load}><RefreshCw size={15}/> Atualizar</button></div>
  <div className="rackdoc-toolbar"><div className="rackdoc-count"><Boxes size={19}/><b>{items.length}</b> racks documentados</div><button className="rackdoc-primary" onClick={startNew}><Plus size={17}/> Novo rack</button></div>
  {error&&<div className="error-banner">{error}</div>}{notice&&<div className="rackdoc-notice"><CheckCircle2 size={16}/>{notice}</div>}
  <div className="rackdoc-layout">
   <aside className="rackdoc-list"><h3>Racks cadastrados</h3>{loading?<p>Carregando...</p>:items.length===0?<p className="muted">Nenhum rack cadastrado.</p>:items.map(x=><button key={x.id} className={'rackdoc-list-item '+(selected===x.id?'active':'')} onClick={()=>open(x)}><Server size={17}/><span><b>{x.title}</b><small>{x.data?.site||'Local não informado'} · {x.data?.rack_code||'Sem código'}</small></span></button>)}</aside>
   <div className="rackdoc-work">
    {!editing&&!selected?<div className="rackdoc-empty"><Boxes size={38}/><h3>Documente seu primeiro rack</h3><p>Cadastre o POP, identifique o rack, posicione os equipamentos em unidades U e registre cada ligação entre portas.</p><button className="rackdoc-primary" onClick={startNew}><Plus size={17}/> Cadastrar rack</button></div>:<>
     <div className="rackdoc-editor-head"><div><h3>{editing?(selected?'Editar rack':'Novo rack'):rack.title}</h3><small>{rack.site||'Local não informado'} {rack.rack_code?'· '+rack.rack_code:''}</small></div><div className="rackdoc-actions">{selected&&!editing&&<button className="refresh" onClick={()=>setEditing(true)}><Pencil size={15}/> Editar</button>}{selected&&!editing&&<button className="rackdoc-danger" onClick={remove}><Trash2 size={15}/></button>}</div></div>
     {editing&&<div className="rackdoc-form-grid">{field('Nome do rack',input(rack.title,v=>setRack(x=>({...x,title:v})),'Ex.: RACK-CORE-01'))}{field('POP / Datacenter',input(rack.site,v=>setRack(x=>({...x,site:v})),'Ex.: Guarulhos'))}{field('Código / identificação',input(rack.rack_code,v=>setRack(x=>({...x,rack_code:v})),'Ex.: DC-GRU-R01'))}{field('Altura do rack (U)',select(String(rack.rack_units),v=>setRack(x=>({...x,rack_units:Number(v)})),['12','18','24','36','42','45','48','52']))}{field('Observações',<textarea value={rack.notes} onChange={e=>setRack(x=>({...x,notes:e.target.value}))} placeholder="Alimentação, aterramento, posição, identificação..." />,true)}</div>}
     <div className="rackdoc-tabs"><button className={tab==='rack'?'active':''} onClick={()=>setTab('rack')}>Vista do rack ({rack.equipment.length})</button><button className={tab==='connections'?'active':''} onClick={()=>setTab('connections')}>Ligações e patch cords ({rack.connections.length})</button></div>
      {tab==='rack' ? <div className="rackdoc-racktab">
       <div className="rackdoc-visual"><div className="rackdoc-visual-title"><b>{rack.title||'Rack sem identificação'}</b><span>{rack.rack_units}U · Vista frontal</span></div><div className="rackdoc-frame">{units.map(u=>{const placed=rack.equipment.find(e=>u>=Number(e.ru_start)&&u<Number(e.ru_start)+Number(e.ru_height));return <div className="rackdoc-unit" key={u}><span>U{u}</span><div className={placed?'occupied':''}>{placed&&u===Number(placed.ru_start)?<b>{placed.name}<small>{placed.type} · {placed.model}</small></b>:null}</div></div>})}</div></div>
       <div className="rackdoc-equipment"><h4>Equipamentos instalados</h4>{rack.equipment.map(e=><div className="rackdoc-equipment-row" key={e.id}><Server size={16}/><span><b>{e.name}</b><small>{e.type} · {e.interface_type||'Interface não informada'} · U{e.ru_start} · {e.ru_height}U</small><DeviceFrontPanel device={e} onPortClick={selectPanelPort} disabled={!editing}/></span>{editing&&<div className="rackdoc-row-actions"><button type="button" className="rackdoc-icon-btn" title="Editar equipamento" aria-label="Editar equipamento" onClick={()=>{setDevice({...emptyDevice(),...e});setDevicePrefix(String(e.name||'').replace(/-?\\d+$/,'').replace(/-$/,''));setEditingDeviceId(e.id);setError('');}}><Pencil size={15}/></button><button type="button" className="rackdoc-icon-btn rackdoc-delete-btn" title="Excluir equipamento" aria-label="Excluir equipamento" onClick={()=>{if(window.confirm('Excluir este equipamento e as ligações associadas?'))setRack(v=>({...v,equipment:v.equipment.filter(x=>x.id!==e.id),connections:v.connections.filter(c=>c.from_device!==e.id&&c.to_device!==e.id)}));}}><Trash2 size={15}/></button></div>}</div>)}
       {editing&&<div className="rackdoc-add-card"><h4>{editingDeviceId?`Editar equipamento: ${device.name}`:'Adicionar equipamento'}</h4><div className="rackdoc-form-grid">{field('Abreviação',<input type="text" value={devicePrefix} placeholder="Ex.: DUTRA" maxLength={20} onChange={e=>{const p=e.target.value.toUpperCase().replace(/[^A-Z0-9]+/g,'-').replace(/^-|-$/g,'');setDevicePrefix(p);setDevice(x=>({...x,name:suggestedEquipmentId(p)}));}}/>)}{field('Identificação',<div className="rackdoc-id-field"><input type="text" value={device.name||suggestedEquipmentId()} placeholder="Ex.: DUTRA-01" onChange={e=>setDevice(x=>({...x,name:e.target.value.toUpperCase()}))}/><button type="button" className="refresh" title="Gerar próximo ID" onClick={()=>setDevice(x=>({...x,name:suggestedEquipmentId()}))}><RefreshCw size={14}/> Gerar ID</button></div>)}{field('Tipo',select(device.type,v=>setDevice(x=>({...x,type:v})),TYPES))}{field('Modelo',input(device.model,v=>setDevice(x=>({...x,model:v}))))}{field('Posição U',input(device.ru_start,v=>setDevice(x=>({...x,ru_start:v})),'1','number'))}{field('Altura U',input(device.ru_height,v=>setDevice(x=>({...x,ru_height:v})),'1','number'))}{field('Lado',select(device.side,v=>setDevice(x=>({...x,side:v})),['FRONT','REAR']))}{field('Quantidade / descrição das portas',input(device.ports,v=>setDevice(x=>({...x,ports:v})),'Informe conforme etiqueta/manual'))}{field(/C320/i.test(device.model+' '+device.type)?'Slots com placa PON (C320: 2 ou 3)':/C350/i.test(device.model+' '+device.type)?'Slots com placa PON (C350: 2–5, 8–10)':'Slots com placa PON',input(device.pon_slots||'',v=>setDevice(x=>({...x,pon_slots:v})),'Informe os slots, ex.: 2, 3'))}{field('Portas identificadas (separadas por vírgula)',<textarea value={device.port_labels||''} onChange={e=>setDevice(x=>({...x,port_labels:e.target.value}))} placeholder="Ex.: GE0/0/1, GE0/0/2, XGE0/0/1" /> ,true)}{field('Tipo de interface',select(device.interface_type||'SFP+ 10G',v=>setDevice(x=>({...x,interface_type:v})),INTERFACES))}</div><div className="rackdoc-form-actions"><button className="rackdoc-primary" onClick={addDevice}>{editingDeviceId?<><Save size={15}/> Salvar alterações</>:<><Plus size={15}/> Adicionar equipamento</>}</button>{editingDeviceId&&<button type="button" className="refresh" onClick={()=>{setDevice(emptyDevice());setDevicePrefix('');setEditingDeviceId('');setError('');}}>Cancelar edição</button>}</div></div>}</div>
      </div> : <div className="rackdoc-connections"><h4>Ligações e patch cords</h4>{rack.connections.map(c=>{const cableColors={'Amarelo':'#eab308','Azul':'#2563eb','Laranja':'#f97316','Verde':'#16a34a','Vermelho':'#dc2626','Preto':'#1f2937','Branco':'#cbd5e1','Aqua':'#06b6d4','Roxo':'#9333ea'};return <div className="rackdoc-link-visual" key={c.id}><div className="rackdoc-link-device">{(()=>{const eq=rack.equipment.find(e=>e.id===c.from_device);const photo=equipmentPhoto(eq);return photo?<img className="rackdoc-link-equipment-photo" src={photo} alt={equipmentName(c.from_device)} loading="lazy"/>:<Server size={20}/>})()}<b>{equipmentName(c.from_device)}</b><small>PORTA · {c.from_port}</small><small>{c.from_interface||'Interface não informada'}</small></div><div className="rackdoc-link-cable"><div className="rackdoc-link-wire" style={{backgroundColor:cableColors[c.cable_color]||c.cable_color||'#eab308',boxShadow:`0 0 0 2px #fff,0 0 0 3px ${cableColors[c.cable_color]||c.cable_color||'#eab308'}`}}><span className="rackdoc-link-dot" style={{backgroundColor:cableColors[c.cable_color]||c.cable_color||'#eab308',boxShadow:`0 0 0 1px ${cableColors[c.cable_color]||c.cable_color||'#eab308'}`}}/><span className="rackdoc-link-dot" style={{backgroundColor:cableColors[c.cable_color]||c.cable_color||'#eab308',boxShadow:`0 0 0 1px ${cableColors[c.cable_color]||c.cable_color||'#eab308'}`}}/></div><b>{c.label||'Fibra / Patch cord'}</b><small>{c.kind} · {c.fiber_type||'Tipo não informado'}</small><small>{c.cable_color||'Cor não informada'} · {c.status}</small></div><div className="rackdoc-link-device">{(()=>{const eq=rack.equipment.find(e=>e.id===c.to_device);const photo=equipmentPhoto(eq);return photo?<img className="rackdoc-link-equipment-photo" src={photo} alt={equipmentName(c.to_device)} loading="lazy"/>:<Server size={20}/>})()}<b>{equipmentName(c.to_device)}</b><small>PORTA · {c.to_port}</small><small>{c.to_interface||'Interface não informada'}</small></div>{editing&&<div className="rackdoc-row-actions rackdoc-link-actions"><button type="button" className="rackdoc-icon-btn" title="Editar ligação e portas" aria-label="Editar ligação e portas" onClick={()=>{setLink({...emptyLink(),...c});setEditingLinkId(c.id);setError('');setNotice('Editando ligação: '+(c.label||'Patch cord'));}}><Pencil size={15}/></button><button type="button" className="rackdoc-icon-btn rackdoc-delete-btn" title="Excluir ligação" onClick={()=>{if(window.confirm('Excluir esta ligação / patch cord?'))setRack(v=>({...v,connections:v.connections.filter(x=>x.id!==c.id)}));}}><Trash2 size={15}/></button></div>}</div>})}
       {rack.connections.length===0&&<p className="muted">Nenhuma ligação registrada neste rack.</p>}
       {editing&&<div className="rackdoc-add-card"><h4>{editingLinkId?`Editar ligação / patch cord: ${link.label}`:'Registrar ligação / patch cord'}</h4><div className="rackdoc-form-grid">{field('Etiqueta',input(link.label,v=>setLink(x=>({...x,label:v})),'PC-FO-001'))}{field('Tipo',select(link.kind,v=>setLink(x=>({...x,kind:v})),['Fibra óptica','Ethernet / UTP','DAC / AOC','Console','Alimentação']))}{field('Origem',select(link.from_device,v=>setLink(x=>({...x,from_device:v})),[{value:'',label:'Selecione'},...rack.equipment.map(e=>({value:e.id,label:equipmentName(e.id)}))]))}{field('Interface da origem',select(link.from_interface||'SFP+ 10G',v=>setLink(x=>({...x,from_interface:v})),INTERFACES))}{field('Porta',input(link.from_port,v=>setLink(x=>({...x,from_port:v})),'Ex.: 1/0/1'))}{field('Destino',select(link.to_device,v=>setLink(x=>({...x,to_device:v})),[{value:'',label:'Selecione'},...rack.equipment.map(e=>({value:e.id,label:equipmentName(e.id)}))]))}{field('Interface do destino',select(link.to_interface||'SFP+ 10G',v=>setLink(x=>({...x,to_interface:v})),INTERFACES))}{field('Porta',input(link.to_port,v=>setLink(x=>({...x,to_port:v})),'Ex.: 1/0/1'))}{field('Cor do cabo',<div className="rackdoc-color-picker"><span className="rackdoc-color-preview" style={{backgroundColor:({'Amarelo':'#eab308','Azul':'#2563eb','Laranja':'#f97316','Verde':'#16a34a','Vermelho':'#dc2626','Preto':'#1f2937','Branco':'#cbd5e1','Aqua':'#06b6d4','Roxo':'#9333ea'}[link.cable_color]||'#eab308')}}/><select value={link.cable_color} onChange={e=>setLink(x=>({...x,cable_color:e.target.value}))}>{['Amarelo','Azul','Laranja','Verde','Vermelho','Preto','Branco','Aqua','Roxo'].map(c=><option key={c} value={c}>{c}</option>)}</select></div>)}{field('Fibra',select(link.fiber_type,v=>setLink(x=>({...x,fiber_type:v})),['Monomodo','Multimodo','OS2','OM3','OM4','Não se aplica']))}{field('Status',select(link.status,v=>setLink(x=>({...x,status:v})),['Conectado','Desconectado','Reserva','A verificar']))}</div><div className="rackdoc-form-actions"><button className="rackdoc-primary" onClick={addLink}>{editingLinkId?<><Save size={15}/> Salvar alterações</>:<><Plus size={15}/> Registrar ligação</>}</button>{editingLinkId&&<button type="button" className="refresh" onClick={()=>{setLink(emptyLink());setEditingLinkId('');setError('');setNotice('');}}>Cancelar edição</button>}</div></div>}</div>}
     {editing&&<div className="rackdoc-savebar"><button className="rackdoc-primary" disabled={saving} onClick={save}><Save size={16}/>{saving?'Salvando...':'Salvar documentação'}</button><button className="refresh" onClick={()=>selected?open(active):startNew()}>Cancelar</button></div>}
    </>}
   </div>
  </div>
 </section>;
}
