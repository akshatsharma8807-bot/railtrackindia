import { useState, useMemo } from 'react';
import {
  ArrowLeft,
  RefreshCw,
  Bookmark,
  Share2,
  LocateFixed,
  AlertTriangle,
  Building2,
  Check,
  Copy,
} from 'lucide-react';
import type { GeoFix, LiveTrainStatus, RouteStop, TrainSchedule } from '../types/rail';
import {
  formatDelayLabel,
  formatDurationMinutes,
  formatIstDate,
  formatRelativeAge,
  getIstWeekdayShort,
  haversineKm,
} from '../utils/ist';
import { getFullStationName, STATION_MAP } from '../data/railData';

interface LiveTrainViewProps {
  train: TrainSchedule;
  liveStatus: LiveTrainStatus | null;
  loadingLive: boolean;
  isSaved: boolean;
  userFix: GeoFix | null;
  locating: boolean;
  geoError: string | null;
  apiConfigured: boolean;
  onBack: () => void;
  onRefresh: () => void;
  onToggleSave: () => void;
  onOpenStations: () => void;
  onRequestLocate: () => void;
  onOpenStationBoard: (stationCode: string) => void;
  nowMs: number;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function LiveTrainView({
  train,
  liveStatus,
  loadingLive,
  isSaved,
  userFix,
  locating,
  geoError,
  apiConfigured,
  onBack,
  onRefresh,
  onToggleSave,
  onOpenStations,
  onRequestLocate,
  onOpenStationBoard,
  nowMs,
}: LiveTrainViewProps) {
  const [activeTab, setActiveTab] = useState<'timeline' | 'delays' | 'route'>('timeline');
  const [showAllPassing, setShowAllPassing] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [copiedNum, setCopiedNum] = useState(false);
  const [focusedStopCode, setFocusedStopCode] = useState<string | null>(null);

  const isVerifiedLive = Boolean(liveStatus?.verifiedLive && liveStatus?.isLive);

  // Build route stops preserving full station names.
  // When RailRadar returns full live stops (e.g. 220 stops incl. passing stations),
  // default to showing actual halts + origin/dest + verified current station, with toggle for all passing stations.
  const mergedStops: RouteStop[] = useMemo(() => {
    const base = train.stops;
    const liveStops = isVerifiedLive ? liveStatus?.stops ?? [] : [];
    const currentCode = liveStatus?.currentStationCode?.toUpperCase() ?? null;

    if (liveStops.length > 0) {
      const liveByCode = new Map<string, RouteStop>();
      for (const ls of liveStops) {
        liveByCode.set(ls.stationCode.toUpperCase(), ls);
      }

      if (base.length === 0 || showAllPassing || liveStops.length <= 25) {
        return liveStops.map((ls) => ({
          ...ls,
          stationName: getFullStationName(ls.stationCode, ls.stationName),
          isCurrent: ls.isCurrent || Boolean(currentCode && ls.stationCode.toUpperCase() === currentCode),
        }));
      }

      // Focus view: keep scheduled halts + live halts + the verified current station (even if passing)
      const baseCodeSet = new Set(base.map((b) => b.stationCode.toUpperCase()));
      const focused = liveStops.filter((ls, idx) => {
        const code = ls.stationCode.toUpperCase();
        return (
          idx === 0 ||
          idx === liveStops.length - 1 ||
          ls.isHalt === true ||
          ls.haltMinutes > 0 ||
          baseCodeSet.has(code) ||
          ls.isCurrent ||
          (currentCode !== null && code === currentCode)
        );
      });

      return (focused.length >= 2 ? focused : base.map((bs) => {
        const ls = liveByCode.get(bs.stationCode.toUpperCase());
        return ls ? { ...bs, ...ls, stationName: getFullStationName(bs.stationCode, ls.stationName || bs.stationName) } : bs;
      })).map((s) => ({
        ...s,
        stationName: getFullStationName(s.stationCode, s.stationName),
        isCurrent: s.isCurrent || Boolean(currentCode && s.stationCode.toUpperCase() === currentCode),
      }));
    }

    return base.map((bs) => ({
      ...bs,
      stationName: getFullStationName(bs.stationCode, bs.stationName),
    }));
  }, [train.stops, liveStatus, isVerifiedLive, showAllPassing]);

  const totalLiveStopsCount = isVerifiedLive ? liveStatus?.stops?.length ?? 0 : 0;
  const hasPassingStops = totalLiveStopsCount > 25 && train.stops.length > 0;

  // Verified journey progress (strictly null when live API is unavailable)
  const verifiedProgressPercent = useMemo(() => {
    if (!isVerifiedLive || mergedStops.length < 2) return null;
    const currentIdx = mergedStops.findIndex((s) => s.isCurrent);
    if (currentIdx >= 0) {
      return Math.round((currentIdx / (mergedStops.length - 1)) * 100);
    }
    const lastPassed = mergedStops.reduce((acc, s, i) => (s.hasArrived || s.hasDeparted ? i : acc), -1);
    if (lastPassed >= 0) {
      return Math.round((lastPassed / (mergedStops.length - 1)) * 100);
    }
    return null;
  }, [isVerifiedLive, mergedStops]);

  // "Inside Train?" hardware GPS nearest station computation (strictly real device GPS)
  const nearestGpsStation = useMemo(() => {
    if (!userFix || mergedStops.length === 0) return null;
    let best: { code: string; name: string; distanceKm: number } | null = null;
    for (const s of mergedStops) {
      const ref = STATION_MAP[s.stationCode];
      const lat = s.lat ?? ref?.lat;
      const lng = s.lng ?? ref?.lng;
      if (lat === undefined || lng === undefined) continue;
      const dist = haversineKm(userFix.lat, userFix.lng, lat, lng);
      if (!best || dist < best.distanceKm) {
        best = { code: s.stationCode, name: s.stationName || ref?.name || s.stationCode, distanceKm: dist };
      }
    }
    return best;
  }, [userFix, mergedStops]);

  const handleShareSms = async () => {
    const statusLine = isVerifiedLive
      ? `Verified Live: ${liveStatus?.currentLocationText || liveStatus?.currentStationName || 'En route'} (${formatDelayLabel(liveStatus?.overallDelayMinutes)})`
      : 'Scheduled IST timetable (live API status unavailable)';
    const text = `RailTrack India · ${train.trainNumber} ${train.trainName} (${train.fromCode} → ${train.toCode}) — ${statusLine}. Updated ${formatIstDate(nowMs)}.`;

    try {
      await navigator.clipboard.writeText(text);
      setShareFeedback('Copied SMS text');
      setTimeout(() => setShareFeedback(null), 2600);
    } catch {
      setShareFeedback('Opened SMS draft');
      setTimeout(() => setShareFeedback(null), 2600);
    }
    const link = document.createElement('a');
    link.href = `sms:?body=${encodeURIComponent(text)}`;
    link.click();
  };

  const todayWeekday = getIstWeekdayShort(nowMs);

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 -ml-2 inline-flex items-center gap-2 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loadingLive}
            aria-label="Refresh live status"
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loadingLive ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={onOpenStations}
            aria-label="Browse train stations"
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Building2 className="w-4 h-4" />
            <span className="hidden sm:inline">Stations</span>
          </button>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(train.trainNumber).catch(() => {});
              setCopiedNum(true);
              setTimeout(() => setCopiedNum(false), 1800);
            }}
            aria-label="Copy train number"
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {copiedNum ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span className="hidden sm:inline">{copiedNum ? 'Copied' : train.trainNumber}</span>
          </button>
          <button
            type="button"
            onClick={handleShareSms}
            aria-label="Share train status via SMS"
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {shareFeedback ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{shareFeedback ?? 'SMS'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleSave}
            aria-label={isSaved ? 'Remove train from saved' : 'Save train'}
            className={`min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border text-sm font-medium transition-colors ${
              isSaved
                ? 'bg-blue-700 border-blue-700 text-white'
                : 'bg-white dark:bg-[#121A26] border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
            <span className="hidden sm:inline">{isSaved ? 'Saved' : 'Save'}</span>
          </button>
        </div>
      </div>

      {/* Header Summary Card */}
      <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono text-sm font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                {train.trainNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span>{train.type}</span>
              <span aria-hidden="true">·</span>
              <span>{formatIstDate(nowMs)}</span>
            </div>

            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 mt-1">
              {train.trainName}
            </h1>

            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5">
              <span>{getFullStationName(train.fromCode, train.fromName)}</span>{' '}
              <span className="font-mono text-xs text-slate-500">({train.fromCode})</span>
              <span className="mx-2 text-slate-400">→</span>
              <span>{getFullStationName(train.toCode, train.toName)}</span>{' '}
              <span className="font-mono text-xs text-slate-500">({train.toCode})</span>
              {train.totalDistanceKm > 0 && (
                <>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="font-mono tabular-nums">{train.totalDistanceKm} km</span>
                </>
              )}
              {train.durationMinutes > 0 && (
                <>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="font-mono tabular-nums">{formatDurationMinutes(train.durationMinutes)}</span>
                </>
              )}
            </p>

            {/* Running Days */}
            {train.runningDays.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mt-3" aria-label="Running days">
                {WEEKDAYS.map((day) => {
                  const runs = train.runningDays.includes(day);
                  const isToday = day === todayWeekday;
                  return (
                    <span
                      key={day}
                      className={`font-mono text-[11px] px-2 py-0.5 rounded-md border ${
                        runs
                          ? isToday
                            ? 'bg-blue-700 border-blue-700 text-white font-semibold'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                          : 'bg-transparent border-slate-200/70 dark:border-slate-800 text-slate-400 dark:text-slate-600 line-through'
                      }`}
                    >
                      {day}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Verification Summary */}
          <div className="shrink-0 lg:text-right">
            <div
              className={`text-sm font-semibold ${
                isVerifiedLive
                  ? (liveStatus?.overallDelayMinutes ?? 0) > 15
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              {isVerifiedLive
                ? formatDelayLabel(liveStatus?.overallDelayMinutes)
                : loadingLive
                  ? 'Checking Live API...'
                  : 'Scheduled IST Only'}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-xs lg:ml-auto">
              {isVerifiedLive
                ? liveStatus?.currentStationName || liveStatus?.currentStationCode
                  ? `At ${getFullStationName(liveStatus.currentStationCode, liveStatus.currentStationName)}${liveStatus.currentStationCode ? ` (${liveStatus.currentStationCode})` : ''}`
                  : liveStatus?.currentLocationText || 'Verified live running status'
                : liveStatus?.statusMessage ||
                  (apiConfigured
                    ? 'Live tracking data currently unavailable.'
                    : 'Live tracking data currently unavailable — configure RAIL_API_KEY in Secrets.')}
            </p>
            <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
              {liveStatus?.fetchedAtMs ? `Synced ${formatRelativeAge(liveStatus.fetchedAtMs, nowMs)} (${liveStatus.fetchedAtIst})` : 'Not synced yet'}
            </p>
          </div>
        </div>

        {/* Service Exceptions from Live API */}
        {isVerifiedLive && liveStatus && liveStatus.exceptions.length > 0 && (
          <div className="mt-4 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 flex items-start gap-2.5 text-sm text-red-800 dark:text-red-300">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="space-y-1">
              {liveStatus.exceptions.map((ex, i) => (
                <p key={i}>
                  <span className="font-semibold capitalize">{ex.type}:</span> {ex.message}
                  {ex.stationCode ? ` (${ex.stationCode})` : ''}
                </p>
              ))}
            </div>
          </div>
        )}

        {/* Verified Journey Progress Bar */}
        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-medium text-slate-700 dark:text-slate-300">Journey Progress</span>
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {verifiedProgressPercent !== null
                ? `${verifiedProgressPercent}% (API verified)`
                : 'Awaiting verified live position'}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            {verifiedProgressPercent !== null && (
              <div
                className="h-full bg-blue-700 dark:bg-blue-400 rounded-full transition-all duration-300"
                style={{ width: `${verifiedProgressPercent}%` }}
              />
            )}
          </div>
          {(() => {
            const isCancelled = Boolean(
              isVerifiedLive &&
                liveStatus?.exceptions.some((ex) => ex.type.toLowerCase().includes('cancel'))
            );
            const currentIdx = isVerifiedLive ? mergedStops.findIndex((s) => s.isCurrent) : -1;
            const prevStop = isVerifiedLive && currentIdx > 0 ? mergedStops[currentIdx - 1] : null;
            const currentStop = currentIdx >= 0 ? mergedStops[currentIdx] : null;
            const nextStop =
              isVerifiedLive && currentIdx >= 0 && currentIdx < mergedStops.length - 1
                ? mergedStops[currentIdx + 1]
                : null;
            const destStop = mergedStops[mergedStops.length - 1] ?? null;
            const totalKm =
              train.totalDistanceKm > 0
                ? train.totalDistanceKm
                : destStop?.distanceKm ?? 0;
            const coveredKm = isVerifiedLive && currentStop ? currentStop.distanceKm : null;
            const remainingKm =
              coveredKm !== null && totalKm > 0 ? Math.max(0, totalKm - coveredKm) : null;

            return (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-4 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-100 dark:border-slate-800/80">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Running Status</div>
                  <div
                    className={`font-semibold mt-0.5 ${
                      isCancelled
                        ? 'text-red-600 dark:text-red-400'
                        : isVerifiedLive
                          ? (liveStatus?.overallDelayMinutes ?? 0) > 15
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isCancelled
                      ? 'Cancelled'
                      : isVerifiedLive
                        ? formatDelayLabel(liveStatus?.overallDelayMinutes)
                        : 'Scheduled IST Only'}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-100 dark:border-slate-800/80">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Previous Station</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                    {prevStop ? `${prevStop.stationCode} · ${prevStop.actualDeparture || prevStop.scheduledDeparture}` : '—'}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-100 dark:border-slate-800/80">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Next Station</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                    {isVerifiedLive && nextStop
                      ? `${nextStop.stationCode} · ${nextStop.actualArrival || nextStop.scheduledArrival}`
                      : liveStatus?.nextStationCode || '—'}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-100 dark:border-slate-800/80">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isVerifiedLive ? 'Destination ETA' : 'Scheduled Arrival'}
                  </div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                    {destStop
                      ? `${destStop.actualArrival || destStop.scheduledArrival} IST`
                      : '—'}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-100 dark:border-slate-800/80">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Distance (Rem. / Total)
                  </div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                    {remainingKm !== null && totalKm > 0
                      ? `${remainingKm} / ${totalKm} km`
                      : totalKm > 0
                        ? `${totalKm} km total`
                        : '—'}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* "Inside Train?" Hardware GPS Locator */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-slate-100">Inside Train?</span>{' '}
            {userFix && nearestGpsStation ? (
              <>
                Nearest stop to your GPS:{' '}
                <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                  {nearestGpsStation.code}
                </span>{' '}
                {nearestGpsStation.name} (
                <span className="font-mono tabular-nums">{nearestGpsStation.distanceKm.toFixed(1)} km</span> away, ±
                <span className="font-mono tabular-nums">{Math.round(userFix.accuracyMeters)}m</span> accuracy)
              </>
            ) : geoError ? (
              <span className="text-amber-700 dark:text-amber-400">{geoError}</span>
            ) : (
              'Use your device hardware GPS to locate the nearest station along this route.'
            )}
          </div>
          <button
            type="button"
            onClick={onRequestLocate}
            disabled={locating}
            className="min-h-[44px] px-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-blue-100 dark:hover:bg-blue-900/40 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <LocateFixed className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
            {locating ? 'Locating...' : userFix ? 'Update GPS' : 'Locate via GPS'}
          </button>
        </div>
      </section>

      {/* Segmented Tabs + Optional Passing Stations Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-xl w-fit">
          {(
            [
              ['timeline', 'Live Timeline'],
              ['delays', 'Delay & ETAs'],
              ['route', 'Complete Route'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[40px] px-4 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === id
                  ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {hasPassingStops && (
          <button
            type="button"
            onClick={() => setShowAllPassing((prev) => !prev)}
            className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-blue-500 transition-colors whitespace-nowrap"
          >
            {showAllPassing
              ? `Show Major Stops Only (${totalLiveStopsCount} shown)`
              : `Show All Passing Stations (${totalLiveStopsCount})`}
          </button>
        )}
      </div>

      {/* Interactive Proportional Route Distance Strip */}
      {mergedStops.length >= 2 && (mergedStops[mergedStops.length - 1].distanceKm || train.totalDistanceKm) > 0 && (
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Interactive Route Profile
            </span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {focusedStopCode
                ? (() => {
                    const hit = mergedStops.find((st) => st.stationCode === focusedStopCode);
                    return hit
                      ? `${getFullStationName(hit.stationCode, hit.stationName)} (${hit.stationCode}) · ${hit.distanceKm} km`
                      : `0 → ${mergedStops[mergedStops.length - 1].distanceKm || train.totalDistanceKm} km`;
                  })()
                : `Tap any stop marker · ${mergedStops.length} stops`}
            </span>
          </div>
          <div className="relative h-8 flex items-center select-none">
            <div className="absolute left-0 right-0 h-1 rounded-full bg-slate-200 dark:bg-slate-800" />
            {mergedStops.map((s, idx) => {
              const totalKm = Math.max(1, mergedStops[mergedStops.length - 1].distanceKm || train.totalDistanceKm);
              const pct = Math.min(100, Math.max(0, (s.distanceKm / totalKm) * 100));
              const isEnd = idx === 0 || idx === mergedStops.length - 1;
              const isFocused = focusedStopCode === s.stationCode;
              const isCurrent = isVerifiedLive && Boolean(s.isCurrent);
              return (
                <button
                  key={`${s.stationCode}-strip-${idx}`}
                  type="button"
                  title={`${getFullStationName(s.stationCode, s.stationName)} (${s.stationCode}) · ${s.distanceKm} km`}
                  onMouseEnter={() => setFocusedStopCode(s.stationCode)}
                  onFocus={() => setFocusedStopCode(s.stationCode)}
                  onClick={() => {
                    setFocusedStopCode(s.stationCode);
                    setActiveTab('timeline');
                    document
                      .getElementById(`stop-row-${s.stationCode}`)
                      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  style={{ left: `${pct}%` }}
                  className={`absolute -translate-x-1/2 rounded-full transition-transform duration-150 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    isCurrent
                      ? 'w-4 h-4 bg-emerald-500 ring-4 ring-emerald-500/25 z-20'
                      : isFocused
                        ? 'w-4 h-4 bg-blue-700 dark:bg-blue-400 scale-110 z-20'
                        : isEnd
                          ? 'w-3 h-3 bg-blue-700 dark:bg-blue-400 z-10'
                          : 'w-2.5 h-2.5 bg-white dark:bg-[#121A26] border-2 border-blue-600 dark:border-blue-400 hover:scale-125'
                  }`}
                />
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            <span>
              {getFullStationName(mergedStops[0].stationCode, mergedStops[0].stationName)}{' '}
              <span className="font-mono">0 km</span>
            </span>
            <span>
              {getFullStationName(
                mergedStops[mergedStops.length - 1].stationCode,
                mergedStops[mergedStops.length - 1].stationName
              )}{' '}
              <span className="font-mono">
                {mergedStops[mergedStops.length - 1].distanceKm || train.totalDistanceKm} km
              </span>
            </span>
          </div>
        </section>
      )}

      {/* Tab Content */}
      {mergedStops.length === 0 ? (
        <div className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Detailed stop timetable not cached locally
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            This train came from an API search hit. Refresh with a verified live API connection to load its stop-by-stop timeline.
          </p>
        </div>
      ) : activeTab === 'timeline' ? (
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="hidden sm:grid grid-cols-[64px_1fr_92px_92px_72px_72px] gap-3 px-5 py-3 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>KM</span>
            <span>Station</span>
            <span className="text-right">Arrival</span>
            <span className="text-right">Departure</span>
            <span className="text-right">PF</span>
            <span className="text-right">Halt</span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {mergedStops.map((s, idx) => {
              const isCurrentVerified = isVerifiedLive && Boolean(s.isCurrent);
              const isPassedVerified = isVerifiedLive && Boolean(s.hasArrived || s.hasDeparted) && !isCurrentVerified;
              const isHighlighted = focusedStopCode === s.stationCode;
              const delay = s.delayDepartureMinutes ?? s.delayArrivalMinutes;

              return (
                <button
                  id={`stop-row-${s.stationCode}`}
                  key={`${s.stationCode}-${idx}`}
                  type="button"
                  onMouseEnter={() => setFocusedStopCode(s.stationCode)}
                  onClick={() => onOpenStationBoard(s.stationCode)}
                  className={`w-full text-left px-4 sm:px-5 py-3.5 transition-colors grid grid-cols-[52px_1fr_auto] sm:grid-cols-[64px_1fr_92px_92px_72px_72px] gap-3 items-center ${
                    isCurrentVerified
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/25'
                      : isHighlighted
                        ? 'bg-blue-50/60 dark:bg-blue-950/25'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  {/* Distance */}
                  <div className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <div>{s.distanceKm}</div>
                    <div className="text-[11px] text-slate-400">D{s.day}</div>
                  </div>

                  {/* Rail Track Node + Station Name */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative flex flex-col items-center self-stretch justify-center w-4 shrink-0">
                      <span
                        className={`w-px flex-1 ${
                          idx === 0
                            ? 'bg-transparent'
                            : isPassedVerified || isCurrentVerified
                              ? 'bg-blue-600 dark:bg-blue-400'
                              : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      />
                      <span
                        className={`w-3 h-3 rounded-full border-2 shrink-0 ${
                          isCurrentVerified
                            ? 'bg-emerald-500 border-emerald-200 dark:border-emerald-900 scale-110'
                            : isPassedVerified
                              ? 'bg-blue-600 border-blue-600 dark:bg-blue-400 dark:border-blue-400'
                              : 'bg-white dark:bg-[#121A26] border-slate-400 dark:border-slate-500'
                        }`}
                      />
                      <span
                        className={`w-px flex-1 ${
                          idx === mergedStops.length - 1
                            ? 'bg-transparent'
                            : isPassedVerified
                              ? 'bg-blue-600 dark:bg-blue-400'
                              : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      />
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {getFullStationName(s.stationCode, s.stationName)}
                        </span>
                        <span className="font-mono text-xs text-blue-700 dark:text-blue-400 shrink-0">
                          {s.stationCode}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 mt-0.5">
                        {isCurrentVerified && (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            Live position
                          </span>
                        )}
                        {s.isCancelled && (
                          <span className="text-red-700 dark:text-red-400 font-semibold">Cancelled</span>
                        )}
                        {s.isDiverted && (
                          <span className="text-amber-700 dark:text-amber-400 font-semibold">Diverted</span>
                        )}
                        {isVerifiedLive && delay !== null && delay !== undefined && (
                          <span className={delay > 15 ? 'text-amber-700 dark:text-amber-400 font-mono' : 'text-emerald-700 dark:text-emerald-400 font-mono'}>
                            {formatDelayLabel(delay)}
                          </span>
                        )}
                        {!isVerifiedLive && <span>Scheduled IST</span>}
                      </div>
                    </div>
                  </div>

                  {/* Mobile Compact Right Column */}
                  <div className="sm:hidden text-right font-mono text-xs tabular-nums">
                    <div className="text-slate-900 dark:text-slate-100 font-medium">
                      {s.scheduledArrival === 'Source' ? 'Start' : s.scheduledArrival}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {s.scheduledDeparture === 'Dest' ? 'End' : s.scheduledDeparture}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      PF {isVerifiedLive && s.platform ? s.platform : '—'}
                    </div>
                  </div>

                  {/* Desktop Columns */}
                  <div className="hidden sm:block text-right font-mono text-xs tabular-nums">
                    <div className="text-slate-900 dark:text-slate-100">{s.scheduledArrival}</div>
                    {isVerifiedLive && s.actualArrival && (
                      <div className="text-emerald-700 dark:text-emerald-400">{s.actualArrival}</div>
                    )}
                  </div>

                  <div className="hidden sm:block text-right font-mono text-xs tabular-nums">
                    <div className="text-slate-900 dark:text-slate-100">{s.scheduledDeparture}</div>
                    {isVerifiedLive && s.actualDeparture && (
                      <div className="text-emerald-700 dark:text-emerald-400">{s.actualDeparture}</div>
                    )}
                  </div>

                  <div className="hidden sm:block text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                    {isVerifiedLive && s.platform ? `PF ${s.platform}` : '—'}
                  </div>

                  <div className="hidden sm:block text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {s.haltMinutes > 0 ? `${s.haltMinutes}m` : '—'}
                  </div>
                </button>
              );
            })}
          </div>
          {!isVerifiedLive && train.stops.length === 2 && (
            <p className="px-5 py-3 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              Showing verified origin and destination IST timings from the reference catalog. Intermediate halts load automatically when a valid live API response is received.
            </p>
          )}
        </section>
      ) : activeTab === 'delays' ? (
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          {!isVerifiedLive ? (
            <div className="py-10 text-center">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No verified live delay data yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
                RailTrack India never fabricates delay charts or estimated arrival offsets. Configure RAIL_API_KEY in server secrets and refresh to inspect verified station ETAs.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-left">
                    <th className="pb-2.5 font-medium">Station</th>
                    <th className="pb-2.5 font-medium text-right">Sched Arr</th>
                    <th className="pb-2.5 font-medium text-right">Actual/ETA</th>
                    <th className="pb-2.5 font-medium text-right">Delay</th>
                    <th className="pb-2.5 font-medium text-right">Platform</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {mergedStops.map((s) => {
                    const delay = s.delayArrivalMinutes ?? s.delayDepartureMinutes;
                    return (
                      <tr key={s.stationCode}>
                        <td className="py-3 pr-3">
                          <span className="font-mono text-xs text-blue-700 dark:text-blue-400 mr-2">{s.stationCode}</span>
                          <span className="text-slate-900 dark:text-slate-100">{s.stationName}</span>
                        </td>
                        <td className="py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          {s.scheduledArrival}
                        </td>
                        <td className="py-3 text-right font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                          {s.actualArrival ?? '—'}
                        </td>
                        <td className="py-3 text-right font-mono text-xs tabular-nums">
                          {formatDelayLabel(delay)}
                        </td>
                        <td className="py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          {s.platform ? `PF ${s.platform}` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-left">
                <th className="pb-2.5 font-medium">#</th>
                <th className="pb-2.5 font-medium">Station</th>
                <th className="pb-2.5 font-medium text-center">Day</th>
                <th className="pb-2.5 font-medium text-right">IST Arr</th>
                <th className="pb-2.5 font-medium text-right">IST Dep</th>
                <th className="pb-2.5 font-medium text-right">Halt</th>
                <th className="pb-2.5 font-medium text-right">Distance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {mergedStops.map((s, idx) => (
                <tr key={s.stationCode}>
                  <td className="py-3 font-mono text-xs text-slate-400 tabular-nums">{idx + 1}</td>
                  <td className="py-3 pr-3">
                    <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400 mr-2">
                      {s.stationCode}
                    </span>
                    <span className="text-slate-900 dark:text-slate-100">{s.stationName}</span>
                    {s.zone && (
                      <span className="ml-2 text-xs text-slate-400">{s.zone}</span>
                    )}
                  </td>
                  <td className="py-3 text-center font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                    {s.day}
                  </td>
                  <td className="py-3 text-right font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                    {s.scheduledArrival}
                  </td>
                  <td className="py-3 text-right font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                    {s.scheduledDeparture}
                  </td>
                  <td className="py-3 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {s.haltMinutes > 0 ? `${s.haltMinutes}m` : '—'}
                  </td>
                  <td className="py-3 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                    {s.distanceKm} km
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
