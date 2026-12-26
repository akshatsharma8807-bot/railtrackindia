import { useMemo, useRef, useState } from 'react';
import {
  Search,
  Star,
  MapPin,
  ChevronRight,
  ChevronLeft,
  TrainFront,
  LocateFixed,
  X,
  Building2,
  ArrowRight,
  Clock,
  Copy,
  Check,
  LayoutGrid,
  SlidersHorizontal,
  ArrowLeftRight,
  Compass,
  Navigation,
} from 'lucide-react';
import {
  STATIONS,
  STATION_MAP,
  LOCAL_TRAINS,
  findTrainsBetweenStations,
  getFullStationName,
} from '../data/railData';
import type { GeoFix, LiveTrainStatus, RouteStop, StationInfo, TrainSchedule } from '../types/rail';
import { formatDelayLabel, formatDurationMinutes, formatIstClock, haversineKm } from '../utils/ist';

const FAV_STATIONS_KEY = 'railtrack_fav_stations_v1';

interface TrainStationsViewProps {
  selectedTrain: TrainSchedule;
  liveStatus: LiveTrainStatus | null;
  userFix: GeoFix | null;
  locating: boolean;
  nowMs: number;
  onOpenStationBoard: (stationCode: string) => void;
  onSelectTrain: (train: TrainSchedule) => void;
  onOpenLiveTrain: () => void;
  onRequestLocate: () => void;
}

type SortMode = 'trains' | 'name' | 'code' | 'state' | 'nearest';
type RouteViewMode = 'strip' | 'grid';

function loadFavStations(): string[] {
  try {
    const raw = localStorage.getItem(FAV_STATIONS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : ['NDLS'];
  } catch {
    return ['NDLS'];
  }
}

export function TrainStationsView({
  selectedTrain,
  liveStatus,
  userFix,
  locating,
  nowMs,
  onOpenStationBoard,
  onSelectTrain,
  onOpenLiveTrain,
  onRequestLocate,
}: TrainStationsViewProps) {
  const [query, setQuery] = useState('');
  const [selectedState, setSelectedState] = useState<string>('ALL');
  const [selectedZone, setSelectedZone] = useState<string>('ALL');
  const [favOnly, setFavOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>('trains');
  const [favStations, setFavStations] = useState<string[]>(() => loadFavStations());

  // Route strip interactive states
  const [routeViewMode, setRouteViewMode] = useState<RouteViewMode>('strip');
  const [focusedStopCode, setFocusedStopCode] = useState<string | null>(null);
  const [trainPickerOpen, setTrainPickerOpen] = useState(false);
  const [trainQuery, setTrainQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [compareFrom, setCompareFrom] = useState<string | null>(null);
  const [compareTo, setCompareTo] = useState<string | null>(null);

  const stripRef = useRef<HTMLDivElement>(null);
  const directoryRef = useRef<HTMLElement>(null);

  const toggleFav = (code: string) => {
    setFavStations((prev) => {
      const next = prev.includes(code)
        ? prev.filter((c) => c !== code)
        : [code, ...prev].slice(0, 20);
      try {
        localStorage.setItem(FAV_STATIONS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 1500);
  };

  // Real train count & sample trains computed dynamically from LOCAL_TRAINS
  const stationMeta = useMemo(() => {
    const counts = new Map<string, number>();
    const originCounts = new Map<string, number>();
    const trainsByStation = new Map<string, TrainSchedule[]>();

    for (const train of LOCAL_TRAINS) {
      const seen = new Set<string>();
      const pushCode = (code: string, isOrigin = false) => {
        const c = code.toUpperCase();
        if (!c || seen.has(c)) return;
        seen.add(c);
        counts.set(c, (counts.get(c) ?? 0) + 1);
        if (isOrigin) originCounts.set(c, (originCounts.get(c) ?? 0) + 1);
        const list = trainsByStation.get(c);
        if (list) {
          if (list.length < 6) list.push(train);
        } else {
          trainsByStation.set(c, [train]);
        }
      };

      pushCode(train.fromCode, true);
      pushCode(train.toCode, false);
      for (const stop of train.stops) {
        pushCode(stop.stationCode, false);
      }
    }

    return { counts, originCounts, trainsByStation };
  }, []);

  const allStates = useMemo(() => {
    const set = new Set<string>();
    for (const st of STATIONS) {
      if (st.state) set.add(st.state);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, []);

  const allZones = useMemo(() => {
    const set = new Set<string>();
    for (const st of STATIONS) {
      if (st.zone) set.add(st.zone);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, []);

  const distanceMap = useMemo(() => {
    if (!userFix) return null;
    const map = new Map<string, number>();
    for (const st of STATIONS) {
      map.set(st.code, haversineKm(userFix.lat, userFix.lng, st.lat, st.lng));
    }
    return map;
  }, [userFix]);

  const filteredStations = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = STATIONS.filter((st) => {
      if (favOnly && !favStations.includes(st.code)) return false;
      if (selectedState !== 'ALL' && st.state !== selectedState) return false;
      if (selectedZone !== 'ALL' && st.zone !== selectedZone) return false;
      if (q) {
        const hay = `${st.code} ${st.name} ${st.city} ${st.state} ${st.zone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'nearest' && distanceMap) {
      sorted.sort((a, b) => (distanceMap.get(a.code) ?? 99999) - (distanceMap.get(b.code) ?? 99999));
    } else if (sortBy === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'code') {
      sorted.sort((a, b) => a.code.localeCompare(b.code));
    } else if (sortBy === 'state') {
      sorted.sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name));
    } else {
      sorted.sort((a, b) => {
        const ca = stationMeta.counts.get(a.code.toUpperCase()) ?? 0;
        const cb = stationMeta.counts.get(b.code.toUpperCase()) ?? 0;
        return cb - ca || a.name.localeCompare(b.name);
      });
    }
    return sorted;
  }, [query, favOnly, favStations, selectedState, selectedZone, sortBy, distanceMap, stationMeta.counts]);

  const isVerifiedLive = Boolean(liveStatus?.verifiedLive && liveStatus?.isLive);

  // Stops along currently selected train
  const routeStops: RouteStop[] = useMemo(() => {
    if (isVerifiedLive && liveStatus && liveStatus.stops.length >= 2) {
      return liveStatus.stops;
    }
    return selectedTrain.stops;
  }, [isVerifiedLive, liveStatus, selectedTrain.stops]);

  const totalRouteKm = useMemo(() => {
    if (selectedTrain.totalDistanceKm > 0) return selectedTrain.totalDistanceKm;
    return routeStops.length > 0 ? routeStops[routeStops.length - 1].distanceKm : 0;
  }, [selectedTrain.totalDistanceKm, routeStops]);

  const currentLiveIndex = useMemo(() => {
    if (!isVerifiedLive) return -1;
    return routeStops.findIndex((s) => s.isCurrent);
  }, [isVerifiedLive, routeStops]);

  const activeStopCode = useMemo(() => {
    if (focusedStopCode && routeStops.some((s) => s.stationCode === focusedStopCode)) {
      return focusedStopCode;
    }
    if (currentLiveIndex >= 0) return routeStops[currentLiveIndex].stationCode;
    return routeStops[0]?.stationCode ?? null;
  }, [focusedStopCode, routeStops, currentLiveIndex]);

  const activeStopIndex = useMemo(
    () => routeStops.findIndex((s) => s.stationCode === activeStopCode),
    [routeStops, activeStopCode]
  );

  const activeStop = activeStopIndex >= 0 ? routeStops[activeStopIndex] : null;
  const activeStationInfo = activeStop ? STATION_MAP[activeStop.stationCode.toUpperCase()] : undefined;

  const activeStopTrains = useMemo(() => {
    if (!activeStop) return [];
    const list = stationMeta.trainsByStation.get(activeStop.stationCode.toUpperCase()) ?? [];
    return list.filter((t) => t.trainNumber !== selectedTrain.trainNumber).slice(0, 4);
  }, [activeStop, stationMeta.trainsByStation, selectedTrain.trainNumber]);

  const trainPickerResults = useMemo(() => {
    const q = trainQuery.trim().toLowerCase();
    if (!q) return LOCAL_TRAINS.slice(0, 10);
    return LOCAL_TRAINS.filter(
      (t) =>
        t.trainNumber.includes(q) ||
        t.trainName.toLowerCase().includes(q) ||
        t.fromCode.toLowerCase().includes(q) ||
        t.toCode.toLowerCase().includes(q) ||
        t.type.toLowerCase().includes(q)
    ).slice(0, 12);
  }, [trainQuery]);

  const directCompareTrains = useMemo(() => {
    if (!compareFrom || !compareTo || compareFrom === compareTo) return [];
    return findTrainsBetweenStations(compareFrom, compareTo).slice(0, 6);
  }, [compareFrom, compareTo]);

  const activeFiltersCount =
    (selectedState !== 'ALL' ? 1 : 0) +
    (selectedZone !== 'ALL' ? 1 : 0) +
    (favOnly ? 1 : 0) +
    (query.trim() ? 1 : 0);

  const resetFilters = () => {
    setQuery('');
    setSelectedState('ALL');
    setSelectedZone('ALL');
    setFavOnly(false);
  };

  const scrollStrip = (dir: -1 | 1) => {
    stripRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  const selectStopWithScroll = (index: number) => {
    const target = routeStops[index];
    if (!target) return;
    setFocusedStopCode(target.stationCode);
    const el = document.getElementById(`route-stop-card-${target.stationCode}`);
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };

  const assignCompareStation = (code: string) => {
    if (!compareFrom || (compareFrom && compareTo)) {
      setCompareFrom(code);
      setCompareTo(null);
    } else if (code !== compareFrom) {
      setCompareTo(code);
    }
  };

  const activeStopPct =
    activeStop && totalRouteKm > 0
      ? Math.min(100, Math.max(0, Math.round((activeStop.distanceKm / totalRouteKm) * 100)))
      : 0;

  return (
    <div className="space-y-5 rail-enter">
      {/* Interactive Hero Header */}
      <div className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-medium text-blue-700 dark:text-blue-400">
              <Compass className="w-3.5 h-3.5" />
              <span>Indian Railways Directory</span>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {formatIstClock(nowMs)} IST
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 mt-0.5">
              Indian Railway Stations
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Click any stop along a train route to inspect timings, compare connections, or jump straight to its Station Board.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onRequestLocate();
                setSortBy('nearest');
              }}
              disabled={locating}
              className="min-h-[42px] px-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 hover:border-blue-500 hover:bg-blue-100/70 dark:hover:bg-blue-900/50 text-xs font-semibold text-blue-700 dark:text-blue-300 inline-flex items-center gap-2 transition-all active:scale-95 disabled:opacity-60"
            >
              <LocateFixed className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
              {locating ? 'Locating...' : userFix ? 'Sort: Nearest GPS' : 'Nearest to Me'}
            </button>
          </div>
        </div>

        {/* Interactive Stat Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              resetFilters();
              directoryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all inline-flex items-center gap-1.5 active:scale-95 ${
              activeFiltersCount === 0
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                : 'bg-slate-50 dark:bg-[#0B111A] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span className="font-mono tabular-nums">{STATIONS.length}</span> Stations
          </button>

          <button
            type="button"
            onClick={() => {
              setFavOnly((v) => !v);
              directoryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all inline-flex items-center gap-1.5 active:scale-95 ${
              favOnly
                ? 'bg-amber-500 border-amber-500 text-white'
                : 'bg-slate-50 dark:bg-[#0B111A] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-400'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${favOnly ? 'fill-current' : 'text-amber-500'}`} />
            <span className="font-mono tabular-nums">{favStations.length}</span> Favourites
          </button>

          <button
            type="button"
            onClick={() => setTrainPickerOpen((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all inline-flex items-center gap-1.5 active:scale-95 ${
              trainPickerOpen
                ? 'bg-blue-700 border-blue-700 text-white'
                : 'bg-slate-50 dark:bg-[#0B111A] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500'
            }`}
          >
            <TrainFront className="w-3.5 h-3.5" />
            <span className="font-mono tabular-nums">{LOCAL_TRAINS.length}</span> Trains
          </button>

          <span className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-50 dark:bg-[#0B111A] border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-400 inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-mono tabular-nums">{allStates.length}</span> States ·{' '}
            <span className="font-mono tabular-nums">{allZones.length}</span> Zones
          </span>
        </div>
      </div>

      {/* Selected Train Interactive Route Explorer */}
      <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        {/* Section Header with Inline Train Switcher + View Mode Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTrainPickerOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 hover:border-blue-500 text-xs font-bold text-blue-700 dark:text-blue-300 transition-all active:scale-95"
              >
                <TrainFront className="w-3.5 h-3.5" />
                <span className="font-mono">{selectedTrain.trainNumber}</span>
                <span className="font-sans font-semibold truncate max-w-[180px] sm:max-w-[260px]">
                  {selectedTrain.trainName}
                </span>
                <SlidersHorizontal className="w-3 h-3 opacity-70" />
              </button>

              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {selectedTrain.type}
              </span>

              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                  isVerifiedLive
                    ? (liveStatus?.overallDelayMinutes ?? 0) > 15
                      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400'
                }`}
              >
                {isVerifiedLive ? formatDelayLabel(liveStatus?.overallDelayMinutes) : 'Scheduled IST'}
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                <strong className="text-slate-700 dark:text-slate-200">
                  {getFullStationName(selectedTrain.fromCode, selectedTrain.fromName)}
                </strong>{' '}
                →{' '}
                <strong className="text-slate-700 dark:text-slate-200">
                  {getFullStationName(selectedTrain.toCode, selectedTrain.toName)}
                </strong>
              </span>
              <span>·</span>
              <span className="font-mono tabular-nums">{routeStops.length} stops</span>
              {totalRouteKm > 0 && (
                <>
                  <span>·</span>
                  <span className="font-mono tabular-nums">{totalRouteKm} km</span>
                </>
              )}
              {selectedTrain.durationMinutes > 0 && (
                <>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    {formatDurationMinutes(selectedTrain.durationMinutes)}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Strip vs Grid Toggle */}
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setRouteViewMode('strip')}
                title="Horizontal Track Strip"
                className={`px-2 py-1.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                  routeViewMode === 'strip'
                    ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <ArrowLeftRight className="w-3 h-3" />
                Track
              </button>
              <button
                type="button"
                onClick={() => setRouteViewMode('grid')}
                title="Show All Stops Grid"
                className={`px-2 py-1.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                  routeViewMode === 'grid'
                    ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="w-3 h-3" />
                All
              </button>
            </div>

            {routeViewMode === 'strip' && routeStops.length > 3 && (
              <div className="hidden sm:flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollStrip(-1)}
                  aria-label="Scroll route left"
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B111A] hover:border-blue-500 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollStrip(1)}
                  aria-label="Scroll route right"
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B111A] hover:border-blue-500 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onOpenLiveTrain}
              className="min-h-[34px] px-3 rounded-lg bg-blue-700 hover:bg-blue-800 active:scale-95 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all"
            >
              Live Timeline
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Inline Train Switcher Drawer */}
        {trainPickerOpen && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-blue-200 dark:border-blue-900/70 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={trainQuery}
                  onChange={(e) => setTrainQuery(e.target.value)}
                  placeholder="Switch train by number, name, type, or station code..."
                  className="w-full min-h-[38px] pl-9 pr-8 rounded-lg bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/35"
                />
                {trainQuery && (
                  <button
                    type="button"
                    onClick={() => setTrainQuery('')}
                    aria-label="Clear train search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setTrainPickerOpen(false)}
                className="min-h-[38px] px-3 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
              >
                Close
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {trainPickerResults.map((tr) => {
                const isActive = tr.trainNumber === selectedTrain.trainNumber;
                return (
                  <button
                    key={tr.trainNumber}
                    type="button"
                    onClick={() => {
                      onSelectTrain(tr);
                      setFocusedStopCode(null);
                      setTrainPickerOpen(false);
                      setTrainQuery('');
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs border transition-all inline-flex items-center gap-1.5 active:scale-95 ${
                      isActive
                        ? 'bg-blue-700 border-blue-700 text-white font-semibold'
                        : 'bg-white dark:bg-[#121A26] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500'
                    }`}
                  >
                    <span className="font-mono font-bold">{tr.trainNumber}</span>
                    <span className="truncate max-w-[160px]">{tr.trainName}</span>
                    <span className={`font-mono text-[10px] ${isActive ? 'text-blue-200' : 'text-slate-400'}`}>
                      {tr.fromCode}→{tr.toCode}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Interactive Track Strip or Grid */}
        {routeStops.length > 0 && (
          <div
            ref={stripRef}
            className={
              routeViewMode === 'strip'
                ? 'flex items-stretch gap-2.5 overflow-x-auto pb-2 pt-1 snap-x snap-mandatory scroll-smooth'
                : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5'
            }
          >
            {routeStops.map((stop, idx) => {
              const isCurrent = isVerifiedLive && Boolean(stop.isCurrent);
              const isSelected = activeStopCode === stop.stationCode;
              const isPassed = isVerifiedLive && currentLiveIndex > idx;
              const isOrigin = idx === 0;
              const isDest = idx === routeStops.length - 1;
              const pct =
                totalRouteKm > 0
                  ? Math.min(100, Math.max(0, Math.round((stop.distanceKm / totalRouteKm) * 100)))
                  : routeStops.length > 1
                    ? Math.round((idx / (routeStops.length - 1)) * 100)
                    : 0;
              const starred = favStations.includes(stop.stationCode);

              return (
                <button
                  id={`route-stop-card-${stop.stationCode}`}
                  key={`${stop.stationCode}-${idx}`}
                  type="button"
                  onClick={() => setFocusedStopCode(stop.stationCode)}
                  onDoubleClick={() => onOpenStationBoard(stop.stationCode)}
                  title="Click to inspect · Double-click to open Station Board"
                  className={`group relative flex flex-col justify-between p-3 rounded-xl border text-left transition-all duration-150 cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                    routeViewMode === 'strip' ? 'shrink-0 w-[172px] snap-center' : 'w-full'
                  } ${
                    isCurrent
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-400 dark:border-emerald-700 ring-2 ring-emerald-500/20 shadow-sm'
                      : isSelected
                        ? 'bg-blue-50/90 dark:bg-blue-950/45 border-blue-500 dark:border-blue-500 ring-2 ring-blue-500/20 shadow-sm -translate-y-0.5'
                        : isPassed
                          ? 'bg-slate-50/80 dark:bg-[#0B111A]/80 border-emerald-200 dark:border-emerald-900/60 hover:border-blue-400 hover:-translate-y-0.5'
                          : 'bg-slate-50 dark:bg-[#0B111A] border-slate-200 dark:border-slate-800 hover:border-blue-400 hover:bg-white dark:hover:bg-[#162030] hover:-translate-y-0.5 hover:shadow-sm'
                  }`}
                >
                  {/* Top Row: Node Dot + Sequence + Code + Distance */}
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 transition-transform group-hover:scale-125 ${
                          isCurrent
                            ? 'bg-emerald-500 ring-4 ring-emerald-500/25'
                            : isSelected
                              ? 'bg-blue-600 ring-3 ring-blue-500/25'
                              : isPassed
                                ? 'bg-emerald-500'
                                : isOrigin || isDest
                                  ? 'bg-slate-800 dark:bg-slate-200'
                                  : 'bg-white dark:bg-[#121A26] border-2 border-blue-500/70'
                        }`}
                      />
                      <span
                        className={`font-mono text-xs font-bold tracking-tight ${
                          isCurrent
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : isSelected
                              ? 'text-blue-700 dark:text-blue-300'
                              : 'text-blue-700 dark:text-blue-400'
                        }`}
                      >
                        {stop.stationCode}
                      </span>
                      {starred && <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-500 shrink-0" />}
                    </div>

                    <span className="font-mono text-[10px] font-medium text-slate-400 tabular-nums shrink-0">
                      {stop.distanceKm} km
                    </span>
                  </div>

                  {/* Station Name + Sequence Badge */}
                  <div className="mt-1.5">
                    <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate leading-snug group-hover:text-blue-700 dark:group-hover:text-blue-300 transition-colors">
                      {getFullStationName(stop.stationCode, stop.stationName)}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400">
                      <span className="font-mono tabular-nums">#{idx + 1}</span>
                      <span>·</span>
                      <span className="font-mono">D{stop.day}</span>
                      {stop.haltMinutes > 0 && (
                        <>
                          <span>·</span>
                          <span>{stop.haltMinutes}m halt</span>
                        </>
                      )}
                      {isOrigin && <span className="ml-auto font-semibold text-slate-600 dark:text-slate-300">Start</span>}
                      {isDest && <span className="ml-auto font-semibold text-slate-600 dark:text-slate-300">End</span>}
                    </div>
                  </div>

                  {/* Arrival / Departure + Progress Micro-Bar */}
                  <div className="mt-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5 text-slate-400" />
                        {stop.scheduledArrival !== 'Source' && stop.scheduledArrival !== '—'
                          ? stop.scheduledArrival
                          : stop.scheduledDeparture}
                      </span>
                      {isCurrent ? (
                        <span className="text-[10px] font-sans font-bold text-emerald-700 dark:text-emerald-400">
                          Live
                        </span>
                      ) : stop.platform && isVerifiedLive ? (
                        <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-400">
                          PF {stop.platform}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">{pct}%</span>
                      )}
                    </div>

                    <div className="w-full h-1 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isCurrent || isPassed
                            ? 'bg-emerald-500'
                            : isSelected
                              ? 'bg-blue-600'
                              : 'bg-blue-400/70'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Interactive Focused Stop Inspector Panel */}
        {activeStop && (
          <div className="rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-800 p-4 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-blue-700 text-white">
                    {activeStop.stationCode}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {getFullStationName(activeStop.stationCode, activeStop.stationName)}
                  </h3>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Stop {activeStopIndex + 1} of {routeStops.length}
                  </span>
                  {isVerifiedLive && activeStop.isCurrent && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                      Current Verified Stop
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                  {activeStationInfo && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-blue-600" />
                      {activeStationInfo.city}, {activeStationInfo.state} · Zone {activeStationInfo.zone}
                    </span>
                  )}
                  <span className="font-mono tabular-nums">
                    Day {activeStop.day} · {activeStop.distanceKm} km ({activeStopPct}%)
                  </span>
                  <span className="font-mono tabular-nums">
                    Arr: <strong className="text-slate-800 dark:text-slate-200">{activeStop.scheduledArrival}</strong> · Dep:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">{activeStop.scheduledDeparture}</strong>
                  </span>
                  {activeStop.haltMinutes > 0 && (
                    <span className="font-mono tabular-nums">Halt: {activeStop.haltMinutes} min</span>
                  )}
                  {isVerifiedLive && activeStop.platform && (
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                      PF {activeStop.platform}
                    </span>
                  )}
                </div>
              </div>

              {/* Prev / Next Stop Controls */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={activeStopIndex <= 0}
                  onClick={() => selectStopWithScroll(activeStopIndex - 1)}
                  className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 inline-flex items-center gap-1 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={activeStopIndex >= routeStops.length - 1}
                  onClick={() => selectStopWithScroll(activeStopIndex + 1)}
                  className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 inline-flex items-center gap-1 transition-colors"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenStationBoard(activeStop.stationCode)}
                className="min-h-[36px] px-3.5 rounded-lg bg-blue-700 hover:bg-blue-800 active:scale-95 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all"
              >
                Open Station Board
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => toggleFav(activeStop.stationCode)}
                className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 ${
                  favStations.includes(activeStop.stationCode)
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                    : 'bg-white dark:bg-[#121A26] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    favStations.includes(activeStop.stationCode) ? 'fill-current text-amber-500' : ''
                  }`}
                />
                {favStations.includes(activeStop.stationCode) ? 'Favourited' : 'Favourite'}
              </button>

              <button
                type="button"
                onClick={() => handleCopyCode(activeStop.stationCode)}
                className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-all active:scale-95"
              >
                {copiedCode === activeStop.stationCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Code
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => assignCompareStation(activeStop.stationCode)}
                className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-all active:scale-95"
              >
                <Navigation className="w-3.5 h-3.5 text-blue-600" />
                {!compareFrom
                  ? 'Pick as From'
                  : compareTo
                    ? 'New Route Check'
                    : `Check ${compareFrom} → ${activeStop.stationCode}`}
              </button>
            </div>

            {/* Other Trains Passing Through This Stop */}
            {activeStopTrains.length > 0 && (
              <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Other trains via {activeStop.stationCode}:
                </span>
                {activeStopTrains.map((tr) => (
                  <button
                    key={tr.trainNumber}
                    type="button"
                    onClick={() => {
                      onSelectTrain(tr);
                      setFocusedStopCode(activeStop.stationCode);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-[11px] text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 transition-all active:scale-95"
                  >
                    <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                      {tr.trainNumber}
                    </span>
                    <span className="truncate max-w-[140px]">{tr.trainName}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Quick Route Connection Checker Banner */}
        {(compareFrom || compareTo) && (
          <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/70 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-blue-900 dark:text-blue-200">
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Direct Trains Check:</span>
                <span className="font-mono px-2 py-0.5 rounded bg-white dark:bg-[#121A26] border border-blue-200 dark:border-blue-800">
                  {compareFrom ?? '—'}
                </span>
                <span>→</span>
                <span className="font-mono px-2 py-0.5 rounded bg-white dark:bg-[#121A26] border border-blue-200 dark:border-blue-800">
                  {compareTo ?? 'Pick destination stop or station'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCompareFrom(null);
                  setCompareTo(null);
                }}
                className="text-xs font-semibold text-blue-700 dark:text-blue-300 hover:underline"
              >
                Clear
              </button>
            </div>

            {compareFrom && compareTo && (
              directCompareTrains.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {directCompareTrains.map((tr) => (
                    <button
                      key={tr.trainNumber}
                      type="button"
                      onClick={() => {
                        onSelectTrain(tr);
                        setFocusedStopCode(compareFrom);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121A26] border border-blue-200 dark:border-blue-800 hover:border-blue-500 text-xs text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-all active:scale-95"
                    >
                      <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {tr.trainNumber}
                      </span>
                      <span>{tr.trainName}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  No direct trains found in the local schedule between {compareFrom} and {compareTo}.
                </p>
              )
            )}
          </div>
        )}
      </section>

      {/* Search & Filters */}
      <section
        ref={directoryRef}
        className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_auto_auto] gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search station name, code (NDLS, MMCT, HWH), city, or state..."
              className="w-full min-h-[42px] pl-10 pr-9 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/35 focus:border-blue-600"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear station search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={selectedState}
            onChange={(e) => setSelectedState(e.target.value)}
            aria-label="Filter by state"
            className="min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">All States ({allStates.length})</option>
            {allStates.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={selectedZone}
            onChange={(e) => setSelectedZone(e.target.value)}
            aria-label="Filter by railway zone"
            className="min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">All Zones ({allZones.length})</option>
            {allZones.map((zone) => (
              <option key={zone} value={zone}>
                Zone: {zone}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
            aria-label="Sort stations"
            className="min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            <option value="trains">Sort: Most Trains</option>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="code">Sort: Code (A–Z)</option>
            <option value="state">Sort: State</option>
            {userFix && <option value="nearest">Sort: Nearest GPS</option>}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFavOnly((v) => !v)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                favOnly
                  ? 'bg-amber-500 border-amber-500 text-white'
                  : 'bg-white dark:bg-[#0B111A] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-400'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${favOnly ? 'fill-current' : 'text-amber-500'}`} />
              Favourites ({favStations.length})
            </button>

            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[34px] px-3 rounded-lg text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
              >
                Reset filters ({activeFiltersCount})
              </button>
            )}
          </div>

          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Showing {filteredStations.length} of {STATIONS.length} stations
          </span>
        </div>
      </section>

      {/* Stations Grid */}
      {filteredStations.length === 0 ? (
        <div className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl py-12 px-6 text-center">
          <Building2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2.5" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            No railway stations match your filters
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Try clearing your search text or choosing All States and All Zones.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 min-h-[38px] px-4 rounded-xl bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 transition-colors"
          >
            Show All {STATIONS.length} Stations
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredStations.map((st: StationInfo) => {
            const count = stationMeta.counts.get(st.code.toUpperCase()) ?? 0;
            const originCount = stationMeta.originCounts.get(st.code.toUpperCase()) ?? 0;
            const sampleTrains = (stationMeta.trainsByStation.get(st.code.toUpperCase()) ?? []).slice(0, 2);
            const starred = favStations.includes(st.code);
            const distKm = distanceMap?.get(st.code);
            const isComparePick = compareFrom === st.code || compareTo === st.code;

            return (
              <article
                key={st.code}
                className={`group bg-white dark:bg-[#121A26] border rounded-2xl p-4 flex flex-col justify-between gap-3 transition-all hover:-translate-y-0.5 hover:shadow-sm ${
                  isComparePick
                    ? 'border-blue-500 ring-2 ring-blue-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-blue-500'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenStationBoard(st.code)}
                        className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors shrink-0"
                      >
                        {st.code}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedZone(selectedZone === st.zone ? 'ALL' : st.zone)}
                        title={`Filter by ${st.zone} zone`}
                        className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
                      >
                        {st.zone}
                      </button>
                      {distKm !== undefined && (
                        <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 ml-auto tabular-nums">
                          {distKm.toFixed(1)} km away
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenStationBoard(st.code)}
                      className="text-left block w-full"
                    >
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-1.5 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors leading-snug">
                        {st.name}
                      </h2>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedState(selectedState === st.state ? 'ALL' : st.state)}
                      title={`Filter by ${st.state}`}
                      className="text-xs text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 mt-0.5 inline-flex items-center gap-1 transition-colors"
                    >
                      <MapPin className="w-3 h-3 shrink-0" />
                      {st.city}, {st.state}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleFav(st.code)}
                    aria-label={starred ? `Remove ${st.name} from favourites` : `Favourite ${st.name}`}
                    className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border transition-all active:scale-90 shrink-0 ${
                      starred
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-600 dark:text-amber-400'
                        : 'bg-slate-50 dark:bg-[#0B111A] border-slate-200 dark:border-slate-800 text-slate-400 hover:text-amber-500'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${starred ? 'fill-current' : ''}`} />
                  </button>
                </div>

                {/* Sample Trains Serving This Station */}
                {sampleTrains.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {sampleTrains.map((tr) => (
                      <button
                        key={tr.trainNumber}
                        type="button"
                        onClick={() => {
                          onSelectTrain(tr);
                          setFocusedStopCode(st.code);
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-[11px] text-slate-700 dark:text-slate-300 transition-all active:scale-95 inline-flex items-center gap-1 max-w-full"
                      >
                        <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 shrink-0">
                          {tr.trainNumber}
                        </span>
                        <span className="truncate max-w-[130px]">{tr.trainName}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Footer Action Row */}
                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                    <strong className="text-slate-900 dark:text-slate-100">{count}</strong>{' '}
                    {count === 1 ? 'train' : 'trains'}
                    {originCount > 0 ? ` · ${originCount} orig.` : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => assignCompareStation(st.code)}
                      className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
                    >
                      {compareFrom === st.code ? 'From ✓' : compareTo === st.code ? 'To ✓' : 'Check Route'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenStationBoard(st.code)}
                      className="font-semibold text-blue-700 dark:text-blue-400 inline-flex items-center gap-0.5 hover:underline"
                    >
                      Board
                      <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
