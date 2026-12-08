import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Save, Trash2, Cable, Server, Network, Boxes, RefreshCw, X, Pencil, Link2, CheckCircle2 } from 'lucide-react';

const API=(import.meta.env.VITE_API_URL||'https://sl-monitor-development.up.railway.app').replace(/\/$/,'');
const TYPES=['DIO','Switch Huawei S6730','OLT','Huawei NE20','Huawei NE40','MikroTik CCR1009','A10','Servidor Dell','Patch panel','Conversor óptico','Outro'];
const fresh=()=>({title:'',site:'',rack_code:'',rack_units:42,notes:'',equipment:[],connections:[]});
const uid=()=>globalThis.crypto?.randomUUID?.()||String(Date.now()+Math.random());
const emptyDevice=()=>({id:uid(),name:'',type:'Switch Huawei S6730',model:'',ru_start:1,ru_height:1,side:'FRONT',ports:'',notes:''});
const emptyLink=()=>({id:uid(),label:'',kind:'Fibra óptica',from_device:'',from_port:'',to_device:'',to_port:'',cable_color:'Amarelo',fiber_type:'Monomodo',status:'Conectado',notes:''});

export default function RackDocumentation(){
 const [items,setItems]=useState([]),[selected,setSelected]=useState(''),[rack,setRack]=useState(fresh()),[editing,setEditing]=useState(false);
 const [device,setDevice]=useState(emptyDevice()),[link,setLink]=useState(emptyLink()),[tab,setTab]=useState('rack');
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
 const equipmentPrefix=(type)=>{
  const prefixes={'DIO':'DIO','Switch Huawei S6730':'SW-HUAWEI-S6730','OLT':'OLT','Huawei NE20':'RTR-HUAWEI-NE20','Huawei NE40':'RTR-HUAWEI-NE40','MikroTik CCR1009':'RTR-MIKROTIK-CCR1009','A10':'LB-A10','Servidor Dell':'SRV-DELL','Patch panel':'PP','Conversor óptico':'CONV-OPT','Outro':'EQP'};
  return prefixes[type]||'EQP';
 };
 const suggestedEquipmentId=(type=device.type)=>{
  const prefix=equipmentPrefix(type);
  const all=[...items.flatMap(x=>x.data?.equipment||[]),...(rack.equipment||[])];
  const re=new RegExp('^'+prefix+'-(\\d+)$','i');
  const used=all.map(x=>String(x.name||'').trim()).map(name=>name.match(re)).filter(Boolean).map(match=>Number(match[1]));
  return prefix+'-'+String(Math.max(0,...used)+1).padStart(3,'0');
 };
 function addDevice(){
  const identification=String(device.name||'').trim()||suggestedEquipmentId();
  const all=[...items.flatMap(x=>x.data?.equipment||[]),...(rack.equipment||[])];
  if(all.some(x=>String(x.name||'').trim().toLowerCase()===identification.toLowerCase())){setError('Esta identificação já está cadastrada em outro equipamento. Gere outro ID ou informe uma identificação exclusiva.');return;}
  if(device.ru_start<1||Number(device.ru_start)+Number(device.ru_height)-1>Number(rack.rack_units)){setError('A posição U do equipamento ultrapassa a altura do rack.');return;}
  setRack(v=>({...v,equipment:[...v.equipment,{...device,name:identification}]}));setDevice(emptyDevice());setError('');
 }
 function addLink(){
  if(!link.label.trim()||!link.from_device||!link.to_device||!link.from_port.trim()||!link.to_port.trim()){setError('Preencha identificação, equipamento e porta de origem e destino.');return;}
  if(link.from_device===link.to_device&&link.from_port===link.to_port){setError('Origem e destino não podem ser a mesma porta.');return;}
  setRack(v=>({...v,connections:[...v.connections,link]}));setLink(emptyLink());setError('');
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
       <div className="rackdoc-equipment"><h4>Equipamentos instalados</h4>{rack.equipment.map(e=><div className="rackdoc-equipment-row" key={e.id}><Server size={16}/><span><b>{e.name}</b><small>{e.type} · U{e.ru_start} · {e.ru_height}U</small></span>{editing&&<button className="rackdoc-icon-btn" onClick={()=>setRack(v=>({...v,equipment:v.equipment.filter(x=>x.id!==e.id),connections:v.connections.filter(c=>c.from_device!==e.id&&c.to_device!==e.id)}))}><Trash2 size={15}/></button>}</div>)}
       {editing&&<div className="rackdoc-add-card"><h4>Adicionar equipamento</h4><div className="rackdoc-form-grid">{field('Identificação',<div className="rackdoc-id-field"><input type="text" value={device.name||suggestedEquipmentId()} placeholder="ID automático" onChange={e=>setDevice(x=>({...x,name:e.target.value}))}/><button type="button" className="refresh" title="Gerar novo ID" onClick={()=>setDevice(x=>({...x,name:suggestedEquipmentId(x.type)}))}><RefreshCw size={14}/> Gerar ID</button></div>)}{field('Tipo',select(device.type,v=>setDevice(x=>({...x,type:v,name:suggestedEquipmentId(v)})),TYPES))}{field('Modelo',input(device.model,v=>setDevice(x=>({...x,model:v}))))}{field('Posição U',input(device.ru_start,v=>setDevice(x=>({...x,ru_start:v})),'1','number'))}{field('Altura U',input(device.ru_height,v=>setDevice(x=>({...x,ru_height:v})),'1','number'))}{field('Lado',select(device.side,v=>setDevice(x=>({...x,side:v})),['FRONT','REAR']))}{field('Portas',input(device.ports,v=>setDevice(x=>({...x,ports:v})),'Ex.: 48x SFP+'))}</div><button className="rackdoc-primary" onClick={addDevice}><Plus size={15}/> Adicionar equipamento</button></div>}</div>
      </div> : <div className="rackdoc-connections"><h4>Ligações e patch cords</h4>{rack.connections.map(c=><div className="rackdoc-equipment-row" key={c.id}><Cable size={16}/><span><b>{c.label}</b><small>{equipmentName(c.from_device)} · {c.from_port} → {equipmentName(c.to_device)} · {c.to_port}</small><small>{c.kind} · {c.cable_color} · {c.status}</small></span>{editing&&<button className="rackdoc-icon-btn" onClick={()=>setRack(v=>({...v,connections:v.connections.filter(x=>x.id!==c.id)}))}><Trash2 size={15}/></button>}</div>)}
       {rack.connections.length===0&&<p className="muted">Nenhuma ligação registrada neste rack.</p>}
       {editing&&<div className="rackdoc-add-card"><h4>Registrar ligação / patch cord</h4><div className="rackdoc-form-grid">{field('Etiqueta',input(link.label,v=>setLink(x=>({...x,label:v})),'PC-FO-001'))}{field('Tipo',select(link.kind,v=>setLink(x=>({...x,kind:v})),['Fibra óptica','Ethernet / UTP','DAC / AOC','Console','Alimentação']))}{field('Origem',select(link.from_device,v=>setLink(x=>({...x,from_device:v})),[{value:'',label:'Selecione'},...rack.equipment.map(e=>({value:e.id,label:equipmentName(e.id)}))]))}{field('Porta de origem',input(link.from_port,v=>setLink(x=>({...x,from_port:v}))))}{field('Destino',select(link.to_device,v=>setLink(x=>({...x,to_device:v})),[{value:'',label:'Selecione'},...rack.equipment.map(e=>({value:e.id,label:equipmentName(e.id)}))]))}{field('Porta de destino',input(link.to_port,v=>setLink(x=>({...x,to_port:v}))))}{field('Cor',select(link.cable_color,v=>setLink(x=>({...x,cable_color:v})),['Amarelo','Azul','Laranja','Verde','Vermelho','Preto','Branco','Aqua','Roxo']))}{field('Fibra',select(link.fiber_type,v=>setLink(x=>({...x,fiber_type:v})),['Monomodo','Multimodo','OS2','OM3','OM4','Não se aplica']))}{field('Status',select(link.status,v=>setLink(x=>({...x,status:v})),['Conectado','Desconectado','Reserva','A verificar']))}</div><button className="rackdoc-primary" onClick={addLink}><Plus size={15}/> Registrar ligação</button></div>}</div>}
     {editing&&<div className="rackdoc-savebar"><button className="rackdoc-primary" disabled={saving} onClick={save}><Save size={16}/>{saving?'Salvando...':'Salvar documentação'}</button><button className="refresh" onClick={()=>selected?open(active):startNew()}>Cancelar</button></div>}
    </>}
   </div>
  </div>
 </section>;
}
,'i');
  const used=all.map(x=>String(x.name||'').trim()).map(name=>name.match(re)).filter(Boolean).map(match=>Number(match[1]));
  return prefix+'-'+String(Math.max(0,...used)+1).padStart(3,'0');
 };
 function addDevice(){
  const identification=String(device.name||'').trim()||suggestedEquipmentId();
  const all=[...items.flatMap(x=>x.data?.equipment||[]),...(rack.equipment||[])];
  if(all.some(x=>String(x.name||'').trim().toLowerCase()===identification.toLowerCase())){setError('Esta identificação já está cadastrada em outro equipamento. Gere outro ID ou informe uma identificação exclusiva.');return;}
  if(device.ru_start<1||Number(device.ru_start)+Number(device.ru_height)-1>Number(rack.rack_units)){setError('A posição U do equipamento ultrapassa a altura do rack.');return;}
  setRack(v=>({...v,equipment:[...v.equipment,{...device,name:identification}]}));setDevice(emptyDevice());setError('');
 }
 function addLink(){
  if(!link.label.trim()||!link.from_device||!link.to_device||!link.from_port.trim()||!link.to_port.trim()){setError('Preencha identificação, equipamento e porta de origem e destino.');return;}
  if(link.from_device===link.to_device&&link.from_port===link.to_port){setError('Origem e destino não podem ser a mesma porta.');return;}
  setRack(v=>({...v,connections:[...v.connections,link]}));setLink(emptyLink());setError('');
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
       <div className="rackdoc-equipment"><h4>Equipamentos instalados</h4>{rack.equipment.map(e=><div className="rackdoc-equipment-row" key={e.id}><Server size={16}/><span><b>{e.name}</b><small>{e.type} · U{e.ru_start} · {e.ru_height}U</small></span>{editing&&<button className="rackdoc-icon-btn" onClick={()=>setRack(v=>({...v,equipment:v.equipment.filter(x=>x.id!==e.id),connections:v.connections.filter(c=>c.from_device!==e.id&&c.to_device!==e.id)}))}><Trash2 size={15}/></button>}</div>)}
       {editing&&<div className="rackdoc-add-card"><h4>Adicionar equipamento</h4><div className="rackdoc-form-grid">{field('Identificação',input(device.name,v=>setDevice(x=>({...x,name:v})),'Ex.: SW-CORE-01'))}{field('Tipo',select(device.type,v=>setDevice(x=>({...x,type:v})),TYPES))}{field('Modelo',input(device.model,v=>setDevice(x=>({...x,model:v}))))}{field('Posição U',input(device.ru_start,v=>setDevice(x=>({...x,ru_start:v})),'1','number'))}{field('Altura U',input(device.ru_height,v=>setDevice(x=>({...x,ru_height:v})),'1','number'))}{field('Lado',select(device.side,v=>setDevice(x=>({...x,side:v})),['FRONT','REAR']))}{field('Portas',input(device.ports,v=>setDevice(x=>({...x,ports:v})),'Ex.: 48x SFP+'))}</div><button className="rackdoc-primary" onClick={addDevice}><Plus size={15}/> Adicionar equipamento</button></div>}</div>
      </div> : <div className="rackdoc-connections"><h4>Ligações e patch cords</h4>{rack.connections.map(c=><div className="rackdoc-equipment-row" key={c.id}><Cable size={16}/><span><b>{c.label}</b><small>{equipmentName(c.from_device)} · {c.from_port} → {equipmentName(c.to_device)} · {c.to_port}</small><small>{c.kind} · {c.cable_color} · {c.status}</small></span>{editing&&<button className="rackdoc-icon-btn" onClick={()=>setRack(v=>({...v,connections:v.connections.filter(x=>x.id!==c.id)}))}><Trash2 size={15}/></button>}</div>)}
       {rack.connections.length===0&&<p className="muted">Nenhuma ligação registrada neste rack.</p>}
       {editing&&<div className="rackdoc-add-card"><h4>Registrar ligação / patch cord</h4><div className="rackdoc-form-grid">{field('Etiqueta',input(link.label,v=>setLink(x=>({...x,label:v})),'PC-FO-001'))}{field('Tipo',select(link.kind,v=>setLink(x=>({...x,kind:v})),['Fibra óptica','Ethernet / UTP','DAC / AOC','Console','Alimentação']))}{field('Origem',select(link.from_device,v=>setLink(x=>({...x,from_device:v})),[{value:'',label:'Selecione'},...rack.equipment.map(e=>({value:e.id,label:equipmentName(e.id)}))]))}{field('Porta de origem',input(link.from_port,v=>setLink(x=>({...x,from_port:v}))))}{field('Destino',select(link.to_device,v=>setLink(x=>({...x,to_device:v})),[{value:'',label:'Selecione'},...rack.equipment.map(e=>({value:e.id,label:equipmentName(e.id)}))]))}{field('Porta de destino',input(link.to_port,v=>setLink(x=>({...x,to_port:v}))))}{field('Cor',select(link.cable_color,v=>setLink(x=>({...x,cable_color:v})),['Amarelo','Azul','Laranja','Verde','Vermelho','Preto','Branco','Aqua','Roxo']))}{field('Fibra',select(link.fiber_type,v=>setLink(x=>({...x,fiber_type:v})),['Monomodo','Multimodo','OS2','OM3','OM4','Não se aplica']))}{field('Status',select(link.status,v=>setLink(x=>({...x,status:v})),['Conectado','Desconectado','Reserva','A verificar']))}</div><button className="rackdoc-primary" onClick={addLink}><Plus size={15}/> Registrar ligação</button></div>}</div>}
     {editing&&<div className="rackdoc-savebar"><button className="rackdoc-primary" disabled={saving} onClick={save}><Save size={16}/>{saving?'Salvando...':'Salvar documentação'}</button><button className="refresh" onClick={()=>selected?open(active):startNew()}>Cancelar</button></div>}
    </>}
   </div>
  </div>
 </section>;
}
