export type RailProvider = 'railradar' | 'rapidapi' | 'indianrailapi' | 'none';

export type NavTab = 'home' | 'search' | 'live' | 'map' | 'board' | 'saved' | 'profile';

export type ThemeMode = 'system' | 'light' | 'dark';

export type SearchMode = 'all' | 'number' | 'name';

export type RefreshIntervalSec = 30 | 45 | 60;

export interface StationInfo {
  code: string;
  name: string;
  city: string;
  state: string;
  zone: string;
  lat: number;
  lng: number;
}

export interface RouteStop {
  stationCode: string;
  stationName: string;
  day: number;
  scheduledArrival: string;   // "HH:mm" in IST or "Source"
  scheduledDeparture: string; // "HH:mm" in IST or "Dest"
  haltMinutes: number;
  distanceKm: number;
  zone?: string;
  lat?: number;
  lng?: number;
  // Strictly populated ONLY from verified live API responses (never fabricated)
  actualArrival?: string | null;
  actualDeparture?: string | null;
  delayArrivalMinutes?: number | null;
  delayDepartureMinutes?: number | null;
  platform?: string | null;
  hasArrived?: boolean;
  hasDeparted?: boolean;
  isCurrent?: boolean;
  isCancelled?: boolean;
  isDiverted?: boolean;
  isHalt?: boolean;
}

export interface TrainSchedule {
  trainNumber: string;
  trainName: string;
  type: string;
  fromCode: string;
  fromName: string;
  toCode: string;
  toName: string;
  runningDays: string[]; // ['Mon', 'Tue', ...]
  totalDistanceKm: number;
  durationMinutes: number;
  stops: RouteStop[];
  source: 'local-ist' | 'api-search' | 'api-live';
}

export interface TrainException {
  type: string;
  message: string;
  stationCode?: string;
}

export interface LiveTrainStatus {
  trainNumber: string;
  trainName?: string;
  verifiedLive: boolean;
  isLive: boolean;
  provider: RailProvider;
  statusMessage: string;
  sourceDateIst?: string;
  fetchedAtIst: string;
  fetchedAtMs: number;
  overallDelayMinutes: number | null;
  currentStationCode: string | null;
  currentStationName: string | null;
  currentLocationText: string | null;
  currentLat: number | null;
  currentLng: number | null;
  nextStationCode: string | null;
  nextStationName: string | null;
  lastUpdatedText: string | null;
  exceptions: TrainException[];
  stops: RouteStop[];
  rateLimited?: boolean;
  retryAfterSeconds?: number;
}

export interface StationBoardEntry {
  trainNumber: string;
  trainName: string;
  fromCode?: string;
  fromName?: string;
  toCode?: string;
  toName?: string;
  scheduledArrival: string;
  scheduledDeparture: string;
  expectedArrival?: string | null;
  expectedDeparture?: string | null;
  delayMinutes: number | null;
  platform: string | null; // strictly null unless verified live
  verifiedLive: boolean;
  type?: string;
  haltMinutes?: number;
  statusText?: string;
}

export interface StationBoardResponse {
  stationCode: string;
  stationName?: string;
  verifiedLive: boolean;
  provider: RailProvider;
  fetchedAtIst: string;
  message?: string;
  entries: StationBoardEntry[];
  rateLimited?: boolean;
  retryAfterSeconds?: number;
}

export interface PnrPassenger {
  number: number;
  bookingStatus: string;
  currentStatus: string;
  coach?: string;
  berth?: string;
}

export interface PnrResult {
  pnr: string;
  verifiedLive: boolean;
  provider: RailProvider;
  fetchedAtIst: string;
  trainNumber?: string;
  trainName?: string;
  journeyDate?: string;
  fromCode?: string;
  fromName?: string;
  toCode?: string;
  toName?: string;
  boardingCode?: string;
  travelClass?: string;
  chartStatus?: string;
  passengers: PnrPassenger[];
  message?: string;
  rateLimited?: boolean;
  retryAfterSeconds?: number;
}

export interface ApiStatusInfo {
  configured: boolean;
  provider: RailProvider;
  providerLabel: string;
  keyPrefixHint: string | null;
  cooldownActive: boolean;
  cooldownSecondsRemaining: number;
  supportsPnr: boolean;
}

export interface ApiTestResult {
  ok: boolean;
  provider: RailProvider;
  providerLabel: string;
  httpStatus: number | null;
  latencyMs: number;
  verifiedLive: boolean;
  message: string;
  checkedAtIst: string;
  sampleTrain?: string;
}

export interface SavedTrainRecord {
  trainNumber: string;
  trainName: string;
  fromCode: string;
  toCode: string;
  savedAtMs: number;
  lastLiveStatus?: LiveTrainStatus | null;
}

export interface AlertRule {
  id: string;
  trainNumber: string;
  trainName: string;
  stationCode?: string;
  thresholdDelayMinutes: number;
  enabled: boolean;
  createdAtMs: number;
}

export interface GeoFix {
  lat: number;
  lng: number;
  accuracyMeters: number;
  timestampMs: number;
}

export interface SearchHandoff {
  query?: string;
  mode?: SearchMode;
  fromCode?: string;
  toCode?: string;
  tab?: 'trains' | 'pnr';
  nonce: number;
}
