// Feature 73 part 2 (19 Dec 2026): the Customer / Dealer / PI quotation lines from today's Product Master / Motor Master.
// server/docs/client-features-2026-12/73-quotation-price-list-motor-logic.md (Part 2, P1–P7) + 73-part2-…-plan.md.
// Pure (no React), so it's tested directly.
//
// lineDetailText(product, format) → "Capacity: … | Size: … | Power: … | MESH: … | Usage: Wheat, Maize" ('' when nothing)
//   - the same fields and switches as the Price List (the person's Price List Format); stamped on a line when it's added,
//     so a quotation already saved keeps its text (a line without specUsageText keeps the old rule where it's shown).
// powerNeeds(product) → [{ source, hp, kw, rpm, phase, text }]  (machines only; the old single entry as a fallback)
// motorFits(need, motor) → same HP (KW when the need has no HP), and the same RPM when both have one.
// motorNotes(items) → { [line id]: { text, missing: [need] } } for each machine line that needs a motor:
//   "Motor included (0.5 HP motor, line 2)" / "Without Motor" (nothing for motors, gas / engine, or no need recorded).

import { DEFAULT_FORMAT, MACHINE_VALUE, MOTOR_VALUE, SPEC_REPEATS, isMotor, powerText, txt } from './priceListTable';

export { isMotor };

const MACHINE_TEXT = [
  ['productionRate', 'Capacity'], ['size', 'Size'], ['metrology', 'Metallurgy'], ['materialGrade', 'Material Grade'],
  ['brand', 'Brand'], ['modelNumber', 'Model No'], ['hsn', 'HSN Code'], ['power', 'Power'],
];
const MOTOR_TEXT = [
  ['hp', 'HP'], ['kwh', 'KW'], ['rpm', 'RPM'], ['pole', 'Pole'], ['phase', 'Phase'], ['motorType', 'Type'],
  ['version', 'Version'], ['brand', 'Brand'], ['modelNumber', 'Model No'], ['hsn', 'HSN Code'],
];
const sameKey = (a, b) => txt(a).toLowerCase() === txt(b).toLowerCase();

/** A line's detail text from the product's own fields, only the switched-on ones; '' when nothing is filled. */
export function lineDetailText(p, format = DEFAULT_FORMAT) {
  if (!p) return '';
  const motor = isMotor(p);
  const enabled = new Set((motor ? format?.motorFields : format?.machineFields) || (motor ? DEFAULT_FORMAT.motorFields : DEFAULT_FORMAT.machineFields));
  const parts = [];
  const getters = motor ? MOTOR_VALUE : MACHINE_VALUE;
  for (const [key, label] of motor ? MOTOR_TEXT : MACHINE_TEXT) {
    if (!enabled.has(key) || !getters[key]) continue;
    const v = txt(getters[key](p));
    if (v) parts.push(`${label}: ${v}`);
  }
  if (!motor && enabled.has('specifications')) {
    const seen = [];
    for (const s of p.specifications || []) {
      const k = txt(s?.key), v = txt(s?.value);
      if (!k || !v || SPEC_REPEATS.test(k) || seen.some((x) => sameKey(x, k))) continue;
      seen.push(k);
      parts.push(`${k}: ${v}`);
    }
  }
  if (!motor && enabled.has('applications')) {
    const apps = [];
    for (const a of p.applications || []) { const t = txt(a); if (t && !apps.some((x) => sameKey(x, t))) apps.push(t); }
    if (apps.length) parts.push(`Usage: ${apps.join(', ')}`);
  }
  return parts.join(' | ');
}

/** A number out of "0.5", "0.5 HP", 2 … ; null when none. */
const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : null;
};

/** A machine's power needs (empty for a motor, or when nothing is recorded). */
export function powerNeeds(p) {
  if (!p || isMotor(p)) return [];
  const md = p.machineDetails || {};
  const make = (source, hp, kw, rpm, phase) => {
    const n = { source: txt(source), hp: num(hp), kw: num(kw), rpm: num(rpm), phase: txt(phase) };
    n.text = [[n.source, n.hp ? `${n.hp} HP` : (n.kw ? `${n.kw} KW` : '')].filter(Boolean).join(' '), n.rpm ? `${n.rpm} RPM` : ''].filter(Boolean).join(' · '); // 'Motor 0.5 HP · 1440 RPM'
    return n;
  };
  const reqs = (md.powerRequirements || []).filter((r) => r && (txt(r.powerSource) || r.hp || r.kwh || r.rpm));
  if (reqs.length) return reqs.map((r) => make(r.powerSource, r.hp, r.kwh, r.rpm, r.phase));
  if (txt(md.powerSource) || md.powerRequiredHP || md.powerRequiredKWH || md.powerRequiredRPM) {
    return [make(md.powerSource, md.powerRequiredHP, md.powerRequiredKWH, md.powerRequiredRPM, '')];
  }
  return [];
}

export const isMotorNeed = (n) => /motor/i.test(n?.source || '');

/** "Needs: Motor 0.5 HP · 1440 RPM" ('' for a motor or no need recorded). */
export const needsText = (p) => {
  const t = powerNeeds(p).map((n) => n.text).filter(Boolean).join(' + ');
  return t ? `Needs: ${t}` : '';
};

/** Does this motor fit this need? Same HP (KW when the need has no HP); the same RPM when both have one. */
export function motorFits(need, motor) {
  if (!need || !isMotor(motor)) return false;
  const md = motor.motorDetails || {};
  if (need.hp) { if (num(md.hp) !== need.hp) return false; }
  else if (need.kw) { if (num(md.kwh) !== need.kw) return false; }
  else return false;
  const rpm = num(md.rpm);
  return !(need.rpm && rpm && rpm !== need.rpm);
}

const needLabel = (n) => (n.hp ? `${n.hp} HP motor` : `${n.kw} KW motor`);

/** For each machine line that needs a motor: { text, missing }. Line numbers = position in the quotation (1-based). */
export function motorNotes(items = []) {
  const out = {};
  const list = items || [];
  list.forEach((item) => {
    if (!item || isMotor(item)) return;
    const needs = powerNeeds(item).filter(isMotorNeed);
    if (!needs.length) return;
    const found = [], missing = [];
    for (const n of needs) {
      const j = list.findIndex((m) => motorFits(n, m));
      if (j >= 0) found.push(`${needLabel(n)}, line ${j + 1}`); else missing.push(n);
    }
    let text;
    if (!found.length) text = 'Without Motor';
    else {
      text = `Motor included (${found.join('; ')})`;
      if (missing.length) text += ` · Without ${missing.map((n) => (n.hp || n.kw ? needLabel(n) : 'motor')).join(', ')}`;
    }
    out[item.id] = { text, missing };
  });
  return out;
}

export { powerText };
