import React, { useMemo, useState } from 'react';
import { ClipboardList, Save, Search, Copy, Trash2, Pencil, Printer, X, RadioTower, Cable, CheckCircle2 } from 'lucide-react';

const API = (import.meta.env.VITE_API_URL || 'https://sl-monitor-development.up.railway.app').replace(/\/$/, '');
const blank = {
  circuit_id:'', service_type:'FIBRA', status:'PLANEJADO', priority:'NORMAL',
  origin:'', destination:'', pop_a:'', pop_b:'', device_a:'', device_b:'',
  interface_a:'', interface_b:'', vendor_a:'', model_a:'', vendor_b:'', model_b:'',
  capacity_mbps:'', committed_mbps:'', distance_km:'', vlan:'', mtu:'1500',
  ip_a:'', ip_b:'', subnet:'', gateway_a:'', gateway_b:'',
  fiber_cable:'', fiber_count:'', fiber_number:'', fiber_color:'', connector_a:'SC/APC', connector_b:'SC/APC',
  radio_brand:'', radio_model:'', frequency_ghz:'', channel_mhz:'', bandwidth_mhz:'',
  polarization:'', tx_power_dbm:'', antenna_gain_dbi:'', height_a_m:'', height_b_m:'',
  modulation:'', signal_a_dbm:'', signal_b_dbm:'', expected_capacity_mbps:'',
  redundancy:'NENHUMA', protection_path:'', sla:'', support_contact:'',
  provider:'', contract_id:'', installation_date:'', review_date:'',
  topology_notes:'', operational_notes:'', change_history:'', attachments_notes:''
};
const sections = [
  {title:'Identificação e operação', fields:[
    ['circuit_id','ID do circuito / código'],['service_type','Meio físico'],['status','Status operacional'],['priority','Prioridade'],
    ['origin','Ponta A / origem'],['destination','Ponta B / destino'],['pop_a','POP A'],['pop_b','POP B'],
    ['capacity_mbps','Capacidade nominal (Mbps)','number'],['committed_mbps','Banda contratada (Mbps)','number'],['distance_km','Distância (km)','number'],['sla','SLA / disponibilidade']
  ]},
  {title:'Equipamentos e interfaces', fields:[
    ['device_a','Equipamento ponta A'],['vendor_a','Fabricante A'],['model_a','Modelo A'],['interface_a','Interface / porta A'],
    ['device_b','Equipamento ponta B'],['vendor_b','Fabricante B'],['model_b','Modelo B'],['interface_b','Interface / porta B'],
    ['mtu','MTU','number'],['vlan','VLAN / QinQ']
  ]},
  {title:'Endereçamento e roteamento', fields:[
    ['ip_a','IP ponta A'],['ip_b','IP ponta B'],['subnet','Máscara / prefixo'],['gateway_a','Gateway A'],['gateway_b','Gateway B']
  ]},
  {title:'Fibra óptica', fields:[
    ['fiber_cable','Identificação do cabo'],['fiber_count','Quantidade de fibras','number'],['fiber_number','Número da fibra'],['fiber_color','Cor da fibra'],
    ['connector_a','Conector ponta A'],['connector_b','Conector ponta B']
  ]},
  {title:'Rádio PTP', fields:[
    ['radio_brand','Fabricante do rádio'],['radio_model','Modelo do rádio'],['frequency_ghz','Frequência (GHz)','number'],
    ['channel_mhz','Canal (MHz)','number'],['bandwidth_mhz','Largura do canal (MHz)','number'],['polarization','Polarização'],
    ['tx_power_dbm','Potência TX (dBm)','number'],['antenna_gain_dbi','Ganho da antena (dBi)','number'],
    ['height_a_m','Altura antena A (m)','number'],['height_b_m','Altura antena B (m)','number'],
    ['modulation','Modulação'],['signal_a_dbm','Sinal recebido A (dBm)','number'],['signal_b_dbm','Sinal recebido B (dBm)','number'],
    ['expected_capacity_mbps','Capacidade esperada (Mbps)','number']
  ]},
  {title:'Redundância, contrato e manutenção', fields:[
    ['redundancy','Tipo de redundância'],['protection_path','Rota / caminho de proteção'],['provider','Operadora / fornecedor'],
    ['contract_id','Contrato / pedido'],['installation_date','Data de ativação','date'],['review_date','Próxima revisão','date'],['support_contact','Contato de suporte']
  ]}
];
const selectOptions = {
  service_type:['FIBRA','RADIO','MISTO','ETHERNET'],
  status:['PLANEJADO','EM_IMPLANTACAO','ATIVO','DEGRADADO','MANUTENCAO','DESATIVADO'],
  priority:['BAIXA','NORMAL','ALTA','CRITICA'],
  connector_a:['SC/APC','SC/UPC','LC/UPC','LC/APC','E2000/APC','OUTRO'],
  connector_b:['SC/APC','SC/UPC','LC/UPC','LC/APC','E2000/APC','OUTRO'],
  polarization:['HORIZONTAL','VERTICAL','DUAL','NAO_APLICAVEL'],
  redundancy:['NENHUMA','ANEL','ROTA_ALTERNATIVA','EQUIPAMENTO_REDUNDANTE','DUPLA_ABORDAGEM']
};
const labels = Object.fromEntries(sections.flatMap(s=>s.fields.map(f=>[f[0],f[1]])));
function Field({field,value,onChange}) {
  const [key,label,type='text']=field;
  if(selectOptions[key]) return <label style={fieldStyle}>{label}<select value={value??''} onChange={e=>onChange(key,e.target.value)} style={inputStyle}>{selectOptions[key].map(v=><option key={v} value={v}>{v.replaceAll('_',' ')}</option>)}</select></label>;
  return <label style={fieldStyle}>{label}<input type={type} step={type==='number'?'any':undefined} value={value??''} onChange={e=>onChange(key,e.target.value)} style={inputStyle}/></label>;
}
const inputStyle={width:'100%',minWidth:0,boxSizing:'border-box',padding:'9px 10px',borderRadius:8,border:'1px solid var(--border-color, #cbd5e1)',background:'var(--input-bg, transparent)',color:'inherit',marginTop:5};
const fieldStyle={display:'block',fontSize:12,fontWeight:600,minWidth:0};
const buttonStyle={display:'inline-flex',alignItems:'center',gap:7,padding:'8px 11px',borderRadius:8,border:'1px solid var(--border-color, #cbd5e1)',background:'var(--card-bg, transparent)',color:'inherit',cursor:'pointer',fontWeight:600};
const cardStyle={border:'1px solid var(--border-color, rgba(128,128,128,.25))',borderRadius:12,padding:14,marginTop:12};

export default function BackboneDocumentation({docs=[],assets=[],onReload=()=>{}}) {
  const [form,setForm]=useState(blank),[title,setTitle]=useState(''),[docType,setDocType]=useState('BACKBONE');
  const [editingId,setEditingId]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('TODOS'),[expanded,setExpanded]=useState('');
  const records=useMemo(()=>docs.filter(d=>['PTP','BACKBONE'].includes(d.document_type)&&d.data?.kind!=='BACKBONE_ROUTE').filter(d=>{
    const hay=[d.title,d.document_type,d.data?.circuit_id,d.data?.origin,d.data?.destination,d.data?.status,d.data?.service_type].join(' ').toLowerCase();
    return hay.includes(query.toLowerCase())&&(filter==='TODOS'||d.data?.status===filter);
  }),[docs,query,filter]);
  const counts=useMemo(()=>({total:records.length,active:records.filter(x=>x.data?.status==='ATIVO').length,radio:records.filter(x=>x.data?.service_type==='RADIO').length,fiber:records.filter(x=>x.data?.service_type==='FIBRA').length}),[records]);
  const set=(key,value)=>setForm(old=>({...old,[key]:value}));
  function reset(){setForm(blank);setTitle('');setEditingId('');setError('');}
  function edit(doc){setForm({...blank,...(doc.data||{})});setTitle(doc.title||'');setDocType(doc.document_type);setEditingId(doc.id);setMessage('Registro carregado. Revise os campos e salve as alterações.');document.getElementById('backbone-doc-editor')?.scrollIntoView({behavior:'smooth',block:'start'});}
  function duplicate(doc){setForm({...blank,...(doc.data||{}),circuit_id:(doc.data?.circuit_id||'')+'-COPIA'});setTitle((doc.title||'Enlace')+' - Cópia');setDocType(doc.document_type);setEditingId('');setMessage('Cópia preparada como novo registro. Altere o código antes de salvar.');document.getElementById('backbone-doc-editor')?.scrollIntoView({behavior:'smooth',block:'start'});}
  async function save(){
    setError('');setMessage('');
    if(!title.trim())return setError('Informe o nome/título da documentação.');
    if(!form.origin.trim()||!form.destination.trim())return setError('Informe a origem e o destino do enlace.');
    if(form.origin.trim().toLowerCase()===form.destination.trim().toLowerCase())return setError('Origem e destino não podem ser iguais.');
    if(form.vlan && (!/^\d{1,4}$/.test(String(form.vlan))||Number(form.vlan)>4094))return setError('VLAN inválida. Informe um número entre 1 e 4094.');
    if(form.capacity_mbps && Number(form.capacity_mbps)<=0)return setError('A capacidade precisa ser maior que zero.');
    if(form.distance_km && Number(form.distance_km)<0)return setError('A distância não pode ser negativa.');
    setBusy(true);
    try{
      const payload={document_type:docType,title:title.trim(),data:{...form,network_type:'Backbone',schema_version:2}};
      const response=await fetch(API+'/api/v1/network/engineering/documents'+(editingId?'/'+editingId+'/manage':''),{method:editingId?'PUT':'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json();if(!response.ok)throw new Error(result.detail||'Não foi possível salvar a documentação.');
      if(!result.id)throw new Error('O servidor não confirmou a gravação.');
      setMessage(editingId?'Documentação atualizada com sucesso.':'Documentação cadastrada com sucesso.');
      reset();await onReload();
    }catch(e){setError(e.message||'Falha ao salvar documentação.');}finally{setBusy(false);}
  }
  async function remove(doc){
    if(!window.confirm('Excluir a documentação "'+doc.title+'"? Esta ação não pode ser desfeita.'))return;
    setBusy(true);setError('');setMessage('');
    try{const response=await fetch(API+'/api/v1/network/engineering/documents/'+doc.id+'/manage',{method:'DELETE'});const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao excluir.');
      setMessage('Documentação removida com sucesso.');if(editingId===doc.id)reset();await onReload();
    }catch(e){setError(e.message||'Falha ao remover documentação.');}finally{setBusy(false);}
  }
  function printRecord(doc){
    const rows=Object.entries(doc.data||{}).filter(([k,v])=>v!==''&&v!==null&&v!==undefined&&typeof v!=='object');
    const w=window.open('','_blank','width=900,height=700');if(!w){setError('Permita pop-ups para imprimir a ficha técnica.');return;}
    const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    w.document.write('<html><head><title>'+esc(doc.title)+'</title><style>body{font:14px Arial;margin:32px;color:#172033}h1{font-size:22px}h2{font-size:16px;margin-top:24px}table{width:100%;border-collapse:collapse}td{padding:8px;border:1px solid #ddd}td:first-child{font-weight:bold;width:35%;background:#f4f6f8}@media print{button{display:none}}</style></head><body><h1>'+esc(doc.title)+'</h1><p>Ficha técnica de backbone · '+esc(doc.document_type)+' · Atualizado em '+esc(new Date(doc.updated_at).toLocaleString('pt-BR'))+'</p><table>'+rows.map(([k,v])=>'<tr><td>'+esc(labels[k]||k.replaceAll('_',' '))+'</td><td>'+esc(v)+'</td></tr>').join('')+'</table><script>window.onload=()=>window.print()<\/script></body></html>');w.document.close();
  }
  return <section className="engineering-card fiber-tools" id="backbone-doc-editor" style={{scrollMarginTop:80}}>
    <h3><ClipboardList size={18}/> Engenharia PTP / FTTx — documentação profissional de backbone</h3>
    <p>Ficha técnica centralizada para enlaces de fibra, rádio PTP e circuitos Ethernet. Registre as duas pontas, interfaces, endereçamento, capacidade, meio físico, redundância e dados de operação.</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:8,margin:'12px 0'}}>
      {[['Registros',counts.total],['Ativos',counts.active],['Fibra',counts.fiber],['Rádio',counts.radio]].map(([k,v])=><div key={k} style={{...cardStyle,margin:0}}><small>{k}</small><div style={{fontSize:23,fontWeight:800}}>{v}</div></div>)}
    </div>
    {(error||message)&&<div role="status" style={{padding:10,borderRadius:8,margin:'10px 0',background:error?'rgba(220,38,38,.1)':'rgba(22,163,74,.1)',color:error?'#dc2626':'#16a34a'}}>{error||message}</div>}
    <div style={cardStyle}>
      <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap',alignItems:'center'}}><b>{editingId?'Editar ficha técnica':'Nova documentação de enlace'}</b><span style={{fontSize:12,opacity:.75}}>Campos são salvos no inventário técnico</span></div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12,marginTop:12}}>
        <label style={fieldStyle}>Título da documentação<input style={inputStyle} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Backbone POP A - POP B"/></label>
        <label style={fieldStyle}>Categoria<select style={inputStyle} value={docType} onChange={e=>setDocType(e.target.value)}><option value="BACKBONE">Circuito / backbone</option><option value="PTP">Enlace ponto a ponto</option></select></label>
      </div>
      {sections.map(section=><details key={section.title} open={['Identificação e operação','Equipamentos e interfaces'].includes(section.title)} style={{...cardStyle,marginTop:10}}>
        <summary style={{cursor:'pointer',fontWeight:750,padding:3}}>{section.title}</summary>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(205px,1fr))',gap:12,marginTop:14}}>
          {section.fields.map(field=><Field key={field[0]} field={field} value={form[field[0]]} onChange={set}/>)}
        </div>
      </details>)}
      <div style={{...cardStyle,marginTop:10}}>
        <b>Notas de engenharia</b>
        <label style={{...fieldStyle,marginTop:10}}>Topologia / caminho físico<textarea rows="3" value={form.topology_notes} onChange={e=>set('topology_notes',e.target.value)} style={inputStyle} placeholder="Descreva POPs intermediários, DIO, fibras, caixas, rota e pontos de passagem."/></label>
        <label style={{...fieldStyle,marginTop:10}}>Observações operacionais<textarea rows="3" value={form.operational_notes} onChange={e=>set('operational_notes',e.target.value)} style={inputStyle} placeholder="Janela de manutenção, contatos, particularidades e testes realizados."/></label>
        <label style={{...fieldStyle,marginTop:10}}>Histórico de alterações<textarea rows="2" value={form.change_history} onChange={e=>set('change_history',e.target.value)} style={inputStyle} placeholder="Data, responsável, mudança e motivo."/></label>
        <label style={{...fieldStyle,marginTop:10}}>Anexos / referências<textarea rows="2" value={form.attachments_notes} onChange={e=>set('attachments_notes',e.target.value)} style={inputStyle} placeholder="Nome de arquivo, link de projeto, OTDR, fotos, contrato (não armazene senhas)."/></label>
      </div>
      <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:14}}>
        <button style={{...buttonStyle,background:'var(--accent, #2563eb)',color:'#fff'}} type="button" disabled={busy} onClick={save}><Save size={15}/>{busy?'Salvando...':editingId?'Atualizar documentação':'Salvar documentação'}</button>
        {editingId&&<button style={buttonStyle} type="button" onClick={reset}><X size={15}/>Cancelar</button>}
      </div>
    </div>
    <div style={cardStyle}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'}}><b>Biblioteca de documentação de backbone</b><span style={{fontSize:12,opacity:.7}}>{records.length} registros</span></div>
      <div style={{display:'grid',gridTemplateColumns:'minmax(180px,1fr) 190px',gap:8,marginTop:12}}>
        <label style={fieldStyle}><span style={{display:'flex',alignItems:'center',gap:5}}><Search size={13}/>Pesquisar</span><input style={inputStyle} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Circuito, POP, IP, equipamento..."/></label>
        <label style={fieldStyle}>Status<select style={inputStyle} value={filter} onChange={e=>setFilter(e.target.value)}><option value="TODOS">Todos</option>{selectOptions.status.map(v=><option key={v}>{v}</option>)}</select></label>
      </div>
      <div style={{display:'grid',gap:8,marginTop:12}}>
        {records.map(doc=><article key={doc.id} style={{border:'1px solid var(--border-color, rgba(128,128,128,.25))',borderRadius:10,padding:12}}>
          <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}>
            <div style={{minWidth:180,flex:'1 1 220px'}}><b>{doc.title}</b><div style={{fontSize:12,opacity:.75,marginTop:4}}>{doc.data?.circuit_id||'Sem código'} · {doc.data?.origin||'Origem —'} → {doc.data?.destination||'Destino —'}</div><div style={{fontSize:12,marginTop:4}}>{doc.data?.service_type||'Meio não informado'} · {doc.data?.capacity_mbps?doc.data.capacity_mbps+' Mbps':'Capacidade —'} · {doc.data?.status||'Status —'}</div></div>
            <div style={{display:'flex',gap:6,flexWrap:'wrap',alignItems:'center'}}>
              <button style={buttonStyle} type="button" onClick={()=>setExpanded(expanded===doc.id?'':doc.id)}>Detalhes</button>
              <button style={buttonStyle} type="button" onClick={()=>edit(doc)}><Pencil size={14}/>Editar</button>
              <button style={buttonStyle} type="button" onClick={()=>duplicate(doc)}><Copy size={14}/>Duplicar</button>
              <button style={buttonStyle} type="button" onClick={()=>printRecord(doc)}><Printer size={14}/>Imprimir</button>
              <button style={buttonStyle} type="button" disabled={busy} onClick={()=>remove(doc)}><Trash2 size={14}/>Remover</button>
            </div>
          </div>
          {expanded===doc.id&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:8,marginTop:12,paddingTop:10,borderTop:'1px solid var(--border-color, #ddd)'}}>
            {Object.entries(doc.data||{}).filter(([k,v])=>v!==''&&v!==null&&v!==undefined&&typeof v!=='object').map(([k,v])=><div key={k} style={{fontSize:12}}><b>{labels[k]||k.replaceAll('_',' ')}:</b> {String(v)}</div>)}
          </div>}
        </article>)}
        {!records.length&&<p style={{opacity:.7}}>Nenhuma documentação encontrada. Cadastre o primeiro circuito ou enlace acima.</p>}
      </div>
    </div>
  </section>;
}
