import type { GisFeature, GisGeometry, CustomLayer, StationInfo } from './types/gis';
const base = (import.meta.env.VITE_BACK_END_URL ?? '').replace(/\/$/, '');
export const fardadUrl = (import.meta.env.VITE_FARDAD_URL ?? 'http://localhost:5173').replace(/\/$/, '');
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
export function logout() { localStorage.removeItem('geo_token'); }
export async function request<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const token = localStorage.getItem('geo_token');
  let response: Response;
  try {
    response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Token ${token}` } : {}) }, body: data === undefined ? undefined : JSON.stringify(data) });
  } catch { throw new ApiError(0, 'اتصال به سرور برقرار نشد.'); }
  if (!response.ok) {
    if (response.status === 401 && localStorage.getItem('geo_token') === token) logout();
    const flatten = (v: unknown): string => typeof v === 'string' ? v : v && typeof v === 'object' ? Object.values(v).map(flatten).join(' ') : '';
    throw new ApiError(response.status, flatten(await response.json().catch(() => null)) || 'درخواست ناموفق بود.');
  }
  return response.status === 204 ? undefined as T : response.json();
}
export async function mapLogin(phone: string, password: string) {
  const result = await request<{token: string}>('/api/accounts/map-login/', 'POST', {phone, password});
  localStorage.setItem('geo_token', result.token);
}
export const getMe = () => request<{id: number; phone: string; can_use_map: boolean}>('/api/accounts/me/');
export const getProjects = () => request<{id:number; name:string}[]>('/api/map/projects/');
export const getStations = (project: number) => request<StationInfo[]>(`/api/map/projects/${project}/stations/`);
export interface LayerRecord { id: number; name: string; color: string; kind: 'general' | 'station' }
export interface FeatureRecord { id: number; name: string; station: number | null; station_info: StationInfo | null; geometry: GisGeometry; custom_fields: Record<string,string>; circle_radius_m?: number | null }
export const createLayer = (project: number, data: Omit<LayerRecord,'id'>) => request<LayerRecord>(`/api/map/projects/${project}/layers/`, 'POST', data);
export const removeLayer = (id: string) => request<void>(`/api/map/layers/${id}/`, 'DELETE');
export const removeFeature = (id: string) => request<void>(`/api/map/features/${id}/`, 'DELETE');
export function toFeature(row: FeatureRecord, layer: LayerRecord): GisFeature {
  return { type: 'Feature', geometry: row.geometry, properties: { id: String(row.id),
    name_local: row.station_info?.name || row.name, layer: 'custom', custom_layer_id: String(layer.id),
    custom_layer_name: layer.name, custom_fields: row.custom_fields,
    station_id: row.station ?? undefined, station_info: row.station_info ?? undefined,
    circle_radius_m: row.circle_radius_m ?? undefined } };
}
export async function getLayers(project: number): Promise<CustomLayer[]> {
  const layers = await request<LayerRecord[]>(`/api/map/projects/${project}/layers/`);
  return Promise.all(layers.map(async layer => ({ ...layer, id: String(layer.id), visible: true,
    features: (await request<FeatureRecord[]>(`/api/map/layers/${layer.id}/features/`)).map(row => toFeature(row, layer)) })));
}
export async function saveFeatures(layer: CustomLayer, features: GisFeature[]) {
  const payload = features.map(f => ({ name: f.properties.name_local, station: f.properties.station_id ?? null,
    geometry: f.geometry, custom_fields: f.properties.custom_fields ?? {}, circle_radius_m: f.properties.circle_radius_m ?? null }));
  const rows = await request<FeatureRecord[]>(`/api/map/layers/${layer.id}/features/`, 'POST', payload);
  return rows.map(row => toFeature(row, {...layer, id: Number(layer.id)}));
}
export const importLayer = (project: number, payload: {name:string;color:string;features:GisFeature[]}) =>
  request<LayerRecord>(`/api/map/projects/${project}/import/`, 'POST', {name:payload.name,color:payload.color,
    features:payload.features.map(f => ({name:f.properties.name_local,geometry:f.geometry,
      custom_fields:f.properties.custom_fields ?? {},circle_radius_m:f.properties.circle_radius_m ?? null}))});
export const getStation = (id: number) => request<StationInfo & {circuits:string[]; equipment_counts:Record<string,number>}>(`/api/map/stations/${id}/`);
