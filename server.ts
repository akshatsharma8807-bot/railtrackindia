import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { attachTrackingServer } from './server/trackingServer.ts';
import { attachRailCatalogRoutes } from './server/railCatalog.ts';

type RailProvider = 'railradar' | 'rapidapi' | 'indianrailapi' | 'none';

const PORT = Number(process.env.PORT || 3000);
const TRAIN_NUMBER_RE = /^\d{4,5}$/;
const STATION_CODE_RE = /^[A-Z0-9]{1,6}$/;
const PNR_RE = /^\d{10}$/;
const REQUEST_TIMEOUT_MS = 12_000;

// In-memory rate-limit cooldown tracker per provider (never leaks secrets)
const providerCooldownUntil: Record<string, number> = {};

const PROVIDER_LABELS: Record<RailProvider, string> = {
  railradar: 'RailRadar Live API',
  rapidapi: 'RapidAPI IRCTC',
  indianrailapi: 'IndianRailAPI',
  none: 'Not Configured',
};

function getApiKey(): string {
  const raw = (process.env.RAIL_API_KEY || '').trim();
  if (!raw || raw.startsWith('MY_')) return '';
  return raw;
}

function detectProvider(key: string): RailProvider {
  if (!key) return 'none';
  if (key.startsWith('rg_') || key.startsWith('rr_live_')) return 'railradar';
  // RapidAPI keys are typically 50-char strings containing 'msh' or 'jsn' segments
  if (key.includes('msh') || key.length >= 44) return 'rapidapi';
  return 'indianrailapi';
}

function getKeyPrefixHint(key: string): string | null {
  if (!key) return null;
  if (key.startsWith('rr_live_')) return 'rr_live_***';
  if (key.startsWith('rg_')) return 'rg_***';
  return `${key.slice(0, 3)}***`;
}

function getIstIsoDate(offsetDays = 0): string {
  const shifted = Date.now() + offsetDays * 86_400_000;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(shifted));
}

function getIstCompactDate(offsetDays = 0): string {
  return getIstIsoDate(offsetDays).replace(/-/g, '');
}

function getIstClockString(): string {
  return `${new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date())} IST`;
}

function getCooldownRemaining(provider: string): number {
  const until = providerCooldownUntil[provider] || 0;
  const remaining = Math.ceil((until - Date.now()) / 1000);
  return remaining > 0 ? remaining : 0;
}

function recordCooldown(provider: string, res: globalThis.Response): number {
  const retryHeader = res.headers.get('retry-after');
  let seconds = 60;
  if (retryHeader) {
    const parsed = Number(retryHeader);
    if (Number.isFinite(parsed) && parsed > 0) {
      seconds = Math.min(Math.max(Math.ceil(parsed), 5), 600);
    }
  }
  providerCooldownUntil[provider] = Date.now() + seconds * 1000;
  return seconds;
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function safeNum(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function safeStr(val: unknown): string | null {
  if (typeof val === 'string') {
    const t = val.trim();
    return t.length > 0 ? t : null;
  }
  return null;
}

function normalizePlatform(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s || s === '0' || s === '-' || s === '—' || s.toLowerCase() === 'na' || s.toLowerCase() === 'n/a') {
    return null;
  }
  return s;
}

// Convert full ISO IST strings like "2026-12-22T17:00:00+05:30" into clean "17:00"
function formatTimeField(val: unknown): string | null {
  const s = safeStr(val);
  if (!s) return null;
  const upper = s.toUpperCase();
  if (upper === 'SOURCE' || upper === 'DEST' || upper === 'SRC' || upper === 'DST') {
    return s;
  }
  // Match already-clean HH:mm
  const hhmm = /^(\d{1,2}):(\d{2})/.exec(s);
  if (hhmm) {
    return `${hhmm[1].padStart(2, '0')}:${hhmm[2]}`;
  }
  // Parse ISO timestamp into IST HH:mm
  const parsed = Date.parse(s);
  if (Number.isFinite(parsed)) {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(parsed));
  }
  return s;
}

function formatLocationText(rawStatus: string | null, stationName: string | null, stationCode: string | null): string | null {
  const nameWithCode = stationName && stationCode
    ? `${stationName} (${stationCode})`
    : stationName || stationCode || null;
  if (!rawStatus) return nameWithCode ? `At ${nameWithCode}` : null;
  const lower = rawStatus.toLowerCase();
  if (lower === 'at-station' || lower === 'at station' || lower === 'arrived') {
    return nameWithCode ? `At ${nameWithCode}` : 'At station';
  }
  if (lower === 'departed' || lower === 'left-station') {
    return nameWithCode ? `Departed ${nameWithCode}` : 'Departed station';
  }
  if (lower === 'en-route' || lower === 'in-transit' || lower === 'running' || lower === 'between-stations') {
    return nameWithCode ? `En route near ${nameWithCode}` : 'En route';
  }
  return rawStatus;
}

function normalizeRailRadarLive(trainNumber: string, payload: Record<string, unknown>) {
  const data = (payload.data && typeof payload.data === 'object' ? payload.data : payload) as Record<string, unknown>;
  const isLive = data.isLive === true || Boolean(data.currentStationCode && data.timeline);
  const fetchedAtMs = Date.now();
  const fetchedAtIst = getIstClockString();

  // STRICT RULE: Reject isLive === false timetable fallbacks
  if (!isLive) {
    return {
      trainNumber,
      trainName: safeStr(data.trainName) ?? safeStr((data.train as Record<string, unknown> | undefined)?.name) ?? undefined,
      verifiedLive: false,
      isLive: false,
      provider: 'railradar' as RailProvider,
      statusMessage: 'RailRadar returned a timetable fallback (isLive=false). No verified live GPS/running status is currently active for this train.',
      fetchedAtIst,
      fetchedAtMs,
      overallDelayMinutes: null,
      currentStationCode: null,
      currentStationName: null,
      currentLocationText: null,
      currentLat: null,
      currentLng: null,
      nextStationCode: null,
      nextStationName: null,
      lastUpdatedText: formatTimeField(data.lastUpdated ?? data.lastUpdate),
      exceptions: [],
      stops: [],
    };
  }

  const loc = (data.currentLocation && typeof data.currentLocation === 'object'
    ? data.currentLocation
    : {}) as Record<string, unknown>;
  const telemetry = (data.telemetry && typeof data.telemetry === 'object'
    ? data.telemetry
    : {}) as Record<string, unknown>;

  const rawStops = Array.isArray(data.route)
    ? data.route
    : Array.isArray(data.timeline)
      ? data.timeline
      : Array.isArray(data.stops)
        ? data.stops
        : [];

  const currentStationCode = (safeStr(loc.stationCode) ?? safeStr(data.currentStationCode) ?? null)?.toUpperCase() ?? null;
  const currentStationName = safeStr(loc.stationName) ?? safeStr(data.currentStationName) ?? null;

  const stops = rawStops
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s) => {
      const code = (safeStr(s.stationCode) ?? safeStr(s.code) ?? '').toUpperCase();
      const rawStatus = (safeStr(s.status) ?? '').toLowerCase();
      const isCurrentFlag =
        s.isCurrent === true ||
        rawStatus === 'current' ||
        rawStatus === 'at-station' ||
        Boolean(currentStationCode && code === currentStationCode);
      const halt = safeNum(s.haltMinutes) ?? safeNum(s.halt) ?? 0;
      const name = safeStr(s.stationName) ?? safeStr(s.name) ?? code;

      return {
        stationCode: code,
        stationName: name,
        day: safeNum(s.day) ?? 1,
        scheduledArrival: formatTimeField(s.scheduledArrival ?? s.sta) ?? '—',
        scheduledDeparture: formatTimeField(s.scheduledDeparture ?? s.std) ?? '—',
        haltMinutes: halt,
        distanceKm: safeNum(s.distanceKm) ?? safeNum(s.distance) ?? 0,
        lat: safeNum(s.lat) ?? safeNum(s.latitude) ?? undefined,
        lng: safeNum(s.lng) ?? safeNum(s.longitude) ?? undefined,
        actualArrival: formatTimeField(s.actualArrival ?? s.eta),
        actualDeparture: formatTimeField(s.actualDeparture ?? s.etd),
        delayArrivalMinutes: safeNum(s.delayArrivalMinutes) ?? safeNum(s.arrivalDelayMinutes) ?? safeNum(s.arrivalDelay),
        delayDepartureMinutes: safeNum(s.delayDepartureMinutes) ?? safeNum(s.departureDelayMinutes) ?? safeNum(s.departureDelay),
        platform: normalizePlatform(s.platform ?? s.platformNumber),
        hasArrived: s.hasArrived === true || rawStatus === 'passed' || rawStatus === 'arrived' || rawStatus === 'departed',
        hasDeparted: s.hasDeparted === true || rawStatus === 'passed' || rawStatus === 'departed',
        isCurrent: isCurrentFlag,
        isCancelled: s.isCancelled === true || s.cancelled === true,
        isDiverted: s.isDiverted === true || s.diverted === true,
        isHalt: s.isHalt === true || halt > 0,
      };
    })
    .filter((s) => s.stationCode.length > 0);

  const matchedCurrentStop = currentStationCode
    ? stops.find((s) => s.stationCode === currentStationCode)
    : undefined;
  const resolvedCurrentName = currentStationName ?? matchedCurrentStop?.stationName ?? null;
  const rawLocStatus = safeStr(loc.description) ?? safeStr(loc.status) ?? safeStr(data.statusNote) ?? safeStr(data.currentLocationText);
  const humanLocation = formatLocationText(rawLocStatus, resolvedCurrentName, currentStationCode);

  const rawExceptions = Array.isArray(data.exceptions) ? data.exceptions : [];
  const exceptions = rawExceptions
    .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
    .map((e) => ({
      type: safeStr(e.type) ?? 'notice',
      message: safeStr(e.message) ?? safeStr(e.description) ?? 'Service exception reported',
      stationCode: safeStr(e.stationCode)?.toUpperCase() ?? undefined,
    }));

  const currentIdx = currentStationCode ? stops.findIndex((s) => s.stationCode === currentStationCode) : -1;
  const nextStop =
    currentIdx >= 0
      ? stops.slice(currentIdx + 1).find((s) => s.isHalt) ?? stops[currentIdx + 1]
      : undefined;

  return {
    trainNumber,
    trainName: safeStr(data.trainName) ?? safeStr((data.train as Record<string, unknown> | undefined)?.name) ?? undefined,
    verifiedLive: true,
    isLive: true,
    provider: 'railradar' as RailProvider,
    statusMessage: safeStr(loc.message) ?? safeStr(data.statusNote) ?? humanLocation ?? 'Verified live telemetry from RailRadar',
    sourceDateIst: safeStr(data.startDate) ?? safeStr(data.date) ?? getIstIsoDate(0),
    fetchedAtIst,
    fetchedAtMs,
    overallDelayMinutes: safeNum(data.overallDelayMinutes) ?? safeNum(data.delayMinutes),
    currentStationCode,
    currentStationName: resolvedCurrentName,
    currentLocationText: humanLocation,
    currentLat: safeNum(loc.lat) ?? safeNum(loc.latitude) ?? safeNum(telemetry.latitude),
    currentLng: safeNum(loc.lng) ?? safeNum(loc.longitude) ?? safeNum(telemetry.longitude),
    nextStationCode: (safeStr(loc.nextStationCode) ?? safeStr(data.nextStationCode))?.toUpperCase() ?? nextStop?.stationCode ?? null,
    nextStationName: safeStr(loc.nextStationName) ?? safeStr(data.nextStationName) ?? nextStop?.stationName ?? null,
    lastUpdatedText: formatTimeField(data.lastUpdated ?? data.lastUpdate ?? loc.updatedAt),
    exceptions,
    stops,
  };
}

function normalizeRapidApiLive(trainNumber: string, payload: Record<string, unknown>, sourceDateIst: string) {
  const data = (payload.data && typeof payload.data === 'object' ? payload.data : payload) as Record<string, unknown>;
  const fetchedAtMs = Date.now();
  const fetchedAtIst = getIstClockString();

  const successFlag = payload.success === true || payload.status === true || Boolean(data.train_number || data.current_station_code || data.current_location_info);
  const notRunning = String(data.error_message || data.message || '').toLowerCase().includes('not running') || data.train_status_code === 404;

  if (!successFlag || notRunning) {
    return null;
  }

  const rawPrevious = Array.isArray(data.previous_stations) ? data.previous_stations : [];
  const rawUpcoming = Array.isArray(data.upcoming_stations) ? data.upcoming_stations : [];
  const currentStationCode = safeStr(data.current_station_code)?.toUpperCase() ?? null;
  const currentStationName = safeStr(data.current_station_name) ?? null;

  const mapStop = (s: Record<string, unknown>, passed: boolean, isCurrent: boolean) => ({
    stationCode: (safeStr(s.station_code) ?? safeStr(s.code) ?? '').toUpperCase(),
    stationName: safeStr(s.station_name) ?? safeStr(s.name) ?? '',
    day: safeNum(s.day) ?? 1,
    scheduledArrival: safeStr(s.sta) ?? '—',
    scheduledDeparture: safeStr(s.std) ?? '—',
    haltMinutes: safeNum(s.halt) ?? 0,
    distanceKm: safeNum(s.distance_from_source) ?? 0,
    actualArrival: safeStr(s.eta) ?? safeStr(s.actual_arrival) ?? null,
    actualDeparture: safeStr(s.etd) ?? safeStr(s.actual_departure) ?? null,
    delayArrivalMinutes: safeNum(s.arrival_delay) ?? null,
    delayDepartureMinutes: safeNum(s.departure_delay) ?? null,
    platform: normalizePlatform(s.platform_number ?? s.platform),
    hasArrived: passed || isCurrent,
    hasDeparted: passed,
    isCurrent,
  });

  const stops = [
    ...rawPrevious.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object')).map((s) => mapStop(s, true, false)),
    ...(currentStationCode
      ? [
          mapStop(
            {
              station_code: currentStationCode,
              station_name: currentStationName ?? currentStationCode,
              sta: data.cur_stn_sta,
              std: data.cur_stn_std,
              distance_from_source: data.distance_from_source,
              platform_number: data.platform_number,
              arrival_delay: data.delay,
              departure_delay: data.delay,
            },
            false,
            true
          ),
        ]
      : []),
    ...rawUpcoming.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object')).map((s) => mapStop(s, false, false)),
  ].filter((s) => s.stationCode.length > 0);

  const infoLines = Array.isArray(data.current_location_info)
    ? (data.current_location_info as Array<Record<string, unknown>>)
        .map((item) => safeStr(item.readable_message) ?? safeStr(item.message))
        .filter((x): x is string => Boolean(x))
    : [];

  return {
    trainNumber,
    trainName: safeStr(data.train_name) ?? undefined,
    verifiedLive: Boolean(currentStationCode || stops.length > 0),
    isLive: Boolean(currentStationCode || stops.length > 0),
    provider: 'rapidapi' as RailProvider,
    statusMessage: infoLines[0] ?? safeStr(data.new_message) ?? 'Verified live status from RapidAPI IRCTC',
    sourceDateIst,
    fetchedAtIst,
    fetchedAtMs,
    overallDelayMinutes: safeNum(data.delay),
    currentStationCode,
    currentStationName,
    currentLocationText: infoLines[0] ?? currentStationName,
    currentLat: safeNum(data.lat),
    currentLng: safeNum(data.lng),
    nextStationCode: stops.find((s) => !s.hasArrived && !s.isCurrent)?.stationCode ?? null,
    nextStationName: stops.find((s) => !s.hasArrived && !s.isCurrent)?.stationName ?? null,
    lastUpdatedText: safeStr(data.updated_time) ?? null,
    exceptions: [],
    stops,
  };
}

function emptyLivePayload(trainNumber: string, provider: RailProvider, message: string, extra?: Record<string, unknown>) {
  return {
    trainNumber,
    verifiedLive: false,
    isLive: false,
    provider,
    statusMessage: message,
    fetchedAtIst: getIstClockString(),
    fetchedAtMs: Date.now(),
    overallDelayMinutes: null,
    currentStationCode: null,
    currentStationName: null,
    currentLocationText: null,
    currentLat: null,
    currentLng: null,
    nextStationCode: null,
    nextStationName: null,
    lastUpdatedText: null,
    exceptions: [],
    stops: [],
    ...extra,
  };
}

async function fetchLiveFromRapidApi(trainNumber: string, apiKey: string) {
  const hosts = ['indian-railway-irctc.p.rapidapi.com', 'irctc1.p.rapidapi.com'];
  let lastMessage = 'No live run found for today, yesterday, or 2 days ago (IST).';

  for (const host of hosts) {
    if (getCooldownRemaining(host) > 0) {
      return emptyLivePayload(
        trainNumber,
        'rapidapi',
        `Rate-limited by ${host}. Cooldown active for ${getCooldownRemaining(host)}s.`,
        { rateLimited: true, retryAfterSeconds: getCooldownRemaining(host) }
      );
    }

    for (const dayOffset of [0, -1, -2]) {
      const isoDate = getIstIsoDate(dayOffset);
      const compactDate = getIstCompactDate(dayOffset);
      const url =
        host === 'indian-railway-irctc.p.rapidapi.com'
          ? `https://${host}/api/trains/v1/train/status?departure_date=${compactDate}&isH5=true&client=web&train_number=${encodeURIComponent(trainNumber)}`
          : `https://${host}/api/v1/liveTrainStatus?trainNo=${encodeURIComponent(trainNumber)}&startDay=${Math.abs(dayOffset)}`;

      try {
        const res = await fetchWithTimeout(url, {
          headers: {
            'x-rapidapi-key': apiKey,
            'x-rapidapi-host': host,
            Accept: 'application/json',
          },
        });

        if (res.status === 429) {
          const retry = recordCooldown(host, res);
          return emptyLivePayload(
            trainNumber,
            'rapidapi',
            `RapidAPI quota/rate limit reached (HTTP 429). Cooling down for ${retry}s.`,
            { rateLimited: true, retryAfterSeconds: retry }
          );
        }

        if (!res.ok) {
          lastMessage = `${host} returned HTTP ${res.status}`;
          if (res.status === 401 || res.status === 403) break;
          continue;
        }

        const json = (await res.json()) as Record<string, unknown>;
        const normalized = normalizeRapidApiLive(trainNumber, json, isoDate);
        if (normalized && normalized.verifiedLive) {
          return normalized;
        }
      } catch (err) {
        lastMessage = err instanceof Error && err.name === 'AbortError' ? 'Live API request timed out.' : 'Unable to reach RapidAPI host.';
      }
    }
  }

  return emptyLivePayload(trainNumber, 'rapidapi', lastMessage);
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  // 1. API Status (never exposes secret key)
  app.get('/api/rail/status', (_req: Request, res: Response) => {
    const key = getApiKey();
    const provider = detectProvider(key);
    const cooldown = Math.max(
      getCooldownRemaining(provider),
      getCooldownRemaining('indian-railway-irctc.p.rapidapi.com'),
      getCooldownRemaining('irctc1.p.rapidapi.com')
    );

    res.json({
      configured: Boolean(key),
      provider,
      providerLabel: PROVIDER_LABELS[provider],
      keyPrefixHint: getKeyPrefixHint(key),
      cooldownActive: cooldown > 0,
      cooldownSecondsRemaining: cooldown,
      supportsPnr: provider === 'rapidapi' || provider === 'indianrailapi',
    });
  });

  // 2. Test Live API Connection
  app.post('/api/rail/test', async (_req: Request, res: Response) => {
    const key = getApiKey();
    const provider = detectProvider(key);
    const started = Date.now();
    const checkedAtIst = getIstClockString();

    if (!key) {
      res.json({
        ok: false,
        provider: 'none',
        providerLabel: PROVIDER_LABELS.none,
        httpStatus: null,
        latencyMs: 0,
        verifiedLive: false,
        message: 'RAIL_API_KEY is not configured in server secrets. Showing local IST reference schedules only.',
        checkedAtIst,
      });
      return;
    }

    const cooldown = getCooldownRemaining(provider);
    if (cooldown > 0) {
      res.json({
        ok: false,
        provider,
        providerLabel: PROVIDER_LABELS[provider],
        httpStatus: 429,
        latencyMs: 0,
        verifiedLive: false,
        message: `Provider cooldown active (${cooldown}s remaining) after HTTP 429.`,
        checkedAtIst,
      });
      return;
    }

    try {
      let url = '';
      let headers: Record<string, string> = { Accept: 'application/json' };
      const sampleTrain = '12951';

      if (provider === 'railradar') {
        url = `https://api.railradar.in/v1/trains/${sampleTrain}/live`;
        headers = { ...headers, 'X-Api-Key': key };
      } else if (provider === 'rapidapi') {
        url = `https://indian-railway-irctc.p.rapidapi.com/api/trains/v1/train/status?departure_date=${getIstCompactDate(0)}&isH5=true&client=web&train_number=${sampleTrain}`;
        headers = {
          ...headers,
          'x-rapidapi-key': key,
          'x-rapidapi-host': 'indian-railway-irctc.p.rapidapi.com',
        };
      } else {
        url = `https://api.indianrailapi.com/v2/livetrainstatus/apikey/${encodeURIComponent(key)}/trainnumber/${sampleTrain}/date/${getIstCompactDate(0)}/`;
      }

      const upstream = await fetchWithTimeout(url, { headers });
      const latencyMs = Date.now() - started;

      if (upstream.status === 429) {
        const retry = recordCooldown(provider, upstream);
        res.json({
          ok: false,
          provider,
          providerLabel: PROVIDER_LABELS[provider],
          httpStatus: 429,
          latencyMs,
          verifiedLive: false,
          message: `Connected, but provider rate limit reached (HTTP 429). Retry after ${retry}s.`,
          checkedAtIst,
          sampleTrain,
        });
        return;
      }

      if (!upstream.ok) {
        res.json({
          ok: false,
          provider,
          providerLabel: PROVIDER_LABELS[provider],
          httpStatus: upstream.status,
          latencyMs,
          verifiedLive: false,
          message: `Upstream responded with HTTP ${upstream.status}. Verify your RAIL_API_KEY permissions and subscription.`,
          checkedAtIst,
          sampleTrain,
        });
        return;
      }

      const data = (await upstream.json()) as Record<string, unknown>;
      const isLiveVerified =
        provider === 'railradar'
          ? ((data.data as Record<string, unknown> | undefined)?.isLive ?? data.isLive) === true
          : Boolean(data.success === true || data.status === true || data.ResponseCode === '200');

      res.json({
        ok: true,
        provider,
        providerLabel: PROVIDER_LABELS[provider],
        httpStatus: upstream.status,
        latencyMs,
        verifiedLive: isLiveVerified,
        message: isLiveVerified
          ? `Live connection verified via ${PROVIDER_LABELS[provider]} (${latencyMs} ms).`
          : `Reached ${PROVIDER_LABELS[provider]} (HTTP ${upstream.status}), but sample train ${sampleTrain} returned timetable fallback only.`,
        checkedAtIst,
        sampleTrain,
      });
    } catch (err) {
      const latencyMs = Date.now() - started;
      res.json({
        ok: false,
        provider,
        providerLabel: PROVIDER_LABELS[provider],
        httpStatus: null,
        latencyMs,
        verifiedLive: false,
        message: err instanceof Error && err.name === 'AbortError'
          ? 'Connection test timed out after 12 seconds.'
          : 'Could not reach the configured railway API endpoint.',
        checkedAtIst,
      });
    }
  });

  // 3. Live Train Status
  app.get('/api/rail/trains/:trainNumber/live', async (req: Request, res: Response) => {
    const trainNumber = String(req.params.trainNumber || '').trim();
    if (!TRAIN_NUMBER_RE.test(trainNumber)) {
      res.status(400).json({ error: 'Train number must be 4 or 5 digits.' });
      return;
    }

    const key = getApiKey();
    const provider = detectProvider(key);

    if (!key) {
      res.json(
        emptyLivePayload(
          trainNumber,
          'none',
          'Live railway API key (RAIL_API_KEY) is not configured in server secrets. Showing scheduled IST timetable only.'
        )
      );
      return;
    }

    const cooldown = getCooldownRemaining(provider);
    if (cooldown > 0) {
      res.json(
        emptyLivePayload(
          trainNumber,
          provider,
          `Rate-limit cooldown active for ${cooldown}s.`,
          { rateLimited: true, retryAfterSeconds: cooldown }
        )
      );
      return;
    }

    try {
      if (provider === 'railradar') {
        const upstream = await fetchWithTimeout(
          `https://api.railradar.in/v1/trains/${encodeURIComponent(trainNumber)}/live`,
          { headers: { 'X-Api-Key': key, Accept: 'application/json' } }
        );

        if (upstream.status === 429) {
          const retry = recordCooldown(provider, upstream);
          res.json(
            emptyLivePayload(trainNumber, provider, `RailRadar rate limit reached (HTTP 429). Retry after ${retry}s.`, {
              rateLimited: true,
              retryAfterSeconds: retry,
            })
          );
          return;
        }

        if (!upstream.ok) {
          res.json(emptyLivePayload(trainNumber, provider, `RailRadar returned HTTP ${upstream.status}.`));
          return;
        }

        const payload = (await upstream.json()) as Record<string, unknown>;
        res.json(normalizeRailRadarLive(trainNumber, payload));
        return;
      }

      if (provider === 'rapidapi') {
        const result = await fetchLiveFromRapidApi(trainNumber, key);
        res.json(result);
        return;
      }

      // IndianRailAPI fallback
      const upstream = await fetchWithTimeout(
        `https://api.indianrailapi.com/v2/livetrainstatus/apikey/${encodeURIComponent(key)}/trainnumber/${encodeURIComponent(trainNumber)}/date/${getIstCompactDate(0)}/`,
        { headers: { Accept: 'application/json' } }
      );

      if (upstream.status === 429) {
        const retry = recordCooldown(provider, upstream);
        res.json(
          emptyLivePayload(trainNumber, provider, `IndianRailAPI rate limit reached. Retry after ${retry}s.`, {
            rateLimited: true,
            retryAfterSeconds: retry,
          })
        );
        return;
      }

      if (!upstream.ok) {
        res.json(emptyLivePayload(trainNumber, provider, `IndianRailAPI returned HTTP ${upstream.status}.`));
        return;
      }

      const payload = (await upstream.json()) as Record<string, unknown>;
      if (String(payload.ResponseCode) !== '200') {
        res.json(emptyLivePayload(trainNumber, provider, safeStr(payload.Message) ?? 'No live running data returned by IndianRailAPI.'));
        return;
      }

      const currentStation = (payload.CurrentStation ?? {}) as Record<string, unknown>;
      const route = Array.isArray(payload.TrainRoute) ? payload.TrainRoute : [];
      const curCode = safeStr(currentStation.StationCode)?.toUpperCase() ?? null;

      res.json({
        trainNumber,
        verifiedLive: Boolean(curCode),
        isLive: Boolean(curCode),
        provider: 'indianrailapi',
        statusMessage: safeStr(payload.Message) ?? 'Verified live status from IndianRailAPI',
        sourceDateIst: getIstIsoDate(0),
        fetchedAtIst: getIstClockString(),
        fetchedAtMs: Date.now(),
        overallDelayMinutes: safeNum(currentStation.DelayInArrival) ?? safeNum(currentStation.DelayInDeparture),
        currentStationCode: curCode,
        currentStationName: safeStr(currentStation.StationName) ?? null,
        currentLocationText: safeStr(currentStation.StationName) ?? null,
        currentLat: null,
        currentLng: null,
        nextStationCode: null,
        nextStationName: null,
        lastUpdatedText: null,
        exceptions: [],
        stops: route
          .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
          .map((r) => {
            const code = (safeStr(r.StationCode) ?? '').toUpperCase();
            return {
              stationCode: code,
              stationName: safeStr(r.StationName) ?? code,
              day: safeNum(r.Day) ?? 1,
              scheduledArrival: safeStr(r.ScheduleArrival) ?? '—',
              scheduledDeparture: safeStr(r.ScheduleDeparture) ?? '—',
              actualArrival: safeStr(r.ActualArrival) ?? null,
              actualDeparture: safeStr(r.ActualDeparture) ?? null,
              delayArrivalMinutes: safeNum(r.DelayInArrival),
              delayDepartureMinutes: safeNum(r.DelayInDeparture),
              haltMinutes: 0,
              distanceKm: safeNum(r.Distance) ?? 0,
              platform: null,
              isCurrent: curCode ? code === curCode : false,
            };
          })
          .filter((s) => s.stationCode.length > 0),
      });
    } catch (err) {
      res.json(
        emptyLivePayload(
          trainNumber,
          provider,
          err instanceof Error && err.name === 'AbortError'
            ? 'Live status request timed out.'
            : 'Unable to reach railway API provider.'
        )
      );
    }
  });

  // 4. All-India Live Train Search
  app.get('/api/rail/search', async (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim().slice(0, 80);
    if (q.length < 2) {
      res.json({ provider: detectProvider(getApiKey()), fromApi: false, results: [] });
      return;
    }

    const key = getApiKey();
    const provider = detectProvider(key);

    if (!key) {
      res.json({ provider: 'none', fromApi: false, results: [] });
      return;
    }

    if (getCooldownRemaining(provider) > 0) {
      res.json({
        provider,
        fromApi: false,
        rateLimited: true,
        retryAfterSeconds: getCooldownRemaining(provider),
        results: [],
      });
      return;
    }

    try {
      if (provider === 'railradar') {
        const upstream = await fetchWithTimeout(
          `https://api.railradar.in/v1/lookup/search/trains?q=${encodeURIComponent(q)}&limit=25`,
          { headers: { 'X-Api-Key': key, Accept: 'application/json' } }
        );
        if (upstream.status === 429) {
          const retry = recordCooldown(provider, upstream);
          res.json({ provider, fromApi: false, rateLimited: true, retryAfterSeconds: retry, results: [] });
          return;
        }
        if (!upstream.ok) {
          res.json({ provider, fromApi: false, results: [] });
          return;
        }
        const json = (await upstream.json()) as Record<string, unknown>;
        const rawList = Array.isArray(json.data) ? json.data : Array.isArray(json.trains) ? json.trains : [];
        const results = rawList
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => {
            const src = (item.source && typeof item.source === 'object' ? item.source : item.from && typeof item.from === 'object' ? item.from : {}) as Record<string, unknown>;
            const dst = (item.destination && typeof item.destination === 'object' ? item.destination : item.to && typeof item.to === 'object' ? item.to : {}) as Record<string, unknown>;
            const trainName = safeStr(item.trainName) ?? safeStr(item.name) ?? '';
            let fromName = safeStr(item.fromName) ?? safeStr(item.sourceName) ?? safeStr(src.name) ?? '';
            let toName = safeStr(item.toName) ?? safeStr(item.destinationName) ?? safeStr(dst.name) ?? '';
            // If RailRadar returns "Howrah - New Delhi Rajdhani Express", derive clean endpoints if absent
            if ((!fromName || !toName) && trainName.includes(' - ')) {
              const parts = trainName.split(' - ');
              if (!fromName && parts[0]) fromName = parts[0].trim();
              if (!toName && parts[1]) {
                toName = parts[1]
                  .replace(/\s+(Superfast|SF|Rajdhani|Shatabdi|Duronto|Vande Bharat|Mail|Express|Exp|Special|Spl|Jan Shatabdi|Sampark Kranti|Garib Rath|Humsafar|Tejas).*$/i, '')
                  .trim();
              }
            }
            return {
              trainNumber: safeStr(item.trainNumber) ?? safeStr(item.number) ?? '',
              trainName,
              fromCode: (safeStr(item.fromCode) ?? safeStr(item.sourceCode) ?? safeStr(src.code) ?? (typeof item.from === 'string' ? item.from : '')).toUpperCase(),
              fromName,
              toCode: (safeStr(item.toCode) ?? safeStr(item.destinationCode) ?? safeStr(dst.code) ?? (typeof item.to === 'string' ? item.to : '')).toUpperCase(),
              toName,
              type: safeStr(item.type) ?? safeStr(item.category) ?? 'Express',
            };
          })
          .filter((t) => TRAIN_NUMBER_RE.test(t.trainNumber) && t.trainName.length > 0);
        res.json({ provider, fromApi: true, results });
        return;
      }

      if (provider === 'rapidapi') {
        const upstream = await fetchWithTimeout(
          `https://irctc1.p.rapidapi.com/api/v1/searchTrain?query=${encodeURIComponent(q)}`,
          {
            headers: {
              'x-rapidapi-key': key,
              'x-rapidapi-host': 'irctc1.p.rapidapi.com',
              Accept: 'application/json',
            },
          }
        );
        if (upstream.status === 429) {
          const retry = recordCooldown(provider, upstream);
          res.json({ provider, fromApi: false, rateLimited: true, retryAfterSeconds: retry, results: [] });
          return;
        }
        if (!upstream.ok) {
          res.json({ provider, fromApi: false, results: [] });
          return;
        }
        const json = (await upstream.json()) as Record<string, unknown>;
        const rawList = Array.isArray(json.data) ? json.data : [];
        const results = rawList
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            trainNumber: safeStr(item.train_number) ?? '',
            trainName: safeStr(item.train_name) ?? '',
            fromCode: (safeStr(item.from) ?? '').toUpperCase(),
            fromName: safeStr(item.from_station_name) ?? '',
            toCode: (safeStr(item.to) ?? '').toUpperCase(),
            toName: safeStr(item.to_station_name) ?? '',
            type: safeStr(item.train_type) ?? 'Express',
          }))
          .filter((t) => TRAIN_NUMBER_RE.test(t.trainNumber) && t.trainName.length > 0);
        res.json({ provider, fromApi: true, results });
        return;
      }

      res.json({ provider, fromApi: false, results: [] });
    } catch {
      res.json({ provider, fromApi: false, results: [] });
    }
  });

  // 4b. All-India Station Autocomplete Search (full names)
  app.get('/api/rail/stations/search', async (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim().slice(0, 80);
    if (q.length < 2) {
      res.json({ fromApi: false, results: [] });
      return;
    }

    const key = getApiKey();
    const provider = detectProvider(key);
    if (!key || provider !== 'railradar' || getCooldownRemaining(provider) > 0) {
      res.json({ fromApi: false, results: [] });
      return;
    }

    try {
      const upstream = await fetchWithTimeout(
        `https://api.railradar.in/v1/lookup/search/stations?q=${encodeURIComponent(q)}&limit=20`,
        { headers: { 'X-Api-Key': key, Accept: 'application/json' } }
      );
      if (upstream.status === 429) {
        recordCooldown(provider, upstream);
        res.json({ fromApi: false, results: [] });
        return;
      }
      if (!upstream.ok) {
        res.json({ fromApi: false, results: [] });
        return;
      }
      const json = (await upstream.json()) as Record<string, unknown>;
      const list = Array.isArray(json.data) ? json.data : [];
      const results = list
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          code: (safeStr(item.code) ?? safeStr(item.stationCode) ?? '').toUpperCase(),
          name: safeStr(item.name) ?? safeStr(item.stationName) ?? '',
          city: safeStr(item.city) ?? '',
          state: safeStr(item.state) ?? '',
          zone: safeStr(item.zone) ?? '',
        }))
        .filter((s) => STATION_CODE_RE.test(s.code) && s.name.length > 0);
      res.json({ fromApi: true, results });
    } catch {
      res.json({ fromApi: false, results: [] });
    }
  });

  // 5. Live Station Board
  app.get('/api/rail/stations/:stationCode/live', async (req: Request, res: Response) => {
    const stationCode = String(req.params.stationCode || '').trim().toUpperCase();
    if (!STATION_CODE_RE.test(stationCode)) {
      res.status(400).json({ error: 'Invalid station code.' });
      return;
    }

    const key = getApiKey();
    const provider = detectProvider(key);
    const fetchedAtIst = getIstClockString();

    if (!key) {
      res.json({
        stationCode,
        verifiedLive: false,
        provider: 'none',
        fetchedAtIst,
        message: 'Live station board API is not configured. Showing local IST scheduled board.',
        entries: [],
      });
      return;
    }

    if (getCooldownRemaining(provider) > 0) {
      res.json({
        stationCode,
        verifiedLive: false,
        provider,
        fetchedAtIst,
        rateLimited: true,
        retryAfterSeconds: getCooldownRemaining(provider),
        message: `Rate-limit cooldown active for ${getCooldownRemaining(provider)}s.`,
        entries: [],
      });
      return;
    }

    try {
      if (provider === 'railradar') {
        const upstream = await fetchWithTimeout(
          `https://api.railradar.in/v1/stations/${encodeURIComponent(stationCode)}/live?hours=4`,
          { headers: { 'X-Api-Key': key, Accept: 'application/json' } }
        );
        if (upstream.status === 429) {
          const retry = recordCooldown(provider, upstream);
          res.json({
            stationCode,
            verifiedLive: false,
            provider,
            fetchedAtIst,
            rateLimited: true,
            retryAfterSeconds: retry,
            message: `RailRadar rate limit reached (HTTP 429). Retry after ${retry}s.`,
            entries: [],
          });
          return;
        }
        if (!upstream.ok) {
          res.json({
            stationCode,
            verifiedLive: false,
            provider,
            fetchedAtIst,
            message: `RailRadar returned HTTP ${upstream.status}.`,
            entries: [],
          });
          return;
        }
        const json = (await upstream.json()) as Record<string, unknown>;
        const data = (json.data && typeof json.data === 'object' ? json.data : json) as Record<string, unknown>;
        const stationObj = (data.station && typeof data.station === 'object' ? data.station : {}) as Record<string, unknown>;
        const rawTrains = Array.isArray(data.trains)
          ? data.trains
          : Array.isArray(data.liveTrains)
            ? data.liveTrains
            : [
                ...(Array.isArray(data.arrivals) ? data.arrivals : []),
                ...(Array.isArray(data.departures) ? data.departures : []),
              ];

        const entries = rawTrains
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => {
            const st = (item.status && typeof item.status === 'object' ? item.status : item) as Record<string, unknown>;
            const src = (item.source && typeof item.source === 'object' ? item.source : {}) as Record<string, unknown>;
            const dst = (item.destination && typeof item.destination === 'object' ? item.destination : {}) as Record<string, unknown>;
            const expArr = formatTimeField(st.expectedArrival ?? item.expectedArrival ?? item.eta);
            const expDep = formatTimeField(st.expectedDeparture ?? item.expectedDeparture ?? item.etd);
            const delay = safeNum(st.delayMinutes ?? item.delayMinutes ?? item.delay);
            return {
              trainNumber: safeStr(item.trainNumber) ?? safeStr(item.number) ?? '',
              trainName: safeStr(item.trainName) ?? safeStr(item.name) ?? '',
              fromCode: (safeStr(src.code) ?? safeStr(item.fromCode) ?? undefined)?.toUpperCase(),
              fromName: safeStr(src.name) ?? safeStr(item.fromName) ?? undefined,
              toCode: (safeStr(dst.code) ?? safeStr(item.toCode) ?? undefined)?.toUpperCase(),
              toName: safeStr(dst.name) ?? safeStr(item.toName) ?? undefined,
              scheduledArrival: formatTimeField(st.scheduledArrival ?? item.scheduledArrival ?? item.sta) ?? 'Source',
              scheduledDeparture: formatTimeField(st.scheduledDeparture ?? item.scheduledDeparture ?? item.std) ?? 'Dest',
              expectedArrival: expArr,
              expectedDeparture: expDep,
              delayMinutes: delay,
              platform: normalizePlatform(st.platform ?? item.platform ?? item.platformNumber),
              verifiedLive: item.isLive === true || item.verifiedLive === true || Boolean(expArr || expDep || delay !== null),
              type: safeStr(item.type) ?? undefined,
              statusText: safeStr(st.statusNote ?? item.status) ?? undefined,
            };
          })
          .filter((e) => e.trainNumber.length > 0);

        res.json({
          stationCode,
          stationName: safeStr(stationObj.name) ?? safeStr(data.stationName) ?? undefined,
          verifiedLive: entries.some((e) => e.verifiedLive),
          provider,
          fetchedAtIst,
          entries,
          message: entries.length === 0 ? 'RailRadar returned no active trains in the current 4-hour window; showing IST scheduled reference board.' : undefined,
        });
        return;
      }

      if (provider === 'rapidapi') {
        const upstream = await fetchWithTimeout(
          `https://irctc1.p.rapidapi.com/api/v3/getLiveStation?fromStationCode=${encodeURIComponent(stationCode)}&hours=4`,
          {
            headers: {
              'x-rapidapi-key': key,
              'x-rapidapi-host': 'irctc1.p.rapidapi.com',
              Accept: 'application/json',
            },
          }
        );
        if (upstream.status === 429) {
          const retry = recordCooldown(provider, upstream);
          res.json({
            stationCode,
            verifiedLive: false,
            provider,
            fetchedAtIst,
            rateLimited: true,
            retryAfterSeconds: retry,
            message: `RapidAPI rate limit reached. Retry after ${retry}s.`,
            entries: [],
          });
          return;
        }
        if (!upstream.ok) {
          res.json({
            stationCode,
            verifiedLive: false,
            provider,
            fetchedAtIst,
            message: `RapidAPI returned HTTP ${upstream.status}.`,
            entries: [],
          });
          return;
        }
        const json = (await upstream.json()) as Record<string, unknown>;
        const rawTrains = Array.isArray(json.data) ? json.data : [];
        const entries = rawTrains
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            trainNumber: safeStr(item.train_number) ?? '',
            trainName: safeStr(item.train_name) ?? '',
            fromCode: safeStr(item.from)?.toUpperCase() ?? undefined,
            fromName: safeStr(item.from_station_name) ?? undefined,
            toCode: safeStr(item.to)?.toUpperCase() ?? undefined,
            toName: safeStr(item.to_station_name) ?? undefined,
            scheduledArrival: formatTimeField(item.sta) ?? '—',
            scheduledDeparture: formatTimeField(item.std) ?? '—',
            expectedArrival: formatTimeField(item.eta),
            expectedDeparture: formatTimeField(item.etd),
            delayMinutes: safeNum(item.delay_in_arrival) ?? safeNum(item.delay_in_departure),
            platform: normalizePlatform(item.platform_number),
            verifiedLive: true,
            type: safeStr(item.train_type) ?? undefined,
          }))
          .filter((e) => e.trainNumber.length > 0);
        res.json({
          stationCode,
          verifiedLive: entries.length > 0,
          provider,
          fetchedAtIst,
          entries,
        });
        return;
      }

      res.json({
        stationCode,
        verifiedLive: false,
        provider,
        fetchedAtIst,
        message: 'Live station boards are not supported by the active fallback key.',
        entries: [],
      });
    } catch {
      res.json({
        stationCode,
        verifiedLive: false,
        provider,
        fetchedAtIst,
        message: 'Unable to fetch live station board right now.',
        entries: [],
      });
    }
  });

  // 6. Real 10-digit PNR Status Lookup
  app.get('/api/rail/pnr/:pnr', async (req: Request, res: Response) => {
    const pnr = String(req.params.pnr || '').trim();
    if (!PNR_RE.test(pnr)) {
      res.status(400).json({ error: 'PNR must be exactly 10 digits.' });
      return;
    }

    const key = getApiKey();
    const provider = detectProvider(key);
    const fetchedAtIst = getIstClockString();

    if (!key) {
      res.json({
        pnr,
        verifiedLive: false,
        provider: 'none',
        fetchedAtIst,
        passengers: [],
        message: 'Configure RAIL_API_KEY (RapidAPI IRCTC or IndianRailAPI) in server secrets to run live 10-digit PNR checks.',
      });
      return;
    }

    if (provider === 'railradar') {
      res.json({
        pnr,
        verifiedLive: false,
        provider,
        fetchedAtIst,
        passengers: [],
        message: 'RailRadar API keys support live trains, search, and station boards. PNR status lookup requires a RapidAPI IRCTC or IndianRailAPI key.',
      });
      return;
    }

    try {
      if (provider === 'rapidapi') {
        const upstream = await fetchWithTimeout(
          `https://irctc1.p.rapidapi.com/api/v3/getPNRStatus?pnrNumber=${encodeURIComponent(pnr)}`,
          {
            headers: {
              'x-rapidapi-key': key,
              'x-rapidapi-host': 'irctc1.p.rapidapi.com',
              Accept: 'application/json',
            },
          }
        );
        if (upstream.status === 429) {
          const retry = recordCooldown(provider, upstream);
          res.json({
            pnr,
            verifiedLive: false,
            provider,
            fetchedAtIst,
            passengers: [],
            rateLimited: true,
            retryAfterSeconds: retry,
            message: `RapidAPI rate limit reached. Retry after ${retry}s.`,
          });
          return;
        }
        if (!upstream.ok) {
          res.json({
            pnr,
            verifiedLive: false,
            provider,
            fetchedAtIst,
            passengers: [],
            message: `PNR service responded with HTTP ${upstream.status}.`,
          });
          return;
        }
        const json = (await upstream.json()) as Record<string, unknown>;
        const data = (json.data && typeof json.data === 'object' ? json.data : {}) as Record<string, unknown>;
        const pax = Array.isArray(data.PassengerStatus)
          ? data.PassengerStatus
              .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
              .map((p, idx) => ({
                number: safeNum(p.Number) ?? idx + 1,
                bookingStatus: safeStr(p.BookingStatus) ?? '—',
                currentStatus: safeStr(p.CurrentStatus) ?? '—',
                coach: safeStr(p.Coach) ?? undefined,
                berth: safeStr(p.Berth) ?? undefined,
              }))
          : [];
        res.json({
          pnr,
          verifiedLive: Boolean(data.TrainNo || pax.length > 0),
          provider,
          fetchedAtIst,
          trainNumber: safeStr(data.TrainNo) ?? undefined,
          trainName: safeStr(data.TrainName) ?? undefined,
          journeyDate: safeStr(data.Doj) ?? undefined,
          fromCode: safeStr(data.From)?.toUpperCase() ?? undefined,
          toCode: safeStr(data.To)?.toUpperCase() ?? undefined,
          boardingCode: safeStr(data.BoardingPoint)?.toUpperCase() ?? undefined,
          travelClass: safeStr(data.Class) ?? undefined,
          chartStatus: data.ChartPrepared === true ? 'Chart Prepared' : data.ChartPrepared === false ? 'Chart Not Prepared' : undefined,
          passengers: pax,
          message: pax.length === 0 ? safeStr(json.message) ?? 'No PNR record returned for this number.' : undefined,
        });
        return;
      }

      // IndianRailAPI fallback
      const upstream = await fetchWithTimeout(
        `https://api.indianrailapi.com/v2/PNRCheck/apikey/${encodeURIComponent(key)}/PNRNumber/${encodeURIComponent(pnr)}/`,
        { headers: { Accept: 'application/json' } }
      );
      if (!upstream.ok) {
        res.json({
          pnr,
          verifiedLive: false,
          provider,
          fetchedAtIst,
          passengers: [],
          message: `IndianRailAPI returned HTTP ${upstream.status}.`,
        });
        return;
      }
      const json = (await upstream.json()) as Record<string, unknown>;
      const pax = Array.isArray(json.Passengers)
        ? json.Passengers
            .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
            .map((p, idx) => ({
              number: idx + 1,
              bookingStatus: safeStr(p.BookingStatus) ?? '—',
              currentStatus: safeStr(p.CurrentStatus) ?? '—',
            }))
        : [];
      res.json({
        pnr,
        verifiedLive: String(json.ResponseCode) === '200' && pax.length > 0,
        provider,
        fetchedAtIst,
        trainNumber: safeStr(json.TrainNumber) ?? undefined,
        trainName: safeStr(json.TrainName) ?? undefined,
        journeyDate: safeStr(json.JourneyDate) ?? undefined,
        fromCode: safeStr(json.From)?.toUpperCase() ?? undefined,
        toCode: safeStr(json.To)?.toUpperCase() ?? undefined,
        travelClass: safeStr(json.JourneyClass) ?? undefined,
        passengers: pax,
        message: pax.length === 0 ? safeStr(json.Message) ?? 'No PNR record found.' : undefined,
      });
    } catch {
      res.json({
        pnr,
        verifiedLive: false,
        provider,
        fetchedAtIst,
        passengers: [],
        message: 'Unable to reach PNR lookup service.',
      });
    }
  });

  // Standardized REST API aliases & SSE stream (delegates to the real RailRadar/provider proxy above)
  const ipRateBuckets = new Map<string, { count: number; resetAt: number }>();
  const liveCache = new Map<string, { payload: unknown; expiresAt: number }>();

  const checkRateLimit = (req: Request, res: Response): boolean => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const bucket = ipRateBuckets.get(ip);
    if (!bucket || now > bucket.resetAt) {
      ipRateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (bucket.count >= 120) {
      res.status(429).json({ error: 'Rate limit exceeded. Please try again shortly.' });
      return false;
    }
    bucket.count += 1;
    return true;
  };

  app.get('/api/trains/search', (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    const q = String(req.query.q || '');
    res.redirect(307, `/api/rail/search?q=${encodeURIComponent(q)}`);
  });

  const railApiBaseUrl = (process.env.RAIL_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const lastKnownGoodLive = new Map<string, { payload: Record<string, unknown>; savedAtMs: number }>();

  app.get('/api/trains/:trainNumber/live', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    const trainNumber = String(req.params.trainNumber || '').trim();
    if (!TRAIN_NUMBER_RE.test(trainNumber)) {
      res.status(400).json({ error: 'Invalid train number (4-5 digits required).' });
      return;
    }
    const cacheKey = `live:${trainNumber}`;
    const cached = liveCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    const apiKey = getApiKey();
    if (railApiBaseUrl && apiKey) {
      try {
        const customUrl = `${railApiBaseUrl}/trains/${encodeURIComponent(trainNumber)}/live`;
        const upstream = await fetchWithTimeout(customUrl, {
          headers: { 'x-api-key': apiKey, Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
        });
        if (upstream.status === 429) {
          const retryAfter = recordCooldown('custom', upstream);
          const stale = lastKnownGoodLive.get(trainNumber);
          if (stale) {
            res.json({
              ...stale.payload,
              staleFallback: true,
              rateLimited: true,
              retryAfterSeconds: retryAfter,
              statusMessage: `Rate limited (429). Showing last known status; retry in ${retryAfter}s.`,
            });
            return;
          }
          res.status(429).json({
            trainNumber,
            verifiedLive: false,
            isLive: false,
            rateLimited: true,
            retryAfterSeconds: retryAfter,
            statusMessage: `Upstream API rate limited (429). Retry in ${retryAfter}s.`,
          });
          return;
        }
        if (upstream.ok) {
          const rawJson = (await upstream.json()) as Record<string, unknown>;
          const normalized = normalizeRailRadarLive(trainNumber, rawJson);
          if (normalized.verifiedLive) {
            lastKnownGoodLive.set(trainNumber, { payload: normalized, savedAtMs: Date.now() });
          }
          liveCache.set(cacheKey, { payload: normalized, expiresAt: Date.now() + 45_000 });
          res.json(normalized);
          return;
        }
      } catch {
        // Fall through to standard proxy / last known good
      }
    }

    try {
      const upstream = await fetch(`http://127.0.0.1:${PORT}/api/rail/trains/${encodeURIComponent(trainNumber)}/live`);
      const data = (await upstream.json()) as Record<string, unknown>;
      if (upstream.ok && data.verifiedLive === true) {
        lastKnownGoodLive.set(trainNumber, { payload: data, savedAtMs: Date.now() });
        liveCache.set(cacheKey, { payload: data, expiresAt: Date.now() + 45_000 });
        res.json(data);
        return;
      }
      if (upstream.status === 429 || data.rateLimited === true || data.verifiedLive === false) {
        const stale = lastKnownGoodLive.get(trainNumber);
        if (stale) {
          res.json({
            ...stale.payload,
            staleFallback: true,
            statusMessage:
              safeStr(data.statusMessage) ??
              'Upstream API unavailable — showing last known verified status.',
          });
          return;
        }
      }
      if (upstream.ok) {
        liveCache.set(cacheKey, { payload: data, expiresAt: Date.now() + 30_000 });
      }
      res.status(upstream.status).json(data);
    } catch {
      const stale = lastKnownGoodLive.get(trainNumber);
      if (stale) {
        res.json({
          ...stale.payload,
          staleFallback: true,
          statusMessage: 'Network error — showing last known verified status.',
        });
        return;
      }
      res.status(502).json({
        trainNumber,
        verifiedLive: false,
        isLive: false,
        statusMessage: 'Live tracking data currently unavailable.',
      });
    }
  });

  app.get('/api/trains/:trainNumber/schedule', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    const trainNumber = String(req.params.trainNumber || '').trim();
    if (!TRAIN_NUMBER_RE.test(trainNumber)) {
      res.status(400).json({ error: 'Invalid train number.' });
      return;
    }
    res.redirect(307, `/api/rail/trains/${encodeURIComponent(trainNumber)}/live`);
  });

  app.get('/api/trains/:trainNumber', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    const trainNumber = String(req.params.trainNumber || '').trim();
    if (!TRAIN_NUMBER_RE.test(trainNumber)) {
      res.status(400).json({ error: 'Invalid train number.' });
      return;
    }
    res.redirect(307, `/api/rail/trains/${encodeURIComponent(trainNumber)}/live`);
  });

  // Server-Sent Events (SSE) live stream for continuous updates without manual reloads
  app.get('/api/trains/:trainNumber/stream', async (req: Request, res: Response) => {
    const trainNumber = String(req.params.trainNumber || '').trim();
    if (!TRAIN_NUMBER_RE.test(trainNumber)) {
      res.status(400).json({ error: 'Invalid train number.' });
      return;
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const pushUpdate = async () => {
      try {
        const upstream = await fetch(`http://127.0.0.1:${PORT}/api/rail/trains/${encodeURIComponent(trainNumber)}/live`);
        const data = await upstream.json();
        res.write(`data: ${JSON.stringify(data)}\n\n`);
      } catch {
        res.write(
          `data: ${JSON.stringify({
            trainNumber,
            verifiedLive: false,
            isLive: false,
            statusMessage: 'Live tracking data currently unavailable.',
          })}\n\n`
        );
      }
    };

    void pushUpdate();
    const interval = setInterval(() => void pushUpdate(), 45_000);
    req.on('close', () => {
      clearInterval(interval);
    });
  });

  app.get('/api/stations/search', (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    const q = String(req.query.q || '');
    res.redirect(307, `/api/rail/stations/search?q=${encodeURIComponent(q)}`);
  });

  app.get('/api/stations/:stationCode/trains', (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    const code = String(req.params.stationCode || '').toUpperCase().trim();
    if (!STATION_CODE_RE.test(code)) {
      res.status(400).json({ error: 'Invalid station code.' });
      return;
    }
    res.redirect(307, `/api/rail/stations/${encodeURIComponent(code)}/live`);
  });

  app.get('/api/stations/:stationCode', (req: Request, res: Response) => {
    if (!checkRateLimit(req, res)) return;
    const code = String(req.params.stationCode || '').toUpperCase().trim();
    if (!STATION_CODE_RE.test(code)) {
      res.status(400).json({ error: 'Invalid station code.' });
      return;
    }
    res.redirect(307, `/api/rail/stations/${encodeURIComponent(code)}/live`);
  });

  const server = http.createServer(app);
  attachRailCatalogRoutes(app);
  attachTrackingServer(app, server);

  // Global error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  // Mount Vite middleware in dev or serve dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`India Live Tracking Server running on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
