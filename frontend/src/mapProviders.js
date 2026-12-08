const STORAGE_KEY = 'sl-monitor.map-settings.v1';
export const MAP_PROVIDERS = [
  { id: 'osm', name: 'OpenStreetMap', key: null, description: 'Gratuito; mapa de ruas.' },
  { id: 'google', name: 'Google Maps', key: 'google', description: 'Ruas, satélite, híbrido e terreno.' },
  { id: 'mapbox', name: 'Mapbox', key: 'mapbox', description: 'Ruas e satélite; requer token.' },
  { id: 'here', name: 'HERE Maps', key: 'here', description: 'Mapa base e satélite; requer chave.' },
  { id: 'azure', name: 'Azure Maps', key: 'azure', description: 'Mapa de ruas e imagem; requer chave.' }
];
export const DEFAULT_MAP_SETTINGS = { provider:'osm', style:'street', keys:{google:'',mapbox:'',here:'',azure:''} };
export function getMapSettings() {
  try { const saved=JSON.parse(window.localStorage.getItem(STORAGE_KEY)||'{}'); return {...DEFAULT_MAP_SETTINGS,...saved,keys:{...DEFAULT_MAP_SETTINGS.keys,...(saved.keys||{})}}; }
  catch { return {...DEFAULT_MAP_SETTINGS,keys:{...DEFAULT_MAP_SETTINGS.keys}}; }
}
export function saveMapSettings(settings) {
  const next={...DEFAULT_MAP_SETTINGS,...settings,keys:{...DEFAULT_MAP_SETTINGS.keys,...(settings.keys||{})}};
  window.localStorage.setItem(STORAGE_KEY,JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('sl-map-settings-changed',{detail:next}));
  return next;
}
export function getProviderTile(settings) {
  const key=settings.keys?.[settings.provider]||'',sat=settings.style==='satellite';
  if(settings.provider==='mapbox') return key?{url:'https://api.mapbox.com/styles/v1/mapbox/'+(sat?'satellite-streets-v12':'streets-v12')+'/tiles/256/{z}/{x}/{y}?access_token='+encodeURIComponent(key),attribution:'© Mapbox © OpenStreetMap',maxZoom:22}:null;
  if(settings.provider==='here') return key?{url:'https://maps.hereapi.com/v3/base/'+(sat?'satellite':'mc')+'/{z}/{x}/{y}/png?apiKey='+encodeURIComponent(key),attribution:'© HERE',maxZoom:20}:null;
  if(settings.provider==='azure') return key?{url:'https://atlas.microsoft.com/map/tile?api-version=2.1&tilesetId='+(sat?'microsoft.imagery':'microsoft.base.road')+'&zoom={z}&x={x}&y={y}&tileSize=256&subscription-key='+encodeURIComponent(key),attribution:'© Microsoft Azure Maps',maxZoom:20}:null;
  return {url:'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',attribution:'© OpenStreetMap contributors',maxZoom:19};
}
export function applyGoogleBaseMap(map,settings) {
  if(!window.google?.maps||!map)return false;
  if(settings.provider==='google') {
    map.setMapTypeId(settings.style==='satellite'?'satellite':settings.style==='hybrid'?'hybrid':settings.style==='terrain'?'terrain':'roadmap');
    map.setOptions({streetViewControl:true,mapTypeControl:true}); return true;
  }
  const tile=getProviderTile(settings); if(!tile)return false;
  const type=new window.google.maps.ImageMapType({tileSize:new window.google.maps.Size(256,256),maxZoom:tile.maxZoom,name:MAP_PROVIDERS.find(p=>p.id===settings.provider)?.name||settings.provider,alt:tile.attribution,getTileUrl:(coord,z)=>tile.url.replace('{z}',String(z)).replace('{x}',String(coord.x)).replace('{y}',String(coord.y))});
  map.mapTypes.set('sl-external-provider',type); map.setMapTypeId('sl-external-provider'); map.setOptions({streetViewControl:true,streetViewControlOptions:{position:window.google.maps.ControlPosition.TOP_RIGHT},mapTypeControl:true,mapTypeControlOptions:{mapTypeIds:['roadmap','satellite','terrain','sl-external-provider'],position:window.google.maps.ControlPosition.BOTTOM_LEFT,style:window.google.maps.MapTypeControlStyle.DROPDOWN_MENU}}); return true;
}
