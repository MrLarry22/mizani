import { INGREDIENTS, LIMITS, USUAL, SOURCES } from './data/ingredients.js';
import { exampleRecords } from './data/example-records.js';
import { solveRecipe, analyse, insights, weighingSteps, LIMIT_INFO, NUTRIENT_OF } from './src/feed.js';
import { planGoat, bestGain, observedGains, FEED } from './src/weigh.js';
import { MONTHS, HARVEST, PHASES, planPods, readBulletin } from './src/pods.js';
import { createStore, clean, batchCode, checkCode, batchPasses, MOISTURE_MAX, totals, toCSV } from './src/records.js';

const $ = (s, el = document) => el.querySelector(s);
const main = $('#main');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString('en-KE', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
const ksh = (n, d = 0) => `${n < 0 ? '−' : ''}KSh ${fmt(Math.abs(n), d)}`;
const kg = (n) => `${fmt(n, Math.abs(n - Math.round(n)) < 0.05 ? 0 : 1)} kg`;
const num = (v) => (v === '' || v == null ? null : Number(v));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const niceDate = (s) => new Date(s + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const plural = (n, one, many = one + 's') => `${fmt(n)} ${n === 1 ? one : many}`;

// ---------- settings
let storage = null;
try { storage = window.localStorage; } catch { /* private mode */ }
const SKEY = 'mizani-settings-v1';
const fresh = () => ({ ings: INGREDIENTS.map((i) => ({ ...i })), limits: { ...LIMITS }, batch: 100, usual: { ...USUAL }, packPrice: 390, goat: { target: 30 }, pods: { stock: 2000, packs: 240, phase: 'Normal', safety: 10 } });
let S = fresh();
try {
  const old = JSON.parse(storage?.getItem(SKEY) || 'null');
  if (old && Array.isArray(old.ings)) {
    S = { ...S, ...old, limits: { ...LIMITS, ...old.limits }, pods: { ...S.pods, ...old.pods }, goat: { ...S.goat, ...old.goat } };
    S.ings = INGREDIENTS.map((i) => ({ ...i, ...(old.ings.find((o) => o.id === i.id) || {}), name: i.name, colour: i.colour, src: i.src, note: i.note }));
  }
} catch { /* start fresh */ }
const keep = () => { try { storage.setItem(SKEY, JSON.stringify(S)); } catch { /* not saved */ } };
const store = createStore(storage);

let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}

// ---------- the dial
const polar = (r, a) => [200 + r * Math.sin((a * Math.PI) / 180), 236 - r * Math.cos((a * Math.PI) / 180)];
function arcPath(r, a0, a1) {
  const [x0, y0] = polar(r, a0);
  const [x1, y1] = polar(r, Math.min(a1, 359.99));
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
function dial({ max, major, arcs = [], label }) {
  let ticks = '';
  for (let i = 0; i < 100; i++) {
    const a = i * 3.6;
    const big = i % 10 === 0;
    const [x0, y0] = polar(166, a);
    const [x1, y1] = polar(big ? 149 : 157, a);
    ticks += `<line class="tick${big ? ' big' : ''}" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/>`;
  }
  let nums = '';
  for (let v = 0; v < max; v += major) {
    const [x, y] = polar(130, (v / max) * 360);
    nums += `<text x="${x.toFixed(1)}" y="${(y + 8).toFixed(1)}" font-size="24">${v}</text>`;
  }
  return `<svg class="dial" viewBox="0 0 400 436" role="img" aria-label="${esc(label)}">
    <circle class="hook" cx="200" cy="22" r="15"/>
    <circle class="house" cx="200" cy="236" r="196"/><circle class="face" cx="200" cy="236" r="174"/>
    ${arcs.map((a, i) => `<path class="arc" data-arc="${i}" d="${arcPath(98, (a.from / max) * 360 + 0.8, (a.to / max) * 360 - 0.8)}" stroke="${a.colour}"/>`).join('')}
    ${ticks}${nums}
    <text class="read" x="200" y="306" font-size="34"></text>
    <g class="needle"><path d="M196 262 198.300 78 200 72 201.700 78 204 262z"/></g><circle class="hub" cx="200" cy="236" r="13"/></svg>`;
}
function setNeedle(el, value, max, text) {
  const n = $('.needle', el);
  if (!n) return;
  n.style.transform = `rotate(${(value / max) * 360}deg)`;
  const turn = value / max;
  $('.read', el).setAttribute('y', turn > 0.36 && turn < 0.64 ? 192 : 306); // keep clear of the needle
  $('.read', el).textContent = text;
}

// ---------- recipe page
let step = 0;
function recipePage() {
  main.innerHTML = `
  <section aria-labelledby="h">
    <div class="split top-align weighout">
      <div class="head">
        <h1 id="h">Weigh out this week’s mix</h1>
        <p id="cost" class="say"></p>
        <fieldset class="row"><legend>Batch size</legend><div class="choice">${[10, 50, 100].map((b) => `<label><input type="radio" name="batch" value="${b}" ${S.batch === b ? 'checked' : ''}><span>${b} kg</span></label>`).join('')}</div></fieldset>
      </div>
      <div class="todo-list">
        <div id="steps" aria-live="polite"></div>
        <div class="row">
          <button class="btn wide" id="next" type="button"></button>
          <button class="btn quiet" id="saveRecipe" type="button">Save this week’s mix</button>
        </div>
      </div>
      <div id="dial"></div>
    </div>
  </section>
  <section aria-labelledby="p">
    <h2 id="p">Prices this week</h2>
    <p class="soft">Change a price and the mix updates at once. Untick anything you can’t get.</p>
    <div id="ings">${S.ings.map(ingRow).join('')}</div>
  </section>
  <section class="split even" aria-labelledby="m">
    <div>
      <h2 id="m">What the mix must meet</h2>
      <div class="scroll"><table><thead><tr><th>Limit</th><th>Set to</th><th class="r">This mix</th></tr></thead><tbody>
      ${Object.entries(LIMIT_INFO).map(([k, i]) => `<tr><td><label for="l-${k}">${i.name}<span class="hint">${i.kind === 'min' ? 'at least' : 'at most'}${i.unit === ': 1' ? ', parts to 1' : ', ' + i.unit}</span></label></td><td><input id="l-${k}" data-limit="${k}" type="number" inputmode="decimal" step="0.1" min="0" value="${S.limits[k] ?? ''}"></td><td class="r num" data-got="${k}"></td></tr>`).join('')}
      </tbody></table></div>
      <p class="hint" style="margin-top:.75rem">Calcium should stay at 2 parts or more to 1 part phosphorus. Too little calcium can give male goats urinary stones.</p>
    </div>
    <div><h2>Worth knowing</h2><div id="tips"></div></div>
  </section>
  <section aria-labelledby="u">
    <h2 id="u">Against your usual mix</h2>
    <p class="soft">Type the recipe you would use without Mizani, as percentages. It starts with a mix from a Kenyan feeding trial, plus minerals.</p>
    <div class="fields">${S.ings.filter((i) => i.on || S.usual[i.id]).map((i) => `<label class="f">${esc(i.short)}<input type="number" inputmode="decimal" min="0" max="100" step="1" data-usual="${i.id}" value="${S.usual[i.id] ?? 0}"></label>`).join('')}</div>
    <div id="versus"></div>
  </section>
  <section aria-labelledby="lab">
    <h2 id="lab">Lab figures</h2>
    <p class="soft">These are published averages. Replace them when a laboratory tests your own ingredients.</p>
    ${S.ings.map((i) => `<details><summary>${esc(i.name)}</summary><div class="fields">${[['dm', 'Dry matter, %'], ['cp', 'Protein, % of DM'], ['cf', 'Fibre, % of DM'], ['ee', 'Fat, % of DM'], ['ash', 'Ash, % of DM'], ['ca', 'Calcium, g/kg DM'], ['p', 'Phosphorus, g/kg DM'], ['min', 'Least allowed in mix, %']].map(([f, l]) => `<label class="f">${l}<input type="number" inputmode="decimal" min="0" step="0.1" data-lab="${i.id}:${f}" value="${i[f]}"></label>`).join('')}</div>
      <p class="hint">${i.note ? esc(i.note) + ' ' : ''}${i.src.length ? 'Source: ' + i.src.map((s) => `<a href="${SOURCES[s].url}">${esc(SOURCES[s].label)}</a>`).join('; ') + '.' : 'No published source. Use the label on the bag.'}</p></details>`).join('')}
    <p style="margin-top:1.25rem"><button class="btn quiet" type="button" id="reset">Go back to the starting figures</button></p>
  </section>`;
  step = 0;
  updateRecipe();
}
const ingRow = (i) => `<div class="ing${i.on ? '' : ' off'}" data-ing="${i.id}">
  <input type="checkbox" id="on-${i.id}" data-on="${i.id}" ${i.on ? 'checked' : ''}>
  <label class="name" for="on-${i.id}"><i style="background:${i.colour}"></i>${esc(i.name)}</label>
  <div class="vals"><label>KSh per kg<input type="number" inputmode="decimal" min="0" step="0.5" data-price="${i.id}" value="${i.price}"></label>
  <label>Most, %<input type="number" inputmode="decimal" min="0" max="100" step="1" data-max="${i.id}" value="${i.max}"></label>
  <span class="share num" data-share="${i.id}"></span></div></div>`;

const valid = () => S.ings.every((i) => ['price', 'max', 'min', 'dm', 'cp', 'cf', 'ee', 'ash', 'ca', 'p'].every((f) => Number.isFinite(i[f]) && i[f] >= 0)) && Object.values(S.limits).every((v) => v == null || (Number.isFinite(v) && v >= 0));

let current = null;
function updateRecipe() {
  const res = valid() ? solveRecipe(S.ings, S.limits) : { ok: false, reason: 'blank' };
  current = res;
  const on = S.ings.filter((i) => i.on);
  for (const i of S.ings) {
    const el = $(`[data-share="${i.id}"]`);
    if (el) el.textContent = res.ok && i.on ? `${fmt(res.shares[i.id] * 100, res.rounded ? 0 : 1)}%` : '';
  }
  for (const k of Object.keys(LIMIT_INFO)) {
    const el = $(`[data-got="${k}"]`);
    el.innerHTML = res.ok ? `<span class="ok">${fmt(res[NUTRIENT_OF[k]], 1)}</span>` : '–';
  }
  const next = $('#next');
  $('#saveRecipe').disabled = !res.ok;
  if (!res.ok) {
    $('#cost').textContent = '';
    $('#steps').innerHTML = problem(res);
    $('#dial').innerHTML = dial({ max: S.batch, major: S.batch / 10, label: 'Scale dial reading zero' });
    setNeedle($('#dial'), 0, 1, '');
    next.hidden = true;
  } else {
    next.hidden = false;
    $('#cost').innerHTML = `Ingredients cost <b>${ksh(res.costPerKg * 10)}</b> for every 10-kg pack. That is the cheapest mix that meets all your limits today.`;
    const steps = weighingSteps(S.ings, res.shares, S.batch);
    $('#dial').innerHTML = dial({ max: S.batch, major: S.batch / 10, arcs: steps, label: `Scale dial. ${steps.map((s) => `${s.name} to ${kg(s.to)}`).join(', ')}` });
    drawStep();
  }
  drawTips(on);
  drawVersus();
  keep();
}
function problem(r) {
  if (r.reason === 'blank') return '<div class="alert"><p>One of the boxes below is empty or below zero. Fill it in to get a mix.</p></div>';
  if (r.reason === 'empty') return '<div class="alert"><p>Nothing is ticked. Tick at least one ingredient under Prices this week.</p></div>';
  if (r.reason === 'maxTooLow') return `<div class="alert"><h3>The ingredients can’t fill the bag</h3><p>The most allowed adds up to ${fmt(r.total)}%. Raise one of them, or tick another ingredient.</p></div>`;
  if (r.reason === 'minTooHigh') return `<div class="alert"><h3>Too much is required</h3><p>The least allowed adds up to ${fmt(r.total)}%. Lower one of them under Lab figures.</p></div>`;
  const lines = (r.blockers || []).map((b) => `<li>${esc(b.name)}: you asked for ${LIMIT_INFO[b.key].kind === 'min' ? 'at least' : 'at most'} ${fmt(b.want, 1)}. These ingredients can only reach ${fmt(b.reachable, 1)}.</li>`).join('');
  return `<div class="alert"><h3>No safe mix from these ingredients</h3>${lines ? `<ul class="plain">${lines}</ul><p>Tick another ingredient, or change that one limit.</p>` : '<p>More than one limit is out of reach. Tick another ingredient, such as cottonseed cake for protein or limestone for calcium.</p>'}</div>`;
}
function drawStep() {
  if (!current?.ok) return;
  const steps = weighingSteps(S.ings, current.shares, S.batch);
  step = Math.min(step, steps.length);
  $('#steps').innerHTML = `<ol class="steps">${steps.map((s, i) => `<li><button type="button" data-step="${i}" ${i === step ? 'aria-current="step"' : ''}>
    <span class="chip" style="background:${s.colour}"></span><span class="what">${i < step ? 'Added' : 'Add'} ${esc(s.name.toLowerCase())}<small>${kg(s.kg)}</small></span>
    <span class="to num"><small>${i === 0 ? 'until it reads' : 'then to'}</small>${kg(s.to)}</span></button></li>`).join('')}</ol>${current.rounded ? '' : '<p class="hint">These limits are tight, so the amounts could not be rounded to whole percentages. Weigh to the nearest 0.1 kg.</p>'}`;
  const at = step === 0 ? 0 : steps[step - 1].to;
  requestAnimationFrame(() => setNeedle($('#dial'), at >= S.batch ? S.batch * 0.9999 : at, S.batch, kg(at)));
  document.querySelectorAll('#dial .arc').forEach((a, i) => a.classList.toggle('todo', i > step));
  $('#next').textContent = step < steps.length ? `${S.ings.find((i) => i.id === steps[step].id).short} ${/s$/.test(S.ings.find((i) => i.id === steps[step].id).short) ? 'are' : 'is'} in` : 'Log this batch';
}
function drawTips(on) {
  const t = valid() && current.ok ? insights(S.ings, S.limits) : null;
  if (!t) { $('#tips').innerHTML = '<p class="soft">Tips appear here once there is a mix that works.</p>'; return; }
  const out = [];
  const top = t.shocks[0];
  if (top) out.push(`If <b>${esc(top.name.toLowerCase())}</b> went up by a fifth, a pack would cost ${ksh(top.rise)} more${Math.abs(top.newShare - top.share) > 0.005 ? ', even after changing the mix' : ', and the mix would stay the same'}.`);
  for (const i of t.idle) {
    const ing = on.find((o) => o.id === i.id);
    if (!ing) continue;
    out.push(i.entry == null ? `<b>${esc(i.name)}</b> does not help this mix at any price.` : `<b>${esc(i.name)}</b> is ticked but not used. It earns a place below ${ksh(i.entry, 1)} a kilo.`);
  }
  for (const l of t.limitCosts) {
    out.push(l.safety ? `Keeping ${esc(l.name.toLowerCase())} at ${fmt(l.from, 1)} costs ${ksh(l.saving)} a pack. Keep it. It protects male goats.` : `Your ${esc(l.name.toLowerCase())} limit costs money: moving it from ${fmt(l.from, 1)} to ${fmt(l.to, 1)} would save ${ksh(l.saving)} a pack. Ask a nutritionist first.`);
  }
  const pods = on.find((i) => i.id === 'pods');
  if (pods && current.shares.pods * 100 > pods.max - 0.5 && pods.max >= 80) out.push('Pods are at their limit of 80%. Leave that limit alone: at 250 g of feed a day it keeps each goat at 200 g of pods.');
  if (pods && pods.max > 80) out.push('<span class="bad">You have allowed more than 80% pods.</span> That gives a goat over 200 g of pods a day, the level that did best in a 2010 Kenyan trial.');
  $('#tips').innerHTML = `<ul class="plain">${out.map((o) => `<li>${o}</li>`).join('')}</ul>`;
}
function drawVersus() {
  const box = $('#versus');
  const total = Object.values(S.usual).reduce((a, b) => a + (Number(b) || 0), 0);
  if (Math.abs(total - 100) > 0.01) { box.innerHTML = `<div class="alert warn"><p>Your usual mix adds up to ${fmt(total, 1)}%. It needs to be 100%.</p></div>`; return; }
  if (!current.ok) { box.innerHTML = ''; return; }
  const u = analyse(S.ings, Object.fromEntries(Object.entries(S.usual).map(([k, v]) => [k, (Number(v) || 0) / 100])));
  const d = (u.costPerKg - current.costPerKg) * 10;
  const rows = [['Ingredients for 10 kg', ksh(u.costPerKg * 10), ksh(current.costPerKg * 10)], ...Object.entries(LIMIT_INFO).map(([k, i]) => {
    const v = u[NUTRIENT_OF[k]];
    const good = S.limits[k] == null || (i.kind === 'min' ? v >= S.limits[k] - 1e-6 : v <= S.limits[k] + 1e-6);
    return [`${i.name}, ${i.unit === ': 1' ? 'parts to 1' : i.unit}`, `<span class="${good ? 'ok' : 'bad'}">${fmt(v, 1)}${good ? '' : ' (outside limit)'}</span>`, `<span class="ok">${fmt(current[NUTRIENT_OF[k]], 1)}</span>`];
  })];
  box.innerHTML = `<p class="say">${d > 0.5 ? `Mizani’s mix is <b>${ksh(d)}</b> a pack cheaper, or ${fmt((d / (u.costPerKg * 10)) * 100)}%.` : d < -0.5 ? `Your usual mix is <b>${ksh(-d)}</b> a pack cheaper. Check below whether it meets every limit.` : 'Both mixes cost about the same.'}</p>
  <div class="scroll"><table><thead><tr><th></th><th>Your usual mix</th><th>Mizani’s mix</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r[0]}</td><td class="num">${r[1]}</td><td class="num">${r[2]}</td></tr>`).join('')}</tbody></table></div>`;
}

// ---------- weigh-in page
let goat = { now: null, tag: '', offerNow: null, offerThen: null };
function weighPage() {
  const g = bestGain(store.data.weighIns);
  main.innerHTML = `
  <section aria-labelledby="h"><div class="split top-align">
    <div>
      <h1 id="h">How long until this goat is ready?</h1>
      <div class="fields">
        <label class="f">Weight today, kg<input type="number" inputmode="decimal" min="0" step="0.1" data-goat="now" value="${goat.now ?? ''}"></label>
        <label class="f">Weight you want, kg<input type="number" inputmode="decimal" min="0" step="0.5" data-goat="target" value="${S.goat.target}"></label>
      </div>
      <div id="plan" aria-live="polite"></div>
      <details><summary>Is it worth feeding?</summary>
        <div class="fields">
          <label class="f">Offer today, KSh<input type="number" inputmode="numeric" min="0" step="50" data-goat="offerNow" value="${goat.offerNow ?? ''}"></label>
          <label class="f">Price you expect then, KSh<input type="number" inputmode="numeric" min="0" step="50" data-goat="offerThen" value="${goat.offerThen ?? ''}"></label>
          <label class="f">Price of one pack, KSh<input type="number" inputmode="numeric" min="0" step="10" data-packprice value="${S.packPrice}"></label>
        </div><div id="worth"></div></details>
      <form id="saveGoat" class="fields">
        <label class="f">Ear tag or name<input type="text" name="tag" maxlength="24" required value="${esc(goat.tag)}"></label>
        <button class="btn" type="submit">Save this weigh-in</button>
      </form>
      <p class="hint">${g.from === 'records' ? `Growth is set from your own ${g.goats} goats: ${fmt(g.gain * 1000)} g a day.` : `Growth is set to ${fmt(g.gain * 1000)} g a day, from a Kenyan feeding trial. After you have weighed ten goats twice, at least 14 days apart, Mizani uses your goats instead. So far: ${g.goats}.`}</p>
    </div>
    <div id="dial">${dial({ max: 50, major: 5, label: 'Hanging scale dial from 0 to 50 kg', arcs: [] })}</div>
  </div></section>
  <section aria-labelledby="c"><h2 id="c">Feeding card to give the herder</h2><div id="card"></div><p class="noprint"><button class="btn quiet" type="button" data-print="#card .slip">Print this card</button></p></section>`;
  updateGoat();
}
function updateGoat() {
  const g = bestGain(store.data.weighIns);
  const p = planGoat({ now: goat.now, target: S.goat.target, gain: g.gain, packPrice: S.packPrice, offerNow: goat.offerNow, offerThen: goat.offerThen });
  const d = $('#dial');
  const t = S.goat.target;
  d.innerHTML = dial({ max: 50, major: 5, label: 'Hanging scale dial from 0 to 50 kg', arcs: p.ok && t <= 50 ? [{ from: goat.now, to: t, colour: '#dfa92c' }] : [] });
  requestAnimationFrame(() => setNeedle(d, Math.min(goat.now || 0, 49.99), 50, goat.now ? kg(goat.now) : ''));
  const say = {
    missing: '<p class="soft">Hang the goat on the scale and type the weight.</p>',
    tooSmall: '<div class="alert"><p>Under 8 kg this is a kid. Leave it on milk and browse, and weigh it again later.</p></div>',
    alreadyThere: `<div class="alert warn"><p>This goat is already ${kg(goat.now - t)} over your target. It is ready to sell.</p></div>`,
  };
  $('#plan').innerHTML = p.ok
    ? `<p class="big num">${plural(p.days, 'day')}, ${plural(p.packs, 'pack')}</p><p>It needs ${kg(p.need)} more. Goats differ, so expect ${p.fast} to ${p.slow} days. Feed costs ${ksh(p.feedCost)}.</p>${p.tooLong ? '<div class="alert warn"><p>That is over four months. Pick a nearer target, or sell this goat and feed a heavier one.</p></div>' : ''}`
    : say[p.reason];
  $('#worth').innerHTML = !p.ok || goat.offerNow == null ? '<p class="soft">Type today’s offer to see the lowest price that pays for the feed.</p>'
    : `<p class="say">You need more than <b>${ksh(p.breakEven)}</b> to be better off.${p.net != null ? (p.net > 0 ? ` At the price you expect, feeding leaves you <b>${ksh(p.net)}</b> ahead.` : ` At the price you expect, feeding <b class="bad">loses ${ksh(-p.net)}</b>. Sell now.`) : ''}</p>`;
  $('#card').innerHTML = `<div class="slip"><h3>${goat.tag ? `Goat ${esc(goat.tag)}` : 'Your goat'}</h3>
    <p class="num">${p.ok ? `${kg(goat.now)} today. Target ${kg(t)}. About ${p.days} days.` : 'Weigh the goat to fill in this line.'}</p>
    <ul><li>Feed 250 g a day, half in the morning and half in the evening.</li><li>For the first five days, feed half of that.</li><li>Give clean water and normal browse every day.</li><li>For goats only. Never feed whole pods.</li><li>Keep the feed dry. Throw it away if it smells mouldy.</li></ul>
    <div lang="sw"><p class="num">${p.ok ? `${kg(goat.now)} leo. Lengo ${kg(t)}. Takriban siku ${p.days}.` : ''}</p><ul><li>Lisha gramu 250 kwa siku, nusu asubuhi na nusu jioni.</li><li>Siku tano za kwanza, lisha nusu ya hiyo.</li><li>Mpe maji safi na malisho ya kawaida kila siku.</li><li>Kwa mbuzi pekee. Usimpe maganda mazima.</li><li>Weka chakula mahali pakavu. Kitupe kikinuka ukungu.</li></ul></div></div>`;
}

// ---------- pods page
function podsPage() {
  main.innerHTML = `
  <section aria-labelledby="h"><div class="split top-align">
    <div>
      <h1 id="h">How many pods to buy now</h1>
      <div class="fields">
        <label class="f">Starting month<select data-pods="start">${MONTHS.map((m, i) => `<option value="${i}" ${i === (S.pods.start ?? new Date().getMonth()) ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
        <label class="f">Raw pods in store, kg<input type="number" inputmode="numeric" min="0" step="50" data-pods="stock" value="${S.pods.stock}"></label>
        <label class="f">Packs sold in a normal month<input type="number" inputmode="numeric" min="0" step="10" data-pods="packs" value="${S.pods.packs}"></label>
        <label class="f">Spare stock, %<input type="number" inputmode="numeric" min="0" max="100" step="5" data-pods="safety" value="${S.pods.safety}"></label>
        <label class="f">Drought phase<select data-pods="phase">${Object.keys(PHASES).map((p) => `<option ${p === S.pods.phase ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      </div>
      <p class="hint" id="phaseNote"></p>
    </div>
    <div id="podPlan" aria-live="polite"></div>
  </div></section>
  <section aria-labelledby="b"><h2 id="b">Read a drought bulletin</h2>
    <p class="soft">Open your county’s monthly bulletin at <a href="https://knowledgeweb.ndma.go.ke/">the drought authority’s website</a>, copy the text, and paste it here. Mizani picks out the drought phase and goat price for you to check.</p>
    <label class="f" for="bulletin">Bulletin text</label><textarea id="bulletin"></textarea>
    <div id="found" aria-live="polite" style="margin-top:1rem"></div>
    <div id="past"></div>
  </section>`;
  updatePods();
  drawBulletins();
}
function podKgPerPack() {
  const pods = S.ings.find((i) => i.id === 'pods');
  const r = valid() ? solveRecipe(S.ings, S.limits) : { ok: false };
  const share = r.ok && r.shares.pods > 0 ? r.shares.pods : 0.8;
  return (share * 10) / (pods.yield || 1);
}
function updatePods() {
  const s = S.pods;
  const per = podKgPerPack();
  const price = S.ings.find((i) => i.id === 'pods').price;
  const ok = [s.stock, s.packs, s.safety].every((v) => Number.isFinite(v) && v >= 0);
  const extra = Math.round((PHASES[s.phase] - 1) * 100);
  $('#phaseNote').textContent = extra ? `${s.phase} adds ${extra}% to sales in this plan. That is a planning guess, so compare it with what you really sell.` : 'In a normal month sales stay as you typed them.';
  if (!ok) { $('#podPlan').innerHTML = '<div class="alert"><p>Fill in every box with a number of zero or more.</p></div>'; return; }
  const p = planPods({ start: s.start ?? new Date().getMonth(), stockKg: s.stock, packsPerMonth: s.packs, podKgPerPack: per, phase: s.phase, safety: s.safety / 100, price });
  const top = Math.max(s.stock + p.buy, 1);
  let left = s.stock + p.buy;
  const bars = p.rows.map((r) => { left -= r.use; return { ...r, left }; });
  $('#podPlan').innerHTML = `<p class="big num">${p.buy > 0 ? `Buy ${fmt(Math.ceil(p.buy / 10) * 10)} kg` : 'You have enough'}</p>
    <p>${p.buy > 0 ? `That costs about ${ksh(p.cost)} at KSh ${fmt(price, price % 1 ? 1 : 0)} a kilo and lasts until the harvest in ${MONTHS[(p.months.at(-1) + 1) % 12]}. It is the crop of roughly ${fmt(Math.ceil(p.trees[0]))} to ${fmt(Math.ceil(p.trees[1]))} trees.` : `Your store lasts until the harvest in ${MONTHS[(p.months.at(-1) + 1) % 12]}.`}${p.runsOut != null && p.buy > 0 ? ` Without buying, you run out in ${MONTHS[p.runsOut]}.` : ''}</p>
    <h3>Pods left at the end of each month, after buying</h3>
    <div class="months">${bars.map((b) => `<div><span>${MONTHS[b.month]}</span><span class="bar"><i style="width:${Math.max(0, (b.left / top) * 100).toFixed(1)}%"></i></span><span class="r num">${fmt(b.left)} kg</span></div>`).join('')}</div>
    <p class="hint">Each pack uses ${fmt(per, 1)} kg of raw pods. Harvest months are set to ${HARVEST.map((m) => MONTHS[m]).join(', ')}.</p>`;
}
let seen = null;
function readNow() {
  const text = $('#bulletin').value;
  const r = readBulletin(text);
  seen = r;
  if (!text.trim()) { $('#found').innerHTML = ''; return; }
  if (!r.phase && !r.goatPrice) { $('#found').innerHTML = '<div class="alert warn"><p>No drought phase or goat price found. Paste the page that has the county summary or the goat prices.</p></div>'; return; }
  const change = r.goatPrice && r.previousPrice ? r.goatPrice - r.previousPrice : null;
  $('#found').innerHTML = `<div class="alert warn"><h3>Check this against the bulletin</h3><table><tbody>
    <tr><td>County and month</td><td>${esc([r.county, r.month && `${r.month} ${r.year}`].filter(Boolean).join(', ') || 'Not found')}</td></tr>
    <tr><td>Drought phase</td><td><b>${r.phase || 'Not found'}</b></td></tr>
    <tr><td>Goat price</td><td class="num">${r.goatPrice ? ksh(r.goatPrice) + (change != null ? ` (${change >= 0 ? 'up' : 'down'} ${ksh(Math.abs(change))} from the other price it gives)` : '') : 'Not found'}</td></tr></tbody></table>
    <p style="margin-top:1rem">${r.phase ? '<button class="btn" type="button" id="usePhase">Use this phase in the plan</button>' : ''}</p></div>`;
}
function drawBulletins() {
  const list = [...store.data.bulletins].reverse();
  $('#past').innerHTML = list.length ? `<h3 style="margin-top:1.5rem">Bulletins you have used</h3><div class="scroll"><table><thead><tr><th>Month</th><th>County</th><th>Phase</th><th>Goat price</th></tr></thead><tbody>${list.map((b) => `<tr><td>${esc(b.month ? `${b.month} ${b.year}` : niceDate(b.date))}</td><td>${esc(b.county || '–')}</td><td>${esc(b.phase)}</td><td class="num">${b.goatPrice ? ksh(b.goatPrice) : '–'}</td></tr>`).join('')}</tbody></table></div>` : '';
}

// ---------- records page
let tab = 'batches';
let draftMix = null;
const TABS = { batches: 'Batches', weighIns: 'Weigh-ins', sales: 'Sales', collectors: 'Pod collectors', recipes: 'Weekly mixes' };
function recordsPage() {
  const d = store.data;
  const t = totals(d);
  const any = Object.values(d).some((a) => a.length);
  const example = Object.values(d).some((a) => a.some((r) => r.example));
  main.innerHTML = `
  <section aria-labelledby="h"><h1 id="h">Records</h1>
    ${store.saved ? '' : '<div class="alert"><p>This browser is not letting Mizani save. Your records will be lost when you close the page, so download them before you leave.</p></div>'}
    ${example ? '<div class="alert warn"><p><b>These are invented example records.</b> Nobody here is real. Clear them before you start your own.</p></div>' : ''}
    ${any ? `<p class="say"><b>${fmt(t.packsSold)}</b> packs sold for <b>${ksh(t.sales)}</b> to <b>${plural(t.buyers, 'buyer')}</b>, ${fmt(t.repeat)} of them more than once. <b>${fmt(t.podsBought)} kg</b> of pods bought from <b>${plural(t.collectors, 'collector')}</b> for <b>${ksh(t.paidToCollectors)}</b>.</p>` : '<p class="say">Nothing here yet. Log your first batch below, or look at the example records to see how it works.</p>'}
    <div class="row noprint"><button class="btn quiet" type="button" id="exportAll" ${any ? '' : 'disabled'}>Download a backup</button><label class="btn quiet">Open a backup<input type="file" id="importAll" accept="application/json,.json" style="position:absolute;opacity:0;width:1px;height:1px"></label>
    ${any ? '<button class="btn danger" type="button" id="clearAll">Clear all records</button>' : '<button class="btn quiet" type="button" id="loadExample">Show example records</button>'}</div>
    <p class="hint" style="margin-top:.75rem">Records stay on this device. Mizani has no server and sends nothing anywhere, so keep a backup.</p>
  </section>
  <section aria-label="Record list">
    <div class="choice noprint" role="group" style="flex-wrap:wrap">${Object.entries(TABS).map(([k, l]) => `<label><input type="radio" name="tab" value="${k}" ${k === tab ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <div id="tabBody" style="margin-top:1.5rem"></div>
  </section>
  <section aria-labelledby="ck" class="noprint"><h2 id="ck">Check a pack</h2><p class="soft">Type the code printed on the bag.</p>
    <form id="lookup" class="row"><input type="text" name="code" aria-label="Batch code" placeholder="M270104-01B" style="max-width:16rem" autocapitalize="characters" autocomplete="off"><button class="btn" type="submit">Check</button></form><div id="lookupOut" aria-live="polite"></div></section>`;
  drawTab();
}
const field = (label, attrs, hint = '') => `<label class="f">${label}${hint ? `<span class="hint">${hint}</span>` : ''}<input ${attrs}></label>`;
function drawTab() {
  const d = store.data;
  const box = $('#tabBody');
  const date = field('Date', `type="date" name="date" required value="${today()}" max="${today()}"`);
  const del = (k, r) => `<td class="r noprint"><button class="btn quiet" type="button" data-del="${k}:${r.id}" aria-label="Delete this entry" style="min-height:2.5rem;padding:.25rem .75rem">Delete</button></td>`;
  const table = (heads, rows, none) => (rows.length ? `<div class="scroll list"><table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}<th class="noprint"></th></tr></thead><tbody>${rows.join('')}</tbody></table></div><p class="noprint" style="margin-top:1rem"><button class="btn quiet" type="button" id="csv">Download as a spreadsheet</button></p>` : `<p class="soft">${none}</p>`);
  const by = (a) => [...a].sort((x, y) => y.date.localeCompare(x.date));
  const mixText = (s) => s ? S.ings.filter((i) => s[i.id] > 0).map((i) => `${esc(i.short)} ${fmt(s[i.id] * 100)}%`).join(', ') : '–';
  if (tab === 'batches') {
    const mix = draftMix || (valid() ? solveRecipe(S.ings, S.limits) : null);
    const shares = mix?.ok ? mix.shares : null;
    box.innerHTML = `<form data-form="batches" class="noprint"><h2>Log a batch</h2><p class="soft">Mix: ${mixText(shares)}.</p><div class="fields">${date}${field('Batch weight, kg', `type="number" name="kg" min="1" step="1" inputmode="numeric" required value="${S.batch}"`)}${field('Moisture, %', 'type="number" name="moisture" min="0" max="60" step="0.1" inputmode="decimal" required')}</div><label class="row" style="margin-bottom:1rem"><input type="checkbox" name="sample"> A sealed sample is kept</label><button class="btn" type="submit">Log batch</button></form>
    <div id="labelOut"></div><h2 style="margin-top:2rem">Batches</h2>${table(['Code', 'Date', 'Weight', 'Moisture', 'Result', ''], by(d.batches).map((b) => `<tr><td class="num">${esc(b.code)}</td><td>${niceDate(b.date)}</td><td class="num">${fmt(b.kg)} kg</td><td class="num">${fmt(b.moisture, 1)}%</td><td>${batchPasses(b) ? '<span class="ok">Fit to sell</span>' : '<span class="bad">Hold: too wet</span>'}</td><td class="noprint">${batchPasses(b) ? `<button class="btn quiet" type="button" data-label="${b.id}" style="min-height:2.5rem;padding:.25rem .75rem">Bag label</button>` : ''}</td>${del('batches', b)}</tr>`), 'No batches yet.')}`;
  } else if (tab === 'weighIns') {
    const gains = new Map(observedGains(d.weighIns).map((g) => [g.tag, g]));
    box.innerHTML = `<form data-form="weighIns" class="noprint"><h2>Add a weigh-in</h2><div class="fields">${date}${field('Ear tag or name', 'type="text" name="tag" maxlength="24" required')}${field('Weight, kg', 'type="number" name="kg" min="1" max="200" step="0.1" inputmode="decimal" required')}</div><button class="btn" type="submit">Save weigh-in</button></form>
    <h2 style="margin-top:2rem">Weigh-ins</h2>${gains.size ? `<p>Goats weighed twice: ${gains.size}. Middle gain: <b class="num">${fmt(([...gains.values()].map((g) => g.gain).sort((a, b) => a - b)[gains.size >> 1]) * 1000)} g a day</b>.</p>` : ''}${table(['Goat', 'Date', 'Weight', 'Gain so far'], by(d.weighIns).map((w) => { const g = gains.get(w.tag.trim().toUpperCase()); return `<tr><td>${esc(w.tag)}</td><td>${niceDate(w.date)}</td><td class="num">${fmt(w.kg, 1)} kg</td><td class="num">${g ? `${fmt(g.gain * 1000)} g a day` : '–'}</td>${del('weighIns', w)}</tr>`; }), 'No weigh-ins yet.')}`;
  } else if (tab === 'sales') {
    box.innerHTML = `<form data-form="sales" class="noprint"><h2>Add a sale</h2><div class="fields">${date}${field('Buyer', 'type="text" name="buyer" maxlength="60" autocomplete="off"')}${field('Packs', 'type="number" name="packs" min="1" step="1" inputmode="numeric" required')}${field('Price per pack, KSh', `type="number" name="price" min="0" step="1" inputmode="numeric" required value="${S.packPrice}"`)}</div><button class="btn" type="submit">Save sale</button></form>
    <h2 style="margin-top:2rem">Sales</h2>${table(['Date', 'Buyer', 'Packs', 'Total'], by(d.sales).map((s) => `<tr><td>${niceDate(s.date)}</td><td>${esc(s.buyer || '–')}</td><td class="num">${fmt(s.packs)}</td><td class="num">${ksh(s.packs * s.price)}</td>${del('sales', s)}</tr>`), 'No sales yet.')}`;
  } else if (tab === 'collectors') {
    box.innerHTML = `<form data-form="collectors" class="noprint"><h2>Add a pod delivery</h2><div class="fields">${date}${field('Collector', 'type="text" name="name" maxlength="60" autocomplete="off"')}${field('Pods, kg', 'type="number" name="kg" min="0.1" step="0.1" inputmode="decimal" required')}${field('KSh per kg', `type="number" name="rate" min="0" step="0.5" inputmode="decimal" required value="${S.ings.find((i) => i.id === 'pods').price}"`)}</div><button class="btn" type="submit">Save delivery</button></form>
    <h2 style="margin-top:2rem">Pod deliveries</h2>${table(['Date', 'Collector', 'Pods', 'Paid'], by(d.collectors).map((c) => `<tr><td>${niceDate(c.date)}</td><td>${esc(c.name || '–')}</td><td class="num">${fmt(c.kg)} kg</td><td class="num">${ksh(c.kg * c.rate)}</td>${del('collectors', c)}</tr>`), 'No deliveries yet.')}`;
  } else {
    const rs = by(d.recipes);
    const both = rs.filter((r) => r.usualCost > 0);
    const a = both.reduce((t, r) => t + r.packCost, 0);
    const b = both.reduce((t, r) => t + r.usualCost, 0);
    box.innerHTML = `<h2>Weekly mixes</h2>${both.length ? `<p class="say">Over ${plural(both.length, 'saved week')}, Mizani’s mix cost <b>${fmt(((b - a) / b) * 100)}% ${b >= a ? 'less' : 'more'}</b> than your usual mix.</p>` : ''}${table(['Week', 'Mix', 'Cost of 10 kg', 'Usual mix'], rs.map((r) => `<tr><td>${niceDate(r.date)}</td><td>${mixText(r.shares)}</td><td class="num">${ksh(r.packCost)}</td><td class="num">${r.usualCost ? ksh(r.usualCost) : '–'}</td>${del('recipes', r)}</tr>`), 'Nothing saved yet. Press “Save this week’s mix” on the Recipe page each week, and the savings add up here.')}`;
  }
}
function bagLabel(b) {
  return `<div class="slip"><h3>Goat feed, 10 kg</h3><p class="code">${esc(b.code)}</p><p>Mixed ${niceDate(b.date)}. Moisture ${fmt(b.moisture, 1)}%.</p>
  <ul><li>250 g a day for each goat. Half that for the first five days.</li><li>For goats only.</li><li>Keep dry. Do not use if mouldy.</li></ul>
  <div lang="sw"><ul><li>Gramu 250 kwa siku kwa kila mbuzi. Siku tano za kwanza, nusu.</li><li>Kwa mbuzi pekee.</li><li>Weka mahali pakavu. Usitumie ikiwa na ukungu.</li></ul></div></div>`;
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ---------- about page
function aboutPage() {
  main.innerHTML = `<section aria-labelledby="h"><h1 id="h">How Mizani works</h1>
  <p class="say">You type this week’s prices. Mizani finds the cheapest mix that still meets every limit, and tells you what the scale should read.</p>
  <h2>The sums</h2><p>Choosing a feed mix at the lowest cost is a linear programme. Mizani solves it in your browser with the simplex method, then looks for the cheapest mix in whole percentages, so it can be weighed on an ordinary scale. Protein, energy, fibre and minerals are worked out on dry matter.</p>
  <p>Energy is estimated from the lab analysis with an equation the British agriculture ministry published in 1975. It is less certain than the protein and mineral figures.</p>
  <h2>What it can’t do</h2><ul class="plain"><li>It does not replace a livestock nutritionist or a laboratory test. Published averages can be far from your own ingredients.</li><li>The feeding plan rests on two small Kenyan trials with young Galla goats. Other goats will differ.</li><li>Drought phase effects on sales are planning guesses.</li><li>It does not send text messages or take payments.</li></ul>
  <h2>The case study</h2><p>Mizani was built for Maganda Feeds, a fictional company in a model grant application. The software is real and works. The company, its customers and the example records are invented.</p>
  <h2>Sources</h2><ul class="plain">${Object.values(SOURCES).map((s) => `<li><a href="${s.url}">${esc(s.label)}</a></li>`).join('')}
  <li><a href="https://repository.ruforum.org/node/34855">Koech et al. 2010, prosopis pods for Galla goats</a>: 200 g a day gave the best growth, 3.96 kg in 70 days</li>
  <li><a href="https://goats.langston.edu/?p=549">Langston University, urinary tract disease in goats</a>: two to two and a half parts calcium to one part phosphorus</li>
  <li><a href="https://farmbizafrica.com/pastorilists-spin-poisonous-mathenge-weed-into-nutritous-drought-feed/">FarmBiz Africa 2024</a>: pod harvest months</li></ul></section>`;
}

// ---------- routing
const ROUTES = { '': recipePage, weigh: weighPage, pods: podsPage, records: recordsPage, about: aboutPage };
const TITLES = { '': 'Recipe', weigh: 'Weigh-in', pods: 'Pods', records: 'Records', about: 'How it works' };
const route = () => { const r = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]; return r in ROUTES ? r : ''; };
function go(first) {
  const r = route();
  document.querySelectorAll('nav a').forEach((a) => (a.getAttribute('href').replace(/^#\/?/, '') === r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.title = `${TITLES[r]} | Mizani`;
  ROUTES[r]();
  if (!first) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
}
addEventListener('hashchange', () => go(false));

// ---------- events
main.addEventListener('input', (e) => {
  const t = e.target;
  const d = t.dataset;
  const v = num(t.value);
  const ing = (id) => S.ings.find((i) => i.id === id);
  if (d.price) { ing(d.price).price = v ?? NaN; updateRecipe(); }
  else if (d.max) { ing(d.max).max = v ?? NaN; updateRecipe(); }
  else if (d.limit) { S.limits[d.limit] = v; updateRecipe(); }
  else if (d.lab) { const [id, f] = d.lab.split(':'); ing(id)[f] = v ?? NaN; updateRecipe(); }
  else if (d.usual) { S.usual[d.usual] = v ?? 0; drawVersus(); keep(); }
  else if (d.goat === 'target') { S.goat.target = v; keep(); updateGoat(); }
  else if (d.goat) { goat[d.goat] = v; updateGoat(); }
  else if ('packprice' in d) { S.packPrice = v ?? 0; keep(); updateGoat(); }
  else if (d.pods) { S.pods[d.pods] = d.pods === 'phase' ? t.value : v ?? NaN; keep(); updatePods(); }
  else if (t.id === 'bulletin') readNow();
  else if (t.name === 'tag' && t.closest('#saveGoat')) { goat.tag = t.value; updateGoat(); }
});
main.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.on) {
    S.ings.find((i) => i.id === t.dataset.on).on = t.checked;
    t.closest('.ing').classList.toggle('off', !t.checked);
    step = 0;
    updateRecipe();
  } else if (t.name === 'batch') { S.batch = Number(t.value); step = 0; updateRecipe(); }
  else if (t.name === 'tab') { tab = t.value; drawTab(); }
  else if (t.id === 'importAll' && t.files[0]) {
    try {
      const r = clean(JSON.parse(await t.files[0].text()));
      if (!r.valid) throw new Error('shape');
      store.replace(r.data);
      recordsPage();
      toast(r.dropped ? `Backup opened. ${plural(r.dropped, 'damaged entry', 'damaged entries')} left out.` : 'Backup opened');
    } catch { toast('That file is not a Mizani backup.'); }
  }
});
main.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.step != null) { step = Number(d.step) + (Number(d.step) < step ? 0 : 1); drawStep(); $(`[data-step="${d.step}"]`)?.focus(); }
  else if (b.id === 'next') {
    const n = weighingSteps(S.ings, current.shares, S.batch).length;
    if (step < n) { step++; drawStep(); } else { draftMix = current; tab = 'batches'; location.hash = '#/records'; }
  } else if (b.id === 'saveRecipe') {
    const sum = Object.values(S.usual).reduce((a, x) => a + (Number(x) || 0), 0);
    const u = Math.abs(sum - 100) < 0.01 ? analyse(S.ings, Object.fromEntries(Object.entries(S.usual).map(([k, x]) => [k, x / 100]))).costPerKg * 10 : null;
    const date = today();
    store.data.recipes.filter((r) => r.date === date && !r.example).forEach((r) => store.remove('recipes', r.id));
    store.add('recipes', { date, packCost: current.costPerKg * 10, usualCost: u, shares: current.shares, prices: Object.fromEntries(S.ings.filter((i) => i.on).map((i) => [i.id, i.price])) });
    toast('This week’s mix is saved');
  } else if (b.id === 'reset') { S = { ...fresh(), goat: S.goat, pods: S.pods, packPrice: S.packPrice }; keep(); recipePage(); scrollTo(0, 0); toast('Starting figures are back'); }
  else if (d.print) printOnly($(d.print));
  else if (b.id === 'usePhase') {
    S.pods.phase = seen.phase; keep();
    store.add('bulletins', { date: today(), ...seen });
    podsPage(); scrollTo(0, 0); toast(`Plan now uses ${seen.phase}`);
  } else if (b.id === 'exportAll') download(`mizani-backup-${today()}.json`, JSON.stringify(store.data, null, 1), 'application/json');
  else if (b.id === 'loadExample') { store.replace(exampleRecords()); recordsPage(); }
  else if (b.id === 'clearAll') {
    if (b.dataset.sure) { store.clear(); recordsPage(); toast('All records cleared'); }
    else { b.dataset.sure = '1'; b.textContent = 'Press again to clear everything'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Clear all records'; } }, 4000); }
  } else if (b.id === 'csv') download(`mizani-${tab}-${today()}.csv`, '\ufeff' + toCSV(store.data[tab]), 'text/csv');
  else if (d.label) { const x = store.data.batches.find((r) => r.id === d.label); $('#labelOut').innerHTML = bagLabel(x) + '<p class="noprint"><button class="btn" type="button" data-print="#labelOut .slip">Print label</button></p>'; $('#labelOut').scrollIntoView({ block: 'center' }); }
  else if (d.del) {
    if (b.dataset.sure) { const [k, id] = d.del.split(':'); store.remove(k, id); recordsPage(); toast('Deleted'); }
    else { b.dataset.sure = '1'; b.textContent = 'Sure?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 3000); }
  }
});
main.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const v = Object.fromEntries(new FormData(f));
  if (f.id === 'saveGoat') {
    if (!(goat.now > 0)) { toast('Type the goat’s weight first.'); return; }
    store.add('weighIns', { date: today(), tag: v.tag.trim(), kg: goat.now });
    goat = { now: null, tag: '', offerNow: null, offerThen: null };
    weighPage();
    toast('Weigh-in saved');
  } else if (f.id === 'lookup') {
    const c = checkCode(v.code);
    const b = c.ok && store.data.batches.find((x) => x.code === c.code);
    $('#lookupOut').innerHTML = !c.ok ? `<div class="alert"><p>${c.reason === 'letter' ? 'One of those characters is wrong. Check the bag and type it again.' : 'A code looks like M270104-01B.'}</p></div>`
      : !b ? '<div class="alert warn"><p>That is a well-formed code, but this device has no record of the batch.</p></div>'
      : `<div class="alert ${batchPasses(b) ? 'warn' : ''}"><h3>${batchPasses(b) ? 'Fit to sell' : 'Do not sell or feed this batch'}</h3><p>Mixed ${niceDate(b.date)}. Moisture ${fmt(b.moisture, 1)}%${batchPasses(b) ? '' : `, above the ${MOISTURE_MAX}% limit`}.</p></div>`;
  } else if (f.dataset.form) {
    const k = f.dataset.form;
    const n = (x) => Number(v[x]);
    if (k === 'batches') {
      const mix = draftMix || (valid() ? solveRecipe(S.ings, S.limits) : null);
      const code = batchCode(v.date, store.data.batches.map((b) => b.code));
      store.add(k, { code, date: v.date, kg: n('kg'), moisture: n('moisture'), sample: Boolean(v.sample), shares: mix?.ok ? mix.shares : null });
      draftMix = null;
      recordsPage();
      toast(n('moisture') > MOISTURE_MAX ? `${code} is too wet. Dry it and test again before selling.` : `${code} logged`);
    } else {
      store.add(k, k === 'weighIns' ? { date: v.date, tag: v.tag.trim(), kg: n('kg') } : k === 'sales' ? { date: v.date, buyer: v.buyer.trim(), packs: n('packs'), price: n('price') } : { date: v.date, name: v.name.trim(), kg: n('kg'), rate: n('rate') });
      recordsPage();
      toast('Saved');
    }
  }
});
function printOnly(el) {
  if (!el) return;
  const clone = el.cloneNode(true);
  clone.classList.add('printing');
  main.prepend(clone);
  document.body.classList.add('slip-only');
  const done = () => { document.body.classList.remove('slip-only'); clone.remove(); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done);
  print();
}

go(true);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
