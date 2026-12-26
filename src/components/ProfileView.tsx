import { useState } from 'react';
import { Sun, Moon, Monitor, Wifi, ShieldCheck, Loader2, Heart } from 'lucide-react';
import { testLiveApiConnection } from '../services/railApi';
import type { ApiStatusInfo, ApiTestResult, RefreshIntervalSec, ThemeMode } from '../types/rail';

interface ProfileViewProps {
  theme: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  refreshInterval: RefreshIntervalSec;
  onChangeRefreshInterval: (sec: RefreshIntervalSec) => void;
  apiStatus: ApiStatusInfo | null;
  onRefreshApiStatus: () => void;
}

const APP_ICON = '/src/assets/images/railtrack_app_icon_1797986463115.jpg';

export function ProfileView({
  theme,
  onChangeTheme,
  refreshInterval,
  onChangeRefreshInterval,
  apiStatus,
  onRefreshApiStatus,
}: ProfileViewProps) {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ApiTestResult | null>(null);
  const [iconError, setIconError] = useState(false);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testLiveApiConnection();
      setTestResult(res);
      onRefreshApiStatus();
    } catch {
      setTestResult({
        ok: false,
        provider: apiStatus?.provider ?? 'none',
        providerLabel: apiStatus?.providerLabel ?? 'Unknown',
        httpStatus: null,
        latencyMs: 0,
        verifiedLive: false,
        message: 'Failed to reach the backend /api/rail/test endpoint.',
        checkedAtIst: '—',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Profile &amp; Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Live API diagnostics, IST sync preferences, appearance, and app info.
        </p>
      </div>

      {/* Live Railway API Status & Connection Tester */}
      <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Wifi className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Live Railway API Connection
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Auto-detects RailRadar (<span className="font-mono">rg_</span> / <span className="font-mono">rr_live_</span>), RapidAPI IRCTC, or IndianRailAPI from server secret <span className="font-mono">RAIL_API_KEY</span>.
            </p>
          </div>
          <span
            className={`text-xs font-semibold px-3 py-1.5 rounded-lg border ${
              apiStatus?.configured
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {apiStatus?.configured ? apiStatus.providerLabel : 'Not Configured'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 block">Detected Provider</span>
            <span className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
              {apiStatus?.providerLabel ?? 'Checking...'}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 block">Server Secret</span>
            <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
              {apiStatus?.keyPrefixHint ?? 'Unset'}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 block">PNR Lookup Support</span>
            <span className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
              {apiStatus?.supportsPnr ? 'Available' : 'Requires RapidAPI / IndianRailAPI'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing}
            className="min-h-[48px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            {testing && <Loader2 className="w-4 h-4 animate-spin" />}
            Test Live API Connection
          </button>
          {apiStatus?.cooldownActive && (
            <span className="text-xs text-amber-700 dark:text-amber-400 font-mono">
              Cooldown: {apiStatus.cooldownSecondsRemaining}s remaining
            </span>
          )}
        </div>

        {testResult && (
          <div
            className={`p-3.5 rounded-xl border text-xs ${
              testResult.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
            }`}
          >
            <div className="font-semibold">
              {testResult.ok ? 'Connection OK' : 'Connection Check Notice'}
              {testResult.httpStatus !== null && ` · HTTP ${testResult.httpStatus}`}
              {testResult.latencyMs > 0 && ` · ${testResult.latencyMs} ms`}
            </div>
            <p className="mt-1">{testResult.message}</p>
            <p className="font-mono text-[11px] opacity-80 mt-1">Checked at {testResult.checkedAtIst}</p>
          </div>
        )}
      </section>

      {/* Refresh Interval & Theme */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Live Auto-Refresh Interval
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Polling interval used while viewing an active train when the live API is configured.
          </p>
          <div className="grid grid-cols-3 gap-2 pt-1">
            {([30, 45, 60] as RefreshIntervalSec[]).map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onChangeRefreshInterval(sec)}
                className={`min-h-[48px] rounded-xl font-mono text-sm font-semibold border transition-colors ${
                  refreshInterval === sec
                    ? 'bg-blue-700 border-blue-700 text-white'
                    : 'bg-slate-50 dark:bg-[#0B111A] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-blue-500'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </section>

        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Appearance Theme
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Switch between crisp daylight contrast, deep night tracking, or system preference.
          </p>
          <div className="grid grid-cols-3 gap-2 pt-1">
            {(
              [
                ['light', 'Light', Sun],
                ['dark', 'Dark', Moon],
                ['system', 'System', Monitor],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTheme(id)}
                className={`min-h-[48px] rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors ${
                  theme === id
                    ? 'bg-blue-700 border-blue-700 text-white'
                    : 'bg-slate-50 dark:bg-[#0B111A] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-blue-500'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Guest Persistence & Optional Cloud Sync */}
      <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          Guest Storage &amp; Optional Cloud Sync
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          You are currently using <strong>Guest Mode</strong> with local browser persistence for your saved trains, delay alerts, refresh interval, and theme preference. Optional Google Sign-In and Firebase Firestore cross-device sync can be enabled anytime by asking to set up Firebase in this workspace.
        </p>
      </section>

      {/* About Section */}
      <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-center gap-4">
        <div className="w-16 h-16 rounded-2xl overflow-hidden bg-blue-700 shrink-0 flex items-center justify-center">
          {!iconError ? (
            <img
              src={APP_ICON}
              alt="RailTrack India emblem"
              referrerPolicy="no-referrer"
              onError={() => setIconError(true)}
              className="w-full h-full object-cover scale-[1.32]"
            />
          ) : (
            <span className="font-mono text-white font-bold text-lg">RT</span>
          )}
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            RailTrack India
          </h2>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mt-0.5 flex items-center gap-1.5">
            Made with <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" aria-label="love" /> by Akshat
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            All clocks, schedules, multi-day lookups, and staleness readouts strictly use Indian Standard Time (Asia/Kolkata).
          </p>
        </div>
      </section>
    </div>
  );
}
