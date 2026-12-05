import React, { useEffect, useState } from 'react';
import { Activity, Cable, Server, ShieldCheck, AlertTriangle, RadioTower, RefreshCw, Wifi } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function Metric({ icon: Icon, label, value, detail }) {
  return <article className="metric"><div className="metric-icon"><Icon size={20}/></div><div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div></article>;
}

export default function App() {
  const [summary, setSummary] = useState(null);
  const [zabbix, setZabbix] = useState(null);
  const [updated, setUpdated] = useState(null);
  const [loading, setLoading] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      const [a, b] = await Promise.all([
        fetch(API + '/api/v1/dashboard/summary').then(r => r.ok ? r.json() : Promise.reject()),
        fetch(API + '/api/v1/integrations/zabbix/status').then(r => r.ok ? r.json() : Promise.reject()),
      ]);
      setSummary(a); setZabbix(b); setUpdated(new Date());
    } catch {
      setSummary(null); setZabbix(null);
    } finally { setLoading(false); }
  }
  useEffect(() => { refresh(); }, []);

  const connected = zabbix?.connected === true;
  return <div className="shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark"><Activity size={24}/></div><div><b>SEM LIMITE</b><span>TELECOM</span></div></div>
      <div className="nav-label">OPERAÇÃO</div><a className="nav active"><Activity size={18}/> Visão geral</a><a className="nav"><RadioTower size={18}/> POPs e equipamentos</a><a className="nav"><Cable size={18}/> Fibras e enlaces</a><a className="nav"><AlertTriangle size={18}/> Alarmes e eventos</a><a className="nav"><Server size={18}/> Integrações</a>
      <div className="sidebar-bottom"><ShieldCheck size={17}/><span>Ambiente seguro<br/><small>Acesso operacional</small></span></div>
    </aside>
    <main className="main"><header><div><div className="eyebrow">CENTRAL DE OPERAÇÕES</div><h1>Visão geral da rede</h1><p>Acompanhe a infraestrutura de backbone e fibra óptica.</p></div><button className="refresh" onClick={refresh} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : ''}/> Atualizar</button></header>
      <div className="status-strip"><span className={'status-dot ' + (connected ? 'online' : 'offline')}></span><b>{connected ? 'Zabbix conectado' : 'Zabbix não conectado'}</b><span className="muted">{zabbix?.message || 'Não foi possível consultar a API do SL Monitor.'}</span><span className="spacer"/><span className="version">ZABBIX {zabbix?.expected_version || '4.4.10'}</span></div>
      <section className="metrics"><Metric icon={Server} label="Equipamentos" value={summary?.hosts_total ?? '—'} detail="Hosts cadastrados"/><Metric icon={Wifi} label="Disponíveis" value={summary?.hosts_available ?? '—'} detail="Aguardando integração"/><Metric icon={Cable} label="Enlaces" value={summary?.links_total ?? '—'} detail="Inventário de fibras"/><Metric icon={AlertTriangle} label="Alarmes ativos" value={summary?.active_alerts ?? '—'} detail="Eventos monitorados"/></section>
      <section className="panel"><div className="panel-head"><div><h2>Mapa de infraestrutura</h2><p>Topologia de POPs, enlaces e fibras ópticas</p></div><span className="tag">EM PREPARAÇÃO</span></div><div className="map-placeholder"><div className="map-grid"></div><div className="map-message"><div className="map-icon"><RadioTower size={26}/></div><b>Mapa da rede será exibido aqui</b><span>Cadastre os POPs, equipamentos e enlaces para montar a topologia.</span></div></div><div className="legend"><span><i className="green"/> Normal</span><span><i className="red"/> Queda</span><span><i className="yellow"/> Instável</span><span><i className="gray"/> Sem leitura</span></div></section>
      <section className="lower"><div className="panel info"><h2>Integração Zabbix</h2><p>Conexão planejada com o Zabbix 4.4.10 pela rede privada ou VPN, com permissões somente de leitura.</p><div className="info-row"><span>Estado da integração</span><b className={connected ? 'good' : 'warn'}>{connected ? 'Conectado' : 'Pendente'}</b></div><div className="info-row"><span>Modo de acesso</span><b>Somente leitura</b></div><div className="info-row"><span>Última atualização</span><b>{updated ? updated.toLocaleTimeString('pt-BR') : '—'}</b></div></div><div className="panel info"><h2>Próximas etapas</h2><ul className="steps"><li><span>1</span> Estruturar cadastro de POPs e equipamentos</li><li><span>2</span> Criar inventário de fibras e enlaces</li><li><span>3</span> Instalar conector seguro na rede interna</li><li><span>4</span> Ativar leitura de dados do Zabbix</li></ul></div></section>
      <footer>SL MONITOR <span>•</span> SEM LIMITE TELECOM <span>•</span> {summary?.environment?.toUpperCase() || 'DESENVOLVIMENTO'} <span className="spacer"/> Dados reais ainda não conectados</footer>
    </main>
  </div>;
}
