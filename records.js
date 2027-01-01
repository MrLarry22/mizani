// Records kept on this device. Nothing is sent anywhere.
export const KINDS = ['batches', 'weighIns', 'sales', 'collectors', 'recipes', 'bulletins'];
export const MOISTURE_MAX = 12;
const KEY = 'mizani-records-v1';
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'; // 23 letters: a prime count catches every single slip. No I, O or Q

export const empty = () => Object.fromEntries(KINDS.map((k) => [k, []]));

export function createStore(storage) {
  let data = empty();
  let saved = true;
  try {
    const raw = storage && storage.getItem(KEY);
    if (raw) data = clean(JSON.parse(raw)).data;
  } catch {
    saved = false;
  }
  const save = () => {
    try {
      storage.setItem(KEY, JSON.stringify(data));
      saved = true;
    } catch {
      saved = false;
    }
    return saved;
  };
  return {
    get data() { return data; },
    get saved() { return saved; },
    add(kind, row) {
      const withId = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, ...row };
      data[kind].push(withId);
      save();
      return withId;
    },
    remove(kind, id) {
      data[kind] = data[kind].filter((r) => r.id !== id);
      save();
    },
    replace(next) { data = clean(next).data; save(); },
    clear() { data = empty(); save(); },
  };
}

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const RULES = {
  batches: (r) => isDate(r.date) && r.kg > 0 && r.moisture >= 0 && typeof r.code === 'string',
  weighIns: (r) => isDate(r.date) && r.kg > 0 && typeof r.tag === 'string' && r.tag.trim() !== '',
  sales: (r) => isDate(r.date) && r.packs > 0 && r.price >= 0,
  collectors: (r) => isDate(r.date) && r.kg > 0 && r.rate >= 0,
  recipes: (r) => isDate(r.date) && r.packCost > 0,
  bulletins: (r) => typeof r.phase === 'string',
};

export function clean(input) {
  const data = empty();
  let dropped = 0;
  if (!input || typeof input !== 'object') return { data, dropped, valid: false };
  for (const k of KINDS) {
    for (const row of Array.isArray(input[k]) ? input[k] : []) {
      if (row && typeof row === 'object' && RULES[k](row)) data[k].push(row);
      else dropped++;
    }
  }
  return { data, dropped, valid: KINDS.some((k) => Array.isArray(input[k])) };
}

// Batch codes: M, yymmdd, number of the day, check letter. M270101-02K
const checkLetter = (body) => {
  let s = 0;
  [...body].forEach((ch, i) => (s += ch.charCodeAt(0) * (i + 2)));
  return LETTERS[s % LETTERS.length];
};
export function batchCode(date, existing = []) {
  const day = `M${date.slice(2).replaceAll('-', '')}`;
  const used = existing.filter((c) => c.startsWith(day + '-')).map((c) => Number(c.slice(8, 10)) || 0);
  const body = `${day}-${String(Math.max(0, ...used) + 1).padStart(2, '0')}`;
  return body + checkLetter(body);
}
export function checkCode(code) {
  const c = String(code).trim().toUpperCase();
  if (!/^M\d{6}-\d{2}[A-Z]$/.test(c)) return { ok: false, reason: 'shape' };
  if (checkLetter(c.slice(0, -1)) !== c.at(-1)) return { ok: false, reason: 'letter' };
  return { ok: true, code: c };
}

export const batchPasses = (b) => b.moisture <= MOISTURE_MAX;

export function totals(data) {
  const sum = (a, f) => a.reduce((t, r) => t + f(r), 0);
  const buyers = new Map();
  for (const s of data.sales) {
    const b = String(s.buyer || '').trim().toLowerCase();
    if (b) buyers.set(b, (buyers.get(b) || 0) + 1);
  }
  const good = data.batches.filter(batchPasses);
  return {
    packsSold: sum(data.sales, (r) => r.packs),
    sales: sum(data.sales, (r) => r.packs * r.price),
    buyers: buyers.size,
    repeat: [...buyers.values()].filter((n) => n > 1).length,
    podsBought: sum(data.collectors, (r) => r.kg),
    paidToCollectors: sum(data.collectors, (r) => r.kg * r.rate),
    collectors: new Set(data.collectors.map((r) => String(r.name || '').trim().toLowerCase()).filter(Boolean)).size,
    batchKg: sum(good, (r) => r.kg),
    held: data.batches.length - good.length,
    goats: new Set(data.weighIns.map((r) => r.tag.trim().toUpperCase())).size,
  };
}

// CSV that is safe to open in a spreadsheet.
export function toCSV(rows) {
  if (!rows.length) return '';
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((c) => c !== 'id');
  const cell = (v) => {
    let s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
}
