// 16 Dec 2026 (client): a list box (Product Master's Applications / Accessories) takes several entries at once.
// "A, B , C" → A · B · C; a pasted list with one item per line works too. Spaces are trimmed, empty pieces skipped,
// repeats (in the paste, or already on the list, any case) skipped.
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** "A, B , C\nD" → ['A', 'B', 'C', 'D'] (trimmed, no empties, no repeats). */
export function splitEntries(text) {
  const seen = new Set(), out = [];
  for (const part of String(text ?? '').split(/[,\r\n]+/)) {
    const v = squash(part);
    if (v && !seen.has(v.toLowerCase())) { seen.add(v.toLowerCase()); out.push(v); }
  }
  return out;
}

/** The list with the new entries added at the end, skipping any already on it (any case). */
export function addEntries(list = [], text) {
  const have = new Set(list.map((x) => squash(x).toLowerCase()));
  const next = [...list];
  for (const v of splitEntries(text)) if (!have.has(v.toLowerCase())) { have.add(v.toLowerCase()); next.push(v); }
  return next;
}

/** A one-line box drops line breaks from a paste: keep them as commas so each line becomes an entry. */
export const pasteLines = (current, pasted) => {
  const t = String(pasted ?? '').replace(/\s*[\r\n]+\s*/g, ', ').replace(/^,\s*|,\s*$/g, '');
  return current && t ? `${current.replace(/[,\s]+$/, '')}, ${t}` : current || t;
};
