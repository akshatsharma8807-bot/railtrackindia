import type { TrainSchedule } from '../types/rail';

export interface CatalogStats {
  totalTrains: number;
  totalStations: number;
  trainsWithStops: number;
}

export interface CatalogTrainSummary {
  trainNumber: string;
  trainName: string;
  type: string;
  fromCode: string;
  fromName: string;
  toCode: string;
  toName: string;
  departureIst: string;
  arrivalIst: string;
  totalDistanceKm: number;
  durationMinutes: number;
  stopCount: number;
}

export interface CatalogStation {
  code: string;
  name: string;
  city: string;
  state: string;
  zone: string;
  lat: number;
  lng: number;
}

export interface CatalogBetweenRow extends CatalogTrainSummary {
  fromStopDep: string;
  toStopArr: string;
  segmentKm: number;
}

export interface CatalogBoardRow extends CatalogTrainSummary {
  scheduledArrival: string;
  scheduledDeparture: string;
  haltMinutes: number;
  day: number;
}

export function summaryToMinimalSchedule(s: CatalogTrainSummary): TrainSchedule {
  return {
    trainNumber: s.trainNumber,
    trainName: s.trainName,
    type: s.type,
    fromCode: s.fromCode,
    fromName: s.fromName,
    toCode: s.toCode,
    toName: s.toName,
    runningDays: [],
    totalDistanceKm: s.totalDistanceKm,
    durationMinutes: s.durationMinutes,
    stops: [
      {
        stationCode: s.fromCode,
        stationName: s.fromName,
        day: 1,
        scheduledArrival: 'Source',
        scheduledDeparture: s.departureIst || '—',
        haltMinutes: 0,
        distanceKm: 0,
        platform: null,
        isHalt: true,
      },
      {
        stationCode: s.toCode,
        stationName: s.toName,
        day: Math.max(1, Math.floor(s.durationMinutes / 1440) + 1),
        scheduledArrival: s.arrivalIst || '—',
        scheduledDeparture: 'Dest',
        haltMinutes: 0,
        distanceKm: s.totalDistanceKm,
        platform: null,
        isHalt: true,
      },
    ],
    source: 'local-ist',
  };
}

let statsCache: Promise<CatalogStats> | null = null;

export function fetchCatalogStats(): Promise<CatalogStats> {
  if (!statsCache) {
    statsCache = fetch('/api/catalog/stats')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed'))))
      .catch(() => {
        statsCache = null;
        return { totalTrains: 13780, totalStations: 9609, trainsWithStops: 12664 };
      });
  }
  return statsCache;
}

export async function searchCatalogTrains(
  query: string,
  options?: { limit?: number; offset?: number; type?: string; signal?: AbortSignal }
): Promise<{ total: number; catalogTotal: number; results: CatalogTrainSummary[] }> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (options?.type && options.type !== 'all') params.set('type', options.type);
  params.set('limit', String(options?.limit ?? 30));
  if (options?.offset) params.set('offset', String(options.offset));

  const res = await fetch(`/api/catalog/trains?${params.toString()}`, { signal: options?.signal });
  if (!res.ok) throw new Error('Catalog train search failed');
  return res.json();
}

export async function fetchCatalogTrainSchedule(
  trainNumber: string
): Promise<TrainSchedule | null> {
  try {
    const res = await fetch(`/api/catalog/trains/${encodeURIComponent(trainNumber)}`);
    if (!res.ok) return null;
    return (await res.json()) as TrainSchedule;
  } catch {
    return null;
  }
}

export async function searchCatalogStations(
  query: string,
  limit = 16,
  signal?: AbortSignal
): Promise<CatalogStation[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  params.set('limit', String(limit));
  const res = await fetch(`/api/catalog/stations?${params.toString()}`, { signal });
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: CatalogStation[] };
  return data.results ?? [];
}

export async function fetchCatalogBetweenStations(
  fromCode: string,
  toCode: string,
  limit = 50
): Promise<{ total: number; results: CatalogBetweenRow[] }> {
  const params = new URLSearchParams({ from: fromCode, to: toCode, limit: String(limit) });
  const res = await fetch(`/api/catalog/between?${params.toString()}`);
  if (!res.ok) return { total: 0, results: [] };
  return res.json();
}

export async function fetchCatalogStationBoard(
  stationCode: string,
  limit = 60
): Promise<{ stationCode: string; stationName: string; total: number; results: CatalogBoardRow[] }> {
  const res = await fetch(
    `/api/catalog/stations/${encodeURIComponent(stationCode)}/board?limit=${limit}`
  );
  if (!res.ok) return { stationCode, stationName: stationCode, total: 0, results: [] };
  return res.json();
}
