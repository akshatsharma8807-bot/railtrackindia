import type { Express, Request, Response } from 'express';
import type { Server } from 'http';
import { WebSocketServer, WebSocket } from 'ws';

export type DeviceCategory = 'vehicle' | 'person' | 'asset' | 'agent';
export type DeviceStatus = 'online' | 'offline' | 'sos';
export type AlertType = 'sos' | 'geofence_entry' | 'geofence_exit' | 'overspeed' | 'offline' | 'consent';
export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';

export interface TrackPoint {
  lat: number;
  lng: number;
  speedKmh: number;
  heading: number;
  timestampMs: number;
}

export interface TrackingDevice {
  id: string;
  name: string;
  code: string;
  category: DeviceCategory;
  assignee: string;
  phone: string;
  state: string;
  district: string;
  pinCode: string;
  status: DeviceStatus;
  lat: number;
  lng: number;
  speedKmh: number;
  heading: number;
  accuracyMeters: number;
  batteryPct: number;
  distanceTodayKm: number;
  speedLimitKmh: number;
  sharingEnabled: boolean;
  isDemo: boolean;
  lastUpdatedMs: number;
  shareToken: string;
}

export interface GeofenceZone {
  id: string;
  name: string;
  state: string;
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  alertOnEntry: boolean;
  alertOnExit: boolean;
  active: boolean;
  createdAtMs: number;
}

export interface TrackingAlert {
  id: string;
  deviceId: string;
  deviceName: string;
  type: AlertType;
  severity: AlertSeverity;
  message: string;
  state: string;
  lat: number;
  lng: number;
  status: AlertStatus;
  createdAtMs: number;
}

export interface AuditEntry {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  target: string;
  details: string;
  timestampMs: number;
}

const PHONE_RE = /^\+91[0-9]{10}$/;
const PIN_RE = /^[1-9][0-9]{5}$/;
const MAX_HISTORY_POINTS = 60;
const MAX_ALERTS = 80;
const MAX_AUDIT = 120;

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function computeBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

// Real Indian highway/city waypoint corridors for initial demo telemetry
const DEMO_ROUTES: Record<string, Array<[number, number]>> = {
  dev_dl_truck1: [
    [28.6139, 77.2090], // New Delhi
    [28.5355, 77.3910], // Noida
    [28.4089, 77.5270], // Greater Noida
    [28.4595, 77.0266], // Gurugram
    [28.6692, 77.4538], // Ghaziabad
  ],
  dev_mh_van2: [
    [19.0760, 72.8777], // Mumbai
    [19.1197, 72.9051], // Powai
    [19.2183, 72.9781], // Thane
    [19.0330, 73.0297], // Navi Mumbai
    [18.9519, 72.9522], // JNPT Approach
  ],
  dev_ka_agent3: [
    [12.9716, 77.5946], // Bengaluru MG Road
    [12.9352, 77.6245], // Koramangala
    [12.9698, 77.7500], // Whitefield
    [12.8452, 77.6602], // Electronic City
    [12.9166, 77.6101], // BTM Layout
  ],
  dev_uk_patrol4: [
    [30.3165, 78.0322], // Dehradun
    [30.1033, 78.2948], // Rishikesh
    [29.9457, 78.1642], // Haridwar
    [30.2000, 78.1400], // Jolly Grant
  ],
  dev_wb_cargo5: [
    [22.5726, 88.3639], // Kolkata
    [22.5958, 88.2636], // Howrah
    [22.5797, 88.4143], // Salt Lake
    [22.4697, 88.3967], // Garia
  ],
  dev_ts_asset6: [
    [17.3850, 78.4867], // Hyderabad
    [17.4483, 78.3915], // Madhapur
    [17.4399, 78.4983], // Secunderabad
    [17.2403, 78.4294], // Shamshabad Airport
  ],
  dev_tn_fleet7: [
    [13.0827, 80.2707], // Chennai Central
    [13.0067, 80.2206], // Guindy
    [12.9165, 80.2275], // Sholinganallur
    [13.0475, 80.2824], // Marina
  ],
  dev_rj_courier8: [
    [26.9124, 75.7873], // Jaipur
    [26.8549, 75.8058], // Malviya Nagar
    [26.9600, 75.7400], // Jhotwara
    [26.9855, 75.8513], // Amer
  ],
  dev_mh_pune9: [
    [18.5204, 73.8567], // Pune
    [18.5913, 73.7389], // Hinjewadi
    [18.5590, 73.9142], // Viman Nagar
    [18.5018, 73.8636], // Swargate
  ],
  dev_as_medic10: [
    [26.1445, 91.7362], // Guwahati
    [26.1584, 91.6852], // Jalukbari
    [26.1200, 91.8100], // Khanapara
    [26.1850, 91.7500], // North Guwahati
  ],
};

function interpolateSeedHistory(route: Array<[number, number]>, nowMs: number, baseSpeed: number): TrackPoint[] {
  const pts: TrackPoint[] = [];
  const totalSteps = 18;
  for (let i = totalSteps; i >= 0; i--) {
    const t = (totalSteps - i) / totalSteps;
    const segFloat = t * (route.length - 1);
    const idx = Math.min(Math.floor(segFloat), route.length - 2);
    const frac = segFloat - idx;
    const [lat1, lng1] = route[idx];
    const [lat2, lng2] = route[idx + 1];
    const lat = Number((lat1 + (lat2 - lat1) * frac).toFixed(5));
    const lng = Number((lng1 + (lng2 - lng1) * frac).toFixed(5));
    const heading = Math.round(computeBearing(lat1, lng1, lat2, lng2));
    pts.push({
      lat,
      lng,
      speedKmh: Math.max(12, Math.round(baseSpeed + Math.sin(i * 0.9) * 8)),
      heading,
      timestampMs: nowMs - i * 45_000,
    });
  }
  return pts;
}

export function attachTrackingServer(app: Express, server: Server) {
  const now = Date.now();

  const devices = new Map<string, TrackingDevice>();
  const histories = new Map<string, TrackPoint[]>();
  const routeCursor = new Map<string, number>();
  const insideGeofences = new Map<string, Set<string>>();
  const lastOverspeedAlertAt = new Map<string, number>();

  const seedDevice = (d: Omit<TrackingDevice, 'lat' | 'lng' | 'speedKmh' | 'heading' | 'lastUpdatedMs' | 'shareToken'>, baseSpeed: number) => {
    const route = DEMO_ROUTES[d.id] ?? [[28.6139, 77.2090], [28.625, 77.22]];
    const hist = interpolateSeedHistory(route, now, baseSpeed);
    const last = hist[hist.length - 1];
    const dev: TrackingDevice = {
      ...d,
      lat: last.lat,
      lng: last.lng,
      speedKmh: d.status === 'offline' ? 0 : last.speedKmh,
      heading: last.heading,
      lastUpdatedMs: d.status === 'offline' ? now - 42 * 60_000 : now,
      shareToken: `shr_${d.id.slice(-5)}_${Math.random().toString(36).slice(2, 6)}`,
    };
    devices.set(dev.id, dev);
    histories.set(dev.id, hist);
    routeCursor.set(dev.id, 0);
  };

  seedDevice({
    id: 'dev_dl_truck1',
    name: 'DL Express Freight 01',
    code: 'DL-01-TR-4421',
    category: 'vehicle',
    assignee: 'Rajesh Kumar',
    phone: '+919811045210',
    state: 'Delhi',
    district: 'New Delhi',
    pinCode: '110001',
    status: 'online',
    accuracyMeters: 8,
    batteryPct: 92,
    distanceTodayKm: 124.6,
    speedLimitKmh: 75,
    sharingEnabled: true,
    isDemo: true,
  }, 48);

  seedDevice({
    id: 'dev_mh_van2',
    name: 'Mumbai Cold-Chain Van',
    code: 'MH-02-CC-1980',
    category: 'vehicle',
    assignee: 'Sanjay Patil',
    phone: '+919820456112',
    state: 'Maharashtra',
    district: 'Mumbai Suburban',
    pinCode: '400001',
    status: 'online',
    accuracyMeters: 6,
    batteryPct: 86,
    distanceTodayKm: 88.2,
    speedLimitKmh: 65,
    sharingEnabled: true,
    isDemo: true,
  }, 39);

  seedDevice({
    id: 'dev_ka_agent3',
    name: 'Bengaluru Rapid Agent 07',
    code: 'KA-01-AG-7012',
    category: 'agent',
    assignee: 'Arjun Nair',
    phone: '+919845112390',
    state: 'Karnataka',
    district: 'Bengaluru Urban',
    pinCode: '560001',
    status: 'online',
    accuracyMeters: 5,
    batteryPct: 74,
    distanceTodayKm: 41.3,
    speedLimitKmh: 55,
    sharingEnabled: true,
    isDemo: true,
  }, 31);

  seedDevice({
    id: 'dev_uk_patrol4',
    name: 'Dehradun Rail Shuttle',
    code: 'UK-07-RS-3004',
    category: 'vehicle',
    assignee: 'Vikram Rawat',
    phone: '+919412055431',
    state: 'Uttarakhand',
    district: 'Dehradun',
    pinCode: '248001',
    status: 'online',
    accuracyMeters: 10,
    batteryPct: 95,
    distanceTodayKm: 152.8,
    speedLimitKmh: 60,
    sharingEnabled: true,
    isDemo: true,
  }, 44);

  seedDevice({
    id: 'dev_wb_cargo5',
    name: 'Kolkata Port Container',
    code: 'WB-04-AS-8821',
    category: 'asset',
    assignee: 'Subhash Das',
    phone: '+919830129876',
    state: 'West Bengal',
    district: 'Kolkata',
    pinCode: '700001',
    status: 'online',
    accuracyMeters: 12,
    batteryPct: 68,
    distanceTodayKm: 63.4,
    speedLimitKmh: 70,
    sharingEnabled: true,
    isDemo: true,
  }, 34);

  seedDevice({
    id: 'dev_ts_asset6',
    name: 'Hyderabad Med-Cold Crate',
    code: 'TS-09-MC-5510',
    category: 'asset',
    assignee: 'Priya Reddy',
    phone: '+919848023415',
    state: 'Telangana',
    district: 'Hyderabad',
    pinCode: '500001',
    status: 'online',
    accuracyMeters: 7,
    batteryPct: 81,
    distanceTodayKm: 79.1,
    speedLimitKmh: 80,
    sharingEnabled: true,
    isDemo: true,
  }, 52);

  seedDevice({
    id: 'dev_tn_fleet7',
    name: 'Chennai Service Shuttle',
    code: 'TN-01-SS-2240',
    category: 'vehicle',
    assignee: 'Karthik Rajan',
    phone: '+919840178922',
    state: 'Tamil Nadu',
    district: 'Chennai',
    pinCode: '600001',
    status: 'online',
    accuracyMeters: 9,
    batteryPct: 89,
    distanceTodayKm: 96.5,
    speedLimitKmh: 70,
    sharingEnabled: true,
    isDemo: true,
  }, 42);

  seedDevice({
    id: 'dev_rj_courier8',
    name: 'Jaipur PinkCity Courier',
    code: 'RJ-14-CR-6120',
    category: 'agent',
    assignee: 'Manoj Sharma',
    phone: '+919414066512',
    state: 'Rajasthan',
    district: 'Jaipur',
    pinCode: '302001',
    status: 'offline',
    accuracyMeters: 15,
    batteryPct: 19,
    distanceTodayKm: 28.4,
    speedLimitKmh: 50,
    sharingEnabled: true,
    isDemo: true,
  }, 26);

  seedDevice({
    id: 'dev_mh_pune9',
    name: 'Pune Field Supervisor',
    code: 'MH-12-PS-9015',
    category: 'person',
    assignee: 'Ananya Deshmukh',
    phone: '+919822091234',
    state: 'Maharashtra',
    district: 'Pune',
    pinCode: '411001',
    status: 'online',
    accuracyMeters: 6,
    batteryPct: 77,
    distanceTodayKm: 34.7,
    speedLimitKmh: 60,
    sharingEnabled: true,
    isDemo: true,
  }, 29);

  seedDevice({
    id: 'dev_as_medic10',
    name: 'Guwahati Emergency Van',
    code: 'AS-01-EV-1082',
    category: 'vehicle',
    assignee: 'Bimal Borah',
    phone: '+919435011223',
    state: 'Assam',
    district: 'Kamrup Metro',
    pinCode: '781001',
    status: 'online',
    accuracyMeters: 8,
    batteryPct: 91,
    distanceTodayKm: 67.9,
    speedLimitKmh: 65,
    sharingEnabled: true,
    isDemo: true,
  }, 46);

  const geofences = new Map<string, GeofenceZone>([
    [
      'gf_delhi_ncr',
      {
        id: 'gf_delhi_ncr',
        name: 'Delhi NCR Logistics Hub',
        state: 'Delhi',
        centerLat: 28.6139,
        centerLng: 77.2090,
        radiusKm: 28,
        alertOnEntry: true,
        alertOnExit: true,
        active: true,
        createdAtMs: now - 3 * 86_400_000,
      },
    ],
    [
      'gf_mumbai_port',
      {
        id: 'gf_mumbai_port',
        name: 'Mumbai JNPT Port Perimeter',
        state: 'Maharashtra',
        centerLat: 19.04,
        centerLng: 72.93,
        radiusKm: 22,
        alertOnEntry: true,
        alertOnExit: true,
        active: true,
        createdAtMs: now - 5 * 86_400_000,
      },
    ],
    [
      'gf_blr_corridor',
      {
        id: 'gf_blr_corridor',
        name: 'Bengaluru Tech Corridor',
        state: 'Karnataka',
        centerLat: 12.95,
        centerLng: 77.65,
        radiusKm: 16,
        alertOnEntry: true,
        alertOnExit: true,
        active: true,
        createdAtMs: now - 2 * 86_400_000,
      },
    ],
    [
      'gf_uk_doon',
      {
        id: 'gf_uk_doon',
        name: 'Dehradun Valley Safe Zone',
        state: 'Uttarakhand',
        centerLat: 30.22,
        centerLng: 78.12,
        radiusKm: 24,
        alertOnEntry: true,
        alertOnExit: true,
        active: true,
        createdAtMs: now - 86_400_000,
      },
    ],
  ]);

  const alerts: TrackingAlert[] = [];

  const auditLogs: AuditEntry[] = [
    {
      id: 'aud_seed_1',
      actorName: 'System Telemetry',
      actorRole: 'system',
      action: 'TRACKING_INIT',
      target: 'India Fleet Gateway',
      details: 'Initialized 10 demo GPS units and 4 regional geofence zones.',
      timestampMs: now - 60 * 60_000,
    },
  ];

  // Seed initial geofence membership without firing false startup alerts
  for (const dev of devices.values()) {
    const set = new Set<string>();
    for (const gf of geofences.values()) {
      if (haversineKm(dev.lat, dev.lng, gf.centerLat, gf.centerLng) <= gf.radiusKm) {
        set.add(gf.id);
      }
    }
    insideGeofences.set(dev.id, set);
  }

  let demoStreamActive = true;
  let demoInterval: NodeJS.Timeout | null = null;

  const wss = new WebSocketServer({ server, path: '/ws/tracking' });

  function broadcast(type: string, payload: unknown) {
    const message = JSON.stringify({ type, payload });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  }

  function pushAlert(alert: TrackingAlert) {
    alerts.unshift(alert);
    if (alerts.length > MAX_ALERTS) alerts.pop();
    broadcast('alert:created', alert);
  }

  function pushAudit(entry: AuditEntry) {
    auditLogs.unshift(entry);
    if (auditLogs.length > MAX_AUDIT) auditLogs.pop();
    broadcast('audit:created', entry);
  }

  function getSnapshot() {
    const recentHistories: Record<string, TrackPoint[]> = {};
    for (const [id, pts] of histories.entries()) {
      recentHistories[id] = pts.slice(-25);
    }
    return {
      devices: Array.from(devices.values()),
      geofences: Array.from(geofences.values()),
      alerts,
      auditLogs: auditLogs.slice(0, 60),
      histories: recentHistories,
      demoStreamActive,
      connectedClients: wss.clients.size,
      serverTimeMs: Date.now(),
    };
  }

  function applyLocationUpdate(
    device: TrackingDevice,
    lat: number,
    lng: number,
    speedKmh: number,
    heading: number,
    accuracyMeters = 10,
    batteryPct?: number,
    timestampMs = Date.now(),
    isDemo = device.isDemo
  ) {
    const movedKm = haversineKm(device.lat, device.lng, lat, lng);
    device.lat = Number(lat.toFixed(6));
    device.lng = Number(lng.toFixed(6));
    device.speedKmh = Math.max(0, Math.min(300, Math.round(speedKmh * 10) / 10));
    device.heading = Math.round(((heading % 360) + 360) % 360);
    device.accuracyMeters = Math.max(1, Math.round(accuracyMeters));
    if (typeof batteryPct === 'number' && Number.isFinite(batteryPct)) {
      device.batteryPct = Math.max(1, Math.min(100, Math.round(batteryPct)));
    }
    if (movedKm > 0.005 && movedKm < 150) {
      device.distanceTodayKm = Math.round((device.distanceTodayKm + movedKm) * 100) / 100;
    }
    device.lastUpdatedMs = timestampMs;
    device.isDemo = isDemo;
    if (device.status === 'offline') device.status = 'online';

    const hist = histories.get(device.id) ?? [];
    hist.push({
      lat: device.lat,
      lng: device.lng,
      speedKmh: device.speedKmh,
      heading: device.heading,
      timestampMs,
    });
    if (hist.length > MAX_HISTORY_POINTS) hist.shift();
    histories.set(device.id, hist);

    // Track geofence membership silently (highway alerts removed in favor of Train Live Alerts)
    const nextSet = new Set<string>();
    for (const gf of geofences.values()) {
      if (!gf.active) continue;
      const distKm = haversineKm(device.lat, device.lng, gf.centerLat, gf.centerLng);
      if (distKm <= gf.radiusKm) nextSet.add(gf.id);
    }
    insideGeofences.set(device.id, nextSet);
    void lastOverspeedAlertAt;

    broadcast('device:updated', {
      device,
      point: hist[hist.length - 1],
    });
  }

  function stepDemoFleet() {
    if (!demoStreamActive) return;
    const nowMs = Date.now();
    for (const dev of devices.values()) {
      if (!dev.isDemo || !dev.sharingEnabled || dev.status === 'offline') continue;
      const route = DEMO_ROUTES[dev.id];
      if (!route || route.length < 2) continue;

      let cursor = (routeCursor.get(dev.id) ?? 0) + 0.085;
      if (cursor >= route.length) cursor = cursor % route.length;
      routeCursor.set(dev.id, cursor);

      const idx = Math.floor(cursor);
      const nextIdx = (idx + 1) % route.length;
      const frac = cursor - idx;
      const [lat1, lng1] = route[idx];
      const [lat2, lng2] = route[nextIdx];

      const nextLat = lat1 + (lat2 - lat1) * frac;
      const nextLng = lng1 + (lng2 - lng1) * frac;
      const heading = computeBearing(dev.lat, dev.lng, nextLat, nextLng);
      const distKm = haversineKm(dev.lat, dev.lng, nextLat, nextLng);
      const syntheticSpeed = Math.min(dev.speedLimitKmh + 8, Math.max(18, Math.round(distKm * 36 + 24)));

      applyLocationUpdate(dev, nextLat, nextLng, syntheticSpeed, heading, dev.accuracyMeters, dev.batteryPct, nowMs, true);
    }
  }

  function ensureDemoLoop() {
    if (demoInterval) clearInterval(demoInterval);
    demoInterval = setInterval(stepDemoFleet, 3_000);
  }
  ensureDemoLoop();

  wss.on('connection', (socket) => {
    socket.send(JSON.stringify({ type: 'tracking:init', payload: getSnapshot() }));
    broadcast('presence:count', { connectedClients: wss.clients.size });

    socket.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { type?: string; payload?: Record<string, unknown> };
        if (msg.type === 'sync:request') {
          socket.send(JSON.stringify({ type: 'tracking:init', payload: getSnapshot() }));
          return;
        }
        // Live mobile/browser GPS broadcast over WebSocket
        if (msg.type === 'client:gps_update' && msg.payload) {
          const p = msg.payload;
          const deviceId = cleanStr(p.deviceId, 80).replace(/[^a-zA-Z0-9_-]/g, '');
          const lat = Number(p.lat);
          const lng = Number(p.lng);
          if (!deviceId || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            return;
          }
          let dev = devices.get(deviceId);
          if (!dev) {
            dev = {
              id: deviceId,
              name: cleanStr(p.name, 64) || 'My Live Mobile GPS',
              code: 'GPS-SELF',
              category: 'person',
              assignee: cleanStr(p.assignee, 64) || 'Authorized User',
              phone: '',
              state: cleanStr(p.state, 40) || 'India',
              district: cleanStr(p.district, 40) || 'Live GPS',
              pinCode: '',
              status: 'online',
              lat,
              lng,
              speedKmh: 0,
              heading: 0,
              accuracyMeters: Number(p.accuracyMeters) || 10,
              batteryPct: 100,
              distanceTodayKm: 0,
              speedLimitKmh: 90,
              sharingEnabled: true,
              isDemo: false,
              lastUpdatedMs: Date.now(),
              shareToken: `shr_gps_${Math.random().toString(36).slice(2, 7)}`,
            };
            devices.set(deviceId, dev);
            histories.set(deviceId, []);
            broadcast('device:created', dev);
            pushAudit({
              id: makeId('aud'),
              actorName: dev.assignee,
              actorRole: 'user',
              action: 'GPS_SHARE_STARTED',
              target: dev.name,
              details: 'Live mobile/browser GPS sharing enabled with explicit user consent.',
              timestampMs: Date.now(),
            });
          }
          dev.sharingEnabled = true;
          const speedKmh = Number.isFinite(Number(p.speedKmh)) ? Number(p.speedKmh) : 0;
          const heading = Number.isFinite(Number(p.heading)) ? Number(p.heading) : dev.heading;
          const acc = Number.isFinite(Number(p.accuracyMeters)) ? Number(p.accuracyMeters) : 10;
          applyLocationUpdate(dev, lat, lng, speedKmh, heading, acc, undefined, Date.now(), false);
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    socket.on('close', () => {
      broadcast('presence:count', { connectedClients: wss.clients.size });
    });
  });

  // --- REST API Routes ---
  app.get('/api/tracking/state', (_req: Request, res: Response) => {
    res.json(getSnapshot());
  });

  app.get('/api/tracking/devices/:id/history', (req: Request, res: Response) => {
    const id = cleanStr(req.params.id, 80);
    res.json({ deviceId: id, points: histories.get(id) ?? [] });
  });

  // Real GPS device ingestion endpoint (for Android/IoT hardware trackers)
  app.post('/api/tracking/ingest', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const deviceId = cleanStr(body.deviceId, 80);
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!deviceId || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid deviceId, lat (-90..90), and lng (-180..180) are required.' });
      return;
    }
    const dev = devices.get(deviceId);
    if (!dev) {
      res.status(404).json({ error: 'Device not registered. Register it first via POST /api/tracking/devices.' });
      return;
    }
    if (!dev.sharingEnabled) {
      res.status(403).json({ error: 'Location sharing is paused for this device.' });
      return;
    }
    const speedKmh = Number.isFinite(Number(body.speedKmh)) ? Number(body.speedKmh) : 0;
    const heading = Number.isFinite(Number(body.heading)) ? Number(body.heading) : dev.heading;
    const accuracyMeters = Number.isFinite(Number(body.accuracyMeters)) ? Number(body.accuracyMeters) : 8;
    const batteryPct = Number.isFinite(Number(body.batteryPct)) ? Number(body.batteryPct) : undefined;
    applyLocationUpdate(dev, lat, lng, speedKmh, heading, accuracyMeters, batteryPct, Date.now(), false);
    res.json({ ok: true, device: dev });
  });

  app.post('/api/tracking/devices', (req: Request, res: Response) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const name = cleanStr(b.name, 80);
    const code = cleanStr(b.code, 32).toUpperCase();
    const categoryRaw = cleanStr(b.category, 16);
    const category: DeviceCategory =
      categoryRaw === 'person' || categoryRaw === 'asset' || categoryRaw === 'agent' ? categoryRaw : 'vehicle';
    const assignee = cleanStr(b.assignee, 64) || 'Unassigned';
    const phone = cleanStr(b.phone, 20);
    const state = cleanStr(b.state, 64);
    const district = cleanStr(b.district, 64) || state;
    const pinCode = cleanStr(b.pinCode, 6);
    const speedLimitKmh = Math.max(10, Math.min(250, Number(b.speedLimitKmh) || 70));
    const lat = Number.isFinite(Number(b.lat)) ? Number(b.lat) : 28.6139;
    const lng = Number.isFinite(Number(b.lng)) ? Number(b.lng) : 77.2090;

    if (!name || !code || !state) {
      res.status(400).json({ error: 'Device name, registration code, and Indian state are required.' });
      return;
    }
    if (phone && !PHONE_RE.test(phone)) {
      res.status(400).json({ error: 'Phone number must match +91 followed by 10 digits.' });
      return;
    }
    if (pinCode && !PIN_RE.test(pinCode)) {
      res.status(400).json({ error: 'PIN code must be a valid 6-digit Indian postal code.' });
      return;
    }

    const id = cleanStr(b.id, 80).replace(/[^a-zA-Z0-9_-]/g, '') || makeId('dev');
    const dev: TrackingDevice = {
      id,
      name,
      code,
      category,
      assignee,
      phone,
      state,
      district,
      pinCode,
      status: 'online',
      lat,
      lng,
      speedKmh: 0,
      heading: 0,
      accuracyMeters: 10,
      batteryPct: 100,
      distanceTodayKm: 0,
      speedLimitKmh,
      sharingEnabled: true,
      isDemo: false,
      lastUpdatedMs: Date.now(),
      shareToken: `shr_${Math.random().toString(36).slice(2, 9)}`,
    };
    devices.set(id, dev);
    histories.set(id, [{ lat, lng, speedKmh: 0, heading: 0, timestampMs: Date.now() }]);
    broadcast('device:created', dev);
    pushAudit({
      id: makeId('aud'),
      actorName: cleanStr(b.actorName, 64) || 'Admin User',
      actorRole: cleanStr(b.actorRole, 20) || 'admin',
      action: 'DEVICE_REGISTERED',
      target: `${name} (${code})`,
      details: `Registered ${category} in ${district}, ${state}.`,
      timestampMs: Date.now(),
    });
    res.status(201).json(dev);
  });

  app.patch('/api/tracking/devices/:id', (req: Request, res: Response) => {
    const id = cleanStr(req.params.id, 80);
    const dev = devices.get(id);
    if (!dev) {
      res.status(404).json({ error: 'Device not found.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    const prevSharing = dev.sharingEnabled;
    if (typeof b.sharingEnabled === 'boolean') dev.sharingEnabled = b.sharingEnabled;
    if (typeof b.speedLimitKmh === 'number' && Number.isFinite(b.speedLimitKmh)) {
      dev.speedLimitKmh = Math.max(10, Math.min(250, Math.round(b.speedLimitKmh)));
    }
    if (b.status === 'online' || b.status === 'offline' || b.status === 'sos') {
      dev.status = b.status;
      if (b.status === 'offline') dev.speedKmh = 0;
    }
    dev.lastUpdatedMs = Date.now();
    broadcast('device:updated', { device: dev });

    if (prevSharing !== dev.sharingEnabled) {
      pushAudit({
        id: makeId('aud'),
        actorName: cleanStr(b.actorName, 64) || 'Authorized User',
        actorRole: cleanStr(b.actorRole, 20) || 'user',
        action: dev.sharingEnabled ? 'SHARING_RESUMED' : 'SHARING_STOPPED',
        target: dev.name,
        details: dev.sharingEnabled ? 'Live location sharing enabled.' : 'User paused live location sharing.',
        timestampMs: Date.now(),
      });
    }
    res.json(dev);
  });

  app.delete('/api/tracking/devices/:id', (req: Request, res: Response) => {
    const id = cleanStr(req.params.id, 80);
    const dev = devices.get(id);
    if (!dev) {
      res.status(404).json({ error: 'Device not found.' });
      return;
    }
    devices.delete(id);
    histories.delete(id);
    insideGeofences.delete(id);
    broadcast('device:deleted', { id });
    pushAudit({
      id: makeId('aud'),
      actorName: 'Admin User',
      actorRole: 'admin',
      action: 'DEVICE_REMOVED',
      target: dev.name,
      details: `Removed device ${dev.code} from active tracking.`,
      timestampMs: Date.now(),
    });
    res.json({ ok: true, id });
  });

  app.post('/api/tracking/geofences', (req: Request, res: Response) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const name = cleanStr(b.name, 80);
    const state = cleanStr(b.state, 64);
    const centerLat = Number(b.centerLat);
    const centerLng = Number(b.centerLng);
    const radiusKm = Number(b.radiusKm);
    if (!name || !state || !Number.isFinite(centerLat) || !Number.isFinite(centerLng) || !Number.isFinite(radiusKm)) {
      res.status(400).json({ error: 'Name, state, center coordinates, and radius (km) are required.' });
      return;
    }
    if (centerLat < 6 || centerLat > 38 || centerLng < 67 || centerLng > 98 || radiusKm < 0.2 || radiusKm > 500) {
      res.status(400).json({ error: 'Geofence coordinates must lie within India and radius between 0.2–500 km.' });
      return;
    }
    const gf: GeofenceZone = {
      id: cleanStr(b.id, 80).replace(/[^a-zA-Z0-9_-]/g, '') || makeId('gf'),
      name,
      state,
      centerLat,
      centerLng,
      radiusKm,
      alertOnEntry: b.alertOnEntry !== false,
      alertOnExit: b.alertOnExit !== false,
      active: true,
      createdAtMs: Date.now(),
    };
    geofences.set(gf.id, gf);
    broadcast('geofence:created', gf);
    pushAudit({
      id: makeId('aud'),
      actorName: cleanStr(b.actorName, 64) || 'Admin User',
      actorRole: cleanStr(b.actorRole, 20) || 'admin',
      action: 'GEOFENCE_CREATED',
      target: name,
      details: `Created ${radiusKm} km geofence in ${state}.`,
      timestampMs: Date.now(),
    });
    res.status(201).json(gf);
  });

  app.delete('/api/tracking/geofences/:id', (req: Request, res: Response) => {
    const id = cleanStr(req.params.id, 80);
    const gf = geofences.get(id);
    if (!gf) {
      res.status(404).json({ error: 'Geofence not found.' });
      return;
    }
    geofences.delete(id);
    for (const set of insideGeofences.values()) set.delete(id);
    broadcast('geofence:deleted', { id });
    pushAudit({
      id: makeId('aud'),
      actorName: 'Admin User',
      actorRole: 'admin',
      action: 'GEOFENCE_DELETED',
      target: gf.name,
      details: `Deleted geofence zone in ${gf.state}.`,
      timestampMs: Date.now(),
    });
    res.json({ ok: true, id });
  });

  app.post('/api/tracking/sos', (req: Request, res: Response) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const deviceId = cleanStr(b.deviceId, 80);
    const dev = deviceId ? devices.get(deviceId) : Array.from(devices.values())[0];
    const lat = Number.isFinite(Number(b.lat)) ? Number(b.lat) : dev?.lat ?? 28.6139;
    const lng = Number.isFinite(Number(b.lng)) ? Number(b.lng) : dev?.lng ?? 77.2090;
    const actorName = cleanStr(b.actorName, 64) || dev?.assignee || 'Field Operator';
    const note = cleanStr(b.message, 180) || 'Emergency SOS triggered — immediate assistance requested.';

    if (dev) {
      dev.status = 'sos';
      dev.lastUpdatedMs = Date.now();
      broadcast('device:updated', { device: dev });
    }

    const alert: TrackingAlert = {
      id: makeId('alt_sos'),
      deviceId: dev?.id ?? 'manual_sos',
      deviceName: dev?.name ?? `${actorName} (Emergency)`,
      type: 'sos',
      severity: 'critical',
      message: note,
      state: dev?.state ?? cleanStr(b.state, 40) ?? 'India',
      lat,
      lng,
      status: 'active',
      createdAtMs: Date.now(),
    };
    pushAlert(alert);
    pushAudit({
      id: makeId('aud'),
      actorName,
      actorRole: cleanStr(b.actorRole, 20) || 'user',
      action: 'SOS_TRIGGERED',
      target: alert.deviceName,
      details: `Emergency alert broadcast at ${lat.toFixed(4)}, ${lng.toFixed(4)}.`,
      timestampMs: Date.now(),
    });
    res.status(201).json(alert);
  });

  app.patch('/api/tracking/alerts/:id', (req: Request, res: Response) => {
    const id = cleanStr(req.params.id, 80);
    const target = alerts.find((a) => a.id === id);
    if (!target) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (b.status === 'acknowledged' || b.status === 'resolved' || b.status === 'active') {
      target.status = b.status;
      if (b.status === 'resolved' && target.type === 'sos') {
        const dev = devices.get(target.deviceId);
        if (dev && dev.status === 'sos') {
          dev.status = 'online';
          broadcast('device:updated', { device: dev });
        }
      }
      broadcast('alert:updated', target);
      pushAudit({
        id: makeId('aud'),
        actorName: cleanStr(b.actorName, 64) || 'Admin User',
        actorRole: cleanStr(b.actorRole, 20) || 'admin',
        action: `ALERT_${b.status.toUpperCase()}`,
        target: target.deviceName,
        details: `${target.type} alert marked ${b.status}.`,
        timestampMs: Date.now(),
      });
    }
    res.json(target);
  });

  app.post('/api/tracking/demo-stream', (req: Request, res: Response) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    demoStreamActive = Boolean(b.active);
    broadcast('demo:status', { demoStreamActive });
    res.json({ demoStreamActive });
  });

  // Safe allowlisted India Geocoding proxy (OpenStreetMap Nominatim restricted to India)
  app.get('/api/geo/search', async (req: Request, res: Response) => {
    const q = cleanStr(req.query.q, 80);
    if (q.length < 2) {
      res.json({ results: [] });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6_000);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&addressdetails=1&limit=8&q=${encodeURIComponent(q)}`;
      const upstream = await fetch(url, {
        headers: {
          'User-Agent': 'RailTrackIndia-LiveGPS/1.0',
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      if (!upstream.ok) {
        res.json({ results: [], fallback: true });
        return;
      }
      const rows = (await upstream.json()) as Array<Record<string, unknown>>;
      const results = rows
        .map((r) => {
          const addr = (r.address && typeof r.address === 'object' ? r.address : {}) as Record<string, unknown>;
          return {
            name: cleanStr(r.name, 80) || cleanStr(r.display_name, 80),
            displayName: cleanStr(r.display_name, 160),
            lat: Number(r.lat),
            lng: Number(r.lon),
            state: cleanStr(addr.state, 60) || '',
            district: cleanStr(addr.state_district ?? addr.county ?? addr.city, 60) || '',
            pinCode: cleanStr(addr.postcode, 10) || '',
          };
        })
        .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
      res.json({ results });
    } catch {
      res.json({ results: [], fallback: true });
    } finally {
      clearTimeout(timer);
    }
  });

  // Clean interval on server shutdown
  server.on('close', () => {
    if (demoInterval) clearInterval(demoInterval);
    wss.close();
  });
}
