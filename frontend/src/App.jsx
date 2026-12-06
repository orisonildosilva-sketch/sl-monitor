import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Cable, Server, ShieldCheck, AlertTriangle, RadioTower, RefreshCw, Wifi, Search, ChevronDown, Router, Network, Clock3 } from 'lucide-react';

const API = (import.meta.env.VITE_API_URL || 'https://sl-monitor-development.up.railway.app').replace(/\/$/, '');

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

export default function App() {
  const [summary, setSummary] = useState(null);
  const [zabbix, setZabbix] = useState(null);
  const [hosts, setHosts] = useState([]);
  const [updated, setUpdated] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [activePage, setActivePage] = useState('overview');
  const [moduleItems, setModuleItems] = useState([]);
  const [moduleError, setModuleError] = useState('');
  const [moduleLoading, setModuleLoading] = useState(false);\n  const [importFile, setImportFile] = useState(null);\n  const [fiberCount, setFiberCount] = useState('24');\n  const [importing, setImporting] = useState(false);\n  const [importResult, setImportResult] = useState(null);\n  const [importError, setImportError] = useState('');

  async function refresh() {
    setLoading(true);
    try {
      const responses = await Promise.all([
        fetch(API + '/api/v1/dashboard/summary'),
        fetch(API + '/api/v1/integrations/zabbix/status'),
        fetch(API + '/api/v1/integrations/zabbix/hosts')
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
    setModuleItems([]);
    setModuleError('');
    const endpoints = { sites: '/api/v1/network/sites', devices: '/api/v1/network/devices', links: '/api/v1/network/links', integrations: '/api/v1/integrations/zabbix/status' };
    if (!endpoints[page]) return;
    setModuleLoading(true);
    try {
      const response = await fetch(API + endpoints[page]);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || 'Não foi possível carregar este módulo.');
      setModuleItems(page === 'integrations' ? [payload] : (payload.items || []));
    } catch (err) { setModuleError(err.message || 'Falha ao carregar módulo.'); }
    finally { setModuleLoading(false); }
  }

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => window.clearInterval(timer);
  }, []);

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

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Activity size={24}/></div><div><b>SEM LIMITE</b><span>TELECOM</span></div></div>
      <div className="nav-label">OPERAÇÃO</div>
      <button type="button" className={'nav ' + (activePage === 'overview' ? 'active' : '')} onClick={() => openPage('overview')}><Activity size={18}/> Visão geral</button><button type="button" className={'nav ' + (activePage === 'sites' || activePage === 'devices' ? 'active' : '')} onClick={() => openPage('sites')}><RadioTower size={18}/> POPs e equipamentos</button><button type="button" className={'nav ' + (activePage === 'links' ? 'active' : '')} onClick={() => openPage('links')}><Cable size={18}/> Fibras e enlaces</button><button type="button" className={'nav ' + (activePage === 'import' ? 'active' : '')} onClick={() => openPage('import')}><Network size={18}/> Importar KML / KMZ</button><button type="button" className={'nav ' + (activePage === 'events' ? 'active' : '')} onClick={() => openPage('events')}><AlertTriangle size={18}/> Alarmes e eventos</button><button type="button" className={'nav ' + (activePage === 'integrations' ? 'active' : '')} onClick={() => openPage('integrations')}><Server size={18}/> Integrações</button>
      <div className="sidebar-bottom"><ShieldCheck size={17}/><span>Ambiente de desenvolvimento<br/><small>Conector local • Zabbix</small></span></div>
    </aside>
    <main className="main">
      <header><div><div className="eyebrow">CENTRAL DE OPERAÇÕES</div><h1>Monitoramento da rede</h1><p>Inventário de equipamentos recebido do Zabbix da Sem Limite Telecom.</p></div><div className="header-actions"><a className="refresh" href={API + '/api/v1/network/export/google-earth.kmz'}>Exportar KMZ Google Earth</a><button className="refresh" onClick={refresh} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : ''}/> Atualizar agora</button></div></header>
      <div className="status-strip"><span className={'status-dot ' + (connected ? 'online' : 'offline')}></span><b>{connected ? 'Conector recebendo dados' : 'Aguardando conector'}</b><span className="muted">{summary?.notice || zabbix?.message || 'Consultando API do SL Monitor.'}</span><span className="spacer"/><span className="version">ZABBIX {summary?.source_version || zabbix?.expected_version || '—'}</span></div>
      {error && <div className="error-banner"><AlertTriangle size={17}/>{error}</div>}
      {activePage === 'import' ? <section className="panel module-view"><div className="panel-head"><div><h2>Importar mapa do Google Earth</h2><p>Envie um arquivo KML ou KMZ para carregar POPs e traçados de fibra no inventário.</p></div></div><div className="import-tool"><label className="import-field">Arquivo KML ou KMZ<input type="file" accept=".kml,.kmz,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz" onChange={e => {setImportFile(e.target.files?.[0] || null);setImportResult(null);setImportError('');}}/></label><label className="import-field">Fibras por cabo importado<select value={fiberCount} onChange={e => setFiberCount(e.target.value)}>{[12,24,36,48,60,72].map(n => <option key={n} value={n}>{n} fibras</option>)}</select></label><button className="refresh import-button" type="button" disabled={!importFile || importing} onClick={async () => {setImporting(true);setImportError('');setImportResult(null);try{const body=new FormData();body.append('file',importFile);const response=await fetch(API + '/api/v1/network/import/google-earth?fiber_count=' + fiberCount,{method:'POST',body});const payload=await response.json();if(!response.ok)throw new Error(payload.detail || 'Falha na importação.');setImportResult(payload);}catch(err){setImportError(err.message || 'Falha na importação.');}finally{setImporting(false);}}}>{importing ? 'Importando...' : 'Importar para o inventário'}</button></div>{importError && <div className="error-banner"><AlertTriangle size={16}/>{importError}</div>}{importResult && <div className="import-result"><h3>Importação concluída</h3><div className="import-stats"><span><b>{importResult.pontos_importados}</b> POPs importados</span><span><b>{importResult.linhas_importadas}</b> traçados importados</span><span><b>{importResult.elementos_ignorados}</b> elementos ignorados</span></div><p>{importResult.aviso}</p></div>}<p className="module-message">Os pontos viram POPs. As linhas viram cabos com status Planejado e a quantidade de fibras selecionada. A importação não cria enlaces lógicos entre POPs automaticamente.</p></section> : activePage !== 'overview' ? <section className="panel module-view">
        <div className="panel-head"><div><h2>{({sites:'POPs e equipamentos',devices:'Equipamentos',links:'Fibras e enlaces',import:'Importar KML / KMZ',events:'Alarmes e eventos',integrations:'Integrações'})[activePage]}</h2><p>{({sites:'Cadastro e consulta dos pontos de presença da rede.',import:'Importação geográfica de arquivos do Google Earth.',devices:'Inventário de switches, roteadores, OLTs e demais equipamentos.',links:'Consulta dos enlaces cadastrados entre POPs.',events:'Central de alarmes e ocorrências da rede.',integrations:'Estado da comunicação com o Zabbix e o conector local.'})[activePage]}</p></div><button className="refresh" type="button" onClick={() => openPage(activePage)} disabled={moduleLoading}><RefreshCw size={15} className={moduleLoading ? 'spin' : ''}/> Recarregar</button></div>
        {moduleLoading && <p className="module-message">Carregando informações...</p>}
        {moduleError && <div className="error-banner"><AlertTriangle size={16}/>{moduleError}</div>}
        {!moduleLoading && !moduleError && activePage === 'events' && <p className="module-message">O módulo de eventos ainda está em desenvolvimento. A tela já está acessível; a próxima etapa é integrar alarmes e histórico.</p>}
        {!moduleLoading && !moduleError && activePage === 'integrations' && <div className="module-list"><div className="module-row"><b>Integração Zabbix</b><span>{moduleItems[0]?.connected ? 'Conectado' : 'Aguardando / indisponível'}</span></div><div className="module-row"><b>Modo de operação</b><span>{moduleItems[0]?.mode || '—'}</span></div><div className="module-row"><b>Versão</b><span>{moduleItems[0]?.version || moduleItems[0]?.expected_version || '—'}</span></div><div className="module-row"><b>Mensagem</b><span>{moduleItems[0]?.message || 'Status recebido da API.'}</span></div></div>}
        {!moduleLoading && !moduleError && (activePage === 'sites' || activePage === 'devices' || activePage === 'links') && <div className="module-list">{moduleItems.length ? moduleItems.map((item,index) => <div className="module-row" key={item.id || item.code || item.hostname || index}><b>{item.name || item.display_name || item.hostname || item.code || 'Registro'}</b><span>{item.site_name || item.site_a && item.site_b && (item.site_a + ' → ' + item.site_b) || item.site_type || item.device_type || item.operational_status || 'Cadastrado'}</span></div>) : <p className="module-message">Nenhum registro cadastrado neste módulo.</p>}</div>}
      </section> : <>
      <section className="metrics">
        <Metric icon={Server} label="Equipamentos" value={hosts.length || summary?.hosts_total || 0} detail="Hosts recebidos do Zabbix"/>
        <Metric icon={Wifi} label="Monitoramento habilitado" value={enabled} detail="Status cadastral ativo no Zabbix"/>
        <Metric icon={Router} label="Monitoramento desabilitado" value={disabled} detail="Hosts desativados no Zabbix"/>
        <Metric icon={AlertTriangle} label="Alarmes ativos" value="—" detail="Módulo de eventos ainda não integrado"/>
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
          {!filteredHosts.length && <tr><td colSpan="6" className="empty-state">{hosts.length ? 'Nenhum equipamento corresponde à pesquisa.' : 'Aguardando dados do conector local...'}</td></tr>}</tbody>
        </table></div>
        <div className="table-foot"><span>Exibindo {filteredHosts.length} equipamentos</span><span>Fonte: Zabbix {summary?.source_version || '4.4.10'} via conector local</span></div>
      </section>
      <section className="lower">
        <div className="panel info"><h2>Estado da integração</h2><p>O conector instalado na rede interna consulta o Zabbix e envia os dados para esta API.</p><div className="info-row"><span>Conexão do conector</span><b className={connected ? 'good' : 'warn'}>{connected ? 'Recebendo dados' : 'Aguardando'}</b></div><div className="info-row"><span>Versão do Zabbix</span><b>{summary?.source_version || '—'}</b></div><div className="info-row"><span>Última atualização da tela</span><b>{updated ? updated.toLocaleTimeString('pt-BR') : '—'}</b></div><div className="info-row"><span>Próxima consulta</span><b>Em até 60 segundos</b></div></div>
        <div className="panel info"><h2>Recursos em desenvolvimento</h2><ul className="steps"><li><span>1</span> Inventário de equipamentos conectado</li><li><span>2</span> Pesquisa e filtros do inventário</li><li><span>3</span> Mapa de POPs e enlaces de fibra</li><li><span>4</span> Alarmes, histórico e gráficos de tráfego</li></ul></div>
      </section>
      </>}
      <footer><Clock3 size={13}/> SL MONITOR <span>•</span> SEM LIMITE TELECOM <span>•</span> {summary?.environment?.toUpperCase() || 'DESENVOLVIMENTO'} <span className="spacer"/> Inventário sincronizado pelo conector local</footer>
    </main>
  </div>;
}
