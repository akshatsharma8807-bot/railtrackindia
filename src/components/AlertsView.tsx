import { useMemo, useState } from 'react';
import {
  BellRing,
  Plus,
  TrainFront,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Trash2,
  Check,
  RotateCcw,
  Building2,
  Star,
} from 'lucide-react';
import { getAllSearchableTrains } from '../data/wimtCatalog';
import { formatIstDateTime } from '../services/trackingApi';
import type { TrainSchedule } from '../types/rail';
import type {
  TrainAlertCategory,
  TrainAlertRule,
  TrainLiveAlert,
} from '../utils/trainAlerts';

interface AlertsViewProps {
  trainAlerts: TrainLiveAlert[];
  rules: TrainAlertRule[];
  acknowledgedIds: string[];
  onAddRule: (trainNumber: string, thresholdMinutes: number) => void;
  onDeleteRule: (ruleId: string) => void;
  onAcknowledge: (alertId: string) => void;
  onRestoreAllAcknowledged: () => void;
  onTrackTrain: (train: TrainSchedule) => void;
}

type AlertFilter = 'all' | 'delays' | TrainAlertCategory;

export function AlertsView({
  trainAlerts,
  rules,
  acknowledgedIds,
  onAddRule,
  onDeleteRule,
  onAcknowledge,
  onRestoreAllAcknowledged,
  onTrackTrain,
}: AlertsViewProps) {
  const allTrains = useMemo(() => getAllSearchableTrains(), []);
  const [filter, setFilter] = useState<AlertFilter>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedTrainNum, setSelectedTrainNum] = useState('12951');
  const [thresholdMinutes, setThresholdMinutes] = useState(15);

  const ackSet = useMemo(() => new Set(acknowledgedIds), [acknowledgedIds]);

  const stats = useMemo(() => {
    const active = trainAlerts.filter((a) => !ackSet.has(a.id)).length;
    const major = trainAlerts.filter((a) => a.delayMinutes >= 30).length;
    const minor = trainAlerts.filter((a) => a.delayMinutes > 0 && a.delayMinutes < 30).length;
    const ontime = trainAlerts.filter((a) => a.delayMinutes <= 0 && a.category !== 'platform').length;
    return { active, major, minor, ontime };
  }, [trainAlerts, ackSet]);

  const filtered = useMemo(() => {
    return trainAlerts.filter((a) => {
      if (filter === 'all') return true;
      if (filter === 'delays') return a.delayMinutes > 0;
      if (filter === 'watchlist') return a.isCustomRule;
      return a.category === filter;
    });
  }, [trainAlerts, filter]);

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    onAddRule(selectedTrainNum, thresholdMinutes);
    setShowAddForm(false);
    setFilter('watchlist');
  };

  return (
    <div className="space-y-5 pb-12 rail-enter">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F2C6B] dark:text-slate-100 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 text-white flex items-center justify-center shadow-sm">
              <BellRing className="w-4 h-4" />
            </span>
            Train Live Alerts
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            Real-time delay alerts, platform assignments, on-time running updates, and custom train watch rules.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {acknowledgedIds.length > 0 && (
            <button
              type="button"
              onClick={onRestoreAllAcknowledged}
              className="min-h-[42px] px-3.5 rounded-xl bg-white/85 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:border-blue-400 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore ({acknowledgedIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="rt-cta min-h-[42px] px-4 rounded-xl text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-all"
          >
            <Plus className="w-4 h-4" />
            Add Train Alert
          </button>
        </div>
      </div>

      {/* Add Custom Train Alert Rule Panel */}
      {showAddForm && (
        <form
          onSubmit={handleCreateRule}
          className="rt-glass rounded-3xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[1fr_200px_auto] gap-3 items-end rail-enter"
        >
          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Select Train
            </span>
            <select
              value={selectedTrainNum}
              onChange={(e) => setSelectedTrainNum(e.target.value)}
              className="w-full h-[44px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            >
              {allTrains.slice(0, 80).map((tr) => (
                <option key={tr.trainNumber} value={tr.trainNumber}>
                  {tr.trainNumber} — {tr.trainName} ({tr.fromCode} → {tr.toCode})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Alert Condition
            </span>
            <select
              value={thresholdMinutes}
              onChange={(e) => setThresholdMinutes(Number(e.target.value))}
              className="w-full h-[44px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value={0}>Any status update</option>
              <option value={5}>Delayed ≥ 5 min</option>
              <option value={15}>Delayed ≥ 15 min</option>
              <option value={30}>Delayed ≥ 30 min</option>
              <option value={60}>Delayed ≥ 60 min</option>
            </select>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rt-cta h-[44px] px-5 rounded-xl text-white text-xs font-bold whitespace-nowrap"
            >
              Save Alert
            </button>
          </div>
        </form>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            ['Active Alerts', stats.active, 'text-[#0F2C6B] dark:text-white', BellRing, 'bg-blue-100/80 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300'],
            ['Major Delays (30m+)', stats.major, 'text-[#DC2626] dark:text-red-400', AlertTriangle, 'bg-red-100/80 dark:bg-red-950/70 text-[#DC2626] dark:text-red-300'],
            ['Minor Delays (1–29m)', stats.minor, 'text-amber-600 dark:text-amber-400', Clock, 'bg-amber-100/80 dark:bg-amber-950/70 text-amber-600 dark:text-amber-300'],
            ['Running On Time', stats.ontime, 'text-[#15803D] dark:text-emerald-400', CheckCircle2, 'bg-emerald-100/80 dark:bg-emerald-950/70 text-[#15803D] dark:text-emerald-300'],
          ] as const
        ).map(([label, val, valTone, Icon, iconBg]) => (
          <div key={label} className="rt-glass rounded-2xl p-4 flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className={`font-mono text-2xl font-bold tabular-nums leading-none ${valTone}`}>
                {val}
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 truncate">
                {label}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 rt-glass rounded-2xl overflow-x-auto w-fit max-w-full">
        {(
          [
            ['all', `All (${trainAlerts.length})`],
            ['delays', 'Delays'],
            ['major_delay', 'Major (30m+)'],
            ['platform', 'Platform'],
            ['ontime', 'On Time'],
            ['watchlist', `My Watchlist (${rules.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              filter === id
                ? 'rt-cta text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-blue-50/70 dark:hover:bg-slate-800/70'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Live Train Alerts Feed */}
      <section className="rt-glass rounded-3xl divide-y divide-slate-200/70 dark:divide-slate-800/80 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <TrainFront className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No train alerts matching this filter
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {filter === 'watchlist'
                ? 'Click "Add Train Alert" above to monitor a specific train number.'
                : 'Switch to All to see live alerts across all running trains.'}
            </p>
          </div>
        ) : (
          filtered.map((a) => {
            const isAck = ackSet.has(a.id);
            const schedule = allTrains.find((t) => t.trainNumber === a.trainNumber);
            const pillClass =
              a.severity === 'critical'
                ? 'bg-red-100 dark:bg-red-950/70 text-[#DC2626] dark:text-red-300'
                : a.severity === 'warning'
                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300'
                  : a.severity === 'info'
                    ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300'
                    : 'bg-emerald-100 dark:bg-emerald-950/70 text-[#15803D] dark:text-emerald-300';

            return (
              <div
                key={a.id}
                className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-opacity ${
                  isAck ? 'opacity-60' : ''
                }`}
              >
                <div className="min-w-0 flex items-start gap-3.5">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 ${
                      a.category === 'platform'
                        ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300'
                        : a.severity === 'critical'
                          ? 'bg-red-100 dark:bg-red-950/70 text-[#DC2626] dark:text-red-300'
                          : a.severity === 'warning'
                            ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300'
                            : 'bg-emerald-100 dark:bg-emerald-950/70 text-[#15803D] dark:text-emerald-300'
                    }`}
                  >
                    {a.category === 'platform' ? (
                      <Building2 className="w-5 h-5" />
                    ) : a.isCustomRule ? (
                      <Star className="w-5 h-5" />
                    ) : (
                      <TrainFront className="w-5 h-5" />
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#0F2C6B] dark:text-blue-300 tabular-nums">
                        {a.trainNumber}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {a.trainName}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {a.fromCode} → {a.toCode}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${pillClass}`}>
                        {a.title}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {a.message}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>Next: {a.nextStation}</span>
                      <span>·</span>
                      <span>PF {a.platform}</span>
                      <span>·</span>
                      <span>ETA {a.eta}</span>
                      <span>·</span>
                      <span>{a.sourceLabel}</span>
                      <span>·</span>
                      <span>{formatIstDateTime(a.updatedAtMs)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-14 lg:pl-0">
                  {schedule && (
                    <button
                      type="button"
                      onClick={() => onTrackTrain(schedule)}
                      className="rt-cta min-h-[38px] px-3.5 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      Track Live
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {!isAck && (
                    <button
                      type="button"
                      onClick={() => onAcknowledge(a.id)}
                      className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Acknowledge
                    </button>
                  )}

                  {a.isCustomRule && a.ruleId && (
                    <button
                      type="button"
                      onClick={() => onDeleteRule(a.ruleId!)}
                      aria-label={`Delete alert rule for ${a.trainNumber}`}
                      className="min-h-[38px] px-3 rounded-xl bg-red-50 dark:bg-red-950/50 text-[#DC2626] dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1 hover:bg-red-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
