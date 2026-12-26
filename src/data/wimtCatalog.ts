import type { TrainSchedule } from '../types/rail';
import { LOCAL_TRAINS } from './railData';

export type CoachClass = 'ENG' | 'EOG' | 'GEN' | 'SL' | '3A' | '2A' | '1A' | 'PC' | 'CC' | 'EC' | 'SLR';

export interface CoachUnit {
  code: string; // e.g. ENG, B1, S4, A1, H1, PC, GEN
  coachClass: CoachClass;
  label: string;
  seats: number;
  lengthMeters: number;
}

export interface WimtStopSpec {
  stationCode: string;
  stationName: string;
  day: number;
  scheduledArrival: string; // "HH:mm" or "Source"
  scheduledDeparture: string; // "HH:mm" or "Dest"
  haltMinutes: number;
  distanceKm: number;
  platform: string;
  isHalt: boolean;
}

export interface WimtTrainProfile {
  trainNumber: string;
  trainName: string;
  type: string;
  fromCode: string;
  fromName: string;
  toCode: string;
  toName: string;
  runningDays: string[]; // ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  totalDistanceKm: number;
  durationMinutes: number;
  baseDelayMinutes: number; // simulated realistic delay anchor
  stops: WimtStopSpec[];
  coaches: CoachUnit[];
}

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function c(code: string, coachClass: CoachClass, label: string, seats = 0, lengthMeters = 23.5): CoachUnit {
  return { code, coachClass, label, seats, lengthMeters };
}

export const COACH_CLASS_META: Record<
  CoachClass,
  { name: string; bg: string; border: string; text: string; short: string }
> = {
  ENG: { name: 'Engine (Loco)', bg: 'bg-slate-800', border: 'border-slate-900', text: 'text-white', short: 'LOCO' },
  EOG: { name: 'Power Car', bg: 'bg-slate-500', border: 'border-slate-600', text: 'text-white', short: 'EOG' },
  SLR: { name: 'Guard / Luggage', bg: 'bg-slate-500', border: 'border-slate-600', text: 'text-white', short: 'SLR' },
  GEN: { name: 'General Unreserved', bg: 'bg-amber-600', border: 'border-amber-700', text: 'text-white', short: 'GEN' },
  SL: { name: 'Sleeper (SL)', bg: 'bg-sky-600', border: 'border-sky-700', text: 'text-white', short: 'SL' },
  '3A': { name: 'AC 3-Tier (3A)', bg: 'bg-blue-700', border: 'border-blue-800', text: 'text-white', short: '3A' },
  '2A': { name: 'AC 2-Tier (2A)', bg: 'bg-indigo-700', border: 'border-indigo-800', text: 'text-white', short: '2A' },
  '1A': { name: 'AC First Class (1A)', bg: 'bg-emerald-700', border: 'border-emerald-800', text: 'text-white', short: '1A' },
  PC: { name: 'Pantry Car', bg: 'bg-orange-600', border: 'border-orange-700', text: 'text-white', short: 'PC' },
  CC: { name: 'AC Chair Car (CC)', bg: 'bg-cyan-700', border: 'border-cyan-800', text: 'text-white', short: 'CC' },
  EC: { name: 'Exec. Chair Car (EC)', bg: 'bg-teal-700', border: 'border-teal-800', text: 'text-white', short: 'EC' },
};

export const FLAGSHIP_WIMT_TRAINS: Record<string, WimtTrainProfile> = {
  '12951': {
    trainNumber: '12951',
    trainName: 'Mumbai Central - New Delhi Tejas Rajdhani Express',
    type: 'Rajdhani',
    fromCode: 'MMCT',
    fromName: 'Mumbai Central',
    toCode: 'NDLS',
    toName: 'New Delhi',
    runningDays: ALL_DAYS,
    totalDistanceKm: 1380,
    durationMinutes: 932, // 15h 32m
    baseDelayMinutes: 0, // On time
    stops: [
      { stationCode: 'MMCT', stationName: 'Mumbai Central', day: 1, scheduledArrival: 'Source', scheduledDeparture: '17:00', haltMinutes: 0, distanceKm: 0, platform: '1', isHalt: true },
      { stationCode: 'DDR', stationName: 'Dadar Western', day: 1, scheduledArrival: '17:07', scheduledDeparture: '17:07', haltMinutes: 0, distanceKm: 6, platform: '—', isHalt: false },
      { stationCode: 'BVI', stationName: 'Borivali', day: 1, scheduledArrival: '17:20', scheduledDeparture: '17:22', haltMinutes: 2, distanceKm: 30, platform: '6', isHalt: true },
      { stationCode: 'VR', stationName: 'Virar', day: 1, scheduledArrival: '17:44', scheduledDeparture: '17:44', haltMinutes: 0, distanceKm: 56, platform: '—', isHalt: false },
      { stationCode: 'VAPI', stationName: 'Vapi', day: 1, scheduledArrival: '18:52', scheduledDeparture: '18:52', haltMinutes: 0, distanceKm: 168, platform: '—', isHalt: false },
      { stationCode: 'ST', stationName: 'Surat', day: 1, scheduledArrival: '19:43', scheduledDeparture: '19:48', haltMinutes: 5, distanceKm: 262, platform: '1', isHalt: true },
      { stationCode: 'BH', stationName: 'Bharuch Junction', day: 1, scheduledArrival: '20:26', scheduledDeparture: '20:26', haltMinutes: 0, distanceKm: 322, platform: '—', isHalt: false },
      { stationCode: 'BRC', stationName: 'Vadodara Junction', day: 1, scheduledArrival: '21:06', scheduledDeparture: '21:16', haltMinutes: 10, distanceKm: 392, platform: '2', isHalt: true },
      { stationCode: 'GDA', stationName: 'Godhra Junction', day: 1, scheduledArrival: '22:08', scheduledDeparture: '22:08', haltMinutes: 0, distanceKm: 465, platform: '—', isHalt: false },
      { stationCode: 'DHD', stationName: 'Dahod', day: 1, scheduledArrival: '22:55', scheduledDeparture: '22:55', haltMinutes: 0, distanceKm: 539, platform: '—', isHalt: false },
      { stationCode: 'RTM', stationName: 'Ratlam Junction', day: 2, scheduledArrival: '00:25', scheduledDeparture: '00:28', haltMinutes: 3, distanceKm: 649, platform: '4', isHalt: true },
      { stationCode: 'NAD', stationName: 'Nagda Junction', day: 2, scheduledArrival: '01:08', scheduledDeparture: '01:10', haltMinutes: 2, distanceKm: 691, platform: '1', isHalt: true },
      { stationCode: 'KOTA', stationName: 'Kota Junction', day: 2, scheduledArrival: '03:15', scheduledDeparture: '03:20', haltMinutes: 5, distanceKm: 916, platform: '1', isHalt: true },
      { stationCode: 'SWM', stationName: 'Sawai Madhopur', day: 2, scheduledArrival: '04:28', scheduledDeparture: '04:28', haltMinutes: 0, distanceKm: 1024, platform: '—', isHalt: false },
      { stationCode: 'MTJ', stationName: 'Mathura Junction', day: 2, scheduledArrival: '06:35', scheduledDeparture: '06:35', haltMinutes: 0, distanceKm: 1240, platform: '—', isHalt: false },
      { stationCode: 'NZM', stationName: 'Hazrat Nizamuddin', day: 2, scheduledArrival: '08:15', scheduledDeparture: '08:15', haltMinutes: 0, distanceKm: 1373, platform: '—', isHalt: false },
      { stationCode: 'NDLS', stationName: 'New Delhi', day: 2, scheduledArrival: '08:32', scheduledDeparture: 'Dest', haltMinutes: 0, distanceKm: 1380, platform: '3', isHalt: true },
    ],
    coaches: [
      c('ENG', 'ENG', 'WAP-7 Loco', 0, 20.5),
      c('EOG1', 'EOG', 'Generator Car'),
      c('B1', '3A', '3A · 72 berths', 72),
      c('B2', '3A', '3A · 72 berths', 72),
      c('B3', '3A', '3A · 72 berths', 72),
      c('B4', '3A', '3A · 72 berths', 72),
      c('B5', '3A', '3A · 72 berths', 72),
      c('B6', '3A', '3A · 72 berths', 72),
      c('B7', '3A', '3A · 72 berths', 72),
      c('B8', '3A', '3A · 72 berths', 72),
      c('B9', '3A', '3A · 72 berths', 72),
      c('B10', '3A', '3A · 72 berths', 72),
      c('B11', '3A', '3A · 72 berths', 72),
      c('PC', 'PC', 'Pantry Car'),
      c('A1', '2A', '2A · 52 berths', 52),
      c('A2', '2A', '2A · 52 berths', 52),
      c('A3', '2A', '2A · 52 berths', 52),
      c('A4', '2A', '2A · 52 berths', 52),
      c('A5', '2A', '2A · 52 berths', 52),
      c('H1', '1A', '1A · 24 berths', 24),
      c('EOG2', 'EOG', 'Generator Car'),
    ],
  },

  '12002': {
    trainNumber: '12002',
    trainName: 'New Delhi - Rani Kamalapati Shatabdi Express',
    type: 'Shatabdi',
    fromCode: 'NDLS',
    fromName: 'New Delhi',
    toCode: 'RKMP',
    toName: 'Rani Kamalapati (Bhopal)',
    runningDays: ALL_DAYS,
    totalDistanceKm: 707,
    durationMinutes: 520, // 8h 40m
    baseDelayMinutes: 14, // Minor amber delay
    stops: [
      { stationCode: 'NDLS', stationName: 'New Delhi', day: 1, scheduledArrival: 'Source', scheduledDeparture: '06:00', haltMinutes: 0, distanceKm: 0, platform: '2', isHalt: true },
      { stationCode: 'FDB', stationName: 'Faridabad', day: 1, scheduledArrival: '06:24', scheduledDeparture: '06:24', haltMinutes: 0, distanceKm: 29, platform: '—', isHalt: false },
      { stationCode: 'MTJ', stationName: 'Mathura Junction', day: 1, scheduledArrival: '07:19', scheduledDeparture: '07:20', haltMinutes: 1, distanceKm: 141, platform: '2', isHalt: true },
      { stationCode: 'AGC', stationName: 'Agra Cantt', day: 1, scheduledArrival: '07:50', scheduledDeparture: '07:55', haltMinutes: 5, distanceKm: 195, platform: '1', isHalt: true },
      { stationCode: 'DHO', stationName: 'Dholpur Junction', day: 1, scheduledArrival: '08:39', scheduledDeparture: '08:40', haltMinutes: 1, distanceKm: 247, platform: '1', isHalt: true },
      { stationCode: 'MRA', stationName: 'Morena', day: 1, scheduledArrival: '08:57', scheduledDeparture: '08:58', haltMinutes: 1, distanceKm: 275, platform: '2', isHalt: true },
      { stationCode: 'GWL', stationName: 'Gwalior Junction', day: 1, scheduledArrival: '09:23', scheduledDeparture: '09:28', haltMinutes: 5, distanceKm: 313, platform: '1', isHalt: true },
      { stationCode: 'VGLJ', stationName: 'Virangana Lakshmibai Jhansi', day: 1, scheduledArrival: '10:45', scheduledDeparture: '10:50', haltMinutes: 5, distanceKm: 410, platform: '2', isHalt: true },
      { stationCode: 'LAR', stationName: 'Lalitpur Junction', day: 1, scheduledArrival: '11:42', scheduledDeparture: '11:43', haltMinutes: 1, distanceKm: 500, platform: '1', isHalt: true },
      { stationCode: 'BINA', stationName: 'Bina Junction', day: 1, scheduledArrival: '12:40', scheduledDeparture: '12:42', haltMinutes: 2, distanceKm: 564, platform: '1', isHalt: true },
      { stationCode: 'BHS', stationName: 'Vidisha', day: 1, scheduledArrival: '13:20', scheduledDeparture: '13:20', haltMinutes: 0, distanceKm: 649, platform: '—', isHalt: false },
      { stationCode: 'BPL', stationName: 'Bhopal Junction', day: 1, scheduledArrival: '14:12', scheduledDeparture: '14:15', haltMinutes: 3, distanceKm: 701, platform: '1', isHalt: true },
      { stationCode: 'RKMP', stationName: 'Rani Kamalapati', day: 1, scheduledArrival: '14:40', scheduledDeparture: 'Dest', haltMinutes: 0, distanceKm: 707, platform: '2', isHalt: true },
    ],
    coaches: [
      c('ENG', 'ENG', 'WAP-5 Loco', 0, 20.5),
      c('EOG1', 'EOG', 'Generator Car'),
      c('E1', 'EC', 'Executive · 56 seats', 56),
      c('E2', 'EC', 'Executive · 56 seats', 56),
      c('C1', 'CC', 'Chair Car · 78 seats', 78),
      c('C2', 'CC', 'Chair Car · 78 seats', 78),
      c('C3', 'CC', 'Chair Car · 78 seats', 78),
      c('C4', 'CC', 'Chair Car · 78 seats', 78),
      c('C5', 'CC', 'Chair Car · 78 seats', 78),
      c('C6', 'CC', 'Chair Car · 78 seats', 78),
      c('C7', 'CC', 'Chair Car · 78 seats', 78),
      c('C8', 'CC', 'Chair Car · 78 seats', 78),
      c('C9', 'CC', 'Chair Car · 78 seats', 78),
      c('C10', 'CC', 'Chair Car · 78 seats', 78),
      c('C11', 'CC', 'Chair Car · 78 seats', 78),
      c('C12', 'CC', 'Chair Car · 78 seats', 78),
      c('EOG2', 'EOG', 'Generator Car'),
    ],
  },

  '22436': {
    trainNumber: '22436',
    trainName: 'Vande Bharat Express (NDLS - BSB)',
    type: 'Vande Bharat',
    fromCode: 'NDLS',
    fromName: 'New Delhi',
    toCode: 'BSB',
    toName: 'Varanasi Junction',
    runningDays: ['Mon', 'Tue', 'Wed', 'Fri', 'Sat', 'Sun'], // Does not run Thu
    totalDistanceKm: 771,
    durationMinutes: 480, // 8h 00m
    baseDelayMinutes: 6, // Minor delay
    stops: [
      { stationCode: 'NDLS', stationName: 'New Delhi', day: 1, scheduledArrival: 'Source', scheduledDeparture: '06:00', haltMinutes: 0, distanceKm: 0, platform: '16', isHalt: true },
      { stationCode: 'GZB', stationName: 'Ghaziabad Junction', day: 1, scheduledArrival: '06:28', scheduledDeparture: '06:28', haltMinutes: 0, distanceKm: 26, platform: '—', isHalt: false },
      { stationCode: 'ALJN', stationName: 'Aligarh Junction', day: 1, scheduledArrival: '07:22', scheduledDeparture: '07:22', haltMinutes: 0, distanceKm: 132, platform: '—', isHalt: false },
      { stationCode: 'TDL', stationName: 'Tundla Junction', day: 1, scheduledArrival: '08:06', scheduledDeparture: '08:06', haltMinutes: 0, distanceKm: 210, platform: '—', isHalt: false },
      { stationCode: 'ETW', stationName: 'Etawah Junction', day: 1, scheduledArrival: '08:48', scheduledDeparture: '08:48', haltMinutes: 0, distanceKm: 301, platform: '—', isHalt: false },
      { stationCode: 'CNB', stationName: 'Kanpur Central', day: 1, scheduledArrival: '10:08', scheduledDeparture: '10:10', haltMinutes: 2, distanceKm: 440, platform: '1', isHalt: true },
      { stationCode: 'FTP', stationName: 'Fatehpur', day: 1, scheduledArrival: '10:52', scheduledDeparture: '10:52', haltMinutes: 0, distanceKm: 519, platform: '—', isHalt: false },
      { stationCode: 'PRYJ', stationName: 'Prayagraj Junction', day: 1, scheduledArrival: '12:08', scheduledDeparture: '12:10', haltMinutes: 2, distanceKm: 635, platform: '6', isHalt: true },
      { stationCode: 'GYN', stationName: 'Gyanpur Road', day: 1, scheduledArrival: '13:02', scheduledDeparture: '13:02', haltMinutes: 0, distanceKm: 706, platform: '—', isHalt: false },
      { stationCode: 'BSB', stationName: 'Varanasi Junction', day: 1, scheduledArrival: '14:00', scheduledDeparture: 'Dest', haltMinutes: 0, distanceKm: 771, platform: '1', isHalt: true },
    ],
    coaches: [
      c('C1', 'CC', 'Driving CC · 44 seats', 44),
      c('C2', 'CC', 'Chair Car · 78 seats', 78),
      c('C3', 'CC', 'Chair Car · 78 seats', 78),
      c('C4', 'CC', 'Chair Car · 78 seats', 78),
      c('C5', 'CC', 'Chair Car · 78 seats', 78),
      c('C6', 'CC', 'Chair Car · 78 seats', 78),
      c('C7', 'CC', 'Chair Car · 78 seats', 78),
      c('E1', 'EC', 'Executive · 52 seats', 52),
      c('E2', 'EC', 'Executive · 52 seats', 52),
      c('C8', 'CC', 'Chair Car · 78 seats', 78),
      c('C9', 'CC', 'Chair Car · 78 seats', 78),
      c('C10', 'CC', 'Chair Car · 78 seats', 78),
      c('C11', 'CC', 'Chair Car · 78 seats', 78),
      c('C12', 'CC', 'Chair Car · 78 seats', 78),
      c('C13', 'CC', 'Chair Car · 78 seats', 78),
      c('C14', 'CC', 'Driving CC · 44 seats', 44),
    ],
  },

  '12555': {
    trainNumber: '12555',
    trainName: 'Gorakhdham Superfast Express',
    type: 'Superfast',
    fromCode: 'GKP',
    fromName: 'Gorakhpur Junction',
    toCode: 'BTI',
    toName: 'Bathinda Junction',
    runningDays: ALL_DAYS,
    totalDistanceKm: 1123,
    durationMinutes: 1205, // 20h 05m
    baseDelayMinutes: 38, // Major red delay (30+ min)
    stops: [
      { stationCode: 'GKP', stationName: 'Gorakhpur Junction', day: 1, scheduledArrival: 'Source', scheduledDeparture: '16:20', haltMinutes: 0, distanceKm: 0, platform: '9', isHalt: true },
      { stationCode: 'KLD', stationName: 'Khalilabad', day: 1, scheduledArrival: '16:54', scheduledDeparture: '16:56', haltMinutes: 2, distanceKm: 34, platform: '1', isHalt: true },
      { stationCode: 'BST', stationName: 'Basti', day: 1, scheduledArrival: '17:19', scheduledDeparture: '17:22', haltMinutes: 3, distanceKm: 64, platform: '2', isHalt: true },
      { stationCode: 'BV', stationName: 'Babhnan', day: 1, scheduledArrival: '17:46', scheduledDeparture: '17:48', haltMinutes: 2, distanceKm: 93, platform: '1', isHalt: true },
      { stationCode: 'MUR', stationName: 'Mankapur Junction', day: 1, scheduledArrival: '18:13', scheduledDeparture: '18:15', haltMinutes: 2, distanceKm: 124, platform: '1', isHalt: true },
      { stationCode: 'GD', stationName: 'Gonda Junction', day: 1, scheduledArrival: '18:50', scheduledDeparture: '18:55', haltMinutes: 5, distanceKm: 153, platform: '1', isHalt: true },
      { stationCode: 'BBK', stationName: 'Barabanki Junction', day: 1, scheduledArrival: '20:33', scheduledDeparture: '20:35', haltMinutes: 2, distanceKm: 242, platform: '1', isHalt: true },
      { stationCode: 'LKO', stationName: 'Lucknow NR', day: 1, scheduledArrival: '21:20', scheduledDeparture: '21:30', haltMinutes: 10, distanceKm: 270, platform: '4', isHalt: true },
      { stationCode: 'ON', stationName: 'Unnao Junction', day: 1, scheduledArrival: '22:36', scheduledDeparture: '22:38', haltMinutes: 2, distanceKm: 325, platform: '1', isHalt: true },
      { stationCode: 'CNB', stationName: 'Kanpur Central', day: 1, scheduledArrival: '23:18', scheduledDeparture: '23:23', haltMinutes: 5, distanceKm: 343, platform: '5', isHalt: true },
      { stationCode: 'ETW', stationName: 'Etawah Junction', day: 2, scheduledArrival: '00:55', scheduledDeparture: '00:55', haltMinutes: 0, distanceKm: 482, platform: '—', isHalt: false },
      { stationCode: 'ALJN', stationName: 'Aligarh Junction', day: 2, scheduledArrival: '02:55', scheduledDeparture: '02:55', haltMinutes: 0, distanceKm: 651, platform: '—', isHalt: false },
      { stationCode: 'GZB', stationName: 'Ghaziabad Junction', day: 2, scheduledArrival: '04:40', scheduledDeparture: '04:40', haltMinutes: 0, distanceKm: 757, platform: '—', isHalt: false },
      { stationCode: 'NDLS', stationName: 'New Delhi', day: 2, scheduledArrival: '05:15', scheduledDeparture: '05:30', haltMinutes: 15, distanceKm: 777, platform: '4', isHalt: true },
      { stationCode: 'SSB', stationName: 'Shakurbasti', day: 2, scheduledArrival: '05:53', scheduledDeparture: '05:55', haltMinutes: 2, distanceKm: 787, platform: '1', isHalt: true },
      { stationCode: 'NNO', stationName: 'Nangloi', day: 2, scheduledArrival: '06:03', scheduledDeparture: '06:05', haltMinutes: 2, distanceKm: 794, platform: '1', isHalt: true },
      { stationCode: 'BGZ', stationName: 'Bahadurgarh', day: 2, scheduledArrival: '06:16', scheduledDeparture: '06:18', haltMinutes: 2, distanceKm: 807, platform: '1', isHalt: true },
      { stationCode: 'ROK', stationName: 'Rohtak Junction', day: 2, scheduledArrival: '06:48', scheduledDeparture: '06:50', haltMinutes: 2, distanceKm: 848, platform: '1', isHalt: true },
      { stationCode: 'KLNK', stationName: 'Kalanaur Kalan', day: 2, scheduledArrival: '07:23', scheduledDeparture: '07:25', haltMinutes: 2, distanceKm: 868, platform: '1', isHalt: true },
      { stationCode: 'BNW', stationName: 'Bhiwani', day: 2, scheduledArrival: '08:20', scheduledDeparture: '08:50', haltMinutes: 30, distanceKm: 897, platform: '1', isHalt: true },
      { stationCode: 'HSR', stationName: 'Hisar', day: 2, scheduledArrival: '09:35', scheduledDeparture: '09:40', haltMinutes: 5, distanceKm: 957, platform: '2', isHalt: true },
      { stationCode: 'BHT', stationName: 'Bhattu', day: 2, scheduledArrival: '10:13', scheduledDeparture: '10:15', haltMinutes: 2, distanceKm: 1004, platform: '1', isHalt: true },
      { stationCode: 'SSA', stationName: 'Sirsa', day: 2, scheduledArrival: '10:40', scheduledDeparture: '10:45', haltMinutes: 5, distanceKm: 1039, platform: '1', isHalt: true },
      { stationCode: 'BTI', stationName: 'Bathinda Junction', day: 2, scheduledArrival: '12:25', scheduledDeparture: 'Dest', haltMinutes: 0, distanceKm: 1123, platform: '3', isHalt: true },
    ],
    coaches: [
      c('ENG', 'ENG', 'WAP-7 Loco', 0, 20.5),
      c('SLR1', 'SLR', 'Guard / Luggage'),
      c('GEN1', 'GEN', 'General Unreserved', 90),
      c('GEN2', 'GEN', 'General Unreserved', 90),
      c('H1', '1A', '1A · 24 berths', 24),
      c('A1', '2A', '2A · 52 berths', 52),
      c('A2', '2A', '2A · 52 berths', 52),
      c('B1', '3A', '3A · 72 berths', 72),
      c('B2', '3A', '3A · 72 berths', 72),
      c('B3', '3A', '3A · 72 berths', 72),
      c('B4', '3A', '3A · 72 berths', 72),
      c('B5', '3A', '3A · 72 berths', 72),
      c('PC', 'PC', 'Pantry Car'),
      c('S1', 'SL', 'Sleeper · 80 berths', 80),
      c('S2', 'SL', 'Sleeper · 80 berths', 80),
      c('S3', 'SL', 'Sleeper · 80 berths', 80),
      c('S4', 'SL', 'Sleeper · 80 berths', 80),
      c('S5', 'SL', 'Sleeper · 80 berths', 80),
      c('S6', 'SL', 'Sleeper · 80 berths', 80),
      c('GEN3', 'GEN', 'General Unreserved', 90),
      c('GEN4', 'GEN', 'General Unreserved', 90),
      c('EOG', 'EOG', 'Power Car'),
    ],
  },

  '12423': {
    trainNumber: '12423',
    trainName: 'Dibrugarh - New Delhi Rajdhani Express',
    type: 'Rajdhani',
    fromCode: 'DBRG',
    fromName: 'Dibrugarh',
    toCode: 'NDLS',
    toName: 'New Delhi',
    runningDays: ALL_DAYS,
    totalDistanceKm: 2434,
    durationMinutes: 2275, // 37h 55m
    baseDelayMinutes: 22, // Minor amber delay
    stops: [
      { stationCode: 'DBRG', stationName: 'Dibrugarh', day: 1, scheduledArrival: 'Source', scheduledDeparture: '20:35', haltMinutes: 0, distanceKm: 0, platform: '1', isHalt: true },
      { stationCode: 'NTSK', stationName: 'New Tinsukia Junction', day: 1, scheduledArrival: '21:20', scheduledDeparture: '21:30', haltMinutes: 10, distanceKm: 42, platform: '1', isHalt: true },
      { stationCode: 'MXN', stationName: 'Mariani Junction', day: 1, scheduledArrival: '23:40', scheduledDeparture: '23:45', haltMinutes: 5, distanceKm: 135, platform: '1', isHalt: true },
      { stationCode: 'FKG', stationName: 'Furkating Junction', day: 2, scheduledArrival: '00:45', scheduledDeparture: '00:47', haltMinutes: 2, distanceKm: 173, platform: '1', isHalt: true },
      { stationCode: 'DMV', stationName: 'Dimapur', day: 2, scheduledArrival: '02:00', scheduledDeparture: '02:07', haltMinutes: 7, distanceKm: 244, platform: '1', isHalt: true },
      { stationCode: 'DPU', stationName: 'Diphu', day: 2, scheduledArrival: '02:42', scheduledDeparture: '02:44', haltMinutes: 2, distanceKm: 281, platform: '1', isHalt: true },
      { stationCode: 'LMG', stationName: 'Lumding Junction', day: 2, scheduledArrival: '03:15', scheduledDeparture: '03:20', haltMinutes: 5, distanceKm: 313, platform: '2', isHalt: true },
      { stationCode: 'CPK', stationName: 'Chaparmukh Junction', day: 2, scheduledArrival: '04:36', scheduledDeparture: '04:38', haltMinutes: 2, distanceKm: 403, platform: '1', isHalt: true },
      { stationCode: 'GHY', stationName: 'Guwahati', day: 2, scheduledArrival: '06:20', scheduledDeparture: '06:35', haltMinutes: 15, distanceKm: 494, platform: '1', isHalt: true },
      { stationCode: 'RNY', stationName: 'Rangiya Junction', day: 2, scheduledArrival: '07:28', scheduledDeparture: '07:30', haltMinutes: 2, distanceKm: 542, platform: '1', isHalt: true },
      { stationCode: 'NBQ', stationName: 'New Bongaigaon Junction', day: 2, scheduledArrival: '09:00', scheduledDeparture: '09:10', haltMinutes: 10, distanceKm: 651, platform: '1', isHalt: true },
      { stationCode: 'KOJ', stationName: 'Kokrajhar', day: 2, scheduledArrival: '09:50', scheduledDeparture: '09:52', haltMinutes: 2, distanceKm: 681, platform: '1', isHalt: true },
      { stationCode: 'NCB', stationName: 'New Cooch Behar', day: 2, scheduledArrival: '10:58', scheduledDeparture: '11:00', haltMinutes: 2, distanceKm: 781, platform: '1', isHalt: true },
      { stationCode: 'NJP', stationName: 'New Jalpaiguri', day: 2, scheduledArrival: '13:05', scheduledDeparture: '13:15', haltMinutes: 10, distanceKm: 907, platform: '1', isHalt: true },
      { stationCode: 'KNE', stationName: 'Kishanganj', day: 2, scheduledArrival: '14:20', scheduledDeparture: '14:22', haltMinutes: 2, distanceKm: 994, platform: '1', isHalt: true },
      { stationCode: 'KIR', stationName: 'Katihar Junction', day: 2, scheduledArrival: '16:20', scheduledDeparture: '16:30', haltMinutes: 10, distanceKm: 1096, platform: '4', isHalt: true },
      { stationCode: 'NNA', stationName: 'Naugachia', day: 2, scheduledArrival: '17:08', scheduledDeparture: '17:10', haltMinutes: 2, distanceKm: 1152, platform: '1', isHalt: true },
      { stationCode: 'MNE', stationName: 'Mansi Junction', day: 2, scheduledArrival: '18:03', scheduledDeparture: '18:05', haltMinutes: 2, distanceKm: 1219, platform: '1', isHalt: true },
      { stationCode: 'BJU', stationName: 'Barauni Junction', day: 2, scheduledArrival: '19:05', scheduledDeparture: '19:15', haltMinutes: 10, distanceKm: 1277, platform: '3', isHalt: true },
      { stationCode: 'PPTA', stationName: 'Patliputra', day: 2, scheduledArrival: '21:30', scheduledDeparture: '21:40', haltMinutes: 10, distanceKm: 1388, platform: '2', isHalt: true },
      { stationCode: 'DNR', stationName: 'Danapur', day: 2, scheduledArrival: '21:56', scheduledDeparture: '21:58', haltMinutes: 2, distanceKm: 1394, platform: '1', isHalt: true },
      { stationCode: 'DDU', stationName: 'Pt. Deen Dayal Upadhyaya Jn', day: 3, scheduledArrival: '00:53', scheduledDeparture: '01:00', haltMinutes: 7, distanceKm: 1609, platform: '3', isHalt: true },
      { stationCode: 'CNB', stationName: 'Kanpur Central', day: 3, scheduledArrival: '04:55', scheduledDeparture: '05:05', haltMinutes: 10, distanceKm: 1957, platform: '1', isHalt: true },
      { stationCode: 'ALJN', stationName: 'Aligarh Junction', day: 3, scheduledArrival: '08:15', scheduledDeparture: '08:15', haltMinutes: 0, distanceKm: 2302, platform: '—', isHalt: false },
      { stationCode: 'GZB', stationName: 'Ghaziabad Junction', day: 3, scheduledArrival: '09:50', scheduledDeparture: '09:50', haltMinutes: 0, distanceKm: 2408, platform: '—', isHalt: false },
      { stationCode: 'NDLS', stationName: 'New Delhi', day: 3, scheduledArrival: '10:30', scheduledDeparture: 'Dest', haltMinutes: 0, distanceKm: 2434, platform: '12', isHalt: true },
    ],
    coaches: [
      c('ENG', 'ENG', 'WAP-7 Loco', 0, 20.5),
      c('EOG1', 'EOG', 'Generator Car'),
      c('B1', '3A', '3A · 72 berths', 72),
      c('B2', '3A', '3A · 72 berths', 72),
      c('B3', '3A', '3A · 72 berths', 72),
      c('B4', '3A', '3A · 72 berths', 72),
      c('B5', '3A', '3A · 72 berths', 72),
      c('B6', '3A', '3A · 72 berths', 72),
      c('B7', '3A', '3A · 72 berths', 72),
      c('B8', '3A', '3A · 72 berths', 72),
      c('B9', '3A', '3A · 72 berths', 72),
      c('B10', '3A', '3A · 72 berths', 72),
      c('PC', 'PC', 'Pantry Car'),
      c('A1', '2A', '2A · 52 berths', 52),
      c('A2', '2A', '2A · 52 berths', 52),
      c('A3', '2A', '2A · 52 berths', 52),
      c('A4', '2A', '2A · 52 berths', 52),
      c('H1', '1A', '1A · 24 berths', 24),
      c('H2', '1A', '1A · 24 berths', 24),
      c('EOG2', 'EOG', 'Generator Car'),
    ],
  },
};

export const FLAGSHIP_LIST: WimtTrainProfile[] = Object.values(FLAGSHIP_WIMT_TRAINS);

export function getWimtProfileForTrain(train: TrainSchedule): WimtTrainProfile {
  const exact = FLAGSHIP_WIMT_TRAINS[train.trainNumber];
  if (exact) return exact;

  const lowerType = train.type.toLowerCase();
  const hash = train.trainNumber
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  let coaches: CoachUnit[];
  if (lowerType.includes('vande')) {
    coaches = [
      c('C1', 'CC', 'Driving CC · 44', 44),
      c('C2', 'CC', 'Chair Car · 78', 78),
      c('C3', 'CC', 'Chair Car · 78', 78),
      c('C4', 'CC', 'Chair Car · 78', 78),
      c('E1', 'EC', 'Executive · 52', 52),
      c('C5', 'CC', 'Chair Car · 78', 78),
      c('C6', 'CC', 'Chair Car · 78', 78),
      c('C7', 'CC', 'Driving CC · 44', 44),
    ];
  } else if (lowerType.includes('shatabdi')) {
    coaches = [
      c('ENG', 'ENG', 'WAP-5 Loco', 0, 20.5),
      c('EOG1', 'EOG', 'Power Car'),
      c('E1', 'EC', 'Executive · 56', 56),
      ...Array.from({ length: 8 }, (_, i) => c(`C${i + 1}`, 'CC', 'Chair Car · 78', 78)),
      c('EOG2', 'EOG', 'Power Car'),
    ];
  } else if (lowerType.includes('rajdhani') || lowerType.includes('duronto')) {
    coaches = [
      c('ENG', 'ENG', 'WAP-7 Loco', 0, 20.5),
      c('EOG1', 'EOG', 'Power Car'),
      ...Array.from({ length: 6 }, (_, i) => c(`B${i + 1}`, '3A', '3A · 72 berths', 72)),
      c('PC', 'PC', 'Pantry Car'),
      c('A1', '2A', '2A · 52 berths', 52),
      c('A2', '2A', '2A · 52 berths', 52),
      c('H1', '1A', '1A · 24 berths', 24),
      c('EOG2', 'EOG', 'Power Car'),
    ];
  } else {
    coaches = [
      c('ENG', 'ENG', 'WAP-7 Loco', 0, 20.5),
      c('SLR1', 'SLR', 'Guard / Luggage'),
      c('GEN1', 'GEN', 'General', 90),
      c('H1', '1A', '1A · 24 berths', 24),
      c('A1', '2A', '2A · 52 berths', 52),
      c('B1', '3A', '3A · 72 berths', 72),
      c('B2', '3A', '3A · 72 berths', 72),
      c('B3', '3A', '3A · 72 berths', 72),
      c('PC', 'PC', 'Pantry Car'),
      ...Array.from({ length: 6 }, (_, i) => c(`S${i + 1}`, 'SL', 'Sleeper · 80 berths', 80)),
      c('GEN2', 'GEN', 'General', 90),
      c('EOG', 'EOG', 'Power Car'),
    ];
  }

  return {
    trainNumber: train.trainNumber,
    trainName: train.trainName,
    type: train.type,
    fromCode: train.fromCode,
    fromName: train.fromName,
    toCode: train.toCode,
    toName: train.toName,
    runningDays: train.runningDays.length > 0 ? train.runningDays : ALL_DAYS,
    totalDistanceKm: train.totalDistanceKm || (train.stops[train.stops.length - 1]?.distanceKm ?? 400),
    durationMinutes: train.durationMinutes || 420,
    baseDelayMinutes: hash % 5 === 0 ? 34 : hash % 3 === 0 ? 12 : 0,
    stops: train.stops.map((s, idx) => ({
      stationCode: s.stationCode,
      stationName: s.stationName,
      day: s.day || 1,
      scheduledArrival: s.scheduledArrival,
      scheduledDeparture: s.scheduledDeparture,
      haltMinutes: s.haltMinutes,
      distanceKm: s.distanceKm,
      platform: String(((hash + idx * 3) % 7) + 1),
      isHalt: s.isHalt !== false,
    })),
    coaches,
  };
}

export function getAllSearchableTrains(): TrainSchedule[] {
  const seen = new Set<string>();
  const list: TrainSchedule[] = [];
  for (const fp of FLAGSHIP_LIST) {
    seen.add(fp.trainNumber);
    list.push({
      trainNumber: fp.trainNumber,
      trainName: fp.trainName,
      type: fp.type,
      fromCode: fp.fromCode,
      fromName: fp.fromName,
      toCode: fp.toCode,
      toName: fp.toName,
      runningDays: fp.runningDays,
      totalDistanceKm: fp.totalDistanceKm,
      durationMinutes: fp.durationMinutes,
      stops: fp.stops.map((s) => ({
        stationCode: s.stationCode,
        stationName: s.stationName,
        day: s.day,
        scheduledArrival: s.scheduledArrival,
        scheduledDeparture: s.scheduledDeparture,
        haltMinutes: s.haltMinutes,
        distanceKm: s.distanceKm,
        isHalt: s.isHalt,
      })),
      source: 'local-ist',
    });
  }
  for (const tr of LOCAL_TRAINS) {
    if (!seen.has(tr.trainNumber)) {
      list.push(tr);
    }
  }
  return list;
}
