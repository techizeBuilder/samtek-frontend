// Feature 73 (17 Dec 2026): the Price List quotation drawn from today's Product Master / Motor Master fields.
// server/docs/client-features-2026-12/73-quotation-price-list-motor-logic.md. Pure (no React), so it's tested directly.
//
// buildPriceList(products, format) → { kind, columns, rows, header, ticks, priceLabel, warnings, image }
//   - kind: 'Motor' when every product is a motor, else 'Machine'.
//   - each field switched on in the format (the company's Price List Format) that any product has filled → a table
//     column, like the old CRM's price list ("—" where a product has none); empty for every product → left out.
//     (Browser test 17 Dec, the user: a value shared by all was first shown once above the table, which emptied the
//     table of a one-product list; the old CRM keeps every field in the table, so that rule was dropped. `header` stays [].)
//   - Applications: every product's, in order, no repeats → the tick box (only them).
//   - priceLabel: "PRICE (WITHOUT MOTOR)" on a machine list where a machine needs a motor, else "PRICE".
//   - warnings (for the screen only, not the PDF): a machine whose accessories list a motor.

export const DEFAULT_FORMAT = {
  machineFields: ['productionRate', 'size', 'metrology', 'materialGrade', 'brand', 'modelNumber', 'power', 'specifications', 'applications'],
  motorFields: ['hp', 'kwh', 'rpm', 'pole', 'phase', 'motorType', 'version', 'brand', 'modelNumber'],
};
const LABELS = {
  productionRate: 'Production', size: 'Product Size', metrology: 'Metallurgy', materialGrade: 'Material Grade', brand: 'Brand',
  modelNumber: 'Model Number', power: 'Power', hsn: 'HSN Code', hp: 'HP', kwh: 'KW', rpm: 'RPM', pole: 'Pole', phase: 'Phase',
  motorType: 'Type', version: 'Version',
};
export const txt = (v) => (v === null || v === undefined ? '' : String(v).trim().replace(/\s+/g, ' '));
const same = (a, b) => txt(a).toLowerCase() === txt(b).toLowerCase();
export const isMotor = (p) => p?.productKind === 'Motor'; // Motor Master's items (every item carries both detail blocks)

/** "Motor 2 HP · 1.49 KW · 960 RPM · 3 phase"; several motors joined by " + "; '' when none recorded. */
export function powerText(p) {
  const md = p?.machineDetails || {};
  const reqs = (md.powerRequirements || []).filter((r) => r && (txt(r.powerSource) || r.hp || r.kwh || r.rpm));
  const one = (src, hp, kw, rpm, phase) => [
    txt(src),
    hp ? `${hp} HP` : '', kw ? `${kw} KW` : '', rpm ? `${rpm} RPM` : '',
    txt(phase) ? (/phase/i.test(txt(phase)) ? txt(phase) : `${txt(phase)} phase`) : '',
  ].filter(Boolean).join(' · ');
  if (reqs.length) return reqs.map((r) => one(r.powerSource, r.hp, r.kwh, r.rpm, r.phase)).filter(Boolean).join(' + ');
  return one(md.powerSource, md.powerRequiredHP, md.powerRequiredKWH, md.powerRequiredRPM, ''); // the old single entry
}
/** Does this machine need a motor (a power requirement, or the old single source, says Motor)? */
export const needsMotor = (p) => {
  const md = p?.machineDetails || {};
  return (md.powerRequirements || []).some((r) => /motor/i.test(txt(r?.powerSource))) || /motor/i.test(txt(md.powerSource));
};

export const MACHINE_VALUE = {
  productionRate: (p) => p.machineDetails?.productionRate,
  size: (p) => p.size,
  metrology: (p) => p.metrology,
  materialGrade: (p) => p.materialGrade,
  brand: (p) => p.brand,
  modelNumber: (p) => p.machineDetails?.modelNumber || p.modelNumber,
  power: (p) => powerText(p),
  hsn: (p) => p.hsn,
};
export const MOTOR_VALUE = {
  hp: (p) => p.motorDetails?.hp, kwh: (p) => p.motorDetails?.kwh, rpm: (p) => p.motorDetails?.rpm, pole: (p) => p.motorDetails?.pole,
  phase: (p) => p.motorDetails?.phase, motorType: (p) => p.motorDetails?.motorType, version: (p) => p.motorDetails?.version,
  brand: (p) => p.brand, modelNumber: (p) => p.motorDetails?.modelNumber || p.modelNumber, hsn: (p) => p.hsn,
};
// An old specification whose name repeats a field of its own (or is empty) isn't shown twice.
export const SPEC_REPEATS = /^(power|power required|capacity|production( rate)?|size|product size|metallurgy|metrology|material|material grade|grade|brand|brand name|model|model no\.?|model number|hp|kw|kwh|rpm|pole|phase|type|motor type|version|hsn|hsn code)$/i;

export function buildPriceList(products = [], format = DEFAULT_FORMAT) {
  const list = (products || []).filter(Boolean);
  const kind = list.length && list.every(isMotor) ? 'Motor' : 'Machine';
  const enabled = new Set((kind === 'Motor' ? format?.motorFields : format?.machineFields) || (kind === 'Motor' ? DEFAULT_FORMAT.motorFields : DEFAULT_FORMAT.machineFields));
  const order = kind === 'Motor' ? DEFAULT_FORMAT.motorFields.concat('hsn') : DEFAULT_FORMAT.machineFields.concat('hsn');
  const getters = kind === 'Motor' ? MOTOR_VALUE : MACHINE_VALUE;
  const columns = [{ key: 'product', label: 'Product' }];
  const cellsOf = list.map((p) => ({ product: txt(kind === 'Machine' ? (p.machineDetails?.variant || p.variant || p.name) : p.name) }));
  const header = [], ticks = [];

  // One field → a column when any product has it filled.
  const place = (key, label, values) => {
    const vals = values.map(txt);
    if (!vals.some(Boolean)) return;
    columns.push({ key, label });
    vals.forEach((v, i) => { cellsOf[i][key] = v || '—'; });
  };

  for (const key of order) {
    if (!enabled.has(key) || key === 'specifications' || key === 'applications') continue;
    if (!getters[key]) continue;
    place(key, LABELS[key], list.map((p) => getters[key](p)));
  }
  if (kind === 'Machine' && enabled.has('specifications')) {
    const keys = [];
    for (const p of list) for (const s of p.specifications || []) {
      const k = txt(s?.key);
      if (!k || !txt(s?.value) || SPEC_REPEATS.test(k) || keys.some((x) => same(x, k))) continue;
      keys.push(k);
    }
    for (const k of keys) {
      place(`spec:${k.toLowerCase()}`, k, list.map((p) => (p.specifications || []).find((s) => same(s?.key, k))?.value));
    }
  }
  if (kind === 'Machine' && enabled.has('applications')) {
    for (const p of list) for (const a of p.applications || []) { const t = txt(a); if (t && !ticks.some((x) => same(x, t))) ticks.push(t); }
  }

  const warnings = kind === 'Machine'
    ? list.filter((p) => (p.machineDetails?.accessories || []).some((a) => /mot[oa]r/i.test(txt(a))))
      .map((p) => `${txt(p.machineDetails?.variant || p.name)}: its accessories include a motor (${(p.machineDetails.accessories || []).filter((a) => /mot[oa]r/i.test(txt(a))).join(', ')}). Check the price is without motor, or fix the accessories.`)
    : [];

  return {
    kind,
    columns,
    rows: list.map((p, i) => ({ product: p, cells: cellsOf[i] })),
    header,
    ticks,
    priceLabel: kind === 'Machine' && list.some(needsMotor) ? 'PRICE (WITHOUT MOTOR)' : 'PRICE',
    warnings,
    image: (list.find((p) => txt(p.image)) || {}).image || null,
  };
}
