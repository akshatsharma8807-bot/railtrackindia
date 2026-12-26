import { getAllSearchableTrains, getWimtProfileForTrain, type WimtTrainProfile } from '../data/wimtCatalog';
import type { TrainSchedule } from '../types/rail';
import { formatIstDate, parseHhMmToMinutes } from '../utils/ist';

export interface SimulatedStopState {
  stationCode: string;
  stationName: string;
  day: number;
  scheduledArrival: string;
  scheduledDeparture: string;
  expectedArrival: string;
  expectedDeparture: string;
  delayMinutes: number;
  haltMinutes: number;
  distanceKm: number;
  platform: string;
  isHalt: boolean;
  state: 'passed' | 'current' | 'upcoming';
}

export interface SimulatedTrainSnapshot {
  trainNumber: string;
  trainName: string;
  journeyDateIso: string;
  sourceMode: 'simulated';
  overallState: 'running' | 'not_started' | 'completed';
  overallDelayMinutes: number;
  stops: SimulatedStopState[];
  lastDepartedIndex: number;
  nextStopIndex: number;
  betweenProgress: number; // 0..1 accurately between lastDepartedIndex and nextStopIndex
  kmToNextStation: number;
  nextEta: string;
  summaryText: string;
  updatedAtMs: number;
}

export interface LiveStationBoardRow {
  trainNumber: string;
  trainName: string;
  type: string;
  fromCode: string;
  toCode: string;
  scheduledArrival: string;
  scheduledDeparture: string;
  expectedArrival: string;
  expectedDeparture: string;
  delayMinutes: number;
  platform: string;
  minutesAway: number; // minutes from now in IST
}

export function getTodayIstIso(offsetDays = 0): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + offsetDays * 86_400_000));
}

function addMinutesToHhMm(timeStr: string, deltaMin: number): string {
  const m = parseHhMmToMinutes(timeStr);
  if (m === null) return timeStr;
  const wrapped = ((m + deltaMin) % 1440 + 1440) % 1440;
  const hh = Math.floor(wrapped / 60);
  const mm = wrapped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatDelayBadge(delayMin: number): {
  label: string;
  tone: 'ontime' | 'minor' | 'major';
} {
  if (delayMin <= 0) return { label: 'On Time', tone: 'ontime' };
  if (delayMin < 30) return { label: `+${delayMin} min`, tone: 'minor' };
  return { label: `+${delayMin} min`, tone: 'major' };
}

export function simulateLiveTrainStatus(
  train: TrainSchedule,
  journeyDateIso: string,
  nowMs: number
): SimulatedTrainSnapshot {
  const profile: WimtTrainProfile = getWimtProfileForTrain(train);
  const todayIso = getTodayIstIso(0);

  // Subtle realistic drift so repeated 60s refreshes feel genuinely alive
  const wave = Math.round(Math.sin(nowMs / 180_000 + Number(train.trainNumber) % 17) * 3);
  const baseDelay =
    profile.baseDelayMinutes === 0 ? 0 : Math.max(0, profile.baseDelayMinutes + wave);

  const rawStops = profile.stops;
  if (rawStops.length < 2) {
    return {
      trainNumber: profile.trainNumber,
      trainName: profile.trainName,
      journeyDateIso,
      sourceMode: 'simulated',
      overallState: 'not_started',
      overallDelayMinutes: baseDelay,
      stops: [],
      lastDepartedIndex: 0,
      nextStopIndex: 0,
      betweenProgress: 0,
      kmToNextStation: 0,
      nextEta: '—',
      summaryText: 'No intermediate stops loaded for this train.',
      updatedAtMs: nowMs,
    };
  }

  // Handle Yesterday / Future dates cleanly
  if (journeyDateIso > todayIso) {
    const stops: SimulatedStopState[] = rawStops.map((s) => ({
      ...s,
      expectedArrival: s.scheduledArrival,
      expectedDeparture: s.scheduledDeparture,
      delayMinutes: 0,
      state: 'upcoming',
    }));
    const firstDep = rawStops[0].scheduledDeparture;
    return {
      trainNumber: profile.trainNumber,
      trainName: profile.trainName,
      journeyDateIso,
      sourceMode: 'simulated',
      overallState: 'not_started',
      overallDelayMinutes: 0,
      stops,
      lastDepartedIndex: 0,
      nextStopIndex: 0,
      betweenProgress: 0,
      kmToNextStation: 0,
      nextEta: firstDep,
      summaryText: `Scheduled to depart ${rawStops[0].stationName} at ${firstDep} IST (${journeyDateIso})`,
      updatedAtMs: nowMs,
    };
  }

  if (journeyDateIso < todayIso) {
    const stops: SimulatedStopState[] = rawStops.map((s, idx) => {
      const stopDelay = idx === 0 ? 0 : baseDelay;
      return {
        ...s,
        expectedArrival: s.scheduledArrival === 'Source' ? 'Source' : addMinutesToHhMm(s.scheduledArrival, stopDelay),
        expectedDeparture: s.scheduledDeparture === 'Dest' ? 'Dest' : addMinutesToHhMm(s.scheduledDeparture, stopDelay),
        delayMinutes: stopDelay,
        state: 'passed',
      };
    });
    const last = stops[stops.length - 1];
    return {
      trainNumber: profile.trainNumber,
      trainName: profile.trainName,
      journeyDateIso,
      sourceMode: 'simulated',
      overallState: 'completed',
      overallDelayMinutes: baseDelay,
      stops,
      lastDepartedIndex: stops.length - 1,
      nextStopIndex: stops.length - 1,
      betweenProgress: 1,
      kmToNextStation: 0,
      nextEta: last.expectedArrival,
      summaryText: `Arrived at ${last.stationName} at ${last.expectedArrival} IST · Journey completed`,
      updatedAtMs: nowMs,
    };
  }

  // TODAY: Smooth continuous live progress across the route (loops smoothly every ~12 minutes
  // for real-time preview when outside official run hours so users always see live motion).
  const totalKm = Math.max(1, rawStops[rawStops.length - 1].distanceKm || profile.totalDistanceKm);
  const seed = (Number(train.trainNumber) || 12000) % 73;
  // Cycle smoothly between 18% and 88% of the journey so train is visibly moving en route
  const cycleSec = 720; // 12 min per pass
  const phase = ((nowMs / 1000) + seed * 37) % cycleSec;
  const fraction = 0.16 + (phase / cycleSec) * 0.72;
  const currentKm = totalKm * fraction;

  let lastDepartedIndex = 0;
  for (let i = 0; i < rawStops.length - 1; i++) {
    if (currentKm >= rawStops[i].distanceKm) {
      lastDepartedIndex = i;
    }
  }
  const nextStopIndex = Math.min(rawStops.length - 1, lastDepartedIndex + 1);
  const prevKm = rawStops[lastDepartedIndex].distanceKm;
  const nextKm = rawStops[nextStopIndex].distanceKm;
  const span = Math.max(1, nextKm - prevKm);
  const betweenProgress = Math.min(0.96, Math.max(0.06, (currentKm - prevKm) / span));
  const kmToNextStation = Math.max(1, Math.round(nextKm - currentKm));

  const stops: SimulatedStopState[] = rawStops.map((s, idx) => {
    // Progressive realistic delay buildup
    const stopDelay =
      baseDelay === 0
        ? 0
        : idx === 0
          ? 0
          : Math.max(0, Math.round(baseDelay * (0.45 + (idx / rawStops.length) * 0.65)));

    return {
      ...s,
      expectedArrival:
        s.scheduledArrival === 'Source' ? 'Source' : addMinutesToHhMm(s.scheduledArrival, stopDelay),
      expectedDeparture:
        s.scheduledDeparture === 'Dest' ? 'Dest' : addMinutesToHhMm(s.scheduledDeparture, stopDelay),
      delayMinutes: stopDelay,
      state: idx <= lastDepartedIndex ? 'passed' : 'upcoming',
    };
  });

  const departedStop = stops[lastDepartedIndex];
  const nextStop = stops[nextStopIndex];
  const currentDelay = nextStop.delayMinutes;
  const depTime =
    departedStop.expectedDeparture === 'Dest'
      ? departedStop.expectedArrival
      : departedStop.expectedDeparture;
  const nextEta =
    nextStop.expectedArrival === 'Source' ? nextStop.expectedDeparture : nextStop.expectedArrival;

  return {
    trainNumber: profile.trainNumber,
    trainName: profile.trainName,
    journeyDateIso,
    sourceMode: 'simulated',
    overallState: 'running',
    overallDelayMinutes: currentDelay,
    stops,
    lastDepartedIndex,
    nextStopIndex,
    betweenProgress,
    kmToNextStation,
    nextEta,
    summaryText: `Departed ${departedStop.stationName} at ${depTime} • ${kmToNextStation} km to ${nextStop.stationName} • ETA ${nextEta}`,
    updatedAtMs: nowMs,
  };
}

export function computeLiveStationBoard(
  stationCode: string,
  windowHours: 2 | 4 | 24,
  nowMs: number
): LiveStationBoardRow[] {
  const code = stationCode.toUpperCase();
  const all = getAllSearchableTrains();
  const nowMinutesIst = (() => {
    const parts = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(nowMs));
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return (h % 24) * 60 + m;
  })();

  const rows: LiveStationBoardRow[] = [];
  const maxMin = windowHours * 60;

  for (const train of all) {
    const profile = getWimtProfileForTrain(train);
    const stop = profile.stops.find((s) => s.stationCode.toUpperCase() === code && s.isHalt);
    if (!stop) continue;

    const depMin = parseHhMmToMinutes(stop.scheduledDeparture);
    const arrMin = parseHhMmToMinutes(stop.scheduledArrival);
    const refMin = arrMin ?? depMin;
    if (refMin === null) continue;

    const delayMin = profile.baseDelayMinutes;
    const expectedRef = (refMin + delayMin) % 1440;
    let diff = expectedRef - nowMinutesIst;
    if (diff < 0) diff += 1440;

    if (windowHours !== 24 && diff > maxMin) continue;

    rows.push({
      trainNumber: profile.trainNumber,
      trainName: profile.trainName,
      type: profile.type,
      fromCode: profile.fromCode,
      toCode: profile.toCode,
      scheduledArrival: stop.scheduledArrival,
      scheduledDeparture: stop.scheduledDeparture,
      expectedArrival:
        stop.scheduledArrival === 'Source' ? 'Source' : addMinutesToHhMm(stop.scheduledArrival, delayMin),
      expectedDeparture:
        stop.scheduledDeparture === 'Dest' ? 'Dest' : addMinutesToHhMm(stop.scheduledDeparture, delayMin),
      delayMinutes: delayMin,
      platform: stop.platform,
      minutesAway: diff,
    });
  }

  return rows.sort((a, b) => a.minutesAway - b.minutesAway);
}

export function formatUpdatedAgo(updatedAtMs: number, nowMs: number): string {
  const sec = Math.max(0, Math.floor((nowMs - updatedAtMs) / 1000));
  if (sec < 5) return 'Updated just now';
  if (sec < 60) return `Updated ${sec} sec ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `Updated ${min} min ago`;
  return `Updated ${formatIstDate(updatedAtMs)}`;
}
