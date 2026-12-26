export const IST_TIMEZONE = 'Asia/Kolkata';

const istClockFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const istTimeShortFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const istDateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const istWeekdayFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: IST_TIMEZONE,
  weekday: 'short',
});

const istIsoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function formatIstClock(ms: number = Date.now()): string {
  return `${istClockFormatter.format(new Date(ms))} IST`;
}

export function formatIstTimeShort(ms: number = Date.now()): string {
  return istTimeShortFormatter.format(new Date(ms));
}

export function formatIstDate(ms: number = Date.now()): string {
  return istDateFormatter.format(new Date(ms));
}

export function getIstWeekdayShort(ms: number = Date.now()): string {
  return istWeekdayFormatter.format(new Date(ms));
}

export function getIstIsoDate(offsetDays: number = 0): string {
  const shifted = Date.now() + offsetDays * 86_400_000;
  return istIsoDateFormatter.format(new Date(shifted));
}

export function getIstMinutesSinceMidnight(ms: number = Date.now()): number {
  const parts = istTimeShortFormatter.formatToParts(new Date(ms));
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return hour * 60 + minute;
}

export function parseHhMmToMinutes(timeStr: string | undefined | null): number | null {
  if (!timeStr) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(timeStr.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function formatDurationMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) return '—';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatDelayLabel(delayMinutes: number | null | undefined): string {
  if (delayMinutes === null || delayMinutes === undefined || !Number.isFinite(delayMinutes)) {
    return 'No live delay';
  }
  if (delayMinutes <= 0) {
    return delayMinutes === 0 ? 'On Time' : `${Math.abs(Math.round(delayMinutes))}m Early`;
  }
  const rounded = Math.round(delayMinutes);
  if (rounded >= 60) {
    const h = Math.floor(rounded / 60);
    const m = rounded % 60;
    return m > 0 ? `+${h}h ${m}m Late` : `+${h}h Late`;
  }
  return `+${rounded}m Late`;
}

export function formatRelativeAge(fetchedAtMs: number | null | undefined, nowMs: number = Date.now()): string {
  if (!fetchedAtMs) return 'Not synced';
  const diffSec = Math.max(0, Math.floor((nowMs - fetchedAtMs) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

export function isMinutesUpcoming(targetMinutes: number | null, nowMinutes: number, windowMinutes: number = 240): boolean {
  if (targetMinutes === null) return false;
  const delta = (targetMinutes - nowMinutes + 1440) % 1440;
  return delta >= 0 && delta <= windowMinutes;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
