import { useState, useEffect, useMemo, useRef } from 'react';
import { Search, Ticket, ChevronRight, X, Loader2 } from 'lucide-react';
import {
  findTrainsBetweenStations,
  getFullStationName,
  LOCAL_TRAINS,
  searchLocalTrains,
  STATION_MAP,
  TRAIN_BY_NUMBER,
} from '../data/railData';
import { apiHitToSchedule, lookupPnrApi, searchTrainsApi } from '../services/railApi';
import type {
  LiveTrainStatus,
  PnrResult,
  SearchHandoff,
  SearchMode,
  TrainSchedule,
} from '../types/rail';
import { formatDelayLabel, formatDurationMinutes } from '../utils/ist';

interface SearchAndPnrViewProps {
  handoff: SearchHandoff | null;
  apiConfigured: boolean;
  verifiedLiveMap: Record<string, LiveTrainStatus>;
  onOpenTrain: (train: TrainSchedule) => void;
}

export function SearchAndPnrView({
  handoff,
  apiConfigured,
  verifiedLiveMap,
  onOpenTrain,
}: SearchAndPnrViewProps) {
  const [tab, setTab] = useState<'trains' | 'pnr'>('trains');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<SearchMode>('all');
  const [fromCode, setFromCode] = useState<string | null>(null);
  const [toCode, setToCode] = useState<string | null>(null);
  const [apiHits, setApiHits] = useState<TrainSchedule[]>([]);
  const [searchingApi, setSearchingApi] = useState(false);
  const [apiSearchNote, setApiSearchNote] = useState<string | null>(null);

  const [pnrInput, setPnrInput] = useState('');
  const [pnrLoading, setPnrLoading] = useState(false);
  const [pnrResult, setPnrResult] = useState<PnrResult | null>(null);
  const [pnrError, setPnrError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(60);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const pnrInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setVisibleCount(60);
  }, [query, mode, fromCode, toCode]);

  // Fresh navigation handoff from Home
  useEffect(() => {
    if (!handoff) return;
    setTab(handoff.tab ?? 'trains');
    if (handoff.fromCode && handoff.toCode) {
      setFromCode(handoff.fromCode);
      setToCode(handoff.toCode);
      setQuery('');
      setApiHits([]);
    } else {
      setFromCode(null);
      setToCode(null);
      if (handoff.query !== undefined) setQuery(handoff.query);
      if (handoff.mode) setMode(handoff.mode);
    }
  }, [handoff]);

  const localResults = useMemo(() => {
    if (fromCode && toCode) {
      return findTrainsBetweenStations(fromCode, toCode);
    }
    return searchLocalTrains(query, mode);
  }, [query, mode, fromCode, toCode]);

  // Run API search when query >= 2 chars & API is configured
  useEffect(() => {
    if (tab !== 'trains' || (fromCode && toCode)) return;
    const trimmed = query.trim();
    if (!apiConfigured || trimmed.length < 2) {
      setApiHits([]);
      setApiSearchNote(null);
      return;
    }

    const timer = setTimeout(async () => {
      setSearchingApi(true);
      setApiSearchNote(null);
      try {
        const res = await searchTrainsApi(trimmed);
        if (res.rateLimited) {
          setApiSearchNote(`API rate limit active. Retry in ${res.retryAfterSeconds ?? 60}s.`);
          setApiHits([]);
        } else if (res.fromApi) {
          setApiHits(res.results.map(apiHitToSchedule));
        } else {
          setApiHits([]);
        }
      } catch {
        setApiHits([]);
      } finally {
        setSearchingApi(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [query, apiConfigured, tab, fromCode, toCode]);

  // Combine local + API results while protecting local schedules and NEVER overwriting live state
  const combinedResults = useMemo(() => {
    const map = new Map<string, TrainSchedule>();
    for (const t of localResults) {
      map.set(t.trainNumber, t);
    }
    for (const hit of apiHits) {
      if (!map.has(hit.trainNumber)) {
        map.set(hit.trainNumber, TRAIN_BY_NUMBER[hit.trainNumber] ?? hit);
      }
    }
    return Array.from(map.values());
  }, [localResults, apiHits]);

  const visibleResults = useMemo(
    () => combinedResults.slice(0, visibleCount),
    [combinedResults, visibleCount]
  );

  const handleTrainSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    searchInputRef.current?.blur();
  };

  const handlePnrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    pnrInputRef.current?.blur();
    const cleaned = pnrInput.replace(/\D/g, '');
    setPnrError(null);
    setPnrResult(null);
    if (cleaned.length !== 10) {
      setPnrError('Enter a valid 10-digit Indian Railways PNR number.');
      return;
    }
    setPnrLoading(true);
    try {
      const result = await lookupPnrApi(cleaned);
      setPnrResult(result);
    } catch {
      setPnrError('Unable to reach the PNR lookup service right now.');
    } finally {
      setPnrLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Search &amp; PNR Lookup
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {apiConfigured
              ? 'Local IST reference schedules + live all-India train lookup via configured API'
              : `Searching ${LOCAL_TRAINS.length} local IST reference timetables (configure RAIL_API_KEY for 13,000+ trains)`}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('trains')}
            className={`min-h-[40px] px-4 rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              tab === 'trains'
                ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Search className="w-4 h-4" />
            Trains
          </button>
          <button
            type="button"
            onClick={() => setTab('pnr')}
            className={`min-h-[40px] px-4 rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              tab === 'pnr'
                ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Ticket className="w-4 h-4" />
            PNR Status
          </button>
        </div>
      </div>

      {tab === 'trains' ? (
        <div className="space-y-4">
          <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            {fromCode && toCode ? (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="text-sm text-slate-800 dark:text-slate-200">
                  Station route filter:{' '}
                  <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                    {fromCode}
                  </span>{' '}
                  {STATION_MAP[fromCode]?.name} →{' '}
                  <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                    {toCode}
                  </span>{' '}
                  {STATION_MAP[toCode]?.name}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFromCode(null);
                    setToCode(null);
                  }}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Clear route filter
                </button>
              </div>
            ) : (
              <form onSubmit={handleTrainSubmit} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                    {(
                      [
                        ['all', 'All'],
                        ['number', 'Train No.'],
                        ['name', 'Train Name'],
                      ] as const
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          mode === m
                            ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {searchingApi && (
                    <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Searching live API...
                    </span>
                  )}
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Try '12 951', 'rajdhani', 'vande', or 'mumbai'"
                    className="w-full min-h-[48px] pl-10 pr-10 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/35 focus:border-blue-600"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear search"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </form>
            )}

            {apiSearchNote && (
              <p className="text-xs text-amber-700 dark:text-amber-400">{apiSearchNote}</p>
            )}
          </section>

          <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{combinedResults.length} matching trains</span>
              <span>Tap any train for live timeline</span>
            </div>

            {combinedResults.length === 0 ? (
              <div className="py-12 px-6 text-center">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  No trains found
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Try another train number, partial name, or switch search mode to All.
                </p>
              </div>
            ) : (
              <>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {visibleResults.map((train) => {
                    const verified = verifiedLiveMap[train.trainNumber];
                    const hasVerified = Boolean(verified?.verifiedLive && verified?.isLive);
                    return (
                      <button
                        key={train.trainNumber}
                        type="button"
                        onClick={() => onOpenTrain(train)}
                        className="w-full min-h-[68px] px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-mono text-sm font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                              {train.trainNumber}
                            </span>
                            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {train.trainName}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>
                              {getFullStationName(train.fromCode, train.fromName)}
                              {train.fromCode && train.fromCode !== '—' ? (
                                <span className="font-mono text-[11px] text-slate-400 ml-1">({train.fromCode})</span>
                              ) : null}
                              <span className="mx-1.5 text-slate-400">→</span>
                              {getFullStationName(train.toCode, train.toName)}
                              {train.toCode && train.toCode !== '—' ? (
                                <span className="font-mono text-[11px] text-slate-400 ml-1">({train.toCode})</span>
                              ) : null}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{train.type}</span>
                            {train.totalDistanceKm > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{train.totalDistanceKm} km</span>
                              </>
                            )}
                            {train.durationMinutes > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{formatDurationMinutes(train.durationMinutes)}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right hidden sm:block">
                            {hasVerified ? (
                              <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                {formatDelayLabel(verified.overallDelayMinutes)}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400 dark:text-slate-500">
                                {train.source === 'api-search' ? 'API lookup' : 'IST schedule'}
                              </span>
                            )}
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        </div>
                      </button>
                    );
                  })}
                </div>
                {combinedResults.length > visibleCount && (
                  <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Showing {visibleResults.length} of {combinedResults.length} trains
                    </span>
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + 80)}
                      className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                    >
                      Show more ({Math.min(80, combinedResults.length - visibleCount)} more)
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      ) : (
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
          <form onSubmit={handlePnrSubmit} className="space-y-3 max-w-xl">
            <label htmlFor="pnr-input" className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
              10-Digit PNR Number
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="pnr-input"
                ref={pnrInputRef}
                type="text"
                inputMode="numeric"
                maxLength={10}
                value={pnrInput}
                onChange={(e) => setPnrInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="e.g. 2418903456"
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 font-mono text-base tracking-wider text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/35 focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={pnrLoading}
                className="min-h-[48px] px-6 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                {pnrLoading ? 'Checking...' : 'Check PNR'}
              </button>
            </div>
            {pnrError && <p className="text-xs text-red-700 dark:text-red-400">{pnrError}</p>}
            <p className="text-xs text-slate-500 dark:text-slate-400">
              PNR checks query the real backend railway API only — no simulated passenger statuses are ever generated.
            </p>
          </form>

          {pnrResult && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
              {!pnrResult.verifiedLive ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    No live PNR record returned for <span className="font-mono">{pnrResult.pnr}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {pnrResult.message}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-mono text-xs text-blue-700 dark:text-blue-400 font-semibold">
                        PNR {pnrResult.pnr}
                      </div>
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {pnrResult.trainNumber} · {pnrResult.trainName}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {getFullStationName(pnrResult.fromCode, pnrResult.fromName)} →{' '}
                        {getFullStationName(pnrResult.toCode, pnrResult.toName)}
                        {pnrResult.journeyDate ? ` · ${pnrResult.journeyDate}` : ''}
                        {pnrResult.travelClass ? ` · Class ${pnrResult.travelClass}` : ''}
                      </p>
                    </div>
                    {pnrResult.chartStatus && (
                      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        {pnrResult.chartStatus}
                      </span>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-left">
                          <th className="pb-2 font-medium">Passenger</th>
                          <th className="pb-2 font-medium">Booking Status</th>
                          <th className="pb-2 font-medium">Current Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {pnrResult.passengers.map((p) => (
                          <tr key={p.number}>
                            <td className="py-2.5 font-mono text-xs">Pax {p.number}</td>
                            <td className="py-2.5 font-mono text-xs">{p.bookingStatus}</td>
                            <td className="py-2.5 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {p.currentStatus}
                              {p.coach ? ` (${p.coach}${p.berth ? `/${p.berth}` : ''})` : ''}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
