import { apiFetch } from './api.js';
import React, { useEffect, useRef, useState } from 'react';
import BackboneDocumentation from './BackboneDocumentation.jsx';
import { loadGoogleMaps } from './googleMapsLoader.js';
import { getMapSettings, applyGoogleBaseMap, MAP_PROVIDERS } from './mapProviders.js';
import { AlertTriangle, Cable, Download, MapPin, Save, Upload, ClipboardList, Menu, X, MousePointer2, Route, Box, Warehouse, Server, Network, Search, Check, Boxes, ChevronDown, Pencil } from 'lucide-react';

const API = (import.meta.env.VITE_API_URL || 'https://sl-monitor-development.up.railway.app').replace(/\/$/, '');
const KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
const TYPES = [
  ['FIBER_CABLE','Cabo de backbone','line'],['PTP_LINK','Enlace PTP / backbone','line'],
  ['POP','POP / datacenter','point'],['MPLS_DEVICE','Equipamento MPLS','point'],['DIO','DIO','point'],
  ['CEO','Caixa de emenda','point'],['SUB','Caixa subterrânea','point'],['OTHER','Outro elemento de backbone','point']
];
const emptyTech = {fiber_count:'24',cable_type:'ASU/ADSS',origin:'',destination:'',olt:'',pon_port:'',splitter_ratio:'1:8',cto_capacity:'16',cto_used:'0',fiber_number:'',attenuation_db:'',radio_brand:'',radio_model:'',frequency_ghz:'',channel_mhz:'',polarization:'',tx_power_dbm:'',antenna_gain_dbi:'',height_m:'',distance_km:'',capacity_mbps:'',ip_a:'',ip_b:'',vlan:'',notes:''};

export default function NetworkEngineering({ onBack, onOpenRacks }) {
  const mapSettings=getMapSettings();
  const googleKey=mapSettings.keys.google||KEY;
  // Ajustes de renderização restritos ao Firefox; os demais navegadores mantêm o comportamento atual.
  const isFirefox = typeof navigator !== 'undefined' && /firefox/i.test(navigator.userAgent);
  const mapRef=useRef(null), map=useRef(null), manager=useRef(null), overlays=useRef([]), referenceOverlays=useRef([]), renderFrame=useRef(null), pendingOverlays=useRef([]), drawListener=useRef(null), drawFinishListener=useRef(null), drawPath=useRef([]), previewLine=useRef(null), pointPreview=useRef(null);
  const mapWheelCleanup=useRef(null), mapViewportCleanup=useRef(null), renderVersion=useRef(0), mapInteractionActive=useRef(false);
  const [ready,setReady]=useState(false), [error,setError]=useState(''), [message,setMessage]=useState(''), [mapNotice,setMapNotice]=useState('');
  const [menuSection,setMenuSection]=useState('Elementos'),[mapMode,setMapMode]=useState('visualizar'),[toolPanel,setToolPanel]=useState('');
  const [selectedEdit,setSelectedEdit]=useState(null);
  const [editingAsset,setEditingAsset]=useState(null);
  const [assetEditForm,setAssetEditForm]=useState({code:'',name:'',fiber_count:24,element_subtype:'',notes:'',address:''});
  const [assetSaveFeedback,setAssetSaveFeedback]=useState({type:'',text:''});
  const selectedLineRef=useRef(null), originalEditPathRef=useRef(null);
  const [mobileMenuOpen,setMobileMenuOpen]=useState(false);
  const [assets,setAssets]=useState([]), [docs,setDocs]=useState([]);
  const [referenceLines,setReferenceLines]=useState([]), [showReferenceLines,setShowReferenceLines]=useState(true);
  const [fiberCables,setFiberCables]=useState([]), [spliceBoxes,setSpliceBoxes]=useState([]), [fusions,setFusions]=useState([]), [ceoPlans,setCeoPlans]=useState([]);
  const [dioRecords,setDioRecords]=useState([]);
  const [dioForm,setDioForm]=useState({code:'',name:'',site:'',rack:'',position:'',port_count:24,connector:'SC/APC',notes:''});
  const [selectedDioId,setSelectedDioId]=useState('');
  const [dioPortForm,setDioPortForm]=useState({number:1,connection_id:'',manual_id:false,fiber_id:'',switch_id:'',switch_port_id:'',switch_port_manual:''});
  const [dioSwitchPorts,setDioSwitchPorts]=useState([]);
  const [selectedCeoId,setSelectedCeoId]=useState('');
  const [ceoConfigOverlay,setCeoConfigOverlay]=useState(false);
  const [ceoMapSummaryOpen,setCeoMapSummaryOpen]=useState(false);
  const ceoConfigOverlayRef=useRef(false);
  const [ceoPlan,setCeoPlan]=useState({fiber_count:12,tray_count:1,notes:'',branches:[],fibers:Array.from({length:12},(_,i)=>({number:i+1,status:'UNKNOWN'}))});
  const [editingCeoBranchId,setEditingCeoBranchId]=useState('');
  const [fiberTab,setFiberTab]=useState('topologia');
  const [topologyConnections,setTopologyConnections]=useState([]);
  const [traceFrom,setTraceFrom]=useState('');
  const [traceTo,setTraceTo]=useState('');
  const [tracedRoute,setTracedRoute]=useState(null);
  const [tracingRoute,setTracingRoute]=useState(false);
  const [topologyForm,setTopologyForm]=useState({code:'',name:'',connection_type:'FIBER',from_asset_id:'',from_port:'',from_fiber:'',to_asset_id:'',to_port:'',to_fiber:'',cable_asset_id:'',fiber_cable_id:'',validation_status:'PENDING',notes:''});
  const [opticalLinks,setOpticalLinks]=useState([]), [fiberMonitorStatuses,setFiberMonitorStatuses]=useState([]), [fiberAlerts,setFiberAlerts]=useState([]);
  // O mapa só precisa ser redesenhado quando o estado operacional muda, não a cada nova leitura de RX/TX.
  const fiberMapStatusKey=JSON.stringify(fiberMonitorStatuses.map(item=>[item.asset_id,item.status]));
  const [monitorForm,setMonitorForm]=useState({link_id:'',asset_id:'',rx_itemid_a:'',rx_itemid_b:'',tx_itemid_a:'',tx_itemid_b:'',temperature_itemid_a:'',temperature_itemid_b:'',voltage_itemid_a:'',voltage_itemid_b:'',bias_current_itemid_a:'',bias_current_itemid_b:'',degraded_threshold_a:'',critical_threshold_a:'',degraded_threshold_b:'',critical_threshold_b:''});
  const [opticalTelemetry,setOpticalTelemetry]=useState({items:[],connected:false,notice:''});
  const [opticalSearch,setOpticalSearch]=useState('');
  const [showOpticalForm,setShowOpticalForm]=useState(false);
  const [zabbixHosts,setZabbixHosts]=useState([]),[zabbixHostSearch,setZabbixHostSearch]=useState('');
  const [opticalSites,setOpticalSites]=useState([]);
  const [opticalDevices,setOpticalDevices]=useState([]);
  const [opticalPortsA,setOpticalPortsA]=useState([]);
  const [opticalPortsB,setOpticalPortsB]=useState([]);
  const [opticalForm,setOpticalForm]=useState({code:'',name:'',site_a_id:'',site_b_id:'',device_a_id:'',port_a_id:'',device_b_id:'',port_b_id:'',capacity_mbps:10000,fiber_number:'',fiber_color:'',module_type_a:'SFP+',module_type_b:'SFP+',module_speed_a:'10G',module_speed_b:'10G',module_vendor_a:'',module_vendor_b:'',wavelength_nm_a:1310,wavelength_nm_b:1310,operational_status:'PLANNED',notes:''});

  const [cableForm,setCableForm]=useState({code:'',name:'',cable_type:'ASU/ADSS',fiber_count:24,origin:'',destination:'',status:'INSTALLED',length_m:'',notes:''});
  const [boxForm,setBoxForm]=useState({code:'',name:'',box_type:'CEO',capacity:24,location_description:'',notes:''});
  const [fusionForm,setFusionForm]=useState({box_id:'',cable_a_id:'',fiber_a:1,cable_b_id:'',fiber_b:1,attenuation_db:'',notes:''});
  const [splitterForm,setSplitterForm]=useState({code:'',name:'',ratio:'1:8',input_description:'',output_count:8,notes:''});
  const [visibleLayers,setVisibleLayers]=useState({POP:true,MPLS_DEVICE:true,DIO:true,CEO:true,SUB:true,FIBER_CABLE:true,PTP_LINK:true,RADIO:false,OTHER:true});
  const [projectSearch,setProjectSearch]=useState(''), [favoriteView,setFavoriteView]=useState('all'), [selectedRegion,setSelectedRegion]=useState('all'), [filtersOpen,setFiltersOpen]=useState(false), [drawCount,setDrawCount]=useState(0);
  const [mapFormOpen,setMapFormOpen]=useState(false), [mapFormPosition,setMapFormPosition]=useState({left:0,top:0});
  const [toolbarPosition,setToolbarPosition]=useState(()=>{try{return JSON.parse(localStorage.getItem('sl-map-toolbar-position'))||{left:180,top:12};}catch{return {left:180,top:12};}});
  const [elementSearchPosition,setElementSearchPosition]=useState(()=>{try{return JSON.parse(localStorage.getItem('sl-map-element-search-position'))||{left:8,top:68};}catch{return {left:8,top:68};}});
  const elementSearchDrag=useRef(null);
  const elementSearchMoved=useRef(false);
  const toolbarDrag=useRef(null);
  useEffect(()=>{try{localStorage.setItem('sl-map-toolbar-position',JSON.stringify(toolbarPosition));}catch{}},[toolbarPosition]);
  useEffect(()=>{try{localStorage.setItem('sl-map-element-search-position',JSON.stringify(elementSearchPosition));}catch{}},[elementSearchPosition]);
  const beginElementSearchDrag=(event)=>{
    if(event.button!==0)return;
    const area=document.querySelector('.engineering-map-area');
    if(!area)return;
    elementSearchDrag.current={pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,startLeft:elementSearchPosition.left,startTop:elementSearchPosition.top,moved:false};
    elementSearchMoved.current=false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  };
  const moveElementSearchDrag=(event)=>{
    const drag=elementSearchDrag.current;
    if(!drag||drag.pointerId!==event.pointerId)return;
    const dx=event.clientX-drag.startX,dy=event.clientY-drag.startY;
    if(Math.abs(dx)+Math.abs(dy)>3)drag.moved=true;
    if(!drag.moved)return;
    const area=document.querySelector('.engineering-map-area');
    if(!area)return;
    const rect=area.getBoundingClientRect(),button=event.currentTarget;
    const width=button.offsetWidth||44,height=button.offsetHeight||44;
    setElementSearchPosition({
      left:Math.max(4,Math.min(rect.width-width-4,drag.startLeft+dx)),
      top:Math.max(4,Math.min(rect.height-height-4,drag.startTop+dy))
    });
    elementSearchMoved.current=true;
    event.preventDefault();
  };
  const endElementSearchDrag=(event)=>{
    const drag=elementSearchDrag.current;
    if(drag?.pointerId===event.pointerId){
      elementSearchMoved.current=drag.moved;
      elementSearchDrag.current=null;
    }
  };
  useEffect(()=>{
    const move=(event)=>{
      if(!toolbarDrag.current)return;
      const area=document.querySelector('.engineering-map-area');
      if(!area)return;
      const rect=area.getBoundingClientRect(), bar=toolbarDrag.current.bar;
      const width=bar?.offsetWidth||420,height=bar?.offsetHeight||48;
      setToolbarPosition({
        left:Math.max(8,Math.min(rect.width-width-8,event.clientX-rect.left-toolbarDrag.current.offsetX)),
        top:Math.max(8,Math.min(rect.height-height-8,event.clientY-rect.top-toolbarDrag.current.offsetY))
      });
    };
    const stop=()=>{toolbarDrag.current=null;};
    window.addEventListener('pointermove',move);
    window.addEventListener('pointerup',stop);
    window.addEventListener('pointercancel',stop);
    return()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',stop);window.removeEventListener('pointercancel',stop);};
  },[]);
  const beginToolbarDrag=(event)=>{
    if(event.button!==0)return;
    const bar=event.currentTarget.closest('.sl-map-toolbar');
    if(!bar)return;
    const rect=bar.getBoundingClientRect();
    toolbarDrag.current={bar,offsetX:event.clientX-rect.left,offsetY:event.clientY-rect.top};
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  };
  const [kind,setKind]=useState('FIBER_CABLE'), [code,setCode]=useState(''), [name,setName]=useState('');
  const [drawSubtype,setDrawSubtype]=useState('');
  const [tech,setTech]=useState(emptyTech), [geometry,setGeometry]=useState(null), [file,setFile]=useState(null);
  const [saving,setSaving]=useState(false), [docType,setDocType]=useState('BACKBONE'), [editingDocId,setEditingDocId]=useState('');
  const [importProgress,setImportProgress]=useState(0), [importStatus,setImportStatus]=useState('');
  const [routeName,setRouteName]=useState('Backbone Equinix SP1 – Dutra – Guarulhos');
  const [routeStops,setRouteStops]=useState([]);
  const [routeDrawColor,setRouteDrawColor]=useState('#ff8a24');
  const [routeDrawWeight,setRouteDrawWeight]=useState('4');
  const [mplsCandidates,setMplsCandidates]=useState([]);
  const [routeSearch,setRouteSearch]=useState('');


  async function loadData(){
    try {
      const [a,d,fc,sb,fu,cp,ol,os,od,ot,zh,fms,mp]=await Promise.all([apiFetch(API+'/api/v1/network/engineering/assets'),apiFetch(API+'/api/v1/network/engineering/documents'),apiFetch(API+'/api/v1/network/engineering/fiber/cables'),apiFetch(API+'/api/v1/network/engineering/fiber/boxes'),apiFetch(API+'/api/v1/network/engineering/fiber/fusions'),apiFetch(API+'/api/v1/network/engineering/fiber/ceo-plans'),apiFetch(API+'/api/v1/network/engineering/fiber/optical-links'),apiFetch(API+'/api/v1/network/sites'),apiFetch(API+'/api/v1/network/devices'),apiFetch(API+'/api/v1/integrations/zabbix/optical-items'),apiFetch(API+'/api/v1/integrations/zabbix/hosts'),apiFetch(API+'/api/v1/network/engineering/fiber/monitoring/status'),apiFetch(API+'/api/v1/integrations/zabbix/mpls-pe-candidates')]);
      const aj=await a.json(), dj=await d.json();
      if(!a.ok) throw new Error(aj.detail||'Falha ao carregar elementos.');
      setAssets(aj.items||[]); setDocs(dj.items||[]); setDioRecords((dj.items||[]).filter(x=>x.document_type==='GENERAL'&&x.data?.kind==='DIO_INVENTORY'));
      const [fcj,sbj,fuj,cpj,olj,osj,odj,otj,zhj,fmsj,mpj]=await Promise.all([fc.json(),sb.json(),fu.json(),cp.json(),ol.json(),os.json(),od.json(),ot.json(),zh.json(),fms.json(),mp.ok?mp.json():Promise.resolve({items:[]})]);
      setMplsCandidates((mpj.items||[]).filter(x=>x.registered&&x.inventory?.id));const tr=await apiFetch(API+'/api/v1/network/engineering/topology/connections');if(tr.ok){const tj=await tr.json();setTopologyConnections(tj.items||[]);}setFiberCables(fcj.items||[]);setSpliceBoxes(sbj.items||[]);setFusions(fuj.items||[]);setCeoPlans(cpj.items||[]);setOpticalLinks(olj.items||[]);setOpticalSites(osj.items||[]);setOpticalDevices(odj.items||[]);setOpticalTelemetry(otj);setZabbixHosts(zhj.hosts||[]);setFiberMonitorStatuses(fmsj.items||[]);
      // O redesenho do mapa fica centralizado no useEffect, que respeita os modos de edição/desenho.
    } catch(e){setError(e.message||'Falha ao consultar documentação.');}
  }
  function renderReferenceLines(){
    referenceOverlays.current.forEach(line=>line.setMap(null));referenceOverlays.current=[];
    if(!showReferenceLines||!map.current||!window.google?.maps)return;
    const bounds=new window.google.maps.LatLngBounds();
    (referenceLines||[]).forEach(item=>{
      const path=(item.coordinates||[]).map(([lng,lat])=>({lat,lng}));
      if(path.length<2)return;
      path.forEach(point=>bounds.extend(point));
      const line=new window.google.maps.Polyline({map:map.current,path,strokeColor:'#64748b',strokeOpacity:.72,strokeWeight:3,clickable:false,zIndex:1});
      referenceOverlays.current.push(line);
    });
    if(!bounds.isEmpty()&&referenceOverlays.current.length)map.current.fitBounds(bounds,48);
  }

  function renderAssets(items){
    if(mapInteractionActive.current)return;
    const activeRenderVersion=++renderVersion.current;
    if(renderFrame.current!==null){window.cancelAnimationFrame(renderFrame.current);renderFrame.current=null;}
    // Mantém os overlays atuais visíveis enquanto prepara a próxima camada, sem piscar o mapa.
    pendingOverlays.current.forEach(o=>o.setMap(null)); pendingOverlays.current=[];
    const nextOverlays=pendingOverlays.current;
    const statusByAsset=new Map(fiberMonitorStatuses.map(x=>[x.asset_id,x]));
    const statusColors={UP:'#159957',DEGRADED:'#e0a000',DOWN:'#dc3545',UNKNOWN:'#8b929a',MAINTENANCE:'#2563eb'};
    const zoneFolder=(item)=>String(item?.properties?.original_folder||item?.properties?.classification||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const isNorthRoute=(item)=>item?.asset_type==='FIBER_CABLE'&&zoneFolder(item).includes('zona norte');
    // Agrupa pelo nome real da pasta/zona importada no KMZ. O ativo em falha
    // fica vermelho; os demais cabos da mesma rota documentada ficam laranja.
    const failedRouteGroups=new Set();
    const failedAssetIds=new Set();
    (items||[]).forEach(item=>{
      if(item.asset_type!=='FIBER_CABLE')return;
      const props=item.properties||{};
      const manuallyBroken=props.operational_status==='BROKEN'||(Array.isArray(props.ruptures)&&props.ruptures.some(r=>String(r.status||'OPEN').toUpperCase()==='OPEN'));
      if(statusByAsset.get(item.id)?.status==='DOWN'||manuallyBroken){
        failedAssetIds.add(item.id);
        const group=zoneFolder(item);
        if(group)failedRouteGroups.add(group);
      }
    });
    const zoom=map.current?.getZoom?.()??11;
    // Renderiza somente elementos dentro da área visível (com margem), evitando desenhar
    // toda a rede a cada movimento do mapa.
    const bounds=map.current?.getBounds?.();
    const ne=bounds?.getNorthEast?.(), sw=bounds?.getSouthWest?.();
    const latPad=ne&&sw?Math.max(0.002,(ne.lat()-sw.lat())*0.22):Infinity;
    const lngPad=ne&&sw?Math.max(0.002,(ne.lng()-sw.lng())*0.22):Infinity;
    const north=ne?ne.lat()+latPad:Infinity, south=sw?sw.lat()-latPad:-Infinity;
    const east=ne?ne.lng()+lngPad:Infinity, west=sw?sw.lng()-lngPad:-Infinity;
    const source=(items||[]).filter(item=>{
      const g=item.geometry;
      if(!g||visibleLayers[item.asset_type]===false)return false;
      const region=String(item?.properties?.original_folder||item?.properties?.classification||'').trim();
      if(selectedRegion!=='all'&&region!==selectedRegion)return false;
      const coords=g.type==='Point'?[g.coordinates||[]]:(g.coordinates||[]);
      if(!coords.length)return false;
      let minLat=Infinity,maxLat=-Infinity,minLng=Infinity,maxLng=-Infinity;
      for(const coord of coords){
        const lng=Number(coord?.[0]),lat=Number(coord?.[1]);
        if(!Number.isFinite(lat)||!Number.isFinite(lng))continue;
        minLat=Math.min(minLat,lat);maxLat=Math.max(maxLat,lat);
        minLng=Math.min(minLng,lng);maxLng=Math.max(maxLng,lng);
      }
      return minLat!==Infinity&&maxLat>=south&&minLat<=north&&maxLng>=west&&minLng<=east;
    });
    let queue=source;
    // Em zoom distante, agrupa pontos próximos para evitar centenas de marcadores simultâneos.
    if(zoom<15){
      const cellSize=zoom<12?0.018:zoom<13.5?0.010:0.005;
      const clusters=new Map(),lines=[];
      for(const item of source){
        if(item.geometry.type!=='Point'){lines.push(item);continue;}
        const [lng,lat]=item.geometry.coordinates||[];
        if(!Number.isFinite(lat)||!Number.isFinite(lng))continue;
        const key=Math.floor(lat/cellSize)+':'+Math.floor(lng/cellSize);
        let group=clusters.get(key);
        if(!group){group={count:0,lat:0,lng:0,items:[]};clusters.set(key,group);}
        group.count++;group.lat+=lat;group.lng+=lng;group.items.push(item);
      }
      const grouped=[...clusters.values()].map(group=>group.count===1?group.items[0]:({
        id:'cluster-'+group.items[0].id,asset_type:'__CLUSTER',__cluster:true,clusterItems:group.items,
        name:group.count+' elementos',code:String(group.count),
        geometry:{type:'Point',coordinates:[group.lng/group.count,group.lat/group.count]},properties:{}
      }));
      queue=lines.concat(grouped);
    }
    let index=0;
    const drawBatch=()=>{
      if(activeRenderVersion!==renderVersion.current||mapInteractionActive.current){nextOverlays.forEach(o=>o.setMap(null));pendingOverlays.current=[];renderFrame.current=null;return;}
      const stop=Math.min(index+16,queue.length);
      for(;index<stop;index++){
        const item=queue[index], g=item.geometry, props=item.properties||{};
        const monitored=statusByAsset.get(item.id);
        const safe=(v)=>String(v??'').replace(/[&<>"]/g,'');
        const manuallyBroken=item.asset_type==='FIBER_CABLE'&&(props.operational_status==='BROKEN'||(Array.isArray(props.ruptures)&&props.ruptures.some(r=>String(r.status||'OPEN').toUpperCase()==='OPEN')));
        const failedSegment=failedAssetIds.has(item.id)||manuallyBroken||(monitored?.status==='DOWN');
        const impactedRoute=item.asset_type==='FIBER_CABLE'&&!failedSegment&&failedRouteGroups.has(zoneFolder(item));
        const color=failedSegment?'#dc3545':impactedRoute?'#f97316':monitored?(statusColors[monitored.status]||'#8b929a'):(item.asset_type==='PTP_LINK'?'#a855f7':item.asset_type==='FIBER_CABLE'?(props.route_color||'#ff8a24'):'#0e8a65');
        if(item.__cluster){
          const marker=new window.google.maps.Marker({
            map:map.current,position:{lat:g.coordinates[1],lng:g.coordinates[0]},
            title:item.name,cursor:'pointer',zIndex:1500,
            label:{text:item.code,color:'#fff',fontWeight:'700',fontSize:'12px'},
            icon:{path:window.google.maps.SymbolPath.CIRCLE,scale:16,fillColor:'#2563eb',fillOpacity:.92,strokeColor:'#fff',strokeWeight:2}
          });
          const clusterInfo=new window.google.maps.InfoWindow();
          marker.addListener('click',()=>{
            const members=Array.isArray(item.clusterItems)?item.clusterItems:[];
            const buttons=members.map((member,index)=>{
              const label=safe(member.code||member.name||('Elemento '+(index+1)));
              const type=safe(member.asset_type||'Elemento');
              return '<button type="button" data-cluster-member="'+index+'" style="display:block;width:100%;margin-top:6px;padding:8px 10px;text-align:left;border:1px solid #dbe4ee;border-radius:7px;background:#f8fafc;cursor:pointer"><b>'+label+'</b><br><small>'+type+'</small></button>';
            }).join('');
            clusterInfo.setContent('<div style="font:13px Arial,sans-serif;min-width:210px;max-width:280px;color:#172033"><b style="font-size:14px">'+members.length+' elementos neste ponto</b><div style="margin-top:5px;color:#64748b">Escolha o elemento para aproximar no mapa:</div>'+buttons+'</div>');
            clusterInfo.open({anchor:marker,map:map.current});
            window.google.maps.event.addListenerOnce(clusterInfo,'domready',()=>{
              const root=document.querySelector('.gm-style-iw');
              root?.querySelectorAll('[data-cluster-member]').forEach(button=>button.addEventListener('click',()=>{
                const member=members[Number(button.getAttribute('data-cluster-member'))];
                const coords=member?.geometry?.coordinates||[];
                if(coords.length===2){
                  clusterInfo.close();
                  map.current.panTo({lat:Number(coords[1]),lng:Number(coords[0])});
                  map.current.setZoom(18);
                  setMessage((member.asset_type==='CEO'?'Caixa CEO ':'Elemento ')+(member.code||member.name||'')+' localizado. Clique no marcador individual para abrir as opções.');
                }
              }));
            });
          });
          nextOverlays.push(marker);
          continue;
        }
        if(g.type==='Point'){
          const isCeo=['CEO','SPLICE_BOX','CTO','MANHOLE','SUB'].includes(item.asset_type)||/CEO|CAIXA.?EMENDA|CAIXA.?SUB|SPLICE.?BOX|MANHOLE|(^|[^A-Z])SUB([^A-Z]|$)/i.test(String(item.code||'')+' '+String(item.name||'')+' '+JSON.stringify(props));
          const marker=new window.google.maps.Marker({map:map.current,position:{lat:g.coordinates[1],lng:g.coordinates[0]},title:item.name,cursor:'pointer',clickable:true,zIndex:isCeo?1000:undefined,label:{text:item.asset_type==='DIO'?'D':isCeo&&(['SUB','MANHOLE'].includes(item.asset_type)||/CAIXA.?SUB|MANHOLE|(^|[^A-Z])SUB([^A-Z]|$)/i.test(String(item.code||'')+' '+String(item.name||'')))?'S':isCeo?'C':'•',color:'#fff'},icon:{path:window.google.maps.SymbolPath.CIRCLE,scale:isCeo?11:8,fillColor:isCeo?'#d97706':color,fillOpacity:1,strokeColor:'#fff',strokeWeight:2}});
          const assetKey=String(item.id).replace(/[^a-zA-Z0-9_-]/g,'');
          const editButtonId='edit-asset-'+assetKey,moveButtonId='move-asset-'+assetKey;
          // A janela de detalhes é criada apenas quando o marcador é selecionado.
          let info=null;
          const openInfo=()=>{
            if(!info){
              const actionStyle='margin:8px 5px 0 0;padding:7px 10px;border:1px solid #dbe3ec;border-radius:7px;background:#fff;color:#334155;font-size:12px;font-weight:700;cursor:pointer';
              const capacity=props.fiber_count||props.capacity||props.cto_capacity||'';
              info=new window.google.maps.InfoWindow({content:'<div style="font:13px Arial,sans-serif;min-width:230px;max-width:310px;color:#172033"><b style="font-size:15px">'+safe(item.name||'Elemento sem nome')+'</b><br><span style="color:#64748b">'+safe(item.code)+' · '+safe(item.asset_type)+'</span>'+(capacity?'<div style="margin-top:7px;color:#475569">Capacidade: '+safe(capacity)+' fibras</div>':'')+'<div style="margin-top:5px;color:#64748b">Escolha o que deseja configurar.</div><div style="white-space:nowrap"><button id="'+editButtonId+'" type="button" style="'+actionStyle+'">✎ Editar cadastro</button><button id="'+moveButtonId+'" type="button" style="'+actionStyle+'">↔ Mover</button></div>'+(isCeo?'<button id="ceo-plan-'+assetKey+'" type="button" style="'+actionStyle+';display:block;width:100%;text-align:left">▦ Configurar fibras e fusões</button>':'')+'</div>'});
              info.addListener('domready',()=>{
                const button=document.getElementById(editButtonId),move=document.getElementById(moveButtonId);
                if(button)button.onclick=async()=>{await editAsset(item);info.close();};
                const ceoPlanButton=document.getElementById('ceo-plan-'+assetKey);
                if(ceoPlanButton)ceoPlanButton.onclick=()=>{
                  selectCeo(item.id);
                  ceoMapSummaryOpen&&setCeoMapSummaryOpen(false);
                  info.close();
                  setCeoMapSummaryOpen(true);
                  setMessage('Resumo da caixa '+(item.code||item.name)+' aberto no mapa.');
                };
                if(move)move.onclick=()=>{
                  info.close();marker.setDraggable(true);
                  setMessage('Arraste o marcador '+(item.code||item.name)+' até a nova posição e solte para salvar.');
                  if(marker.__moveListener)window.google.maps.event.removeListener(marker.__moveListener);
                  marker.__moveListener=marker.addListener('dragend',async(event)=>{
                    marker.setDraggable(false);
                    try{
                      const coordinates=[event.latLng.lng(),event.latLng.lat()];
                      const response=await apiFetch(API+'/api/v1/network/engineering/assets/'+encodeURIComponent(item.id)+'/geometry',{method:'PUT',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({geometry:{type:'Point',coordinates}})});
                      const raw=await response.text();let result={};try{result=raw?JSON.parse(raw):{};}catch{throw new Error('Resposta inválida ao salvar a nova posição.');}
                      if(!response.ok)throw new Error(result.detail||'Falha ao mover elemento.');
                      setMessage((item.code||item.name)+' movido e salvo no mapa.');await loadData();
                    }catch(error){marker.setPosition({lat:g.coordinates[1],lng:g.coordinates[0]});setError(error.message||'Falha ao salvar a posição.');}
                  });
                };
              });
            }
            info.open({anchor:marker,map:map.current});
          };
          marker.addListener('click',()=>{
            if(isCeo){
              selectCeo(item.id);
              openInfo();
              setMessage('Caixa CEO / SUB '+(item.code||'')+' selecionada. Use Editar ou Mover para alterar o cadastro ou a posição no mapa.');
              return;
            }
            if(item.asset_type==='DIO'){
              const record=dioRecords.find(d=>String(d.data?.asset_id)===String(item.id));
              setFiberTab('dios');
              if(record){
                setSelectedDioId(record.id);
                setDioForm({...dioForm,...record.data});
                setMessage('DIO '+(item.code||item.name)+' selecionado. Inventário e portas carregados para consulta e edição.');
              }else{
                setDioForm(old=>({...old,code:item.code||'',name:item.name||'',site:props.site||props.pop||'',rack:props.rack||'',position:props.position||''}));
                setMessage('DIO '+(item.code||item.name)+' selecionado no mapa. Complete o inventário e salve as portas.');
              }
              window.setTimeout(()=>document.getElementById('fiber-inventory')?.scrollIntoView({behavior:'smooth',block:'start'}),100);
              return;
            }
            info.open({anchor:marker,map:map.current});
          });
          if(isCeo){
            marker.addListener('rightclick',()=>{
              const ceoCodeInputId='ceo-code-'+String(item.id).replace(/[^a-zA-Z0-9_-]/g,'');
              const ceoGenerateId='ceo-generate-'+String(item.id).replace(/[^a-zA-Z0-9_-]/g,'');
              const ceoSaveButtonId='ceo-save-'+String(item.id).replace(/[^a-zA-Z0-9_-]/g,'');
              const content='<div style="font:13px Arial,sans-serif;min-width:240px;color:#172033"><b>Editar ID da caixa</b><div style="margin-top:8px"><input id="'+ceoCodeInputId+'" type="text" value="'+safe(item.code||'')+'" placeholder="CEO-001 ou SUB-001" style="box-sizing:border-box;width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px"><button id="'+ceoGenerateId+'" type="button" style="margin-top:6px;width:100%;padding:7px 10px;border:1px solid #d97706;border-radius:6px;background:#fff7ed;color:#9a3412;font-weight:700;cursor:pointer">Gerar novo ID</button><button id="'+ceoSaveButtonId+'" type="button" style="margin-top:7px;width:100%;padding:8px 10px;border:0;border-radius:6px;background:#d97706;color:#fff;font-weight:700;cursor:pointer">Salvar ID</button></div></div>';
              const editor=new window.google.maps.InfoWindow({content});
              editor.open({anchor:marker,map:map.current});
              editor.addListener('domready',()=>{
                const input=document.getElementById(ceoCodeInputId),button=document.getElementById(ceoSaveButtonId),generate=document.getElementById(ceoGenerateId);
                if(generate)generate.onclick=()=>{
                  const prefix=['SUB','MANHOLE'].includes(item.asset_type)||/^SUB-/i.test(item.code||'')?'SUB':'CEO';
                  const used=[...assets,...spliceBoxes].filter(x=>String(x.id)!==String(item.id)).map(x=>String(x.code||'').trim().toUpperCase());
                  let n=1,candidate='';do{candidate=prefix+'-'+String(n).padStart(3,'0');n++;}while(used.includes(candidate)&&n<100000);
                  if(input)input.value=candidate;
                };
                if(button)button.onclick=async()=>{
                  const nextCode=input?.value?.trim().toUpperCase();
                  if(!nextCode){setError('Digite ou gere um ID para a caixa de emenda.');input?.focus();return;}
                  const duplicate=[...assets,...spliceBoxes].some(x=>String(x.id)!==String(item.id)&&String(x.code||'').trim().toUpperCase()===nextCode);
                  if(duplicate){setError('Este ID já está em uso. Gere outro ou informe um ID diferente.');input?.focus();return;}
                  button.disabled=true;button.textContent='Salvando...';
                  try{
                    const response=await apiFetch(API+'/api/v1/network/engineering/assets/'+encodeURIComponent(item.id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:nextCode,name:String(item.name||item.code||nextCode).trim()})});
                    const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao atualizar ID da caixa.');
                    editor.close();setMessage('ID da caixa atualizado: '+nextCode);await loadData();
                  }catch(error){setError(error.message||'Falha ao atualizar ID da caixa.');button.disabled=false;button.textContent='Salvar ID';}
                };
              });
            });
          }
          nextOverlays.push(marker);
        }else if(g.type==='LineString'){
          // Simplifica apenas a geometria exibida no mapa; o traçado original permanece intacto no cadastro.
          const rawPath=g.coordinates||[];
          const stride=Math.max(1,Math.ceil(rawPath.length/320));
          const path=rawPath.filter((_,i)=>i===0||i===rawPath.length-1||i%stride===0).map(coord=>({lat:coord[1],lng:coord[0]}));
          const broken=props.operational_status==='BROKEN';
          const line=new window.google.maps.Polyline({map:map.current,path,strokeColor:broken?'#dc2626':color,strokeWeight:broken?5:Number(props.route_weight)||4,strokeOpacity:.98,clickable:['FIBER_CABLE','PTP_LINK'].includes(item.asset_type)});
          if(item.asset_type==='PTP_LINK'){
            line.addListener('rightclick',(event)=>{
              const base='ptp-'+String(item.id).replace(/[^a-zA-Z0-9_-]/g,'');
              const editId=base+'-edit',moveId=base+'-move',ruptureId=base+'-rupture',removeId=base+'-remove';
              const actionStyle='border:0;background:transparent;padding:3px;color:#334155;cursor:pointer;font:12px Arial,sans-serif';
              const info=new window.google.maps.InfoWindow({position:event.latLng,content:'<div style="display:flex;align-items:center;gap:8px;white-space:nowrap;font:12px Arial,sans-serif"><button id="'+editId+'" type="button" style="'+actionStyle+'">Editar traçado</button><button id="'+moveId+'" type="button" style="'+actionStyle+'">Mover</button><button id="'+ruptureId+'" type="button" style="'+actionStyle+'">Romper</button><button id="'+removeId+'" type="button" style="'+actionStyle+'color:#b91c1c">Excluir</button></div>'});
              info.open({map:map.current});
              window.google.maps.event.addListenerOnce(info,'domready',()=>{
                const beginGeometryEdit=(allowVertices)=>{
                  if(selectedLineRef.current){selectedLineRef.current.setEditable(false);selectedLineRef.current.setDraggable(false);}
                  selectedLineRef.current=line;
                  originalEditPathRef.current=line.getPath().getArray().map(point=>({lat:point.lat(),lng:point.lng()}));
                  line.setEditable(Boolean(allowVertices));line.setDraggable(true);
                  setSelectedEdit(item);setMapMode('editar');info.close();
                  setMessage(allowVertices?'Edição ativa: arraste a linha para mover ou os vértices para ajustar o percurso. Salve para gravar.':'Modo mover ativo: arraste o enlace PTP inteiro para reposicionar. Salve para gravar.');
                };
                const edit=document.getElementById(editId),move=document.getElementById(moveId),remove=document.getElementById(removeId);
                if(edit)edit.onclick=()=>beginGeometryEdit(true);
                if(move)move.onclick=()=>beginGeometryEdit(false);
                const rupture=document.getElementById(ruptureId);
                if(rupture)rupture.onclick=async()=>{
                  const description=window.prompt('Descreva o rompimento do enlace PTP:', 'Rompimento identificado em campo');
                  if(description===null)return;
                  const affected=window.prompt('Quais fibras ou circuito foram afetados? (opcional)','');
                  if(affected===null)return;
                  rupture.disabled=true;rupture.textContent='Registrando...';
                  try{
                    const response=await apiFetch(API+'/api/v1/network/engineering/assets/'+encodeURIComponent(item.id)+'/ruptures',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({latitude:event.latLng.lat(),longitude:event.latLng.lng(),description,affected_fibers:affected||null})});
                    const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao registrar rompimento do enlace PTP.');
                    info.close();setMessage('Rompimento registrado no enlace PTP '+(item.code||item.name)+'.');await loadData();
                  }catch(error){rupture.disabled=false;rupture.textContent='⚡ Romper';setError(error.message||'Falha ao registrar rompimento.');}
                };
                if(remove)remove.onclick=async()=>{
                  if(!window.confirm('Excluir definitivamente o enlace PTP '+(item.code||item.name)+'? Esta ação não pode ser desfeita.'))return;
                  remove.disabled=true;remove.textContent='...';
                  try{
                    const response=await apiFetch(API+'/api/v1/network/engineering/assets/'+encodeURIComponent(item.id),{method:'DELETE'});
                    const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao excluir enlace PTP.');
                    info.close();setMessage('Enlace PTP excluído: '+(item.code||item.name));await loadData();
                  }catch(error){remove.disabled=false;remove.textContent='Excluir';setError(error.message||'Falha ao excluir enlace PTP.');}
                };
              });
            });
          }
          if(item.asset_type==='FIBER_CABLE'){
            const openFiberActions=async(event)=>{
              const editId='edit-fiber-'+String(item.id).replace(/[^a-zA-Z0-9_-]/g,'');
              const moveId='move-fiber-'+String(item.id).replace(/[^a-zA-Z0-9_-]/g,'');
              const ruptureId='rupture-'+String(item.id).replace(/[^a-zA-Z0-9_-]/g,'');
              const removeId='remove-fiber-'+String(item.id).replace(/[^a-zA-Z0-9_-]/g,'');
              const actionStyle='border:0;background:transparent;padding:3px;color:#334155;cursor:pointer;font:12px Arial,sans-serif';
              const info=new window.google.maps.InfoWindow({position:event.latLng,content:'<div style="display:flex;align-items:center;gap:8px;white-space:nowrap;font:12px Arial,sans-serif"><button id="'+editId+'" type="button" style="'+actionStyle+'">Editar traçado</button><button id="'+moveId+'" type="button" style="'+actionStyle+'">Mover</button><button id="'+ruptureId+'" type="button" style="'+actionStyle+'">Romper</button><button id="'+removeId+'" type="button" style="'+actionStyle+'color:#b91c1c">Excluir</button></div>'});
              info.open({map:map.current});
              window.google.maps.event.addListenerOnce(info,'domready',()=>{
                const beginGeometryEdit=(allowVertices)=>{
                  if(selectedLineRef.current){selectedLineRef.current.setEditable(false);selectedLineRef.current.setDraggable(false);}
                  selectedLineRef.current=line;
                  originalEditPathRef.current=line.getPath().getArray().map(point=>({lat:point.lat(),lng:point.lng()}));
                  line.setEditable(Boolean(allowVertices));line.setDraggable(true);
                  setSelectedEdit(item);setMapMode('editar');info.close();
                  setMessage(allowVertices?'Edição ativa: arraste a linha para mover ou os vértices para ajustar o percurso. Salve para gravar.':'Modo mover ativo: arraste a fibra inteira para reposicionar. Salve para gravar.');
                };
                const editButton=document.getElementById(editId);
                if(editButton)editButton.onclick=()=>beginGeometryEdit(true);
                const moveButton=document.getElementById(moveId);
                if(moveButton)moveButton.onclick=()=>beginGeometryEdit(false);
                const ruptureButton=document.getElementById(ruptureId);
                if(ruptureButton)ruptureButton.onclick=async()=>{
                  const description=window.prompt('Descreva o rompimento:', 'Rompimento identificado em campo');
                  if(description===null)return;
                  const affected=window.prompt('Quais fibras foram afetadas? (opcional)','');
                  if(affected===null)return;
                  try{
                    const response=await apiFetch(API+'/api/v1/network/engineering/assets/'+encodeURIComponent(item.id)+'/ruptures',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({latitude:event.latLng.lat(),longitude:event.latLng.lng(),description,affected_fibers:affected||null})});
                    const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao registrar rompimento.');
                    info.close();setMessage('Rompimento registrado em '+item.code+'. Fibra marcada como rompida.');await loadData();
                  }catch(error){setError(error.message||'Falha ao registrar rompimento.');}
                };
                const removeButton=document.getElementById(removeId);
                if(removeButton)removeButton.onclick=async()=>{
                  if(!window.confirm('Excluir definitivamente a fibra '+item.code+' do inventário geográfico? Esta ação não pode ser desfeita.'))return;
                  try{
                    const response=await apiFetch(API+'/api/v1/network/engineering/assets/'+encodeURIComponent(item.id),{method:'DELETE'});
                    const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao remover fibra.');
                    info.close();setMessage('Fibra removida do inventário geográfico.');await loadData();
                  }catch(error){setError(error.message||'Falha ao remover fibra.');}
                };
                const removeAllButton=document.getElementById('remove-all-fibers');
                if(removeAllButton)removeAllButton.onclick=async()=>{
                  const fibers=assets.filter(asset=>asset.asset_type==='FIBER_CABLE');
                  if(!fibers.length){setMessage('Não há fibras desenhadas para remover.');info.close();return;}
                  if(!window.confirm('Excluir definitivamente todas as '+fibers.length+' fibras desenhadas do inventário geográfico? POPs, DIOs, CEOs, CTOs, enlaces PTP e demais equipamentos serão preservados. Esta ação não pode ser desfeita.'))return;
                  removeAllButton.disabled=true;removeAllButton.textContent='Removendo fibras...';
                  let removed=0;const failures=[];
                  for(const fiber of fibers){
                    try{
                      const response=await apiFetch(API+'/api/v1/network/engineering/assets/'+encodeURIComponent(fiber.id),{method:'DELETE'});
                      const result=await response.json();
                      if(!response.ok)throw new Error(result.detail||'Falha ao remover '+(fiber.code||fiber.name||fiber.id));
                      removed++;
                    }catch(error){failures.push(error.message||'Falha ao remover '+fiber.id);}
                  }
                  info.close();await loadData();
                  if(failures.length)setError(removed+' fibra(s) removida(s); '+failures.length+' não puderam ser removidas: '+failures.slice(0,3).join('; '));
                  else setMessage('Todas as '+removed+' fibras desenhadas foram removidas. POPs, DIOs, CEOs, CTOs e equipamentos foram preservados.');
                };
              });
            };
            line.addListener('click',()=>{
              if(mapMode!=='editar')return;
              if(selectedLineRef.current){selectedLineRef.current.setEditable(false);selectedLineRef.current.setDraggable(false);}
              selectedLineRef.current=line;
              originalEditPathRef.current=line.getPath().getArray().map(point=>({lat:point.lat(),lng:point.lng()}));
              line.setEditable(true);line.setDraggable(true);setSelectedEdit(item);
              setMessage('Elemento selecionado. Arraste a linha para reposicionar ou os vértices para ajustar o percurso.');
            });
            line.addListener('rightclick',openFiberActions);
          }
          nextOverlays.push(line);
          (Array.isArray(props.ruptures)?props.ruptures:[]).forEach(rupture=>{
            const marker=new window.google.maps.Marker({map:map.current,position:{lat:Number(rupture.latitude),lng:Number(rupture.longitude)},title:'Rompimento: '+item.code,icon:{path:window.google.maps.SymbolPath.CIRCLE,scale:8,fillColor:'#dc2626',fillOpacity:1,strokeColor:'#fff',strokeWeight:2},zIndex:1200});
            nextOverlays.push(marker);
          });
        }
      }
      if(index<queue.length) renderFrame.current=window.requestAnimationFrame(drawBatch);
      else {
        // Troca atômica: só remove a camada antiga depois que a nova estiver completa.
        overlays.current.forEach(o=>o.setMap(null));
        overlays.current=nextOverlays;
        pendingOverlays.current=[];
        renderFrame.current=null;
      }
    };
    renderFrame.current=window.requestAnimationFrame(drawBatch);
  }
  useEffect(()=>{
    const refreshFiberStatus=async()=>{
      try{
        const response=await apiFetch(API+'/api/v1/network/engineering/fiber/monitoring/status');
        if(!response.ok)return;
        const data=await response.json();
        setFiberMonitorStatuses(data.items||[]);
        const alertsResponse=await apiFetch(API+'/api/v1/network/engineering/fiber/monitoring/alerts?limit=100');
        if(alertsResponse.ok){const alertsData=await alertsResponse.json();setFiberAlerts(alertsData.items||[]);}
      }catch(e){/* Mantém o último estado conhecido; o backend marca dados antigos como UNKNOWN. */}
    };
    const timer=window.setInterval(refreshFiberStatus,30000);
    return()=>window.clearInterval(timer);
  },[]);

  // O inventário e os formulários não podem depender do Google Maps.
  // Carrega os dados da engenharia mesmo quando a chave do mapa não está configurada.
  useEffect(()=>{loadData();},[]);

  useEffect(()=>{
    if(!googleKey){setMapNotice('Mapa indisponível: configure VITE_GOOGLE_MAPS_API_KEY. Os cadastros, fichas técnicas e inventário continuam funcionando.');return;}
    let cancelled=false;
    let streetViewRightClickListener=null;
    const authFailure=()=>{if(!cancelled)setMapNotice('Google recusou a autenticação do mapa. Verifique faturamento, Maps JavaScript API e restrição HTTP referrer. O restante da Engenharia continua disponível.');};
    window.gm_authFailure=authFailure;
    const start=async()=>{
      try{
        await loadGoogleMaps(googleKey);
        if(cancelled||!mapRef.current)return;
        map.current=new window.google.maps.Map(mapRef.current,{center:{lat:-23.4543,lng:-46.5337},zoom:11,mapTypeId:'roadmap',streetViewControl:true,streetViewControlOptions:{position:window.google.maps.ControlPosition.TOP_RIGHT},mapTypeControl:true,mapTypeControlOptions:{mapTypeIds:['roadmap','satellite','hybrid','terrain'],position:window.google.maps.ControlPosition.TOP_RIGHT,style:window.google.maps.MapTypeControlStyle.DROPDOWN_MENU},fullscreenControl:true,zoomControl:true,zoomControlOptions:{position:window.google.maps.ControlPosition.RIGHT_BOTTOM},gestureHandling:'greedy',scrollwheel:false});
        map.current.getStreetView().setOptions({zoomControl:true,panControl:true,fullscreenControl:true});
        applyGoogleBaseMap(map.current,mapSettings);
        // iOS Safari/PWA pode inicializar o mapa dentro de uma janela com viewport variável.
        // Recalcula o canvas quando a janela volta ao foco, muda de orientação ou tamanho.
        const refreshMapViewport=()=>{
          if(!map.current||!window.google?.maps)return;
          // O resize recalcula o canvas. Reaplicar centro e tipo de mapa força
          // uma nova solicitação de tiles e produz o efeito de flash.
          window.google.maps.event.trigger(map.current,'resize');
        };
        let viewportFrame=0;
        const scheduleMapViewport=()=>{
          if(viewportFrame)window.cancelAnimationFrame(viewportFrame);
          viewportFrame=window.requestAnimationFrame(()=>{viewportFrame=0;refreshMapViewport();});
        };
        window.addEventListener('resize',scheduleMapViewport);
        window.addEventListener('orientationchange',scheduleMapViewport);
        window.addEventListener('pageshow',scheduleMapViewport);
        document.addEventListener('visibilitychange',scheduleMapViewport);
        mapViewportCleanup.current=()=>{
          if(viewportFrame)window.cancelAnimationFrame(viewportFrame);
          window.removeEventListener('resize',scheduleMapViewport);
          window.removeEventListener('orientationchange',scheduleMapViewport);
          window.removeEventListener('pageshow',scheduleMapViewport);
          document.removeEventListener('visibilitychange',scheduleMapViewport);
        };
        // Botão direito do mouse abre o Street View no ponto selecionado.
        streetViewRightClickListener=map.current.addListener('rightclick',(event)=>{
          if(!event?.latLng)return;
          const panorama=map.current?.getStreetView();
          if(!panorama)return;
          panorama.setOptions({zoomControl:true,panControl:true,fullscreenControl:true});
          setMapNotice('Procurando Street View no ponto clicado...');
          try{
            const service=new window.google.maps.StreetViewService();
            service.getPanorama({location:event.latLng,radius:10000,preference:window.google.maps.StreetViewPreference.NEAREST,source:window.google.maps.StreetViewSource.DEFAULT},(data,status)=>{
              if(status===window.google.maps.StreetViewStatus.OK&&data?.location?.latLng){
                panorama.setPosition(data.location.latLng);
                panorama.setPov({heading:0,pitch:0});
                panorama.setVisible(true);
                setMapNotice('Street View aberto no local mais próximo do ponto clicado.');
              }else{
                setMapNotice('Não há imagem do Street View próxima deste ponto. Tente clicar com o botão direito em outra rua. ('+String(status)+')');
              }
            });
          }catch(error){
            setMapNotice('Erro ao abrir Street View: '+(error?.message||'falha inesperada'));
          }
        });
        // Zoom mais rápido pela roda do mouse, sem Ctrl.
        const mapElement=mapRef.current;
        const handleMapWheel=(event)=>{
          event.preventDefault();
          event.stopPropagation();
          const currentZoom=map.current?.getZoom?.()??11;
          const nextZoom=currentZoom+(event.deltaY<0?2:-2);
          map.current?.setZoom(Math.max(3,Math.min(21,nextZoom)));
        };
        mapElement.addEventListener('wheel',handleMapWheel,{passive:false});
        mapWheelCleanup.current=()=>mapElement.removeEventListener('wheel',handleMapWheel);
        setReady(true);
      }catch(e){if(!cancelled)setMapNotice('Google Maps não carregou. Confira chave, faturamento e restrições. Os cadastros continuam disponíveis.');}
    };
    start(); return()=>{cancelled=true;streetViewRightClickListener?.remove();mapWheelCleanup.current?.();mapWheelCleanup.current=null;mapViewportCleanup.current?.();mapViewportCleanup.current=null;if(window.gm_authFailure===authFailure)delete window.gm_authFailure;};
  },[]);
  const mapInteractionActiveNow=ceoConfigOverlay||mapMode!=='visualizar'||Boolean(selectedEdit)||Boolean(geometry)||drawPath.current.length>0||mapFormOpen||Boolean(editingAsset);
  useEffect(()=>{
    mapInteractionActive.current=mapInteractionActiveNow;
    if(mapInteractionActiveNow){
      // Invalida o lote anterior e remove apenas a camada provisória; a camada visível é preservada.
      renderVersion.current++;
      if(renderFrame.current!==null){window.cancelAnimationFrame(renderFrame.current);renderFrame.current=null;}
      pendingOverlays.current.forEach(o=>o.setMap(null));
      pendingOverlays.current=[];
    }
  },[mapInteractionActiveNow]);

  useEffect(()=>{
    // Não recria os overlays enquanto o usuário estiver desenhando, editando ou preenchendo um novo elemento.
    // A consulta automática de status óptico (30s) não pode interromper uma edição em andamento.
    const editingInProgress = ceoConfigOverlayRef.current || mapMode !== 'visualizar' || Boolean(selectedEdit) || Boolean(geometry) || drawPath.current.length > 0 || mapFormOpen || Boolean(editingAsset);
    if(ready && window.google?.maps && !editingInProgress) renderAssets(assets);
  },[assets,fiberMapStatusKey,ready,visibleLayers,selectedRegion,mapMode,selectedEdit,geometry,ceoConfigOverlay,mapFormOpen,editingAsset]);
  useEffect(()=>{
    if(!ready||!map.current)return;
    let idleRenderTimer=null;
    // O evento idle ocorre depois que pan/zoom terminam; evita redesenhos em sequência.
    const listener=map.current.addListener('idle',()=>{
      const editingInProgress=mapInteractionActive.current||ceoConfigOverlayRef.current||mapMode!=='visualizar'||Boolean(selectedEdit)||Boolean(geometry)||drawPath.current.length>0||mapFormOpen||Boolean(editingAsset);
      if(editingInProgress)return;
      if(idleRenderTimer)window.clearTimeout(idleRenderTimer);
      idleRenderTimer=window.setTimeout(()=>renderAssets(assets),isFirefox?320:220);
    });
    return()=>{listener.remove();if(idleRenderTimer)window.clearTimeout(idleRenderTimer);};
  },[assets,fiberMapStatusKey,ready,visibleLayers,selectedRegion,mapMode,selectedEdit,geometry,ceoConfigOverlay,mapFormOpen,editingAsset]);
  useEffect(()=>{if(ready&&window.google?.maps)renderReferenceLines();},[ready,referenceLines,showReferenceLines]);

  function cancelMapEdit(){
    if(selectedLineRef.current){selectedLineRef.current.setEditable(false);selectedLineRef.current.setDraggable(false);}
    selectedLineRef.current=null;originalEditPathRef.current=null;setSelectedEdit(null);
  }
  async function saveMapEdit(){
    const line=selectedLineRef.current,item=selectedEdit;if(!line||!item)return;
    try{
      const coordinates=line.getPath().getArray().map(point=>[point.lng(),point.lat()]);
      if(coordinates.length<2)throw new Error('O cabo precisa ter pelo menos dois pontos.');
      const response=await apiFetch(API+'/api/v1/network/engineering/assets/'+encodeURIComponent(item.id)+'/geometry',{method:'PUT',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({geometry:{type:'LineString',coordinates}})});
      const raw=await response.text();let result={};try{result=raw?JSON.parse(raw):{};}catch{throw new Error('Resposta inválida do servidor.');}
      if(!response.ok)throw new Error(result.detail||'Falha ao salvar o traçado.');
      if(!result.id)throw new Error('O servidor não confirmou a gravação.');
      cancelMapEdit();setMapMode('visualizar');setMessage('Traçado '+(item.code||item.name)+' salvo com sucesso.');await loadData();
    }catch(error){setError(error.message||'Falha ao salvar o traçado.');}
  }
  function undoMapEdit(){
    if(selectedLineRef.current&&originalEditPathRef.current){
      selectedLineRef.current.setPath(originalEditPathRef.current);
      selectedLineRef.current.setEditable(false);selectedLineRef.current.setDraggable(false);
      selectedLineRef.current=null;originalEditPathRef.current=null;setSelectedEdit(null);setMessage('Alterações desfeitas.');
    }
  }
  function stopDraw(){
    if(map.current)map.current.setOptions({draggableCursor:null,draggingCursor:null,disableDoubleClickZoom:false});
    if(drawListener.current){window.google.maps.event.removeListener(drawListener.current);drawListener.current=null;}
    if(drawFinishListener.current){window.google.maps.event.removeListener(drawFinishListener.current);drawFinishListener.current=null;}
    if(previewLine.current){previewLine.current.setMap(null);previewLine.current=null;}
  }
  function undoLastVertex(){
    if(drawPath.current.length){drawPath.current.pop();setDrawCount(drawPath.current.length);if(previewLine.current)previewLine.current.setPath(drawPath.current);setMessage('Último ponto removido. '+drawPath.current.length+' ponto(s) no traçado.');}
  }
  function cancelDrawing(){stopDraw();drawPath.current=[];setDrawCount(0);setGeometry(null);if(pointPreview.current){pointPreview.current.setMap(null);pointPreview.current=null;}setMapMode('visualizar');setMessage('Desenho cancelado.');}
  function finishLine(){
    if(drawPath.current.length<2){setMessage('Marque pelo menos dois pontos para formar o traçado.');return;}
    const points=[...drawPath.current];
    const coordinates=points.map(p=>[p.lng(),p.lat()]);
    setGeometry({type:'LineString',coordinates});
    const mapProjection=map.current?.getProjection?.();
    const mapDiv=mapRef.current;
    if(mapProjection&&mapDiv){
      const end=mapProjection.fromLatLngToPoint(points[points.length-1]);
      const center=mapProjection.fromLatLngToPoint(map.current.getCenter());
      const scale=Math.pow(2,map.current.getZoom()||10);
      const width=mapDiv.clientWidth,height=mapDiv.clientHeight;
      const popupWidth=Math.min(390,Math.max(300,width-24)),popupHeight=330;
      const left=Math.max(12,Math.min(width-popupWidth-12,width/2+(end.x-center.x)*scale-popupWidth/2));
      const top=Math.max(76,Math.min(height-popupHeight-16,height/2+(end.y-center.y)*scale-popupHeight-20));
      setMapFormPosition({left,top});
    }else setMapFormPosition({left:18,top:78});
    setMapFormOpen(true);
    stopDraw();drawPath.current=[];setDrawCount(0);
    setMessage('Traçado concluído. Preencha os dados nesta janela do mapa para salvar.');
    window.setTimeout(()=>document.getElementById('map-draw-code')?.focus(),80);
  }
  function startDraw(targetKind=kind){
    if(!ready||!map.current){setMapNotice('O mapa ainda não está pronto para receber desenhos.');return;}
    stopDraw();
    if(pointPreview.current){pointPreview.current.setMap(null);pointPreview.current=null;}
    drawPath.current=[];setDrawCount(0);setGeometry(null);setKind(targetKind);setMapMode('desenhar');
    const shape=TYPES.find(t=>t[0]===targetKind)?.[2];
    if(!shape){setError('Tipo de elemento inválido para desenho: '+targetKind);return;}
    map.current.setOptions({disableDoubleClickZoom:true,draggableCursor:'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2728%27 height=%2728%27 viewBox=%270 0 28 28%27%3E%3Cpath d=%27M4 20.5 18.8 5.7l4 4L8 24.5 3 25z%27 fill=%27%23f59e0b%27 stroke=%27%231e293b%27 stroke-width=%271.5%27/%3E%3Cpath d=%27m18.8 5.7 2-2a2.8 2.8 0 0 1 4 4l-2 2z%27 fill=%27%23f8fafc%27 stroke=%27%231e293b%27 stroke-width=%271.5%27/%3E%3C/svg%3E") 3 24, crosshair',draggingCursor:'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2736%27 height=%2736%27 viewBox=%270 0 36 36%27%3E%3Cpath d=%27M12 32c-1.8 0-3.4-.9-4.3-2.4L2.8 21c-.9-1.6-.4-3.6 1.2-4.5 1.5-.9 3.5-.4 4.4 1l2.1 2.8V7.2a2.5 2.5 0 0 1 5 0v7.2-2.1a2.4 2.4 0 0 1 4.8 0v2-1a2.3 2.3 0 0 1 4.6 0v2-0.4a2.2 2.2 0 0 1 4.4 0v9.4c0 4.2-3.4 7.7-7.7 7.7z%27 fill=%27%23fff%27 stroke=%27%231e293b%27 stroke-width=%272%27 stroke-linejoin=%27round%27/%3E%3C/svg%3E") 12 18'});
    setMessage(shape==='point'?'Clique uma vez no mapa para posicionar '+(TYPES.find(t=>t[0]===targetKind)?.[1]||'o elemento')+'.':'Clique para marcar os pontos do percurso. Dê duplo clique ou use ✓ para concluir; use ↶ para remover o último ponto.');
    drawListener.current=map.current.addListener('click',ev=>{
      if(!ev?.latLng)return;
      if(shape==='point'){
        const coordinates=[ev.latLng.lng(),ev.latLng.lat()];
        setGeometry({type:'Point',coordinates});
        if(pointPreview.current)pointPreview.current.setMap(null);
        pointPreview.current=new window.google.maps.Marker({map:map.current,position:ev.latLng,title:'Novo '+targetKind,clickable:false,zIndex:9999,icon:{path:window.google.maps.SymbolPath.CIRCLE,scale:9,fillColor:'#16a34a',fillOpacity:1,strokeColor:'#ffffff',strokeWeight:3}});
        stopDraw();
        const projection=map.current?.getProjection?.(), mapDiv=mapRef.current;
        if(projection&&mapDiv){
          const point=projection.fromLatLngToPoint(ev.latLng),center=projection.fromLatLngToPoint(map.current.getCenter()),scale=Math.pow(2,map.current.getZoom()||10);
          const width=mapDiv.clientWidth,height=mapDiv.clientHeight,popupWidth=Math.min(390,Math.max(300,width-24)),popupHeight=390;
          const left=Math.max(12,Math.min(width-popupWidth-12,width/2+(point.x-center.x)*scale-popupWidth/2));
          const top=Math.max(76,Math.min(height-popupHeight-16,height/2+(point.y-center.y)*scale-popupHeight-20));
          setMapFormPosition({left,top});
        }else setMapFormPosition({left:18,top:78});
        setMapFormOpen(true);
        setMessage('Ponto marcado. Preencha os dados nesta janela do mapa para salvar.');
        window.setTimeout(()=>document.getElementById('map-draw-code')?.focus(),80);
      }else{
        drawPath.current.push(ev.latLng);setDrawCount(drawPath.current.length);
        if(previewLine.current)previewLine.current.setPath(drawPath.current);
        else previewLine.current=new window.google.maps.Polyline({map:map.current,path:drawPath.current,strokeColor:targetKind==='PTP_LINK'?'#a855f7':routeDrawColor,strokeWeight:Number(routeDrawWeight)||4,strokeOpacity:1,clickable:false,zIndex:9999});
        setMessage('Pontos marcados: '+drawPath.current.length+'. Duplo clique ou ✓ conclui; ↶ desfaz o último ponto.');
      }
    });
    if(shape==='line')drawFinishListener.current=window.google.maps.event.addListener(map.current,'dblclick',()=>{
      if(drawPath.current.length>2){const a=drawPath.current[drawPath.current.length-1],b=drawPath.current[drawPath.current.length-2];const dLat=(a.lat()-b.lat())*111320,dLng=(a.lng()-b.lng())*111320*Math.cos(a.lat()*Math.PI/180);if(Math.hypot(dLat,dLng)<2)drawPath.current.pop();}
      setDrawCount(drawPath.current.length);finishLine();
    });
  }
  function generateBoxCode(targetType=boxForm.box_type){
    const prefix=targetType==='CEO'?'CEO':'SUB';
    const used=[...assets,...spliceBoxes].map(a=>String(a.code||'').toUpperCase());
    let n=1,candidate='';
    do{candidate=prefix+'-'+String(n).padStart(3,'0');n++;}while(used.includes(candidate)&&n<100000);
    setBoxForm(old=>({...old,code:candidate}));
    return candidate;
  }
  function generateAssetCode(targetKind=kind){
    const prefixes={FIBER_CABLE:'FO',PTP_LINK:'PTP',POP:'POP',MPLS_DEVICE:'MPLS',DIO:'DIO',CEO:'CEO',SUB:'SUB',OTHER:'BACK'};
    const prefix=prefixes[targetKind]||'BACK';
    const used=assets.map(a=>String(a.code||'').toUpperCase());
    let n=1, candidate='';
    do{candidate=prefix+'-'+String(n).padStart(3,'0');n++;}while(used.includes(candidate)&&n<100000);
    setCode(candidate);return candidate;
  }
  async function editAsset(item){
    setAssetSaveFeedback({type:'',text:''});
    const p=item.properties||{};setEditingAsset(item);
    setAssetEditForm({code:item.code||'',name:item.name||'',fiber_count:Number(p.fiber_count||p.capacity||p.cto_capacity||24),element_subtype:p.element_subtype||'',notes:p.notes||item.notes||'',address:p.address||p.location_description||''});
  }
  function generateEditedAssetCode(){
    if(!editingAsset)return;
    const prefixes={FIBER_CABLE:'FO',PTP_LINK:'PTP',POP:'POP',MPLS_DEVICE:'MPLS',DIO:'DIO',CEO:'CEO',SUB:'SUB',OTHER:'BACK'};
    const prefix=prefixes[editingAsset.asset_type]||'BACK';
    const used=new Set(assets.filter(item=>item.id!==editingAsset.id).map(item=>String(item.code||'').trim().toUpperCase()));
    let n=1,candidate='';
    do{candidate=prefix+'-'+String(n).padStart(3,'0');n++;}while(used.has(candidate)&&n<100000);
    setAssetEditForm(old=>({...old,code:candidate}));
  }
  async function saveEditedAsset(){
    if(!editingAsset||!assetEditForm.code.trim()||!assetEditForm.name.trim()){
      setAssetSaveFeedback({type:'error',text:'Preencha o código e o nome antes de salvar.'});
      return;
    }
    setSaving(true);setError('');
    setAssetSaveFeedback({type:'pending',text:'Salvando configurações no servidor...'});
    try{
      const properties={
        ...(editingAsset.properties||{}),
        fiber_count:Number(assetEditForm.fiber_count)||24,
        capacity:Number(assetEditForm.fiber_count)||24,
        element_subtype:assetEditForm.element_subtype||undefined,
        notes:assetEditForm.notes||'',
        address:assetEditForm.address||''
      };
      const response=await apiFetch(API+'/api/v1/network/engineering/assets/'+encodeURIComponent(editingAsset.id),{
        method:'PATCH',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({code:assetEditForm.code.trim(),name:assetEditForm.name.trim(),properties})
      });
      const raw=await response.text();
      let result={};
      try{result=raw?JSON.parse(raw):{};}catch{result={detail:raw};}
      if(!response.ok)throw new Error(result.detail||result.message||('Erro HTTP '+response.status+' ao salvar.'));
      if(!result.id||String(result.id)!==String(editingAsset.id)){
        throw new Error('O servidor respondeu, mas não confirmou o ID do elemento atualizado. Resposta: '+raw.slice(0,180));
      }
      setAssetSaveFeedback({type:'success',text:'Configurações salvas com sucesso. Código: '+result.code+'.'});
      setMessage('Configurações do elemento '+result.code+' salvas.');
      await loadData();
      setEditingAsset(null);
    }catch(error){
      const detail=error?.message||'Falha desconhecida ao salvar as configurações.';
      setAssetSaveFeedback({type:'error',text:'Não foi possível salvar: '+detail});
      setError(detail);
    }finally{setSaving(false);}
  }

  async function renameSpliceBox(item){
    const currentName=String(item.name||item.code||'');
    const nextName=window.prompt('Digite o nome da caixa de emenda existente:',currentName);
    if(nextName===null)return;
    if(!nextName.trim()){setError('O nome da caixa de emenda não pode ficar vazio.');return;}
    try{
      const response=await apiFetch(API+'/api/v1/network/engineering/assets/'+encodeURIComponent(item.id),{
        method:'PATCH',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name:nextName.trim()})
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.detail||'Falha ao nomear caixa de emenda.');
      setMessage('Caixa de emenda nomeada: '+nextName.trim());
      await loadData();
    }catch(error){setError(error.message||'Falha ao nomear caixa de emenda.');}
  }

  async function saveAsset(){
    if(!geometry||!code.trim()||!name.trim()){setError('Informe código, nome e desenhe o elemento no mapa.');return;}
    setSaving(true);setError('');
    const props={...tech, element_subtype:drawSubtype||undefined, route_color:kind==='FIBER_CABLE'?routeDrawColor:undefined, route_weight:kind==='FIBER_CABLE'?Number(routeDrawWeight):undefined, fiber_count:['FIBER_CABLE','CEO','SUB'].includes(kind)?Number(tech.fiber_count||24):undefined, cto_capacity:tech.cto_capacity?Number(tech.cto_capacity):undefined, cto_used:tech.cto_used?Number(tech.cto_used):undefined};
    try{
      const r=await apiFetch(API+'/api/v1/network/engineering/assets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,name,asset_type:kind,geometry,properties:props})});
      const data=await r.json();if(!r.ok)throw new Error(data.detail||'Falha ao salvar elemento.');
      if(kind==='DIO'){
        const count=Math.max(1,Math.min(576,Number(dioForm.port_count)||24));
        const dioData={kind:'DIO_INVENTORY',asset_id:data.id,code,name,site:dioForm.site||tech.origin||'POP não informado',rack:dioForm.rack||'',position:dioForm.position||'',port_count:count,connector:dioForm.connector||'SC/APC',notes:dioForm.notes||tech.notes||'',geometry,ports:Array.from({length:count},(_,i)=>({number:i+1,connector:dioForm.connector||'SC/APC',status:'UNASSIGNED',fiber_id:null,device_id:null,device_port:null}))};
        const dr=await apiFetch(API+'/api/v1/network/engineering/documents',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({document_type:'GENERAL',title:code+' · '+name,data:dioData})});
        const dout=await dr.json();if(!dr.ok)throw new Error(dout.detail||'DIO marcado no mapa, mas falhou ao criar o inventário de portas. Verifique o cadastro antes de repetir.');
        setDioForm(old=>({...old,code:'',name:'',site:'',rack:'',position:'',notes:''}));
        setFiberTab('dios');
        setMessage('DIO '+code+' cadastrado no mapa e no inventário com '+count+' portas.');
      }else setMessage('Elemento salvo no inventário geográfico.');
      setGeometry(null);setDrawSubtype('');setMapFormOpen(false);if(pointPreview.current){pointPreview.current.setMap(null);pointPreview.current=null;}setCode('');setName('');await loadData();
    }catch(e){setError(e.message||'Falha ao salvar.');}finally{setSaving(false);}
  }

  async function saveBackboneRoute(){
    const stops=routeStops.map(s=>({...s,name:String(s.name||'').trim()}));
    if(!routeName.trim()||stops.length<2||stops.some(s=>!s.device_id||!s.name)){
      setError('Selecione pelo menos dois equipamentos MPLS importados do inventário Zabbix.');return;
    }
    setSaving(true);setError('');
    try{
      const r=await apiFetch(API+'/api/v1/network/engineering/documents',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({document_type:'BACKBONE',title:routeName.trim(),data:{kind:'BACKBONE_ROUTE',source:'ZABBIX_MPLS_INVENTORY',zabbix_read_only:true,stops}})});
      const out=await r.json();if(!r.ok)throw new Error(out.detail||'Falha ao salvar rota.');
      setMessage('Rota de backbone salva no inventário de engenharia. Você pode reabrir e criar uma nova versão quando precisar.');
      await loadData();
    }catch(e){setError(e.message||'Falha ao salvar rota.');}finally{setSaving(false);}
  }
  async function saveDocument(){
    setSaving(true);setError('');
    const data={...tech,network_type:'Backbone'};
    try{
      const r=await apiFetch(API+'/api/v1/network/engineering/documents'+(editingDocId?'/'+editingDocId+'/manage':''),{method:editingDocId?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({document_type:docType,title:name||('Documentação '+docType+' '+new Date().toLocaleDateString('pt-BR')),data})});
      const out=await r.json();if(!r.ok)throw new Error(out.detail||'Falha ao salvar documentação.');
      setMessage(editingDocId?'Ficha técnica atualizada com sucesso.':'Ficha técnica salva com sucesso.');setEditingDocId('');await loadData();
    }catch(e){setError(e.message||'Falha ao salvar ficha.');}finally{setSaving(false);}
  }
  function editEngineeringDocument(doc){
    setEditingDocId(doc.id);setDocType(doc.document_type);setName(doc.title||'');
    setTech({...emptyTech,...(doc.data||{})});
    document.getElementById('engineering-doc-form')?.scrollIntoView({behavior:'smooth',block:'start'});
    setMessage('Documento carregado para edição. Revise os campos e clique em Atualizar documentação.');
  }
  async function removeEngineeringDocument(doc){
    if(!window.confirm('Remover a documentação '+doc.title+'? Esta ação não poderá ser desfeita.'))return;
    setSaving(true);setError('');
    try{
      const response=await apiFetch(API+'/api/v1/network/engineering/documents/'+doc.id+'/manage',{method:'DELETE'});
      const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao remover documentação.');
      setMessage('Documentação removida com sucesso.');if(editingDocId===doc.id){setEditingDocId('');setTech(emptyTech);setName('');}
      await loadData();
    }catch(e){setError(e.message||'Falha ao remover documentação.');}finally{setSaving(false);}
  }
  async function loadKmzAsReference(){
    if(!file)return;setSaving(true);setError('');
    try{
      const body=new FormData();body.append('file',file);
      const response=await apiFetch(API+'/api/v1/network/engineering/reference/google-earth',{method:'POST',body});
      const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao carregar linhas de referência.');
      setReferenceLines(result.items||[]);setShowReferenceLines(true);
      setMessage((result.lines_count||0)+' linhas carregadas como referência visual. Nenhum ponto ou registro foi gravado no inventário.');
    }catch(e){setError(e.message||'Falha ao carregar referência KMZ.');}finally{setSaving(false);}
  }

  async function importKmz(){
    if(!file)return;
    setSaving(true);setError('');setImportProgress(0);setImportStatus('Preparando arquivo...');
    const body=new FormData();body.append('file',file);
    try{
      const out=await new Promise((resolve,reject)=>{
        const xhr=new XMLHttpRequest();
        xhr.open('POST',API+'/api/v1/network/import/google-earth?fiber_count='+tech.fiber_count);
        xhr.upload.onprogress=(event)=>{
          if(event.lengthComputable){
            const percent=Math.min(90,Math.round((event.loaded/event.total)*90));
            setImportProgress(percent);
            setImportStatus(percent>=90?'Arquivo enviado. Processando e gravando no banco...':'Enviando KMZ: '+percent+'%');
          }
        };
        xhr.upload.onload=()=>{setImportProgress(92);setImportStatus('Arquivo recebido. Validando e importando os elementos...');};
        xhr.onerror=()=>reject(new Error('Falha de comunicação durante o envio do KMZ.'));
        xhr.onload=()=>{
          let result={};try{result=JSON.parse(xhr.responseText||'{}');}catch(_){}
          if(xhr.status<200||xhr.status>=300)reject(new Error(result.detail||'Falha na importação KMZ.'));
          else resolve(result);
        };
        xhr.send(body);
      });
      setImportProgress(100);setImportStatus('Importação concluída com sucesso · 100%');
      setMessage('Importação concluída: '+out.pontos_importados+' pontos e '+out.linhas_importadas+' linhas. '+(out.elementos_atualizados||0)+' elementos atualizados.');
      setFile(null);await loadData();
    }catch(e){setImportStatus('Falha na importação');setError(e.message||'Falha na importação KMZ.');}
    finally{setSaving(false);}
  }

  async function removeImportedKmz(){
    if(!window.confirm('Remover todos os elementos importados por KMZ/KML e os arquivos KMZ armazenados? Isso NÃO apaga os demais cadastros manuais, POPs, equipamentos ou configurações do SL Monitor.'))return;
    setSaving(true);setError('');
    try{
      const response=await apiFetch(API+'/api/v1/network/import/google-earth',{method:'DELETE'});
      const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao remover importações KMZ.');
      setReferenceLines([]);setShowReferenceLines(false);
      referenceOverlays.current.forEach(line=>line.setMap(null));referenceOverlays.current=[];
      setImportProgress(0);setImportStatus('');
      setMessage('Importações removidas: '+(result.assets_deleted||0)+' elementos e '+(result.sources_deleted||0)+' arquivos KMZ/KML. Os demais dados do SL Monitor foram preservados.');
      await loadData();
    }catch(e){setError(e.message||'Falha ao remover importações KMZ.');}
    finally{setSaving(false);}
  }


  const ceoAssets=assets.filter(a=>['CEO','SPLICE_BOX','CTO','MANHOLE','SUB'].includes(a.asset_type)||((a.asset_type==='OTHER'||!a.asset_type)&&/CEO|CAIXA.?EMENDA|CAIXA.?SUB|SPLICE.?BOX|MANHOLE|(^|[^A-Z])SUB([^A-Z]|$)/i.test(String(a.code)+' '+String(a.name)+' '+JSON.stringify(a.properties||{}))));
  const fiberColors=['#168447','#f0d51b','#f4f4f4','#1769d2','#e53935','#7b3fb4','#8b5a2b','#ed8ac7','#252525','#858585','#f28c28','#25b9c5'];
  const fiberColorNames=['Verde','Amarelo','Branco','Azul','Vermelho','Violeta','Marrom','Rosa','Preto','Cinza','Laranja','Aqua'];
  const ceoStatuses=[['CONNECTED','Conectada','#159957'],['BROKEN','Rompida','#dc3545'],['SUSPECT','Suspeita','#e4aa18'],['SPARE','Reserva','#8b929a'],['UNKNOWN','Não verificada','#a0a0a0']];
  function selectCeo(id){
    setSelectedCeoId(id);
    const saved=ceoPlans.find(p=>p.asset_id===id);
    if(saved?.data){const d=saved.data;setCeoPlan({fiber_count:d.fiber_count||12,tray_count:d.tray_count||1,notes:d.notes||'',branches:Array.isArray(d.branches)?d.branches:[],fibers:Array.from({length:d.fiber_count||12},(_,i)=>({number:i+1,status:'UNKNOWN',...(d.fibers||[]).find(f=>f.number===i+1)}))});}
    else setCeoPlan({fiber_count:12,tray_count:1,notes:'',branches:[],fibers:Array.from({length:12},(_,i)=>({number:i+1,status:'UNKNOWN',cable_in:'',fiber_in:'',cable_out:'',fiber_out:'',splice_notes:''}))});
  }
  function changeCeoFiberCount(count){
    setCeoPlan(old=>({ ...old, fiber_count:count, fibers:Array.from({length:count},(_,i)=>old.fibers?.[i]||({number:i+1,status:'UNKNOWN',cable_in:'',fiber_in:'',cable_out:'',fiber_out:'',splice_notes:''})) }));
  }
  async function savePhysicalConnection(){
    if(!topologyForm.code.trim()||!topologyForm.name.trim()||!topologyForm.from_asset_id||!topologyForm.to_asset_id){setError('Informe código, nome, origem e destino.');return;}
    setSaving(true);setError('');
    try{
      const payload={...topologyForm,from_fiber:topologyForm.from_fiber?Number(topologyForm.from_fiber):null,to_fiber:topologyForm.to_fiber?Number(topologyForm.to_fiber):null,cable_asset_id:topologyForm.cable_asset_id||null,fiber_cable_id:topologyForm.fiber_cable_id||null};
      const response=await apiFetch(API+'/api/v1/network/engineering/topology/connections',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao salvar conexão física.');
      setTopologyForm({code:'',name:'',connection_type:'FIBER',from_asset_id:'',from_port:'',from_fiber:'',to_asset_id:'',to_port:'',to_fiber:'',cable_asset_id:'',fiber_cable_id:'',validation_status:'PENDING',notes:''});
      setMessage('Conexão física cadastrada.');await loadData();
    }catch(e){setError(e.message||'Falha ao salvar conexão física.');}finally{setSaving(false);}
  }
  async function tracePhysicalRoute(){
    if(!traceFrom||!traceTo){setError('Selecione a origem e o destino para traçar o caminho.');return;}
    if(traceFrom===traceTo){setError('Origem e destino precisam ser diferentes.');return;}
    setTracingRoute(true);setError('');setTracedRoute(null);
    try{
      const query=new URLSearchParams({from_asset_id:traceFrom,to_asset_id:traceTo});
      const response=await apiFetch(API+'/api/v1/network/engineering/topology/trace?'+query.toString());
      const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao traçar caminho físico.');
      setTracedRoute(result);
      setMessage(result.found?'Caminho físico encontrado com '+result.segment_count+' conexão(ões).':'Nenhum caminho cadastrado entre os ativos.');
    }catch(e){setError(e.message||'Falha ao traçar caminho físico.');}finally{setTracingRoute(false);}
  }
  async function removePhysicalConnection(id){
    if(!window.confirm('Remover esta conexão física?'))return;
    try{const response=await apiFetch(API+'/api/v1/network/engineering/topology/connections/'+id,{method:'DELETE'});const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao remover conexão.');setMessage('Conexão removida.');await loadData();}
    catch(e){setError(e.message||'Falha ao remover conexão.');}
  }
  async function fetchCeoSfpPower(fiberNumber,direction){
    const fiber=ceoPlan.fibers.find(x=>x.number===fiberNumber);
    const itemId=direction==='RX'?fiber?.sfp_rx_itemid:fiber?.sfp_tx_itemid;
    if(!itemId){setError('Selecione primeiro o item '+direction+' do SFP no Zabbix.');return;}
    setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===fiberNumber?{...x,[direction==='RX'?'sfp_rx_loading':'sfp_tx_loading']:true}:x)}));
    setError('');
    try{
      const response=await apiFetch(API+'/api/v1/integrations/zabbix/optical-items');
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||'Não foi possível consultar a potência no Zabbix.');
      const item=(data.items||[]).find(x=>String(x.itemid)===String(itemId));
      if(!item)throw new Error('O item selecionado não retornou leitura. Verifique o vínculo no Zabbix.');
      const raw=Number(String(item.lastvalue??'').replace(',','.'));
      if(!Number.isFinite(raw))throw new Error('O Zabbix não retornou um valor numérico para este item.');
      const value=String(item.units||'').toLowerCase()==='w'?10*Math.log10(raw*1000):raw;
      setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===fiberNumber?{...x,[direction==='RX'?'sfp_rx_dbm':'sfp_tx_dbm']:Number(value.toFixed(2)),[direction==='RX'?'sfp_rx_clock':'sfp_tx_clock']:item.lastclock||null,[direction==='RX'?'sfp_rx_loading':'sfp_tx_loading']:false}:x)}));
      setMessage('Potência '+direction+' atualizada: '+value.toFixed(2)+' dBm');
    }catch(error){
      setError(error.message||'Falha ao buscar potência no Zabbix.');
      setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===fiberNumber?{...x,[direction==='RX'?'sfp_rx_loading':'sfp_tx_loading']:false}:x)}));
    }
  }

  async function saveCeoPlan(){
    const ceo=ceoAssets.find(a=>a.id===selectedCeoId);
    if(!ceo){setError('Selecione uma caixa de emenda importada do KMZ.');return;}
    const destinations=ceoPlan.fibers.filter(f=>f.cable_out&&f.fiber_out).map(f=>String(f.cable_out)+'#'+String(f.fiber_out));
    if(new Set(destinations).size!==destinations.length){setError('Existe fibra de saída duplicada no mesmo cabo. Revise as fusões antes de salvar.');return;}
    const invalid=ceoPlan.fibers.find(f=>f.cable_out&&(!f.fiber_out||Number(f.fiber_out)<1||Number(f.fiber_out)>12));
    if(invalid){setError('Informe uma fibra de destino entre 1 e 12 para a FO '+invalid.number+'.');return;}
    setSaving(true);setError('');
    try{
      const planToSave={...ceoPlan,fibers:ceoPlan.fibers.map((fiber,index)=>({...fiber,
        fusion_id:String(fiber.fusion_id||'').trim()||(ceo.code||'CEO')+'-B'+String(Math.floor(index/(ceoPlan.fiber_count/ceoPlan.tray_count))+1).padStart(2,'0')+'-FO'+String(fiber.number).padStart(2,'0'),
        splice_loss_db:fiber.splice_loss_db===''||fiber.splice_loss_db==null?null:Number(fiber.splice_loss_db),
        sfp_rx_dbm:fiber.sfp_rx_dbm===''||fiber.sfp_rx_dbm==null?null:Number(fiber.sfp_rx_dbm),
        sfp_tx_dbm:fiber.sfp_tx_dbm===''||fiber.sfp_tx_dbm==null?null:Number(fiber.sfp_tx_dbm)
      }))};
      const response=await apiFetch(API+'/api/v1/network/engineering/fiber/ceo-plans',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({asset_id:ceo.id,title:'Plano de fusão - '+ceo.code+' - '+ceo.name,data:planToSave})});
      const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao salvar plano da caixa de emenda.');
      const branchSummary=(planToSave.branches||[]).map(b=>b.name+' ('+b.cable_code+'): entrada FO '+b.input_start+'–'+(b.input_start+b.fiber_count-1)+' → saída FO '+b.output_start+'–'+(b.output_start+b.fiber_count-1)).join(' | ');
      const mapped=(planToSave.fibers||[]).filter(f=>f.cable_out&&f.fiber_out).length;
      setMessage('APLICADO E SALVO COM SUCESSO — '+ceo.code+' · '+(planToSave.branches||[]).length+' derivação(ões) · '+mapped+' fusão(ões) identificada(s). '+(branchSummary?'Derivações: '+branchSummary:'Nenhuma derivação cadastrada neste plano.'));
      await loadData();
    }catch(e){setError(e.message||'Falha ao salvar plano de fusão.');}finally{setSaving(false);}
  }


  async function loadOpticalPorts(side,deviceId){
    if(!deviceId){if(side==='a')setOpticalPortsA([]);else setOpticalPortsB([]);return;}
    try{
      const r=await apiFetch(API+'/api/v1/network/devices/'+deviceId+'/ports');
      const out=await r.json();if(!r.ok)throw new Error(out.detail||'Falha ao carregar portas.');
      const ports=(out.items||[]).filter(p=>/SFP|FIBER|OPTICAL|ETHERNET|10G|25G|100G/i.test((p.port_type||'')+' '+(p.port_name||'')+' '+(p.description||'')));
      if(side==='a')setOpticalPortsA(ports);else setOpticalPortsB(ports);
    }catch(e){setError(e.message||'Falha ao carregar portas do switch.');}
  }
  async function saveOpticalLink(){
    const required=['code','name','site_a_id','site_b_id','device_a_id','port_a_id','device_b_id','port_b_id'];
    if(required.some(k=>!String(opticalForm[k]||'').trim())){setError('Preencha código, nome, POPs, switches e portas SFP das duas pontas.');return;}
    setSaving(true);setError('');
    const payload={...opticalForm,capacity_mbps:opticalForm.capacity_mbps?Number(opticalForm.capacity_mbps):null,
      fiber_number:opticalForm.fiber_number?Number(opticalForm.fiber_number):null,
      wavelength_nm_a:opticalForm.wavelength_nm_a?Number(opticalForm.wavelength_nm_a):null,
      wavelength_nm_b:opticalForm.wavelength_nm_b?Number(opticalForm.wavelength_nm_b):null};
    try{
      const r=await apiFetch(API+'/api/v1/network/engineering/fiber/optical-links',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const out=await r.json();if(!r.ok)throw new Error(out.detail||'Falha ao cadastrar enlace óptico.');
      setMessage('Enlace óptico cadastrado. As portas SFP ficaram reservadas para este enlace.');
      setOpticalForm({code:'',name:'',site_a_id:'',site_b_id:'',device_a_id:'',port_a_id:'',device_b_id:'',port_b_id:'',capacity_mbps:10000,fiber_number:'',fiber_color:'',module_type_a:'SFP+',module_type_b:'SFP+',module_speed_a:'10G',module_speed_b:'10G',module_vendor_a:'',module_vendor_b:'',wavelength_nm_a:1310,wavelength_nm_b:1310,operational_status:'PLANNED',notes:''});
      setOpticalPortsA([]);setOpticalPortsB([]);await loadData();
    }catch(e){setError(e.message||'Falha ao cadastrar enlace.');}finally{setSaving(false);}
  }


  async function saveFiberMonitoring(){
    const required=['link_id','asset_id','rx_itemid_a','rx_itemid_b','degraded_threshold_a','critical_threshold_a','degraded_threshold_b','critical_threshold_b'];
    if(required.some(k=>String(monitorForm[k]??'').trim()==='')){setError('Selecione o traçado, as duas leituras RX e os quatro limites dBm.');return;}
    const payload={...monitorForm,degraded_threshold_a:Number(monitorForm.degraded_threshold_a),critical_threshold_a:Number(monitorForm.critical_threshold_a),degraded_threshold_b:Number(monitorForm.degraded_threshold_b),critical_threshold_b:Number(monitorForm.critical_threshold_b)};
    ['tx_itemid_a','tx_itemid_b','temperature_itemid_a','temperature_itemid_b','voltage_itemid_a','voltage_itemid_b','bias_current_itemid_a','bias_current_itemid_b'].forEach(key=>{payload[key]=payload[key]||null;});
    setSaving(true);setError('');
    try{
      const response=await apiFetch(API+'/api/v1/network/engineering/fiber/optical-links/'+monitorForm.link_id+'/monitoring',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json();if(!response.ok)throw new Error(result.detail||'Falha ao configurar monitoramento RX.');
      setMessage('Traçado associado ao enlace SFP. O estado será calculado com as leituras RX do Zabbix.');
      const statusResponse=await apiFetch(API+'/api/v1/network/engineering/fiber/monitoring/status');
      const statusData=await statusResponse.json();if(statusResponse.ok)setFiberMonitorStatuses(statusData.items||[]);
      await loadData();
    }catch(e){setError(e.message||'Falha ao configurar monitoramento.');}finally{setSaving(false);}
  }

  async function submitFiber(path,form,reset,required){
    if(required.some(k=>!String(form[k]??'').trim())){setError('Preencha os campos obrigatórios.');return;}
    setSaving(true);setError('');
    try{const r=await apiFetch(API+'/api/v1/network/engineering/fiber/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(form)});
      const out=await r.json();if(!r.ok)throw new Error(out.detail||'Falha ao salvar registro.');
      reset();setMessage('Registro de fibra salvo com sucesso.');await loadData();
    }catch(e){setError(e.message||'Falha ao salvar.');}finally{setSaving(false);}
  }
  const set=(key,value)=>setTech(old=>({...old,[key]:value}));
  const line=TYPES.find(t=>t[0]===kind)?.[2]==='line';
  const ptp=kind==='PTP_LINK'||docType==='PTP';
  const layerItems=[['POPs / datacenters','POP','▤'],['Equipamentos MPLS','MPLS_DEVICE','▥'],['DIOs','DIO','▤'],['Caixas de emenda','CEO','♧'],['Caixas subterrâneas','SUB','▤'],['Cabos de fibra','FIBER_CABLE','◎'],['Enlaces PTP','PTP_LINK','⌁'],['Outros elementos','OTHER','•']];
  const regionOptions=[...new Set(assets.map(a=>String(a?.properties?.original_folder||a?.properties?.classification||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const toolButtonStyle={display:'inline-flex',alignItems:'center',justifyContent:'center',gap:7,minHeight:40,padding:'8px 12px',border:'1px solid #cbd5e1',borderRadius:9,background:'#f8fafc',color:'#1e293b',fontSize:13,fontWeight:650,whiteSpace:'nowrap',cursor:'pointer'};
  const toggleLayer=(type)=>setVisibleLayers(old=>({...old,[type]:!old[type]}));
  const applyFavorite=(v)=>{setFavoriteView(v);const all={POP:true,MPLS_DEVICE:true,DIO:true,CEO:true,SUB:true,FIBER_CABLE:true,PTP_LINK:true,RADIO:false,OTHER:true};const next=v==='ptp'?{...all,FIBER_CABLE:false,DIO:false,CEO:false,SUB:false}:v==='sites'?{...all,FIBER_CABLE:false,PTP_LINK:false}:all;setVisibleLayers(next);};
  return <div className="panel module-view engineering">
    <div className="panel-head"><div><h2>Documentação de Backbone</h2><p>Inventário físico, rotas, fibras, caixas, DIOs, fusões e integração Zabbix</p></div><div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}><span className="tag">BACKBONE • FIBRA • MPLS • {MAP_PROVIDERS.find(p=>p.id===mapSettings.provider)?.name||'OpenStreetMap'}</span><button type="button" className="refresh" onClick={onBack} aria-label="Voltar ao menu principal">← Menu principal</button></div></div>
    <nav aria-label="Ordem de cadastro da engenharia" className="engineering-side-menu">
      <div className="engineering-side-menu-title">ORDEM DE CADASTRO DA REDE</div>
      <p className="engineering-side-menu-hint">Siga as etapas na sequência. Cada etapa prepara os dados para a próxima.</p>
      {[
        {step:'1',label:'Importar KMZ / mapa base',items:[['Importar arquivo KMZ/KML','#engineering-import',''],['Conferir elementos importados','#engineering-records','']]},
        {step:'2',label:'POPs e equipamentos',items:[['Cadastrar POP, switch e MPLS','#engineering-grid',''],['Consultar equipamentos cadastrados','#engineering-records','']]},
        {step:'3',label:'Rotas de backbone',items:[['Montar rota entre equipamentos','#backbone-routes',''],['Consultar rotas cadastradas','#backbone-routes','']]},
        {step:'4',label:'Cabos e fibras ópticas',items:[['Cadastrar cabos e capacidade','#fiber-inventory','cabos'],['Consultar topologia física','#fiber-inventory','topologia']]},
        {step:'5',label:'CEOs e caixas subterrâneas',items:[['Cadastrar / localizar caixas','#engineering-grid',''],['Abrir plano de emendas','#ceo-fusion-plans','']]},
        {step:'6',label:'DIOs e distribuição',items:[['Cadastrar DIOs e portas','#fiber-inventory','dios']]},
        {step:'7',label:'Fusões e bandejas',items:[['Registrar fusões ópticas','#fiber-inventory','fusoes'],['Organizar plano de fusão','#ceo-fusion-plans','']]},
        {step:'8',label:'Conexões e topologia',items:[['Vincular fibras, caixas e equipamentos','#fiber-inventory','topologia']]},
        {step:'9',label:'SFP e enlaces ópticos',items:[['Cadastrar enlaces e portas SFP','#fiber-inventory','enlaces']]},
        {step:'10',label:'Conferência do inventário',items:[['Consultar todos os elementos','#engineering-records',''],['Atualizar dados do inventário','#engineering-records','']]}
      ].map(group=><details className="engineering-menu-group" key={group.step}>
        <summary title={({'Importar KMZ / mapa base':'Primeiro importe o traçado de referência para orientar os cadastros no mapa.','POPs e equipamentos':'Cadastre os locais e equipamentos ativos antes de associar portas e enlaces.','Rotas de backbone':'Organize o caminho lógico entre os equipamentos e POPs cadastrados.','Cabos e fibras ópticas':'Cadastre os cabos físicos e a quantidade de fibras que serão usadas nas conexões.','CEOs e caixas subterrâneas':'Cadastre as caixas nos pontos do traçado antes de registrar as emendas.','DIOs e distribuição':'Cadastre os distribuidores, localização e portas para associar as fibras.','Fusões e bandejas':'Registre as emendas entre fibras e organize as bandejas das caixas.','Conexões e topologia':'Ligue os elementos cadastrados para formar o caminho físico completo.','SFP e enlaces ópticos':'Associe as portas dos switches e módulos SFP às duas pontas do enlace.','Conferência do inventário':'Revise os registros e confirme se os vínculos estão completos.'})[group.label]}><span className="engineering-menu-step">{group.step}</span><span className="engineering-menu-label">{group.label}</span><span className="engineering-menu-plus" aria-hidden="true">+</span></summary>
        <div className="engineering-menu-subitems">{group.items.map(([label,target,tab],index)=><button key={label+index} type="button" title={label} onClick={()=>{if(tab)setFiberTab(tab);document.querySelector(target)?.scrollIntoView({behavior:'smooth',block:'start'});}}>{label}</button>)}</div>
      </details>)}
    </nav>
    <section className="sl-backbone-dashboard" aria-label="Resumo operacional do backbone">
      <div className="sl-backbone-heading"><div><span>SEM LIMITE TELECOM</span><h3>Central de Monitoramento de Fibra</h3><small>Visão geográfica e operacional da infraestrutura</small></div><button type="button" onClick={loadData} title="Atualizar dados do monitoramento">↻ Atualizar</button></div>
      <div className="sl-backbone-kpis">
        <article className="sl-kpi sl-kpi-online"><span>ELEMENTOS CADASTRADOS</span><strong>{assets.length}</strong><small>Inventário de backbone</small></article>
        <article className="sl-kpi sl-kpi-fault"><span>ALARMES ÓPTICOS</span><strong>{fiberAlerts.filter(a=>a.event_status==='OPEN').length}</strong><small>Ocorrências em aberto</small></article>
        <article className="sl-kpi sl-kpi-pop"><span>POPs / SITES</span><strong>{opticalSites.length||assets.filter(a=>a.asset_type==='POP').length}</strong><small>Locais cadastrados</small></article>
        <article className="sl-kpi sl-kpi-links"><span>ENLACES ÓPTICOS</span><strong>{opticalLinks.length}</strong><small>Links registrados</small></article>
      </div>
    </section>
    <div className="engineering-workspace"><button type="button" className="mobile-engineering-menu" aria-expanded={filtersOpen} aria-controls="engineering-layer-drawer" onClick={()=>{setFiltersOpen(v=>{const next=!v;setMobileMenuOpen(next);return next;});}}>{filtersOpen?<X size={19}/>:<Menu size={19}/>} {filtersOpen?"Fechar camadas":"Camadas e filtros"}</button><aside className="engineering-filter-rail"><button title="Abrir ou fechar camadas e filtros" aria-label="Abrir ou fechar camadas e filtros" onClick={()=>setFiltersOpen(v=>{const next=!v;setMobileMenuOpen(next);return next;})}>☷</button><button title="Mapa">◎</button><button title="Inventário" onClick={()=>document.getElementById('engineering-records')?.scrollIntoView({behavior:'smooth'})}>▦</button><button title="Ferramentas" onClick={()=>document.getElementById('engineering-tools')?.scrollIntoView({behavior:'smooth'})}>⚒</button></aside>{filtersOpen&&<aside id="engineering-layer-drawer" className={"engineering-filters"+(filtersOpen?" mobile-open":"")}><header><b>Camadas e filtros</b><button onClick={()=>{setFiltersOpen(false);setMobileMenuOpen(false);}}>‹</button></header><label>Buscar elemento<input value={projectSearch} onChange={e=>setProjectSearch(e.target.value)} placeholder="Nome, código ou projeto..."/></label><label>Região / pasta KMZ<select value={selectedRegion} onChange={e=>setSelectedRegion(e.target.value)}><option value="all">Todas as regiões</option>{regionOptions.map(region=><option key={region} value={region}>{region}</option>)}</select></label><label>Visões favoritas<select value={favoriteView} onChange={e=>applyFavorite(e.target.value)}><option value="all">Visão geral</option><option value="ptp">Ponto a ponto</option><option value="sites">Sites e POPs</option></select></label><div className="engineering-layer-list">{layerItems.map(([label,type,icon])=><label className="engineering-layer" key={label}><span className="engineering-layer-icon">{icon}</span><span>{label}</span><input aria-label={'Exibir '+label} type="checkbox" checked={visibleLayers[type]!==false} onChange={()=>toggleLayer(type)}/></label>)}</div><div className="engineering-layer-list"><label className="engineering-layer"><span className="engineering-layer-icon">━</span><span>Linhas de referência KMZ ({referenceLines.length})</span><input type="checkbox" checked={showReferenceLines} onChange={e=>setShowReferenceLines(e.target.checked)}/></label></div></aside>}<div className="engineering-map-area"><div className="sl-map-toolbar" role="toolbar" aria-label="Ferramentas principais do mapa" style={{position:"absolute",left:toolbarPosition.left,top:toolbarPosition.top,bottom:"auto",right:"auto",zIndex:50,touchAction:"none"}}><button type="button" className="sl-map-toolbar-grip" title="Arraste para mover a barra" aria-label="Mover barra de ferramentas" onPointerDown={beginToolbarDrag} style={{cursor:"move",touchAction:"none",padding:"8px 10px",border:0,borderRight:"1px solid #cbd5e1",background:"transparent",color:"#64748b",fontSize:18}}>⠿</button>
  <div className="sl-map-mode-group">
    <button type="button" className={mapMode==="visualizar"?"active":""} onClick={()=>{stopDraw();setMapMode("visualizar");setMessage("Modo de visualização ativado.");}}><MousePointer2 size={17}/> <span>Selecionar</span></button>
    <button type="button" className={mapMode==="editar"?"active":""} onClick={()=>{stopDraw();cancelMapEdit();setMapMode("editar");setMessage("Clique em um cabo para editar o traçado.");}}><span className="sl-toolbar-pencil">✎</span><span>Editar</span></button>
    <button type="button" className={mapMode==="desenhar"&&kind==="FIBER_CABLE"?"active":""} disabled={!ready} onClick={()=>{setKind("FIBER_CABLE");startDraw("FIBER_CABLE");}}><Pencil size={17}/><span>Desenhar fibra</span></button>
    <button type="button" className={mapMode==="desenhar"&&kind==="PTP_LINK"?"active":""} disabled={!ready} onClick={()=>{setKind("PTP_LINK");startDraw("PTP_LINK");}}><Route size={17}/><span>Enlace PTP</span></button>
  </div>
  <details className="sl-map-more-tools"><summary>Mais elementos <ChevronDown size={14}/></summary><div className="sl-map-more-menu">
    <button type="button" onClick={e=>{e.currentTarget.closest("details").open=false;setDrawSubtype("");setKind("CEO");generateAssetCode("CEO");startDraw("CEO");}}><Box size={15}/> CEO</button>
    <button type="button" onClick={e=>{e.currentTarget.closest("details").open=false;setDrawSubtype("");setKind("SUB");generateAssetCode("SUB");startDraw("SUB");}}><Warehouse size={15}/> Caixa subterrânea</button>
    <button type="button" onClick={e=>{e.currentTarget.closest("details").open=false;setDrawSubtype("");setKind("DIO");generateAssetCode("DIO");setDioForm(old=>({...old,code:"",name:"",port_count:old.port_count||24,connector:old.connector||"SC/APC"}));startDraw("DIO");}}><Network size={15}/> DIO</button>
    <button type="button" onClick={e=>{e.currentTarget.closest("details").open=false;setDrawSubtype("");setKind("POP");generateAssetCode("POP");startDraw("POP");}}><Server size={15}/> POP / datacenter</button>
    <button type="button" onClick={e=>{e.currentTarget.closest("details").open=false;setDrawSubtype("");setKind("MPLS_DEVICE");generateAssetCode("MPLS_DEVICE");startDraw("MPLS_DEVICE");}}><Network size={15}/> Equipamento MPLS</button>
    <button type="button" onClick={e=>{e.currentTarget.closest("details").open=false;setDrawSubtype("POSTE");setKind("OTHER");generateAssetCode("OTHER");startDraw("OTHER");}}><MapPin size={15}/> Poste</button>
    <button type="button" onClick={e=>{e.currentTarget.closest("details").open=false;setDrawSubtype("ONU");setKind("OTHER");generateAssetCode("OTHER");startDraw("OTHER");}}><Server size={15}/> ONU</button>
  </div></details>
  {mapMode==="desenhar"&&kind==="FIBER_CABLE"&&<div className="sl-map-cable-settings">
    <label>Capacidade <select value={tech.fiber_count||24} onChange={e=>setTech(old=>({...old,fiber_count:Number(e.target.value)}))}>{[12,24,36,48,72,96,144,288].map(n=><option key={n} value={n}>{n}FO</option>)}</select></label>
    <label>Cor <input aria-label="Cor do cabo" type="color" value={routeDrawColor} onChange={e=>setRouteDrawColor(e.target.value)}/></label>
  </div>}
  {mapMode==="desenhar"&&<div className="sl-map-draw-actions"><span>{TYPES.find(t=>t[0]===kind)?.[1]||"Elemento"}{drawCount>0?" · "+drawCount+" pontos":""}</span>{drawCount>0&&<><button type="button" onClick={undoLastVertex}>↶ Desfazer ponto</button><button type="button" onClick={cancelDrawing}>Cancelar</button>{TYPES.find(t=>t[0]===kind)?.[2]==="line"&&<button type="button" className="finish-drawing" onClick={finishLine}><Check size={15}/> Concluir</button>}</>}</div>}
</div>
<div className="fiberdocs-top-tools map-tools-vertical sl-map-legacy-tools sl-map-element-search" aria-label="Ferramentas adicionais do mapa" style={{"--sl-search-left":elementSearchPosition.left+"px","--sl-search-top":elementSearchPosition.top+"px",right:"auto",transform:"none",touchAction:"none"}}>
<button type="button" title="Arraste para mover; clique para buscar elemento" aria-label="Mover ou buscar elemento cadastrado" onPointerDown={beginElementSearchDrag} onPointerMove={moveElementSearchDrag} onPointerUp={endElementSearchDrag} onPointerCancel={endElementSearchDrag} onClick={()=>{if(elementSearchMoved.current){elementSearchMoved.current=false;return;}setToolPanel("Buscar elemento");}} style={{cursor:"move",touchAction:"none"}}><Search size={18}/></button>
</div><div className="engineering-map" ref={mapRef}/>
{mapFormOpen&&geometry&&(geometry.type==="LineString"||geometry.type==="Point")&&<div className="sl-map-draw-form" style={{left:mapFormPosition.left,top:mapFormPosition.top}} role="dialog" aria-label="Cadastrar fibra no mapa">
  <header><div><b><MapPin size={16}/> Cadastro no mapa</b><small>{drawSubtype||TYPES.find(t=>t[0]===kind)?.[1]||"Elemento"} · Preencha sem sair do mapa</small></div><button type="button" aria-label="Fechar formulário" onClick={()=>setMapFormOpen(false)}>×</button></header>
  <div className="sl-map-draw-form-body">
    <label>Código<input id="map-draw-code" value={code} onChange={e=>setCode(e.target.value)} placeholder="Ex.: FO-001"/></label>
    <label>Nome do elemento<input value={name} onChange={e=>setName(e.target.value)} placeholder="Nome do elemento"/></label>
    {["CEO","SUB"].includes(kind)&&<label>Capacidade de fibras<select value={tech.fiber_count||24} onChange={e=>set("fiber_count",e.target.value)}>{[12,24,36,48,60,72,96,144,288].map(n=><option key={n} value={n}>{n} fibras</option>)}</select></label>}
    {kind==="FIBER_CABLE"&&<div className="sl-map-draw-form-row">
      <label>Fibras<select value={tech.fiber_count} onChange={e=>set("fiber_count",e.target.value)}>{[12,24,36,48,60,72,96,144,288].map(n=><option key={n} value={n}>{n}FO</option>)}</select></label>
      <label>Tipo de cabo<select value={tech.cable_type} onChange={e=>set("cable_type",e.target.value)}>{["ASU/ADSS","AS","ASU","Dielétrico","Figura 8","Subterrâneo","Drop"].map(v=><option key={v}>{v}</option>)}</select></label>
    </div>}
    {kind==="DIO"&&<div className="sl-map-draw-form-row"><label>POP / Datacenter<input value={dioForm.site} onChange={e=>setDioForm(old=>({...old,site:e.target.value}))} placeholder="POP Guarulhos"/></label><label>Rack<input value={dioForm.rack} onChange={e=>setDioForm(old=>({...old,rack:e.target.value}))} placeholder="Rack A01"/></label><label>Portas<input type="number" min="1" max="576" value={dioForm.port_count} onChange={e=>setDioForm(old=>({...old,port_count:Number(e.target.value)}))}/></label><label>Conector<select value={dioForm.connector} onChange={e=>setDioForm(old=>({...old,connector:e.target.value}))}>{["SC/APC","SC/UPC","LC/UPC","LC/APC","E2000/APC","Outro"].map(v=><option key={v}>{v}</option>)}</select></label></div>}
    <label>Observações<textarea rows={2} value={tech.notes} onChange={e=>set("notes",e.target.value)} placeholder="Informações adicionais (opcional)"/></label>
  </div>
  <footer><button type="button" className="sl-map-draw-cancel" onClick={()=>{setMapFormOpen(false);setMessage("Cadastro fechado. O traçado continua capturado e pode ser salvo depois.");}}>Fechar</button><button type="button" className="sl-map-draw-save" disabled={saving||!code.trim()||!name.trim()||(kind==="DIO"&&!dioForm.site.trim())} onClick={saveAsset}><Save size={15}/>{saving?"Salvando...":"Salvar no mapa"}</button></footer>
</div>}
{mapMode==="editar"&&<div style={{position:"absolute",top:12,left:58,zIndex:20,display:"flex",alignItems:"center",gap:10,background:"rgba(255,255,255,.96)",color:"#172033",padding:"7px 10px",borderRadius:8,boxShadow:"0 2px 10px rgba(0,0,0,.18)",fontSize:12}}><b>{selectedEdit?(selectedEdit.code||selectedEdit.name):"Modo de edição"}</b><span>{selectedEdit?"Arraste a linha ou os pontos":"Selecione um cabo no mapa"}</span>{selectedEdit&&<><button type="button" onClick={saveMapEdit}>Salvar</button><button type="button" onClick={undoMapEdit}>Desfazer</button><button type="button" onClick={cancelMapEdit}>Cancelar</button></>}</div>}{editingAsset&&<div className="sl-map-draw-form sl-asset-config-form" role="dialog" aria-modal="true" aria-label="Configurar elemento do mapa" style={{left:'50%',top:'50%',transform:'translate(-50%,-50%)',zIndex:1200,width:'min(520px,calc(100% - 32px))'}}>
<header><div><b><MapPin size={16}/> Configurar elemento no mapa</b><small>{editingAsset.asset_type==='CEO'?'Caixa de emenda':editingAsset.asset_type==='SUB'?'Caixa subterrânea':'Elemento de rede'} · {editingAsset.code}</small></div><button type="button" aria-label="Fechar formulário" onClick={()=>setEditingAsset(null)}>×</button></header>
<div className="sl-map-draw-form-body">
<div className="sl-map-draw-form-row"><label>Código<div className="engineering-code-field"><input value={assetEditForm.code} onChange={e=>setAssetEditForm(v=>({...v,code:e.target.value}))} placeholder="Digite o código manualmente"/><button type="button" className="refresh code-generator-button" title="Gerar código automático" onClick={generateEditedAssetCode}>＋ Gerar código</button></div></label><label>Nome da caixa<input value={assetEditForm.name} onChange={e=>setAssetEditForm(v=>({...v,name:e.target.value}))} placeholder="Ex.: CEO Centro - Rua X"/></label></div>
<div className="sl-map-draw-form-row"><label>Capacidade de fibras<select value={assetEditForm.fiber_count} onChange={e=>setAssetEditForm(v=>({...v,fiber_count:Number(e.target.value)}))}>{[12,24,36,48,60,72,96,144,288].map(n=><option key={n} value={n}>{n} fibras</option>)}</select></label><label>Tipo<select value={assetEditForm.element_subtype} onChange={e=>setAssetEditForm(v=>({...v,element_subtype:e.target.value}))}><option value="">Não informado</option><option value="CEO">CEO</option><option value="SUB">Caixa subterrânea</option><option value="DIO">DIO</option><option value="OTHER">Outro</option></select></label></div>
<label>Localização / referência<input value={assetEditForm.address} onChange={e=>setAssetEditForm(v=>({...v,address:e.target.value}))} placeholder="Rua, poste, POP ou referência"/></label>
<label>Observações<textarea rows={3} value={assetEditForm.notes} onChange={e=>setAssetEditForm(v=>({...v,notes:e.target.value}))} placeholder="Bandejas, identificação, acesso e informações adicionais"/></label>
</div>{assetSaveFeedback.text&&<div role="status" aria-live="polite" className={`sl-asset-save-feedback ${assetSaveFeedback.type}`} style={{margin:'0 16px 12px',padding:'10px 12px',borderRadius:8,fontSize:13,fontWeight:600,background:assetSaveFeedback.type==='success'?'#dcfce7':assetSaveFeedback.type==='error'?'#fee2e2':'#dbeafe',color:assetSaveFeedback.type==='success'?'#166534':assetSaveFeedback.type==='error'?'#991b1b':'#1e40af',border:'1px solid currentColor'}}>{assetSaveFeedback.type==='pending'?'⏳ ':assetSaveFeedback.type==='success'?'✓ ':'⚠ '}{assetSaveFeedback.text}</div>}<footer><button type="button" className="sl-map-draw-cancel" onClick={()=>setEditingAsset(null)}>Cancelar</button><button type="button" className="sl-map-draw-save" disabled={saving||!assetEditForm.code.trim()||!assetEditForm.name.trim()} onClick={saveEditedAsset}><Save size={15}/>{saving?'Salvando configurações...':'Salvar configurações'}</button></footer></div>}{mapNotice&&<div role="status" style={{margin:10,padding:12,borderRadius:8,background:"rgba(217,119,6,.12)",border:"1px solid rgba(217,119,6,.35)",fontSize:13}}>{mapNotice}</div>}<div className="fiberdocs-bottom-tools"><button onClick={()=>setToolPanel("Medir distância")}>／</button><button onClick={()=>map.current?.setZoom((map.current.getZoom()||10)+1)}>⌖</button><button onClick={()=>setMenuSection("Árvore")}>♧</button><button onClick={()=>setToolPanel("Equipe técnica")}>♟</button><button onClick={()=>setFiltersOpen(v=>!v)}>▱</button><button onClick={loadData}>↻</button></div><div className="engineering-map-actions"><button type="button" onClick={()=>setFiltersOpen(v=>!v)}>{filtersOpen?'Ocultar filtros':'Mostrar filtros'}</button><button type="button" onClick={()=>{map.current?.getStreetView()?.setVisible(false);map.current?.setZoom(11);map.current?.setCenter({lat:-23.4543,lng:-46.5337});}}>Centralizar mapa</button></div></div></div>
    <div className="map-legend"><span><i className="map-line"/> Cabo de fibra</span><span style={{color:'#a855f7'}}>━ Enlace PTP</span><span>● POP / DIO / Caixas de emenda e subterrâneas / MPLS</span><small>{assets.length} elementos cadastrados</small></div>
    <div className="engineering-grid" id="engineering-grid">
      <section className="engineering-card">
        <h3><MapPin size={17}/> Desenhar e cadastrar no mapa</h3>
        <label>Tipo de elemento<select value={kind} onChange={e=>{const nextKind=e.target.value;setKind(nextKind);setGeometry(null);if(nextKind==="CEO"&&!/^CEO-\d+$/i.test(code.trim()))generateAssetCode("CEO");}}>{TYPES.map(t=><option key={t[0]} value={t[0]}>{t[1]}</option>)}</select></label>
        <div className="engineering-two"><label>Código<div className="engineering-code-field"><input id="engineering-asset-code" value={code} onChange={e=>setCode(e.target.value)} placeholder={kind==="CEO"?"CEO-001":"Código do elemento"}/><button type="button" className="refresh code-generator-button" title="Gerar código automático" onClick={()=>generateAssetCode(kind)}>＋ {kind==="CEO"?"Gerar código CEO":"Gerar código automático"}</button></div></label><label>Nome<input value={name} onChange={e=>setName(e.target.value)} placeholder="Nome do elemento"/></label></div>
        <button className="refresh import-button" type="button" disabled={!ready} onClick={startDraw}> {line?'Iniciar desenho do traçado':'Marcar ponto no mapa'}</button>{line&&<button className="refresh" type="button" onClick={finishLine} disabled={drawCount<2}>Concluir traçado</button>}
        {kind==='FIBER_CABLE'&&<div className="engineering-two"><label>Fibras<select value={tech.fiber_count} onChange={e=>set('fiber_count',e.target.value)}>{[12,24,36,48,60,72,96,144,288].map(n=><option key={n}>{n}</option>)}</select></label><label>Tipo de cabo<input value={tech.cable_type} onChange={e=>set('cable_type',e.target.value)}/></label></div>}
        {kind==='PTP_LINK'&&<div className="engineering-two"><label>Frequência GHz<input value={tech.frequency_ghz} onChange={e=>set('frequency_ghz',e.target.value)} placeholder="Ex.: 6 / 11 / 18"/></label><label>Canal MHz<input value={tech.channel_mhz} onChange={e=>set('channel_mhz',e.target.value)}/></label><label>Capacidade Mbps<input value={tech.capacity_mbps} onChange={e=>set('capacity_mbps',e.target.value)}/></label><label>Distância km<input value={tech.distance_km} onChange={e=>set('distance_km',e.target.value)}/></label><label>Polarização<input value={tech.polarization} onChange={e=>set('polarization',e.target.value)}/></label><label>Potência TX dBm<input value={tech.tx_power_dbm} onChange={e=>set('tx_power_dbm',e.target.value)}/></label></div>}
        
        
        
        <label>Observações<textarea rows="2" value={tech.notes} onChange={e=>set('notes',e.target.value)}/></label>
        {kind==='DIO'&&<div className="engineering-two"><label>POP / Datacenter<input value={dioForm.site} onChange={e=>setDioForm({...dioForm,site:e.target.value})} placeholder="Equinix SP1 / POP Guarulhos"/></label><label>Rack<input value={dioForm.rack} onChange={e=>setDioForm({...dioForm,rack:e.target.value})} placeholder="Rack A01"/></label><label>Posição no rack<input value={dioForm.position} onChange={e=>setDioForm({...dioForm,position:e.target.value})} placeholder="U12"/></label><label>Portas<input type="number" min="1" max="576" value={dioForm.port_count} onChange={e=>setDioForm({...dioForm,port_count:Number(e.target.value)})}/></label><label>Conector<select value={dioForm.connector} onChange={e=>setDioForm({...dioForm,connector:e.target.value})}>{['SC/APC','SC/UPC','LC/UPC','LC/APC','E2000/APC','Outro'].map(v=><option key={v}>{v}</option>)}</select></label></div>}<button className="refresh import-button" type="button" disabled={!geometry||saving||!code.trim()||!name.trim()||(kind==='DIO'&&!dioForm.site.trim())} onClick={saveAsset}><Save size={15}/> {kind==='DIO'?'Salvar DIO no mapa e gerar portas':'Salvar elemento no mapa'}</button>
        {geometry&&<small className="engineering-hint">Geometria capturada e pronta para gravar.{drawSubtype?' Tipo: '+drawSubtype:''}</small>}
      </section>
      <BackboneDocumentation docs={docs} assets={assets} onReload={loadData} />
    </div>


    <section className="engineering-card fiber-tools" id="backbone-routes" style={{scrollMarginTop:80}}>
      <h3><Cable size={17}/> Rotas de backbone — equipamentos MPLS / Zabbix</h3>
      <p>Os pontos são selecionados exclusivamente entre os PEs MPLS já importados e vinculados ao inventário. A rota mantém os IDs do equipamento e do host Zabbix para associação posterior dos enlaces.</p>
      <div style={{padding:12,borderRadius:10,background:'var(--card-soft, rgba(100,116,139,.08))',marginBottom:12}}>
        <b>{mplsCandidates.length} equipamentos MPLS importados disponíveis</b>
        {!mplsCandidates.length&&<p style={{marginBottom:0}}>Nenhum PE MPLS importado foi localizado. Confira o conector Zabbix e importe os equipamentos MPLS para o inventário antes de montar a rota.</p>}
      </div>
      <label>Nome da rota<input value={routeName} onChange={e=>setRouteName(e.target.value)} placeholder="Nome / circuito / backbone"/></label>
      <div style={{display:'grid',gap:10,marginTop:12}}>
        {routeStops.map((stop,index)=><div key={index} style={{display:'grid',gridTemplateColumns:'36px minmax(220px,2fr) minmax(150px,1.2fr) auto',gap:8,alignItems:'end',padding:10,border:'1px solid var(--border-color, rgba(128,128,128,.2))',borderRadius:10}}>
          <b style={{paddingBottom:10}}>{index+1}.</b>
          <label>Equipamento MPLS importado<select value={stop.device_id||''} onChange={e=>{const d=mplsCandidates.find(x=>x.inventory.id===e.target.value);setRouteStops(old=>old.map((s,i)=>i===index?{...s,device_id:d?.inventory.id||'',hostid:d?.hostid||'',hostname:d?.host||'',name:d?.inventory?.display_name||d?.name||'',management_ip:d?.management_ips?.[0]||''}:s));}}>
            <option value="">Selecione equipamento PE</option>
            {mplsCandidates.map(d=><option key={d.inventory.id} value={d.inventory.id}>{d.inventory.display_name||d.name||d.host} · {d.host} · {(d.management_ips||[]).join(', ')||'sem IP'}</option>)}
          </select></label>
          <div style={{fontSize:12,opacity:.8,paddingBottom:8}}>{stop.hostname||'Host Zabbix não selecionado'}<br/>{stop.management_ip||'IP não informado'}{stop.hostid?' · Host ID '+stop.hostid:''}</div>
          <div style={{display:'flex',gap:4,paddingBottom:2}}>
            <button type="button" className="refresh" title="Mover para cima" disabled={index===0} onClick={()=>setRouteStops(old=>{const a=[...old];[a[index-1],a[index]]=[a[index],a[index-1]];return a;})}>↑</button>
            <button type="button" className="refresh" title="Mover para baixo" disabled={index===routeStops.length-1} onClick={()=>setRouteStops(old=>{const a=[...old];[a[index+1],a[index]]=[a[index],a[index+1]];return a;})}>↓</button>
            <button type="button" className="refresh" title="Remover ponto" onClick={()=>setRouteStops(old=>old.filter((_,i)=>i!==index))}>×</button>
          </div>
        </div>)}
      </div>
      <div className="map-tools" style={{marginTop:12}}>
        <button type="button" className="refresh import-button" disabled={!mplsCandidates.length} onClick={()=>setRouteStops(old=>[...old,{device_id:'',hostid:'',hostname:'',name:'',management_ip:''}])}>+ Adicionar equipamento MPLS</button>
        <button type="button" className="refresh import-button" disabled={saving||routeStops.length<2||routeStops.some(s=>!s.device_id)} onClick={saveBackboneRoute}><Save size={15}/> Salvar rota</button>
      </div>
      <div style={{marginTop:12,padding:12,borderRadius:10,background:'var(--card-soft, rgba(100,116,139,.08))'}}>
        <b>Sequência atual</b>
        <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap',marginTop:8}}>
          {routeStops.map((s,i)=><React.Fragment key={i}><span style={{padding:'7px 10px',borderRadius:8,background:'var(--surface, rgba(100,116,139,.12))'}}>{s.name||'Selecione um PE'}</span>{i<routeStops.length-1&&<b>→</b>}</React.Fragment>)}
          {!routeStops.length&&<span>Nenhum equipamento adicionado.</span>}
        </div>
      </div>
      <label style={{display:'block',marginTop:14}}>Buscar rotas salvas<input value={routeSearch} onChange={e=>setRouteSearch(e.target.value)} placeholder="Nome da rota..."/></label>
      <div className="engineering-records">{docs.filter(d=>d.document_type==='BACKBONE'&&d.data?.kind==='BACKBONE_ROUTE'&&d.title.toLowerCase().includes(routeSearch.toLowerCase())).map(d=><div key={d.id}><b>{d.title}</b><span>{(d.data.stops||[]).map(s=>s.name+' ('+(s.hostname||'host não informado')+')').join(' → ')} · {new Date(d.updated_at).toLocaleString('pt-BR')}</span></div>)}{!docs.some(d=>d.document_type==='BACKBONE'&&d.data?.kind==='BACKBONE_ROUTE')&&<p>Nenhuma rota de backbone salva ainda.</p>}</div>
    </section>

    {ceoMapSummaryOpen&&selectedCeoId&&<div className="ceo-map-summary-backdrop" role="presentation" onClick={()=>setCeoMapSummaryOpen(false)}>
      <section className="ceo-map-summary" role="dialog" aria-modal="true" aria-label="Resumo da caixa de emenda" onClick={event=>event.stopPropagation()}>
        <header className="ceo-map-summary-header"><div><span className="ceo-map-summary-icon"><Cable size={22}/></span><div><h3>{ceoAssets.find(c=>c.id===selectedCeoId)?.code||'Caixa'} — {ceoAssets.find(c=>c.id===selectedCeoId)?.name||'Emenda'}</h3><p>Resumo técnico da caixa selecionada no mapa</p></div></div><button type="button" onClick={()=>setCeoMapSummaryOpen(false)} aria-label="Fechar resumo">×</button></header>
        <div className="ceo-map-summary-meta"><div><small>Tipo</small><b>Caixa de emenda</b></div><div><small>Bandejas</small><b>{ceoPlan.tray_count}</b></div><div><small>Fibras</small><b>{ceoPlan.fiber_count}</b></div></div>
        <div className="ceo-map-summary-fibers"><div className="ceo-map-summary-fiber-title"><b>Estado das fibras</b><span>{ceoPlan.fibers.filter(f=>f.status==='CONNECTED').length} conectadas de {ceoPlan.fiber_count}</span></div>
          <div className="ceo-map-summary-grid">{ceoPlan.fibers.map(f=>{const status=ceoStatuses.find(x=>x[0]===f.status)||ceoStatuses[4];return <div key={f.number} className="ceo-map-summary-fiber"><i style={{background:fiberColors[(f.number-1)%12]}}/><b>FO {f.number}</b><span style={{color:status[2]}}>{status[1]}</span></div>})}</div>
        </div>
        <div className="ceo-map-summary-actions"><button type="button" onClick={()=>{setCeoMapSummaryOpen(false);ceoConfigOverlayRef.current=true;setCeoConfigOverlay(true);}}>✎ Editar fusões</button><button type="button" className="ceo-map-summary-secondary" onClick={()=>{setCeoMapSummaryOpen(false);document.getElementById('ceo-fusion-plans')?.scrollIntoView({behavior:'smooth',block:'start'});}}>Abrir cadastro completo</button></div>
      </section>
    </div>}
    <section className={"engineering-card fiber-tools"+(ceoConfigOverlay?" ceo-config-overlay-open":"")} id="ceo-fusion-plans" style={{scrollMarginTop:80}}>
      <h3><Cable size={17}/> Plano de fusão das caixas de emenda {ceoConfigOverlay&&<button type="button" className="ceo-config-close" onClick={()=>{ceoConfigOverlayRef.current=false;setCeoConfigOverlay(false);}} aria-label="Fechar configuração da CEO">× Fechar</button>}</h3>
      <p>Diagrama técnico por caixa. Cada fibra pode receber ID editável, perda de fusão em dB e leituras TX/RX do SFP em dBm. Perda de fusão (dB) e potência óptica (dBm) são medidas diferentes.</p>
      <div className="engineering-two">
        <label>Selecionar caixa CEO / SUB importada do KMZ
          <select value={selectedCeoId} onChange={e=>selectCeo(e.target.value)}>
            <option value="">Selecione uma caixa de emenda</option>
            {ceoAssets.map(c=><option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
          </select>
        </label>
        <label>Quantidade de fibras
          <select value={ceoPlan.fiber_count} onChange={e=>changeCeoFiberCount(Number(e.target.value))}>
            <option value={6}>6 fibras</option><option value={12}>12 fibras</option><option value={24}>24 fibras</option><option value={36}>36 fibras</option><option value={48}>48 fibras</option><option value={60}>60 fibras</option><option value={72}>72 fibras</option><option value={96}>96 fibras</option><option value={144}>144 fibras</option>
          </select>
        </label>
        <label>Bandejas
          <select value={ceoPlan.tray_count} onChange={e=>setCeoPlan(old=>({...old,tray_count:Number(e.target.value)}))}>
            {[1,2,3,4,5,6,8,12].map(n=><option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      {selectedCeoId&&<section className="ceo-branch-panel">
        <div className="ceo-branch-title"><span className="ceo-step">1</span><div><h4>Distribuição dos cabos</h4><p>Informe para onde cada grupo de fibras do cabo principal será direcionado.</p></div></div>
        <div className="ceo-branch-example"><b>Emenda direta — cabo de 12 fibras para cabo de 12 fibras</b><span>Entrada FO 1–12 → Saída FO 1–12</span><small>Para uma emenda direta, cadastre um único grupo com início 1 na entrada, início 1 na saída e quantidade 12. Depois identifique cada fusão no diagrama abaixo.</small></div>
        <div className="ceo-branch-form">
          <label>Nome da região / derivação<input id="ceo-branch-name" placeholder="Ex.: Região Norte"/></label>
          <label>Código do cabo de saída<input id="ceo-branch-cable" placeholder="Ex.: FO-NORTE-12F"/></label>
          <label>FO inicial no cabo principal<input id="ceo-branch-in" type="number" min="1" max={ceoPlan.fiber_count} defaultValue="1"/></label>
          <label>FO inicial no cabo de saída<input id="ceo-branch-out" type="number" min="1" max="12" defaultValue="1"/></label>
          <label>Quantidade de fibras neste grupo<input id="ceo-branch-count" type="number" min="1" max="12" defaultValue="12"/></label>
        </div>
        <button type="button" className="ceo-branch-add" onClick={()=>{
          const fieldIds=['ceo-branch-name','ceo-branch-cable','ceo-branch-in','ceo-branch-out','ceo-branch-count'];
          const fields=fieldIds.map(id=>document.getElementById(id));
          const raw=fields.map(el=>String(el?.value??'').trim());
          fields.forEach((el,index)=>{if(el){el.classList.toggle('ceo-field-invalid',!raw[index]);el.setAttribute('aria-invalid',raw[index]?'false':'true');}});
          const missing=fields.findIndex((el,index)=>!raw[index]);
          if(missing!==-1){setError('Não foi possível adicionar a derivação. Preencha todos os campos obrigatórios destacados em vermelho.');fields[missing]?.focus();return;}
          const name=raw[0],cable=raw[1];
          const inputStart=Number(raw[2]),outputStart=Number(raw[3]),count=Number(raw[4]);
          if(!Number.isInteger(inputStart)||!Number.isInteger(outputStart)||!Number.isInteger(count)||inputStart<1||outputStart<1||count<1){fields.slice(2).forEach(el=>el?.classList.add('ceo-field-invalid'));setError('Confira os campos numéricos: informe números inteiros maiores que zero.');return;}
          setError('');
          if(inputStart+count-1>ceoPlan.fiber_count){setError('A faixa de entrada ultrapassa a capacidade do cabo principal.');return;}
          if(outputStart+count-1>12){setError('A faixa de saída ultrapassa as 12 fibras do cabo derivado.');return;}
          const overlap=(ceoPlan.branches||[]).some(b=>b.id!==editingCeoBranchId&&inputStart<=b.input_start+b.fiber_count-1&&inputStart+count-1>=b.input_start);
          if(overlap){setError('Uma ou mais fibras de entrada já estão atribuídas a outro grupo.');return;}
          const branch={id:editingCeoBranchId||'BR-'+Date.now(),name,cable_code:cable,input_start:inputStart,output_start:outputStart,fiber_count:count};
          setCeoPlan(old=>({...old,branches:editingCeoBranchId?(old.branches||[]).map(item=>item.id===editingCeoBranchId?branch:item):[...(old.branches||[]),branch]}));
          setEditingCeoBranchId('');
          fields.forEach(el=>{if(el){el.classList.remove('ceo-field-invalid');el.setAttribute('aria-invalid','false');}});
          ['ceo-branch-name','ceo-branch-cable'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
          setMessage((editingCeoBranchId?'Derivação atualizada: ':'Derivação adicionada à configuração: ')+name+' | '+cable+' | Entrada FO '+inputStart+'–'+(inputStart+count-1)+' → Saída FO '+outputStart+'–'+(outputStart+count-1)+' | '+count+' fibras. Ainda falta salvar o plano para gravar no banco de dados.');
        }}>{editingCeoBranchId?'Salvar edição':' + Adicionar derivação'}</button>
        <div className="ceo-branch-list">
          <div className="ceo-branch-list-head"><b>Derivações cadastradas</b><span>{(ceoPlan.branches||[]).length} grupo(s)</span></div>
          {(ceoPlan.branches||[]).length===0?<div className="ceo-branch-empty">Nenhuma derivação cadastrada. Preencha os campos acima para começar.</div>:(ceoPlan.branches||[]).map((branch,index)=><div key={branch.id} className="ceo-branch-item">
            <span className="ceo-branch-index">{String(index+1).padStart(2,'0')}</span>
            <div className="ceo-branch-item-info"><b>{branch.name}</b><span>{branch.cable_code}</span><small>Entrada FO {branch.input_start}–{branch.input_start+branch.fiber_count-1} <b>→</b> Saída FO {branch.output_start}–{branch.output_start+branch.fiber_count-1} · {branch.fiber_count} fibras</small></div>
            <button type="button" className="ceo-branch-edit" onClick={()=>{setEditingCeoBranchId(branch.id);const values={'ceo-branch-name':branch.name,'ceo-branch-cable':branch.cable_code,'ceo-branch-in':branch.input_start,'ceo-branch-out':branch.output_start,'ceo-branch-count':branch.fiber_count};Object.entries(values).forEach(([id,value])=>{const el=document.getElementById(id);if(el)el.value=String(value??'');});document.getElementById('ceo-branch-name')?.focus();setMessage('Editando derivação: '+branch.name+'. Altere os campos e clique em Salvar edição.');}}>Editar</button><button type="button" className="ceo-branch-remove" onClick={()=>{setCeoPlan(old=>({...old,branches:old.branches.filter(x=>x.id!==branch.id)}));if(editingCeoBranchId===branch.id)setEditingCeoBranchId('');}}>Remover</button>
          </div>)}
        </div>
        <div className="ceo-branch-next"><div><b>Próxima etapa: identificar cada fusão</b><span>Depois de cadastrar os grupos, confira as fibras individualmente no diagrama abaixo.</span></div>
          {ceoPlan.fiber_count<72&&<button type="button" onClick={()=>setCeoPlan(old=>({...old,fiber_count:72,fibers:Array.from({length:72},(_,i)=>old.fibers?.[i]||({number:i+1,status:'UNKNOWN',cable_in:'',fiber_in:'',cable_out:'',fiber_out:'',splice_notes:''}))}))}>Ajustar cabo principal para 72 FO</button>}
        </div>
      </section>}
      {selectedCeoId&&<div className="ceo-fusion-diagram">
        <div className="ceo-diagram-head"><b>{ceoAssets.find(c=>c.id===selectedCeoId)?.code} — {ceoAssets.find(c=>c.id===selectedCeoId)?.name}</b><span>{ceoPlan.fiber_count} FO · {ceoPlan.tray_count} bandeja(s)</span></div>
        {Array.from({length:ceoPlan.tray_count},(_,tray)=><div className="ceo-tray" key={tray}>
          <div className="ceo-tray-title">BANDEJA {String(tray+1).padStart(2,'0')}</div>
          <div className="ceo-fiber-grid">
            {ceoPlan.fibers.slice(Math.floor(tray*ceoPlan.fiber_count/ceoPlan.tray_count),Math.ceil((tray+1)*ceoPlan.fiber_count/ceoPlan.tray_count)).map(f=>{
              const color=fiberColors[(f.number-1)%12], status=ceoStatuses.find(x=>x[0]===f.status)||ceoStatuses[4];
              return <div className="ceo-fiber-cell" key={f.number}>
                <div className="ceo-fiber-identity"><i style={{background:color,border:color==='#f4f4f4'?'1px solid #777':'1px solid rgba(0,0,0,.15)'}}/><b>FO {f.number}</b><small>{fiberColorNames[(f.number-1)%12]}</small></div>
                <label className="ceo-fiber-state"><i style={{background:status[2]}}/><select aria-label={'Estado da fibra '+f.number} value={f.status} onChange={e=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,status:e.target.value}:x)}))}>{ceoStatuses.map(st=><option key={st[0]} value={st[0]}>{st[1]}</option>)}</select></label>
                <div className="ceo-field-group"><div className="ceo-field-heading">① ORIGEM DA FIBRA</div><div className="ceo-field-grid">
                  <label>Cabo de entrada<input value={f.cable_in||''} placeholder="Ex.: BACKBONE-01" onChange={e=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,cable_in:e.target.value}:x)}))}/></label>
                  <label>Fibra de entrada<input type="number" min="1" max={ceoPlan.fiber_count} value={f.fiber_in||f.number} onChange={e=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,fiber_in:e.target.value}:x)}))}/></label>
                </div></div>
                <div className="ceo-field-group"><div className="ceo-field-heading">② DESTINO DA FIBRA</div><div className="ceo-field-grid">
                  <label>Cabo de saída<input value={f.cable_out||''} placeholder="Ex.: DISTRIBUIÇÃO-02" onChange={e=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,cable_out:e.target.value}:x)}))}/></label>
                  <label>Fibra de saída<input value={f.fiber_out||''} placeholder="Nº e cor" onChange={e=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,fiber_out:e.target.value}:x)}))}/></label>
                </div></div>
                <div className="ceo-field-group"><div className="ceo-field-heading">③ IDENTIFICAÇÃO DA FUSÃO</div>
                <label className="ceo-full-field">ID da fusão<input value={f.fusion_id||((ceoAssets.find(c=>c.id===selectedCeoId)?.code||'CEO')+'-B'+String(tray+1).padStart(2,'0')+'-FO'+String(f.number).padStart(2,'0'))} onChange={e=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,fusion_id:e.target.value}:x)}))} placeholder="Gerado automaticamente; editável"/></label>
                <button type="button" className="ceo-generate-button" onClick={()=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,fusion_id:(ceoAssets.find(c=>c.id===selectedCeoId)?.code||'CEO')+'-B'+String(tray+1).padStart(2,'0')+'-FO'+String(f.number).padStart(2,'0')}:x)}))}>Gerar ID automaticamente</button></div>
                <div className="ceo-field-group ceo-measurements"><div className="ceo-field-heading">④ MEDIÇÕES ÓPTICAS</div><div className="ceo-measurements-layout">
                <label>Perda da fusão (dB)<input type="number" min="0" step="0.01" value={f.splice_loss_db??''} placeholder="Ex.: 0.05" onChange={e=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,splice_loss_db:e.target.value}:x)}))}/></label>
                <div className="ceo-sfp-reading"><label>Item RX do SFP (Zabbix)<select value={f.sfp_rx_itemid||''} onChange={e=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,sfp_rx_itemid:e.target.value}:x)}))}><option value="">Selecione a leitura RX</option>{(opticalTelemetry.items||[]).filter(i=>i.metric_direction==='RX').map(i=><option key={i.itemid} value={String(i.itemid)}>{i.inventory_device||i.zabbix_host} · {i.name}</option>)}</select></label><label>Sinal RX (dBm)<input type="number" step="0.01" value={f.sfp_rx_dbm??''} placeholder="Busque no Zabbix ou informe" onChange={e=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,sfp_rx_dbm:e.target.value}:x)}))}/></label><button type="button" className="ceo-power-button" disabled={!!f.sfp_rx_loading} onClick={()=>fetchCeoSfpPower(f.number,'RX')}>{f.sfp_rx_loading?'Consultando...':'Buscar potência RX'}</button></div>
                <div className="ceo-sfp-reading"><label>Item TX do SFP (Zabbix)<select value={f.sfp_tx_itemid||''} onChange={e=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,sfp_tx_itemid:e.target.value}:x)}))}><option value="">Selecione a leitura TX</option>{(opticalTelemetry.items||[]).filter(i=>i.metric_direction==='TX').map(i=><option key={i.itemid} value={String(i.itemid)}>{i.inventory_device||i.zabbix_host} · {i.name}</option>)}</select></label><label>Sinal TX (dBm)<input type="number" step="0.01" value={f.sfp_tx_dbm??''} placeholder="Busque no Zabbix ou informe" onChange={e=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,sfp_tx_dbm:e.target.value}:x)}))}/></label><button type="button" className="ceo-power-button" disabled={!!f.sfp_tx_loading} onClick={()=>fetchCeoSfpPower(f.number,'TX')}>{f.sfp_tx_loading?'Consultando...':'Buscar potência TX'}</button></div>
                <label>Observação da emenda<input value={f.splice_notes||''} placeholder="Derivação, continuidade, reserva..." onChange={e=>setCeoPlan(old=>({...old,fibers:old.fibers.map(x=>x.number===f.number?{...x,splice_notes:e.target.value}:x)}))}/></label></div></div>
              </div>;
            })}
          </div>
        </div>)}
        <label>Observações técnicas<textarea rows="2" value={ceoPlan.notes} onChange={e=>setCeoPlan(old=>({...old,notes:e.target.value}))} placeholder="Identificação de cabos, bandejas, posições e observações de campo"/></label>
        <button className="refresh import-button" disabled={saving} onClick={saveCeoPlan}><Save size={15}/> Salvar plano de fusão</button>
      </div>}
      {!ceoAssets.length&&<p>Nenhuma caixa CEO / SUB identificada entre os elementos importados. Confira a importação do KMZ e a classificação dos pontos. Confira a importação do KMZ e a classificação dos pontos.</p>}
      <div className="engineering-records">{ceoPlans.map(p=><div key={p.id}><b>{p.title}</b><span>{p.data?.fiber_count||12} fibras · {p.data?.tray_count||1} bandeja(s) · atualizado em {new Date(p.updated_at).toLocaleString('pt-BR')}</span></div>)}</div>
    </section>
    <section className="engineering-card fiber-tools" id="fiber-inventory" style={{scrollMarginTop:80}}>
      <h3><Cable size={17}/> Inventário físico do backbone</h3>
      <p>Cabos, fibras, caixas de emenda, caixas subterrâneas, distribuidores internos ópticos, bandejas, fusões e enlaces ópticos.</p>
      <div className="map-tools">
        <button type="button" className={fiberTab==='topologia'?'import-button':'refresh'} onClick={()=>setFiberTab('topologia')}>Topologia ({topologyConnections.length})</button>
        <button type="button" className={fiberTab==='cabos'?'import-button':'refresh'} onClick={()=>setFiberTab('cabos')}>Cabos e fibras ({fiberCables.length})</button>
        <button type="button" className={fiberTab==='dios'?'import-button':'refresh'} onClick={()=>setFiberTab('dios')}>DIOs ({dioRecords.length})</button>
        <button type="button" className={fiberTab==='caixas'?'import-button':'refresh'} onClick={()=>setFiberTab('caixas')}>Caixas de emenda ({spliceBoxes.length})</button>
        <button type="button" className={fiberTab==='fusoes'?'import-button':'refresh'} onClick={()=>setFiberTab('fusoes')}>Fusões ({fusions.length})</button>
        
        <button type="button" className={fiberTab==='enlaces'?'import-button':'refresh'} onClick={()=>setFiberTab('enlaces')}>Enlaces SFP ({opticalLinks.length})</button>
      </div>
      {fiberTab==='topologia'&&<>
        <p>Topologia física do backbone: relacione os ativos reais e identifique portas, fibras e cabos.</p>
        <div className="engineering-two">
          <label>Código<input value={topologyForm.code} onChange={e=>setTopologyForm({...topologyForm,code:e.target.value})} placeholder="CON-001"/></label>
          <label>Descrição<input value={topologyForm.name} onChange={e=>setTopologyForm({...topologyForm,name:e.target.value})} placeholder="DIO-SP1 → MPLS-PE1"/></label>
          <label>Tipo<select value={topologyForm.connection_type} onChange={e=>setTopologyForm({...topologyForm,connection_type:e.target.value})}><option value="FIBER">Fibra óptica</option><option value="PATCH">Cordão óptico / patch</option><option value="SPLICE">Fusão</option><option value="OTHER">Outro</option></select></label>
          <label>Origem<select value={topologyForm.from_asset_id} onChange={e=>setTopologyForm({...topologyForm,from_asset_id:e.target.value})}><option value="">Selecione</option>{assets.filter(a=>!['FIBER_CABLE','PTP_LINK'].includes(a.asset_type)).map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></label>
          <label>Porta origem<input value={topologyForm.from_port} onChange={e=>setTopologyForm({...topologyForm,from_port:e.target.value})}/></label>
          <label>Fibra na origem<input type="number" min="1" value={topologyForm.from_fiber} onChange={e=>setTopologyForm({...topologyForm,from_fiber:e.target.value})}/></label>
          <label>Destino<select value={topologyForm.to_asset_id} onChange={e=>setTopologyForm({...topologyForm,to_asset_id:e.target.value})}><option value="">Selecione</option>{assets.filter(a=>!['FIBER_CABLE','PTP_LINK'].includes(a.asset_type)).map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></label>
          <label>Porta destino<input value={topologyForm.to_port} onChange={e=>setTopologyForm({...topologyForm,to_port:e.target.value})}/></label>
          <label>Fibra no destino<input type="number" min="1" value={topologyForm.to_fiber} onChange={e=>setTopologyForm({...topologyForm,to_fiber:e.target.value})}/></label>
          <label>Cabo do mapa<select value={topologyForm.cable_asset_id} onChange={e=>setTopologyForm({...topologyForm,cable_asset_id:e.target.value})}><option value="">Sem associação</option>{assets.filter(a=>a.asset_type==='FIBER_CABLE').map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></label>
          <label>Cabo do inventário<select value={topologyForm.fiber_cable_id} onChange={e=>setTopologyForm({...topologyForm,fiber_cable_id:e.target.value})}><option value="">Sem associação</option>{fiberCables.map(c=><option key={c.id} value={c.id}>{c.code} · {c.name} ({c.fiber_count} fibras)</option>)}</select></label>
          <label>Observações<textarea rows="2" value={topologyForm.notes} onChange={e=>setTopologyForm({...topologyForm,notes:e.target.value})} placeholder="Bandeja, DIO, rota ou confirmação em campo"/></label>
          <label>Validação<select value={topologyForm.validation_status} onChange={e=>setTopologyForm({...topologyForm,validation_status:e.target.value})}><option value="PENDING">Pendente</option><option value="FIELD_VALIDATED">Validado em campo</option><option value="INFERRED">Inferido</option></select></label>
        </div>
        <button type="button" className="refresh import-button" disabled={saving} onClick={savePhysicalConnection}><Save size={15}/> Registrar conexão física</button>
        <div className="engineering-card" style={{marginTop:16}}>
          <h4>Traçar caminho físico</h4>
          <p>O sistema percorre somente conexões cadastradas. Não completa trechos ausentes nem presume continuidade por nomes de portas.</p>
          <div className="engineering-two">
            <label>Origem<select value={traceFrom} onChange={e=>{setTraceFrom(e.target.value);setTracedRoute(null);}}><option value="">Selecione o ativo inicial</option>{assets.filter(a=>!['FIBER_CABLE','PTP_LINK'].includes(a.asset_type)).map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></label>
            <label>Destino<select value={traceTo} onChange={e=>{setTraceTo(e.target.value);setTracedRoute(null);}}><option value="">Selecione o ativo final</option>{assets.filter(a=>!['FIBER_CABLE','PTP_LINK'].includes(a.asset_type)).map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></label>
          </div>
          <button type="button" className="refresh import-button" disabled={tracingRoute} onClick={tracePhysicalRoute}><Route size={15}/> {tracingRoute?'Traçando...':'Traçar caminho'}</button>
          {tracedRoute&& (tracedRoute.found?
            <div className="engineering-records">
              <b>Caminho encontrado · {tracedRoute.segment_count} conexão(ões)</b>
              <small>{tracedRoute.all_field_validated?'Todas as conexões foram validadas em campo.':'Atenção: há conexões pendentes ou inferidas neste caminho.'}</small>
              {tracedRoute.assets.map((a,i)=><React.Fragment key={a.id}>
                <div><b>{a.code} · {a.name}</b><span>{a.asset_type}</span></div>
                {i<tracedRoute.segments.length&&<div><span>↓ {tracedRoute.segments[i].code} · {tracedRoute.segments[i].name}</span><small>{tracedRoute.segments[i].connection_type} · {tracedRoute.segments[i].cable_asset_code||tracedRoute.segments[i].fiber_cable_code||'Sem cabo associado'} · {tracedRoute.segments[i].validation_status}</small></div>}
              </React.Fragment>)}
            </div>
            :<p>{tracedRoute.message}</p>)}
        </div>
        <div className="engineering-records"><b>Conexões ({topologyConnections.length})</b>{topologyConnections.map(x=><div key={x.id}><b>{x.code} · {x.name}</b><span>{x.from_asset_code} {x.from_port||''} → {x.to_asset_code} {x.to_port||''}</span><small>{x.cable_asset_code||'Sem cabo associado'} · {x.validation_status}</small><button type="button" className="refresh" onClick={()=>removePhysicalConnection(x.id)}>Remover</button></div>)}</div>
      </>}
      {fiberTab==='dios'&&<>
        <p>Inventário físico dos DIOs por datacenter/POP, rack e posição. O DIO é passivo; o monitoramento vem das portas dos equipamentos ativos no Zabbix.</p>
        <div className="engineering-two">
          <label>Código do DIO<input value={dioForm.code} onChange={e=>setDioForm({...dioForm,code:e.target.value})} placeholder="DIO-SP1-01"/></label>
          <label>Identificação<input value={dioForm.name} onChange={e=>setDioForm({...dioForm,name:e.target.value})} placeholder="DIO backbone principal"/></label>
          <label>Datacenter / POP<input value={dioForm.site} onChange={e=>setDioForm({...dioForm,site:e.target.value})} placeholder="Equinix SP1 / POP Guarulhos"/></label>
          <label>Rack<input value={dioForm.rack} onChange={e=>setDioForm({...dioForm,rack:e.target.value})} placeholder="Rack A01"/></label>
          <label>Posição no rack<input value={dioForm.position} onChange={e=>setDioForm({...dioForm,position:e.target.value})} placeholder="U12"/></label>
          <label>Quantidade de portas<input type="number" min="1" max="576" value={dioForm.port_count} onChange={e=>setDioForm({...dioForm,port_count:Number(e.target.value)})}/></label>
          <label>Conector padrão<select value={dioForm.connector} onChange={e=>setDioForm({...dioForm,connector:e.target.value})}>{['SC/APC','SC/UPC','LC/UPC','LC/APC','E2000/APC','Outro'].map(v=><option key={v}>{v}</option>)}</select></label>
        </div>
        <label>Observações / identificação de cabos<textarea rows="2" value={dioForm.notes} onChange={e=>setDioForm({...dioForm,notes:e.target.value})} placeholder="Origem, destino, bandejas e fibras"/></label>
        <button className="refresh import-button" disabled={saving||!dioForm.code.trim()||!dioForm.name.trim()||!dioForm.site.trim()} onClick={async()=>{
          setSaving(true);setError('');
          try{
            const count=Math.max(1,Math.min(576,Number(dioForm.port_count)||24));
            const data={kind:'DIO_INVENTORY',...dioForm,port_count:count,ports:Array.from({length:count},(_,i)=>({number:i+1,connector:dioForm.connector,status:'UNASSIGNED',fiber_id:null,device_id:null,device_port:null}))};
            const r=await apiFetch(API+'/api/v1/network/engineering/documents',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({document_type:'GENERAL',title:dioForm.code+' · '+dioForm.name,data})});
            const out=await r.json();if(!r.ok)throw new Error(out.detail||'Falha ao cadastrar DIO.');
            setDioForm({code:'',name:'',site:'',rack:'',position:'',port_count:24,connector:'SC/APC',notes:''});setMessage('DIO cadastrado no inventário de engenharia.');await loadData();
          }catch(e){setError(e.message||'Falha ao cadastrar DIO.');}finally{setSaving(false);}
        }}>Cadastrar DIO e gerar portas</button>
        <div className="engineering-records">{dioRecords.map(d=><div key={d.id}><b>{d.data.code} · {d.data.name}</b><span>{d.data.site} · Rack {d.data.rack||'—'} · posição {d.data.position||'—'} · {d.data.port_count} portas {d.data.connector} · {d.data.ports?.filter(p=>p.status==='ASSIGNED').length||0} vinculadas</span><small>{d.data.notes||'Sem observações'}</small></div>)}{!dioRecords.length&&<p>Nenhum DIO cadastrado.</p>}</div>
        <div className="engineering-card" style={{marginTop:16}}>
          <h4>Vincular porta do DIO à fibra e ao switch</h4>
          <label>Selecionar DIO<select value={selectedDioId} onChange={e=>{
            const id=e.target.value;setSelectedDioId(id);
            const rec=dioRecords.find(x=>x.id===id),port=rec?.data?.ports?.[0]||{},code=rec?.data?.code||'DIO';
            setDioPortForm({number:1,connection_id:port.connection_id||code+'-P001',manual_id:false,fiber_id:port.fiber_id||'',switch_id:port.switch_id||'',switch_port_id:port.switch_port_id||'',switch_port_manual:port.switch_port_manual||''});setDioSwitchPorts([]);
          }}><option value="">Selecione um DIO</option>{dioRecords.map(d=><option key={d.id} value={d.id}>{d.data.code} · {d.data.name}</option>)}</select></label>
          {selectedDioId&&(()=>{
            const rec=dioRecords.find(x=>x.id===selectedDioId),ports=rec?.data?.ports||[];
            return <div className="engineering-two">
              <label>Porta do DIO<select value={dioPortForm.number} onChange={e=>{const number=Number(e.target.value),port=ports.find(p=>p.number===number)||{};setDioPortForm(old=>({...old,number,connection_id:port.connection_id||rec.data.code+'-P'+String(number).padStart(3,'0'),fiber_id:port.fiber_id||'',switch_id:port.switch_id||'',switch_port_id:port.switch_port_id||'',switch_port_manual:port.switch_port_manual||''}));}}>{Array.from({length:Math.max(1,Number(rec?.data?.port_count)||1)},(_,i)=>i+1).map(n=><option key={n} value={n}>Porta {n}{ports.find(p=>p.number===n)?.status==='ASSIGNED'?' · vinculada':''}</option>)}</select></label>
              <label>ID da conexão<input value={dioPortForm.connection_id} onChange={e=>setDioPortForm({...dioPortForm,connection_id:e.target.value})}/></label>
              <label><input type="checkbox" checked={dioPortForm.manual_id} onChange={e=>setDioPortForm(old=>({...old,manual_id:e.target.checked,connection_id:e.target.checked?'':rec.data.code+'-P'+String(old.number).padStart(3,'0')}))}/> Informar ID manualmente</label>
              <label>Identificação da fibra<input value={dioPortForm.fiber_id} onChange={e=>setDioPortForm({...dioPortForm,fiber_id:e.target.value})} placeholder="Ex.: CAB-001-F12"/></label>
              <label>Switch / equipamento<select value={dioPortForm.switch_id} onChange={async e=>{const id=e.target.value;setDioPortForm(old=>({...old,switch_id:id,switch_port_id:''}));setDioSwitchPorts([]);if(id){try{const response=await apiFetch(API+'/api/v1/network/devices/'+id+'/ports'),result=await response.json();if(response.ok)setDioSwitchPorts(result.items||[]);else setError(result.detail||'Falha ao carregar portas do switch.');}catch(err){setError(err.message||'Falha ao carregar portas do switch.');}}}}><option value="">Sem vínculo com equipamento</option>{opticalDevices.map(d=><option key={d.id} value={d.id}>{d.display_name||d.hostname}</option>)}</select></label>
              <label>Porta do switch<select value={dioPortForm.switch_port_id} onChange={e=>setDioPortForm({...dioPortForm,switch_port_id:e.target.value,switch_port_manual:''})}><option value="">Selecione uma porta</option>{dioSwitchPorts.map(p=><option key={p.id} value={p.id}>{p.port_name}</option>)}</select></label>
              <label>Porta / identificação manual<input value={dioPortForm.switch_port_manual} onChange={e=>setDioPortForm({...dioPortForm,switch_port_manual:e.target.value})} placeholder="Ex.: 10GE1/0/24"/></label>
              <button className="refresh import-button" disabled={saving||!dioPortForm.connection_id.trim()} onClick={async()=>{
                setSaving(true);setError('');
                try{
                  const nextPorts=Array.from({length:Math.max(1,Number(rec.data.port_count)||1)},(_,i)=>ports.find(p=>p.number===i+1)||({number:i+1,connector:rec.data.connector,status:'UNASSIGNED'}));
                  nextPorts[dioPortForm.number-1]={...nextPorts[dioPortForm.number-1],number:dioPortForm.number,connection_id:dioPortForm.connection_id.trim(),id_mode:dioPortForm.manual_id?'MANUAL':'AUTO',fiber_id:dioPortForm.fiber_id.trim(),switch_id:dioPortForm.switch_id||null,switch_port_id:dioPortForm.switch_port_id||null,switch_port_manual:dioPortForm.switch_port_manual.trim(),status:(dioPortForm.fiber_id||dioPortForm.switch_id||dioPortForm.switch_port_manual)?'ASSIGNED':'UNASSIGNED'};
                  const data={...rec.data,ports:nextPorts},response=await apiFetch(API+'/api/v1/network/engineering/documents/'+selectedDioId,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({document_type:'GENERAL',title:rec.title,data})}),result=await response.json();
                  if(!response.ok)throw new Error(result.detail||'Falha ao salvar vínculo da porta.');
                  setMessage('Porta do DIO atualizada com ID '+dioPortForm.connection_id+'.');await loadData();
                }catch(err){setError(err.message||'Falha ao salvar porta.');}finally{setSaving(false);}
              }}>Salvar vínculo da porta</button>
              <div className="engineering-records"><b>Portas já vinculadas</b>{ports.filter(p=>p.status==='ASSIGNED').map(p=><div key={p.number}><b>Porta {p.number} · {p.connection_id||'Sem ID'}</b><span>Fibra: {p.fiber_id||'Não informada'} · Switch: {opticalDevices.find(d=>d.id===p.switch_id)?.display_name||'Não vinculado'} · Porta: {dioSwitchPorts.find(x=>x.id===p.switch_port_id)?.port_name||p.switch_port_manual||'Não informada'}</span></div>)}</div>
            </div>;
          })()}
        </div>
      </>}
      {fiberTab==='cabos'&&<><div className="engineering-two">
        <label>Código do cabo<input value={cableForm.code} onChange={e=>setCableForm({...cableForm,code:e.target.value})} placeholder="CAB-001"/></label>
        <label>Descrição<input value={cableForm.name} onChange={e=>setCableForm({...cableForm,name:e.target.value})} placeholder="Backbone POP - POP / DIO"/></label>
        <label>Tipo<input value={cableForm.cable_type} onChange={e=>setCableForm({...cableForm,cable_type:e.target.value})}/></label>
        <label>Quantidade de fibras<select value={cableForm.fiber_count} onChange={e=>setCableForm({...cableForm,fiber_count:Number(e.target.value)})}>{[6,12,24,36,48,60,72,96,144,288].map(n=><option value={n} key={n}>{n} fibras</option>)}</select></label>
        <label>Origem<input value={cableForm.origin} onChange={e=>setCableForm({...cableForm,origin:e.target.value})}/></label>
        <label>Destino<input value={cableForm.destination} onChange={e=>setCableForm({...cableForm,destination:e.target.value})}/></label>
        <label>Comprimento (m)<input type="number" value={cableForm.length_m} onChange={e=>setCableForm({...cableForm,length_m:e.target.value})}/></label>
        <label>Status<select value={cableForm.status} onChange={e=>setCableForm({...cableForm,status:e.target.value})}><option value="INSTALLED">Instalado</option><option value="PLANNED">Planejado</option><option value="MAINTENANCE">Manutenção</option><option value="DAMAGED">Danificado</option><option value="RETIRED">Desativado</option></select></label>
      </div><label>Observações<input value={cableForm.notes} onChange={e=>setCableForm({...cableForm,notes:e.target.value})}/></label>
      <button className="refresh import-button" disabled={saving} onClick={()=>submitFiber('cables',{...cableForm,fiber_count:Number(cableForm.fiber_count),length_m:cableForm.length_m?Number(cableForm.length_m):null},()=>setCableForm({code:'',name:'',cable_type:'ASU/ADSS',fiber_count:24,origin:'',destination:'',status:'INSTALLED',length_m:'',notes:''}),['code','name'])}>Cadastrar cabo</button>
      <div className="engineering-records">{fiberCables.map(c=><div key={c.id}><b>{c.code} · {c.name}</b><span>{c.cable_type} · {c.fiber_count} fibras · {c.status} · {c.origin||'Origem não informada'} → {c.destination||'Destino não informado'}</span></div>)}</div></>}
      {fiberTab==='caixas'&&<><div className="engineering-two">
        <label>Código<div className="engineering-code-field"><input value={boxForm.code} onChange={e=>setBoxForm({...boxForm,code:e.target.value})} placeholder={boxForm.box_type==='CEO'?'CEO-001':'SUB-001'}/><button type="button" className="refresh code-generator-button" onClick={()=>generateBoxCode(boxForm.box_type)}>＋ Gerar código {boxForm.box_type}</button></div></label><label>Nome<input value={boxForm.name} onChange={e=>setBoxForm({...boxForm,name:e.target.value})}/></label>
        <label>Tipo<select value={boxForm.box_type} onChange={e=>{const nextType=e.target.value;setBoxForm(old=>({...old,box_type:nextType,code:/^(CEO|SUB)-[0-9]+$/i.test(old.code)?'':old.code}));if(!boxForm.code.trim()||/^(CEO|SUB)-[0-9]+$/i.test(boxForm.code.trim()))window.setTimeout(()=>generateBoxCode(nextType),0);}}><option value="CEO">Caixa de emenda</option><option value="SUB">Caixa subterrânea</option></select></label>
        <label>Capacidade de fusões<input type="number" value={boxForm.capacity} onChange={e=>setBoxForm({...boxForm,capacity:Number(e.target.value)})}/></label>
        <label>Localização<input value={boxForm.location_description} onChange={e=>setBoxForm({...boxForm,location_description:e.target.value})}/></label>
      </div><button className="refresh import-button" disabled={saving} onClick={()=>submitFiber('boxes',boxForm,()=>setBoxForm({code:'',name:'',box_type:'CEO',capacity:24,location_description:'',notes:''}),['code','name'])}>Cadastrar caixa</button>
      <div className="engineering-records">{spliceBoxes.map(b=><div key={b.id}><b>{b.code} · {b.name}</b><span>{b.box_type==='CEO'?'Caixa de emenda':b.box_type==='SUB'?'Caixa subterrânea':b.box_type} · capacidade {b.capacity} · {b.location_description}</span></div>)}</div></>}
      {fiberTab==='fusoes'&&<><div className="engineering-two">
        <label>Caixa de emenda<select value={fusionForm.box_id} onChange={e=>setFusionForm({...fusionForm,box_id:e.target.value})}><option value="">Selecione</option>{spliceBoxes.map(b=><option key={b.id} value={b.id}>{b.code} - {b.name}</option>)}</select></label>
        <label>Cabo A<select value={fusionForm.cable_a_id} onChange={e=>setFusionForm({...fusionForm,cable_a_id:e.target.value})}><option value="">Selecione</option>{fiberCables.map(c=><option key={c.id} value={c.id}>{c.code} ({c.fiber_count}F)</option>)}</select></label>
        <label>Fibra A<input type="number" min="1" value={fusionForm.fiber_a} onChange={e=>setFusionForm({...fusionForm,fiber_a:Number(e.target.value)})}/></label>
        <label>Cabo B<select value={fusionForm.cable_b_id} onChange={e=>setFusionForm({...fusionForm,cable_b_id:e.target.value})}><option value="">Selecione</option>{fiberCables.map(c=><option key={c.id} value={c.id}>{c.code} ({c.fiber_count}F)</option>)}</select></label>
        <label>Fibra B<input type="number" min="1" value={fusionForm.fiber_b} onChange={e=>setFusionForm({...fusionForm,fiber_b:Number(e.target.value)})}/></label>
        <label>Atenuação (dB)<input type="number" step="0.001" value={fusionForm.attenuation_db} onChange={e=>setFusionForm({...fusionForm,attenuation_db:e.target.value})}/></label>
      </div><button className="refresh import-button" disabled={saving} onClick={()=>submitFiber('fusions',{...fusionForm,attenuation_db:fusionForm.attenuation_db?Number(fusionForm.attenuation_db):null},()=>setFusionForm({box_id:'',cable_a_id:'',fiber_a:1,cable_b_id:'',fiber_b:1,attenuation_db:'',notes:''}),['box_id','cable_a_id','cable_b_id'])}>Registrar fusão</button>
      <div className="engineering-records">{fusions.map(f=><div key={f.id}><b>{f.box_code}: {f.cable_a_code} fibra {f.fiber_a} ↔ {f.cable_b_code} fibra {f.fiber_b}</b><span>Atenuação: {f.attenuation_db??'não informada'} dB</span></div>)}</div></>}

      {fiberTab==='enlaces'&&<>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(135px,1fr))',gap:12,margin:'14px 0'}}>
        <div className="engineering-records"><b style={{fontSize:24}}>{opticalLinks.length}</b><span>Enlaces cadastrados</span></div>
        <div className="engineering-records"><b style={{fontSize:24,color:'#159957'}}>{fiberMonitorStatuses.filter(x=>x.status==='UP').length}</b><span>Ativos</span></div>
        <div className="engineering-records"><b style={{fontSize:24,color:'#d97706'}}>{fiberMonitorStatuses.filter(x=>['DEGRADED','MAINTENANCE'].includes(x.status)).length}</b><span>Atenção</span></div>
        <div className="engineering-records"><b style={{fontSize:24,color:'#dc3545'}}>{fiberMonitorStatuses.filter(x=>x.status==='DOWN').length}</b><span>Inoperantes</span></div>
      </div>
      <div style={{background:'var(--card-soft, rgba(100,116,139,.08))',border:'1px solid var(--border-color, rgba(128,128,128,.2))',borderRadius:12,padding:14,marginBottom:14}}>
        <b>Como funciona o enlace</b>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:6,flexWrap:'wrap',marginTop:12,textAlign:'center'}}>
          {['POP A','Switch A','SFP A','FIBRA ÓPTICA','SFP B','Switch B','POP B'].map((v,i)=><React.Fragment key={v}><div style={{padding:'9px 11px',borderRadius:9,background:'var(--surface, rgba(100,116,139,.12))',fontWeight:700,fontSize:12}}>{v}</div>{i<6&&<span style={{opacity:.6}}>→</span>}</React.Fragment>)}
        </div>
      </div>
      <div style={{display:'flex',gap:10,alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',margin:'12px 0'}}>
        <div><b>Enlaces ópticos</b><div style={{fontSize:12,opacity:.7}}>Cadastre as duas pontas e acompanhe o estado do circuito</div></div>
        <button type="button" className="refresh import-button" onClick={()=>setShowOpticalForm(v=>!v)}>{showOpticalForm?'Fechar cadastro':'+ Novo enlace SFP'}</button>
      </div>
      {showOpticalForm&&<>
      <p><b>Cadastro guiado:</b> primeiro informe a ponta A, depois a ponta B e os dados do módulo óptico.</p>
      <div className="engineering-two">
        <label>Código do enlace<input value={opticalForm.code} onChange={e=>setOpticalForm({...opticalForm,code:e.target.value})} placeholder="ENL-POP-001"/></label>
        <label>Nome / identificação<input value={opticalForm.name} onChange={e=>setOpticalForm({...opticalForm,name:e.target.value})} placeholder="POP Centro ↔ POP Norte"/></label>
        <label>POP A<select value={opticalForm.site_a_id} onChange={e=>setOpticalForm({...opticalForm,site_a_id:e.target.value})}><option value="">Selecione POP A</option>{opticalSites.map(s=><option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</select></label>
        <label>Switch A<select value={opticalForm.device_a_id} onChange={e=>{setOpticalForm({...opticalForm,device_a_id:e.target.value,port_a_id:''});loadOpticalPorts('a',e.target.value);}}><option value="">Selecione switch A</option>{opticalDevices.filter(d=>!opticalForm.site_a_id||d.site_id===opticalForm.site_a_id).map(d=><option key={d.id} value={d.id}>{d.display_name} · {d.vendor||'Fabricante não informado'}</option>)}</select></label>
        <label>Porta SFP A<select value={opticalForm.port_a_id} onChange={e=>setOpticalForm({...opticalForm,port_a_id:e.target.value})}><option value="">Selecione porta A</option>{opticalPortsA.map(p=><option key={p.id} value={p.id}>{p.port_name} · {p.port_type}</option>)}</select></label>
        <label>POP B<select value={opticalForm.site_b_id} onChange={e=>setOpticalForm({...opticalForm,site_b_id:e.target.value})}><option value="">Selecione POP B</option>{opticalSites.filter(s=>s.id!==opticalForm.site_a_id).map(s=><option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</select></label>
        <label>Switch B<select value={opticalForm.device_b_id} onChange={e=>{setOpticalForm({...opticalForm,device_b_id:e.target.value,port_b_id:''});loadOpticalPorts('b',e.target.value);}}><option value="">Selecione switch B</option>{opticalDevices.filter(d=>!opticalForm.site_b_id||d.site_id===opticalForm.site_b_id).map(d=><option key={d.id} value={d.id}>{d.display_name} · {d.vendor||'Fabricante não informado'}</option>)}</select></label>
        <label>Porta SFP B<select value={opticalForm.port_b_id} onChange={e=>setOpticalForm({...opticalForm,port_b_id:e.target.value})}><option value="">Selecione porta B</option>{opticalPortsB.map(p=><option key={p.id} value={p.id}>{p.port_name} · {p.port_type}</option>)}</select></label>
        <label>Capacidade (Mbps)<select value={opticalForm.capacity_mbps} onChange={e=>setOpticalForm({...opticalForm,capacity_mbps:Number(e.target.value)})}>{[1000,2500,10000,25000,40000,100000].map(v=><option key={v} value={v}>{v>=1000?v/1000+' Gbps':v+' Mbps'}</option>)}</select></label>
        <label>Fibra nº<input type="number" min="1" value={opticalForm.fiber_number} onChange={e=>setOpticalForm({...opticalForm,fiber_number:e.target.value})}/></label>
        <label>Cor da fibra<input value={opticalForm.fiber_color} onChange={e=>setOpticalForm({...opticalForm,fiber_color:e.target.value})} placeholder="Azul"/></label>
        <label>Tipo módulo A<select value={opticalForm.module_type_a} onChange={e=>setOpticalForm({...opticalForm,module_type_a:e.target.value})}>{['SFP','SFP+','SFP28','QSFP+','QSFP28','GBIC','Outro'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Velocidade módulo A<select value={opticalForm.module_speed_a} onChange={e=>setOpticalForm({...opticalForm,module_speed_a:e.target.value})}>{['1G','10G','25G','40G','100G','Outro'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Fabricante módulo A<input value={opticalForm.module_vendor_a} onChange={e=>setOpticalForm({...opticalForm,module_vendor_a:e.target.value})} placeholder="MikroTik / Huawei / ZTE"/></label>
        <label>Comprimento de onda A (nm)<input type="number" value={opticalForm.wavelength_nm_a} onChange={e=>setOpticalForm({...opticalForm,wavelength_nm_a:e.target.value})}/></label>
        <label>Tipo módulo B<select value={opticalForm.module_type_b} onChange={e=>setOpticalForm({...opticalForm,module_type_b:e.target.value})}>{['SFP','SFP+','SFP28','QSFP+','QSFP28','GBIC','Outro'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Velocidade módulo B<select value={opticalForm.module_speed_b} onChange={e=>setOpticalForm({...opticalForm,module_speed_b:e.target.value})}>{['1G','10G','25G','40G','100G','Outro'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Fabricante módulo B<input value={opticalForm.module_vendor_b} onChange={e=>setOpticalForm({...opticalForm,module_vendor_b:e.target.value})} placeholder="MikroTik / Huawei / ZTE"/></label>
        <label>Comprimento de onda B (nm)<input type="number" value={opticalForm.wavelength_nm_b} onChange={e=>setOpticalForm({...opticalForm,wavelength_nm_b:e.target.value})}/></label>
        <label>Status<select value={opticalForm.operational_status} onChange={e=>setOpticalForm({...opticalForm,operational_status:e.target.value})}><option value="PLANNED">Planejado</option><option value="UP">Ativo</option><option value="DEGRADED">Degradado</option><option value="DOWN">Inoperante</option><option value="MAINTENANCE">Manutenção</option><option value="RETIRED">Desativado</option></select></label>
      </div><label>Observações<textarea rows="2" value={opticalForm.notes} onChange={e=>setOpticalForm({...opticalForm,notes:e.target.value})}/></label>
      <button className="refresh import-button" disabled={saving} onClick={saveOpticalLink}>Salvar enlace SFP</button>
      </>}
      <label style={{display:'block',margin:'14px 0'}}>Buscar enlace<input value={opticalSearch} onChange={e=>setOpticalSearch(e.target.value)} placeholder="Digite código, nome, POP ou switch..."/></label>
      <div className="engineering-records">{opticalLinks.filter(l=>([l.code,l.name,l.pop_a_code,l.pop_b_code,l.switch_a_name,l.switch_b_name].join(' ')).toLowerCase().includes(opticalSearch.toLowerCase())).map(l=><div key={l.id}><b>{l.code} · {l.name}</b><span>{l.pop_a_code} → {l.switch_a_name} / {l.sfp_a_port} (ifIndex {l.if_index_a??'—'}) → fibra {l.fiber_number||'—'} → {l.switch_b_name} / {l.sfp_b_port} (ifIndex {l.if_index_b??'—'}) → {l.pop_b_code} · {l.capacity_mbps?l.capacity_mbps/1000+' Gbps':'capacidade não informada'} · Cadastro: {l.operational_status} · Monitor: {fiberMonitorStatuses.find(st=>st.link_id===l.id)?.status||'UNKNOWN'}</span></div>)}{!opticalLinks.length&&<p>Nenhum enlace SFP cadastrado. Clique em “Novo enlace SFP” para começar.</p>}{opticalLinks.length>0&&!opticalLinks.some(l=>([l.code,l.name,l.pop_a_code,l.pop_b_code,l.switch_a_name,l.switch_b_name].join(' ')).toLowerCase().includes(opticalSearch.toLowerCase()))&&<p>Nenhum enlace corresponde à busca.</p>}</div>

      <div style={{border:'1px solid var(--border-color, rgba(128,128,128,.25))',borderRadius:12,padding:14,margin:'16px 0'}}>
        <h4>Vincular traçado ao monitoramento automático RX</h4>
        <p>Associe uma linha do mapa a um enlace cadastrado e escolha o item RX de cada ponta no Zabbix. Os limites são específicos do módulo e devem seguir a ficha técnica do SFP.</p>
        <div className="engineering-two">
          <label>Enlace SFP<select value={monitorForm.link_id} onChange={e=>setMonitorForm({...monitorForm,link_id:e.target.value})}><option value="">Selecione o enlace</option>{opticalLinks.map(l=><option key={l.id} value={l.id}>{l.code} · {l.name}</option>)}</select></label>
          <label>Traçado do mapa<select value={monitorForm.asset_id} onChange={e=>setMonitorForm({...monitorForm,asset_id:e.target.value})}><option value="">Selecione cabo / PTP</option>{assets.filter(a=>['FIBER_CABLE','PTP_LINK'].includes(a.asset_type)).map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></label>
          <label>Leitura RX ponta A<select value={monitorForm.rx_itemid_a} onChange={e=>setMonitorForm({...monitorForm,rx_itemid_a:e.target.value})}><option value="">Selecione item RX A</option>{(opticalTelemetry.items||[]).filter(i=>i.metric_direction==='RX'&&String(i.units||'').toLowerCase().includes('dbm')&&String(i.hostid||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.zabbix_hostid_a||'')&&String(i.port_id||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.sfp_a_port_id||'')).map(i=><option key={i.itemid} value={String(i.itemid)}>{i.zabbix_host} · {i.port_name||('ifIndex '+(i.if_index??'não identificado'))} · {i.name} · {i.lastvalue} {i.units||''}</option>)}</select></label>
          <label>Leitura RX ponta B<select value={monitorForm.rx_itemid_b} onChange={e=>setMonitorForm({...monitorForm,rx_itemid_b:e.target.value})}><option value="">Selecione item RX B</option>{(opticalTelemetry.items||[]).filter(i=>i.metric_direction==='RX'&&String(i.units||'').toLowerCase().includes('dbm')&&String(i.hostid||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.zabbix_hostid_b||'')&&String(i.port_id||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.sfp_b_port_id||'')).map(i=><option key={i.itemid} value={String(i.itemid)}>{i.zabbix_host} · {i.port_name||('ifIndex '+(i.if_index??'não identificado'))} · {i.name} · {i.lastvalue} {i.units||''}</option>)}</select></label>
          <label>Leitura TX ponta A (opcional)<select value={monitorForm.tx_itemid_a||''} onChange={e=>setMonitorForm({...monitorForm,tx_itemid_a:e.target.value})}><option value="">Sem leitura TX A</option>{(opticalTelemetry.items||[]).filter(i=>i.metric_direction==='TX'&&String(i.hostid||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.zabbix_hostid_a||'')&&String(i.port_id||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.sfp_a_port_id||'')).map(i=><option key={i.itemid} value={String(i.itemid)}>{i.port_name} · {i.name} · {i.lastvalue} {i.units||''}</option>)}</select></label>
          <label>Leitura TX ponta B (opcional)<select value={monitorForm.tx_itemid_b||''} onChange={e=>setMonitorForm({...monitorForm,tx_itemid_b:e.target.value})}><option value="">Sem leitura TX B</option>{(opticalTelemetry.items||[]).filter(i=>i.metric_direction==='TX'&&String(i.hostid||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.zabbix_hostid_b||'')&&String(i.port_id||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.sfp_b_port_id||'')).map(i=><option key={i.itemid} value={String(i.itemid)}>{i.port_name} · {i.name} · {i.lastvalue} {i.units||''}</option>)}</select></label>
          <label>Temperatura ponta A (opcional)<select value={monitorForm.temperature_itemid_a||''} onChange={e=>setMonitorForm({...monitorForm,temperature_itemid_a:e.target.value})}><option value="">Sem temperatura A</option>{(opticalTelemetry.items||[]).filter(i=>i.metric_direction==='TEMPERATURA'&&String(i.hostid||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.zabbix_hostid_a||'')&&String(i.port_id||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.sfp_a_port_id||'')).map(i=><option key={i.itemid} value={String(i.itemid)}>{i.port_name} · {i.name} · {i.lastvalue} {i.units||''}</option>)}</select></label>
          <label>Temperatura ponta B (opcional)<select value={monitorForm.temperature_itemid_b||''} onChange={e=>setMonitorForm({...monitorForm,temperature_itemid_b:e.target.value})}><option value="">Sem temperatura B</option>{(opticalTelemetry.items||[]).filter(i=>i.metric_direction==='TEMPERATURA'&&String(i.hostid||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.zabbix_hostid_b||'')&&String(i.port_id||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.sfp_b_port_id||'')).map(i=><option key={i.itemid} value={String(i.itemid)}>{i.port_name} · {i.name} · {i.lastvalue} {i.units||''}</option>)}</select></label>
          <label>Tensão ponta A (opcional)<select value={monitorForm.voltage_itemid_a||''} onChange={e=>setMonitorForm({...monitorForm,voltage_itemid_a:e.target.value})}><option value="">Sem tensão A</option>{(opticalTelemetry.items||[]).filter(i=>i.metric_direction==='TENSÃO'&&String(i.hostid||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.zabbix_hostid_a||'')&&String(i.port_id||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.sfp_a_port_id||'')).map(i=><option key={i.itemid} value={String(i.itemid)}>{i.port_name} · {i.name} · {i.lastvalue} {i.units||''}</option>)}</select></label>
          <label>Tensão ponta B (opcional)<select value={monitorForm.voltage_itemid_b||''} onChange={e=>setMonitorForm({...monitorForm,voltage_itemid_b:e.target.value})}><option value="">Sem tensão B</option>{(opticalTelemetry.items||[]).filter(i=>i.metric_direction==='TENSÃO'&&String(i.hostid||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.zabbix_hostid_b||'')&&String(i.port_id||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.sfp_b_port_id||'')).map(i=><option key={i.itemid} value={String(i.itemid)}>{i.port_name} · {i.name} · {i.lastvalue} {i.units||''}</option>)}</select></label>
          <label>Corrente laser ponta A (opcional)<select value={monitorForm.bias_current_itemid_a||''} onChange={e=>setMonitorForm({...monitorForm,bias_current_itemid_a:e.target.value})}><option value="">Sem corrente A</option>{(opticalTelemetry.items||[]).filter(i=>i.metric_direction==='CORRENTE'&&String(i.hostid||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.zabbix_hostid_a||'')&&String(i.port_id||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.sfp_a_port_id||'')).map(i=><option key={i.itemid} value={String(i.itemid)}>{i.port_name} · {i.name} · {i.lastvalue} {i.units||''}</option>)}</select></label>
          <label>Corrente laser ponta B (opcional)<select value={monitorForm.bias_current_itemid_b||''} onChange={e=>setMonitorForm({...monitorForm,bias_current_itemid_b:e.target.value})}><option value="">Sem corrente B</option>{(opticalTelemetry.items||[]).filter(i=>i.metric_direction==='CORRENTE'&&String(i.hostid||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.zabbix_hostid_b||'')&&String(i.port_id||'')===String(opticalLinks.find(l=>l.id===monitorForm.link_id)?.sfp_b_port_id||'')).map(i=><option key={i.itemid} value={String(i.itemid)}>{i.port_name} · {i.name} · {i.lastvalue} {i.units||''}</option>)}</select></label>
          <label>Degradação A (dBm)<input type="number" step="0.1" value={monitorForm.degraded_threshold_a} onChange={e=>setMonitorForm({...monitorForm,degraded_threshold_a:e.target.value})} placeholder="Ex.: conforme datasheet"/></label>
          <label>Crítico A (dBm)<input type="number" step="0.1" value={monitorForm.critical_threshold_a} onChange={e=>setMonitorForm({...monitorForm,critical_threshold_a:e.target.value})} placeholder="Mais negativo que degradação"/></label>
          <label>Degradação B (dBm)<input type="number" step="0.1" value={monitorForm.degraded_threshold_b} onChange={e=>setMonitorForm({...monitorForm,degraded_threshold_b:e.target.value})} placeholder="Ex.: conforme datasheet"/></label>
          <label>Crítico B (dBm)<input type="number" step="0.1" value={monitorForm.critical_threshold_b} onChange={e=>setMonitorForm({...monitorForm,critical_threshold_b:e.target.value})} placeholder="Mais negativo que degradação"/></label>
        </div>
        <button className="refresh import-button" disabled={saving} onClick={saveFiberMonitoring}>Salvar vínculo e ativar leitura RX</button>
      </div>
      <h4>Estado automático dos traçados</h4>
      <div className="engineering-records">{fiberMonitorStatuses.map(st=><div key={st.link_id}><b>{st.code} · {st.name} — {st.status}</b><span>{st.asset_code||'Sem traçado associado'} · {st.switch_a||'Switch A'} / {st.port_a||'Porta A'} · RX A: {st.rx_a??'—'} dBm · TX A: {st.tx_a?.value??'—'} {st.tx_a?.unit||''} · Temp A: {st.temperature_a?.value??'—'} {st.temperature_a?.unit||''} · {st.switch_b||'Switch B'} / {st.port_b||'Porta B'} · RX B: {st.rx_b??'—'} dBm · TX B: {st.tx_b?.value??'—'} {st.tx_b?.unit||''} · Temp B: {st.temperature_b?.value??'—'} {st.temperature_b?.unit||''} · Tensão A/B: {st.voltage_a?.value??'—'} / {st.voltage_b?.value??'—'} · Corrente A/B: {st.bias_current_a?.value??'—'} / {st.bias_current_b?.value??'—'} · {st.reason}</span></div>)}{!fiberMonitorStatuses.length&&<p>Nenhum traçado vinculado ao monitoramento RX ainda.</p>}</div>
      <div style={{border:'1px solid var(--border-color, rgba(128,128,128,.25))',borderRadius:12,padding:14,margin:'16px 0'}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,flexWrap:'wrap'}}><div><h4 style={{margin:'0 0 4px'}}>Central de alertas de fibra</h4><small>Ocorrências persistidas a partir das transições RX do Zabbix</small></div><b>{fiberAlerts.filter(a=>a.event_status!=='RESOLVED').length} em aberto</b></div>
        <div className="engineering-records">{fiberAlerts.map(a=><div key={a.id}>
          <b style={{color:a.severity==='CRITICAL'?'#dc3545':a.event_status==='RESOLVED'?'#159957':'#d97706'}}>{a.severity==='CRITICAL'?'CRÍTICO':'ATENÇÃO'} · {a.code} · {a.name} · {a.fiber_status}</b>
          <span>{a.asset_code||'Traçado não identificado'} · {a.pop_a||'POP A'} / {a.switch_a||'Switch A'} / {a.port_a||'Porta A'} ↔ {a.pop_b||'POP B'} / {a.switch_b||'Switch B'} / {a.port_b||'Porta B'} · RX A {a.rx_a??'—'} dBm · RX B {a.rx_b??'—'} dBm · Início {a.started_at?new Date(a.started_at).toLocaleString('pt-BR'):'—'} · {a.reason} · Estado: {a.event_status}</span>
          {a.event_status==='OPEN'&&<button type="button" className="refresh" onClick={async()=>{try{const r=await apiFetch(API+'/api/v1/network/engineering/fiber/monitoring/alerts/'+a.id+'/acknowledge',{method:'POST'});const d=await r.json();if(!r.ok)throw new Error(d.detail||'Falha ao reconhecer alarme.');setMessage(d.message||'Alarme reconhecido.');const q=await apiFetch(API+'/api/v1/network/engineering/fiber/monitoring/alerts?limit=100');if(q.ok){const j=await q.json();setFiberAlerts(j.items||[]);}}catch(e){setError(e.message||'Falha ao reconhecer alarme.');}}}>Reconhecer alarme</button>}
        </div>)}{!fiberAlerts.length&&<p>Nenhuma ocorrência registrada. Alarmes serão criados quando o RX configurado sair dos limites.</p>}</div>
      </div>
      <h4>Localizar roteadores, switches e equipamentos MPLS pelo IP (Zabbix)</h4>
      <p>Pesquisa os equipamentos descobertos pelo conector, incluindo os endereços das interfaces de gerenciamento.</p>
      <input value={zabbixHostSearch} onChange={e=>setZabbixHostSearch(e.target.value)} placeholder="Buscar por IP, hostname ou nome do equipamento..." style={{width:'100%',marginBottom:10}}/>
      <div className="engineering-records">{zabbixHosts.filter(h=>{const ips=(h.interfaces||[]).map(i=>i.ip||i.dns||'').join(' ');return (String(h.name||'')+' '+String(h.host||'')+' '+ips).toLowerCase().includes(zabbixHostSearch.toLowerCase());}).slice(0,40).map(h=><div key={h.hostid}><b>{h.name||h.host} · {h.status==='0'?'Monitorado':'Desabilitado'}</b><span>IP(s): {(h.interfaces||[]).map(i=>i.ip||i.dns).filter(Boolean).join(', ')||'Sem IP informado'} · Host ID: {h.hostid}</span></div>)}{!zabbixHosts.length&&<p>Aguardando lista de hosts do conector Zabbix.</p>}</div>
      <h4>Telemetria óptica recebida do Zabbix</h4>
      <p>{opticalTelemetry.connected?'Conector recebido em '+(opticalTelemetry.last_connector_seen||'horário não informado')+' · Zabbix '+(opticalTelemetry.zabbix_version||'versão não informada'):'Aguardando comunicação do conector Zabbix.'}</p>
      {opticalTelemetry.notice&&<p>{opticalTelemetry.notice}</p>}
      <div className="engineering-records">{(opticalTelemetry.items||[]).slice(0,100).map(item=><div key={item.itemid}><b>{item.inventory_device||item.zabbix_host} · {item.metric_direction} · {item.name}</b><span>{item.lastvalue??'Sem leitura'} {item.units||''} · {item.port_name||'Porta não associada'} {item.if_index!=null?'(ifIndex '+item.if_index+')':''} · {item.port_association==='MATCHED_BY_IFINDEX'?'associada por ifIndex':'sem associação física confirmada'} · chave {item.key_||'—'} · coleta {item.lastclock?new Date(Number(item.lastclock)*1000).toLocaleString('pt-BR'):'horário não informado'}</span></div>)}</div></>}
      
    </section>
    <section className="engineering-card engineering-import" id="engineering-import" style={{scrollMarginTop:80}}>
      <h3><Upload size={17}/> Importar e exportar KMZ / KML</h3>
      <div className="engineering-two"><label>Arquivo KML ou KMZ<input type="file" accept=".kml,.kmz" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><label>Fibras padrão na importação<select value={tech.fiber_count} onChange={e=>set('fiber_count',e.target.value)}>{[12,24,36,48,60,72,96,144,288].map(n=><option key={n}>{n}</option>)}</select></label></div>
      <div className="map-tools"><button className="refresh import-button" type="button" disabled={!file||saving} onClick={loadKmzAsReference}>Usar somente linhas como referência</button><button className="refresh" type="button" disabled={!file||saving} onClick={importKmz}>Importar para inventário</button><button className="refresh" type="button" disabled={saving} onClick={removeImportedKmz} style={{color:'#b91c1c',borderColor:'#ef4444'}}>Remover importações KMZ</button><a className="refresh" href={API+'/api/v1/network/engineering/export/google-earth.kmz'}><Download size={15}/> Exportar KMZ engenharia</a><a className="refresh" href={API+'/api/v1/network/export/google-earth.kmz'}>Exportar KMZ backbone</a></div>
      {importStatus&&<div role="status" aria-live="polite" style={{marginTop:12,padding:12,border:'1px solid #cbd5e1',borderRadius:8,background:'#f8fafc'}}>
        <div style={{display:'flex',justifyContent:'space-between',gap:12,marginBottom:7,fontWeight:700}}><span>{importStatus}</span><span>{importProgress}%</span></div>
        <div style={{height:12,background:'#e2e8f0',borderRadius:99,overflow:'hidden'}}><div style={{height:'100%',width:importProgress+'%',background:importProgress===100?'#16a34a':'#2563eb',transition:'width .2s ease'}}/></div>
      </div>}
    </section>
    <section className="engineering-card" id="engineering-records" style={{scrollMarginTop:80}}><h3>Elementos geográficos cadastrados ({assets.length})</h3><div className="engineering-records">{assets.filter(a=>(a.name+' '+a.code+' '+a.asset_type).toLowerCase().includes(projectSearch.toLowerCase())).slice(0,100).map(a=><div key={a.id}><b>{a.name}</b><span>{a.code} · {a.asset_type}</span><button type="button" className="refresh" onClick={()=>editAsset(a)}>Editar</button></div>)}{!assets.length&&<p>Nenhum elemento técnico desenhado ainda.</p>}</div></section>
    <section className="engineering-card"><h3>Fichas técnicas salvas ({docs.length})</h3><div className="engineering-records">{docs.slice(0,20).map(d=><div key={d.id}><b>{d.title}</b><span>{d.document_type} · {new Date(d.updated_at).toLocaleString('pt-BR')}</span></div>)}{!docs.length&&<p>Nenhuma ficha técnica cadastrada.</p>}</div></section>
    {message&&<div className="import-result">{message}</div>}{error&&<div className="error-banner"><AlertTriangle size={16}/>{error}</div>}
    {toolPanel&&<div className="fiberdocs-tool-pop"><button onClick={()=>setToolPanel('')}>×</button><b>{toolPanel}</b><p>Ferramenta do módulo de engenharia da rede.</p>{toolPanel==='Buscar elemento'&&<input placeholder="Buscar por código ou nome..." value={projectSearch} onChange={e=>setProjectSearch(e.target.value)}/>}</div>}</div>;
}
