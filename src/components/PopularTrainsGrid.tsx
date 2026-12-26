import { Star, ChevronRight, ArrowRight, Clock, CheckCircle2 } from 'lucide-react';
import { FLAGSHIP_LIST } from '../data/wimtCatalog';
import { getTrainThumbnail } from '../data/trainImages';
import { formatDelayBadge, getTodayIstIso, simulateLiveTrainStatus } from '../utils/wimtSimulation';
import type { TrainSchedule } from '../types/rail';

interface PopularTrainsGridProps {
  allTrains: TrainSchedule[];
  selectedTrainNumber: string;
  nowMs: number;
  onSelectTrain: (train: TrainSchedule) => void;
  onViewAll: () => void;
}

export function PopularTrainsGrid({
  allTrains,
  selectedTrainNumber,
  nowMs,
  onSelectTrain,
  onViewAll,
}: PopularTrainsGridProps) {
  const todayIso = getTodayIstIso(0);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-sm">
            <Star className="w-3.5 h-3.5 fill-current" />
          </div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Popular Express Trains
          </h2>
        </div>

        <button
          type="button"
          onClick={onViewAll}
          className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 inline-flex items-center gap-1 transition-colors"
        >
          View All Trains
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {FLAGSHIP_LIST.map((fp) => {
          const schedule = allTrains.find((t) => t.trainNumber === fp.trainNumber);
          const simDelay = schedule
            ? simulateLiveTrainStatus(schedule, todayIso, nowMs).overallDelayMinutes
            : fp.baseDelayMinutes;
          const badge = formatDelayBadge(simDelay);
          const active = selectedTrainNumber === fp.trainNumber;

          return (
            <button
              key={fp.trainNumber}
              type="button"
              onClick={() => {
                if (schedule) onSelectTrain(schedule);
              }}
              className={`rt-glass group rounded-2xl p-2.5 sm:p-3 flex items-center justify-between gap-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_rgba(29,78,216,0.14)] ${
                active
                  ? 'ring-2 ring-blue-500/70'
                  : 'hover:border-blue-300/80 dark:hover:border-blue-500/40'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-[78px] sm:w-[92px] h-[54px] sm:h-[58px] rounded-xl overflow-hidden shrink-0 bg-slate-200 dark:bg-slate-800">
                  <img
                    src={getTrainThumbnail(fp.trainNumber, fp.type)}
                    alt={fp.trainName}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#0F2C6B] dark:text-blue-300 tabular-nums">
                      {fp.trainNumber}
                    </span>
                    <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      {fp.fromCode} → {fp.toCode}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                    {fp.trainName}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums ${
                    badge.tone === 'ontime'
                      ? 'bg-emerald-100/90 dark:bg-emerald-950/70 text-[#15803D] dark:text-emerald-300'
                      : badge.tone === 'minor'
                        ? 'bg-amber-100/90 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300'
                        : 'bg-red-100/90 dark:bg-red-950/70 text-[#DC2626] dark:text-red-300'
                  }`}
                >
                  {badge.tone === 'ontime' ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <Clock className="w-3 h-3" />
                  )}
                  {badge.label}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
