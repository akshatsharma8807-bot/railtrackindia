export interface IndianStateInfo {
  name: string;
  capital: string;
  type: 'State' | 'UT';
  lat: number;
  lng: number;
  samplePin: string;
  majorDistricts: string[];
}

export const INDIA_CENTER: [number, number] = [22.5937, 78.9629];
export const INDIA_BOUNDS: [[number, number], [number, number]] = [
  [6.4, 68.1],
  [37.2, 97.4],
];

// All 28 Indian States and 8 Union Territories
export const INDIAN_STATES: IndianStateInfo[] = [
  { name: 'Andhra Pradesh', capital: 'Amaravati', type: 'State', lat: 16.5062, lng: 80.6480, samplePin: '522001', majorDistricts: ['Guntur', 'Visakhapatnam', 'Vijayawada', 'Tirupati'] },
  { name: 'Arunachal Pradesh', capital: 'Itanagar', type: 'State', lat: 27.0844, lng: 93.6053, samplePin: '791111', majorDistricts: ['Papum Pare', 'Tawang', 'East Siang'] },
  { name: 'Assam', capital: 'Dispur', type: 'State', lat: 26.1445, lng: 91.7362, samplePin: '781001', majorDistricts: ['Kamrup Metro', 'Dibrugarh', 'Silchar', 'Jorhat'] },
  { name: 'Bihar', capital: 'Patna', type: 'State', lat: 25.5941, lng: 85.1376, samplePin: '800001', majorDistricts: ['Patna', 'Gaya', 'Muzaffarpur', 'Bhagalpur'] },
  { name: 'Chhattisgarh', capital: 'Raipur', type: 'State', lat: 21.2514, lng: 81.6296, samplePin: '492001', majorDistricts: ['Raipur', 'Bilaspur', 'Durg', 'Bastar'] },
  { name: 'Goa', capital: 'Panaji', type: 'State', lat: 15.4909, lng: 73.8278, samplePin: '403001', majorDistricts: ['North Goa', 'South Goa'] },
  { name: 'Gujarat', capital: 'Gandhinagar', type: 'State', lat: 23.0225, lng: 72.5714, samplePin: '380001', majorDistricts: ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot'] },
  { name: 'Haryana', capital: 'Chandigarh', type: 'State', lat: 28.4595, lng: 77.0266, samplePin: '122001', majorDistricts: ['Gurugram', 'Faridabad', 'Panipat', 'Ambala'] },
  { name: 'Himachal Pradesh', capital: 'Shimla', type: 'State', lat: 31.1048, lng: 77.1734, samplePin: '171001', majorDistricts: ['Shimla', 'Kangra', 'Kullu', 'Mandi'] },
  { name: 'Jharkhand', capital: 'Ranchi', type: 'State', lat: 23.3441, lng: 85.3096, samplePin: '834001', majorDistricts: ['Ranchi', 'East Singhbhum', 'Dhanbad', 'Bokaro'] },
  { name: 'Karnataka', capital: 'Bengaluru', type: 'State', lat: 12.9716, lng: 77.5946, samplePin: '560001', majorDistricts: ['Bengaluru Urban', 'Mysuru', 'Mangaluru', 'Hubballi'] },
  { name: 'Kerala', capital: 'Thiruvananthapuram', type: 'State', lat: 8.5241, lng: 76.9366, samplePin: '695001', majorDistricts: ['Thiruvananthapuram', 'Ernakulam', 'Kozhikode', 'Thrissur'] },
  { name: 'Madhya Pradesh', capital: 'Bhopal', type: 'State', lat: 23.2599, lng: 77.4126, samplePin: '462001', majorDistricts: ['Bhopal', 'Indore', 'Gwalior', 'Jabalpur'] },
  { name: 'Maharashtra', capital: 'Mumbai', type: 'State', lat: 19.0760, lng: 72.8777, samplePin: '400001', majorDistricts: ['Mumbai Suburban', 'Pune', 'Nagpur', 'Thane', 'Nashik'] },
  { name: 'Manipur', capital: 'Imphal', type: 'State', lat: 24.8170, lng: 93.9368, samplePin: '795001', majorDistricts: ['Imphal West', 'Imphal East', 'Thoubal'] },
  { name: 'Meghalaya', capital: 'Shillong', type: 'State', lat: 25.5788, lng: 91.8933, samplePin: '793001', majorDistricts: ['East Khasi Hills', 'West Garo Hills'] },
  { name: 'Mizoram', capital: 'Aizawl', type: 'State', lat: 23.7271, lng: 92.7176, samplePin: '796001', majorDistricts: ['Aizawl', 'Lunglei', 'Champhai'] },
  { name: 'Nagaland', capital: 'Kohima', type: 'State', lat: 25.6751, lng: 94.1086, samplePin: '797001', majorDistricts: ['Kohima', 'Dimapur', 'Mokokchung'] },
  { name: 'Odisha', capital: 'Bhubaneswar', type: 'State', lat: 20.2961, lng: 85.8245, samplePin: '751001', majorDistricts: ['Khordha', 'Cuttack', 'Puri', 'Sambalpur'] },
  { name: 'Punjab', capital: 'Chandigarh', type: 'State', lat: 30.9010, lng: 75.8573, samplePin: '141001', majorDistricts: ['Ludhiana', 'Amritsar', 'Jalandhar', 'Patiala'] },
  { name: 'Rajasthan', capital: 'Jaipur', type: 'State', lat: 26.9124, lng: 75.7873, samplePin: '302001', majorDistricts: ['Jaipur', 'Jodhpur', 'Udaipur', 'Kota'] },
  { name: 'Sikkim', capital: 'Gangtok', type: 'State', lat: 27.3389, lng: 88.6065, samplePin: '737101', majorDistricts: ['East Sikkim', 'Namchi', 'Mangan'] },
  { name: 'Tamil Nadu', capital: 'Chennai', type: 'State', lat: 13.0827, lng: 80.2707, samplePin: '600001', majorDistricts: ['Chennai', 'Coimbatore', 'Madurai', 'Salem'] },
  { name: 'Telangana', capital: 'Hyderabad', type: 'State', lat: 17.3850, lng: 78.4867, samplePin: '500001', majorDistricts: ['Hyderabad', 'Warangal', 'Nizamabad', 'Rangareddy'] },
  { name: 'Tripura', capital: 'Agartala', type: 'State', lat: 23.8315, lng: 91.2868, samplePin: '799001', majorDistricts: ['West Tripura', 'Gomati', 'Dhalai'] },
  { name: 'Uttar Pradesh', capital: 'Lucknow', type: 'State', lat: 26.8467, lng: 80.9462, samplePin: '226001', majorDistricts: ['Lucknow', 'Noida', 'Varanasi', 'Agra', 'Kanpur'] },
  { name: 'Uttarakhand', capital: 'Dehradun', type: 'State', lat: 30.3165, lng: 78.0322, samplePin: '248001', majorDistricts: ['Dehradun', 'Haridwar', 'Nainital', 'Haldwani', 'Udham Singh Nagar'] },
  { name: 'West Bengal', capital: 'Kolkata', type: 'State', lat: 22.5726, lng: 88.3639, samplePin: '700001', majorDistricts: ['Kolkata', 'Howrah', 'Darjeeling', 'Siliguri'] },
  // 8 Union Territories
  { name: 'Andaman and Nicobar Islands', capital: 'Port Blair', type: 'UT', lat: 11.6234, lng: 92.7265, samplePin: '744101', majorDistricts: ['South Andaman', 'Nicobar'] },
  { name: 'Chandigarh', capital: 'Chandigarh', type: 'UT', lat: 30.7333, lng: 76.7794, samplePin: '160001', majorDistricts: ['Chandigarh'] },
  { name: 'Dadra and Nagar Haveli and Daman and Diu', capital: 'Daman', type: 'UT', lat: 20.3974, lng: 72.8328, samplePin: '396210', majorDistricts: ['Daman', 'Diu', 'Silvassa'] },
  { name: 'Delhi', capital: 'New Delhi', type: 'UT', lat: 28.6139, lng: 77.2090, samplePin: '110001', majorDistricts: ['New Delhi', 'Central Delhi', 'South Delhi', 'Dwarka'] },
  { name: 'Jammu and Kashmir', capital: 'Srinagar', type: 'UT', lat: 34.0837, lng: 74.7973, samplePin: '190001', majorDistricts: ['Srinagar', 'Jammu', 'Anantnag'] },
  { name: 'Ladakh', capital: 'Leh', type: 'UT', lat: 34.1526, lng: 77.5771, samplePin: '194101', majorDistricts: ['Leh', 'Kargil'] },
  { name: 'Lakshadweep', capital: 'Kavaratti', type: 'UT', lat: 10.5667, lng: 72.6417, samplePin: '682555', majorDistricts: ['Lakshadweep'] },
  { name: 'Puducherry', capital: 'Puducherry', type: 'UT', lat: 11.9416, lng: 79.8083, samplePin: '605001', majorDistricts: ['Puducherry', 'Karaikal'] },
];

export const STATE_NAMES = INDIAN_STATES.map((s) => s.name);

export function searchIndianLocationsLocal(query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return INDIAN_STATES.filter(
    (s) =>
      s.name.toLowerCase().includes(q) ||
      s.capital.toLowerCase().includes(q) ||
      s.samplePin.startsWith(q) ||
      s.majorDistricts.some((d) => d.toLowerCase().includes(q))
  ).map((s) => ({
    name: s.capital,
    displayName: `${s.capital}, ${s.name} — PIN ${s.samplePin}`,
    lat: s.lat,
    lng: s.lng,
    state: s.name,
    district: s.majorDistricts[0] ?? s.capital,
    pinCode: s.samplePin,
  }));
}
