import { ShieldCheck, Radio, Lock } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import { formatIstDateTime } from '../services/trackingApi';
import type { AuditEntry, LangCode } from '../types/tracking';

interface PrivacyAndAuditViewProps {
  auditLogs: AuditEntry[];
  lang: LangCode;
  onChangeLang: (lang: LangCode) => void;
  gpsSharingActive: boolean;
  onStartMyGps: () => void;
  onStopMyGps: () => void;
  theme: 'light' | 'dark' | 'system';
  onChangeTheme: (t: 'light' | 'dark' | 'system') => void;
}

export function PrivacyAndAuditView({
  auditLogs,
  lang,
  onChangeLang,
  gpsSharingActive,
  onStartMyGps,
  onStopMyGps,
  theme,
  onChangeTheme,
}: PrivacyAndAuditViewProps) {
  const t = TRANSLATIONS[lang];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Privacy, Consent &amp; Audit History
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Location sharing is strictly opt-in and revocable at any time. Every critical action is recorded in the audit log.
        </p>
      </div>

      {/* Consent & Preferences Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <Radio className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            Live Location Sharing Control
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Your device GPS coordinates are only broadcast over WebSocket while sharing is explicitly turned on. Stopping sharing immediately halts hardware GPS polling and notifies authorized administrators.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={gpsSharingActive ? onStopMyGps : onStartMyGps}
              className={`min-h-[44px] px-5 rounded-xl text-sm font-semibold text-white transition-colors ${
                gpsSharingActive
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-blue-700 hover:bg-blue-800'
              }`}
            >
              {gpsSharingActive ? t.stopSharing : t.shareMyGps}
            </button>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {gpsSharingActive ? 'Status: Actively Sharing GPS' : 'Status: Private (Not Sharing)'}
            </span>
          </div>
        </section>

        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <Lock className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            Locale &amp; Appearance
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-slate-600 dark:text-slate-300">Language (EN / हिन्दी)</span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['en', 'hi'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeLang(code)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                    lang === code
                      ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {code === 'en' ? 'English' : 'हिन्दी'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-slate-600 dark:text-slate-300">Theme</span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['light', 'dark', 'system'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeTheme(mode)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize ${
                    theme === mode
                      ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
            Timezone: <span className="font-mono">Asia/Kolkata (IST)</span> · Date format: <span className="font-mono">DD-MM-YYYY</span> · Distance: <span className="font-mono">KM</span>
          </div>
        </section>
      </div>

      {/* Audit Log */}
      <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Security &amp; Access Audit Log ({auditLogs.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-500 dark:text-slate-400 text-left">
              <tr>
                <th className="py-2.5 px-4 font-medium">Timestamp (IST)</th>
                <th className="py-2.5 px-3 font-medium">Action</th>
                <th className="py-2.5 px-3 font-medium">Actor</th>
                <th className="py-2.5 px-3 font-medium">Target</th>
                <th className="py-2.5 px-4 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {formatIstDateTime(log.timestampMs)}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {log.actorName} ({log.actorRole})
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {log.target}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
