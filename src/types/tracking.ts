export type DeviceCategory = 'vehicle' | 'person' | 'asset' | 'agent';
export type DeviceStatus = 'online' | 'offline' | 'sos';
export type AlertType = 'sos' | 'geofence_entry' | 'geofence_exit' | 'overspeed' | 'offline' | 'consent';
export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';
export type UserRole = 'super_admin' | 'admin' | 'user';
export type LangCode = 'en' | 'hi';
export type TrackingNavTab =
  | 'dashboard'
  | 'geofences'
  | 'history'
  | 'alerts'
  | 'users'
  | 'privacy'
  | 'rail';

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

export interface TrackingSnapshot {
  devices: TrackingDevice[];
  geofences: GeofenceZone[];
  alerts: TrackingAlert[];
  auditLogs: AuditEntry[];
  histories: Record<string, TrackPoint[]>;
  demoStreamActive: boolean;
  connectedClients: number;
  serverTimeMs: number;
}

export interface AppUserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  role: UserRole;
  state: string;
  preferredLang: LangCode;
  consentSharing: boolean;
}

export interface GeoSearchResult {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  state: string;
  district: string;
  pinCode: string;
}
