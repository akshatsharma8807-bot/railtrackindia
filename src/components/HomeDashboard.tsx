import { useState, useMemo, useRef } from 'react';
import {
  Search,
  ArrowRightLeft,
  Building2,
  LayoutList,
  Ticket,
  Bookmark,
  ChevronRight,
  Clock,
  Shuffle,
  History,
  ArrowRight,
} from 'lucide-react';
import {
  findTrainsBetweenStations,
  getFullStationName,
  LOCAL_TRAINS,
  STATION_MAP,
  STATIONS,
  searchLocalTrains,
} from '../data/railData';
import type { LiveTrainStatus, SearchMode, StationInfo, TrainSchedule } from '../types/rail';
import {
  formatDelayLabel,
  formatDurationMinutes,
  formatIstClock,
  formatIstDate,
  formatRelativeAge,
} from '../utils/ist';
import { StationPickerDialog } from './StationPickerDialog';

interface HomeDashboardProps {
  nowMs: number;
  verifiedLiveMap: Record<string, LiveTrainStatus>;
  savedCount: number;
  recentTrainNumbers: string[];
  onOpenTrain: (train: TrainSchedule) => void;
  onHandoffSearch: (opts: {
    query?: string;
    mode?: SearchMode;
    fromCode?: string;
    toCode?: string;
    tab?: 'trains' | 'pnr';
  }) => void;
  onNavigate: (tab: 'stations' | 'board' | 'saved') => void;
}

const HERO_IMAGE = '/src/assets/images/railtrack_hero_banner_1797986462519.jpg';

type ExplorerCategory =
  | 'uttarakhand'
  | 'vande'
  | 'rajdhani'
  | 'shatabdi'
  | 'duronto'
  | 'sampark'
  | 'garib'
  | 'all';

const EXPLORER_TABS: ReadonlyArray<{ id: ExplorerCategory; label: string }> = [
  { id: 'uttarakhand', label: 'Uttarakhand' },
  { id: 'vande', label: 'Vande Bharat' },
  { id: 'rajdhani', label: 'Rajdhani' },
  { id: 'shatabdi', label: 'Shatabdi' },
  { id: 'duronto', label: 'Duronto' },
  { id: 'sampark', label: 'Sampark Kranti' },
  { id: 'garib', label: 'Garib Rath' },
  { id: 'all', label: 'All Trains' },
];

const UTTARAKHAND_CODES = new Set([
  'KGM', 'HDW', 'LKU', 'RUPC', 'DDN', 'HW', 'RK', 'TPU', 'KHMA', 'RMR', 'KPV', 'KTW', 'RKSH', 'LKKA',
]);

const ROUTE_PRESETS: ReadonlyArray<{ from: string; to: string; label: string }> = [
  { from: 'DLI', to: 'KGM', label: 'Delhi → Kathgodam' },
  { from: 'NDLS', to: 'DDN', label: 'Delhi → Dehradun' },
  { from: 'NDLS', to: 'MMCT', label: 'Delhi → Mumbai' },
  { from: 'HWH', to: 'NDLS', label: 'Howrah → Delhi' },
  { from: 'MAS', to: 'SBC', label: 'Chennai → Bengaluru' },
];

function matchesCategory(train: TrainSchedule, cat: ExplorerCategory): boolean {
  if (cat === 'all') return true;
  if (cat === 'uttarakhand') {
    const text = `${train.trainName} ${train.fromName} ${train.toName}`.toLowerCase();
    return (
      UTTARAKHAND_CODES.has(train.fromCode) ||
      UTTARAKHAND_CODES.has(train.toCode) ||
      train.stops.some((s) => UTTARAKHAND_CODES.has(s.stationCode)) ||
      /uttaranchal|ranikhet|nanda devi|dehradun|kathgodam|haridwar|ramnagar|kotdwar|tanakpur|rishikesh|purnagiri|doon|corbett|mussoorie/.test(text)
    );
  }
  const typeLower = train.type.toLowerCase();
  if (cat === 'vande') return typeLower.includes('vande');
  if (cat === 'rajdhani') return typeLower.includes('rajdhani');
  if (cat === 'shatabdi') return typeLower === 'shatabdi';
  if (cat === 'duronto') return typeLower.includes('duronto');
  if (cat === 'sampark') return typeLower.includes('sampark');
  if (cat === 'garib') return typeLower.includes('garib');
  return true;
}

export function HomeDashboard({
  nowMs,
  verifiedLiveMap,
  savedCount,
  recentTrainNumbers,
  onOpenTrain,
  onHandoffSearch,
  onNavigate,
}: HomeDashboardProps) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<SearchMode>('all');
  const [fromStation, setFromStation] = useState<StationInfo>(STATION_MAP.NDLS);
  const [toStation, setToStation] = useState<StationInfo>(STATION_MAP.MMCT);
  const [swapAngle, setSwapAngle] = useState(0);
  const [pickerTarget, setPickerTarget] = useState<'from' | 'to' | null>(null);
  const [heroError, setHeroError] = useState(false);
  const [activeCategory, setActiveCategory] = useState<ExplorerCategory>('uttarakhand');
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const instantMatches = useMemo(() => {
    if (!query.trim()) return [];
    return searchLocalTrains(query, mode).slice(0, 6);
  }, [query, mode]);

  // Real count of matching trains between chosen stations
  const matchingRouteCount = useMemo(
    () => findTrainsBetweenStations(fromStation.code, toStation.code).length,
    [fromStation.code, toStation.code]
  );

  // Strictly ONLY verified live responses from real railway APIs (ZERO fake active trains!)
  const verifiedTrackedTrains = useMemo(
    () => Object.values(verifiedLiveMap).filter((st) => st.verifiedLive && st.isLive),
    [verifiedLiveMap]
  );

  // Real catalog stats computed dynamically from LOCAL_TRAINS & STATIONS
  const catalogStats = useMemo(() => {
    const uttarakhandCount = LOCAL_TRAINS.filter((t) => matchesCategory(t, 'uttarakhand')).length;
    const maxDistanceKm = LOCAL_TRAINS.reduce((max, t) => Math.max(max, t.totalDistanceKm), 0);
    return {
      trains: LOCAL_TRAINS.length,
      stations: STATIONS.length,
      uttarakhandCount,
      maxDistanceKm,
    };
  }, []);

  const categoryCounts = useMemo(() => {
    const map: Record<ExplorerCategory, number> = {
      uttarakhand: 0,
      vande: 0,
      rajdhani: 0,
      shatabdi: 0,
      duronto: 0,
      sampark: 0,
      garib: 0,
      all: LOCAL_TRAINS.length,
    };
    for (const t of LOCAL_TRAINS) {
      if (matchesCategory(t, 'uttarakhand')) map.uttarakhand += 1;
      if (matchesCategory(t, 'vande')) map.vande += 1;
      if (matchesCategory(t, 'rajdhani')) map.rajdhani += 1;
      if (matchesCategory(t, 'shatabdi')) map.shatabdi += 1;
      if (matchesCategory(t, 'duronto')) map.duronto += 1;
      if (matchesCategory(t, 'sampark')) map.sampark += 1;
      if (matchesCategory(t, 'garib')) map.garib += 1;
    }
    return map;
  }, []);

  const explorerTrains = useMemo(() => {
    const filtered = LOCAL_TRAINS.filter((t) => matchesCategory(t, activeCategory));
    if (shuffleSeed === 0 || filtered.length <= 6) return filtered.slice(0, 6);
    // Deterministic Fisher-Yates pick per shuffle click (pure UI discovery over real trains)
    const copy = [...filtered];
    let s = (shuffleSeed * 2654435761) >>> 0;
    for (let i = copy.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const j = s % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, 6);
  }, [activeCategory, shuffleSeed]);

  const recentTrains = useMemo(
    () =>
      recentTrainNumbers
        .map((num) => LOCAL_TRAINS.find((t) => t.trainNumber === num))
        .filter((t): t is TrainSchedule => Boolean(t))
        .slice(0, 5),
    [recentTrainNumbers]
  );

  const handleSpotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    inputRef.current?.blur();
    onHandoffSearch({ query: query.trim(), mode, tab: 'trains' });
  };

  const handleSwapStations = () => {
    setSwapAngle((a) => a + 180);
    setFromStation(toStation);
    setToStation(fromStation);
  };

  const applyPreset = (from: string, to: string) => {
    if (STATION_MAP[from]) setFromStation(STATION_MAP[from]);
    if (STATION_MAP[to]) setToStation(STATION_MAP[to]);
  };

  return (
    <div className="space-y-6 rail-enter">
      {/* Editorial Hero Banner */}
      <section className="group relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 min-h-[210px] sm:min-h-[245px] flex items-end">
        {!heroError && (
          <img
            src={HERO_IMAGE}
            alt="Modern Indian express passenger train gliding across electrified tracks at golden hour"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />
        )}
        <div
          className={`absolute inset-0 ${
            heroError
              ? 'bg-gradient-to-br from-[#0F2952] via-[#13386F] to-[#0B111A]'
              : 'bg-gradient-to-t from-slate-950/92 via-slate-950/55 to-slate-950/20'
          }`}
        />

        <div className="relative z-10 w-full p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-blue-200 tracking-wide">
              Indian Railways · Live &amp; IST Timetable
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white mt-1 text-balance">
              Spot trains, routes, and stations in real time.
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200/90 font-mono tabular-nums">
              <span>{catalogStats.trains} trains</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>{catalogStats.stations} stations</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>{catalogStats.uttarakhandCount} Uttarakhand corridor</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>Up to {catalogStats.maxDistanceKm} km</span>
            </div>
          </div>
          <div className="shrink-0 text-left sm:text-right font-mono text-white">
            <div className="text-lg sm:text-xl font-semibold tabular-nums flex items-center sm:justify-end gap-2">
              <Clock className="w-4 h-4 text-blue-300" />
              {formatIstClock(nowMs)}
            </div>
            <div className="text-xs text-slate-300 mt-0.5">{formatIstDate(nowMs)}</div>
          </div>
        </div>
      </section>

      {/* Primary Tools Grid: Spot Train + Station-to-Station Finder */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Spot Train Card */}
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Spot Train
              </h2>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                {(
                  [
                    ['all', 'All'],
                    ['number', 'Train No.'],
                    ['name', 'Name'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      mode === m
                        ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <form id="spot-train-form" onSubmit={handleSpotSubmit} className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    mode === 'number'
                      ? 'Enter train number (e.g. 15035 or 12 951)'
                      : mode === 'name'
                        ? 'Enter train name (e.g. ranikhet, vande)'
                        : 'Search train no. or name (e.g. 15014, rajdhani)'
                  }
                  className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/35 focus:border-blue-600 transition-shadow"
                />
              </div>

              {instantMatches.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden rail-enter">
                  {instantMatches.map((train) => (
                    <button
                      key={train.trainNumber}
                      type="button"
                      onClick={() => onOpenTrain(train)}
                      className="group w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400 tabular-nums shrink-0">
                            {train.trainNumber}
                          </span>
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {train.trainName}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {getFullStationName(train.fromCode, train.fromName)}{' '}
                          <span className="font-mono">({train.fromCode})</span> →{' '}
                          {getFullStationName(train.toCode, train.toName)}{' '}
                          <span className="font-mono">({train.toCode})</span>
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </button>
                  ))}
                </div>
              )}

              {!query.trim() && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] text-slate-400 mr-1">Try:</span>
                  {[
                    ['15035', '15035 Sampark Kranti'],
                    ['15014', '15014 Ranikhet'],
                    ['12951', '12951 Rajdhani'],
                    ['22457', '22457 Vande Bharat'],
                  ].map(([q, label]) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        const exact = LOCAL_TRAINS.find((t) => t.trainNumber === q);
                        if (exact) onOpenTrain(exact);
                        else setQuery(q);
                      }}
                      className="min-h-[30px] px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors whitespace-nowrap"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </form>
          </div>

          <button
            type="submit"
            form="spot-train-form"
            className="mt-4 w-full min-h-[48px] rounded-xl bg-blue-700 hover:bg-blue-800 active:scale-[0.99] text-white text-sm font-semibold transition-all inline-flex items-center justify-center gap-2"
          >
            Search All {catalogStats.trains} Trains
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>

        {/* Station-to-Station Finder */}
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Trains Between Stations
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {matchingRouteCount} {matchingRouteCount === 1 ? 'train' : 'trains'} in catalog
              </span>
            </div>

            <div className="space-y-2.5 relative">
              <button
                type="button"
                onClick={() => setPickerTarget('from')}
                className="group w-full min-h-[56px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 hover:border-blue-500 transition-colors text-left flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">From</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono text-sm font-semibold text-blue-700 dark:text-blue-400">
                      {fromStation.code}
                    </span>
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {fromStation.name}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={handleSwapStations}
                aria-label="Swap origin and destination stations"
                className="absolute right-4 top-1/2 -translate-y-1/2 z-10 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white dark:bg-[#121A26] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-slate-800 dark:hover:text-blue-400 shadow-sm active:scale-95 transition-all"
              >
                <ArrowRightLeft
                  className="w-4 h-4 transition-transform duration-200"
                  style={{ transform: `rotate(${90 + swapAngle}deg)` }}
                />
              </button>

              <button
                type="button"
                onClick={() => setPickerTarget('to')}
                className="group w-full min-h-[56px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 hover:border-blue-500 transition-colors text-left flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">To</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono text-sm font-semibold text-blue-700 dark:text-blue-400">
                      {toStation.code}
                    </span>
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {toStation.name}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>
            </div>

            <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {ROUTE_PRESETS.map((preset) => {
                const isActive = fromStation.code === preset.from && toStation.code === preset.to;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset.from, preset.to)}
                    className={`shrink-0 min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onHandoffSearch({
                fromCode: fromStation.code,
                toCode: toStation.code,
                tab: 'trains',
              })
            }
            className="mt-4 w-full min-h-[48px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white active:scale-[0.99] text-sm font-semibold transition-all"
          >
            Find Trains ({fromStation.code} → {toStation.code})
          </button>
        </section>
      </div>

      {/* Quick Access Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          {
            icon: Building2,
            title: 'Train Stations',
            sub: `Browse ${catalogStats.stations} stations`,
            action: () => onNavigate('stations'),
          },
          {
            icon: LayoutList,
            title: 'Station Board',
            sub: 'Arrivals & departures',
            action: () => onNavigate('board'),
          },
          {
            icon: Ticket,
            title: 'PNR Lookup',
            sub: '10-digit API status',
            action: () => onHandoffSearch({ tab: 'pnr' }),
          },
          {
            icon: Bookmark,
            title: 'Saved Trains',
            sub: `${savedCount} ${savedCount === 1 ? 'train' : 'trains'} saved locally`,
            action: () => onNavigate('saved'),
          },
        ].map(({ icon: Icon, title, sub, action }) => (
          <button
            key={title}
            type="button"
            onClick={action}
            className="group min-h-[88px] p-4 rounded-2xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 hover:border-blue-500 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-150 text-left flex flex-col justify-between"
          >
            <div className="flex items-center justify-between w-full">
              <Icon className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 transition-all duration-150 group-hover:text-blue-600 dark:group-hover:text-blue-400 group-hover:translate-x-0.5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{sub}</div>
            </div>
          </button>
        ))}
      </section>

      {/* Recently Viewed Trains (persisted in localStorage) */}
      {recentTrains.length > 0 && (
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <History className="w-4 h-4 text-slate-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Jump Back In
            </h2>
          </div>
          <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
            {recentTrains.map((train) => (
              <button
                key={train.trainNumber}
                type="button"
                onClick={() => onOpenTrain(train)}
                className="shrink-0 w-[235px] p-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-colors text-left"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                    {train.trainNumber}
                  </span>
                  <span className="text-[11px] text-slate-400">{train.type}</span>
                </div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate mt-1">
                  {train.trainName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {getFullStationName(train.fromCode, train.fromName)} →{' '}
                  {getFullStationName(train.toCode, train.toName)}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Interactive Train Category Explorer */}
      <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Explore Train Corridors
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Switch categories or shuffle to discover real trains across {catalogStats.trains} IST schedules.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShuffleSeed((s) => s + 1)}
              className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap active:scale-95"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Shuffle
            </button>
            <button
              type="button"
              onClick={() => onHandoffSearch({ tab: 'trains' })}
              className="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors whitespace-nowrap"
            >
              View all ({catalogStats.trains})
            </button>
          </div>
        </div>

        {/* Category Segmented Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {EXPLORER_TABS.map((tab) => {
            const active = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveCategory(tab.id);
                  setShuffleSeed(0);
                }}
                className={`shrink-0 min-h-[38px] px-3.5 rounded-xl text-xs font-medium transition-all whitespace-nowrap inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-blue-700 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {categoryCounts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>

        <div
          key={`${activeCategory}-${shuffleSeed}`}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 rail-enter"
        >
          {explorerTrains.map((train) => (
            <button
              key={train.trainNumber}
              type="button"
              onClick={() => onOpenTrain(train)}
              className="group min-h-[96px] p-4 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-800 hover:border-blue-500 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-150 text-left flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                    {train.trainNumber}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {train.type}
                    {train.totalDistanceKm > 0 ? ` · ${train.totalDistanceKm} km` : ''}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate mt-1 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                  {train.trainName}
                </div>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-snug flex items-center justify-between gap-2">
                <span className="truncate">
                  {getFullStationName(train.fromCode, train.fromName)}{' '}
                  <span className="font-mono text-[11px] text-slate-400">
                    ({train.stops[0]?.scheduledDeparture ?? '—'})
                  </span>
                  <span className="mx-1 text-slate-400">→</span>
                  {getFullStationName(train.toCode, train.toName)}
                </span>
                {train.durationMinutes > 0 && (
                  <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                    {formatDurationMinutes(train.durationMinutes)}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Verified Live Tracked Trains — shown only when real live API data exists */}
      {verifiedTrackedTrains.length > 0 && (
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Verified Live Tracked Trains
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Only trains with live API verification (<span className="font-mono">isLive=true</span>) appear here.
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {verifiedTrackedTrains.length} verified
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {verifiedTrackedTrains.map((st) => {
              const local = LOCAL_TRAINS.find((t) => t.trainNumber === st.trainNumber);
              return (
                <button
                  key={st.trainNumber}
                  type="button"
                  onClick={() =>
                    onOpenTrain(
                      local ?? {
                        trainNumber: st.trainNumber,
                        trainName: st.trainName ?? `Train ${st.trainNumber}`,
                        type: 'Express',
                        fromCode: st.stops[0]?.stationCode ?? '—',
                        fromName: st.stops[0]?.stationName ?? '',
                        toCode: st.stops[st.stops.length - 1]?.stationCode ?? '—',
                        toName: st.stops[st.stops.length - 1]?.stationName ?? '',
                        runningDays: [],
                        totalDistanceKm: 0,
                        durationMinutes: 0,
                        stops: st.stops,
                        source: 'api-live',
                      }
                    )
                  }
                  className="w-full min-h-[56px] py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg px-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-blue-700 dark:text-blue-400">
                        {st.trainNumber}
                      </span>
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {local?.trainName ?? st.trainName ?? `Train ${st.trainNumber}`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {st.currentStationName || st.currentStationCode
                        ? `At ${getFullStationName(st.currentStationCode, st.currentStationName)}${st.currentStationCode ? ` (${st.currentStationCode})` : ''}`
                        : st.currentLocationText || 'Live telemetry verified'}{' '}
                      · {formatRelativeAge(st.fetchedAtMs, nowMs)}
                    </p>
                  </div>
                  <div className="text-right shrink-0 font-mono text-xs font-semibold">
                    <span
                      className={
                        (st.overallDelayMinutes ?? 0) > 15
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }
                    >
                      {formatDelayLabel(st.overallDelayMinutes)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <StationPickerDialog
        open={pickerTarget !== null}
        title={pickerTarget === 'from' ? 'Select Origin Station' : 'Select Destination Station'}
        selectedCode={pickerTarget === 'from' ? fromStation.code : toStation.code}
        excludeCode={pickerTarget === 'from' ? toStation.code : fromStation.code}
        onSelect={(st) => {
          if (pickerTarget === 'from') setFromStation(st);
          if (pickerTarget === 'to') setToStation(st);
        }}
        onClose={() => setPickerTarget(null)}
      />
    </div>
  );
}
