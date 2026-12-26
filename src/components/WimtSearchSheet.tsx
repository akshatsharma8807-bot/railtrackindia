import { useMemo, useState } from 'react';
import { Search, ArrowRightLeft, Calendar, History, ChevronRight, X, TrainFront } from 'lucide-react';
import { STATIONS } from '../data/railData';
import { FLAGSHIP_LIST, getAllSearchableTrains } from '../data/wimtCatalog';
import { formatDelayBadge, getTodayIstIso } from '../utils/wimtSimulation';
import type { TrainSchedule } from '../types/rail';

interface WimtSearchSheetProps {
  journeyDateIso: string;
  onChangeJourneyDate: (iso: string) => void;
  recentNumbers: string[];
  onSelectTrain: (train: TrainSchedule) => void;
  onClose?: () => void;
}

export function WimtSearchSheet({
  journeyDateIso,
  onChangeJourneyDate,
  recentNumbers,
  onSelectTrain,
  onClose,
}: WimtSearchSheetProps) {
  const [mode, setMode] = useState<'spot' | 'between'>('spot');
  const [query, setQuery] = useState('');
  const [fromCode, setFromCode] = useState('NDLS');
  const [toCode, setToCode] = useState('MMCT');

  const allTrains = useMemo(() => getAllSearchableTrains(), []);

  const searchHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return allTrains
      .filter(
        (t) =>
          t.trainNumber.includes(q) ||
          t.trainName.toLowerCase().includes(q) ||
          t.fromCode.toLowerCase().includes(q) ||
          t.toCode.toLowerCase().includes(q) ||
          t.fromName.toLowerCase().includes(q) ||
          t.toName.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [allTrains, query]);

  const betweenHits = useMemo(() => {
    const f = fromCode.trim().toUpperCase();
    const t = toCode.trim().toUpperCase();
    if (!f || !t || f === t) return [];
    return allTrains
      .filter((train) => {
        const fi = train.stops.findIndex((s) => s.stationCode.toUpperCase() === f);
        const ti = train.stops.findIndex((s) => s.stationCode.toUpperCase() === t);
        if (fi >= 0 && ti >= 0 && fi < ti) return true;
        return train.fromCode.toUpperCase() === f && train.toCode.toUpperCase() === t;
      })
      .slice(0, 12);
  }, [allTrains, fromCode, toCode]);

  const recentTrains = useMemo(
    () =>
      recentNumbers
        .map((num) => allTrains.find((t) => t.trainNumber === num))
        .filter((t): t is TrainSchedule => Boolean(t))
        .slice(0, 6),
    [recentNumbers, allTrains]
  );

  const yesterdayIso = getTodayIstIso(-1);
  const todayIso = getTodayIstIso(0);
  const tomorrowIso = getTodayIstIso(1);

  return (
    <div className="space-y-4">
      <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('spot')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'spot'
                  ? 'bg-[#1E40AF] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Spot Train
            </button>
            <button
              type="button"
              onClick={() => setMode('between')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'between'
                  ? 'bg-[#1E40AF] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              From → To Station
            </button>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Journey Start Date Picker */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#1E40AF] dark:text-blue-400" />
            Journey start date (IST)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                [yesterdayIso, 'Yesterday'],
                [todayIso, 'Today'],
                [tomorrowIso, 'Tomorrow'],
              ] as const
            ).map(([iso, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => onChangeJourneyDate(iso)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                  journeyDateIso === iso
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-[#1D4ED8] text-[#1E40AF] dark:text-blue-300'
                    : 'bg-white dark:bg-[#0B111A] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400'
                }`}
              >
                {label}
              </button>
            ))}
            <input
              type="date"
              value={journeyDateIso}
              onChange={(e) => onChangeJourneyDate(e.target.value || todayIso)}
              aria-label="Pick journey date"
              className="min-h-[36px] px-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200"
            />
          </div>
        </div>

        {mode === 'spot' ? (
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Train number (12951, 22436), name, or station code..."
                className="w-full min-h-[46px] pl-10 pr-9 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/35 focus:border-[#1D4ED8]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear train search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {searchHits.length > 0 && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {searchHits.map((tr) => (
                  <button
                    key={tr.trainNumber}
                    type="button"
                    onClick={() => onSelectTrain(tr)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-blue-50/50 dark:hover:bg-blue-950/30 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#1E40AF] dark:text-blue-400">
                          {tr.trainNumber}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {tr.trainName}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr.fromCode} → {tr.toCode} · {tr.type}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2 items-center">
              <select
                value={fromCode}
                onChange={(e) => setFromCode(e.target.value)}
                aria-label="From station"
                className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                {STATIONS.slice(0, 80).map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  const prev = fromCode;
                  setFromCode(toCode);
                  setToCode(prev);
                }}
                aria-label="Swap stations"
                className="min-h-[40px] min-w-[40px] mx-auto rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 dark:hover:bg-blue-950/60 text-[#1E40AF] dark:text-blue-400 flex items-center justify-center transition-colors"
              >
                <ArrowRightLeft className="w-4 h-4" />
              </button>

              <select
                value={toCode}
                onChange={(e) => setToCode(e.target.value)}
                aria-label="To station"
                className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                {STATIONS.slice(0, 80).map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>

            {betweenHits.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                No direct trains found between {fromCode} and {toCode} in the loaded catalog. Try NDLS → BPL, MMCT → NDLS, or NDLS → BSB.
              </p>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {betweenHits.map((tr) => (
                  <button
                    key={tr.trainNumber}
                    type="button"
                    onClick={() => onSelectTrain(tr)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-blue-50/50 dark:hover:bg-blue-950/30 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#1E40AF] dark:text-blue-400">
                          {tr.trainNumber}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {tr.trainName}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr.fromCode} → {tr.toCode} · {tr.type}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Popular Live Demo Trains */}
      <section className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
          Popular Express Trains
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {FLAGSHIP_LIST.map((fp) => {
            const badge = formatDelayBadge(fp.baseDelayMinutes);
            const toneClass =
              badge.tone === 'ontime'
                ? 'text-[#16A34A] dark:text-emerald-400'
                : badge.tone === 'minor'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-[#DC2626] dark:text-red-400';

            return (
              <button
                key={fp.trainNumber}
                type="button"
                onClick={() => {
                  const found = allTrains.find((t) => t.trainNumber === fp.trainNumber);
                  if (found) onSelectTrain(found);
                }}
                className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 hover:border-[#1D4ED8] rounded-xl p-3.5 flex items-center justify-between gap-3 text-left transition-colors shadow-sm"
              >
                <div className="min-w-0 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#1E40AF] dark:text-blue-400 flex items-center justify-center shrink-0">
                    <TrainFront className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-[#1E40AF] dark:text-blue-400">
                        {fp.trainNumber}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {fp.fromCode} → {fp.toCode}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                      {fp.trainName}
                    </div>
                  </div>
                </div>
                <span className={`text-[11px] font-bold shrink-0 ${toneClass}`}>{badge.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Searches (localStorage) */}
      {recentTrains.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1 inline-flex items-center gap-1.5">
            <History className="w-3.5 h-3.5" />
            Recent Searches
          </h3>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {recentTrains.map((tr) => (
              <button
                key={tr.trainNumber}
                type="button"
                onClick={() => onSelectTrain(tr)}
                className="shrink-0 px-3 py-2 rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 hover:border-[#1D4ED8] text-xs transition-colors flex items-center gap-2"
              >
                <span className="font-mono font-bold text-[#1E40AF] dark:text-blue-400">
                  {tr.trainNumber}
                </span>
                <span className="text-slate-700 dark:text-slate-200 font-medium truncate max-w-[140px]">
                  {tr.trainName}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
