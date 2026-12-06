let mapsPromise;
export function loadGoogleMaps(key) {
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (!key) return Promise.reject(new Error('Chave Google Maps ausente: configure VITE_GOOGLE_MAPS_API_KEY no Railway frontend.'));
  if (mapsPromise) return mapsPromise;
  mapsPromise = new Promise((resolve, reject) => {
    const prior = document.querySelector('script[src*="maps.googleapis.com/maps/api/js"]');
    if (prior) {
      prior.addEventListener('load', () => window.google?.maps ? resolve(window.google.maps) : reject(new Error('Google Maps carregou sem disponibilizar a API.')), { once: true });
      prior.addEventListener('error', () => reject(new Error('Falha de rede ao carregar Google Maps JavaScript API.')), { once: true });
      return;
    }
    const callback = '__slMonitorMapsReady';
    window[callback] = () => { delete window[callback]; if (window.google?.maps) resolve(window.google.maps); else reject(new Error('Google Maps não disponibilizou a API.')); };
    const script = document.createElement('script');
    script.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key) + '&v=weekly&libraries=drawing&callback=' + callback;
    script.async = true; script.defer = true;
    script.onerror = () => { delete window[callback]; mapsPromise = undefined; reject(new Error('Não foi possível carregar Google Maps. Verifique chave, faturamento, APIs e domínio autorizado.')); };
    document.head.appendChild(script);
  });
  return mapsPromise;
}
