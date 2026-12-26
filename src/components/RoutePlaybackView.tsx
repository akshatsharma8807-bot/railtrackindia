import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { INDIA_CENTER } from '../data/indiaLocations';
import { fetchDeviceHistory, formatCompass, formatIstDateTime } from '../services/trackingApi';
import type { TrackPoint, TrackingDevice } from '../types/tracking';

interface RoutePlaybackViewProps {
  devices: TrackingDevice[];
  initialDeviceId: string | null;
  isDark: boolean;
}

export function RoutePlaybackView({ devices, initialDeviceId, isDark }: RoutePlaybackViewProps) {
  const [selectedId, setSelectedId] = useState<string>(initialDeviceId || devices[0]?.id || '');
  const [points, setPoints] = useState<TrackPoint[]>([]);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMult, setSpeedMult] = useState<1 | 2 | 5>(1);

  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const polyFullRef = useRef<L.Polyline | null>(null);
  const polyDoneRef = useRef<L.Polyline | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (initialDeviceId) setSelectedId(initialDeviceId);
  }, [initialDeviceId]);

  useEffect(() => {
    if (!selectedId) return;
    setPlaying(false);
    setCursor(0);
    fetchDeviceHistory(selectedId).then((pts) => {
      setPoints(pts);
      setCursor(0);
    });
  }, [selectedId]);

  useEffect(() => {
    if (!playing || points.length < 2) return;
    const ms = Math.max(160, Math.round(900 / speedMult));
    const timer = setInterval(() => {
      setCursor((c) => {
        if (c >= points.length - 1) {
          setPlaying(false);
          return c;
        }
        return c + 1;
      });
    }, ms);
    return () => clearInterval(timer);
  }, [playing, points.length, speedMult]);

  useEffect(() => {
    if (!hostRef.current || mapRef.current) return;
    const map = L.map(hostRef.current, { center: INDIA_CENTER, zoom: 6 });
    tileRef.current = L.tileLayer(
      isDark
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      { attribution: '&copy; OpenStreetMap' }
    ).addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !tileRef.current) return;
    map.removeLayer(tileRef.current);
    tileRef.current = L.tileLayer(
      isDark
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      { attribution: '&copy; OpenStreetMap' }
    ).addTo(map);
  }, [isDark]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (polyFullRef.current) map.removeLayer(polyFullRef.current);
    if (polyDoneRef.current) map.removeLayer(polyDoneRef.current);
    if (markerRef.current) map.removeLayer(markerRef.current);

    if (points.length === 0) return;
    const allCoords = points.map((p) => [p.lat, p.lng] as [number, number]);
    polyFullRef.current = L.polyline(allCoords, { color: '#64748B', weight: 3, dashArray: '6 6', opacity: 0.65 }).addTo(map);
    if (cursor === 0 && points.length > 1) {
      map.fitBounds(polyFullRef.current.getBounds(), { padding: [36, 36] });
    }
    const doneCoords = allCoords.slice(0, Math.max(1, cursor + 1));
    polyDoneRef.current = L.polyline(doneCoords, { color: '#F97316', weight: 4.5 }).addTo(map);
    const activePt = points[cursor];
    markerRef.current = L.circleMarker([activePt.lat, activePt.lng], {
      radius: 9,
      color: '#FFFFFF',
      weight: 2.5,
      fillColor: '#2563EB',
      fillOpacity: 1,
    }).addTo(map);
  }, [points, cursor]);

  const activePoint = points[cursor] ?? null;
  const activeDevice = devices.find((d) => d.id === selectedId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Route History &amp; Playback
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Replay recorded GPS tracks with speed, compass heading, and IST timestamps.
          </p>
        </div>

        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100"
        >
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.state})
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 h-[440px] bg-[#0B111A]">
        <div ref={hostRef} className="w-full h-full" />
      </div>

      <section className="bg-white dark:bg-[#121A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (cursor >= points.length - 1) setCursor(0);
                setPlaying((p) => !p);
              }}
              disabled={points.length < 2}
              className="min-h-[42px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {playing ? 'Pause' : 'Play Route'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setCursor(0);
              }}
              className="min-h-[42px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {([1, 2, 5] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSpeedMult(m)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold ${
                    speedMult === m
                      ? 'bg-white dark:bg-[#121A26] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {m}x
                </button>
              ))}
            </div>
          </div>

          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Point {points.length > 0 ? cursor + 1 : 0} / {points.length}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={Math.max(0, points.length - 1)}
          value={cursor}
          onChange={(e) => {
            setPlaying(false);
            setCursor(Number(e.target.value));
          }}
          className="w-full accent-orange-500"
        />

        {activePoint && activeDevice && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Timestamp (IST)</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatIstDateTime(activePoint.timestampMs)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Coordinates</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {activePoint.lat.toFixed(5)}, {activePoint.lng.toFixed(5)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Speed</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {activePoint.speedKmh} km/h
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Heading</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatCompass(activePoint.heading)}
              </span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
