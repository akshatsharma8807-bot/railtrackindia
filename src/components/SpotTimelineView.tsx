import { useMemo, useState } from 'react';
import { TrainFront, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import {
  formatDelayBadge,
  type SimulatedStopState,
  type SimulatedTrainSnapshot,
} from '../utils/wimtSimulation';

interface SpotTimelineViewProps {
  snapshot: SimulatedTrainSnapshot;
  isVerifiedLive: boolean;
  onOpenStation: (stationCode: string) => void;
  onRefresh: () => void;
}

function delayTextClass(delayMinutes: number): string {
  const { tone } = formatDelayBadge(delayMinutes);
  if (tone === 'ontime') return 'text-[#16A34A] dark:text-emerald-400';
  if (tone === 'minor') return 'text-amber-600 dark:text-amber-400';
  return 'text-[#DC2626] dark:text-red-400';
}

export function SpotTimelineView({
  snapshot,
  isVerifiedLive,
  onOpenStation,
}: SpotTimelineViewProps) {
  const [showNonStopping, setShowNonStopping] = useState(false);

  const nonStoppingCount = useMemo(
    () => snapshot.stops.filter((s) => !s.isHalt).length,
    [snapshot.stops]
  );

  // Build visible list while preserving real original indices for accurate live train placement
  const visibleStops = useMemo(() => {
    return snapshot.stops
      .map((stop, origIdx) => ({ stop, origIdx }))
      .filter(({ stop, origIdx }) => {
        if (showNonStopping) return true;
        if (stop.isHalt) return true;
        if (origIdx === 0 || origIdx === snapshot.stops.length - 1) return true;
        if (origIdx === snapshot.lastDepartedIndex) return true;
        return false;
      });
  }, [snapshot.stops, snapshot.lastDepartedIndex, showNonStopping]);

  // Determine which visible segment currently holds the moving train marker
  const activeSegmentIdx = useMemo(() => {
    if (snapshot.overallState !== 'running') return -1;
    const depIdx = snapshot.lastDepartedIndex;
    for (let i = 0; i < visibleStops.length - 1; i++) {
      if (visibleStops[i].origIdx <= depIdx && visibleStops[i + 1].origIdx > depIdx) {
        return i;
      }
    }
    return Math.max(0, visibleStops.length - 2);
  }, [visibleStops, snapshot.lastDepartedIndex, snapshot.overallState]);

  const stopPctInsideSegment = useMemo(() => {
    if (activeSegmentIdx < 0 || !visibleStops[activeSegmentIdx + 1]) return 0.5;
    const a = visibleStops[activeSegmentIdx].stop;
    const b = visibleStops[activeSegmentIdx + 1].stop;
    const fullA = snapshot.stops[snapshot.lastDepartedIndex];
    const fullB = snapshot.stops[snapshot.nextStopIndex];
    if (!fullA || !fullB) return snapshot.betweenProgress;
    const currentKm =
      fullA.distanceKm + (fullB.distanceKm - fullA.distanceKm) * snapshot.betweenProgress;
    const span = Math.max(1, b.distanceKm - a.distanceKm);
    return Math.min(0.88, Math.max(0.12, (currentKm - a.distanceKm) / span));
  }, [activeSegmentIdx, visibleStops, snapshot]);

  return (
    <div className="space-y-3 pb-24">
      {/* Controls & Source Notice Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          {isVerifiedLive ? (
            <span className="font-semibold text-[#16A34A] dark:text-emerald-400">
              Verified live provider telemetry
            </span>
          ) : (
            <span>
              Simulated live movement · Configure <span className="font-mono">RAIL_API_KEY</span> for live feed
            </span>
          )}
        </div>

        {nonStoppingCount > 0 && (
          <button
            type="button"
            onClick={() => setShowNonStopping((v) => !v)}
            className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-xs font-semibold text-[#1E40AF] dark:text-blue-400 inline-flex items-center gap-1.5 transition-colors"
          >
            {showNonStopping ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Hide non-stopping ({nonStoppingCount})
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                Show non-stopping stations ({nonStoppingCount})
              </>
            )}
          </button>
        )}
      </div>

      {/* Main Crisp Glassmorphic Timeline Card */}
      <section className="rt-glass rounded-3xl overflow-hidden">
        {/* Column Headers */}
        <div className="grid grid-cols-[62px_36px_1fr_76px] sm:grid-cols-[72px_40px_1fr_92px_92px] gap-2 px-3 sm:px-5 py-3 bg-blue-50/60 dark:bg-slate-900/60 border-b border-slate-200/70 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
          <span>Arrival</span>
          <span className="text-center">Track</span>
          <span>Station &amp; Day</span>
          <span className="text-right">Depart</span>
          <span className="hidden sm:block text-right">Status</span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
          {visibleStops.map(({ stop }: { stop: SimulatedStopState }, idx) => {
            const isPassed = stop.state === 'passed';
            const isFirst = idx === 0;
            const isLast = idx === visibleStops.length - 1;
            const hasTrainInSegment = idx === activeSegmentIdx;
            const isArrDelayed =
              stop.scheduledArrival !== 'Source' &&
              stop.expectedArrival !== stop.scheduledArrival &&
              stop.delayMinutes > 0;
            const isDepDelayed =
              stop.scheduledDeparture !== 'Dest' &&
              stop.expectedDeparture !== stop.scheduledDeparture &&
              stop.delayMinutes > 0;
            const badge = formatDelayBadge(stop.delayMinutes);

            return (
              <div
                key={`${stop.stationCode}-${idx}`}
                className={`relative grid grid-cols-[62px_36px_1fr_76px] sm:grid-cols-[72px_40px_1fr_92px_92px] gap-2 px-3 sm:px-5 items-stretch transition-colors ${
                  isPassed
                    ? 'bg-slate-50/40 dark:bg-slate-900/20'
                    : 'bg-white dark:bg-[#121A26] hover:bg-blue-50/30 dark:hover:bg-blue-950/20'
                }`}
              >
                {/* Arrival Time (Scheduled struck through if delayed) */}
                <div
                  className={`py-3.5 flex flex-col justify-center font-mono text-xs tabular-nums ${
                    isPassed ? 'opacity-65' : ''
                  }`}
                >
                  {stop.scheduledArrival === 'Source' ? (
                    <span className="text-[11px] font-sans text-slate-400">Start</span>
                  ) : (
                    <>
                      <span
                        className={`font-bold ${
                          isArrDelayed
                            ? delayTextClass(stop.delayMinutes)
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {stop.expectedArrival}
                      </span>
                      {isArrDelayed && (
                        <span className="text-[10px] text-slate-400 line-through">
                          {stop.scheduledArrival}
                        </span>
                      )}
                    </>
                  )}
                </div>

                {/* Continuous Vertical Track Line + Dot + Animated Live Train Marker */}
                <div className="relative flex flex-col items-center">
                  {/* Top track half */}
                  <div
                    className={`w-[3px] flex-1 ${
                      isFirst
                        ? 'bg-transparent'
                        : isPassed || hasTrainInSegment || idx <= activeSegmentIdx
                          ? 'bg-[#1D4ED8]'
                          : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  />

                  {/* Station Node Dot */}
                  <span
                    className={`relative z-10 shrink-0 rounded-full ${
                      !stop.isHalt
                        ? isPassed
                          ? 'w-2 h-2 bg-[#1D4ED8]/70'
                          : 'w-2 h-2 bg-white dark:bg-[#121A26] border border-slate-400'
                        : isPassed
                          ? 'w-3.5 h-3.5 bg-[#1D4ED8] border-2 border-blue-200 dark:border-blue-900'
                          : 'w-3.5 h-3.5 bg-white dark:bg-[#121A26] border-[2.5px] border-[#1D4ED8]'
                    }`}
                  />

                  {/* Bottom track half */}
                  <div
                    className={`w-[3px] flex-1 ${
                      isLast
                        ? 'bg-transparent'
                        : isPassed && !hasTrainInSegment
                          ? 'bg-[#1D4ED8]'
                          : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  />

                  {/* Glowing / Pulsing Animated Live Train Marker accurately positioned between stations */}
                  {hasTrainInSegment && (
                    <div
                      className="absolute left-1/2 -translate-x-1/2 z-20 pointer-events-none"
                      style={{
                        top: `calc(50% + ${Math.round(stopPctInsideSegment * 56)}px)`,
                      }}
                    >
                      <div className="relative flex items-center justify-center">
                        <span className="absolute w-9 h-9 rounded-full bg-blue-500/30 animate-ping" />
                        <div
                          className="relative w-8 h-8 rounded-full bg-[#1E40AF] text-white flex items-center justify-center shadow-lg shadow-blue-700/40 ring-2 ring-white dark:ring-[#121A26]"
                          title={snapshot.summaryText}
                        >
                          <TrainFront className="w-4 h-4" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Station Info */}
                <button
                  type="button"
                  onClick={() => onOpenStation(stop.stationCode)}
                  className={`py-3.5 text-left min-w-0 flex flex-col justify-center group ${
                    isPassed ? 'opacity-70' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    <span
                      className={`leading-snug group-hover:text-[#1D4ED8] dark:group-hover:text-blue-400 transition-colors ${
                        stop.isHalt
                          ? 'text-sm font-bold text-slate-900 dark:text-slate-100'
                          : 'text-xs font-medium text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {stop.stationName}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {stop.stationCode}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    <span className="font-mono tabular-nums">{stop.distanceKm} km</span>
                    <span>·</span>
                    <span className="font-mono">Day {stop.day}</span>
                    {stop.isHalt && stop.haltMinutes > 0 && (
                      <>
                        <span>·</span>
                        <span>{stop.haltMinutes} min halt</span>
                      </>
                    )}
                    {stop.isHalt && stop.platform && stop.platform !== '—' && (
                      <>
                        <span>·</span>
                        <span className="font-mono font-bold text-[#1E40AF] dark:text-blue-400">
                          PF {stop.platform}
                        </span>
                      </>
                    )}
                    {!stop.isHalt && <span>· Non-stopping</span>}
                  </div>

                  {/* Mobile inline delay status */}
                  {stop.isHalt && (
                    <div className={`sm:hidden text-[11px] font-semibold mt-0.5 ${delayTextClass(stop.delayMinutes)}`}>
                      {badge.label}
                    </div>
                  )}
                </button>

                {/* Departure Time */}
                <div
                  className={`py-3.5 flex flex-col justify-center items-end font-mono text-xs tabular-nums ${
                    isPassed ? 'opacity-65' : ''
                  }`}
                >
                  {stop.scheduledDeparture === 'Dest' ? (
                    <span className="text-[11px] font-sans text-slate-400">End</span>
                  ) : (
                    <>
                      <span
                        className={`font-bold ${
                          isDepDelayed
                            ? delayTextClass(stop.delayMinutes)
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {stop.expectedDeparture}
                      </span>
                      {isDepDelayed && (
                        <span className="text-[10px] text-slate-400 line-through">
                          {stop.scheduledDeparture}
                        </span>
                      )}
                    </>
                  )}
                </div>

                {/* Desktop Delay Status Column */}
                <div
                  className={`hidden sm:flex py-3.5 flex-col justify-center items-end text-xs font-bold tabular-nums ${delayTextClass(
                    stop.delayMinutes
                  )}`}
                >
                  {stop.isHalt ? badge.label : <span className="text-slate-400 font-normal">Pass</span>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Prominent Bottom Live Status Summary Bar */}
      <div className="sticky bottom-[84px] md:bottom-[86px] z-30">
        <div className="rounded-2xl bg-gradient-to-r from-[#0F2C6B] via-[#1E40AF] to-[#1D4ED8] text-white px-4 py-3 shadow-xl shadow-blue-950/25 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              {snapshot.overallState === 'running' && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  snapshot.overallDelayMinutes === 0
                    ? 'bg-[#16A34A]'
                    : snapshot.overallDelayMinutes < 30
                      ? 'bg-amber-400'
                      : 'bg-red-400'
                }`}
              />
            </span>
            <p className="text-xs sm:text-sm font-semibold leading-snug">
              {snapshot.summaryText}
            </p>
          </div>
          {snapshot.stops[snapshot.nextStopIndex] && (
            <button
              type="button"
              onClick={() => onOpenStation(snapshot.stops[snapshot.nextStopIndex].stationCode)}
              className="text-xs font-semibold text-blue-100 hover:text-white inline-flex items-center gap-1 shrink-0"
            >
              Board
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
