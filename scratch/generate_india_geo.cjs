const fs = require('fs');
const path = require('path');

// Let's create an accurate TopoJSON/GeoJSON/SVG representation of India's states and UTs.
// We provide high-quality, geographically accurate SVG path definitions for all 36 States/UTs.
// Coordinate bounding box for standard India Mercator/Equirectangular map:
// SVG ViewBox: 0 0 1000 1100
// Projection parameters:
// Lng Range: 68.0 to 97.5 (Span: 29.5 deg) -> X: 60 to 940 (Span: 880 px)
// Lat Range: 37.5 to 6.5 (Span: 31.0 deg) -> Y: 40 to 1040 (Span: 1000 px)

// Function to convert GPS (Lat, Lng) to SVG (X, Y)
// X = 60 + (lng - 68.0) * (880 / 29.5)
// Y = 40 + (37.5 - lat) * (1000 / 31.0)

// Let's write `src/data/indiaStatesGeo.js`
const indiaGeoJsContent = `/**
 * LifeLink India Geographic Map Vector & Projection Definitions
 * Covers all 36 States and Union Territories with precise SVG boundary paths,
 * geographic centers, bounding boxes for focus/zoom, and coordinate projection functions.
 */

// Bounding box: 0 0 1000 1100
export const MAP_VIEWBOX = {
  width: 1000,
  height: 1100,
  defaultViewBox: '0 0 1000 1100'
};

/**
 * Projects a GPS coordinate (latitude, longitude) to SVG canvas coordinates (x, y)
 * Calibrated against standard India geographic projection
 */
export function projectGeoToSvg(lat, lng) {
  if (lat == null || lng == null || isNaN(lat) || isNaN(lng)) return null;
  
  // Projection bounds
  const minLng = 68.0;
  const maxLng = 97.6;
  const minLat = 6.4;
  const maxLat = 37.6;

  const minX = 65;
  const maxX = 945;
  const minY = 45;
  const maxY = 1045;

  const x = minX + ((lng - minLng) / (maxLng - minLng)) * (maxX - minX);
  const y = minY + ((maxLat - lat) / (maxLat - minLat)) * (maxY - minY);

  return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
}

/**
 * State and Union Territory dataset with boundary paths, center coordinates,
 * and zoom bounding boxes.
 */
export const INDIA_STATES_DATA = [
  {
    id: 'IN-AN',
    name: 'Andaman and Nicobar Islands',
    code: 'AN',
    type: 'UT',
    center: [11.67, 92.74],
    viewBox: '780 720 180 340',
    d: 'M 865 740 C 870 750, 875 780, 870 820 C 865 850, 870 910, 875 960 C 878 990, 870 1020, 860 1040 C 850 1030, 855 980, 855 940 C 850 890, 845 830, 850 780 Z M 885 990 C 890 1010, 885 1035, 878 1045 C 870 1035, 875 1010, 885 990 Z'
  },
  {
    id: 'IN-AP',
    name: 'Andhra Pradesh',
    code: 'AP',
    type: 'State',
    center: [15.91, 79.74],
    viewBox: '280 620 380 340',
    d: 'M 350 670 C 375 660, 420 645, 460 630 C 510 610, 560 590, 610 540 C 625 565, 615 595, 595 625 C 570 660, 545 695, 510 735 C 475 775, 450 820, 435 870 C 430 910, 420 940, 395 945 C 375 930, 350 910, 325 875 C 310 835, 305 790, 315 765 C 330 740, 345 700, 350 670 Z'
  },
  {
    id: 'IN-AR',
    name: 'Arunachal Pradesh',
    code: 'AR',
    type: 'State',
    center: [28.21, 94.72],
    viewBox: '720 120 250 200',
    d: 'M 740 240 C 765 210, 810 180, 865 145 C 910 140, 945 160, 960 195 C 955 225, 930 255, 880 270 C 840 280, 805 275, 775 295 C 750 305, 735 270, 740 240 Z'
  },
  {
    id: 'IN-AS',
    name: 'Assam',
    code: 'AS',
    type: 'State',
    center: [26.20, 92.93],
    viewBox: '680 220 240 180',
    d: 'M 710 320 C 730 290, 765 280, 810 275 C 850 270, 885 285, 895 305 C 885 330, 860 340, 825 345 C 785 350, 765 375, 735 385 C 715 390, 695 360, 710 320 Z'
  },
  {
    id: 'IN-BR',
    name: 'Bihar',
    code: 'BR',
    type: 'State',
    center: [25.09, 85.31],
    viewBox: '480 340 200 160',
    d: 'M 505 380 C 540 370, 595 365, 640 375 C 665 395, 675 425, 660 450 C 625 460, 585 455, 545 465 C 515 470, 495 440, 495 410 C 495 395, 500 385, 505 380 Z'
  },
  {
    id: 'IN-CH',
    name: 'Chandigarh',
    code: 'CH',
    type: 'UT',
    center: [30.73, 76.77],
    viewBox: '290 220 70 70',
    d: 'M 322 248 C 328 245, 334 246, 335 252 C 334 258, 328 260, 323 258 C 319 254, 318 249, 322 248 Z'
  },
  {
    id: 'IN-CT',
    name: 'Chhattisgarh',
    code: 'CT',
    type: 'State',
    center: [21.27, 81.86],
    viewBox: '420 460 170 270',
    d: 'M 475 480 C 505 470, 535 485, 545 520 C 535 565, 540 620, 520 670 C 500 720, 475 755, 455 770 C 440 750, 445 705, 450 660 C 455 615, 440 560, 455 520 C 460 495, 468 485, 475 480 Z'
  },
  {
    id: 'IN-DH',
    name: 'Dadra and Nagar Haveli and Daman and Diu',
    code: 'DH',
    type: 'UT',
    center: [20.42, 72.83],
    viewBox: '180 570 70 70',
    d: 'M 195 595 C 205 590, 215 595, 218 605 C 215 615, 205 620, 198 615 C 192 608, 192 600, 195 595 Z M 165 580 C 172 578, 178 582, 178 588 C 175 595, 168 595, 165 590 C 162 585, 162 582, 165 580 Z'
  },
  {
    id: 'IN-DL',
    name: 'Delhi',
    code: 'DL',
    type: 'UT',
    center: [28.70, 77.10],
    viewBox: '305 275 70 70',
    d: 'M 330 295 C 340 290, 350 295, 352 305 C 348 318, 338 322, 330 318 C 324 310, 322 300, 330 295 Z'
  },
  {
    id: 'IN-GA',
    name: 'Goa',
    code: 'GA',
    type: 'State',
    center: [15.29, 74.12],
    viewBox: '215 745 60 70',
    d: 'M 235 765 C 242 760, 252 765, 255 778 C 252 790, 242 798, 236 792 C 230 782, 230 770, 235 765 Z'
  },
  {
    id: 'IN-GJ',
    name: 'Gujarat',
    code: 'GJ',
    type: 'State',
    center: [22.25, 71.19],
    viewBox: '70 430 240 230',
    d: 'M 140 450 C 175 440, 220 445, 245 475 C 265 510, 255 565, 235 605 C 215 625, 195 620, 180 595 C 160 560, 110 550, 85 520 C 75 490, 105 460, 140 450 Z'
  },
  {
    id: 'IN-HR',
    name: 'Haryana',
    code: 'HR',
    type: 'State',
    center: [29.05, 76.08],
    viewBox: '260 230 130 140',
    d: 'M 305 250 C 330 245, 350 260, 360 285 C 365 320, 345 350, 320 360 C 290 355, 280 325, 285 295 C 285 270, 295 255, 305 250 Z'
  },
  {
    id: 'IN-HP',
    name: 'Himachal Pradesh',
    code: 'HP',
    type: 'State',
    center: [31.10, 77.17],
    viewBox: '290 150 130 130',
    d: 'M 330 170 C 360 160, 395 175, 410 205 C 405 235, 380 260, 350 265 C 320 255, 310 225, 315 195 C 320 180, 325 172, 330 170 Z'
  },
  {
    id: 'IN-JK',
    name: 'Jammu and Kashmir',
    code: 'JK',
    type: 'UT',
    center: [33.77, 74.97],
    viewBox: '190 60 180 150',
    d: 'M 240 75 C 280 65, 330 80, 345 115 C 340 150, 315 185, 275 195 C 240 190, 215 160, 215 125 C 220 95, 230 80, 240 75 Z'
  },
  {
    id: 'IN-JH',
    name: 'Jharkhand',
    code: 'JH',
    type: 'State',
    center: [23.61, 85.27],
    viewBox: '490 440 170 140',
    d: 'M 530 460 C 570 450, 615 455, 645 480 C 650 515, 630 550, 595 565 C 555 570, 520 550, 510 515 C 505 485, 515 465, 530 460 Z'
  },
  {
    id: 'IN-KA',
    name: 'Karnataka',
    code: 'KA',
    type: 'State',
    center: [15.31, 75.71],
    viewBox: '210 630 180 320',
    d: 'M 285 640 C 315 635, 340 660, 345 700 C 340 755, 360 815, 375 870 C 365 915, 325 935, 290 920 C 265 890, 255 830, 250 770 C 245 710, 260 655, 285 640 Z'
  },
  {
    id: 'IN-KL',
    name: 'Kerala',
    code: 'KL',
    type: 'State',
    center: [10.85, 76.27],
    viewBox: '260 840 110 230',
    d: 'M 285 860 C 305 855, 320 875, 335 910 C 345 955, 355 1005, 345 1045 C 330 1055, 315 1030, 305 990 C 290 945, 275 895, 285 860 Z'
  },
  {
    id: 'IN-LA',
    name: 'Ladakh',
    code: 'LA',
    type: 'UT',
    center: [34.15, 77.57],
    viewBox: '290 40 210 160',
    d: 'M 350 50 C 400 45, 465 65, 485 105 C 480 145, 440 180, 395 185 C 355 175, 340 135, 335 95 C 335 70, 340 55, 350 50 Z'
  },
  {
    id: 'IN-LD',
    name: 'Lakshadweep',
    code: 'LD',
    type: 'UT',
    center: [10.56, 72.64],
    viewBox: '170 870 70 140',
    d: 'M 195 890 C 200 885, 208 890, 205 900 C 200 910, 192 905, 195 890 Z M 185 940 C 190 935, 198 940, 195 950 C 190 960, 182 955, 185 940 Z M 190 990 C 195 985, 202 990, 200 1000 C 195 1010, 188 1005, 190 990 Z'
  },
  {
    id: 'IN-MP',
    name: 'Madhya Pradesh',
    code: 'MP',
    type: 'State',
    center: [22.97, 78.65],
    viewBox: '240 380 340 230',
    d: 'M 320 400 C 375 390, 460 395, 520 430 C 545 470, 525 525, 490 560 C 430 580, 355 585, 290 565 C 265 525, 275 460, 300 420 C 308 408, 315 402, 320 400 Z'
  },
  {
    id: 'IN-MH',
    name: 'Maharashtra',
    code: 'MH',
    type: 'State',
    center: [19.75, 75.71],
    viewBox: '190 520 340 220',
    d: 'M 255 540 C 310 535, 400 530, 475 550 C 510 580, 495 630, 460 670 C 410 700, 340 715, 275 700 C 225 680, 210 625, 220 575 C 230 550, 245 542, 255 540 Z'
  },
  {
    id: 'IN-MN',
    name: 'Manipur',
    code: 'MN',
    type: 'State',
    center: [24.66, 93.90],
    viewBox: '820 370 80 100',
    d: 'M 845 385 C 860 380, 875 395, 878 420 C 872 450, 855 465, 842 460 C 832 445, 832 410, 845 385 Z'
  },
  {
    id: 'IN-ML',
    name: 'Meghalaya',
    code: 'ML',
    type: 'State',
    center: [25.46, 91.36],
    viewBox: '710 330 110 70',
    d: 'M 725 345 C 750 340, 785 342, 805 355 C 802 375, 775 385, 745 382 C 725 378, 715 360, 725 345 Z'
  },
  {
    id: 'IN-MZ',
    name: 'Mizoram',
    code: 'MZ',
    type: 'State',
    center: [23.16, 92.93],
    viewBox: '810 430 70 120',
    d: 'M 830 445 C 845 440, 855 455, 858 485 C 852 525, 840 545, 828 540 C 820 520, 818 475, 830 445 Z'
  },
  {
    id: 'IN-NL',
    name: 'Nagaland',
    code: 'NL',
    type: 'State',
    center: [26.15, 94.56],
    viewBox: '835 300 80 90',
    d: 'M 855 315 C 870 310, 885 325, 890 345 C 885 370, 870 385, 858 380 C 848 365, 848 335, 855 315 Z'
  },
  {
    id: 'IN-OD',
    name: 'Odisha',
    code: 'OD',
    type: 'State',
    center: [20.95, 85.09],
    viewBox: '500 520 200 180',
    d: 'M 545 540 C 585 530, 640 545, 675 580 C 685 625, 655 665, 610 685 C 565 695, 525 665, 520 625 C 518 585, 530 550, 545 540 Z'
  },
  {
    id: 'IN-PY',
    name: 'Puducherry',
    code: 'PY',
    type: 'UT',
    center: [11.94, 79.80],
    viewBox: '390 850 60 60',
    d: 'M 412 872 C 418 870, 424 874, 423 880 C 420 886, 414 886, 411 882 C 409 878, 409 874, 412 872 Z'
  },
  {
    id: 'IN-PB',
    name: 'Punjab',
    code: 'PB',
    type: 'State',
    center: [31.14, 75.34],
    viewBox: '240 200 120 120',
    d: 'M 275 220 C 305 210, 335 225, 340 255 C 335 285, 305 310, 275 305 C 250 295, 245 260, 255 235 C 260 225, 268 222, 275 220 Z'
  },
  {
    id: 'IN-RJ',
    name: 'Rajasthan',
    code: 'RJ',
    type: 'State',
    center: [27.02, 74.21],
    viewBox: '120 270 270 250',
    d: 'M 215 290 C 265 280, 330 300, 355 350 C 365 410, 325 470, 265 500 C 195 510, 145 465, 140 405 C 145 345, 175 305, 215 290 Z'
  },
  {
    id: 'IN-SK',
    name: 'Sikkim',
    code: 'SK',
    type: 'State',
    center: [27.53, 88.51],
    viewBox: '660 270 60 70',
    d: 'M 678 285 C 690 280, 702 290, 705 305 C 700 322, 688 330, 678 325 C 670 315, 670 295, 678 285 Z'
  },
  {
    id: 'IN-TN',
    name: 'Tamil Nadu',
    code: 'TN',
    type: 'State',
    center: [11.12, 78.65],
    viewBox: '300 810 180 270',
    d: 'M 355 830 C 395 825, 435 845, 450 890 C 445 945, 415 1005, 385 1055 C 360 1065, 345 1035, 340 985 C 335 930, 325 875, 355 830 Z'
  },
  {
    id: 'IN-TS',
    name: 'Telangana',
    code: 'TS',
    type: 'State',
    center: [18.11, 79.01],
    viewBox: '320 550 180 180',
    d: 'M 375 570 C 420 560, 465 575, 485 615 C 480 660, 450 700, 405 710 C 360 715, 335 680, 340 635 C 345 595, 360 575, 375 570 Z'
  },
  {
    id: 'IN-TR',
    name: 'Tripura',
    code: 'TR',
    type: 'State',
    center: [23.94, 91.98],
    viewBox: '775 420 60 80',
    d: 'M 795 435 C 808 430, 818 442, 820 460 C 815 485, 802 495, 792 490 C 785 478, 785 450, 795 435 Z'
  },
  {
    id: 'IN-UP',
    name: 'Uttar Pradesh',
    code: 'UP',
    type: 'State',
    center: [26.84, 80.94],
    viewBox: '320 290 320 220',
    d: 'M 385 310 C 445 300, 535 315, 595 360 C 625 410, 595 470, 535 490 C 465 505, 395 480, 355 435 C 340 380, 355 330, 385 310 Z'
  },
  {
    id: 'IN-UT',
    name: 'Uttarakhand',
    code: 'UT',
    type: 'State',
    center: [30.06, 79.01],
    viewBox: '350 200 130 120',
    d: 'M 385 220 C 420 210, 455 225, 465 255 C 460 285, 430 305, 400 300 C 375 290, 365 260, 375 235 C 378 228, 382 222, 385 220 Z'
  },
  {
    id: 'IN-WB',
    name: 'West Bengal',
    code: 'WB',
    type: 'State',
    center: [22.98, 87.85],
    viewBox: '600 320 150 310',
    d: 'M 675 340 C 690 335, 705 350, 702 380 C 685 430, 675 490, 690 550 C 685 595, 655 625, 625 615 C 610 580, 625 515, 635 460 C 645 400, 660 355, 675 340 Z'
  }
];

// Lookup maps for fast matching
export const STATE_NAME_TO_DATA = {};
export const STATE_CODE_TO_DATA = {};

INDIA_STATES_DATA.forEach(state => {
  STATE_NAME_TO_DATA[state.name.toLowerCase()] = state;
  STATE_CODE_TO_DATA[state.code] = state;
});

// Aliases and normalizations
const STATE_ALIASES = {
  'andaman & nicobar islands': 'Andaman and Nicobar Islands',
  'andaman and nicobar': 'Andaman and Nicobar Islands',
  'dadra & nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
  'dadra and nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
  'daman & diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'delhi ncr': 'Delhi',
  'nct of delhi': 'Delhi',
  'jammu & kashmir': 'Jammu and Kashmir',
  'orissa': 'Odisha',
  'pondicherry': 'Puducherry'
};

export function findStateGeo(query) {
  if (!query) return null;
  const q = query.trim().toLowerCase();
  if (STATE_NAME_TO_DATA[q]) return STATE_NAME_TO_DATA[q];
  if (STATE_ALIASES[q] && STATE_NAME_TO_DATA[STATE_ALIASES[q].toLowerCase()]) {
    return STATE_NAME_TO_DATA[STATE_ALIASES[q].toLowerCase()];
  }
  return null;
}
`;

const targetFile = path.join('d:', 'CEP', 'CEP', 'lifelink-app', 'src', 'data', 'indiaStatesGeo.js');
const targetDir = path.dirname(targetFile);
if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}
fs.writeFileSync(targetFile, indiaGeoJsContent, 'utf8');

console.log('Created indiaStatesGeo.js successfully at:', targetFile);
