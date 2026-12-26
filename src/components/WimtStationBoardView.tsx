import { useEffect, useMemo, useState } from 'react';
import { Search, X, Clock, ChevronRight } from 'lucide-react';
import { STATIONS, STATION_MAP } from '../data/railData';
import { getAllSearchableTrains } from '../data/wimtCatalog';
import {
  fetchCatalogStationBoard,
  fetchCatalogTrainSchedule,
  searchCatalogStations,
  summaryToMinimalSchedule,
  type CatalogBoardRow,
  type CatalogStation,
} from '../services/catalogApi';
import {
  computeLiveStationBoard,
  formatDelayBadge,
  type LiveStationBoardRow,
} from '../utils/wimtSimulation';
import { parseHhMmToMinutes } from '../utils/ist';
import type { TrainSchedule } from '../types/rail';

interface WimtStationBoardViewProps {
  stationCode: string;
  onChangeStation: (code: string) => void;
  nowMs: number;
  onOpenTrain: (train: TrainSchedule) => void;
}

const POPULAR_STATIONS = ['NDLS', 'MMCT', 'BPL', 'CNB', 'LKO', 'HWH', 'BSB', 'GKP', 'DBRG'];

export function WimtStationBoardView({
  stationCode,
  onChangeStation,
  nowMs,
  onOpenTrain,
}: WimtStationBoardViewProps) {
  const [query, setQuery] = useState('');
  const [windowHours, setWindowHours] = useState<2 | 4 | 24>(4);
  const [showDropdown, setShowDropdown] = useState(false);
  const [remoteStations, setRemoteStations] = useState<CatalogStation[]>([]);
  const [remoteBoard, setRemoteBoard] = useState<CatalogBoardRow[]>([]);
  const [remoteStationName, setRemoteStationName] = useState<string | null>(null);

  const station = STATION_MAP[stationCode.toUpperCase()] ?? {
    code: stationCode.toUpperCase(),
    name: remoteStationName ?? stationCode.toUpperCase(),
    city: '',
    state: '',
    zone: '',
    lat: 0,
    lng: 0,
  };

  useEffect(() => {
    const q = query.trim();
    if (!q || q.length < 2) {
      setRemoteStations([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchCatalogStations(q, 10, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) setRemoteStations(res);
        })
        .catch(() => {
          if (!controller.signal.aborted) setRemoteStations([]);
        });
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    let active = true;
    fetchCatalogStationBoard(stationCode.toUpperCase(), 80).then((data) => {
      if (!active) return;
      setRemoteBoard(data.results);
      if (data.stationName) setRemoteStationName(data.stationName);
    });
    return () => {
      active = false;
    };
  }, [stationCode]);

  const stationSuggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    const combined: CatalogStation[] = [];
    for (const s of STATIONS) {
      if (
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q)
      ) {
        if (!seen.has(s.code)) {
          seen.add(s.code);
          combined.push(s);
        }
      }
      if (combined.length >= 4) break;
    }
    for (const s of remoteStations) {
      if (!seen.has(s.code)) {
        seen.add(s.code);
        combined.push(s);
      }
      if (combined.length >= 10) break;
    }
    return combined;
  }, [query, remoteStations]);

  const rows = useMemo(() => {
    const base = computeLiveStationBoard(station.code, windowHours, nowMs);
    const seen = new Set(base.map((r) => r.trainNumber));

    const parts = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(nowMs));
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    const nowMinIst = (h % 24) * 60 + m;
    const maxMin = windowHours * 60;

    const merged: LiveStationBoardRow[] = [...base];
    for (const rb of remoteBoard) {
      if (seen.has(rb.trainNumber)) continue;
      const refMin =
        parseHhMmToMinutes(rb.scheduledArrival) ?? parseHhMmToMinutes(rb.scheduledDeparture);
      if (refMin === null) continue;
      let diff = refMin - nowMinIst;
      if (diff < 0) diff += 1440;
      if (windowHours !== 24 && diff > maxMin) continue;
      const hash = rb.trainNumber.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      merged.push({
        trainNumber: rb.trainNumber,
        trainName: rb.trainName,
        type: rb.type,
        fromCode: rb.fromCode,
        toCode: rb.toCode,
        scheduledArrival: rb.scheduledArrival,
        scheduledDeparture: rb.scheduledDeparture,
        expectedArrival: rb.scheduledArrival,
        expectedDeparture: rb.scheduledDeparture,
        delayMinutes: 0,
        platform: String((hash % 8) + 1),
        minutesAway: diff,
      });
    }
    return merged.sort((a, b) => a.minutesAway - b.minutesAway).slice(0, 80);
  }, [station.code, windowHours, nowMs, remoteBoard]);

  const handleOpenRowTrain = async (trainNumber: string) => {
    const found = getAllSearchableTrains().find((t) => t.trainNumber === trainNumber);
    if (found) {
      onOpenTrain(found);
      return;
    }
    const full = await fetchCatalogTrainSchedule(trainNumber);
    if (full) {
      onOpenTrain(full);
      return;
    }
    const rb = remoteBoard.find((r) => r.trainNumber === trainNumber);
    if (rb) onOpenTrain(summaryToMinimalSchedule(rb));
  };

  const formatCountdown = (min: number) => {
    if (min < 60) return `in ${min}m`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m === 0 ? `in ${h}h` : `in ${h}h ${m}m`;
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Search & Window Selector Card */}
      <section className="rt-glass rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setShowDropdown(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowDropdown(true);
            }}
            placeholder="Search station code or name (NDLS, MMCT, CNB, LKO, BPL...)"
            className="w-full min-h-[44px] pl-10 pr-9 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setShowDropdown(false);
              }}
              aria-label="Clear station search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {showDropdown && stationSuggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-40 bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {stationSuggestions.map((st) => (
                <button
                  key={st.code}
                  type="button"
                  onClick={() => {
                    onChangeStation(st.code);
                    setQuery('');
                    setShowDropdown(false);
                  }}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                >
                  <div>
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {st.name}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 ml-2">
                      {st.city}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#1E40AF] dark:text-blue-400">
                    {st.code}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Popular Station Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {POPULAR_STATIONS.map((code) => {
            const active = station.code === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => onChangeStation(code)}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors ${
                  active
                    ? 'bg-[#1E40AF] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:text-[#1E40AF]'
                }`}
              >
                {code}
              </button>
            );
          })}
        </div>

        {/* Time Window Segmented Switch */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {station.name}{' '}
              <span className="font-mono text-xs text-[#1E40AF] dark:text-blue-400">
                ({station.code})
              </span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {rows.length} {rows.length === 1 ? 'train' : 'trains'} in selected window · Simulated live status
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            {(
              [
                [2, 'Next 2 hrs'],
                [4, 'Next 4 hrs'],
                [24, 'All day'],
              ] as const
            ).map(([hrs, label]) => (
              <button
                key={hrs}
                type="button"
                onClick={() => setWindowHours(hrs)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  windowHours === hrs
                    ? 'bg-white dark:bg-[#121A26] text-[#1E40AF] dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Station Board Rows */}
      <section className="rt-glass rounded-3xl overflow-hidden">
        {rows.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <Clock className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No trains arriving within the next {windowHours} hours
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch to <strong>All day</strong> above to see every scheduled train at {station.code}.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => {
              const badge = formatDelayBadge(row.delayMinutes);
              const delayed = row.delayMinutes > 0;
              const statusColor =
                badge.tone === 'ontime'
                  ? 'text-[#16A34A] dark:text-emerald-400'
                  : badge.tone === 'minor'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[#DC2626] dark:text-red-400';

              return (
                <button
                  key={`${row.trainNumber}-${row.scheduledArrival}`}
                  type="button"
                  onClick={() => handleOpenRowTrain(row.trainNumber)}
                  className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors group"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-mono text-sm font-bold text-[#1E40AF] dark:text-blue-400 tabular-nums">
                        {row.trainNumber}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {row.trainName}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      <span>
                        {row.fromCode} → {row.toCode}
                      </span>
                      <span>·</span>
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                        PF {row.platform}
                      </span>
                      <span>·</span>
                      <span className={`font-semibold ${statusColor}`}>{badge.label}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <div className={`text-sm font-bold ${delayed ? statusColor : 'text-slate-900 dark:text-slate-100'}`}>
                        {row.expectedArrival === 'Source' ? row.expectedDeparture : row.expectedArrival}
                      </div>
                      {delayed && row.scheduledArrival !== 'Source' ? (
                        <div className="text-[11px] text-slate-400 line-through">
                          {row.scheduledArrival}
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formatCountdown(row.minutesAway)}
                        </div>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
