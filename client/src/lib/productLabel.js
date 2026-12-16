// Feature 68 (16 Dec 2026): how a product or plant reads in ONE line — the same rule as server/utils/productLabel.js.
// Screens show two rows (components/products/ProductName.jsx); this text is for the places that can't: a plain dropdown,
// a notice, the lead's "Product Required" text.
//   Product: the Variant alone when it starts with the name's first two words (the whole name when it has one word),
//            ignoring case and spaces; else "Name – Variant"; no variant → the name.
//   Plant:   "Name – Production", or the name.
// docs/client-features-2026-12/68-product-variant-identity-logic.md, 68-product-variant-slice1-plan.md
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const words = (s) => squash(s).toLowerCase().split(' ').filter(Boolean);
const same = (a, b) => squash(a).toLowerCase() === squash(b).toLowerCase();

/** A product's variant, from the R&D list (variant) or the stored item (machineDetails.variant). */
export const variantOf = (x) => squash(x?.variant ?? x?.machineDetails?.variant ?? '');

export function variantIsFullName(name, variant) {
  const n = words(name), v = words(variant);
  const head = n.slice(0, Math.min(2, n.length));
  return head.length > 0 && v.length >= head.length && head.every((w, i) => v[i] === w);
}

/** One line for a product: "TRAY DRYER 6 TRAY", "TRAY DRYER – 6 TRAY", "DRUM ROASTER". */
export function productLabel(x) {
  const name = squash(x?.name), variant = variantOf(x);
  if (!variant) return name;
  if (!name || variantIsFullName(name, variant)) return variant;
  return `${name} – ${variant}`;
}

/** One line for a plant: "Spice processing plant manual – 100 kg/hr". */
export function plantLabel(p) {
  const name = squash(p?.name), prod = squash(p?.productionRate);
  return prod ? `${name} – ${prod}` : name;
}

/** A lead's picks as the picker's chips: picks by id, then any other text part as a text-only chip (old leads). */
export function picksFromLead(lead) {
  const picks = (lead?.productPicks || []).map((p) => ({ kind: p.kind, id: String(p.id), label: p.label }));
  const labels = new Set(picks.map((p) => squash(p.label).toLowerCase()));
  const text = String(lead?.productRequired || '').split(',').map(squash).filter(Boolean)
    .filter((t) => !labels.has(t.toLowerCase())).map((t) => ({ kind: 'Text', label: t }));
  return [...picks, ...text];
}
export const picksText = (picks) => picks.map((p) => p.label).join(', ');
export const picksPayload = (picks) => picks.filter((p) => p.kind === 'Product' || p.kind === 'Plant').map(({ kind, id }) => ({ kind, id }));

/**
 * What a lead asks for, as the quotation's products and plants (decision C).
 *   With picks: by id. Without (old leads, IVR, website): each comma part matched to a plant / product by its label,
 *   then its name; one match → taken; more than one → nothing guessed, it is listed in `ambiguous`.
 * → { products: [item], plants: [plant], ambiguous: [{ text, count }], missing: [label] }
 */
export function resolveLeadProducts(lead, products = [], plants = []) {
  const out = { products: [], plants: [], ambiguous: [], missing: [] };
  const byId = (list, id) => list.find((x) => String(x._id) === String(id));
  if (lead?.productPicks?.length) {
    for (const p of lead.productPicks) {
      const hit = p.kind === 'Plant' ? byId(plants, p.id) : byId(products, p.id);
      if (!hit) out.missing.push(p.label);
      else (p.kind === 'Plant' ? out.plants : out.products).push(hit);
    }
    return out;
  }
  const parts = String(lead?.productRequired || '').split(',').map(squash).filter(Boolean);
  for (const t of parts) {
    const find = (list, label) => {
      const byLabel = list.filter((x) => same(label(x), t));
      return byLabel.length ? byLabel : list.filter((x) => same(x.name, t));
    };
    const pl = find(plants, plantLabel);
    if (pl.length === 1) { out.plants.push(pl[0]); continue; }
    if (pl.length > 1) { out.ambiguous.push({ text: t, count: pl.length, kind: 'Plant' }); continue; }
    const pr = find(products, productLabel);
    if (pr.length === 1) out.products.push(pr[0]);
    else if (pr.length > 1) out.ambiguous.push({ text: t, count: pr.length, kind: 'Product' });
  }
  return out;
}
