import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  RefreshCw,
  TrainFront,
  LayoutList,
  Building2,
  Calendar,
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  X,
  Clock,
  History,
  LayoutDashboard,
  CircleDot,
  Route,
  Bell,
  Users,
  ShieldCheck,
  Languages,
  Sun,
  Moon,
} from 'lucide-react';
import { STATIONS } from '../data/railData';
import { getAllSearchableTrains, getWimtProfileForTrain, FLAGSHIP_WIMT_TRAINS } from '../data/wimtCatalog';
import { getTrainHeroBanner } from '../data/trainImages';
import { fetchApiStatus } from '../services/railApi';
import {
  fetchCatalogBetweenStations,
  fetchCatalogStats,
  fetchCatalogTrainSchedule,
  searchCatalogTrains,
  summaryToMinimalSchedule,
  type CatalogBetweenRow,
  type CatalogStats,
  type CatalogTrainSummary,
} from '../services/catalogApi';
import type { ApiStatusInfo, LiveTrainStatus, TrainSchedule } from '../types/rail';
import type { LangCode, TrackingNavTab } from '../types/tracking';
import {
  formatDelayBadge,
  formatUpdatedAgo,
  getTodayIstIso,
  simulateLiveTrainStatus,
} from '../utils/wimtSimulation';
import { SpotTimelineView } from './SpotTimelineView';
import { CoachPositionView } from './CoachPositionView';
import { WimtStationBoardView } from './WimtStationBoardView';
import { PopularTrainsGrid } from './PopularTrainsGrid';
import { RailwaysAtAGlanceCard } from './RailwaysAtAGlanceCard';

const RECENT_KEY = 'wimt_recent_trains_v1';
const LAST_TRAIN_KEY = 'wimt_last_train_v1';

const RUN_DAY_ITEMS: ReadonlyArray<{ key: string; letter: string }> = [
  { key: 'Mon', letter: 'M' },
  { key: 'Tue', letter: 'T' },
  { key: 'Wed', letter: 'W' },
  { key: 'Thu', letter: 'T' },
  { key: 'Fri', letter: 'F' },
  { key: 'Sat', letter: 'S' },
  { key: 'Sun', letter: 'S' },
];

export type WimtTab = 'spot' | 'coach' | 'station';

export interface RailSectionProps {
  nowMs: number;
  isDark?: boolean;
  externalTrain?: TrainSchedule | null;
  externalStationCode?: string | null;
  onClearExternal?: () => void;
  onNavigateTab?: (tab: TrackingNavTab) => void;
  activeAlertsCount?: number;
  lang?: LangCode;
  onToggleLang?: () => void;
  onToggleTheme?: () => void;
}

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as string[]) : ['12951', '12002', '22436', '12555'];
  } catch {
    return ['12951', '12002', '22436', '12555'];
  }
}

export function RailSection({
  nowMs,
  isDark = false,
  externalTrain,
  externalStationCode,
  onClearExternal,
  onNavigateTab,
  activeAlertsCount = 0,
  lang = 'en',
  onToggleLang,
  onToggleTheme,
}: RailSectionProps) {
  const allTrains = useMemo(() => getAllSearchableTrains(), []);

  const [selectedTrain, setSelectedTrain] = useState<TrainSchedule>(() => {
    try {
      const last = localStorage.getItem(LAST_TRAIN_KEY);
      if (last) {
        const match = allTrains.find((t) => t.trainNumber === last);
        if (match) return match;
      }
    } catch {
      // ignore
    }
    return allTrains.find((t) => t.trainNumber === '12951') ?? allTrains[0];
  });

  const [activeTab, setActiveTab] = useState<WimtTab>('spot');
  const [searchPanelOpen, setSearchPanelOpen] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchMode, setSearchMode] = useState<'spot' | 'between'>('spot');
  const [query, setQuery] = useState('');
  const [showSuggest, setShowSuggest] = useState(false);
  const [fromCode, setFromCode] = useState('NDLS');
  const [toCode, setToCode] = useState('MMCT');
  const [showBetweenResults, setShowBetweenResults] = useState(false);
  const [showAllCatalog, setShowAllCatalog] = useState(false);

  const [journeyDateIso, setJourneyDateIso] = useState<string>(() => getTodayIstIso(0));
  const [stationCode, setStationCode] = useState<string>('NDLS');
  const [recentNumbers, setRecentNumbers] = useState<string[]>(() => loadRecent());

  const [apiStatus, setApiStatus] = useState<ApiStatusInfo | null>(null);
  const [lastKnownVerified, setLastKnownVerified] = useState<Record<string, LiveTrainStatus>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdatedMs, setLastUpdatedMs] = useState<number>(() => Date.now());
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [catalogStats, setCatalogStats] = useState<CatalogStats>({
    totalTrains: 13780,
    totalStations: 9609,
    trainsWithStops: 12664,
  });
  const [remoteSpotHits, setRemoteSpotHits] = useState<CatalogTrainSummary[]>([]);
  const [remoteBetweenHits, setRemoteBetweenHits] = useState<CatalogBetweenRow[]>([]);
  const [betweenLoading, setBetweenLoading] = useState(false);
  const [dirQuery, setDirQuery] = useState('');
  const [dirType, setDirType] = useState('all');
  const [dirResults, setDirResults] = useState<CatalogTrainSummary[]>([]);
  const [dirTotal, setDirTotal] = useState(0);
  const [dirLoading, setDirLoading] = useState(false);

  const trackingSectionRef = useRef<HTMLDivElement>(null);
  const suggestRef = useRef<HTMLDivElement>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);

  const profile = useMemo(() => getWimtProfileForTrain(selectedTrain), [selectedTrain]);

  // Close autocomplete dropdown on outside click
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (suggestRef.current && !suggestRef.current.contains(e.target as Node)) {
        setShowSuggest(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  // Sync external train / station selection coming from top GlobalSearchBar
  useEffect(() => {
    if (externalTrain) {
      handleSelectTrain(externalTrain, true);
      onClearExternal?.();
    }
  }, [externalTrain]);

  useEffect(() => {
    if (externalStationCode) {
      setStationCode(externalStationCode.toUpperCase());
      setActiveTab('station');
      setTimeout(() => {
        trackingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      onClearExternal?.();
    }
  }, [externalStationCode]);

  // Persist recent searches & last opened train
  useEffect(() => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recentNumbers));
    } catch {
      // ignore
    }
  }, [recentNumbers]);

  useEffect(() => {
    try {
      localStorage.setItem(LAST_TRAIN_KEY, selectedTrain.trainNumber);
    } catch {
      // ignore
    }
  }, [selectedTrain.trainNumber]);

  // Check server API config (never exposes key) & load live catalog stats
  useEffect(() => {
    let active = true;
    fetchApiStatus()
      .then((info) => {
        if (active) setApiStatus(info);
      })
      .catch(() => {
        if (active) setApiStatus(null);
      });
    fetchCatalogStats().then((stats) => {
      if (active) setCatalogStats(stats);
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounced search across all 13,780 real Indian Railways trains
  useEffect(() => {
    const q = query.trim();
    if (!q || q.length < 2) {
      setRemoteSpotHits([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchCatalogTrains(q, { limit: 12, signal: controller.signal })
        .then((res) => {
          if (!controller.signal.aborted) setRemoteSpotHits(res.results);
        })
        .catch(() => {
          if (!controller.signal.aborted) setRemoteSpotHits([]);
        });
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Real intermediate-stop From → To lookup across all 13,780 trains
  useEffect(() => {
    if (!showBetweenResults) return;
    const f = fromCode.trim().toUpperCase();
    const t = toCode.trim().toUpperCase();
    if (!f || !t || f === t) {
      setRemoteBetweenHits([]);
      return;
    }
    let active = true;
    setBetweenLoading(true);
    fetchCatalogBetweenStations(f, t, 40)
      .then((res) => {
        if (active) setRemoteBetweenHits(res.results);
      })
      .finally(() => {
        if (active) setBetweenLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showBetweenResults, fromCode, toCode]);

  // Paginated directory across all 13,780 trains
  useEffect(() => {
    if (!showAllCatalog) return;
    const controller = new AbortController();
    setDirLoading(true);
    const timer = setTimeout(() => {
      searchCatalogTrains(dirQuery, {
        type: dirType,
        limit: 48,
        offset: 0,
        signal: controller.signal,
      })
        .then((res) => {
          if (controller.signal.aborted) return;
          setDirResults(res.results);
          setDirTotal(res.total);
        })
        .catch(() => {
          if (!controller.signal.aborted) setDirResults([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setDirLoading(false);
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [showAllCatalog, dirQuery, dirType]);

  // Resilient live fetch with 429 retention & graceful simulation fallback
  const handleRefreshLive = useCallback(
    async (trainNum = selectedTrain.trainNumber) => {
      setRefreshing(true);
      setNoticeBanner(null);
      try {
        const res = await fetch(`/api/trains/${encodeURIComponent(trainNum)}/live`);
        if (res.status === 429) {
          setNoticeBanner('Live API rate limit reached (429) — showing last known status.');
          setLastUpdatedMs(Date.now());
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as LiveTrainStatus;
          if (data.verifiedLive && data.isLive) {
            setLastKnownVerified((prev) => ({ ...prev, [trainNum]: data }));
          } else if (data.statusMessage && apiStatus?.configured) {
            setNoticeBanner(`${data.statusMessage} Showing simulated live tracking.`);
          }
        }
      } catch {
        // Retain last known good / simulated state cleanly
      } finally {
        setLastUpdatedMs(Date.now());
        setTimeout(() => setRefreshing(false), 320);
      }
    },
    [selectedTrain.trainNumber, apiStatus?.configured]
  );

  // Auto-refresh live status every 60 seconds
  useEffect(() => {
    void handleRefreshLive(selectedTrain.trainNumber);
    const id = setInterval(() => {
      void handleRefreshLive(selectedTrain.trainNumber);
    }, 60_000);
    return () => clearInterval(id);
  }, [selectedTrain.trainNumber, handleRefreshLive]);

  const handleSelectTrain = useCallback(
    (train: TrainSchedule, scrollToTimeline = false) => {
      const immediate = allTrains.find((t) => t.trainNumber === train.trainNumber) ?? train;
      setSelectedTrain(immediate);
      setRecentNumbers((prev) =>
        [immediate.trainNumber, ...prev.filter((n) => n !== immediate.trainNumber)].slice(0, 8)
      );
      setQuery('');
      setShowSuggest(false);
      setShowBetweenResults(false);
      setActiveTab('spot');
      void handleRefreshLive(immediate.trainNumber);
      // Load full real intermediate stop timeline from server catalog if not already flagship/multi-stop
      if (!FLAGSHIP_WIMT_TRAINS[immediate.trainNumber] && immediate.stops.length <= 2) {
        void fetchCatalogTrainSchedule(immediate.trainNumber).then((full) => {
          if (full && full.stops.length > 2) {
            setSelectedTrain((cur) => (cur.trainNumber === full.trainNumber ? full : cur));
          }
        });
      }
      if (scrollToTimeline) {
        setTimeout(() => {
          trackingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
      }
    },
    [allTrains, handleRefreshLive]
  );

  const searchHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    const combined: TrainSchedule[] = [];
    for (const t of allTrains) {
      if (
        t.trainNumber.includes(q) ||
        t.trainName.toLowerCase().includes(q) ||
        t.fromCode.toLowerCase().includes(q) ||
        t.toCode.toLowerCase().includes(q) ||
        t.fromName.toLowerCase().includes(q) ||
        t.toName.toLowerCase().includes(q)
      ) {
        if (!seen.has(t.trainNumber)) {
          seen.add(t.trainNumber);
          combined.push(t);
        }
      }
      if (combined.length >= 5) break;
    }
    for (const r of remoteSpotHits) {
      if (!seen.has(r.trainNumber)) {
        seen.add(r.trainNumber);
        combined.push(summaryToMinimalSchedule(r));
      }
      if (combined.length >= 12) break;
    }
    return combined;
  }, [allTrains, remoteSpotHits, query]);

  const betweenHits = useMemo(() => {
    const f = fromCode.trim().toUpperCase();
    const t = toCode.trim().toUpperCase();
    if (!f || !t || f === t) return [];
    const seen = new Set<string>();
    const combined: TrainSchedule[] = [];
    for (const train of allTrains) {
      const fi = train.stops.findIndex((s) => s.stationCode.toUpperCase() === f);
      const ti = train.stops.findIndex((s) => s.stationCode.toUpperCase() === t);
      if ((fi >= 0 && ti >= 0 && fi < ti) || (train.fromCode.toUpperCase() === f && train.toCode.toUpperCase() === t)) {
        seen.add(train.trainNumber);
        combined.push(train);
      }
      if (combined.length >= 8) break;
    }
    for (const r of remoteBetweenHits) {
      if (!seen.has(r.trainNumber)) {
        seen.add(r.trainNumber);
        combined.push(summaryToMinimalSchedule(r));
      }
      if (combined.length >= 40) break;
    }
    return combined;
  }, [allTrains, remoteBetweenHits, fromCode, toCode]);

  const recentTrains = useMemo(
    () =>
      recentNumbers
        .map((num) => allTrains.find((t) => t.trainNumber === num))
        .filter((t): t is TrainSchedule => Boolean(t))
        .slice(0, 5),
    [recentNumbers, allTrains]
  );

  const handleTrackSubmit = () => {
    if (searchMode === 'spot') {
      const q = query.trim().toLowerCase();
      if (q) {
        const exact = allTrains.find((t) => t.trainNumber === q) ?? searchHits[0];
        if (exact) {
          handleSelectTrain(exact, true);
          return;
        }
        // Check if user typed a station code
        const stationHit = STATIONS.find((s) => s.code.toLowerCase() === q);
        if (stationHit) {
          setStationCode(stationHit.code);
          setActiveTab('station');
          setQuery('');
          setTimeout(() => {
            trackingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 80);
          return;
        }
      }
      // Track currently loaded train
      setActiveTab('spot');
      setShowSuggest(false);
      void handleRefreshLive(selectedTrain.trainNumber);
      setTimeout(() => {
        trackingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      setShowBetweenResults(true);
    }
  };

  const handleOpenStation = (code: string) => {
    setStationCode(code.toUpperCase());
    setActiveTab('station');
    setTimeout(() => {
      trackingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const verifiedLive = lastKnownVerified[selectedTrain.trainNumber] ?? null;
  const isVerifiedLive = Boolean(verifiedLive?.verifiedLive && verifiedLive?.isLive);

  const snapshot = useMemo(
    () => simulateLiveTrainStatus(selectedTrain, journeyDateIso, nowMs),
    [selectedTrain, journeyDateIso, nowMs]
  );

  const effectiveDelay = isVerifiedLive
    ? verifiedLive?.overallDelayMinutes ?? 0
    : snapshot.overallDelayMinutes;
  const badge = formatDelayBadge(effectiveDelay);

  const nextPlatform =
    snapshot.stops[snapshot.nextStopIndex]?.platform ??
    snapshot.stops[snapshot.lastDepartedIndex]?.platform ??
    null;

  const yesterdayIso = getTodayIstIso(-1);
  const todayIso = getTodayIstIso(0);
  const tomorrowIso = getTodayIstIso(1);

  const heroImage = getTrainHeroBanner(profile.trainNumber, profile.type);

  // Format date display MM / DD / YYYY inside picker trigger for visual crispness
  const displayDate = useMemo(() => {
    const [y, m, d] = journeyDateIso.split('-');
    return y && m && d ? `${m} / ${d} / ${y}` : journeyDateIso;
  }, [journeyDateIso]);

  return (
    <div className="space-y-5 pb-28 rail-enter">
      {/* Main Hero + At-a-Glance Grid */}
      <div
        className={`grid gap-5 items-stretch ${
          expanded ? 'grid-cols-1' : 'grid-cols-1 xl:grid-cols-[1fr_276px]'
        }`}
      >
        {/* Left Main Hero Tracking Card */}
        <section className="rt-glass rounded-[26px] overflow-hidden relative flex flex-col">
          {/* Photographic Top Hero Section */}
          <div className="relative min-h-[168px] sm:min-h-[188px] overflow-hidden flex flex-col justify-between p-5 sm:p-6">
            <img
              src={heroImage}
              alt={profile.trainName}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            {/* Deep Indian Railways Navy Gradient Readability Mask */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#062266]/94 via-[#0B358A]/74 to-[#0B358A]/18" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#062266]/55 via-transparent to-transparent" />

            {/* Smooth sweeping white wave transition into card body */}
            {searchPanelOpen && (
              <svg
                viewBox="0 0 1200 100"
                preserveAspectRatio="none"
                className="absolute -bottom-[1px] left-0 right-0 w-full h-[38px] sm:h-[52px] text-white/95 dark:text-[#0D1930]/95 pointer-events-none"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M0,18 C210,10 340,18 485,68 C610,104 820,96 1200,82 L1200,102 L0,102 Z" />
              </svg>
            )}

            {/* Top Overlay Row: Number + Delay + Live Status + Controls */}
            <div className="relative z-10 flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm sm:text-base font-bold text-white bg-white/18 backdrop-blur-md border border-white/25 px-2.5 py-1 rounded-lg tabular-nums">
                  {profile.trainNumber}
                </span>

                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full shadow-sm tabular-nums ${
                    badge.tone === 'ontime'
                      ? 'bg-[#16A34A] text-white'
                      : badge.tone === 'minor'
                        ? 'bg-amber-500 text-white'
                        : 'bg-[#DC2626] text-white'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {snapshot.overallState === 'not_started'
                    ? 'Not Started'
                    : snapshot.overallState === 'completed'
                      ? 'Completed'
                      : badge.label}
                </span>

                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/95 drop-shadow">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isVerifiedLive ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-400'
                    }`}
                  />
                  {isVerifiedLive ? 'Verified Live' : 'Live Sim'}
                </span>

                <button
                  type="button"
                  onClick={() => void handleRefreshLive(selectedTrain.trainNumber)}
                  disabled={refreshing}
                  title={`Refresh live status · ${formatUpdatedAgo(lastUpdatedMs, nowMs)}`}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-100 hover:text-white bg-white/10 hover:bg-white/20 backdrop-blur-md px-2 py-1 rounded-lg transition-colors"
                >
                  <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline font-mono tabular-nums">
                    {formatUpdatedAgo(lastUpdatedMs, nowMs)}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSearchPanelOpen((v) => !v)}
                  className="h-9 px-3 rounded-xl bg-slate-950/35 hover:bg-slate-950/55 backdrop-blur-md border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                >
                  <span>{searchPanelOpen ? 'Close' : 'Search'}</span>
                  {searchPanelOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-label={expanded ? 'Exit expanded view' : 'Expand tracking card'}
                  className="w-9 h-9 rounded-xl bg-slate-950/35 hover:bg-slate-950/55 backdrop-blur-md border border-white/20 text-white flex items-center justify-center transition-colors"
                >
                  {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Train Title & Running Days */}
            <div className="relative z-10 mt-3 pb-4 sm:pb-6 max-w-xl">
              <h1 className="text-lg sm:text-[22px] font-bold text-white leading-snug tracking-tight drop-shadow-sm">
                {profile.trainName}
              </h1>

              <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                {RUN_DAY_ITEMS.map((d, i) => {
                  const runs = profile.runningDays.includes(d.key);
                  return (
                    <span
                      key={`${d.key}-${i}`}
                      className={`font-mono text-[11px] font-bold w-6 h-6 rounded-md flex items-center justify-center backdrop-blur-sm ${
                        runs
                          ? 'bg-white/20 border border-white/25 text-white'
                          : 'bg-slate-900/25 text-blue-200/45 line-through'
                      }`}
                    >
                      {d.letter}
                    </span>
                  );
                })}
                <button
                  type="button"
                  onClick={() => dateInputRef.current?.showPicker?.()}
                  aria-label="Pick journey date"
                  className="ml-1 w-6 h-6 rounded-md bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
                >
                  <Calendar className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Lower Search & Journey Date Body */}
          {searchPanelOpen && (
            <div className="relative bg-white/95 dark:bg-[#0D1930]/95 px-5 sm:px-6 pb-5 sm:pb-6 pt-1 space-y-4">
              {/* Subtle faded train visual on right bottom background */}
              <img
                src={heroImage}
                alt=""
                aria-hidden="true"
                className="hidden sm:block absolute right-0 bottom-0 w-[340px] h-[140px] object-cover opacity-[0.08] dark:opacity-[0.05] pointer-events-none select-none [mask-image:linear-gradient(to_left,black,transparent)]"
              />

              {/* Spot Train / From -> To Station Tabs */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchMode('spot');
                      setShowBetweenResults(false);
                    }}
                    className={`min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all ${
                      searchMode === 'spot'
                        ? 'rt-cta text-white'
                        : 'bg-blue-50/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-blue-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <TrainFront className="w-4 h-4" />
                    Spot Train
                  </button>

                  <button
                    type="button"
                    onClick={() => setSearchMode('between')}
                    className={`min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all ${
                      searchMode === 'between'
                        ? 'rt-cta text-white'
                        : 'bg-blue-50/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-blue-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <ArrowRightLeft className="w-4 h-4" />
                    From → To Station
                  </button>
                </div>

                {recentTrains.length > 0 && (
                  <div className="hidden lg:flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <History className="w-3.5 h-3.5" />
                    <span>Recent:</span>
                    {recentTrains.slice(0, 3).map((tr) => (
                      <button
                        key={tr.trainNumber}
                        type="button"
                        onClick={() => handleSelectTrain(tr, true)}
                        className="font-mono font-semibold text-blue-700 dark:text-blue-400 hover:underline px-1"
                      >
                        {tr.trainNumber}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Journey start date (IST) */}
              <div className="relative z-10 space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Calendar className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                  Journey start date (IST)
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      [yesterdayIso, 'Yesterday'],
                      [todayIso, 'Today'],
                      [tomorrowIso, 'Tomorrow'],
                    ] as const
                  ).map(([iso, label]) => {
                    const active = journeyDateIso === iso;
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setJourneyDateIso(iso)}
                        className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold border transition-all ${
                          active
                            ? 'bg-blue-50 dark:bg-blue-950/70 border-blue-500 text-blue-700 dark:text-blue-300 shadow-sm'
                            : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-300'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}

                  <div className="relative inline-flex items-center">
                    <input
                      ref={dateInputRef}
                      type="date"
                      value={journeyDateIso}
                      onChange={(e) => setJourneyDateIso(e.target.value || todayIso)}
                      aria-label="Pick journey date"
                      className="min-h-[38px] pl-3.5 pr-9 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                    <span className="sr-only">{displayDate}</span>
                  </div>
                </div>
              </div>

              {/* Search Bar + Track Train CTA */}
              {searchMode === 'spot' ? (
                <div ref={suggestRef} className="relative z-20 flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={query}
                      onFocus={() => setShowSuggest(true)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleTrackSubmit();
                      }}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setShowSuggest(true);
                      }}
                      placeholder="Train number (12951, 22436), name, or station code..."
                      className="w-full h-[48px] pl-11 pr-9 rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] focus:outline-none focus:ring-2 focus:ring-blue-500/35 focus:border-blue-500"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label="Clear search input"
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}

                    {showSuggest && searchHits.length > 0 && (
                      <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 bg-white dark:bg-[#0D1930] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden max-h-[280px] overflow-y-auto">
                        {searchHits.map((tr) => (
                          <button
                            key={tr.trainNumber}
                            type="button"
                            onClick={() => handleSelectTrain(tr, true)}
                            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-blue-50/70 dark:hover:bg-blue-950/40 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-sm font-bold text-blue-700 dark:text-blue-400 tabular-nums">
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
                            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleTrackSubmit}
                    className="rt-cta h-[48px] px-6 rounded-2xl text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] shrink-0"
                  >
                    <Search className="w-4 h-4" />
                    Track Train
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="relative z-10 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr_auto] gap-2.5 items-center">
                    <select
                      value={fromCode}
                      onChange={(e) => {
                        setFromCode(e.target.value);
                        setShowBetweenResults(true);
                      }}
                      aria-label="From station"
                      className="h-[46px] px-3.5 rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100"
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
                        setFromCode(toCode);
                        setToCode(fromCode);
                        setShowBetweenResults(true);
                      }}
                      aria-label="Swap stations"
                      className="w-10 h-10 mx-auto rounded-full bg-blue-50 dark:bg-slate-800 hover:bg-blue-100 dark:hover:bg-slate-700 text-blue-700 dark:text-blue-400 flex items-center justify-center transition-colors"
                    >
                      <ArrowRightLeft className="w-4 h-4" />
                    </button>

                    <select
                      value={toCode}
                      onChange={(e) => {
                        setToCode(e.target.value);
                        setShowBetweenResults(true);
                      }}
                      aria-label="To station"
                      className="h-[46px] px-3.5 rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100"
                    >
                      {STATIONS.slice(0, 80).map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={handleTrackSubmit}
                      className="rt-cta h-[46px] px-5 rounded-2xl text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
                    >
                      Find Trains
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  {showBetweenResults && (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/90 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden max-h-[260px] overflow-y-auto">
                      {betweenLoading && betweenHits.length === 0 ? (
                        <p className="p-4 text-xs text-slate-500 dark:text-slate-400">
                          Searching {catalogStats.totalTrains.toLocaleString('en-IN')} trains between {fromCode} and {toCode}...
                        </p>
                      ) : betweenHits.length === 0 ? (
                        <p className="p-4 text-xs text-slate-500 dark:text-slate-400">
                          No direct trains found between {fromCode} and {toCode}. Try NDLS → BPL, MMCT → NDLS, or NDLS → BSB.
                        </p>
                      ) : (
                        betweenHits.map((tr) => (
                          <button
                            key={tr.trainNumber}
                            type="button"
                            onClick={() => handleSelectTrain(tr, true)}
                            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-blue-50/70 dark:hover:bg-blue-950/40 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-sm font-bold text-blue-700 dark:text-blue-400">
                                  {tr.trainNumber}
                                </span>
                                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {tr.trainName}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {tr.fromCode} → {tr.toCode} · {tr.type}
                              </p>
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right Side Panel: Indian Railways At a Glance */}
        {!expanded && (
          <RailwaysAtAGlanceCard
            onTimePercent={98}
            runningTrainsCount={catalogStats.totalTrains}
            stationsCount={catalogStats.totalStations}
          />
        )}
      </div>

      {/* Popular Express Trains */}
      <PopularTrainsGrid
        allTrains={allTrains}
        selectedTrainNumber={selectedTrain.trainNumber}
        nowMs={nowMs}
        onSelectTrain={(tr) => handleSelectTrain(tr, true)}
        onViewAll={() => setShowAllCatalog((v) => !v)}
      />

      {/* Expandable All-Trains Full Directory (13,780 real Indian Railways trains) */}
      {showAllCatalog && (
        <section className="rt-glass rounded-2xl p-4 sm:p-5 space-y-3.5 rail-enter">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                All India Trains Directory ({catalogStats.totalTrains.toLocaleString('en-IN')} trains)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {catalogStats.trainsWithStops.toLocaleString('en-IN')} routes with full intermediate stop schedules · {catalogStats.totalStations.toLocaleString('en-IN')} stations
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAllCatalog(false)}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              aria-label="Close directory"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={dirQuery}
                onChange={(e) => setDirQuery(e.target.value)}
                placeholder="Filter by train number, name, or station code..."
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {['all', 'Vande Bharat', 'Rajdhani', 'Shatabdi', 'Superfast', 'Express', 'Passenger', 'MEMU', 'DEMU'].map(
                (t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDirType(t)}
                    className={`shrink-0 px-2.5 h-9 rounded-xl text-[11px] font-semibold transition-colors ${
                      dirType === t
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    {t === 'all' ? 'All' : t}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {dirLoading
              ? 'Loading trains...'
              : `Showing ${dirResults.length} of ${dirTotal.toLocaleString('en-IN')} matching trains`}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[340px] overflow-y-auto pr-1">
            {dirResults.map((tr) => (
              <button
                key={tr.trainNumber}
                type="button"
                onClick={() => {
                  handleSelectTrain(summaryToMinimalSchedule(tr), true);
                  setShowAllCatalog(false);
                }}
                className="px-3 py-2.5 rounded-xl bg-white/85 dark:bg-slate-900/65 border border-slate-200/80 dark:border-slate-700/70 hover:border-blue-400 text-left transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                    {tr.trainNumber}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {tr.fromCode} → {tr.toCode}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate mt-0.5">
                  {tr.trainName}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center justify-between">
                  <span>{tr.type}</span>
                  <span className="font-mono tabular-nums">
                    {tr.departureIst} · {tr.stopCount} stops
                  </span>
                </div>
              </button>
            ))}
          </div>

          {!dirLoading && dirResults.length < dirTotal && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setDirLoading(true);
                  searchCatalogTrains(dirQuery, {
                    type: dirType,
                    limit: 48,
                    offset: dirResults.length,
                  })
                    .then((res) => {
                      setDirResults((prev) => [...prev, ...res.results]);
                    })
                    .finally(() => setDirLoading(false));
                }}
                className="px-4 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 text-xs font-bold text-blue-700 dark:text-blue-300 transition-colors"
              >
                Load more ({(dirTotal - dirResults.length).toLocaleString('en-IN')} remaining)
              </button>
            </div>
          )}
        </section>
      )}

      {/* Graceful Upstream API Notice */}
      {noticeBanner && (
        <div className="px-4 py-3 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 flex items-start justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{noticeBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setNoticeBanner(null)}
            className="font-semibold underline shrink-0"
          >
            Hide
          </button>
        </div>
      )}

      {/* Active Live Tracking Workspace: Spot / Coach / Station */}
      <div ref={trackingSectionRef} className="scroll-mt-24 pt-1">
        {activeTab === 'spot' ? (
          <SpotTimelineView
            snapshot={snapshot}
            isVerifiedLive={isVerifiedLive}
            onOpenStation={handleOpenStation}
            onRefresh={() => void handleRefreshLive(selectedTrain.trainNumber)}
          />
        ) : activeTab === 'coach' ? (
          <CoachPositionView profile={profile} nextPlatform={nextPlatform} />
        ) : (
          <WimtStationBoardView
            stationCode={stationCode}
            onChangeStation={setStationCode}
            nowMs={nowMs}
            onOpenTrain={(tr) => handleSelectTrain(tr, true)}
          />
        )}
      </div>

      {/* Quick Navigation Popover Drawer for "More" Tab */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-end justify-center p-4"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="rt-glass w-full max-w-md rounded-3xl p-5 space-y-4 rail-enter mb-[68px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                RailTrack India Sections
              </h3>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="w-8 h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['dashboard', 'Dashboard', LayoutDashboard],
                  ['geofences', 'Geofences', CircleDot],
                  ['history', 'Playback', Route],
                  ['alerts', `Alerts${activeAlertsCount > 0 ? ` (${activeAlertsCount})` : ''}`, Bell],
                  ['users', 'Users & Roles', Users],
                  ['privacy', 'Privacy & Audit', ShieldCheck],
                ] as const
              ).map(([tabId, label, Icon]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => {
                    onNavigateTab?.(tabId);
                    setMoreOpen(false);
                  }}
                  className="min-h-[44px] px-3.5 rounded-2xl bg-white/80 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 hover:border-blue-400 text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2.5 transition-colors"
                >
                  <Icon className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
              {onToggleLang && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleLang();
                    setMoreOpen(false);
                  }}
                  className="flex-1 min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5"
                >
                  <Languages className="w-3.5 h-3.5" />
                  {lang === 'en' ? 'हिन्दी' : 'English'}
                </button>
              )}
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleTheme();
                    setMoreOpen(false);
                  }}
                  className="flex-1 min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5"
                >
                  {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {isDark ? 'Light Mode' : 'Dark Mode'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sleek Bottom Navigation Bar: Spot / Coach / Station / More */}
      <nav
        aria-label="Train tracking views"
        className="fixed bottom-0 left-0 right-0 md:left-[86px] lg:left-[248px] z-40 px-2 sm:px-6 pb-safe pointer-events-none"
      >
        <div className="pointer-events-auto max-w-4xl mx-auto mb-2.5 sm:mb-3 rounded-2xl rt-glass grid grid-cols-4 p-1.5 gap-1">
          {(
            [
              ['spot', 'Spot', TrainFront],
              ['coach', 'Coach', LayoutList],
              ['station', 'Station', Building2],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = !moreOpen && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setActiveTab(id);
                  setTimeout(() => {
                    trackingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 60);
                }}
                className={`min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all ${
                  active
                    ? 'bg-blue-100/90 dark:bg-blue-950/75 text-[#1D4ED8] dark:text-blue-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-blue-50/70 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                <span>{label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            className={`min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-all ${
              moreOpen
                ? 'bg-blue-100/90 dark:bg-blue-950/75 text-[#1D4ED8] dark:text-blue-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-blue-50/70 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <MoreHorizontal className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
