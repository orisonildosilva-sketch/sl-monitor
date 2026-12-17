import React,{useMemo,useState} from 'react';
import {Search,RadioTower,Info} from 'lucide-react';

const catalog=[
 {vendor:'CAMBIUM',model:'ePMP 4500',family:'ePMP 4000 / 4500',band:'5 GHz',role:'Access Point',mimo:'8×8 MU-MIMO',wifi:'802.11ax',channel:'Até 80 MHz',sync:'GPS / Cambium Sync',capacity:'Até 4 Gbps agregados (fabricante)',notes:'Confirmar variante exata e domínio regulatório antes do projeto.'},
 {vendor:'CAMBIUM',model:'ePMP 4500C',family:'ePMP 4000 / 4500',band:'5 GHz',role:'Access Point',mimo:'8×8 MU-MIMO',wifi:'802.11ax',channel:'Até 80 MHz',sync:'GPS / Cambium Sync',capacity:'Até 4 Gbps agregados (fabricante)',notes:'Perfil de referência da família; validar ficha técnica da revisão adquirida.'},
 {vendor:'CAMBIUM',model:'ePMP 4500L',family:'ePMP 4000 / 4500',band:'5 GHz',role:'Access Point',mimo:'2×2',wifi:'802.11ax',channel:'Conforme variante',sync:'Cambium Sync (conforme modelo)',capacity:'Não padronizada neste cadastro',notes:'Não herda as especificações 8×8 dos modelos 4500/4500C.'},
 {vendor:'CAMBIUM',model:'ePMP 4600',family:'ePMP 4600',band:'6 GHz',role:'Access Point',mimo:'4×4 MU-MIMO',wifi:'802.11ax',channel:'Até 160 MHz',sync:'GPS / Cambium Sync',capacity:'Até 4 Gbps agregados (fabricante)',notes:'Verificar homologação Anatel, faixa autorizada e versão regional.'},
 {vendor:'MIMOSA',model:'A6',family:'A-Series',band:'5 / 6 GHz (conforme versão/região)',role:'Access Point PTMP',mimo:'8×8 MU-MIMO',wifi:'Wi-Fi 6E / 802.11ax',channel:'Até 160 MHz',sync:'Conforme implementação',capacity:'Até aprox. 4,5 Gbps agregados (fabricante)',notes:'Confirmar banda, homologação e disponibilidade da variante no Brasil.'},
 {vendor:'MIMOSA',model:'C6x',family:'C-Series',band:'6 GHz (conforme versão/região)',role:'Cliente / PTP',mimo:'Conforme rádio e modo',wifi:'Wi-Fi 6E / 802.11ax',channel:'Conforme configuração',sync:'Conforme implementação',capacity:'Até 1,75 Gbps PTMP / 2 Gbps PTP (fabricante)',notes:'Capacidade depende do modo, canal, condições RF e equipamento pareado.'},
 {vendor:'UBIQUITI',model:'airMAX M',family:'airMAX M',band:'Conforme modelo e variante',role:'AP / Station / PTP conforme modelo',mimo:'A validar por modelo',wifi:'Protocolo airMAX; geração/modelo a confirmar',channel:'Conforme modelo e região',sync:'A validar por modelo',capacity:'Não padronizada por família',notes:'Família legada. Cadastrar modelo exato e firmware; confirmar datasheet, disponibilidade de suporte e homologação antes de habilitar coleta.'},
 {vendor:'UBIQUITI',model:'airMAX AC',family:'airMAX AC',band:'Conforme modelo e variante',role:'AP / Station / PTP conforme modelo',mimo:'A validar por modelo',wifi:'airMAX ac; não assumir Wi-Fi convencional',channel:'Conforme modelo e região',sync:'A validar por modelo',capacity:'Não padronizada por família',notes:'Família airMAX AC. Recursos, métricas e interface de gerenciamento dependem do modelo e firmware.'},
 {vendor:'UBIQUITI',model:'airFiber',family:'airFiber',band:'Conforme modelo e variante',role:'Enlaces PTP',mimo:'A validar por modelo',wifi:'Plataforma airFiber',channel:'Conforme modelo e região',sync:'A validar por modelo',capacity:'Não padronizada por família',notes:'Família de enlaces ponto a ponto. Não presumir que compartilhe os mesmos comandos/API do airOS.'},
 {vendor:'UBIQUITI',model:'LTU',family:'LTU',band:'Conforme modelo e variante',role:'AP / Station / PTP conforme modelo',mimo:'A validar por modelo',wifi:'LTU proprietário',channel:'Conforme modelo e região',sync:'A validar por modelo',capacity:'Não padronizada por família',notes:'Plataforma LTU. Validar compatibilidade entre AP e estação, modelo e firmware.'},
 {vendor:'UBIQUITI',model:'Wave',family:'Wave',band:'Conforme modelo e variante',role:'Enlaces PTP / PTMP conforme modelo',mimo:'A validar por modelo',wifi:'Plataforma Wave',channel:'Conforme modelo e região',sync:'A validar por modelo',capacity:'Não padronizada por família',notes:'Família Wave. Confirmar bandas, domínio regulatório, pareamento e interface de gestão por modelo.'}
];
const fields=[['Banda','band'],['Aplicação','role'],['MIMO','mimo'],['Padrão','wifi'],['Canal','channel'],['Sincronismo','sync'],['Capacidade anunciada','capacity']];
export default function RadioCatalog(){
 const [query,setQuery]=useState(''),[vendor,setVendor]=useState('TODOS');
 const items=useMemo(()=>catalog.filter(x=>(vendor==='TODOS'||x.vendor===vendor)&&[x.vendor,x.model,x.family,x.band,x.role].join(' ').toLowerCase().includes(query.toLowerCase())),[query,vendor]);
 return <section style={{display:'grid',gap:14,marginTop:16}}>
  <div><h3 style={{margin:'0 0 6px'}}>Catálogo técnico — rádios wireless</h3><p className="module-message">Perfis de referência para planejamento e inventário. Valores anunciados pelo fabricante não representam throughput garantido nem medição do enlace.</p></div>
  <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
   <label style={{display:'flex',alignItems:'center',gap:8,flex:'1 1 240px'}}><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar fabricante, modelo ou aplicação" style={{width:'100%',padding:10,border:'1px solid var(--border-color,#ccd6e0)',borderRadius:8}}/></label>
   <select value={vendor} onChange={e=>setVendor(e.target.value)} style={{padding:10,border:'1px solid var(--border-color,#ccd6e0)',borderRadius:8}}><option value="TODOS">Todos os fabricantes</option><option value="CAMBIUM">Cambium</option><option value="MIMOSA">Mimosa</option><option value="UBIQUITI">Ubiquiti</option></select>
  </div>
  <div className="module-list">{items.map(item=><article key={item.vendor+item.model} className="module-row" style={{display:'block',padding:14}}>
   <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}><div><small style={{opacity:.7,fontWeight:700}}>{item.vendor} • {item.family}</small><h4 style={{margin:'4px 0 10px',fontSize:17}}><RadioTower size={17} style={{verticalAlign:'-3px',marginRight:7}}/>{item.model}</h4></div><span className="tag">{item.role}</span></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:10}}>{fields.map(([label,key])=><div key={key}><small style={{display:'block',opacity:.65}}>{label}</small><b style={{fontSize:13}}>{item[key]}</b></div>)}</div>
   <p className="module-message" style={{display:'flex',gap:7,marginBottom:0}}><Info size={15} style={{flexShrink:0}}/>{item.notes}</p>
  </article>)}{!items.length&&<p className="module-message">Nenhum modelo encontrado.</p>}</div>
  <p className="module-message">Atenção: confirmar sempre datasheet, variante, firmware, homologação Anatel, disponibilidade de espectro e regras locais antes de instalar. O catálogo não consulta rádios nem gera telemetria.</p>
 </section>;
}
