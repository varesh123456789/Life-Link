const fs = require('fs');
const path = require('path');
const data = JSON.parse(fs.readFileSync(path.join('d:', 'CEP', 'CEP', 'lifelink-app', 'public', 'data', 'blood_banks.json'), 'utf8'));

const matches = data.bloodBanks.filter(b => b.name.toLowerCase().includes('ruby') || b.address.toLowerCase().includes('ruby'));
console.log('Matches for ruby:', matches.map(m => ({ id: m.id, name: m.name, address: m.address, city: m.city })));
