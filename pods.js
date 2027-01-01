// How many raw pods to buy so that stock lasts until the next harvest.
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// May-June and September-October, as reported for Kenya (Sawal et al. 2004; FarmBiz Africa 2024).
export const HARVEST = [4, 5, 8, 9];

// Extra feed demand in each drought phase. These are planning guesses. Replace them with your own sales.
export const PHASES = {
  Normal: 1.0,
  Recovery: 1.05,
  Alert: 1.15,
  Alarm: 1.3,
  Emergency: 1.3,
};

// Months to cover, starting this month and ending the month before the next harvest opens.
export function monthsToCover(start, harvest = HARVEST) {
  const set = new Set(harvest);
  if (!set.size || set.size === 12) return [start];
  const out = [];
  let m = start;
  let left = set.has(start); // in a harvest now: stay until it closes
  for (let k = 0; k < 24; k++) {
    if (set.has(m)) {
      if (!left) break;
    } else {
      left = false;
    }
    out.push(m);
    m = (m + 1) % 12;
  }
  return out;
}

export function planPods({ start, stockKg, packsPerMonth, podKgPerPack, phase = 'Normal', phases = PHASES, safety = 0.1, price = 6, harvest = HARVEST }) {
  const factor = phases[phase] ?? 1;
  const months = monthsToCover(start, harvest);
  const perMonth = packsPerMonth * factor * podKgPerPack;
  const need = perMonth * months.length * (1 + safety);
  const buy = Math.max(0, need - stockKg);
  let stock = stockKg;
  const rows = months.map((m) => {
    const open = stock;
    stock -= perMonth;
    return { month: m, harvest: harvest.includes(m), packs: packsPerMonth * factor, use: perMonth, open, close: stock };
  });
  const dry = rows.find((r) => r.close < -1e-9);
  return { months, factor, perMonth, need, buy, cost: buy * price, rows, runsOut: dry ? dry.month : null, trees: [buy / 50, buy / 10] };
}

const num = (s) => {
  const t = s.replace(/\s/g, '');
  const v = /^\d{1,3}([.,]\d{3})+$/.test(t) ? Number(t.replace(/[.,]/g, '')) : Number(t.replace(/,/g, ''));
  return Number.isFinite(v) ? v : null;
};
const title = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();

// Read pasted text from a National Drought Management Authority county bulletin.
// The person checks the result before it is used, because bulletin wording changes.
export function readBulletin(text) {
  const t = String(text || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
  const P = '(normal|recovery|alert|alarm|emergency)';
  const phase =
    t.match(new RegExp(`\\bcounty\\b[\\s:]*${P}\\b`, 'i')) ||
    t.match(new RegExp(`phase(?: classification)?\\b[^.]{0,60}?\\b${P}\\b`, 'i')) ||
    t.match(new RegExp(`\\b${P}\\s+(?:drought\\s+)?phase\\b`, 'i'));

  let price = null;
  let previous = null;
  const from = t.search(/goat(?:s)?(?:'s)?\s+(?:market\s+)?(?:selling\s+)?prices?\b|price of (?:a )?(?:medium[- ]sized )?goats?|prices? for goats/i);
  if (from >= 0) {
    const part = t.slice(from, from + 700);
    const found = [...part.matchAll(/k(?:sh|es)s?\.?\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,5})/gi)].map((m) => num(m[1])).filter((v) => v >= 1000 && v <= 40000);
    price = found[0] ?? null;
    previous = found[1] ?? null;
  }

  const when = t.match(new RegExp(`\\b(${MONTHS.join('|')})\\s*,?\\s*(20\\d{2})\\b`, 'i'));
  const county = t.match(/\b([A-Z][A-Za-z'-]+(?: [A-Z][A-Za-z'-]+)?)\s+county\b/i);
  return {
    phase: phase ? title(phase[1]) : null,
    goatPrice: price,
    previousPrice: previous,
    month: when ? title(when[1]) : null,
    year: when ? Number(when[2]) : null,
    county: county ? county[1].split(' ').map(title).join(' ') : null,
  };
}
