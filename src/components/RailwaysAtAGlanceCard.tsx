import { TrainFront, Building2, Clock, TrendingUp } from 'lucide-react';
import { IndianLandmarksSilhouette } from './IndianRailwaysVisuals';

interface RailwaysAtAGlanceCardProps {
  onTimePercent: number;
  runningTrainsCount?: number;
  stationsCount?: number;
}

export function RailwaysAtAGlanceCard({
  onTimePercent,
  runningTrainsCount = 13567,
  stationsCount = 7349,
}: RailwaysAtAGlanceCardProps) {
  return (
    <aside className="rt-glass rounded-[24px] p-5 flex flex-col justify-between relative overflow-hidden min-h-[300px]">
      {/* Subtle pale India outline accent behind top stats */}
      <svg
        viewBox="0 0 120 130"
        className="absolute -right-5 top-8 w-36 h-40 text-blue-200/55 dark:text-blue-500/12 pointer-events-none"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M48 6L60 12L66 22L74 28L79 34L95 34L109 42L112 51L98 56L90 51L82 58L79 69L71 77L64 89L59 105L53 107L48 93L41 79L32 69L26 58L17 53L21 42L29 38L36 30L41 20L48 6Z" />
      </svg>

      <div className="relative z-10 space-y-5">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#0F2C6B] dark:text-slate-100 leading-tight">
              Indian Railways
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">At a Glance</p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-100 to-blue-50 dark:from-blue-950/80 dark:to-blue-900/40 text-blue-700 dark:text-blue-300 flex items-center justify-center shadow-sm shrink-0">
              <TrainFront className="w-5 h-5" />
            </div>
            <div>
              <div className="font-mono text-2xl font-bold tracking-tight text-[#0B2A6B] dark:text-white tabular-nums leading-none">
                {runningTrainsCount.toLocaleString('en-IN')}
              </div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                Trains Running
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-100 to-emerald-50 dark:from-emerald-950/80 dark:to-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shadow-sm shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="font-mono text-2xl font-bold tracking-tight text-[#0B2A6B] dark:text-white tabular-nums leading-none">
                {stationsCount.toLocaleString('en-IN')}
              </div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                Stations
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-100 to-amber-50 dark:from-amber-950/80 dark:to-amber-900/40 text-amber-600 dark:text-amber-300 flex items-center justify-center shadow-sm shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="font-mono text-2xl font-bold tracking-tight text-[#0B2A6B] dark:text-white tabular-nums leading-none">
                {onTimePercent}%
              </div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                On-Time Performance
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle Landmark Skyline Footer */}
      <div className="relative -mx-5 -mb-5 mt-6 h-[74px] text-blue-600/35 dark:text-blue-400/20 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-t from-blue-100/75 via-blue-50/20 to-transparent dark:from-blue-950/55 dark:via-transparent" />
        <IndianLandmarksSilhouette className="absolute bottom-0 left-0 right-0 w-full h-full" />
      </div>
    </aside>
  );
}
