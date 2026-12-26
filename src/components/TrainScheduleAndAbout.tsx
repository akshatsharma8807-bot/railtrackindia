import { useMemo, useState } from 'react';
import {
  Search,
  Clock,
  ShieldCheck,
  Database,
  Radio,
  Building2,
  Server,
  ChevronRight,
  TrainFront,
} from 'lucide-react';
import { getFullStationName, LOCAL_TRAINS } from '../data/railData';
import type { LiveTrainStatus, TrainSchedule } from '../types/rail';
import { formatDelayLabel, formatDurationMinutes } from '../utils/ist';

interface TrainScheduleViewProps {
  selectedTrain: TrainSchedule;
  liveStatus: LiveTrainStatus | null;
  onSelectTrain: (train: TrainSchedule) => void;
  onOpenStationBoard: (code: string) => void;
  onOpenLive: () => void;
}

export function TrainScheduleView({
  selectedTrain,
  liveStatus,
  onSelectTrain,
  onOpenStationBoard,
  onOpenLive,
}: TrainScheduleViewProps) {
  const [query, setQuery] = useState('');
  const isVerifiedLive = Boolean(liveStatus?.verifiedLive && liveStatus?.isLive);

  const stops = useMemo(() => {
    if (isVerifiedLive && liveStatus && liveStatus.stops.length >= 2) {
      return liveStatus.stops.map((s) => ({
        ...s,
        stationName: getFullStationName(s.stationCode, s.stationName),
      }));
    }
    return selectedTrain.stops.map((s) => ({
      ...s,
      stationName: getFullStationName(s.stationCode, s.stationName),
    }));
  }, [selectedTrain.stops, liveStatus, isVerifiedLive]);

  const trainMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LOCAL_TRAINS.slice(0, 12);
    return LOCAL_TRAINS.filter(
      (t) =>
        t.trainNumber.includes(q) ||
        t.trainName.toLowerCase().includes(q) ||
        t.fromCode.toLowerCase().includes(q) ||
        t.toCode.toLowerCase().includes(q)
    ).slice(0, 12);
  }, [query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Train Schedule &amp; Timetable
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Complete station sequence, arrival/departure timings (IST), halt duration, distance, and verified delays.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenLive}
          className="min-h-[42px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <TrainFront className="w-4 h-4" />
          Open Live Tracking
        </button>
      </div>

      {/* Quick Train Selector */}
      <div className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Switch train by number, name, or code..."
            className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {trainMatches.map((tr) => {
            const active = tr.trainNumber === selectedTrain.trainNumber;
            return (
              <button
                key={tr.trainNumber}
                type="button"
                onClick={() => onSelectTrain(tr)}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span className="font-mono font-semibold mr-1.5">{tr.trainNumber}</span>
                {tr.trainName.length > 20 ? `${tr.trainName.slice(0, 20)}…` : tr.trainName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Train Metadata Banner */}
      <div className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
              {selectedTrain.trainNumber}
            </span>
            <span>·</span>
            <span>{selectedTrain.type}</span>
            <span>·</span>
            <span>{stops.length} stations</span>
            {selectedTrain.totalDistanceKm > 0 && (
              <>
                <span>·</span>
                <span className="font-mono tabular-nums">{selectedTrain.totalDistanceKm} km</span>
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
          </div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {selectedTrain.trainName}
          </h2>
        </div>

        <div className="text-xs font-medium text-right">
          <div
            className={
              isVerifiedLive
                ? (liveStatus?.overallDelayMinutes ?? 0) > 15
                  ? 'text-amber-600 dark:text-amber-400 font-semibold'
                  : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }
          >
            {isVerifiedLive ? formatDelayLabel(liveStatus?.overallDelayMinutes) : 'Scheduled IST Timetable'}
          </div>
          <div className="text-[11px] font-mono text-slate-400 mt-0.5">
            {selectedTrain.runningDays.length > 0 ? selectedTrain.runningDays.join(' · ') : 'Check live schedule'}
          </div>
        </div>
      </div>

      {/* Responsive Timetable Table */}
      <div className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-semibold">#</th>
                <th className="py-3 px-4 font-semibold">Station</th>
                <th className="py-3 px-3 font-semibold text-center">Day</th>
                <th className="py-3 px-3 font-semibold font-mono">Arrival</th>
                <th className="py-3 px-3 font-semibold font-mono">Departure</th>
                <th className="py-3 px-3 font-semibold font-mono text-right">Halt</th>
                <th className="py-3 px-3 font-semibold font-mono text-right">Distance</th>
                <th className="py-3 px-3 font-semibold text-center">Platform</th>
                <th className="py-3 px-4 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {stops.map((stop, idx) => {
                const delay = stop.delayArrivalMinutes ?? stop.delayDepartureMinutes ?? null;
                return (
                  <tr
                    key={`${stop.stationCode}-${idx}`}
                    className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/30 ${
                      stop.isCurrent ? 'bg-blue-50/70 dark:bg-blue-950/35' : ''
                    }`}
                  >
                    <td className="py-3 px-4 font-mono text-xs text-slate-400 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenStationBoard(stop.stationCode)}
                        className="text-left group inline-flex items-center gap-1.5"
                      >
                        <span className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400">
                          {stop.stationName}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                          {stop.stationCode}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600" />
                      </button>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-center text-slate-500 dark:text-slate-400">
                      D{stop.day}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                      <div>{stop.scheduledArrival}</div>
                      {stop.actualArrival && stop.actualArrival !== stop.scheduledArrival && (
                        <div className="text-[11px] text-amber-600 dark:text-amber-400">
                          Exp {stop.actualArrival}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                      <div>{stop.scheduledDeparture}</div>
                      {stop.actualDeparture && stop.actualDeparture !== stop.scheduledDeparture && (
                        <div className="text-[11px] text-amber-600 dark:text-amber-400">
                          Exp {stop.actualDeparture}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs tabular-nums text-right text-slate-500 dark:text-slate-400">
                      {stop.haltMinutes > 0 ? `${stop.haltMinutes}m` : '—'}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs tabular-nums text-right text-slate-700 dark:text-slate-300">
                      {stop.distanceKm} km
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-center text-slate-700 dark:text-slate-300">
                      {stop.platform ? `PF ${stop.platform}` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-medium">
                      {stop.isCancelled ? (
                        <span className="text-red-600 dark:text-red-400 font-semibold">Cancelled</span>
                      ) : stop.isCurrent ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Current</span>
                      ) : isVerifiedLive && delay !== null ? (
                        <span className={delay > 15 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}>
                          {delay > 0 ? `+${delay}m` : 'On Time'}
                        </span>
                      ) : (
                        <span className="text-slate-400 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          IST
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {stops.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    Timetable stops are not yet loaded for this train.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function RailAboutView({ providerLabel, apiConfigured }: { providerLabel: string; apiConfigured: boolean }) {
  const items = [
    {
      icon: Radio,
      title: 'Authorized Live API Integration',
      text: apiConfigured
        ? `Connected to ${providerLabel} via the secured backend proxy. Secret API keys stay server-side and are never exposed to the browser.`
        : 'Backend proxy supports RailRadar, RapidAPI IRCTC, and IndianRailAPI via RAIL_API_KEY in environment secrets. When offline, official IST schedules are shown clearly.',
    },
    {
      icon: Building2,
      title: 'Station Directory & Live Boards',
      text: 'Browse Indian Railways stations by state, railway zone, code, or nearest GPS distance with real train counts, favourite stations, and live arrival/departure boards alongside official IST timetables.',
    },
    {
      icon: Server,
      title: 'Backend API & Live Updates',
      text: 'Exposes GET /api/trains/search, /api/trains/:trainNumber/live, /api/trains/:trainNumber/schedule, /api/trains/:trainNumber/stream (SSE), /api/stations/search, and /api/stations/:stationCode/trains with caching and rate limiting.',
    },
    {
      icon: Database,
      title: 'Persistence & Sync',
      text: 'Favourite trains, favourite stations, recent searches, and delay alert rules persist locally on your device. Platform accounts, RBAC, and audit logs use Firebase Auth and Firestore.',
    },
    {
      icon: ShieldCheck,
      title: 'Security & Privacy',
      text: 'All railway inputs are validated server-side with regex checks, timeouts, and per-IP rate limiting. Device GPS ("Inside Train?") runs only with explicit user permission.',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          About RailTrack India
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 max-w-2xl leading-relaxed">
          RailTrack India is a real-time Indian Railways live tracking, route visualization, station board, and timetable platform integrated into the India Live Tracking dashboard. It strictly separates verified live provider data from scheduled IST timetables.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map(({ icon: Icon, title, text }) => (
          <div
            key={title}
            className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex gap-3.5"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">{text}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
