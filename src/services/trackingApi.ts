import type {
  AlertStatus,
  GeoSearchResult,
  GeofenceZone,
  TrackPoint,
  TrackingAlert,
  TrackingDevice,
  TrackingSnapshot,
} from '../types/tracking';

export function formatIstDateTime(ms: number): string {
  const d = new Date(ms);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.day}-${map.month}-${map.year} ${map.hour}:${map.minute}:${map.second} IST`;
}

export function formatIstShortDate(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(new Date(ms));
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.day}-${map.month}-${map.year}`;
}

export function formatCompass(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  return `${dirs[idx]} ${Math.round(deg)}°`;
}

export function getTrackingWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/tracking`;
}

export async function fetchTrackingState(): Promise<TrackingSnapshot> {
  const res = await fetch('/api/tracking/state');
  if (!res.ok) throw new Error('Failed to load tracking state');
  return res.json();
}

export async function fetchDeviceHistory(deviceId: string): Promise<TrackPoint[]> {
  const res = await fetch(`/api/tracking/devices/${encodeURIComponent(deviceId)}/history`);
  if (!res.ok) return [];
  const json = (await res.json()) as { points?: TrackPoint[] };
  return json.points ?? [];
}

export async function registerTrackingDevice(payload: {
  name: string;
  code: string;
  category: string;
  assignee: string;
  phone: string;
  state: string;
  district: string;
  pinCode: string;
  speedLimitKmh: number;
  lat: number;
  lng: number;
  actorName?: string;
  actorRole?: string;
}): Promise<TrackingDevice> {
  const res = await fetch('/api/tracking/devices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to register device');
  return data;
}

export async function patchTrackingDevice(
  id: string,
  payload: Partial<Pick<TrackingDevice, 'sharingEnabled' | 'speedLimitKmh' | 'status'>> & {
    actorName?: string;
    actorRole?: string;
  }
): Promise<TrackingDevice> {
  const res = await fetch(`/api/tracking/devices/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to update device');
  return res.json();
}

export async function deleteTrackingDevice(id: string): Promise<void> {
  const res = await fetch(`/api/tracking/devices/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete device');
}

export async function createGeofenceZone(payload: {
  name: string;
  state: string;
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  alertOnEntry: boolean;
  alertOnExit: boolean;
  actorName?: string;
  actorRole?: string;
}): Promise<GeofenceZone> {
  const res = await fetch('/api/tracking/geofences', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to create geofence');
  return data;
}

export async function deleteGeofenceZone(id: string): Promise<void> {
  const res = await fetch(`/api/tracking/geofences/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete geofence');
}

export async function triggerSosAlert(payload: {
  deviceId?: string;
  lat?: number;
  lng?: number;
  message?: string;
  state?: string;
  actorName?: string;
  actorRole?: string;
}): Promise<TrackingAlert> {
  const res = await fetch('/api/tracking/sos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to trigger SOS');
  return res.json();
}

export async function updateAlertStatus(
  id: string,
  status: AlertStatus,
  actorName?: string,
  actorRole?: string
): Promise<TrackingAlert> {
  const res = await fetch(`/api/tracking/alerts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, actorName, actorRole }),
  });
  if (!res.ok) throw new Error('Failed to update alert');
  return res.json();
}

export async function setDemoStreamActive(active: boolean): Promise<boolean> {
  const res = await fetch('/api/tracking/demo-stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ active }),
  });
  if (!res.ok) return active;
  const data = (await res.json()) as { demoStreamActive: boolean };
  return data.demoStreamActive;
}

export async function searchIndiaGeo(query: string): Promise<GeoSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    const res = await fetch(`/api/geo/search?q=${encodeURIComponent(q)}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: GeoSearchResult[] };
    return data.results ?? [];
  } catch {
    return [];
  }
}
