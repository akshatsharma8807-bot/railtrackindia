import { useEffect, useState, useMemo } from 'react';
import { RefreshCw, ChevronRight, Search, Clock, X, Star, MapPin } from 'lucide-react';
import { getFullStationName, getScheduledBoardForStation, LOCAL_TRAINS, STATION_MAP } from '../data/railData';
import { fetchLiveStationBoard } from '../services/railApi';
import type { StationBoardEntry, StationBoardResponse, TrainSchedule } from '../types/rail';
import {
  formatDelayLabel,
  formatDurationMinutes,
  formatIstClock,
  getIstMinutesSinceMidnight,
  isMinutesUpcoming,
  parseHhMmToMinutes,
} from '../utils/ist';
import { StationPickerDialog } from './StationPickerDialog';

interface StationBoardViewProps {
  stationCode: string;
  onChangeStation: (code: string) => void;
  apiConfigured: boolean;
  nowMs: number;
  onOpenTrain: (train: TrainSchedule) => void;
}

type BoardFilter = 'all' | 'arrivals' | 'departures' | 'upcoming';
type BoardSort = 'time' | 'number' | 'name';

const QUICK_JUNCTIONS = ['NDLS', 'DLI', 'KGM', 'DDN', 'HW', 'MMCT', 'HWH', 'MAS', 'SBC'] as const;

export function StationBoardView({
  stationCode,
  onChangeStation,
  apiConfigured,
  nowMs,
  onOpenTrain,
}: StationBoardViewProps) {
  const [filter, setFilter] = useState<BoardFilter>('all');
  const [sortBy, setSortBy] = useState<BoardSort>('time');
  const [boardQuery, setBoardQuery] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [liveBoard, setLiveBoard] = useState<StationBoardResponse | null>(null);
  const [favStations, setFavStations] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('railtrack_fav_stations_v1');
      return raw ? (JSON.parse(raw) as string[]) : ['NDLS'];
    } catch {
      return ['NDLS'];
    }
  });

  const station = STATION_MAP[stationCode] ?? STATION_MAP.NDLS;
  const isFav = favStations.includes(station.code);

  const toggleFavStation = () => {
    setFavStations((prev) => {
      const next = prev.includes(station.code)
        ? prev.filter((c) => c !== station.code)
        : [station.code, ...prev].slice(0, 10);
      try {
        localStorage.setItem('railtrack_fav_stations_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const loadBoard = async () => {
    setLoading(true);
    try {
      const res = await fetchLiveStationBoard(stationCode);
      setLiveBoard(res);
    } catch {
      setLiveBoard(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setBoardQuery('');
    if (apiConfigured) {
      loadBoard();
    } else {
      setLiveBoard(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stationCode, apiConfigured]);

  const isLiveVerified = Boolean(liveBoard?.verifiedLive && liveBoard.entries.length > 0);

  const allSourceEntries: StationBoardEntry[] = useMemo(() => {
    return isLiveVerified
      ? liveBoard!.entries
      : getScheduledBoardForStation(stationCode).map(({ train, stop }) => ({
          trainNumber: train.trainNumber,
          trainName: train.trainName,
          fromCode: train.fromCode,
          fromName: train.fromName,
          toCode: train.toCode,
          toName: train.toName,
          scheduledArrival: stop.scheduledArrival,
          scheduledDeparture: stop.scheduledDeparture,
          expectedArrival: null,
          expectedDeparture: null,
          delayMinutes: null,
          platform: null,
          verifiedLive: false,
          type: train.type,
          haltMinutes: stop.haltMinutes,
        }));
  }, [isLiveVerified, liveBoard, stationCode]);

  // Honest next scheduled IST train from real timetable vs real IST clock
  const nextScheduled = useMemo(() => {
    const nowMin = getIstMinutesSinceMidnight(nowMs);
    let best: { entry: StationBoardEntry; minutesAway: number; timeStr: string; kind: string } | null = null;
    for (const item of allSourceEntries) {
      const depMin = parseHhMmToMinutes(item.scheduledDeparture);
      const arrMin = parseHhMmToMinutes(item.scheduledArrival);
      const targetMin = depMin ?? arrMin;
      if (targetMin === null) continue;
      let diff = targetMin - nowMin;
      if (diff < 0) diff += 1440;
      if (!best || diff < best.minutesAway) {
        best = {
          entry: item,
          minutesAway: diff,
          timeStr: depMin !== null ? item.scheduledDeparture : item.scheduledArrival,
          kind: depMin !== null ? 'dep' : 'arr',
        };
      }
    }
    return best;
  }, [allSourceEntries, nowMs]);

  const entries: StationBoardEntry[] = useMemo(() => {
    const nowMin = getIstMinutesSinceMidnight(nowMs);
    const q = boardQuery.trim().toLowerCase();

    const filtered = allSourceEntries.filter((item) => {
      if (filter === 'arrivals' && (item.scheduledArrival === 'Source' || item.scheduledArrival === '—')) {
        return false;
      }
      if (filter === 'departures' && (item.scheduledDeparture === 'Dest' || item.scheduledDeparture === '—')) {
        return false;
      }
      if (filter === 'upcoming') {
        const depMin = parseHhMmToMinutes(item.scheduledDeparture);
        const arrMin = parseHhMmToMinutes(item.scheduledArrival);
        if (!isMinutesUpcoming(depMin ?? arrMin, nowMin, 240)) return false;
      }
      if (q) {
        const hay = `${item.trainNumber} ${item.trainName} ${item.fromCode ?? ''} ${item.fromName ?? ''} ${item.toCode ?? ''} ${item.toName ?? ''} ${item.type ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    if (sortBy === 'number') {
      sorted.sort((a, b) => a.trainNumber.localeCompare(b.trainNumber));
    } else if (sortBy === 'name') {
      sorted.sort((a, b) => a.trainName.localeCompare(b.trainName));
    } else {
      sorted.sort((a, b) => {
        const ta = parseHhMmToMinutes(a.scheduledDeparture) ?? parseHhMmToMinutes(a.scheduledArrival) ?? 9999;
        const tb = parseHhMmToMinutes(b.scheduledDeparture) ?? parseHhMmToMinutes(b.scheduledArrival) ?? 9999;
        return ta - tb;
      });
    }
    return sorted;
  }, [allSourceEntries, filter, boardQuery, sortBy, nowMs]);

  const openBoardTrain = (entry: StationBoardEntry) => {
    const local = LOCAL_TRAINS.find((t) => t.trainNumber === entry.trainNumber);
    onOpenTrain(
      local ?? {
        trainNumber: entry.trainNumber,
        trainName: entry.trainName,
        type: entry.type ?? 'Express',
        fromCode: entry.fromCode ?? '—',
        fromName: entry.fromCode ?? '',
        toCode: entry.toCode ?? '—',
        toName: entry.toCode ?? '',
        runningDays: [],
        totalDistanceKm: 0,
        durationMinutes: 0,
        stops: [],
        source: 'api-search',
      }
    );
  };

  return (
    <div className="space-y-5 rail-enter">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Station Board
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {isLiveVerified
              ? `Verified live arrivals & departures · Synced ${liveBoard?.fetchedAtIst}`
              : `IST Scheduled Reference Board · ${formatIstClock(nowMs)}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-900 dark:text-slate-100 hover:border-blue-500 transition-colors flex items-center gap-2 text-left"
          >
            <span className="font-semibold">{station.name}</span>
            <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400 shrink-0">
              {station.code}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleFavStation}
            aria-label={isFav ? 'Remove favourite station' : 'Save favourite station'}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition-colors ${
              isFav
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-600 dark:text-amber-400'
                : 'bg-white dark:bg-[#121A26] border-slate-200 dark:border-slate-800 text-slate-400 hover:text-amber-500'
            }`}
          >
            <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={loadBoard}
            disabled={loading}
            aria-label="Refresh station board"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Station Location Metadata */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1">
          <MapPin className="w-3.5 h-3.5 text-blue-600" />
          {station.city}, {station.state}
        </span>
        <span>·</span>
        <span>Zone: <strong className="text-slate-700 dark:text-slate-200">{station.zone}</strong></span>
        <span>·</span>
        <span className="font-mono tabular-nums">
          {station.lat.toFixed(3)}°N, {station.lng.toFixed(3)}°E
        </span>
      </div>

      {/* Favourite & Quick Junction Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {Array.from(new Set([...favStations, ...QUICK_JUNCTIONS])).map((code) => {
          const st = STATION_MAP[code];
          if (!st) return null;
          const active = station.code === code;
          const starred = favStations.includes(code);
          return (
            <button
              key={code}
              type="button"
              onClick={() => onChangeStation(code)}
              className={`shrink-0 min-h-[36px] px-3 rounded-xl text-xs font-medium transition-all whitespace-nowrap inline-flex items-center gap-1.5 ${
                active
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-500'
              }`}
            >
              {starred && <Star className="w-3 h-3 text-amber-500 fill-amber-500" />}
              <span className="font-mono text-[11px] font-semibold">{code}</span>
              <span>{st.city}</span>
            </button>
          );
        })}
      </div>

      {/* Next Scheduled Train Strip (real IST math, zero fake live status) */}
      {nextScheduled && (
        <button
          type="button"
          onClick={() => openBoardTrain(nextScheduled.entry)}
          className="group w-full p-4 rounded-2xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-colors flex flex-wrap items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Next scheduled {nextScheduled.kind === 'dep' ? 'departure' : 'arrival'} at {station.name} (IST)
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                <span className="font-mono text-blue-700 dark:text-blue-400 mr-2">
                  {nextScheduled.entry.trainNumber}
                </span>
                {nextScheduled.entry.trainName}
              </div>
            </div>
          </div>
          <div className="text-right font-mono shrink-0 flex items-center gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {nextScheduled.timeStr}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                in {formatDurationMinutes(nextScheduled.minutesAway)}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5" />
          </div>
        </button>
      )}

      {/* Filter, Search & Sort Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', 'All Trains'],
              ['arrivals', 'Arrivals'],
              ['departures', 'Departures'],
              ['upcoming', 'Upcoming (4h)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                filter === id
                  ? 'bg-blue-700 border-blue-700 text-white'
                  : 'bg-white dark:bg-[#121A26] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={boardQuery}
              onChange={(e) => setBoardQuery(e.target.value)}
              placeholder="Filter board..."
              className="w-full min-h-[40px] pl-9 pr-8 rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/35 focus:border-blue-600"
            />
            {boardQuery && (
              <button
                type="button"
                onClick={() => setBoardQuery('')}
                aria-label="Clear board filter"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[28px] min-w-[28px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-xl">
            {(
              [
                ['time', 'Time'],
                ['number', 'No.'],
                ['name', 'Name'],
              ] as const
            ).map(([s, label]) => (
              <button
                key={s}
                type="button"
                onClick={() => setSortBy(s)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                  sortBy === s
                    ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!isLiveVerified && liveBoard?.message && (
        <p className="text-xs text-slate-500 dark:text-slate-400">{liveBoard.message}</p>
      )}

      {/* Board Table */}
      <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="hidden sm:grid grid-cols-[1fr_92px_92px_88px_72px_28px] gap-3 px-5 py-3 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
          <span>Train ({entries.length})</span>
          <span className="text-right">IST Arr</span>
          <span className="text-right">IST Dep</span>
          <span className="text-right">Status</span>
          <span className="text-right">PF</span>
          <span />
        </div>

        {entries.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No trains match this filter at {station.name} ({station.code})
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Clear your search filter, switch to All Trains, or pick another junction above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {entries.map((entry) => (
              <button
                key={`${entry.trainNumber}-${entry.scheduledArrival}-${entry.scheduledDeparture}`}
                type="button"
                onClick={() => openBoardTrain(entry)}
                className="group w-full px-4 sm:px-5 py-3.5 grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_92px_92px_88px_72px_28px] gap-3 items-center text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-blue-700 dark:text-blue-400 tabular-nums shrink-0">
                      {entry.trainNumber}
                    </span>
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {entry.trainName}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {entry.fromCode || entry.fromName
                      ? `${getFullStationName(entry.fromCode, entry.fromName)} → ${getFullStationName(entry.toCode, entry.toName)}`
                      : entry.type ?? 'Scheduled'}
                  </p>
                </div>

                <div className="sm:hidden text-right font-mono text-xs tabular-nums">
                  <div className="text-slate-900 dark:text-slate-100 font-medium">
                    {entry.scheduledArrival} / {entry.scheduledDeparture}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    PF {entry.verifiedLive && entry.platform ? entry.platform : '—'}
                  </div>
                </div>

                <div className="hidden sm:block text-right font-mono text-xs tabular-nums">
                  <div className="text-slate-900 dark:text-slate-100">{entry.scheduledArrival}</div>
                  {entry.verifiedLive && entry.expectedArrival && (
                    <div className="text-emerald-700 dark:text-emerald-400">{entry.expectedArrival}</div>
                  )}
                </div>
                <div className="hidden sm:block text-right font-mono text-xs tabular-nums">
                  <div className="text-slate-900 dark:text-slate-100">{entry.scheduledDeparture}</div>
                  {entry.verifiedLive && entry.expectedDeparture && (
                    <div className="text-emerald-700 dark:text-emerald-400">{entry.expectedDeparture}</div>
                  )}
                </div>
                <div className="hidden sm:block text-right font-mono text-xs tabular-nums">
                  {entry.verifiedLive ? (
                    <span
                      className={
                        (entry.delayMinutes ?? 0) > 15
                          ? 'text-amber-700 dark:text-amber-400 font-semibold'
                          : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      }
                    >
                      {formatDelayLabel(entry.delayMinutes)}
                    </span>
                  ) : (
                    <span className="text-slate-400">Scheduled</span>
                  )}
                </div>
                <div className="hidden sm:block text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                  {entry.verifiedLive && entry.platform ? `PF ${entry.platform}` : '—'}
                </div>
                <ChevronRight className="hidden sm:block w-4 h-4 text-slate-400 justify-self-end transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>
            ))}
          </div>
        )}
      </section>

      <StationPickerDialog
        open={pickerOpen}
        title="Choose Station for Live Board"
        selectedCode={station.code}
        onSelect={(st) => onChangeStation(st.code)}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
