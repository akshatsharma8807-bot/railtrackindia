import { useState } from 'react';
import { RefreshCw, Trash2, Bell, Plus, Bookmark, ChevronRight } from 'lucide-react';
import type { AlertRule, LiveTrainStatus, SavedTrainRecord, TrainSchedule } from '../types/rail';
import { getFullStationName, LOCAL_TRAINS } from '../data/railData';
import { formatDelayLabel, formatRelativeAge } from '../utils/ist';

interface SavedAndAlertsViewProps {
  savedTrains: SavedTrainRecord[];
  alerts: AlertRule[];
  verifiedLiveMap: Record<string, LiveTrainStatus>;
  syncingSaved: boolean;
  apiConfigured: boolean;
  nowMs: number;
  onSyncSaved: () => void;
  onRemoveSaved: (trainNumber: string) => void;
  onOpenTrain: (train: TrainSchedule) => void;
  onAddAlert: (rule: Omit<AlertRule, 'id' | 'createdAtMs'>) => void;
  onToggleAlert: (id: string) => void;
  onDeleteAlert: (id: string) => void;
}

export function SavedAndAlertsView({
  savedTrains,
  alerts,
  verifiedLiveMap,
  syncingSaved,
  apiConfigured,
  nowMs,
  onSyncSaved,
  onRemoveSaved,
  onOpenTrain,
  onAddAlert,
  onToggleAlert,
  onDeleteAlert,
}: SavedAndAlertsViewProps) {
  const [alertTrain, setAlertTrain] = useState(savedTrains[0]?.trainNumber ?? LOCAL_TRAINS[0].trainNumber);
  const [thresholdMin, setThresholdMin] = useState(15);

  const handleCreateAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const match =
      savedTrains.find((t) => t.trainNumber === alertTrain) ??
      LOCAL_TRAINS.find((t) => t.trainNumber === alertTrain);
    if (!match) return;
    onAddAlert({
      trainNumber: match.trainNumber,
      trainName: match.trainName,
      thresholdDelayMinutes: thresholdMin,
      enabled: true,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Saved Trains &amp; Alerts
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Stored locally on this device. Auto-syncs up to 5 saved trains to protect free API quotas.
          </p>
        </div>

        <button
          type="button"
          onClick={onSyncSaved}
          disabled={syncingSaved || savedTrains.length === 0 || !apiConfigured}
          className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <RefreshCw className={`w-4 h-4 ${syncingSaved ? 'animate-spin' : ''}`} />
          {syncingSaved ? 'Syncing...' : 'Sync Saved (max 5)'}
        </button>
      </div>

      {/* Saved Trains */}
      <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            My Saved Trains ({savedTrains.length})
          </h2>
          {savedTrains.length > 5 && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Auto-syncs top 5 only
            </span>
          )}
        </div>

        {savedTrains.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <Bookmark className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No saved trains yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              Tap Save inside any train&apos;s Live Status screen to keep quick access and quota-safe live syncing here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {savedTrains.map((rec) => {
              const live = verifiedLiveMap[rec.trainNumber] ?? rec.lastLiveStatus ?? null;
              const isVerified = Boolean(live?.verifiedLive && live?.isLive);
              const local = LOCAL_TRAINS.find((t) => t.trainNumber === rec.trainNumber);

              return (
                <div
                  key={rec.trainNumber}
                  className="px-5 py-3.5 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onOpenTrain(
                        local ?? {
                          trainNumber: rec.trainNumber,
                          trainName: rec.trainName,
                          type: 'Express',
                          fromCode: rec.fromCode,
                          fromName: rec.fromCode,
                          toCode: rec.toCode,
                          toName: rec.toCode,
                          runningDays: [],
                          totalDistanceKm: 0,
                          durationMinutes: 0,
                          stops: live?.stops ?? [],
                          source: isVerified ? 'api-live' : 'api-search',
                        }
                      )
                    }
                    className="flex-1 min-w-0 text-left flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                          {rec.trainNumber}
                        </span>
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {rec.trainName}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {getFullStationName(rec.fromCode)} ({rec.fromCode}) → {getFullStationName(rec.toCode)} ({rec.toCode})
                        {' · '}
                        {isVerified
                          ? `${formatDelayLabel(live?.overallDelayMinutes)} · ${formatRelativeAge(live?.fetchedAtMs, nowMs)}`
                          : 'Scheduled IST only'}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemoveSaved(rec.trainNumber)}
                    aria-label={`Remove ${rec.trainNumber} from saved trains`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Delay Alerts */}
      <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            Delay Threshold Alerts
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Alerts evaluate strictly against verified live API delay readings — never simulated notifications.
          </p>
        </div>

        <form onSubmit={handleCreateAlert} className="grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-3">
          <select
            value={alertTrain}
            onChange={(e) => setAlertTrain(e.target.value)}
            aria-label="Select train for delay alert"
            className="min-h-[48px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
          >
            {LOCAL_TRAINS.map((t) => (
              <option key={t.trainNumber} value={t.trainNumber}>
                {t.trainNumber} — {t.trainName}
              </option>
            ))}
          </select>

          <select
            value={thresholdMin}
            onChange={(e) => setThresholdMin(Number(e.target.value))}
            aria-label="Delay threshold in minutes"
            className="min-h-[48px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100"
          >
            <option value={15}>Delay &gt; 15 min</option>
            <option value={30}>Delay &gt; 30 min</option>
            <option value={60}>Delay &gt; 60 min</option>
          </select>

          <button
            type="submit"
            className="min-h-[48px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Alert
          </button>
        </form>

        {alerts.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
            No custom delay alert rules configured.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800">
            {alerts.map((rule) => {
              const live = verifiedLiveMap[rule.trainNumber];
              const triggered =
                rule.enabled &&
                Boolean(live?.verifiedLive && live?.isLive) &&
                (live?.overallDelayMinutes ?? 0) > rule.thresholdDelayMinutes;

              return (
                <div key={rule.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      <span className="font-mono text-blue-700 dark:text-blue-400 mr-2">
                        {rule.trainNumber}
                      </span>
                      {rule.trainName}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Trigger when delay &gt; <span className="font-mono">{rule.thresholdDelayMinutes}m</span>
                      {triggered && (
                        <span className="ml-2 text-amber-700 dark:text-amber-400 font-semibold">
                          Triggered ({formatDelayLabel(live?.overallDelayMinutes)})
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleAlert(rule.id)}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                        rule.enabled
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {rule.enabled ? 'On' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAlert(rule.id)}
                      aria-label="Delete alert"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
