import type {
  ApiStatusInfo,
  ApiTestResult,
  LiveTrainStatus,
  PnrResult,
  StationBoardResponse,
  TrainSchedule,
} from '../types/rail';

export interface ApiSearchTrainHit {
  trainNumber: string;
  trainName: string;
  fromCode: string;
  fromName: string;
  toCode: string;
  toName: string;
  type: string;
}

export interface ApiSearchResponse {
  provider: string;
  fromApi: boolean;
  rateLimited?: boolean;
  retryAfterSeconds?: number;
  results: ApiSearchTrainHit[];
}

export async function fetchApiStatus(): Promise<ApiStatusInfo> {
  const res = await fetch('/api/rail/status');
  if (!res.ok) throw new Error('Unable to check API status');
  return (await res.json()) as ApiStatusInfo;
}

export async function testLiveApiConnection(): Promise<ApiTestResult> {
  const res = await fetch('/api/rail/test', { method: 'POST' });
  if (!res.ok) throw new Error('Connection test request failed');
  return (await res.json()) as ApiTestResult;
}

export async function fetchLiveTrainStatus(trainNumber: string): Promise<LiveTrainStatus> {
  const res = await fetch(`/api/rail/trains/${encodeURIComponent(trainNumber)}/live`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as LiveTrainStatus;
}

export async function searchTrainsApi(query: string): Promise<ApiSearchResponse> {
  const res = await fetch(`/api/rail/search?q=${encodeURIComponent(query)}`);
  if (!res.ok) {
    return { provider: 'none', fromApi: false, results: [] };
  }
  return (await res.json()) as ApiSearchResponse;
}

export interface ApiStationHit {
  code: string;
  name: string;
  city: string;
  state: string;
  zone: string;
}

export async function searchStationsApi(query: string): Promise<{ fromApi: boolean; results: ApiStationHit[] }> {
  const res = await fetch(`/api/rail/stations/search?q=${encodeURIComponent(query)}`);
  if (!res.ok) return { fromApi: false, results: [] };
  return (await res.json()) as { fromApi: boolean; results: ApiStationHit[] };
}

export async function fetchLiveStationBoard(stationCode: string): Promise<StationBoardResponse> {
  const res = await fetch(`/api/rail/stations/${encodeURIComponent(stationCode)}/live`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as StationBoardResponse;
}

export async function lookupPnrApi(pnr: string): Promise<PnrResult> {
  const res = await fetch(`/api/rail/pnr/${encodeURIComponent(pnr)}`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as PnrResult;
}

// Convert metadata-only API search hit into a TrainSchedule WITHOUT overwriting any existing live override.
export function apiHitToSchedule(hit: ApiSearchTrainHit): TrainSchedule {
  return {
    trainNumber: hit.trainNumber,
    trainName: hit.trainName,
    type: hit.type || 'Express',
    fromCode: hit.fromCode || '—',
    fromName: hit.fromName || hit.fromCode || 'Source',
    toCode: hit.toCode || '—',
    toName: hit.toName || hit.toCode || 'Destination',
    runningDays: [],
    totalDistanceKm: 0,
    durationMinutes: 0,
    stops: [],
    source: 'api-search',
  };
}
