// Feature 74 (18 Dec 2026): the blue line under "QUOTATION" names what is quoted.
//   1. Plants: each plant that still has a line in the quotation → "Name – Production" (plantLabel), once each.
//   2. Else products: each line's Product Name (never the variant: it shows under the name in the table), once each,
//      ignoring case and spaces, in the order picked.
//   3. Else the lead's Product Required text; else "" (the callers fall back to "QUOTATION").
// The salesperson can type their own heading instead (Quotation.jsx customHeading).
// docs/client-features-2026-12/74-quotation-heading-logic.md
import { plantLabel } from '@/lib/productLabel';

const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Joins texts, each once (case / spaces ignored), in order. */
function uniqueJoin(texts) {
  const seen = new Set();
  const out = [];
  for (const t of texts.map(squash).filter(Boolean)) {
    const k = t.toLowerCase();
    if (!seen.has(k)) { seen.add(k); out.push(t); }
  }
  return out.join(', ');
}

/** A line taken from a plant remembers it: fromPlants [{ id, label }], no repeats (a machine can sit in two plants). */
export function tagPlant(line, plant) {
  if (!line || !plant?._id) return line;
  const id = String(plant._id);
  const have = line.fromPlants || [];
  if (have.some((p) => String(p.id) === id)) return line;
  return { ...line, fromPlants: [...have, { id, label: plantLabel(plant) }] };
}

/** The automatic heading for the quotation's lines. */
export function autoHeading(items = [], leadText = '') {
  const plants = [];
  const seenPlant = new Set();
  for (const it of items) {
    for (const p of it?.fromPlants || []) {
      const id = String(p.id);
      if (!seenPlant.has(id)) { seenPlant.add(id); plants.push(p.label); }
    }
  }
  if (plants.length) return uniqueJoin(plants);
  const names = uniqueJoin(items.map((it) => it?.name));
  if (names) return names;
  return squash(leadText);
}
