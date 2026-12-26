import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';

// Compact tuple formats stored in server/data/*.json
// TrainTuple: [num, name, type, fromCode, fromName, toCode, toName, depIst, arrIst, distKm, durationMin, stopCount]
type TrainTuple = [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  number,
  number,
  number,
];

// StationTuple: [code, name, state, zone, lat, lng]
type StationTuple = [string, string, string, string, number, number];

// StopTuple: [code, day, arr, dep, haltMin, distKm]
type StopTuple = [string, number, string, string, number, number];

interface CatalogTrainSummary {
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

interface CatalogStation {
  code: string;
  name: string;
  city: string;
  state: string;
  zone: string;
  lat: number;
  lng: number;
}

interface IndexedTrain {
  summary: CatalogTrainSummary;
  searchText: string;
}

const TRAIN_NUM_RE = /^\d{4,5}$/;
const STATION_CODE_RE = /^[A-Z0-9]{1,8}$/;

function toSummary(t: TrainTuple): CatalogTrainSummary {
  return {
    trainNumber: t[0],
    trainName: t[1],
    type: t[2],
    fromCode: t[3],
    fromName: t[4],
    toCode: t[5],
    toName: t[6],
    departureIst: t[7],
    arrivalIst: t[8],
    totalDistanceKm: t[9],
    durationMinutes: t[10],
    stopCount: t[11],
  };
}

function toStation(s: StationTuple): CatalogStation {
  const name = s[1];
  return {
    code: s[0],
    name,
    city: name.replace(/\s+(Jn|Junction|Terminal|Cantt|City|BG|MG|Road)$/i, ''),
    state: s[2],
    zone: s[3],
    lat: s[4],
    lng: s[5],
  };
}

function toMin(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return 9999;
  return Number(m[1]) * 60 + Number(m[2]);
}

class RailCatalogStore {
  trains: IndexedTrain[] = [];
  trainsByNum = new Map<string, CatalogTrainSummary>();
  stations: CatalogStation[] = [];
  stationsByCode = new Map<string, CatalogStation>();
  stopsByNum: Record<string, StopTuple[]> = {};
  stationToTrainNums = new Map<string, Array<{ num: string; idx: number }>>();
  loaded = false;

  load() {
    if (this.loaded) return;
    const dataDir = path.resolve(process.cwd(), 'server', 'data');
    const trainsPath = path.join(dataDir, 'allTrains.json');
    const stationsPath = path.join(dataDir, 'allStations.json');
    const stopsPath = path.join(dataDir, 'trainStops.json');

    try {
      const rawStations = JSON.parse(fs.readFileSync(stationsPath, 'utf8')) as StationTuple[];
      this.stations = rawStations.map(toStation);
      for (const st of this.stations) {
        this.stationsByCode.set(st.code, st);
      }

      const rawTrains = JSON.parse(fs.readFileSync(trainsPath, 'utf8')) as TrainTuple[];
      this.trains = rawTrains.map((t) => {
        const summary = toSummary(t);
        this.trainsByNum.set(summary.trainNumber, summary);
        const searchText =
          `${summary.trainNumber} ${summary.trainName} ${summary.fromCode} ${summary.fromName} ${summary.toCode} ${summary.toName} ${summary.type}`.toLowerCase();
        return { summary, searchText };
      });

      this.stopsByNum = JSON.parse(fs.readFileSync(stopsPath, 'utf8')) as Record<string, StopTuple[]>;

      // Inverted index: stationCode -> list of { trainNumber, stopIndex }
      for (const [num, stops] of Object.entries(this.stopsByNum)) {
        if (!this.trainsByNum.has(num)) continue;
        for (let idx = 0; idx < stops.length; idx++) {
          const code = stops[idx][0];
          let bucket = this.stationToTrainNums.get(code);
          if (!bucket) {
            bucket = [];
            this.stationToTrainNums.set(code, bucket);
          }
          bucket.push({ num, idx });
        }
      }

      // Include endpoint-only trains (from DataMeet without stop arrays) in inverted index too
      for (const { summary } of this.trains) {
        if (this.stopsByNum[summary.trainNumber]) continue;
        const fromBucket = this.stationToTrainNums.get(summary.fromCode) ?? [];
        fromBucket.push({ num: summary.trainNumber, idx: 0 });
        this.stationToTrainNums.set(summary.fromCode, fromBucket);

        const toBucket = this.stationToTrainNums.get(summary.toCode) ?? [];
        toBucket.push({ num: summary.trainNumber, idx: 1 });
        this.stationToTrainNums.set(summary.toCode, toBucket);
      }

      this.loaded = true;
      console.log(
        `Rail catalog ready: ${this.trains.length.toLocaleString('en-IN')} trains, ${this.stations.length.toLocaleString('en-IN')} stations, ${Object.keys(this.stopsByNum).length.toLocaleString('en-IN')} multi-stop routes.`
      );
    } catch (err) {
      console.error('Failed to load server/data rail catalog:', err instanceof Error ? err.message : err);
    }
  }

  buildTrainSchedule(num: string) {
    const summary = this.trainsByNum.get(num);
    if (!summary) return null;
    const rawStops = this.stopsByNum[num];
    const stops = rawStops
      ? rawStops.map(([code, day, arr, dep, halt, dist]) => {
          const st = this.stationsByCode.get(code);
          return {
            stationCode: code,
            stationName: st?.name ?? code,
            day,
            scheduledArrival: arr,
            scheduledDeparture: dep,
            haltMinutes: halt,
            distanceKm: dist,
            zone: st?.zone,
            lat: st?.lat || undefined,
            lng: st?.lng || undefined,
            platform: null,
            isHalt: true,
          };
        })
      : [
          {
            stationCode: summary.fromCode,
            stationName: summary.fromName,
            day: 1,
            scheduledArrival: 'Source',
            scheduledDeparture: summary.departureIst || '—',
            haltMinutes: 0,
            distanceKm: 0,
            zone: this.stationsByCode.get(summary.fromCode)?.zone,
            lat: this.stationsByCode.get(summary.fromCode)?.lat || undefined,
            lng: this.stationsByCode.get(summary.fromCode)?.lng || undefined,
            platform: null,
            isHalt: true,
          },
          {
            stationCode: summary.toCode,
            stationName: summary.toName,
            day: Math.max(1, Math.floor((toMin(summary.departureIst) + summary.durationMinutes) / 1440) + 1),
            scheduledArrival: summary.arrivalIst || '—',
            scheduledDeparture: 'Dest',
            haltMinutes: 0,
            distanceKm: summary.totalDistanceKm,
            zone: this.stationsByCode.get(summary.toCode)?.zone,
            lat: this.stationsByCode.get(summary.toCode)?.lat || undefined,
            lng: this.stationsByCode.get(summary.toCode)?.lng || undefined,
            platform: null,
            isHalt: true,
          },
        ];

    return {
      trainNumber: summary.trainNumber,
      trainName: summary.trainName,
      type: summary.type,
      fromCode: summary.fromCode,
      fromName: summary.fromName,
      toCode: summary.toCode,
      toName: summary.toName,
      runningDays: [],
      totalDistanceKm: summary.totalDistanceKm,
      durationMinutes: summary.durationMinutes,
      stops,
      source: 'local-ist' as const,
    };
  }
}

const catalog = new RailCatalogStore();

export function attachRailCatalogRoutes(app: Express) {
  // Load once asynchronously on server bootstrap without blocking module import
  catalog.load();

  app.get('/api/catalog/stats', (_req: Request, res: Response) => {
    catalog.load();
    res.json({
      totalTrains: catalog.trains.length,
      totalStations: catalog.stations.length,
      trainsWithStops: Object.keys(catalog.stopsByNum).length,
    });
  });

  app.get('/api/catalog/trains', (req: Request, res: Response) => {
    catalog.load();
    const rawQ = String(req.query.q || '').trim().toLowerCase().slice(0, 80);
    const typeFilter = String(req.query.type || '').trim().toLowerCase();
    const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const compactDigits = rawQ.replace(/\s+/g, '');
    const isDigits = /^\d+$/.test(compactDigits);
    const tokens = rawQ.split(/\s+/).filter(Boolean);

    const matched: CatalogTrainSummary[] = [];
    for (let i = 0; i < catalog.trains.length; i++) {
      const item = catalog.trains[i];
      if (typeFilter && typeFilter !== 'all' && !item.summary.type.toLowerCase().includes(typeFilter)) {
        continue;
      }
      if (!rawQ) {
        matched.push(item.summary);
        continue;
      }
      if (isDigits) {
        if (item.summary.trainNumber.includes(compactDigits)) {
          matched.push(item.summary);
        }
      } else if (tokens.every((tok) => item.searchText.includes(tok))) {
        matched.push(item.summary);
      }
    }

    // Put exact train number match first when searching digits
    if (isDigits && compactDigits.length >= 4) {
      matched.sort((a, b) => {
        const ae = a.trainNumber === compactDigits ? 0 : a.trainNumber.startsWith(compactDigits) ? 1 : 2;
        const be = b.trainNumber === compactDigits ? 0 : b.trainNumber.startsWith(compactDigits) ? 1 : 2;
        return ae - be;
      });
    }

    res.json({
      total: matched.length,
      catalogTotal: catalog.trains.length,
      offset,
      limit,
      results: matched.slice(offset, offset + limit),
    });
  });

  app.get('/api/catalog/trains/:trainNumber', (req: Request, res: Response) => {
    catalog.load();
    const rawNum = String(req.params.trainNumber || '').trim();
    if (!TRAIN_NUM_RE.test(rawNum)) {
      res.status(400).json({ error: 'Train number must be 4 or 5 digits.' });
      return;
    }
    const padded = rawNum.padStart(5, '0');
    const schedule = catalog.buildTrainSchedule(padded) ?? catalog.buildTrainSchedule(rawNum);
    if (!schedule) {
      res.status(404).json({ error: 'Train not found in catalog.' });
      return;
    }
    res.json(schedule);
  });

  app.get('/api/catalog/stations', (req: Request, res: Response) => {
    catalog.load();
    const rawQ = String(req.query.q || '').trim().toLowerCase().slice(0, 80);
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 60);

    if (!rawQ) {
      res.json({
        total: catalog.stations.length,
        results: catalog.stations.slice(0, limit),
      });
      return;
    }

    const upper = rawQ.toUpperCase();
    const exact: CatalogStation[] = [];
    const prefix: CatalogStation[] = [];
    const other: CatalogStation[] = [];

    for (const st of catalog.stations) {
      const code = st.code;
      const nameL = st.name.toLowerCase();
      if (code === upper) {
        exact.push(st);
      } else if (code.startsWith(upper) || nameL.startsWith(rawQ)) {
        prefix.push(st);
      } else if (
        code.toLowerCase().includes(rawQ) ||
        nameL.includes(rawQ) ||
        st.state.toLowerCase().includes(rawQ)
      ) {
        other.push(st);
      }
      if (exact.length + prefix.length + other.length >= limit * 4) break;
    }

    const combined = [...exact, ...prefix, ...other].slice(0, limit);
    res.json({
      total: combined.length,
      catalogTotal: catalog.stations.length,
      results: combined,
    });
  });

  app.get('/api/catalog/between', (req: Request, res: Response) => {
    catalog.load();
    const from = String(req.query.from || '').trim().toUpperCase();
    const to = String(req.query.to || '').trim().toUpperCase();
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

    if (!STATION_CODE_RE.test(from) || !STATION_CODE_RE.test(to) || from === to) {
      res.json({ total: 0, results: [] });
      return;
    }

    const fromList = catalog.stationToTrainNums.get(from) ?? [];
    const toList = catalog.stationToTrainNums.get(to) ?? [];
    const toIndexMap = new Map<string, number>();
    for (const item of toList) toIndexMap.set(item.num, item.idx);

    const results: Array<
      CatalogTrainSummary & { fromStopDep: string; toStopArr: string; segmentKm: number }
    > = [];

    for (const item of fromList) {
      const toIdx = toIndexMap.get(item.num);
      if (toIdx === undefined || item.idx >= toIdx) continue;
      const summary = catalog.trainsByNum.get(item.num);
      if (!summary) continue;
      const stops = catalog.stopsByNum[item.num];
      const fromStop = stops?.[item.idx];
      const toStop = stops?.[toIdx];
      results.push({
        ...summary,
        fromStopDep: fromStop?.[3] ?? summary.departureIst,
        toStopArr: toStop?.[2] ?? summary.arrivalIst,
        segmentKm:
          fromStop && toStop ? Math.max(0, toStop[5] - fromStop[5]) : summary.totalDistanceKm,
      });
    }

    results.sort((a, b) => toMin(a.fromStopDep) - toMin(b.fromStopDep));
    res.json({
      total: results.length,
      results: results.slice(0, limit),
    });
  });

  app.get('/api/catalog/stations/:stationCode/board', (req: Request, res: Response) => {
    catalog.load();
    const code = String(req.params.stationCode || '').trim().toUpperCase();
    const limit = Math.min(Math.max(Number(req.query.limit) || 60, 1), 120);
    if (!STATION_CODE_RE.test(code)) {
      res.status(400).json({ error: 'Invalid station code.' });
      return;
    }
    const bucket = catalog.stationToTrainNums.get(code) ?? [];
    const rows = bucket
      .map(({ num, idx }) => {
        const summary = catalog.trainsByNum.get(num);
        if (!summary) return null;
        const stop = catalog.stopsByNum[num]?.[idx];
        const scheduledArrival = stop ? stop[2] : idx === 0 ? 'Source' : summary.arrivalIst;
        const scheduledDeparture = stop ? stop[3] : idx === 0 ? summary.departureIst : 'Dest';
        return {
          ...summary,
          scheduledArrival,
          scheduledDeparture,
          haltMinutes: stop ? stop[4] : 0,
          day: stop ? stop[1] : 1,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => {
        const ta = toMin(a.scheduledDeparture) < 9999 ? toMin(a.scheduledDeparture) : toMin(a.scheduledArrival);
        const tb = toMin(b.scheduledDeparture) < 9999 ? toMin(b.scheduledDeparture) : toMin(b.scheduledArrival);
        return ta - tb;
      });

    res.json({
      stationCode: code,
      stationName: catalog.stationsByCode.get(code)?.name ?? code,
      total: rows.length,
      results: rows.slice(0, limit),
    });
  });
}
