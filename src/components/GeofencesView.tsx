import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { INDIAN_STATES, STATE_NAMES } from '../data/indiaLocations';
import { TRANSLATIONS } from '../i18n/translations';
import type { GeofenceZone, LangCode, TrackingDevice } from '../types/tracking';

interface GeofencesViewProps {
  geofences: GeofenceZone[];
  devices: TrackingDevice[];
  lang: LangCode;
  canManage: boolean;
  onCreate: (payload: {
    name: string;
    state: string;
    centerLat: number;
    centerLng: number;
    radiusKm: number;
    alertOnEntry: boolean;
    alertOnExit: boolean;
  }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function GeofencesView({
  geofences,
  devices,
  lang,
  canManage,
  onCreate,
  onDelete,
}: GeofencesViewProps) {
  const t = TRANSLATIONS[lang];
  const [name, setName] = useState('');
  const [state, setState] = useState('Maharashtra');
  const [centerLat, setCenterLat] = useState(19.076);
  const [centerLng, setCenterLng] = useState(72.8777);
  const [radiusKm, setRadiusKm] = useState(20);
  const [alertOnEntry, setAlertOnEntry] = useState(true);
  const [alertOnExit, setAlertOnExit] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleStatePick = (st: string) => {
    setState(st);
    const meta = INDIAN_STATES.find((s) => s.name === st);
    if (meta) {
      setCenterLat(meta.lat);
      setCenterLng(meta.lng);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Enter a geofence zone name.');
      return;
    }
    setSaving(true);
    try {
      await onCreate({
        name: name.trim(),
        state,
        centerLat: Number(centerLat),
        centerLng: Number(centerLng),
        radiusKm: Number(radiusKm),
        alertOnEntry,
        alertOnExit,
      });
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create geofence.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Geofence Zones ({geofences.length})
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Real-time server evaluation triggers Entry and Exit alerts whenever tracked devices cross a zone boundary.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
      >
        <div className="lg:col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Zone Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Pune Hinjewadi IT Park"
            className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">State / UT</label>
          <select
            value={state}
            onChange={(e) => handleStatePick(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 text-sm"
          >
            {STATE_NAMES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Radius (KM)</label>
          <input
            type="number"
            min={0.5}
            max={500}
            step={0.5}
            value={radiusKm}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
            className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 font-mono text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={saving || !canManage}
          className="min-h-[44px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          {t.createGeofence}
        </button>

        <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
          <label className="inline-flex items-center gap-2">
            Lat
            <input
              type="number"
              step={0.0001}
              value={centerLat}
              onChange={(e) => setCenterLat(Number(e.target.value))}
              className="w-28 min-h-[34px] px-2 rounded-lg bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 font-mono"
            />
          </label>
          <label className="inline-flex items-center gap-2">
            Lng
            <input
              type="number"
              step={0.0001}
              value={centerLng}
              onChange={(e) => setCenterLng(Number(e.target.value))}
              className="w-28 min-h-[34px] px-2 rounded-lg bg-slate-50 dark:bg-[#0B111A] border border-slate-200 dark:border-slate-700 font-mono"
            />
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={alertOnEntry} onChange={(e) => setAlertOnEntry(e.target.checked)} />
            Alert on Entry
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={alertOnExit} onChange={(e) => setAlertOnExit(e.target.checked)} />
            Alert on Exit
          </label>
        </div>
        {error && <p className="sm:col-span-2 lg:col-span-5 text-xs text-red-600 dark:text-red-400">{error}</p>}
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {geofences.map((gf) => {
          const insideCount = devices.filter(
            (d) => haversineKm(d.lat, d.lng, gf.centerLat, gf.centerLng) <= gf.radiusKm
          ).length;
          return (
            <div
              key={gf.id}
              className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{gf.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{gf.state}</p>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => onDelete(gf.id)}
                      aria-label={`Delete ${gf.name}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="mt-3 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums space-y-1">
                  <div>Center: {gf.centerLat.toFixed(4)}, {gf.centerLng.toFixed(4)}</div>
                  <div>Radius: {gf.radiusKm} km · {insideCount} {insideCount === 1 ? 'unit' : 'units'} inside</div>
                </div>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                Triggers: {gf.alertOnEntry ? 'Entry' : ''}{gf.alertOnEntry && gf.alertOnExit ? ' · ' : ''}{gf.alertOnExit ? 'Exit' : ''}{!gf.alertOnEntry && !gf.alertOnExit ? 'None' : ''}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
