import { FLAGSHIP_LIST, getAllSearchableTrains } from '../data/wimtCatalog';
import { getTodayIstIso, simulateLiveTrainStatus } from './wimtSimulation';
import type { TrainSchedule } from '../types/rail';

export type TrainAlertCategory = 'major_delay' | 'minor_delay' | 'platform' | 'ontime' | 'watchlist';

export interface TrainAlertRule {
  id: string;
  trainNumber: string;
  thresholdMinutes: number; // 0 = any update, 5 / 15 / 30 / 60
  createdAtMs: number;
}

export interface TrainLiveAlert {
  id: string;
  trainNumber: string;
  trainName: string;
  fromCode: string;
  toCode: string;
  category: TrainAlertCategory;
  severity: 'critical' | 'warning' | 'info' | 'success';
  delayMinutes: number;
  title: string;
  message: string;
  nextStation: string;
  platform: string;
  eta: string;
  sourceLabel: 'Live Sim' | 'Verified Live';
  isCustomRule: boolean;
  ruleId?: string;
  updatedAtMs: number;
}

const RULES_STORAGE_KEY = 'rt_train_alert_rules_v1';
const ACK_STORAGE_KEY = 'rt_train_alert_ack_v1';

export function loadTrainAlertRules(): TrainAlertRule[] {
  try {
    const raw = localStorage.getItem(RULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TrainAlertRule[]) : [];
  } catch {
    return [];
  }
}

export function saveTrainAlertRules(rules: TrainAlertRule[]): void {
  try {
    localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(rules));
  } catch {
    // ignore
  }
}

export function loadAcknowledgedAlertIds(): string[] {
  try {
    const raw = localStorage.getItem(ACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function saveAcknowledgedAlertIds(ids: string[]): void {
  try {
    localStorage.setItem(ACK_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function generateTrainLiveAlerts(
  nowMs: number,
  customRules: TrainAlertRule[] = [],
  allTrains: TrainSchedule[] = getAllSearchableTrains()
): TrainLiveAlert[] {
  const todayIso = getTodayIstIso(0);
  const alerts: TrainLiveAlert[] = [];
  const seen = new Set<string>();

  const buildAlert = (train: TrainSchedule, rule?: TrainAlertRule): TrainLiveAlert => {
    const snap = simulateLiveTrainStatus(train, todayIso, nowMs);
    const delay = snap.overallDelayMinutes;
    const nextStop = snap.stops[snap.nextStopIndex] ?? snap.stops[snap.lastDepartedIndex];
    const platform = nextStop?.platform && nextStop.platform !== '—' ? nextStop.platform : 'TBD';
    const nextStation = nextStop ? `${nextStop.stationName} (${nextStop.stationCode})` : train.toName;

    let category: TrainAlertCategory = 'ontime';
    let severity: TrainLiveAlert['severity'] = 'success';
    let title = 'Running On Time';

    if (rule && delay >= rule.thresholdMinutes) {
      category = 'watchlist';
      severity = delay >= 30 ? 'critical' : delay > 0 ? 'warning' : 'info';
      title =
        delay >= rule.thresholdMinutes && rule.thresholdMinutes > 0
          ? `Threshold Hit: +${delay} min (Rule ≥${rule.thresholdMinutes}m)`
          : delay > 0
            ? `Watchlist Update: +${delay} min`
            : 'Watchlist Update: On Time';
    } else if (delay >= 30) {
      category = 'major_delay';
      severity = 'critical';
      title = `Major Delay · +${delay} min`;
    } else if (delay > 0) {
      category = 'minor_delay';
      severity = 'warning';
      title = `Minor Delay · +${delay} min`;
    }

    return {
      id: rule ? `tr_rule_${rule.id}` : `tr_live_${train.trainNumber}`,
      trainNumber: train.trainNumber,
      trainName: train.trainName,
      fromCode: train.fromCode,
      toCode: train.toCode,
      category,
      severity,
      delayMinutes: delay,
      title,
      message: snap.summaryText,
      nextStation,
      platform,
      eta: snap.nextEta || '—',
      sourceLabel: 'Live Sim',
      isCustomRule: Boolean(rule),
      ruleId: rule?.id,
      updatedAtMs: nowMs,
    };
  };

  // 1. User custom watchlist alert rules appear first
  for (const rule of customRules) {
    const train = allTrains.find((t) => t.trainNumber === rule.trainNumber);
    if (!train) continue;
    const item = buildAlert(train, rule);
    alerts.push(item);
    seen.add(train.trainNumber);
  }

  // 2. Live flagship express trains feed
  for (const fp of FLAGSHIP_LIST) {
    if (seen.has(fp.trainNumber)) continue;
    const train = allTrains.find((t) => t.trainNumber === fp.trainNumber);
    if (!train) continue;
    alerts.push(buildAlert(train));
    seen.add(train.trainNumber);
  }

  // 3. Add one live platform advisory for an approaching flagship train
  const platformCandidate = allTrains.find((t) => t.trainNumber === '22436');
  if (platformCandidate) {
    const snap = simulateLiveTrainStatus(platformCandidate, todayIso, nowMs);
    const stop = snap.stops[snap.nextStopIndex] ?? snap.stops[0];
    const pf = stop?.platform && stop.platform !== '—' ? stop.platform : '16';
    alerts.push({
      id: `tr_pf_${platformCandidate.trainNumber}`,
      trainNumber: platformCandidate.trainNumber,
      trainName: platformCandidate.trainName,
      fromCode: platformCandidate.fromCode,
      toCode: platformCandidate.toCode,
      category: 'platform',
      severity: 'info',
      delayMinutes: snap.overallDelayMinutes,
      title: `Platform Update · PF ${pf}`,
      message: `Scheduled arrival at ${stop?.stationName ?? platformCandidate.toName} (${stop?.stationCode ?? platformCandidate.toCode}) assigned to Platform ${pf}.`,
      nextStation: stop ? `${stop.stationName} (${stop.stationCode})` : platformCandidate.toName,
      platform: pf,
      eta: snap.nextEta || '—',
      sourceLabel: 'Live Sim',
      isCustomRule: false,
      updatedAtMs: nowMs,
    });
  }

  // Sort: critical first, then watchlist/warning, then platform/info, then ontime
  const weight: Record<TrainLiveAlert['severity'], number> = {
    critical: 0,
    warning: 1,
    info: 2,
    success: 3,
  };
  return alerts.sort((a, b) => weight[a.severity] - weight[b.severity] || b.delayMinutes - a.delayMinutes);
}
