const fs = require('fs');
const path = require('path');

const csvFilePath = 'C:\\Users\\DELL\\.gemini\\antigravity-ide\\brain\\b2315d85-295f-4ee5-a07e-2de02f0707e1\\.user_uploaded\\media_1787758713153.csv';

function parseCSV(text) {
  const rows = [];
  let currentRow = [];
  let currentField = '';
  let insideQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentField += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === ',' && !insideQuotes) {
      currentRow.push(currentField);
      currentField = '';
    } else if ((char === '\r' || char === '\n') && !insideQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      currentRow.push(currentField);
      if (currentRow.length > 1 || (currentRow.length === 1 && currentRow[0] !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }
  if (currentField !== '' || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }
  return rows;
}

function cleanHtml(str) {
  if (!str) return '';
  return str
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanField(val) {
  if (!val) return '';
  const trimmed = val.trim();
  if (trimmed === 'N/A' || trimmed === 'NA' || trimmed === 'na' || trimmed === 'N/A, N/A' || trimmed === 'N/A, NA') {
    return '';
  }
  return cleanHtml(trimmed);
}

// Read and parse
const fileContent = fs.readFileSync(csvFilePath, 'utf8');
const allRows = parseCSV(fileContent);
const headers = allRows[0].map(h => h.trim());
const dataRows = allRows.slice(1);

const colMap = {};
headers.forEach((h, idx) => colMap[h] = idx);

// Map of canonical state names for clean lookup
const STATE_CANONICAL_MAP = {
  'andaman and nicobar islands': 'Andaman and Nicobar Islands',
  'andhra pradesh': 'Andhra Pradesh',
  'arunachal pradesh': 'Arunachal Pradesh',
  'assam': 'Assam',
  'bihar': 'Bihar',
  'chandigarh': 'Chandigarh',
  'chhattisgarh': 'Chhattisgarh',
  'dadra and nagar haveli': 'Dadra and Nagar Haveli',
  'daman and diu': 'Daman and Diu',
  'delhi': 'Delhi',
  'goa': 'Goa',
  'gujarat': 'Gujarat',
  'haryana': 'Haryana',
  'himachal pradesh': 'Himachal Pradesh',
  'jammu and kashmir': 'Jammu and Kashmir',
  'jharkhand': 'Jharkhand',
  'karnataka': 'Karnataka',
  'kerala': 'Kerala',
  'lakshadweep': 'Lakshadweep',
  'madhya pradesh': 'Madhya Pradesh',
  'maharashtra': 'Maharashtra',
  'manipur': 'Manipur',
  'meghalaya': 'Meghalaya',
  'mizoram': 'Mizoram',
  'nagaland': 'Nagaland',
  'odisha': 'Odisha',
  'puducherry': 'Puducherry',
  'punjab': 'Punjab',
  'rajasthan': 'Rajasthan',
  'sikkim': 'Sikkim',
  'tamil nadu': 'Tamil Nadu',
  'telangana': 'Telangana',
  'tripura': 'Tripura',
  'uttar pradesh': 'Uttar Pradesh',
  'uttarakhand': 'Uttarakhand',
  'west bengal': 'West Bengal'
};

const processedBanks = [];
const stateStats = {};
const allDistrictsSet = new Set();
const allCitiesSet = new Set();

dataRows.forEach((r, idx) => {
  const srNo = parseInt(r[colMap['Sr No']]) || (idx + 1);
  const name = cleanField(r[colMap['Blood Bank Name']]);
  const rawState = cleanField(r[colMap['State']]);
  const state = STATE_CANONICAL_MAP[rawState.toLowerCase()] || rawState;
  
  let district = cleanField(r[colMap['District']]);
  if (!district && name.includes('Rishikesh')) {
    district = 'Dehradun';
  }

  const city = cleanField(r[colMap['City']]);
  const address = cleanField(r[colMap['Address']]);
  const pincode = cleanField(r[colMap['Pincode']]);
  const contactNo = cleanField(r[colMap['Contact No']]);
  const mobile = cleanField(r[colMap['Mobile']]);
  const helpline = cleanField(r[colMap['Helpline']]);
  const fax = cleanField(r[colMap['Fax']]);
  const email = cleanField(r[colMap['Email']]);
  const website = cleanField(r[colMap['Website']]);
  const nodalOfficer = cleanField(r[colMap['Nodal Officer']]);
  const contactNodal = cleanField(r[colMap['Contact Nodal Officer']]);
  const mobileNodal = cleanField(r[colMap['Mobile Nodal Officer']]);
  const emailNodal = cleanField(r[colMap['Email Nodal Officer']]);
  const qualNodal = cleanField(r[colMap['Qualification Nodal Officer']]);
  const category = cleanField(r[colMap['Category']]) || 'General';
  const bloodComponent = cleanField(r[colMap['Blood Component Available']]);
  const apheresis = cleanField(r[colMap['Apheresis']]);
  const serviceTime = cleanField(r[colMap['Service Time']]) || '24x7';
  const licenseNum = cleanField(r[colMap['License #']]);
  const dateObtained = cleanField(r[colMap['Date License Obtained']]);
  const dateRenewal = cleanField(r[colMap['Date of Renewal']]);

  const latRaw = parseFloat(r[colMap['Latitude']]);
  const lngRaw = parseFloat(r[colMap['Longitude']]);

  // Coordinate validation
  let isValidCoord = false;
  let lat = null;
  let lng = null;

  if (!isNaN(latRaw) && !isNaN(lngRaw)) {
    if (latRaw !== 0 || lngRaw !== 0) {
      // Check if lat/lng are within standard India bounding box
      // India bounds: Lat approx 6°N - 38°N, Lng approx 68°E - 98°E
      // Also ensure lat is not duplicated to lng exactly (e.g. 21.725118, 21.725118)
      if (latRaw >= 6.0 && latRaw <= 38.0 && lngRaw >= 68.0 && lngRaw <= 98.0 && latRaw !== lngRaw) {
        isValidCoord = true;
        lat = Number(latRaw.toFixed(6));
        lng = Number(lngRaw.toFixed(6));
      }
    }
  }

  if (district) allDistrictsSet.add(`${state}__${district.toLowerCase()}`);
  if (city) allCitiesSet.add(`${state}__${city.toLowerCase()}`);

  // Track state stats
  if (!stateStats[state]) {
    stateStats[state] = {
      name: state,
      totalBanks: 0,
      districts: new Set(),
      cities: new Set(),
      componentCount: 0,
      apheresisCount: 0,
      validCoordsCount: 0
    };
  }
  stateStats[state].totalBanks++;
  if (district) stateStats[state].districts.add(district);
  if (city) stateStats[state].cities.add(city);
  if (bloodComponent.toUpperCase() === 'YES') stateStats[state].componentCount++;
  if (apheresis.toUpperCase() === 'YES') stateStats[state].apheresisCount++;
  if (isValidCoord) stateStats[state].validCoordsCount++;

  processedBanks.push({
    id: srNo,
    name,
    state,
    district,
    city,
    address,
    pincode,
    contactNo,
    mobile,
    helpline,
    fax,
    email,
    website: website.startsWith('http') ? website : (website ? `http://${website}` : ''),
    nodalOfficer,
    contactNodal,
    mobileNodal,
    emailNodal,
    qualNodal,
    category,
    hasComponent: bloodComponent.toUpperCase() === 'YES',
    hasApheresis: apheresis.toUpperCase() === 'YES',
    serviceTime,
    licenseNum,
    dateObtained,
    dateRenewal,
    lat,
    lng,
    isValidCoord
  });
});

// Convert sets to arrays in state stats
const finalStateStats = {};
for (const [st, obj] of Object.entries(stateStats)) {
  finalStateStats[st] = {
    name: st,
    totalBanks: obj.totalBanks,
    districtCount: obj.districts.size,
    districts: Array.from(obj.districts).sort(),
    cityCount: obj.cities.size,
    cities: Array.from(obj.cities).sort(),
    componentCount: obj.componentCount,
    apheresisCount: obj.apheresisCount,
    validCoordsCount: obj.validCoordsCount
  };
}

const finalPayload = {
  metadata: {
    totalRecords: processedBanks.length,
    totalStates: Object.keys(finalStateStats).length,
    totalDistricts: allDistrictsSet.size,
    totalCities: allCitiesSet.size,
    generatedAt: new Date().toISOString(),
    validCoordinatesCount: processedBanks.filter(b => b.isValidCoord).length,
    unplottableCoordinatesCount: processedBanks.filter(b => !b.isValidCoord).length
  },
  stateStats: finalStateStats,
  bloodBanks: processedBanks
};

// Target directory in public/data
const publicDataDir = path.join(__dirname, '..', 'public', 'data');
if (!fs.existsSync(publicDataDir)) {
  fs.mkdirSync(publicDataDir, { recursive: true });
}

const outputPath = path.join(publicDataDir, 'blood_banks.json');
fs.writeFileSync(outputPath, JSON.stringify(finalPayload), 'utf8');

console.log('Successfully generated:', outputPath);
console.log('Total blood banks:', finalPayload.metadata.totalRecords);
console.log('Total states/UTs:', finalPayload.metadata.totalStates);
console.log('Total districts:', finalPayload.metadata.totalDistricts);
console.log('Total cities:', finalPayload.metadata.totalCities);
console.log('Valid coordinates on map:', finalPayload.metadata.validCoordinatesCount);
console.log('Unplottable coordinates (directory only):', finalPayload.metadata.unplottableCoordinatesCount);
