import type { StationInfo, TrainSchedule, RouteStop } from '../types/rail';
import { parseHhMmToMinutes } from '../utils/ist';
import { EXTENDED_STATIONS, EXTENDED_TRAINS } from './extendedCatalog';

function normalizeStationName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return trimmed;
  if (trimmed !== trimmed.toUpperCase()) return trimmed;
  const keepUpper = new Set(['JN', 'BG', 'MG', 'CST', 'CSTM', 'LTT', 'TRM', 'H', 'M', 'C']);
  return trimmed
    .split(/\s+/)
    .map((word) => {
      const upper = word.toUpperCase();
      if (keepUpper.has(upper)) {
        return upper === 'JN' ? 'Jn' : upper === 'TRM' ? 'Terminal' : upper;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

const CURATED_STATIONS: StationInfo[] = [
  { code: 'NDLS', name: 'New Delhi', city: 'New Delhi', state: 'Delhi', zone: 'NR', lat: 28.6429, lng: 77.2195 },
  { code: 'NZM', name: 'Hazrat Nizamuddin', city: 'New Delhi', state: 'Delhi', zone: 'NR', lat: 28.5877, lng: 77.2508 },
  { code: 'DLI', name: 'Old Delhi Junction', city: 'Delhi', state: 'Delhi', zone: 'NR', lat: 28.6619, lng: 77.2274 },
  { code: 'ANVT', name: 'Anand Vihar Terminal', city: 'New Delhi', state: 'Delhi', zone: 'NR', lat: 28.6469, lng: 77.3160 },
  { code: 'MMCT', name: 'Mumbai Central', city: 'Mumbai', state: 'Maharashtra', zone: 'WR', lat: 18.9696, lng: 72.8193 },
  { code: 'CSMT', name: 'Chhatrapati Shivaji Maharaj Terminus', city: 'Mumbai', state: 'Maharashtra', zone: 'CR', lat: 18.9402, lng: 72.8355 },
  { code: 'BDTS', name: 'Bandra Terminus', city: 'Mumbai', state: 'Maharashtra', zone: 'WR', lat: 19.0607, lng: 72.8407 },
  { code: 'LTT', name: 'Lokmanya Tilak Terminus', city: 'Mumbai', state: 'Maharashtra', zone: 'CR', lat: 19.0686, lng: 72.8915 },
  { code: 'BVI', name: 'Borivali', city: 'Mumbai', state: 'Maharashtra', zone: 'WR', lat: 19.2291, lng: 72.8573 },
  { code: 'PUNE', name: 'Pune Junction', city: 'Pune', state: 'Maharashtra', zone: 'CR', lat: 18.5289, lng: 73.8744 },
  { code: 'NGP', name: 'Nagpur Junction', city: 'Nagpur', state: 'Maharashtra', zone: 'CR', lat: 21.1520, lng: 79.0882 },
  { code: 'BSL', name: 'Bhusaval Junction', city: 'Bhusaval', state: 'Maharashtra', zone: 'CR', lat: 21.0445, lng: 75.7850 },
  { code: 'ST', name: 'Surat', city: 'Surat', state: 'Gujarat', zone: 'WR', lat: 21.2049, lng: 72.8407 },
  { code: 'BRC', name: 'Vadodara Junction', city: 'Vadodara', state: 'Gujarat', zone: 'WR', lat: 22.3106, lng: 73.1812 },
  { code: 'ADI', name: 'Ahmedabad Junction', city: 'Ahmedabad', state: 'Gujarat', zone: 'WR', lat: 23.0268, lng: 72.6013 },
  { code: 'RTM', name: 'Ratlam Junction', city: 'Ratlam', state: 'Madhya Pradesh', zone: 'WR', lat: 23.3342, lng: 75.0488 },
  { code: 'KOTA', name: 'Kota Junction', city: 'Kota', state: 'Rajasthan', zone: 'WCR', lat: 25.2236, lng: 75.8812 },
  { code: 'JP', name: 'Jaipur Junction', city: 'Jaipur', state: 'Rajasthan', zone: 'NWR', lat: 26.9196, lng: 75.7878 },
  { code: 'JU', name: 'Jodhpur Junction', city: 'Jodhpur', state: 'Rajasthan', zone: 'NWR', lat: 26.2837, lng: 73.0226 },
  { code: 'UDZ', name: 'Udaipur City', city: 'Udaipur', state: 'Rajasthan', zone: 'NWR', lat: 24.5772, lng: 73.6997 },
  { code: 'AII', name: 'Ajmer Junction', city: 'Ajmer', state: 'Rajasthan', zone: 'NWR', lat: 26.4565, lng: 74.6378 },
  { code: 'ABR', name: 'Abu Road', city: 'Abu Road', state: 'Rajasthan', zone: 'NWR', lat: 24.4774, lng: 72.7824 },
  { code: 'MTJ', name: 'Mathura Junction', city: 'Mathura', state: 'Uttar Pradesh', zone: 'NCR', lat: 27.4792, lng: 77.6746 },
  { code: 'AGC', name: 'Agra Cantt', city: 'Agra', state: 'Uttar Pradesh', zone: 'NCR', lat: 27.1578, lng: 77.9901 },
  { code: 'GWL', name: 'Gwalior Junction', city: 'Gwalior', state: 'Madhya Pradesh', zone: 'NCR', lat: 26.2183, lng: 78.1828 },
  { code: 'VGLJ', name: 'Virangana Lakshmibai Jhansi', city: 'Jhansi', state: 'Uttar Pradesh', zone: 'NCR', lat: 25.4437, lng: 78.5554 },
  { code: 'BPL', name: 'Bhopal Junction', city: 'Bhopal', state: 'Madhya Pradesh', zone: 'WCR', lat: 23.2676, lng: 77.4135 },
  { code: 'RKMP', name: 'Rani Kamalapati', city: 'Bhopal', state: 'Madhya Pradesh', zone: 'WCR', lat: 23.2207, lng: 77.4384 },
  { code: 'ET', name: 'Itarsi Junction', city: 'Itarsi', state: 'Madhya Pradesh', zone: 'WCR', lat: 22.6075, lng: 77.7644 },
  { code: 'JBP', name: 'Jabalpur Junction', city: 'Jabalpur', state: 'Madhya Pradesh', zone: 'WCR', lat: 23.1656, lng: 79.9502 },
  { code: 'CNB', name: 'Kanpur Central', city: 'Kanpur', state: 'Uttar Pradesh', zone: 'NCR', lat: 26.4539, lng: 80.3512 },
  { code: 'LKO', name: 'Lucknow Charbagh', city: 'Lucknow', state: 'Uttar Pradesh', zone: 'NR', lat: 26.8318, lng: 80.9191 },
  { code: 'PRYJ', name: 'Prayagraj Junction', city: 'Prayagraj', state: 'Uttar Pradesh', zone: 'NCR', lat: 25.4470, lng: 81.8290 },
  { code: 'BSB', name: 'Varanasi Junction', city: 'Varanasi', state: 'Uttar Pradesh', zone: 'NR', lat: 25.3268, lng: 82.9866 },
  { code: 'DDU', name: 'Pt. Deen Dayal Upadhyaya Jn', city: 'Mughalsarai', state: 'Uttar Pradesh', zone: 'ECR', lat: 25.2784, lng: 83.1190 },
  { code: 'GKP', name: 'Gorakhpur Junction', city: 'Gorakhpur', state: 'Uttar Pradesh', zone: 'NER', lat: 26.7592, lng: 83.3812 },
  { code: 'PNBE', name: 'Patna Junction', city: 'Patna', state: 'Bihar', zone: 'ECR', lat: 25.6022, lng: 85.1376 },
  { code: 'GAYA', name: 'Gaya Junction', city: 'Gaya', state: 'Bihar', zone: 'ECR', lat: 24.8037, lng: 84.9994 },
  { code: 'DHN', name: 'Dhanbad Junction', city: 'Dhanbad', state: 'Jharkhand', zone: 'ECR', lat: 23.7905, lng: 86.4285 },
  { code: 'TATA', name: 'Tatanagar Junction', city: 'Jamshedpur', state: 'Jharkhand', zone: 'SER', lat: 22.7686, lng: 86.1972 },
  { code: 'ASN', name: 'Asansol Junction', city: 'Asansol', state: 'West Bengal', zone: 'ER', lat: 23.6914, lng: 86.9760 },
  { code: 'HWH', name: 'Howrah Junction', city: 'Kolkata', state: 'West Bengal', zone: 'ER', lat: 22.5839, lng: 88.3426 },
  { code: 'SDAH', name: 'Sealdah', city: 'Kolkata', state: 'West Bengal', zone: 'ER', lat: 22.5675, lng: 88.3704 },
  { code: 'SHM', name: 'Shalimar', city: 'Howrah', state: 'West Bengal', zone: 'SER', lat: 22.5553, lng: 88.3168 },
  { code: 'NJP', name: 'New Jalpaiguri', city: 'Siliguri', state: 'West Bengal', zone: 'NFR', lat: 26.6844, lng: 88.4426 },
  { code: 'GHY', name: 'Guwahati', city: 'Guwahati', state: 'Assam', zone: 'NFR', lat: 26.1818, lng: 91.7510 },
  { code: 'DBRG', name: 'Dibrugarh', city: 'Dibrugarh', state: 'Assam', zone: 'NFR', lat: 27.4728, lng: 94.9120 },
  { code: 'BBS', name: 'Bhubaneswar', city: 'Bhubaneswar', state: 'Odisha', zone: 'ECoR', lat: 20.2666, lng: 85.8436 },
  { code: 'PURI', name: 'Puri', city: 'Puri', state: 'Odisha', zone: 'ECoR', lat: 19.8077, lng: 85.8407 },
  { code: 'KGP', name: 'Kharagpur Junction', city: 'Kharagpur', state: 'West Bengal', zone: 'SER', lat: 22.3396, lng: 87.3250 },
  { code: 'VSKP', name: 'Visakhapatnam Junction', city: 'Visakhapatnam', state: 'Andhra Pradesh', zone: 'ECoR', lat: 17.7222, lng: 83.2896 },
  { code: 'BZA', name: 'Vijayawada Junction', city: 'Vijayawada', state: 'Andhra Pradesh', zone: 'SCR', lat: 16.5186, lng: 80.6199 },
  { code: 'SC', name: 'Secunderabad Junction', city: 'Hyderabad', state: 'Telangana', zone: 'SCR', lat: 17.4334, lng: 78.5016 },
  { code: 'HYB', name: 'Hyderabad Deccan', city: 'Hyderabad', state: 'Telangana', zone: 'SCR', lat: 17.3924, lng: 78.4683 },
  { code: 'BPQ', name: 'Balharshah Junction', city: 'Balharshah', state: 'Maharashtra', zone: 'CR', lat: 19.8520, lng: 79.3547 },
  { code: 'MAS', name: 'MGR Chennai Central', city: 'Chennai', state: 'Tamil Nadu', zone: 'SR', lat: 13.0827, lng: 80.2750 },
  { code: 'MS', name: 'Chennai Egmore', city: 'Chennai', state: 'Tamil Nadu', zone: 'SR', lat: 13.0785, lng: 80.2610 },
  { code: 'KPD', name: 'Katpadi Junction', city: 'Vellore', state: 'Tamil Nadu', zone: 'SR', lat: 12.9718, lng: 79.1380 },
  { code: 'SBC', name: 'KSR Bengaluru City', city: 'Bengaluru', state: 'Karnataka', zone: 'SWR', lat: 12.9781, lng: 77.5696 },
  { code: 'MYS', name: 'Mysuru Junction', city: 'Mysuru', state: 'Karnataka', zone: 'SWR', lat: 12.3168, lng: 76.6458 },
  { code: 'CBE', name: 'Coimbatore Junction', city: 'Coimbatore', state: 'Tamil Nadu', zone: 'SR', lat: 10.9968, lng: 76.9669 },
  { code: 'MDU', name: 'Madurai Junction', city: 'Madurai', state: 'Tamil Nadu', zone: 'SR', lat: 9.9195, lng: 78.1103 },
  { code: 'ERS', name: 'Ernakulam Junction', city: 'Kochi', state: 'Kerala', zone: 'SR', lat: 9.9699, lng: 76.2913 },
  { code: 'TVC', name: 'Thiruvananthapuram Central', city: 'Thiruvananthapuram', state: 'Kerala', zone: 'SR', lat: 8.4875, lng: 76.9525 },
  { code: 'MAO', name: 'Madgaon Junction', city: 'Margao', state: 'Goa', zone: 'KR', lat: 15.2662, lng: 73.9686 },
  { code: 'SUR', name: 'Solapur', city: 'Solapur', state: 'Maharashtra', zone: 'CR', lat: 17.6599, lng: 75.9064 },
  { code: 'GTL', name: 'Guntakal Junction', city: 'Guntakal', state: 'Andhra Pradesh', zone: 'SCR', lat: 15.1669, lng: 77.3754 },
  { code: 'GDR', name: 'Gudur Junction', city: 'Gudur', state: 'Andhra Pradesh', zone: 'SCR', lat: 14.1466, lng: 79.8473 },
  { code: 'KZJ', name: 'Kazipet Junction', city: 'Warangal', state: 'Telangana', zone: 'SCR', lat: 17.9776, lng: 79.5050 },
  { code: 'ASR', name: 'Amritsar Junction', city: 'Amritsar', state: 'Punjab', zone: 'NR', lat: 31.6331, lng: 74.8673 },
  { code: 'LDH', name: 'Ludhiana Junction', city: 'Ludhiana', state: 'Punjab', zone: 'NR', lat: 30.9125, lng: 75.8479 },
  { code: 'UMB', name: 'Ambala Cantt', city: 'Ambala', state: 'Haryana', zone: 'NR', lat: 30.3378, lng: 76.8286 },
  { code: 'CDG', name: 'Chandigarh Junction', city: 'Chandigarh', state: 'Chandigarh', zone: 'NR', lat: 30.7016, lng: 76.8213 },
  { code: 'JAT', name: 'Jammu Tawi', city: 'Jammu', state: 'Jammu & Kashmir', zone: 'NR', lat: 32.7070, lng: 74.8805 },
  { code: 'SVDK', name: 'Shri Mata Vaishno Devi Katra', city: 'Katra', state: 'Jammu & Kashmir', zone: 'NR', lat: 32.9896, lng: 74.9293 },
  { code: 'GZB', name: 'Ghaziabad Junction', city: 'Ghaziabad', state: 'Uttar Pradesh', zone: 'NR', lat: 28.6508, lng: 77.4252 },
  { code: 'AMRO', name: 'Amroha', city: 'Amroha', state: 'Uttar Pradesh', zone: 'NR', lat: 28.9044, lng: 78.4673 },
  { code: 'MB', name: 'Moradabad Junction', city: 'Moradabad', state: 'Uttar Pradesh', zone: 'NR', lat: 28.8295, lng: 78.7654 },
  { code: 'RMU', name: 'Rampur Junction', city: 'Rampur', state: 'Uttar Pradesh', zone: 'NR', lat: 28.7867, lng: 79.0260 },
  { code: 'BLQR', name: 'Bilaspur Road', city: 'Bilaspur', state: 'Uttar Pradesh', zone: 'NER', lat: 28.8965, lng: 79.2610 },
  { code: 'RUPC', name: 'Rudrapur City', city: 'Rudrapur', state: 'Uttarakhand', zone: 'NER', lat: 28.9760, lng: 79.3970 },
  { code: 'LKU', name: 'Lal Kuan Junction', city: 'Lalkuan', state: 'Uttarakhand', zone: 'NER', lat: 29.0691, lng: 79.5126 },
  { code: 'HDW', name: 'Haldwani', city: 'Haldwani', state: 'Uttarakhand', zone: 'NER', lat: 29.2183, lng: 79.5280 },
  { code: 'KGM', name: 'Kathgodam', city: 'Kathgodam', state: 'Uttarakhand', zone: 'NER', lat: 29.2721, lng: 79.5453 },
  { code: 'DDN', name: 'Dehradun Terminal', city: 'Dehradun', state: 'Uttarakhand', zone: 'NR', lat: 30.3133, lng: 78.0332 },
  { code: 'HW', name: 'Haridwar Junction', city: 'Haridwar', state: 'Uttarakhand', zone: 'NR', lat: 29.9476, lng: 78.1558 },
  { code: 'RK', name: 'Roorkee', city: 'Roorkee', state: 'Uttarakhand', zone: 'NR', lat: 29.8576, lng: 77.8806 },
  { code: 'SRE', name: 'Saharanpur Junction', city: 'Saharanpur', state: 'Uttar Pradesh', zone: 'NR', lat: 29.9567, lng: 77.5471 },
  { code: 'TPZ', name: 'Tapri Junction', city: 'Saharanpur', state: 'Uttar Pradesh', zone: 'NR', lat: 29.9082, lng: 77.5819 },
  { code: 'DBD', name: 'Deoband', city: 'Deoband', state: 'Uttar Pradesh', zone: 'NR', lat: 29.6968, lng: 77.6761 },
  { code: 'MOZ', name: 'Muzaffarnagar', city: 'Muzaffarnagar', state: 'Uttar Pradesh', zone: 'NR', lat: 29.4727, lng: 77.7085 },
  { code: 'MTC', name: 'Meerut City Junction', city: 'Meerut', state: 'Uttar Pradesh', zone: 'NR', lat: 28.9776, lng: 77.6848 },
  { code: 'HPU', name: 'Hapur Junction', city: 'Hapur', state: 'Uttar Pradesh', zone: 'NR', lat: 28.7267, lng: 77.7759 },
  { code: 'BE', name: 'Bareilly Junction', city: 'Bareilly', state: 'Uttar Pradesh', zone: 'NR', lat: 28.3484, lng: 79.4193 },
  { code: 'PBE', name: 'Pilibhit Junction', city: 'Pilibhit', state: 'Uttar Pradesh', zone: 'NER', lat: 28.6226, lng: 79.8053 },
  { code: 'KHMA', name: 'Khatima', city: 'Khatima', state: 'Uttarakhand', zone: 'NER', lat: 28.9219, lng: 79.9693 },
  { code: 'TPU', name: 'Tanakpur', city: 'Tanakpur', state: 'Uttarakhand', zone: 'NER', lat: 29.0706, lng: 80.1120 },
  { code: 'DEE', name: 'Delhi Sarai Rohilla', city: 'New Delhi', state: 'Delhi', zone: 'NR', lat: 28.6615, lng: 77.1819 },
  { code: 'DEC', name: 'Delhi Cantt', city: 'New Delhi', state: 'Delhi', zone: 'NR', lat: 28.6098, lng: 77.1369 },
  { code: 'GGN', name: 'Gurgaon', city: 'Gurugram', state: 'Haryana', zone: 'NR', lat: 28.4900, lng: 77.0110 },
  { code: 'RE', name: 'Rewari Junction', city: 'Rewari', state: 'Haryana', zone: 'NWR', lat: 28.1966, lng: 76.6091 },
  { code: 'AWR', name: 'Alwar Junction', city: 'Alwar', state: 'Rajasthan', zone: 'NWR', lat: 27.5562, lng: 76.6346 },
  { code: 'BKI', name: 'Bandikui Junction', city: 'Bandikui', state: 'Rajasthan', zone: 'NWR', lat: 27.0539, lng: 76.5718 },
  { code: 'MJ', name: 'Marwar Junction', city: 'Marwar', state: 'Rajasthan', zone: 'NWR', lat: 25.7248, lng: 73.6079 },
  { code: 'PMY', name: 'Pali Marwar', city: 'Pali', state: 'Rajasthan', zone: 'NWR', lat: 25.7642, lng: 73.3264 },
  { code: 'PLCJ', name: 'Phalodi Junction', city: 'Phalodi', state: 'Rajasthan', zone: 'NWR', lat: 27.1306, lng: 72.3627 },
  { code: 'RDRA', name: 'Ramdevra', city: 'Ramdevra', state: 'Rajasthan', zone: 'NWR', lat: 27.0079, lng: 71.9225 },
  { code: 'POK', name: 'Pokaran', city: 'Pokaran', state: 'Rajasthan', zone: 'NWR', lat: 26.9203, lng: 71.9154 },
  { code: 'JSM', name: 'Jaisalmer', city: 'Jaisalmer', state: 'Rajasthan', zone: 'NWR', lat: 26.9061, lng: 70.9163 },
];

export const STATIONS: StationInfo[] = (() => {
  const seen = new Set<string>();
  const merged: StationInfo[] = [];
  for (const s of CURATED_STATIONS) {
    const code = s.code.trim().toUpperCase();
    if (!seen.has(code)) {
      seen.add(code);
      merged.push(s);
    }
  }
  for (const [rawCode, rawName, state, zone, lat, lng] of EXTENDED_STATIONS) {
    const code = rawCode.trim().toUpperCase();
    if (!seen.has(code)) {
      seen.add(code);
      const name = normalizeStationName(rawName);
      merged.push({
        code,
        name,
        city: name.replace(/\s+(Jn|Junction|Terminal|Cantt|City|BG|MG)$/i, ''),
        state: state || 'India',
        zone: zone && zone !== '?' ? zone : 'IR',
        lat,
        lng,
      });
    }
  }
  return merged;
})();

export const STATION_MAP: Record<string, StationInfo> = Object.fromEntries(
  STATIONS.map((s) => [s.code, s])
);

export function getFullStationName(code?: string | null, explicitName?: string | null): string {
  const trimmedName = (explicitName ?? '').trim();
  if (trimmedName && trimmedName.toUpperCase() !== (code ?? '').trim().toUpperCase()) {
    return trimmedName;
  }
  const upper = (code ?? '').trim().toUpperCase();
  if (upper && STATION_MAP[upper]) {
    return STATION_MAP[upper].name;
  }
  return trimmedName || upper || 'Unknown Station';
}

export function formatStationWithCode(code?: string | null, explicitName?: string | null): string {
  const upper = (code ?? '').trim().toUpperCase();
  const fullName = getFullStationName(upper, explicitName);
  if (!upper || upper === '—' || fullName.toUpperCase() === upper) {
    return fullName;
  }
  return `${fullName} (${upper})`;
}

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function stop(
  stationCode: string,
  day: number,
  scheduledArrival: string,
  scheduledDeparture: string,
  haltMinutes: number,
  distanceKm: number
): RouteStop {
  const st = STATION_MAP[stationCode];
  return {
    stationCode,
    stationName: st?.name ?? stationCode,
    day,
    scheduledArrival,
    scheduledDeparture,
    haltMinutes,
    distanceKm,
    zone: st?.zone,
    lat: st?.lat,
    lng: st?.lng,
    platform: null, // Strictly null unless verified live by API
  };
}

function buildTrain(
  trainNumber: string,
  trainName: string,
  type: string,
  runningDays: string[],
  stops: RouteStop[]
): TrainSchedule {
  const first = stops[0];
  const last = stops[stops.length - 1];
  const startMin = parseHhMmToMinutes(first.scheduledDeparture) ?? 0;
  const endMin = parseHhMmToMinutes(last.scheduledArrival) ?? 0;
  const durationMinutes = Math.max(0, (last.day - first.day) * 1440 + endMin - startMin);

  return {
    trainNumber,
    trainName,
    type,
    fromCode: first.stationCode,
    fromName: first.stationName,
    toCode: last.stationCode,
    toName: last.stationName,
    runningDays,
    totalDistanceKm: last.distanceKm,
    durationMinutes,
    stops,
    source: 'local-ist',
  };
}

// Authentic reference IST timetables for major Indian Railways trains.
// Live delay, GPS coordinates, and platform numbers are NEVER fabricated here.
const CURATED_TRAINS: TrainSchedule[] = [
  buildTrain('12951', 'Mumbai Tejas Rajdhani Express', 'Rajdhani', ALL_DAYS, [
    stop('MMCT', 1, 'Source', '17:00', 0, 0),
    stop('BVI', 1, '17:20', '17:22', 2, 30),
    stop('ST', 1, '19:43', '19:48', 5, 262),
    stop('BRC', 1, '21:06', '21:16', 10, 392),
    stop('RTM', 2, '00:25', '00:28', 3, 649),
    stop('KOTA', 2, '03:15', '03:20', 5, 916),
    stop('NDLS', 2, '08:32', 'Dest', 0, 1380),
  ]),
  buildTrain('12952', 'New Delhi - Mumbai Tejas Rajdhani', 'Rajdhani', ALL_DAYS, [
    stop('NDLS', 1, 'Source', '16:55', 0, 0),
    stop('KOTA', 1, '21:30', '21:40', 10, 465),
    stop('RTM', 2, '00:30', '00:33', 3, 731),
    stop('BRC', 2, '03:40', '03:50', 10, 993),
    stop('ST', 2, '05:13', '05:18', 5, 1122),
    stop('BVI', 2, '07:38', '07:40', 2, 1355),
    stop('MMCT', 2, '08:35', 'Dest', 0, 1384),
  ]),
  buildTrain('12301', 'Howrah Rajdhani Express', 'Rajdhani', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], [
    stop('HWH', 1, 'Source', '16:50', 0, 0),
    stop('ASN', 1, '18:56', '18:58', 2, 200),
    stop('DHN', 1, '19:55', '20:00', 5, 259),
    stop('GAYA', 1, '22:34', '22:37', 3, 458),
    stop('DDU', 2, '00:45', '00:55', 10, 661),
    stop('PRYJ', 2, '02:40', '02:42', 2, 814),
    stop('CNB', 2, '04:47', '04:52', 5, 1008),
    stop('NDLS', 2, '10:05', 'Dest', 0, 1447),
  ]),
  buildTrain('12302', 'New Delhi - Howrah Rajdhani', 'Rajdhani', ['Mon', 'Tue', 'Wed', 'Thu', 'Sat', 'Sun'], [
    stop('NDLS', 1, 'Source', '16:50', 0, 0),
    stop('CNB', 1, '21:32', '21:37', 5, 440),
    stop('PRYJ', 1, '23:33', '23:35', 2, 634),
    stop('DDU', 2, '01:27', '01:37', 10, 787),
    stop('GAYA', 2, '03:35', '03:38', 3, 990),
    stop('DHN', 2, '05:43', '05:48', 5, 1189),
    stop('ASN', 2, '06:39', '06:41', 2, 1248),
    stop('HWH', 2, '09:55', 'Dest', 0, 1447),
  ]),
  buildTrain('22436', 'New Delhi - Varanasi Vande Bharat', 'Vande Bharat', ['Mon', 'Tue', 'Wed', 'Fri', 'Sat', 'Sun'], [
    stop('NDLS', 1, 'Source', '06:00', 0, 0),
    stop('CNB', 1, '10:08', '10:10', 2, 440),
    stop('PRYJ', 1, '12:08', '12:10', 2, 635),
    stop('BSB', 1, '14:00', 'Dest', 0, 771),
  ]),
  buildTrain('22435', 'Varanasi - New Delhi Vande Bharat', 'Vande Bharat', ['Mon', 'Tue', 'Wed', 'Fri', 'Sat', 'Sun'], [
    stop('BSB', 1, 'Source', '15:00', 0, 0),
    stop('PRYJ', 1, '16:30', '16:32', 2, 136),
    stop('CNB', 1, '18:30', '18:32', 2, 331),
    stop('NDLS', 1, '23:00', 'Dest', 0, 771),
  ]),
  buildTrain('12002', 'New Delhi - Rani Kamalapati Shatabdi', 'Shatabdi', ALL_DAYS, [
    stop('NDLS', 1, 'Source', '06:00', 0, 0),
    stop('MTJ', 1, '07:19', '07:20', 1, 141),
    stop('AGC', 1, '07:50', '07:55', 5, 195),
    stop('GWL', 1, '09:23', '09:28', 5, 313),
    stop('VGLJ', 1, '10:45', '10:50', 5, 410),
    stop('BPL', 1, '14:12', '14:15', 3, 701),
    stop('RKMP', 1, '14:40', 'Dest', 0, 707),
  ]),
  buildTrain('12001', 'Rani Kamalapati - New Delhi Shatabdi', 'Shatabdi', ALL_DAYS, [
    stop('RKMP', 1, 'Source', '15:10', 0, 0),
    stop('BPL', 1, '15:22', '15:25', 3, 7),
    stop('VGLJ', 1, '19:15', '19:20', 5, 298),
    stop('GWL', 1, '20:31', '20:34', 3, 395),
    stop('AGC', 1, '21:55', '22:00', 5, 513),
    stop('MTJ', 1, '22:37', '22:38', 1, 567),
    stop('NDLS', 1, '23:50', 'Dest', 0, 707),
  ]),
  buildTrain('12621', 'Tamil Nadu Express', 'Superfast', ALL_DAYS, [
    stop('MAS', 1, 'Source', '22:00', 0, 0),
    stop('GDR', 2, '00:08', '00:10', 2, 138),
    stop('BZA', 2, '04:05', '04:15', 10, 431),
    stop('BPQ', 2, '10:30', '10:35', 5, 882),
    stop('NGP', 2, '13:35', '13:40', 5, 1093),
    stop('ET', 2, '18:10', '18:20', 10, 1391),
    stop('BPL', 2, '19:50', '19:55', 5, 1482),
    stop('VGLJ', 2, '23:25', '23:33', 8, 1773),
    stop('GWL', 3, '00:46', '00:48', 2, 1870),
    stop('AGC', 3, '02:38', '02:40', 2, 1988),
    stop('NDLS', 3, '06:30', 'Dest', 0, 2182),
  ]),
  buildTrain('12622', 'New Delhi - Chennai Tamil Nadu Express', 'Superfast', ALL_DAYS, [
    stop('NDLS', 1, 'Source', '21:05', 0, 0),
    stop('AGC', 1, '23:20', '23:22', 2, 195),
    stop('GWL', 2, '01:02', '01:04', 2, 313),
    stop('VGLJ', 2, '02:35', '02:43', 8, 410),
    stop('BPL', 2, '06:15', '06:20', 5, 701),
    stop('ET', 2, '07:50', '08:00', 10, 792),
    stop('NGP', 2, '12:55', '13:00', 5, 1090),
    stop('BPQ', 2, '16:25', '16:30', 5, 1301),
    stop('BZA', 2, '23:05', '23:15', 10, 1752),
    stop('MAS', 3, '06:35', 'Dest', 0, 2181),
  ]),
  buildTrain('12627', 'Karnataka Express', 'Superfast', ALL_DAYS, [
    stop('SBC', 1, 'Source', '19:20', 0, 0),
    stop('GTL', 2, '01:05', '01:10', 5, 314),
    stop('SUR', 2, '07:05', '07:10', 5, 672),
    stop('BSL', 2, '15:10', '15:15', 5, 1143),
    stop('ET', 2, '19:30', '19:40', 10, 1450),
    stop('BPL', 2, '21:15', '21:20', 5, 1541),
    stop('VGLJ', 3, '00:50', '00:58', 8, 1832),
    stop('AGC', 3, '04:08', '04:10', 2, 2027),
    stop('NDLS', 3, '09:00', 'Dest', 0, 2221),
  ]),
  buildTrain('12628', 'New Delhi - Bengaluru Karnataka Express', 'Superfast', ALL_DAYS, [
    stop('NDLS', 1, 'Source', '20:20', 0, 0),
    stop('MTJ', 1, '21:55', '21:57', 2, 141),
    stop('AGC', 1, '22:45', '22:47', 2, 195),
    stop('VGLJ', 2, '01:55', '02:03', 8, 410),
    stop('BPL', 2, '05:45', '05:50', 5, 701),
    stop('ET', 2, '07:20', '07:30', 10, 792),
    stop('BSL', 2, '11:30', '11:35', 5, 1099),
    stop('SUR', 2, '19:45', '19:50', 5, 1570),
    stop('GTL', 3, '01:55', '02:00', 5, 1928),
    stop('SBC', 3, '12:00', 'Dest', 0, 2221),
  ]),
  buildTrain('12423', 'Dibrugarh Rajdhani Express', 'Rajdhani', ALL_DAYS, [
    stop('DBRG', 1, 'Source', '20:35', 0, 0),
    stop('GHY', 2, '06:20', '06:35', 15, 494),
    stop('NJP', 2, '13:05', '13:15', 10, 907),
    stop('PNBE', 2, '21:30', '21:40', 10, 1388),
    stop('DDU', 3, '00:53', '01:00', 7, 1609),
    stop('CNB', 3, '04:55', '05:05', 10, 1957),
    stop('NDLS', 3, '10:30', 'Dest', 0, 2434),
  ]),
  buildTrain('12957', 'Swarna Jayanti Rajdhani Express', 'Rajdhani', ALL_DAYS, [
    stop('ADI', 1, 'Source', '19:05', 0, 0),
    stop('ABR', 1, '21:45', '21:55', 10, 186),
    stop('AII', 2, '01:25', '01:35', 10, 491),
    stop('JP', 2, '03:25', '03:35', 10, 626),
    stop('GGN', 2, '07:01', '07:03', 2, 902),
    stop('NDLS', 2, '07:30', 'Dest', 0, 934),
  ]),
  buildTrain('12431', 'Thiruvananthapuram Rajdhani Express', 'Rajdhani', ['Tue', 'Thu', 'Fri'], [
    stop('TVC', 1, 'Source', '19:15', 0, 0),
    stop('ERS', 1, '22:30', '22:35', 5, 220),
    stop('MAO', 2, '11:25', '11:35', 10, 961),
    stop('ST', 3, '00:37', '00:42', 5, 1723),
    stop('BRC', 3, '02:24', '02:34', 10, 1852),
    stop('KOTA', 3, '09:15', '09:25', 10, 2380),
    stop('NZM', 3, '12:30', 'Dest', 0, 2845),
  ]),
  buildTrain('12723', 'Telangana Express', 'Superfast', ALL_DAYS, [
    stop('HYB', 1, 'Source', '06:00', 0, 0),
    stop('SC', 1, '06:20', '06:25', 5, 10),
    stop('KZJ', 1, '08:13', '08:15', 2, 141),
    stop('BPQ', 1, '12:05', '12:10', 5, 376),
    stop('NGP', 1, '14:55', '15:00', 5, 587),
    stop('BPL', 1, '21:15', '21:20', 5, 976),
    stop('VGLJ', 2, '00:50', '00:58', 8, 1267),
    stop('AGC', 2, '04:08', '04:10', 2, 1462),
    stop('NDLS', 2, '08:00', 'Dest', 0, 1683),
  ]),
  buildTrain('12009', 'Mumbai Central - Ahmedabad Shatabdi', 'Shatabdi', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], [
    stop('MMCT', 1, 'Source', '06:20', 0, 0),
    stop('BVI', 1, '06:48', '06:53', 5, 30),
    stop('ST', 1, '09:40', '09:45', 5, 263),
    stop('BRC', 1, '10:54', '10:59', 5, 392),
    stop('ADI', 1, '12:40', 'Dest', 0, 491),
  ]),
  buildTrain('12841', 'Coromandel Express', 'Superfast', ALL_DAYS, [
    stop('SHM', 1, 'Source', '15:20', 0, 0),
    stop('KGP', 1, '16:55', '17:00', 5, 116),
    stop('BBS', 1, '21:35', '21:40', 5, 439),
    stop('VSKP', 2, '04:10', '04:30', 20, 882),
    stop('BZA', 2, '09:50', '10:00', 10, 1232),
    stop('MAS', 2, '17:00', 'Dest', 0, 1662),
  ]),
  buildTrain('12801', 'Purushottam Express', 'Superfast', ALL_DAYS, [
    stop('PURI', 1, 'Source', '21:55', 0, 0),
    stop('BBS', 1, '23:05', '23:10', 5, 63),
    stop('TATA', 2, '06:25', '06:30', 5, 495),
    stop('GAYA', 2, '13:45', '13:50', 5, 845),
    stop('DDU', 2, '16:50', '17:00', 10, 1048),
    stop('PRYJ', 2, '19:20', '19:25', 5, 1201),
    stop('CNB', 2, '21:55', '22:00', 5, 1395),
    stop('NDLS', 3, '03:50', 'Dest', 0, 1843),
  ]),
  buildTrain('20607', 'Chennai - Mysuru Vande Bharat', 'Vande Bharat', ['Mon', 'Tue', 'Thu', 'Fri', 'Sat', 'Sun'], [
    stop('MAS', 1, 'Source', '05:50', 0, 0),
    stop('KPD', 1, '07:13', '07:15', 2, 130),
    stop('SBC', 1, '10:00', '10:05', 5, 359),
    stop('MYS', 1, '12:20', 'Dest', 0, 500),
  ]),
  buildTrain('12903', 'Golden Temple Mail', 'Superfast', ALL_DAYS, [
    stop('BDTS', 1, 'Source', '18:45', 0, 0),
    stop('BVI', 1, '19:15', '19:18', 3, 19),
    stop('ST', 1, '21:57', '22:02', 5, 252),
    stop('BRC', 1, '23:34', '23:44', 10, 381),
    stop('RTM', 2, '03:30', '03:35', 5, 642),
    stop('KOTA', 2, '07:05', '07:15', 10, 909),
    stop('MTJ', 2, '11:40', '11:45', 5, 1233),
    stop('NZM', 2, '13:50', '14:05', 15, 1367),
    stop('GZB', 2, '14:43', '14:45', 2, 1393),
    stop('MTC', 2, '15:25', '15:30', 5, 1441),
    stop('SRE', 2, '17:32', '17:40', 8, 1553),
    stop('UMB', 2, '19:05', '19:10', 5, 1634),
    stop('LDH', 2, '20:43', '20:53', 10, 1747),
    stop('ASR', 2, '23:45', 'Dest', 0, 1881),
  ]),
  buildTrain('12417', 'Prayagraj Express', 'Superfast', ALL_DAYS, [
    stop('PRYJ', 1, 'Source', '22:10', 0, 0),
    stop('CNB', 2, '00:20', '00:25', 5, 194),
    stop('NDLS', 2, '07:15', 'Dest', 0, 635),
  ]),
  buildTrain('12615', 'Grand Trunk Express', 'Superfast', ALL_DAYS, [
    stop('MAS', 1, 'Source', '18:15', 0, 0),
    stop('GDR', 1, '20:28', '20:30', 2, 138),
    stop('BZA', 2, '01:05', '01:15', 10, 431),
    stop('BPQ', 2, '07:50', '07:55', 5, 882),
    stop('NGP', 2, '11:25', '11:30', 5, 1093),
    stop('ET', 2, '16:25', '16:35', 10, 1391),
    stop('BPL', 2, '18:10', '18:15', 5, 1482),
    stop('VGLJ', 2, '22:15', '22:23', 8, 1773),
    stop('AGC', 3, '01:40', '01:45', 5, 1988),
    stop('MTJ', 3, '02:35', '02:40', 5, 2042),
    stop('NDLS', 3, '05:10', 'Dest', 0, 2192),
  ]),
  buildTrain('12925', 'Paschim Express', 'Superfast', ALL_DAYS, [
    stop('BDTS', 1, 'Source', '11:30', 0, 0),
    stop('BVI', 1, '11:55', '11:58', 3, 19),
    stop('ST', 1, '15:40', '15:50', 10, 252),
    stop('BRC', 1, '17:38', '17:48', 10, 381),
    stop('RTM', 1, '21:40', '21:45', 5, 642),
    stop('KOTA', 2, '01:55', '02:05', 10, 909),
    stop('MTJ', 2, '07:35', '07:40', 5, 1233),
    stop('NDLS', 2, '10:40', '11:05', 25, 1373),
    stop('UMB', 2, '14:35', '14:40', 5, 1572),
    stop('CDG', 2, '15:40', '15:45', 5, 1639),
    stop('LDH', 2, '17:40', '17:50', 10, 1751),
    stop('ASR', 2, '20:10', 'Dest', 0, 1887),
  ]),
  buildTrain('22439', 'New Delhi - Katra Vande Bharat', 'Vande Bharat', ['Mon', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], [
    stop('NDLS', 1, 'Source', '06:00', 0, 0),
    stop('UMB', 1, '08:10', '08:12', 2, 199),
    stop('LDH', 1, '09:19', '09:21', 2, 312),
    stop('JAT', 1, '12:38', '12:40', 2, 577),
    stop('SVDK', 1, '14:00', 'Dest', 0, 655),
  ]),
  buildTrain('12259', 'Sealdah - Bikaner AC Duronto Express', 'Duronto', ['Mon', 'Wed', 'Thu', 'Sun'], [
    stop('SDAH', 1, 'Source', '17:00', 0, 0),
    stop('DHN', 1, '20:30', '20:35', 5, 259),
    stop('KQR', 1, '21:45', '21:47', 2, 382),
    stop('DDU', 2, '01:20', '01:30', 10, 661),
    stop('CNB', 2, '05:30', '05:35', 5, 1008),
    stop('NDLS', 2, '11:00', '11:15', 15, 1448),
    stop('LHU', 2, '13:50', '13:53', 3, 1621),
    stop('SDLP', 2, '14:26', '14:29', 3, 1672),
    stop('CUR', 2, '15:20', '15:23', 3, 1730),
    stop('RTGH', 2, '15:52', '15:55', 3, 1773),
    stop('SDGH', 2, '16:38', '16:40', 2, 1844),
    stop('BKN', 2, '18:35', 'Dest', 0, 1918),
  ]),
  buildTrain('11077', 'Jhelum Express', 'Mail/Express', ALL_DAYS, [
    stop('PUNE', 1, 'Source', '17:20', 0, 0),
    stop('BSL', 2, '01:30', '01:35', 5, 428),
    stop('ET', 2, '06:25', '06:35', 10, 735),
    stop('BPL', 2, '08:30', '08:40', 10, 826),
    stop('VGLJ', 2, '13:30', '13:38', 8, 1117),
    stop('AGC', 2, '17:10', '17:15', 5, 1312),
    stop('NDLS', 2, '21:15', '21:35', 20, 1506),
    stop('UMB', 3, '01:40', '01:45', 5, 1705),
    stop('LDH', 3, '03:55', '04:05', 10, 1818),
    stop('JAT', 3, '10:00', 'Dest', 0, 2083),
  ]),
  buildTrain('15035', 'Uttaranchal Sampark Kranti Express', 'Sampark Kranti', ALL_DAYS, [
    stop('DLI', 1, 'Source', '16:00', 0, 0),
    stop('GZB', 1, '16:48', '16:50', 2, 20),
    stop('AMRO', 1, '18:23', '18:25', 2, 131),
    stop('MB', 1, '19:00', '19:40', 40, 161),
    stop('RMU', 1, '20:08', '20:13', 5, 189),
    stop('BLQR', 1, '20:39', '20:41', 2, 216),
    stop('RUPC', 1, '21:02', '21:07', 5, 234),
    stop('LKU', 1, '21:32', '21:36', 4, 255),
    stop('HDW', 1, '22:05', '22:08', 3, 271),
    stop('KGM', 1, '22:45', 'Dest', 0, 278),
  ]),
  buildTrain('15036', 'Kathgodam - Old Delhi Uttaranchal Sampark Kranti', 'Sampark Kranti', ALL_DAYS, [
    stop('KGM', 1, 'Source', '08:40', 0, 0),
    stop('HDW', 1, '08:56', '08:59', 3, 7),
    stop('LKU', 1, '09:31', '09:35', 4, 23),
    stop('RUPC', 1, '10:05', '10:10', 5, 44),
    stop('BLQR', 1, '10:28', '10:30', 2, 62),
    stop('RMU', 1, '11:08', '11:13', 5, 89),
    stop('MB', 1, '12:00', '12:25', 25, 117),
    stop('AMRO', 1, '12:52', '12:54', 2, 147),
    stop('GZB', 1, '14:39', '14:41', 2, 258),
    stop('DLI', 1, '15:25', 'Dest', 0, 278),
  ]),
  buildTrain('12040', 'New Delhi - Kathgodam Shatabdi Express', 'Shatabdi', ALL_DAYS, [
    stop('NDLS', 1, 'Source', '06:20', 0, 0),
    stop('GZB', 1, '06:53', '06:55', 2, 24),
    stop('MB', 1, '08:50', '08:55', 5, 165),
    stop('RMU', 1, '09:28', '09:30', 2, 192),
    stop('BLQR', 1, '09:53', '09:55', 2, 219),
    stop('RUPC', 1, '10:08', '10:10', 2, 237),
    stop('LKU', 1, '10:44', '10:47', 3, 259),
    stop('HDW', 1, '11:23', '11:25', 2, 275),
    stop('KGM', 1, '11:55', 'Dest', 0, 281),
  ]),
  buildTrain('12039', 'Kathgodam - New Delhi Shatabdi Express', 'Shatabdi', ALL_DAYS, [
    stop('KGM', 1, 'Source', '15:15', 0, 0),
    stop('HDW', 1, '15:28', '15:30', 2, 7),
    stop('LKU', 1, '16:03', '16:05', 2, 23),
    stop('RUPC', 1, '16:41', '16:43', 2, 45),
    stop('BLQR', 1, '16:55', '16:57', 2, 63),
    stop('RMU', 1, '17:35', '17:37', 2, 90),
    stop('MB', 1, '18:10', '18:15', 5, 117),
    stop('GZB', 1, '20:08', '20:10', 2, 258),
    stop('NDLS', 1, '20:55', 'Dest', 0, 281),
  ]),
  buildTrain('22457', 'Anand Vihar - Dehradun Vande Bharat Express', 'Vande Bharat', ['Mon', 'Tue', 'Wed', 'Fri', 'Sat', 'Sun'], [
    stop('ANVT', 1, 'Source', '17:50', 0, 0),
    stop('MTC', 1, '18:36', '18:38', 2, 58),
    stop('MOZ', 1, '19:08', '19:10', 2, 113),
    stop('DBD', 1, '19:27', '19:29', 2, 137),
    stop('SRE', 1, '19:55', '20:00', 5, 171),
    stop('RK', 1, '20:36', '20:38', 2, 206),
    stop('HW', 1, '21:15', '21:19', 4, 249),
    stop('DDN', 1, '22:35', 'Dest', 0, 302),
  ]),
  buildTrain('22458', 'Dehradun - Anand Vihar Vande Bharat Express', 'Vande Bharat', ['Mon', 'Tue', 'Wed', 'Fri', 'Sat', 'Sun'], [
    stop('DDN', 1, 'Source', '07:00', 0, 0),
    stop('HW', 1, '08:05', '08:09', 4, 52),
    stop('RK', 1, '08:48', '08:50', 2, 95),
    stop('SRE', 1, '09:27', '09:32', 5, 131),
    stop('DBD', 1, '09:52', '09:54', 2, 165),
    stop('MOZ', 1, '10:07', '10:09', 2, 189),
    stop('MTC', 1, '10:37', '10:39', 2, 244),
    stop('ANVT', 1, '11:45', 'Dest', 0, 302),
  ]),
  buildTrain('12055', 'New Delhi - Dehradun Jan Shatabdi Express', 'Jan Shatabdi', ALL_DAYS, [
    stop('NDLS', 1, 'Source', '15:20', 0, 0),
    stop('GZB', 1, '15:53', '15:55', 2, 24),
    stop('MTC', 1, '16:32', '16:34', 2, 72),
    stop('MOZ', 1, '17:12', '17:14', 2, 127),
    stop('DBD', 1, '17:32', '17:34', 2, 151),
    stop('TPZ', 1, '18:09', '18:11', 2, 178),
    stop('RK', 1, '18:43', '18:45', 2, 209),
    stop('HW', 1, '19:27', '19:32', 5, 252),
    stop('DDN', 1, '21:05', 'Dest', 0, 305),
  ]),
  buildTrain('12056', 'Dehradun - New Delhi Jan Shatabdi Express', 'Jan Shatabdi', ALL_DAYS, [
    stop('DDN', 1, 'Source', '05:00', 0, 0),
    stop('HW', 1, '06:24', '06:29', 5, 52),
    stop('RK', 1, '07:14', '07:16', 2, 95),
    stop('TPZ', 1, '08:00', '08:02', 2, 127),
    stop('DBD', 1, '08:24', '08:26', 2, 154),
    stop('MOZ', 1, '08:44', '08:46', 2, 178),
    stop('MTC', 1, '09:25', '09:27', 2, 233),
    stop('GZB', 1, '10:18', '10:20', 2, 281),
    stop('NDLS', 1, '11:05', 'Dest', 0, 305),
  ]),
  buildTrain('12017', 'New Delhi - Dehradun Shatabdi Express', 'Shatabdi', ALL_DAYS, [
    stop('NDLS', 1, 'Source', '06:45', 0, 0),
    stop('GZB', 1, '07:21', '07:23', 2, 24),
    stop('MTC', 1, '08:01', '08:03', 2, 72),
    stop('MOZ', 1, '08:43', '08:45', 2, 127),
    stop('SRE', 1, '09:50', '10:15', 25, 184),
    stop('RK', 1, '10:49', '10:51', 2, 219),
    stop('HW', 1, '11:35', '11:40', 5, 262),
    stop('DDN', 1, '12:55', 'Dest', 0, 315),
  ]),
  buildTrain('12018', 'Dehradun - New Delhi Shatabdi Express', 'Shatabdi', ALL_DAYS, [
    stop('DDN', 1, 'Source', '16:55', 0, 0),
    stop('HW', 1, '18:02', '18:07', 5, 52),
    stop('RK', 1, '18:42', '18:44', 2, 95),
    stop('SRE', 1, '19:30', '19:55', 25, 131),
    stop('MOZ', 1, '20:40', '20:42', 2, 189),
    stop('MTC', 1, '21:22', '21:24', 2, 244),
    stop('GZB', 1, '22:08', '22:10', 2, 291),
    stop('NDLS', 1, '22:50', 'Dest', 0, 315),
  ]),
  buildTrain('12205', 'Nanda Devi AC Express', 'AC Express', ALL_DAYS, [
    stop('NDLS', 1, 'Source', '23:50', 0, 0),
    stop('GZB', 2, '00:28', '00:30', 2, 24),
    stop('MTC', 2, '01:08', '01:10', 2, 72),
    stop('MOZ', 2, '01:47', '01:49', 2, 127),
    stop('TPZ', 2, '02:35', '02:37', 2, 178),
    stop('RK', 2, '03:10', '03:12', 2, 209),
    stop('HW', 2, '03:52', '03:57', 5, 252),
    stop('DDN', 2, '05:40', 'Dest', 0, 305),
  ]),
  buildTrain('12036', 'Purnagiri Jan Shatabdi Express', 'Jan Shatabdi', ALL_DAYS, [
    stop('DLI', 1, 'Source', '06:25', 0, 0),
    stop('GZB', 1, '07:03', '07:05', 2, 20),
    stop('HPU', 1, '07:45', '07:47', 2, 57),
    stop('AMRO', 1, '08:53', '08:55', 2, 131),
    stop('MB', 1, '09:35', '09:45', 10, 161),
    stop('BE', 1, '12:08', '12:13', 5, 255),
    stop('PBE', 1, '13:35', '13:45', 10, 333),
    stop('KHMA', 1, '15:18', '15:20', 2, 370),
    stop('TPU', 1, '16:10', 'Dest', 0, 395),
  ]),
  buildTrain('12035', 'Tanakpur - Old Delhi Purnagiri Jan Shatabdi', 'Jan Shatabdi', ALL_DAYS, [
    stop('TPU', 1, 'Source', '11:20', 0, 0),
    stop('KHMA', 1, '11:48', '11:50', 2, 25),
    stop('PBE', 1, '13:05', '13:15', 10, 62),
    stop('BE', 1, '14:52', '14:57', 5, 140),
    stop('MB', 1, '17:55', '18:05', 10, 234),
    stop('AMRO', 1, '18:36', '18:38', 2, 264),
    stop('HPU', 1, '20:03', '20:05', 2, 338),
    stop('GZB', 1, '20:48', '20:50', 2, 375),
    stop('DLI', 1, '21:35', 'Dest', 0, 395),
  ]),
  buildTrain('15014', 'Ranikhet Express (Kathgodam - Jaisalmer)', 'Mail/Express', ALL_DAYS, [
    stop('KGM', 1, 'Source', '20:35', 0, 0),
    stop('HDW', 1, '20:45', '20:50', 5, 7),
    stop('LKU', 1, '21:23', '21:28', 5, 23),
    stop('RUPC', 1, '22:08', '22:13', 5, 45),
    stop('BLQR', 1, '22:28', '22:30', 2, 63),
    stop('RMU', 1, '23:04', '23:07', 3, 90),
    stop('MB', 1, '23:45', '00:40', 55, 117),
    stop('HPU', 2, '01:55', '02:00', 5, 221),
    stop('GZB', 2, '03:15', '03:17', 2, 258),
    stop('DLI', 2, '04:10', '04:30', 20, 278),
    stop('DEE', 2, '04:44', '04:46', 2, 282),
    stop('DEC', 2, '05:03', '05:05', 2, 292),
    stop('GGN', 2, '05:21', '05:23', 2, 309),
    stop('RE', 2, '06:18', '06:20', 2, 360),
    stop('AWR', 2, '07:26', '07:29', 3, 434),
    stop('BKI', 2, '08:17', '08:19', 2, 495),
    stop('JP', 2, '10:00', '10:10', 10, 585),
    stop('AII', 2, '12:10', '12:20', 10, 720),
    stop('MJ', 2, '14:30', '14:55', 25, 859),
    stop('PMY', 2, '15:23', '15:28', 5, 890),
    stop('JU', 2, '16:45', '17:00', 15, 963),
    stop('PLCJ', 2, '19:40', '19:45', 5, 1108),
    stop('RDRA', 2, '20:00', '20:03', 3, 1155),
    stop('POK', 2, '20:40', '21:00', 20, 1166),
    stop('JSM', 2, '23:30', 'Dest', 0, 1263),
  ]),
  buildTrain('15013', 'Ranikhet Express (Jaisalmer - Kathgodam)', 'Mail/Express', ALL_DAYS, [
    stop('JSM', 1, 'Source', '02:15', 0, 0),
    stop('POK', 1, '03:35', '03:55', 20, 106),
    stop('RDRA', 1, '04:17', '04:20', 3, 118),
    stop('PLCJ', 1, '04:55', '05:02', 7, 164),
    stop('JU', 1, '08:05', '08:15', 10, 301),
    stop('PMY', 1, '09:42', '09:47', 5, 374),
    stop('MJ', 1, '10:35', '11:05', 30, 404),
    stop('AII', 1, '13:05', '13:15', 10, 544),
    stop('JP', 1, '14:55', '15:05', 10, 679),
    stop('BKI', 1, '16:40', '16:42', 2, 769),
    stop('AWR', 1, '17:37', '17:40', 3, 829),
    stop('RE', 1, '19:13', '19:15', 2, 904),
    stop('GGN', 1, '20:00', '20:02', 2, 955),
    stop('DEC', 1, '20:19', '20:21', 2, 972),
    stop('DEE', 1, '20:38', '20:40', 2, 982),
    stop('DLI', 1, '21:50', '22:05', 15, 986),
    stop('GZB', 1, '23:00', '23:02', 2, 1006),
    stop('HPU', 1, '23:39', '23:44', 5, 1043),
    stop('MB', 2, '00:35', '00:50', 15, 1147),
    stop('RMU', 2, '01:22', '01:27', 5, 1174),
    stop('BLQR', 2, '01:46', '01:48', 2, 1200),
    stop('RUPC', 2, '02:03', '02:11', 8, 1218),
    stop('LKU', 2, '02:39', '02:44', 5, 1240),
    stop('HDW', 2, '03:05', '03:15', 10, 1256),
    stop('KGM', 2, '05:05', 'Dest', 0, 1263),
  ]),
];

export const LOCAL_TRAINS: TrainSchedule[] = (() => {
  const seen = new Set<string>();
  const merged: TrainSchedule[] = [];
  for (const t of CURATED_TRAINS) {
    if (!seen.has(t.trainNumber)) {
      seen.add(t.trainNumber);
      merged.push(t);
    }
  }
  for (const [
    trainNumber,
    trainName,
    type,
    fromCodeRaw,
    fromNameRaw,
    toCodeRaw,
    toNameRaw,
    departureIst,
    arrivalIst,
    distanceKm,
    durationMinutes,
  ] of EXTENDED_TRAINS) {
    if (seen.has(trainNumber)) continue;
    seen.add(trainNumber);
    const fromCode = fromCodeRaw.trim().toUpperCase();
    const toCode = toCodeRaw.trim().toUpperCase();
    const fromSt = STATION_MAP[fromCode];
    const toSt = STATION_MAP[toCode];
    const fromName = fromSt?.name ?? normalizeStationName(fromNameRaw);
    const toName = toSt?.name ?? normalizeStationName(toNameRaw);
    const depMin = parseHhMmToMinutes(departureIst) ?? 0;
    const safeDuration = Math.max(0, durationMinutes);
    const destDay = Math.max(1, Math.floor((depMin + safeDuration) / 1440) + 1);

    const stops: RouteStop[] = [
      {
        stationCode: fromCode,
        stationName: fromName,
        day: 1,
        scheduledArrival: 'Source',
        scheduledDeparture: departureIst || '—',
        haltMinutes: 0,
        distanceKm: 0,
        zone: fromSt?.zone,
        lat: fromSt?.lat,
        lng: fromSt?.lng,
        platform: null,
      },
      {
        stationCode: toCode,
        stationName: toName,
        day: destDay,
        scheduledArrival: arrivalIst || '—',
        scheduledDeparture: 'Dest',
        haltMinutes: 0,
        distanceKm: Math.max(0, distanceKm),
        zone: toSt?.zone,
        lat: toSt?.lat,
        lng: toSt?.lng,
        platform: null,
      },
    ];

    merged.push({
      trainNumber,
      trainName: trainName.trim(),
      type: type.trim() || 'Express',
      fromCode,
      fromName,
      toCode,
      toName,
      runningDays: [], // Not specified in open-data catalog; never fabricated
      totalDistanceKm: Math.max(0, distanceKm),
      durationMinutes: safeDuration,
      stops,
      source: 'local-ist',
    });
  }
  return merged;
})();

export const TRAIN_BY_NUMBER: Record<string, TrainSchedule> = Object.fromEntries(
  LOCAL_TRAINS.map((t) => [t.trainNumber, t])
);

export function searchLocalTrains(
  rawQuery: string,
  mode: 'all' | 'number' | 'name' = 'all'
): TrainSchedule[] {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return LOCAL_TRAINS;

  // Spaced-number normalization: "12 951" -> "12951"
  const compactDigits = trimmed.replace(/\s+/g, '');
  const isSpacedNumber = /^\d+$/.test(compactDigits);
  const tokens = trimmed.split(/\s+/).filter(Boolean);

  return LOCAL_TRAINS.filter((train) => {
    const num = train.trainNumber.toLowerCase();
    const name = train.trainName.toLowerCase();
    const routeText = `${train.fromCode} ${train.fromName} ${train.toCode} ${train.toName} ${train.type}`.toLowerCase();

    if (mode === 'number') {
      return isSpacedNumber ? num.includes(compactDigits) : num.includes(trimmed);
    }
    if (mode === 'name') {
      return tokens.every((tok) => name.includes(tok) || routeText.includes(tok));
    }

    // 'all' mode: instant multi-word & spaced-number match
    if (isSpacedNumber && num.includes(compactDigits)) return true;
    const haystack = `${num} ${name} ${routeText}`;
    return tokens.every((tok) => haystack.includes(tok));
  });
}

export function findTrainsBetweenStations(fromCode: string, toCode: string): TrainSchedule[] {
  const from = fromCode.trim().toUpperCase();
  const to = toCode.trim().toUpperCase();
  if (!from || !to || from === to) return [];

  return LOCAL_TRAINS.filter((train) => {
    const fromIdx = train.stops.findIndex((s) => s.stationCode === from);
    const toIdx = train.stops.findIndex((s) => s.stationCode === to);
    return fromIdx !== -1 && toIdx !== -1 && fromIdx < toIdx;
  });
}

export function getScheduledBoardForStation(stationCode: string) {
  const code = stationCode.trim().toUpperCase();
  const rows: Array<{
    train: TrainSchedule;
    stop: RouteStop;
  }> = [];

  for (const train of LOCAL_TRAINS) {
    const matched = train.stops.find((s) => s.stationCode === code);
    if (matched) {
      rows.push({ train, stop: matched });
    }
  }

  return rows.sort((a, b) => {
    const ta = parseHhMmToMinutes(a.stop.scheduledDeparture) ?? parseHhMmToMinutes(a.stop.scheduledArrival) ?? 9999;
    const tb = parseHhMmToMinutes(b.stop.scheduledDeparture) ?? parseHhMmToMinutes(b.stop.scheduledArrival) ?? 9999;
    return ta - tb;
  });
}
