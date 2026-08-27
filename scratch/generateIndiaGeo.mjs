import * as d3 from 'd3-geo';
import https from 'https';
import fs from 'fs';

const fetchJson = (url) => new Promise((resolve, reject) => {
  https.get(url, res => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => resolve(JSON.parse(data)));
    res.on('error', reject);
  });
});

async function run() {
  console.log('Fetching India GeoJSON...');
  const geojson = await fetchJson('https://raw.githubusercontent.com/adarshbiradar/maps-geojson/master/india.json');

  const width = 1000;
  const height = 1150;

  // We use Mercator projection fitted directly to India geometry
  const projection = d3.geoMercator();
  projection.fitExtent([[40, 40], [width - 40, height - 40]], geojson);

  const pathGenerator = d3.geoPath().projection(projection);

  console.log('Projection Scale:', projection.scale());
  console.log('Projection Translate:', projection.translate());

  // Generate states data
  const statesData = [];
  for (const feature of geojson.features) {
    const name = feature.properties.st_nm;
    const d = pathGenerator(feature);
    const bounds = pathGenerator.bounds(feature); // [[x0, y0], [x1, y1]]
    const centroid = pathGenerator.centroid(feature); // [x, y]
    
    // Zoom viewBox with comfortable, less aggressive padding & minimum viewport
    const w = bounds[1][0] - bounds[0][0];
    const h = bounds[1][1] - bounds[0][1];
    const cx = (bounds[0][0] + bounds[1][0]) / 2;
    const cy = (bounds[0][1] + bounds[1][1]) / 2;
    
    // Generous breathing room: target box size with min 420px
    const targetSize = Math.max(420, Math.max(w, h) * 1.4);
    
    const bx0 = Math.max(0, Math.min(width - targetSize, cx - targetSize / 2));
    const by0 = Math.max(0, Math.min(height - targetSize, cy - targetSize / 2));
    const bw = Math.min(width, targetSize);
    const bh = Math.min(height, targetSize);

    const viewBox = `${Math.round(bx0)} ${Math.round(by0)} ${Math.round(bw)} ${Math.round(bh)}`;

    statesData.push({
      id: 'IN-' + name.replace(/[^a-zA-Z0-9]+/g, '-').toUpperCase(),
      name: name,
      centroid: [Number(centroid[0].toFixed(2)), Number(centroid[1].toFixed(2))],
      viewBox: viewBox,
      d: d
    });
  }

  // Create an SVG snapshot to visually test
  let svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" style="background:#070708;">\n`;
  for (const st of statesData) {
    svgContent += `  <path id="${st.id}" d="${st.d}" fill="#161C20" stroke="#FFFFFF" stroke-width="1" />\n`;
  }

  // Test some blood bank coordinates
  const bloodBankData = JSON.parse(fs.readFileSync('public/data/blood_banks.json', 'utf8'));
  console.log('Total blood banks in dataset:', bloodBankData.bloodBanks.length);

  let plottedCount = 0;
  for (const b of bloodBankData.bloodBanks.slice(0, 500)) {
    if (b.isValidCoord && b.lat && b.lng) {
      const pt = projection([b.lng, b.lat]);
      if (pt && !isNaN(pt[0]) && !isNaN(pt[1])) {
        svgContent += `  <circle cx="${pt[0].toFixed(2)}" cy="${pt[1].toFixed(2)}" r="2" fill="#E21A3A" opacity="0.8" />\n`;
        plottedCount++;
      }
    }
  }
  svgContent += `</svg>`;

  fs.writeFileSync('scratch/india_preview.svg', svgContent);
  console.log(`Saved scratch/india_preview.svg with ${statesData.length} states and ${plottedCount} test markers.`);

  // Write out the production data module
  const code = `/**
 * LifeLink India Geographic Map Vector & Projection Definitions
 * Sourced from authentic India Administrative Boundaries (37 States & UTs).
 * Precision projected to 1000x1150 SVG canvas via calibrated D3 GeoMercator.
 */

export const MAP_VIEWBOX = {
  width: ${width},
  height: ${height},
  defaultViewBox: '0 0 ${width} ${height}'
};

// Projection calibration constants (Mercator)
const SCALE = ${projection.scale()};
const TRANSLATE = [${projection.translate()[0]}, ${projection.translate()[1]}];

/**
 * Projects a GPS coordinate (latitude, longitude) to SVG canvas coordinates (x, y)
 * using standard geographic Mercator formula matched exactly to the map paths.
 */
export function projectGeoToSvg(lat, lng) {
  if (lat == null || lng == null || isNaN(lat) || isNaN(lng)) return null;
  
  // Convert lat/lng to radians
  const lambda = (lng * Math.PI) / 180;
  const phi = (lat * Math.PI) / 180;

  // Mercator projection:
  // x = scale * lambda + tx
  // y = -scale * ln(tan(pi/4 + phi/2)) + ty
  const x = SCALE * lambda + TRANSLATE[0];
  const y = -SCALE * Math.log(Math.tan(Math.PI / 4 + phi / 2)) + TRANSLATE[1];

  if (isNaN(x) || isNaN(y)) return null;
  return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
}

/**
 * Lookup state geographic metadata by name or alias
 */
export function findStateGeo(stateName) {
  if (!stateName) return null;
  const q = stateName.trim().toLowerCase();
  return INDIA_STATES_DATA.find(s => 
    s.name.toLowerCase() === q ||
    s.id.toLowerCase() === q ||
    (s.aliases && s.aliases.some(a => a.toLowerCase() === q))
  ) || null;
}

/**
 * Authentic geographic boundaries for all Indian States & Union Territories
 */
export const INDIA_STATES_DATA = ${JSON.stringify(statesData, null, 2)};
`;

  fs.writeFileSync('src/data/indiaStatesGeo.js', code);
  console.log('Successfully updated src/data/indiaStatesGeo.js!');
}

run().catch(console.error);
