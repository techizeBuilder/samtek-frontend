// 19 Dec 2026 (the client): the BOM pickers show each part's specification and the materials it's made of.
// server/docs/client-features-2026-12/bom-picker-spec-materials-2026-12-19-logic.md. Pure (no React), so it's tested directly.
//   subChildPartDetails(item) — from GET /api/rd/sub-child-parts: its one source raw material (item, quantity per piece,
//                               unit, the size picked).
//   childPartDetails(item)    — from GET /api/rd/child-part-master: its sub child parts, then its material lines.
// Both → { spec, materials: [text] }.

const txt = (v) => (v === null || v === undefined ? '' : String(v).trim().replace(/\s+/g, ' '));
const qty = (n) => { const x = Number(n); return Number.isFinite(x) ? String(Math.round(x * 1000) / 1000) : txt(n); };

/** A size of an item ("1.5 × 1250 × 2550"): its designation, else its measurements in order. '' when none. */
export function sizeText(v) {
  if (!v) return '';
  if (txt(v.designation)) return txt(v.designation);
  return Object.values(v.values || {}).filter((x) => x !== null && x !== undefined && txt(x) !== '').map(txt).join(' × ');
}

/** A Sub Child Part: "ss sheet · 20 Centimeter Square per piece · 1.5 × 1250 × 2550". */
export function subChildPartDetails(item) {
  const d = item?.subChildPartDetails || {};
  const src = d.sourceItem && typeof d.sourceItem === 'object' ? d.sourceItem : null;
  const materials = [];
  if (src && txt(src.name)) {
    const variant = d.sourceDimensionVariantId ? (src.dimensionVariants || []).find((v) => String(v._id) === String(d.sourceDimensionVariantId)) : null;
    const amount = d.sourceQty !== null && d.sourceQty !== undefined && d.sourceQty !== '' ? `${qty(d.sourceQty)}${txt(d.sourceUnit) ? ` ${txt(d.sourceUnit)}` : ''} per piece` : '';
    materials.push([txt(src.name), amount, sizeText(variant)].filter(Boolean).join(' · '));
  }
  return { spec: txt(item?.specification), materials };
}

/** A Child Part: its sub child parts ("Sub Child Part: Fan Blade × 2 Pieces"), then its materials ("MS Pipe · 2 Meter · IS 2062 · 25 mm (Assembly Materials)"). */
export function childPartDetails(item) {
  const materials = [];
  for (const s of item?.subChildParts || []) {
    if (!txt(s?.name)) continue;
    materials.push(`Sub Child Part: ${txt(s.name)} × ${qty(s.quantity)} ${txt(s.unit) || 'Pieces'}`);
  }
  for (const m of item?.materials || []) {
    if (!txt(m?.item)) continue;
    const line = [txt(m.item), `${qty(m.quantity)} ${txt(m.unit)}`.trim(), txt(m.materialGrade), txt(m.size)].filter(Boolean).join(' · ');
    materials.push(txt(m.listName) ? `${line} (${txt(m.listName)})` : line);
  }
  return { spec: txt(item?.specification), materials };
}
