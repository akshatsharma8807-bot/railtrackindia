import { useEffect, useMemo, useState } from 'react';
import { MapPin, ArrowRight, Check } from 'lucide-react';
import {
  COACH_CLASS_META,
  type CoachClass,
  type WimtTrainProfile,
} from '../data/wimtCatalog';

const STAND_STORAGE_KEY = 'wimt_stand_coach_v1';

interface CoachPositionViewProps {
  profile: WimtTrainProfile;
  nextPlatform?: string | null;
}

function loadStandPrefs(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STAND_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function CoachPositionView({ profile, nextPlatform }: CoachPositionViewProps) {
  const [standPrefs, setStandPrefs] = useState<Record<string, string>>(() => loadStandPrefs());
  const defaultCoach =
    profile.coaches.find((c) => c.coachClass === '3A' || c.coachClass === 'CC' || c.coachClass === 'SL')?.code ??
    profile.coaches[0]?.code ??
    'ENG';

  const selectedCode = standPrefs[profile.trainNumber] ?? defaultCoach;

  useEffect(() => {
    try {
      localStorage.setItem(STAND_STORAGE_KEY, JSON.stringify(standPrefs));
    } catch {
      // ignore
    }
  }, [standPrefs]);

  const selectCoach = (code: string) => {
    setStandPrefs((prev) => ({ ...prev, [profile.trainNumber]: code }));
  };

  const selectedIndex = useMemo(
    () => Math.max(0, profile.coaches.findIndex((c) => c.code === selectedCode)),
    [profile.coaches, selectedCode]
  );

  const selectedCoach = profile.coaches[selectedIndex];

  const distanceFromEngineMeters = useMemo(() => {
    let total = 0;
    for (let i = 0; i < selectedIndex; i++) {
      total += profile.coaches[i].lengthMeters;
    }
    return Math.round(total);
  }, [profile.coaches, selectedIndex]);

  const totalTrainMeters = useMemo(
    () => Math.round(profile.coaches.reduce((sum, c) => sum + c.lengthMeters, 0)),
    [profile.coaches]
  );

  const uniqueClasses = useMemo(() => {
    const set = new Set<CoachClass>();
    profile.coaches.forEach((c) => set.add(c.coachClass));
    return Array.from(set);
  }, [profile.coaches]);

  const standPct =
    totalTrainMeters > 0 ? Math.min(100, Math.round((distanceFromEngineMeters / totalTrainMeters) * 100)) : 0;

  return (
    <div className="space-y-4 pb-24">
      {/* Header Summary Card */}
      <section className="rt-glass rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              Coach Position Layout
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {profile.coaches.length} coaches · Approx. {totalTrainMeters} m total length · Tap any coach to mark where to stand
            </p>
          </div>
          {nextPlatform && nextPlatform !== '—' && (
            <span className="font-mono text-xs font-bold text-[#1E40AF] dark:text-blue-400">
              Platform {nextPlatform}
            </span>
          )}
        </div>

        {/* Interactive Selected Coach Standing Marker Card */}
        {selectedCoach && (
          <div className="rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center font-mono font-bold shadow-sm shrink-0 ${COACH_CLASS_META[selectedCoach.coachClass].bg} ${COACH_CLASS_META[selectedCoach.coachClass].text}`}
              >
                <span className="text-sm leading-none">{selectedCoach.code}</span>
                <span className="text-[9px] opacity-85 mt-0.5">
                  {COACH_CLASS_META[selectedCoach.coachClass].short}
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E40AF] dark:text-blue-300">
                  <MapPin className="w-3.5 h-3.5" />
                  Where to stand on platform
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  Coach {selectedCoach.code} ({COACH_CLASS_META[selectedCoach.coachClass].name})
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Position <strong className="font-mono">#{selectedIndex + 1}</strong> from engine · ~
                  <strong className="font-mono">{distanceFromEngineMeters} m</strong> from front of platform
                  {selectedCoach.seats > 0 ? ` · ${selectedCoach.seats} seats/berths` : ''}
                </p>
              </div>
            </div>

            <div className="text-right text-[11px] font-medium text-[#16A34A] dark:text-emerald-400 inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              Saved for {profile.trainNumber}
            </div>
          </div>
        )}
      </section>

      {/* Horizontal Scrollable Train Rake Diagram */}
      <section className="rt-glass rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <span>Engine / Platform Front</span>
          <span className="inline-flex items-center gap-1">
            Guard / Rear
            <ArrowRight className="w-3 h-3" />
          </span>
        </div>

        <div className="overflow-x-auto pb-3 pt-2">
          <div className="inline-flex items-end gap-1.5 min-w-full px-1">
            {profile.coaches.map((coach, idx) => {
              const meta = COACH_CLASS_META[coach.coachClass];
              const isSelected = coach.code === selectedCode;
              const isEngine = coach.coachClass === 'ENG';
              return (
                <button
                  key={`${coach.code}-${idx}`}
                  type="button"
                  onClick={() => selectCoach(coach.code)}
                  className={`group relative flex flex-col items-center shrink-0 transition-transform duration-150 focus:outline-none ${
                    isSelected ? '-translate-y-2' : 'hover:-translate-y-1'
                  }`}
                >
                  {/* "Where to stand" marker */}
                  {isSelected && (
                    <span className="mb-1 text-[10px] font-bold text-[#1E40AF] dark:text-blue-400 whitespace-nowrap">
                      Stand here
                    </span>
                  )}

                  {/* Coach Body */}
                  <div
                    className={`w-[58px] sm:w-[64px] h-[54px] flex flex-col items-center justify-center border-2 transition-all shadow-sm ${
                      isEngine ? 'rounded-l-2xl rounded-r-md' : 'rounded-md'
                    } ${meta.bg} ${meta.border} ${meta.text} ${
                      isSelected ? 'ring-4 ring-blue-500/35 border-white dark:border-white scale-105' : ''
                    }`}
                  >
                    <span className="font-mono text-xs sm:text-sm font-bold leading-none">
                      {coach.code}
                    </span>
                    <span className="text-[9px] font-semibold opacity-90 mt-1">
                      {meta.short}
                    </span>
                  </div>

                  {/* Rail Wheels */}
                  <div className="flex items-center justify-between w-[42px] mt-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-700 dark:bg-slate-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-700 dark:bg-slate-400" />
                  </div>

                  {/* Sequence Index */}
                  <span className="font-mono text-[10px] text-slate-400 mt-1 tabular-nums">
                    {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Continuous Platform Line Bar */}
          <div className="mt-2 h-2 rounded-full bg-slate-200 dark:bg-slate-800 relative overflow-hidden">
            <div
              className="absolute top-0 bottom-0 w-3 bg-[#1E40AF] rounded-full transition-all duration-300"
              style={{ left: `calc(${standPct}% - 6px)` }}
            />
          </div>
          <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-1 tabular-nums">
            <span>0 m (Front)</span>
            <span>{Math.round(totalTrainMeters / 2)} m</span>
            <span>{totalTrainMeters} m (Rear)</span>
          </div>
        </div>

        {/* Color-Coded Class Legend */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          {uniqueClasses.map((cls) => {
            const meta = COACH_CLASS_META[cls];
            return (
              <div key={cls} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className={`w-3.5 h-3.5 rounded ${meta.bg}`} />
                <span>{meta.name}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
