// Weigh-in plans for one goat.
export const FEED = {
  perDayKg: 0.25,      // full daily ration
  easeDays: 5,         // half ration while the goat gets used to it
  packKg: 10,
  // Koech et al. 2010: 3.96 kg in 70 days at 200 g of pods a day, which is 57 g a day.
  publishedGain: 0.055,
  maxDays: 120,
};

export function feedFor(days, f = FEED) {
  const easing = Math.min(days, f.easeDays);
  return days * f.perDayKg - (easing * f.perDayKg) / 2;
}

export function planGoat({ now, target, gain = FEED.publishedGain, packPrice = 390, offerNow = null, offerThen = null }, f = FEED) {
  if (!(now > 0) || !(target > 0) || !(gain > 0)) return { ok: false, reason: 'missing' };
  if (now < 8) return { ok: false, reason: 'tooSmall' };
  if (target <= now) return { ok: false, reason: 'alreadyThere', over: now - target };
  const need = target - now;
  const days = Math.ceil(need / gain - 1e-9);
  const fast = Math.ceil(need / (gain * 1.25) - 1e-9);
  const slow = Math.ceil(need / (gain * 0.75) - 1e-9);
  const feedKg = feedFor(days, f);
  const packs = Math.ceil(feedKg / f.packKg - 1e-9);
  const feedCost = packs * packPrice;
  const out = { ok: true, need, days, fast, slow, feedKg, packs, feedCost, tooLong: days > f.maxDays, breakEven: offerNow != null ? offerNow + feedCost : null };
  if (offerNow != null && offerThen != null) out.net = offerThen - offerNow - feedCost;
  return out;
}

const DAY = 86400000;
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);

// Daily gains seen in our own records: first and last weighing of each tag, at least 14 days apart.
export function observedGains(weighIns) {
  const byTag = new Map();
  for (const w of weighIns) {
    const tag = String(w.tag).trim().toUpperCase();
    if (!tag) continue;
    if (!byTag.has(tag)) byTag.set(tag, []);
    byTag.get(tag).push(w);
  }
  const gains = [];
  for (const [tag, list] of byTag) {
    list.sort((a, b) => a.date.localeCompare(b.date));
    const days = daysBetween(list[0].date, list.at(-1).date);
    if (days >= 14) gains.push({ tag, days, gain: (list.at(-1).kg - list[0].kg) / days });
  }
  return gains;
}

export function median(values) {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

// Use our own goats once there are ten of them. Until then, use the published trial.
export function bestGain(weighIns, needed = 10) {
  const gains = observedGains(weighIns);
  const m = median(gains.map((g) => g.gain));
  if (gains.length >= needed && m > 0) return { gain: m, from: 'records', goats: gains.length };
  return { gain: FEED.publishedGain, from: 'published', goats: gains.length };
}
