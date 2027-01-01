// Feed ingredients. cp, cf, ee, ash are % of dry matter. ca and p are g per kg of dry matter.
// dm is % as fed. price is KSh per kg as bought. yield is kg of usable meal per kg bought.
// min and max are the share of the mix, in %.

export const SOURCES = {
  ratemo: { label: 'Ratemo et al. 2024, Livestock Research for Rural Development 36(5), Table 2', url: 'https://lrrd.org/lrrd36/5/3666helle.html' },
  mesquite: { label: 'Feedipedia, mesquite pods, dry', url: 'https://www.feedipedia.org/node/12330' },
  acacia: { label: 'Feedipedia, umbrella thorn pods, dry', url: 'https://www.feedipedia.org/node/11513' },
  hominy: { label: 'Feedipedia, hominy feed', url: 'https://www.feedipedia.org/node/12290' },
  cotton: { label: 'Feedipedia, cottonseed meal, high fibre', url: 'https://www.feedipedia.org/node/16275' },
  sunflower: { label: 'Feedipedia, sunflower meal, mechanically extracted', url: 'https://www.feedipedia.org/node/12664' },
  bran: { label: 'Feedipedia, wheat bran', url: 'https://www.feedipedia.org/node/12751' },
  prices: { label: 'Trime Animal Feeds price list, Nairobi, 24 November 2026', url: 'https://www.animalfeeds.co.ke/price-list' },
};

export const INGREDIENTS = [
  { id: 'pods', name: 'Mathenge pod meal', short: 'Pods', colour: '#dfa92c', on: true, price: 6, yield: 0.92, dm: 96, cp: 10.8, cf: 31.4, ee: 3.5, ash: 5.2, ca: 4.5, p: 1.5, min: 0, max: 80, src: ['ratemo', 'mesquite'], note: 'Price is for raw pods. 8% is lost in sorting, drying and dust. Protein ranged from 10.8% to 18.5% in Kenyan studies, so test each harvest.' },
  { id: 'germ', name: 'Maize germ', short: 'Maize germ', colour: '#f2d476', on: true, price: 40, yield: 1, dm: 90, cp: 8.5, cf: 8.1, ee: 7.8, ash: 3.7, ca: 0.9, p: 8.1, min: 0, max: 30, src: ['ratemo', 'hominy', 'prices'], note: '' },
  { id: 'cotton', name: 'Cottonseed cake', short: 'Cottonseed', colour: '#8a5632', on: true, price: 60, yield: 1, dm: 92.1, cp: 24.2, cf: 30.2, ee: 6.7, ash: 5.5, ca: 2.9, p: 12.2, min: 0, max: 15, src: ['ratemo', 'cotton', 'prices'], note: 'Kept to 15% because cottonseed contains gossypol.' },
  { id: 'mineral', name: 'Salt and mineral mix', short: 'Minerals', colour: '#6f8f9c', on: true, price: 90, yield: 1, dm: 97, cp: 0, cf: 0, ee: 0, ash: 100, ca: 180, p: 60, min: 3, max: 3, src: [], note: 'Calcium and phosphorus here are placeholders. Copy the real figures from the label.' },
  { id: 'acacia', name: 'Acacia tortilis pod meal', short: 'Acacia pods', colour: '#b9743a', on: false, price: 10, yield: 0.92, dm: 92, cp: 16.1, cf: 20.6, ee: 2.2, ash: 6.0, ca: 9.8, p: 3.2, min: 0, max: 30, src: ['acacia'], note: 'Price is a placeholder. Useful when mathenge pods run short.' },
  { id: 'sunflower', name: 'Sunflower cake', short: 'Sunflower', colour: '#5d6a3a', on: false, price: 45, yield: 1, dm: 91.8, cp: 27.9, cf: 26.2, ee: 13.8, ash: 5.7, ca: 3.9, p: 9.2, min: 0, max: 20, src: ['sunflower'], note: 'Price is a placeholder.' },
  { id: 'bran', name: 'Wheat bran', short: 'Wheat bran', colour: '#d2b48a', on: false, price: 30, yield: 1, dm: 87, cp: 17.3, cf: 10.4, ee: 3.9, ash: 5.6, ca: 1.4, p: 11.1, min: 0, max: 25, src: ['bran', 'prices'], note: 'High in phosphorus, so watch the calcium balance.' },
  { id: 'lime', name: 'Ground limestone', short: 'Limestone', colour: '#a9b7b9', on: false, price: 20, yield: 1, dm: 99, cp: 0, cf: 0, ee: 0, ash: 100, ca: 380, p: 0, min: 0, max: 2, src: [], note: 'Adds calcium when the balance is short. Price is a placeholder.' },
];

export const LIMITS = { cpMin: 11.1, meMin: 10.5, cfMax: 30, caPMin: 2 };

// A published Kenyan trial mix (300 g pods, 50 g germ cake, 50 g cottonseed cake a day),
// rounded and with 3% minerals added, used as the starting point for comparisons.
export const USUAL = { pods: 73, germ: 12, cotton: 12, mineral: 3 };
