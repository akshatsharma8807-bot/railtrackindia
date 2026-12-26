import { Fragment, useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts';
import {
  ArrowRight,
  ShieldAlert,
  Search,
  X,
  ArrowUpDown,
  MapPin,
  BatteryCharging,
  Gauge,
  Download,
  Copy,
  Check,
  Radio,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import { formatIstDateTime } from '../services/trackingApi';
import type {
  AuditEntry,
  DeviceCategory,
  DeviceStatus,
  LangCode,
  TrackingAlert,
  TrackingDevice,
} from '../types/tracking';

interface AdminDashboardViewProps {
  devices: TrackingDevice[];
  alerts: TrackingAlert[];
  auditLogs: AuditEntry[];
  connectedClients: number;
  lang: LangCode;
  isDark: boolean;
  onSelectDeviceOnMap: (id: string) => void;
  onOpenAlerts: () => void;
}

type StatusFilter = 'all' | DeviceStatus | 'overspeed';
type DistanceChartMode = 'state' | 'category';
type SpeedChartMode = 'bar' | 'area';
type SortField = 'name' | 'state' | 'speed' | 'distance' | 'battery';
type ActivityFilter = 'all' | 'sos' | 'status' | 'geofence' | 'other';

const CATEGORY_LABELS: Record<DeviceCategory, string> = {
  vehicle: 'Vehicles',
  person: 'People',
  asset: 'Assets',
  agent: 'Delivery Agents',
};

const BAR_COLORS = ['#2563EB', '#0EA5E9', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#14B8A6', '#6366F1'];

function csvEscape(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function AdminDashboardView({
  devices,
  alerts,
  auditLogs,
  connectedClients,
  lang,
  isDark,
  onSelectDeviceOnMap,
  onOpenAlerts,
}: AdminDashboardViewProps) {
  const t = TRANSLATIONS[lang];

  // Interactive filter & view states
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [stateFilter, setStateFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<DeviceCategory | 'ALL'>('ALL');
  const [tableQuery, setTableQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('distance');
  const [sortAsc, setSortAsc] = useState(false);
  const [expandedDeviceId, setExpandedDeviceId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Chart toggles
  const [distanceMode, setDistanceMode] = useState<DistanceChartMode>('state');
  const [speedMode, setSpeedMode] = useState<SpeedChartMode>('bar');
  const [overspeedOnlyChart, setOverspeedOnlyChart] = useState(false);

  // Activity feed filters
  const [activityQuery, setActivityQuery] = useState('');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');

  const stats = useMemo(() => {
    const active = devices.filter((d) => d.status !== 'offline').length;
    const offline = devices.filter((d) => d.status === 'offline').length;
    const overspeeding = devices.filter(
      (d) => d.status !== 'offline' && d.speedKmh > d.speedLimitKmh
    ).length;
    const totalDistanceKm = devices.reduce((sum, d) => sum + d.distanceTodayKm, 0);
    const activeSos = alerts.filter((a) => a.type === 'sos' && a.status === 'active').length;
    const avgBattery =
      devices.length > 0
        ? Math.round(devices.reduce((sum, d) => sum + d.batteryPct, 0) / devices.length)
        : 0;
    return {
      total: devices.length,
      active,
      offline,
      overspeeding,
      totalDistanceKm,
      activeSessions: connectedClients,
      activeSos,
      avgBattery,
    };
  }, [devices, alerts, connectedClients]);

  const distanceByState = useMemo(() => {
    const map: Record<string, { fullState: string; km: number; count: number }> = {};
    for (const d of devices) {
      if (!map[d.state]) {
        map[d.state] = { fullState: d.state, km: 0, count: 0 };
      }
      map[d.state].km += d.distanceTodayKm;
      map[d.state].count += 1;
    }
    return Object.values(map)
      .map((entry) => ({
        key: entry.fullState,
        label: entry.fullState.length > 11 ? `${entry.fullState.slice(0, 10)}…` : entry.fullState,
        km: Math.round(entry.km * 10) / 10,
        count: entry.count,
      }))
      .sort((a, b) => b.km - a.km)
      .slice(0, 8);
  }, [devices]);

  const distanceByCategory = useMemo(() => {
    const map: Record<DeviceCategory, { km: number; count: number }> = {
      vehicle: { km: 0, count: 0 },
      person: { km: 0, count: 0 },
      asset: { km: 0, count: 0 },
      agent: { km: 0, count: 0 },
    };
    for (const d of devices) {
      map[d.category].km += d.distanceTodayKm;
      map[d.category].count += 1;
    }
    return (Object.keys(map) as DeviceCategory[])
      .map((cat) => ({
        key: cat,
        label: CATEGORY_LABELS[cat],
        km: Math.round(map[cat].km * 10) / 10,
        count: map[cat].count,
      }))
      .filter((item) => item.count > 0 || item.km > 0)
      .sort((a, b) => b.km - a.km);
  }, [devices]);

  const distanceChartData = distanceMode === 'state' ? distanceByState : distanceByCategory;

  const speedData = useMemo(() => {
    const base = devices.filter((d) => {
      if (d.status === 'offline') return false;
      if (stateFilter !== 'ALL' && d.state !== stateFilter) return false;
      if (categoryFilter !== 'ALL' && d.category !== categoryFilter) return false;
      if (overspeedOnlyChart && d.speedKmh <= d.speedLimitKmh) return false;
      return true;
    });
    return base
      .sort((a, b) => b.speedKmh - a.speedKmh)
      .slice(0, 10)
      .map((d) => ({
        id: d.id,
        name: d.code.split('-')[0] + '-' + d.code.split('-').pop(),
        fullName: d.name,
        speed: d.speedKmh,
        limit: d.speedLimitKmh,
        over: d.speedKmh > d.speedLimitKmh,
      }));
  }, [devices, stateFilter, categoryFilter, overspeedOnlyChart]);

  const filteredDevices = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    const list = devices.filter((d) => {
      if (statusFilter === 'overspeed') {
        if (d.status === 'offline' || d.speedKmh <= d.speedLimitKmh) return false;
      } else if (statusFilter !== 'all' && d.status !== statusFilter) {
        return false;
      }
      if (stateFilter !== 'ALL' && d.state !== stateFilter) return false;
      if (categoryFilter !== 'ALL' && d.category !== categoryFilter) return false;
      if (q) {
        const hay = `${d.name} ${d.code} ${d.assignee} ${d.state} ${d.district} ${d.pinCode} ${d.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      let diff = 0;
      if (sortField === 'name') diff = a.name.localeCompare(b.name);
      else if (sortField === 'state') diff = a.state.localeCompare(b.state);
      else if (sortField === 'speed') diff = a.speedKmh - b.speedKmh;
      else if (sortField === 'battery') diff = a.batteryPct - b.batteryPct;
      else diff = a.distanceTodayKm - b.distanceTodayKm;
      return sortAsc ? diff : -diff;
    });
    return sorted;
  }, [devices, statusFilter, stateFilter, categoryFilter, tableQuery, sortField, sortAsc]);

  const filteredLogs = useMemo(() => {
    const q = activityQuery.trim().toLowerCase();
    return auditLogs.filter((log) => {
      const actionLower = `${log.action} ${log.details}`.toLowerCase();
      if (activityFilter === 'sos' && !actionLower.includes('sos')) return false;
      if (activityFilter === 'geofence' && !actionLower.includes('geofence')) return false;
      if (
        activityFilter === 'status' &&
        !actionLower.includes('status') &&
        !actionLower.includes('alert') &&
        !actionLower.includes('resolve') &&
        !actionLower.includes('ack')
      ) {
        return false;
      }
      if (
        activityFilter === 'other' &&
        (actionLower.includes('sos') || actionLower.includes('geofence') || actionLower.includes('status'))
      ) {
        return false;
      }
      if (q) {
        const hay = `${log.target} ${log.action} ${log.details} ${log.actorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditLogs, activityFilter, activityQuery]);

  const activeFiltersCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (stateFilter !== 'ALL' ? 1 : 0) +
    (categoryFilter !== 'ALL' ? 1 : 0) +
    (tableQuery.trim() ? 1 : 0);

  const resetAllFilters = () => {
    setStatusFilter('all');
    setStateFilter('ALL');
    setCategoryFilter('ALL');
    setTableQuery('');
    setOverspeedOnlyChart(false);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortAsc((v) => !v);
    else {
      setSortField(field);
      setSortAsc(field === 'name' || field === 'state');
    }
  };

  const handleDistanceBarClick = (key: string) => {
    if (distanceMode === 'state') {
      setStateFilter((prev) => (prev === key ? 'ALL' : key));
    } else {
      const cat = key as DeviceCategory;
      setCategoryFilter((prev) => (prev === cat ? 'ALL' : cat));
    }
  };

  const handleCopyCoords = (dev: TrackingDevice) => {
    const text = `${dev.lat.toFixed(5)}, ${dev.lng.toFixed(5)}`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(dev.id);
    setTimeout(() => setCopiedId((prev) => (prev === dev.id ? null : prev)), 1500);
  };

  const handleExportCsv = () => {
    const headers = [
      'Name',
      'Code',
      'Category',
      'Assignee',
      'State',
      'District',
      'PIN',
      'Status',
      'Speed (km/h)',
      'Limit (km/h)',
      'Distance Today (km)',
      'Battery (%)',
      'Lat',
      'Lng',
    ];
    const rows = filteredDevices.map((d) =>
      [
        d.name,
        d.code,
        d.category,
        d.assignee,
        d.state,
        d.district,
        d.pinCode,
        d.status,
        d.speedKmh,
        d.speedLimitKmh,
        d.distanceTodayKm.toFixed(1),
        d.batteryPct,
        d.lat.toFixed(5),
        d.lng.toFixed(5),
      ]
        .map(csvEscape)
        .join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fleet-dashboard-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    background: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#E2E8F0',
    borderRadius: 10,
    fontSize: 12,
  };

  const allStates = useMemo(
    () => Array.from(new Set(devices.map((d) => d.state))).sort((a, b) => a.localeCompare(b)),
    [devices]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Operations Overview
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Click any KPI card, chart bar, or table row to filter, inspect telemetry, and open route playback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Filters ({activeFiltersCount})
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredDevices.length === 0}
            className="min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-all disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV ({filteredDevices.length})
          </button>

          {stats.activeSos > 0 && (
            <button
              type="button"
              onClick={onOpenAlerts}
              className="min-h-[38px] px-4 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-white text-xs font-semibold inline-flex items-center gap-2 transition-all"
            >
              <ShieldAlert className="w-4 h-4" />
              {stats.activeSos} Active SOS {stats.activeSos === 1 ? 'Alert' : 'Alerts'}
            </button>
          )}
        </div>
      </div>

      {/* Interactive Clickable KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {[
          {
            id: 'total',
            label: t.kpiTotal,
            value: stats.total.toString(),
            hint: 'Show all',
            tone: 'text-slate-900 dark:text-slate-100',
            active: statusFilter === 'all' && stateFilter === 'ALL' && categoryFilter === 'ALL',
            onClick: resetAllFilters,
          },
          {
            id: 'active',
            label: t.kpiActive,
            value: stats.active.toString(),
            hint: 'Filter online',
            tone: 'text-emerald-700 dark:text-emerald-400',
            active: statusFilter === 'online',
            onClick: () => setStatusFilter((prev) => (prev === 'online' ? 'all' : 'online')),
          },
          {
            id: 'offline',
            label: t.kpiOffline,
            value: stats.offline.toString(),
            hint: 'Filter offline',
            tone: 'text-slate-600 dark:text-slate-400',
            active: statusFilter === 'offline',
            onClick: () => setStatusFilter((prev) => (prev === 'offline' ? 'all' : 'offline')),
          },
          {
            id: 'distance',
            label: t.kpiDistance,
            value: `${stats.totalDistanceKm.toFixed(1)} km`,
            hint: 'Sort by km',
            tone: 'text-blue-700 dark:text-blue-400',
            active: sortField === 'distance' && !sortAsc,
            onClick: () => {
              setSortField('distance');
              setSortAsc(false);
            },
          },
          {
            id: 'overspeed',
            label: 'Overspeeding',
            value: stats.overspeeding.toString(),
            hint: 'Filter alerts',
            tone: stats.overspeeding > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-slate-100',
            active: statusFilter === 'overspeed',
            onClick: () => setStatusFilter((prev) => (prev === 'overspeed' ? 'all' : 'overspeed')),
          },
          {
            id: 'sos',
            label: t.kpiSos,
            value: stats.activeSos.toString(),
            hint: `${stats.activeSessions} sessions · ${stats.avgBattery}% bat`,
            tone: stats.activeSos > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100',
            active: statusFilter === 'sos',
            onClick: () =>
              stats.activeSos > 0
                ? setStatusFilter((prev) => (prev === 'sos' ? 'all' : 'sos'))
                : onOpenAlerts(),
          },
        ].map((kpi) => (
          <button
            key={kpi.id}
            type="button"
            onClick={kpi.onClick}
            className={`group text-left bg-white dark:bg-[#121A26] border rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] ${
              kpi.active
                ? 'border-blue-500 ring-2 ring-blue-500/20'
                : 'border-slate-200 dark:border-slate-800 hover:border-blue-400'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate">{kpi.label}</span>
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </div>
            <div className={`text-xl font-mono font-bold tabular-nums mt-1.5 ${kpi.tone}`}>
              {kpi.value}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 truncate">{kpi.hint}</div>
          </button>
        ))}
      </div>

      {/* Interactive Filter Pills */}
      {(stateFilter !== 'ALL' || categoryFilter !== 'ALL' || statusFilter !== 'all') && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Active cross-filters:</span>
          {statusFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 font-semibold"
            >
              Status: {statusFilter}
              <X className="w-3 h-3" />
            </button>
          )}
          {stateFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setStateFilter('ALL')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 font-semibold"
            >
              State: {stateFilter}
              <X className="w-3 h-3" />
            </button>
          )}
          {categoryFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 font-semibold"
            >
              Category: {CATEGORY_LABELS[categoryFilter]}
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {/* Interactive Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Distance Chart (By State / Category + Click-to-Filter) */}
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Distance Travelled (KM)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Click any bar to cross-filter the fleet table &amp; speed chart
              </p>
            </div>
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              {(
                [
                  ['state', 'By State'],
                  ['category', 'By Category'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDistanceMode(mode)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    distanceMode === mode
                      ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={distanceChartData}
                onClick={(e) => {
                  const idx = typeof e?.activeTooltipIndex === 'number' ? e.activeTooltipIndex : -1;
                  if (idx >= 0 && distanceChartData[idx]) {
                    handleDistanceBarClick(distanceChartData[idx].key);
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(59,130,246,0.12)' : 'rgba(59,130,246,0.08)' }}
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown, _name: unknown, props: { payload?: { count?: number } }) => [
                    `${value} km (${props.payload?.count ?? 0} units)`,
                    'Distance',
                  ]}
                />
                <Bar dataKey="km" radius={[6, 6, 0, 0]} className="cursor-pointer">
                  {distanceChartData.map((entry, idx) => {
                    const isSelected =
                      (distanceMode === 'state' && stateFilter === entry.key) ||
                      (distanceMode === 'category' && categoryFilter === entry.key);
                    const hasFilter =
                      (distanceMode === 'state' && stateFilter !== 'ALL') ||
                      (distanceMode === 'category' && categoryFilter !== 'ALL');
                    return (
                      <Cell
                        key={entry.key}
                        fill={BAR_COLORS[idx % BAR_COLORS.length]}
                        fillOpacity={hasFilter && !isSelected ? 0.35 : 1}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Speed Chart (Bar / Area toggle + Overspeed Only filter) */}
        <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Live Speed vs Limit (km/h)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Click any unit bar to open its route playback
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOverspeedOnlyChart((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  overspeedOnlyChart
                    ? 'bg-amber-500 border-amber-500 text-white'
                    : 'bg-slate-50 dark:bg-[#0B111A] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-400'
                }`}
              >
                Overspeed ({stats.overspeeding})
              </button>
              <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                {(
                  [
                    ['bar', 'Bar'],
                    ['area', 'Area'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSpeedMode(mode)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      speedMode === mode
                        ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="h-[250px] w-full">
            {speedData.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                <Gauge className="w-7 h-7 text-slate-300 dark:text-slate-600 mb-2" />
                No online units match the current chart filters.
              </div>
            ) : speedMode === 'bar' ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={speedData}
                  onClick={(e) => {
                    const idx = typeof e?.activeTooltipIndex === 'number' ? e.activeTooltipIndex : -1;
                    if (idx >= 0 && speedData[idx]) {
                      onSelectDeviceOnMap(speedData[idx].id);
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: isDark ? 'rgba(249,115,22,0.12)' : 'rgba(249,115,22,0.08)' }}
                    contentStyle={tooltipStyle}
                  />
                  <Bar dataKey="speed" name="Current (km/h)" radius={[6, 6, 0, 0]} className="cursor-pointer">
                    {speedData.map((item) => (
                      <Cell key={item.id} fill={item.over ? '#EF4444' : '#F97316'} />
                    ))}
                  </Bar>
                  <Bar dataKey="limit" name="Limit (km/h)" fill={isDark ? '#334155' : '#CBD5E1'} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={speedData}
                  onClick={(e) => {
                    const idx = typeof e?.activeTooltipIndex === 'number' ? e.activeTooltipIndex : -1;
                    if (idx >= 0 && speedData[idx]) {
                      onSelectDeviceOnMap(speedData[idx].id);
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area
                    type="monotone"
                    dataKey="limit"
                    name="Limit (km/h)"
                    stroke={isDark ? '#64748B' : '#94A3B8'}
                    fill={isDark ? 'rgba(100,116,139,0.2)' : 'rgba(148,163,184,0.2)'}
                  />
                  <Area
                    type="monotone"
                    dataKey="speed"
                    name="Current (km/h)"
                    stroke="#F97316"
                    strokeWidth={2}
                    fill="rgba(249,115,22,0.22)"
                    className="cursor-pointer"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {/* Live Fleet Snapshot + Interactive Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Active Fleet Summary ({filteredDevices.length})
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Click row to expand details
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={tableQuery}
                  onChange={(e) => setTableQuery(e.target.value)}
                  placeholder="Search unit, code, driver, district, PIN..."
                  className="w-full min-h-[34px] pl-8 pr-7 rounded-lg bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
                {tableQuery && (
                  <button
                    type="button"
                    onClick={() => setTableQuery('')}
                    aria-label="Clear fleet search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                aria-label="Filter table by state"
                className="min-h-[34px] px-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="ALL">All States</option>
                {allStates.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                aria-label="Filter table by status"
                className="min-h-[34px] px-2.5 rounded-lg bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Status</option>
                <option value="online">Online</option>
                <option value="offline">Offline</option>
                <option value="sos">SOS</option>
                <option value="overspeed">Overspeeding</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-500 dark:text-slate-400">
                <tr className="text-left">
                  <th className="py-2.5 px-4 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200"
                    >
                      Unit
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('state')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200"
                    >
                      State
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('speed')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200 ml-auto"
                    >
                      Speed
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('distance')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200 ml-auto"
                    >
                      Distance
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredDevices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      No tracking units match your filters.
                    </td>
                  </tr>
                ) : (
                  filteredDevices.map((dev) => {
                    const isExpanded = expandedDeviceId === dev.id;
                    const isOver = dev.status !== 'offline' && dev.speedKmh > dev.speedLimitKmh;
                    return (
                      <Fragment key={dev.id}>
                        <tr
                          onClick={() =>
                            setExpandedDeviceId((prev) => (prev === dev.id ? null : dev.id))
                          }
                          className={`cursor-pointer transition-colors ${
                            isExpanded
                              ? 'bg-blue-50/70 dark:bg-blue-950/30'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2">
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              <div>
                                <div className="font-medium text-slate-900 dark:text-slate-100">
                                  {dev.name}
                                </div>
                                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                  {dev.code} · {CATEGORY_LABELS[dev.category]}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300">
                            {dev.state}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-xs font-mono tabular-nums text-right ${
                              isOver
                                ? 'text-red-600 dark:text-red-400 font-bold'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {dev.speedKmh} km/h
                          </td>
                          <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-right text-slate-800 dark:text-slate-200">
                            {dev.distanceTodayKm.toFixed(1)} km
                          </td>
                          <td className="py-2.5 px-4 text-xs font-mono font-semibold text-right">
                            <span
                              className={
                                dev.status === 'sos'
                                  ? 'text-red-600 dark:text-red-400'
                                  : dev.status === 'offline'
                                    ? 'text-slate-500'
                                    : 'text-emerald-700 dark:text-emerald-400'
                              }
                            >
                              {t[dev.status]}
                            </span>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-slate-50/90 dark:bg-[#0B111A]">
                            <td colSpan={5} className="px-4 py-3">
                              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-slate-600 dark:text-slate-300">
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-blue-600" />
                                    {dev.district}, {dev.state} ({dev.pinCode})
                                  </span>
                                  <span className="inline-flex items-center gap-1 font-mono">
                                    <BatteryCharging className="w-3.5 h-3.5 text-emerald-600" />
                                    {dev.batteryPct}%
                                  </span>
                                  <span className="font-mono">
                                    Limit: {dev.speedLimitKmh} km/h
                                  </span>
                                  <span className="font-mono">
                                    {dev.lat.toFixed(4)}°N, {dev.lng.toFixed(4)}°E
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                    <Radio className="w-3 h-3" />
                                    {formatIstDateTime(dev.lastUpdatedMs)}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCopyCoords(dev);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                                  >
                                    {copiedId === dev.id ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600" />
                                        Copied
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        Coords
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectDeviceOnMap(dev.id);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                                  >
                                    View Playback
                                    <ArrowRight className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Interactive Recent Activity */}
        <section className="lg:col-span-5 bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.recentActivity} ({filteredLogs.length})
            </h2>
            <button
              type="button"
              onClick={onOpenAlerts}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 inline-flex items-center gap-1 hover:underline"
            >
              View Alerts
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={activityQuery}
                onChange={(e) => setActivityQuery(e.target.value)}
                placeholder="Filter activity logs..."
                className="w-full min-h-[34px] pl-8 pr-7 rounded-lg bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              />
              {activityQuery && (
                <button
                  type="button"
                  onClick={() => setActivityQuery('')}
                  aria-label="Clear activity filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'All'],
                  ['sos', 'SOS'],
                  ['geofence', 'Geofence'],
                  ['status', 'Alerts'],
                  ['other', 'System'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActivityFilter(id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    activityFilter === id
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 overflow-y-auto flex-1 max-h-[340px]">
            {filteredLogs.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No activity logs match this filter.
              </p>
            ) : (
              filteredLogs.slice(0, 15).map((log) => (
                <div key={log.id} className="py-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 px-2 rounded-lg transition-colors">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {log.target}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                        log.action.toLowerCase().includes('sos')
                          ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {log.action}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{log.details}</p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                    {formatIstDateTime(log.timestampMs)} · {log.actorName}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
