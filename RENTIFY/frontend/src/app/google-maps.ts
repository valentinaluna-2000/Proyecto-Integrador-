export type Coordinates = { lat: number; lng: number };
type MapInstance = { addListener(event: string, callback: (event: { latLng?: { lat(): number; lng(): number } }) => void): { remove(): void }; setCenter(position: Coordinates): void };
type MarkerInstance = { map: MapInstance | null; position?: Coordinates | { lat(): number; lng(): number }; addEventListener(type: string, listener: () => void): void; removeEventListener(type: string, listener: () => void): void };
type MapsApi = {
  importLibrary(name: 'maps'): Promise<{ Map: new (element: HTMLElement, options: object) => MapInstance }>;
  importLibrary(name: 'marker'): Promise<{ AdvancedMarkerElement: new (options: object) => MarkerInstance }>;
};

let loading: Promise<MapsApi> | undefined;
let loadedKey: string | undefined;
const failureListeners = new Set<() => void>();
let authHandlerInstalled = false;

export function onMapFailure(listener: () => void): () => void {
  failureListeners.add(listener);
  return () => failureListeners.delete(listener);
}

export function coordinates(lat: unknown, lng: unknown): Coordinates | null {
  if (typeof lat !== 'string' || typeof lng !== 'string' || !lat.trim() || !lng.trim()) return null;
  const latitude = Number(lat), longitude = Number(lng);
  return Number.isFinite(latitude) && Number.isFinite(longitude) &&
    latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180
    ? { lat: latitude, lng: longitude } : null;
}

export function loadGoogleMaps(key: string): Promise<MapsApi> {
  if (!key || key === 'YOUR_GOOGLE_MAPS_DEMO_KEY') return Promise.reject(new Error('Maps no configurado'));
  if (loading) return loadedKey === key ? loading : Promise.reject(new Error('Clave de Maps distinta'));
  loadedKey = key;
  if (!authHandlerInstalled) {
    const target = window as unknown as { gm_authFailure?: () => void };
    const previous = target.gm_authFailure;
    target.gm_authFailure = () => { previous?.(); failureListeners.forEach((listener) => listener()); };
    authHandlerInstalled = true;
  }
  loading = new Promise<MapsApi>((resolve, reject) => {
    const script = document.createElement('script');
    const callbackWindow = window as unknown as { rentifyMapsReady?: () => void; google?: { maps?: MapsApi } };
    const timeout = setTimeout(() => fail(), 15000);
    function fail() {
      clearTimeout(timeout);
      delete callbackWindow.rentifyMapsReady;
      script.remove();
      reject(new Error('Maps no disponible'));
    }
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&callback=rentifyMapsReady`;
    script.async = true;
    script.onerror = fail;
    callbackWindow.rentifyMapsReady = () => {
      clearTimeout(timeout);
      delete callbackWindow.rentifyMapsReady;
      const maps = callbackWindow.google?.maps;
      if (!maps?.importLibrary) { fail(); return; }
      resolve(maps);
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => { loading = undefined; loadedKey = undefined; throw error; });
  return loading;
}

export async function createPropertyMap(element: HTMLElement, position: Coordinates, key: string): Promise<MarkerInstance> {
  const api = await loadGoogleMaps(key);
  const [{ Map }, { AdvancedMarkerElement }] = await Promise.all([api.importLibrary('maps'), api.importLibrary('marker')]);
  const map = new Map(element, { center: position, zoom: 14, mapId: 'DEMO_MAP_ID' });
  return new AdvancedMarkerElement({ map, position });
}

export function numericCoordinates(lat: unknown, lng: unknown): Coordinates | null {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 ? { lat, lng } : null;
}

export async function createLocationSelector(element: HTMLElement, position: Coordinates, key: string, onSelect: (position: Coordinates) => void) {
  const api = await loadGoogleMaps(key);
  const [{ Map }, { AdvancedMarkerElement }] = await Promise.all([api.importLibrary('maps'), api.importLibrary('marker')]);
  const map = new Map(element, { center: position, zoom: 14, mapId: 'DEMO_MAP_ID' });
  const marker = new AdvancedMarkerElement({ map, position, gmpDraggable: true, title: 'Ubicación del alojamiento; arrastrá para ajustar' });
  const click = map.addListener('click', (event) => {
    if (!event.latLng) return;
    const selected = numericCoordinates(event.latLng.lat(), event.latLng.lng());
    if (selected) { marker.position = selected; onSelect(selected); }
  });
  const drag = () => {
    const current = marker.position;
    if (!current) return;
    const selected = numericCoordinates(typeof current.lat === 'function' ? current.lat() : current.lat, typeof current.lng === 'function' ? current.lng() : current.lng);
    if (selected) onSelect(selected);
  };
  marker.addEventListener('gmp-dragend', drag);
  return {
    setPosition(selected: Coordinates) { marker.position = selected; map.setCenter(selected); },
    destroy() { click.remove(); marker.removeEventListener('gmp-dragend', drag); marker.map = null; },
  };
}
