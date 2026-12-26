import { useMemo, useState, useEffect, useRef } from 'react';
import { Search, X, MapPin, Loader2 } from 'lucide-react';
import { STATIONS } from '../data/railData';
import { searchStationsApi } from '../services/railApi';
import type { StationInfo } from '../types/rail';

interface StationPickerDialogProps {
  open: boolean;
  title: string;
  selectedCode?: string;
  excludeCode?: string;
  onSelect: (station: StationInfo) => void;
  onClose: () => void;
}

export function StationPickerDialog({
  open,
  title,
  selectedCode,
  excludeCode,
  onSelect,
  onClose,
}: StationPickerDialogProps) {
  const [query, setQuery] = useState('');
  const [apiStations, setApiStations] = useState<StationInfo[]>([]);
  const [searchingApi, setSearchingApi] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setApiStations([]);
      const t = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setApiStations([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingApi(true);
      try {
        const res = await searchStationsApi(q);
        if (res.fromApi) {
          setApiStations(
            res.results.map((r) => ({
              code: r.code,
              name: r.name,
              city: r.city || r.name,
              state: r.state || 'India',
              zone: r.zone || 'IR',
              lat: 21.1458,
              lng: 79.0882,
            }))
          );
        } else {
          setApiStations([]);
        }
      } catch {
        setApiStations([]);
      } finally {
        setSearchingApi(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const exclude = excludeCode?.toUpperCase();
    const local = STATIONS.filter((st) => {
      if (exclude && st.code === exclude) return false;
      if (!q) return true;
      const haystack = `${st.code} ${st.name} ${st.city} ${st.state} ${st.zone}`.toLowerCase();
      return q.split(/\s+/).every((tok) => haystack.includes(tok));
    });

    const seen = new Set(local.map((s) => s.code));
    const extras = apiStations.filter((st) => {
      if (exclude && st.code === exclude) return false;
      if (seen.has(st.code)) return false;
      seen.add(st.code);
      return true;
    });

    return [...local, ...extras];
  }, [query, excludeCode, apiStations]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full sm:max-w-lg max-h-[85vh] bg-white dark:bg-[#121A26] rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 mb-1" />

        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close station picker"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search full station name, city, state, or code..."
              className="w-full min-h-[48px] pl-10 pr-10 rounded-xl bg-slate-100 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/40 focus:border-blue-600"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear station search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Showing {filtered.length} stations (full names)</span>
            {searchingApi && (
              <span className="inline-flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                Searching all India...
              </span>
            )}
          </div>
        </div>

        <div className="overflow-y-auto flex-1 divide-y divide-slate-100 dark:divide-slate-800/80">
          {filtered.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <MapPin className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No matching station found
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Try a full name like New Delhi, Mumbai Central, Howrah, or Chennai.
              </p>
            </div>
          ) : (
            filtered.map((st) => {
              const isSelected = st.code === selectedCode?.toUpperCase();
              return (
                <button
                  key={st.code}
                  type="button"
                  onClick={() => {
                    onSelect(st);
                    onClose();
                  }}
                  className={`w-full min-h-[60px] px-5 py-3 flex items-center justify-between gap-4 text-left transition-colors ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {st.name}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      <span className="font-mono font-medium text-blue-700 dark:text-blue-400">
                        {st.code}
                      </span>
                      {' · '}
                      {st.city}
                      {st.state && st.state !== 'India' ? `, ${st.state}` : ''}
                      {st.zone && st.zone !== 'IR' ? ` · ${st.zone} Zone` : ''}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
