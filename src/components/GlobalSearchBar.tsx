import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, TrainFront, Building2, Ticket, ChevronRight, Loader2 } from 'lucide-react';
import { STATIONS } from '../data/railData';
import { getAllSearchableTrains } from '../data/wimtCatalog';
import { lookupPnrApi } from '../services/railApi';
import {
  fetchCatalogTrainSchedule,
  searchCatalogStations,
  searchCatalogTrains,
  summaryToMinimalSchedule,
  type CatalogStation,
  type CatalogTrainSummary,
} from '../services/catalogApi';
import { FLAGSHIP_WIMT_TRAINS } from '../data/wimtCatalog';
import type { PnrResult, TrainSchedule } from '../types/rail';

interface GlobalSearchBarProps {
  onSelectTrain: (train: TrainSchedule) => void;
  onSelectStation: (stationCode: string) => void;
}

export function GlobalSearchBar({ onSelectTrain, onSelectStation }: GlobalSearchBarProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [pnrLoading, setPnrLoading] = useState(false);
  const [pnrResult, setPnrResult] = useState<PnrResult | null>(null);
  const [pnrError, setPnrError] = useState<string | null>(null);
  const [remoteTrains, setRemoteTrains] = useState<CatalogTrainSummary[]>([]);
  const [remoteStations, setRemoteStations] = useState<CatalogStation[]>([]);
  const [searchingCatalog, setSearchingCatalog] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const allTrains = useMemo(() => getAllSearchableTrains(), []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const digitsOnly = query.replace(/\D/g, '');
  const isPnrQuery = /^\d{10}$/.test(digitsOnly) && query.trim() === digitsOnly;

  useEffect(() => {
    const q = query.trim();
    if (!q || isPnrQuery || q.length < 2) {
      setRemoteTrains([]);
      setRemoteStations([]);
      setSearchingCatalog(false);
      return;
    }
    const controller = new AbortController();
    setSearchingCatalog(true);
    const timer = setTimeout(() => {
      Promise.all([
        searchCatalogTrains(q, { limit: 8, signal: controller.signal }).catch(() => ({
          total: 0,
          catalogTotal: 0,
          results: [],
        })),
        searchCatalogStations(q, 6, controller.signal).catch(() => []),
      ])
        .then(([trRes, stRes]) => {
          if (controller.signal.aborted) return;
          setRemoteTrains(trRes.results);
          setRemoteStations(stRes);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearchingCatalog(false);
        });
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isPnrQuery]);

  const matchedTrains = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || isPnrQuery) return [];
    const seen = new Set<string>();
    const combined: Array<TrainSchedule & { stopCount?: number }> = [];
    // Prioritize verified flagship & curated trains first
    for (const t of allTrains) {
      if (
        t.trainNumber.includes(q) ||
        t.trainName.toLowerCase().includes(q) ||
        t.fromCode.toLowerCase().includes(q) ||
        t.toCode.toLowerCase().includes(q)
      ) {
        if (!seen.has(t.trainNumber)) {
          seen.add(t.trainNumber);
          combined.push({ ...t, stopCount: t.stops.length });
        }
      }
      if (combined.length >= 4) break;
    }
    // Append matches from the full 13,780-train server catalog
    for (const r of remoteTrains) {
      if (!seen.has(r.trainNumber)) {
        seen.add(r.trainNumber);
        combined.push({ ...summaryToMinimalSchedule(r), stopCount: r.stopCount });
      }
      if (combined.length >= 10) break;
    }
    return combined;
  }, [allTrains, remoteTrains, query, isPnrQuery]);

  const matchedStations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || isPnrQuery) return [];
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
      if (combined.length >= 3) break;
    }
    for (const s of remoteStations) {
      if (!seen.has(s.code)) {
        seen.add(s.code);
        combined.push(s);
      }
      if (combined.length >= 6) break;
    }
    return combined;
  }, [query, isPnrQuery, remoteStations]);

  const handleChooseTrain = async (tr: TrainSchedule) => {
    setOpen(false);
    setQuery('');
    if (FLAGSHIP_WIMT_TRAINS[tr.trainNumber] || tr.stops.length > 2) {
      onSelectTrain(tr);
      return;
    }
    const full = await fetchCatalogTrainSchedule(tr.trainNumber);
    onSelectTrain(full ?? tr);
  };

  const handleCheckPnr = async (pnr: string) => {
    setPnrLoading(true);
    setPnrError(null);
    setPnrResult(null);
    try {
      const data = await lookupPnrApi(pnr);
      setPnrResult(data);
    } catch {
      setPnrError('Live PNR lookup requires an active railway API key on the server.');
    } finally {
      setPnrLoading(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-[600px]">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 dark:text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setPnrResult(null);
            setPnrError(null);
          }}
          placeholder="Search trains, stations or PNR..."
          aria-label="Global search for trains, stations or PNR"
          className="w-full h-[44px] pl-11 pr-10 rounded-2xl bg-white/88 dark:bg-[#0D1930]/88 backdrop-blur-md border border-white/90 dark:border-blue-400/20 shadow-[0_6px_22px_rgba(15,45,105,0.08)] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/35 focus:border-blue-400 transition-all"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setPnrResult(null);
              setPnrError(null);
            }}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && query.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 rt-glass rounded-2xl overflow-hidden max-h-[420px] overflow-y-auto rail-enter">
          {isPnrQuery && (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Ticket className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>PNR {digitsOnly}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCheckPnr(digitsOnly)}
                  disabled={pnrLoading}
                  className="rt-cta text-white text-xs font-semibold px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 disabled:opacity-70"
                >
                  {pnrLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Check Status
                </button>
              </div>
              {pnrError && (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-xl px-3 py-2">
                  {pnrError}
                </p>
              )}
              {pnrResult && (
                <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/40 px-3.5 py-3 text-xs space-y-1">
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    {pnrResult.trainNumber} · {pnrResult.trainName}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    {pnrResult.fromCode} → {pnrResult.toCode} · {pnrResult.journeyDate}
                  </div>
                  {pnrResult.message && (
                    <div className="text-slate-500 dark:text-slate-400 pt-1">{pnrResult.message}</div>
                  )}
                </div>
              )}
            </div>
          )}

          {matchedTrains.length > 0 && (
            <div className="py-1.5">
              <div className="px-4 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Trains
              </div>
              {matchedTrains.map((tr) => (
                <button
                  key={tr.trainNumber}
                  type="button"
                  onClick={() => void handleChooseTrain(tr)}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-blue-50/80 dark:hover:bg-blue-950/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <TrainFront className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                          {tr.trainNumber}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {tr.trainName}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {tr.fromCode} → {tr.toCode} · {tr.type}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {matchedStations.length > 0 && (
            <div className="py-1.5 border-t border-slate-100 dark:border-slate-800/80">
              <div className="px-4 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Stations
              </div>
              {matchedStations.map((st) => (
                <button
                  key={st.code}
                  type="button"
                  onClick={() => {
                    onSelectStation(st.code);
                    setOpen(false);
                    setQuery('');
                  }}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-blue-50/80 dark:hover:bg-blue-950/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {st.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {st.city}, {st.state}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 shrink-0">
                    {st.code}
                  </span>
                </button>
              ))}
            </div>
          )}

          {!isPnrQuery && searchingCatalog && matchedTrains.length === 0 && matchedStations.length === 0 && (
            <div className="px-4 py-5 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
              Searching 13,780 trains &amp; 9,609 stations...
            </div>
          )}

          {!isPnrQuery && !searchingCatalog && matchedTrains.length === 0 && matchedStations.length === 0 && (
            <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching trains or stations found for &ldquo;{query}&rdquo;. Try 12951, 22436, NDLS, or a 10-digit PNR.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
