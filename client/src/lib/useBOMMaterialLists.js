// Feature 78 (18 Dec 2026): the company's BOM material lists (R&D → BOM Management → Material Lists).
// Server: GET /api/rd/bom-material-lists (services/bom/materialLists.js is the rule).
// docs/client-features-2026-12/78-bom-material-lists-logic.md
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** A line's list: its materialList, else (a line from before) the starting list its materialKind points to. */
export function listOfLine(line, lists) {
  const all = lists || [];
  if (line?.materialList) {
    const hit = all.find((l) => String(l._id) === String(line.materialList));
    if (hit) return hit;
  }
  // The starting lists are flagged "starting"; the one named for consumables is the tool list.
  const starting = all.filter((l) => l.starting);
  if (line?.materialKind === 'tool') return starting.find((l) => l.seed === 'consumables') || starting[1] || null;
  return starting.find((l) => l.seed === 'assembly') || starting[0] || null;
}

/** The inventory materials a list offers (its Item Types, case and spaces ignored). */
export const itemsFor = (list, items) => {
  const types = new Set((list?.itemTypes || []).map(norm));
  return (items || []).filter((i) => types.has(norm(i.itemType)));
};

/**
 * level: 'childPart' | 'machine'. → { data, lists, sectionsFor(bomLines) }
 * sectionsFor: the lists switched on for this BOM, in order, plus any other list the BOM already has lines in (shown,
 * marked off: nothing new can be added), each with its lines.
 */
export function useBOMMaterialLists(level) {
  const q = useQuery({
    queryKey: ['bom-material-lists'],
    queryFn: () => apiRequest('GET', '/api/rd/bom-material-lists'),
    staleTime: 60 * 1000,
  });
  const data = q.data?.data || null;
  const lists = data?.lists || [];
  const onFor = (l) => l.active && (level === 'machine' ? l.forMachine : l.forChildPart);
  const sectionsFor = (bomLines = []) => {
    const byList = new Map();
    for (const m of bomLines) {
      const l = listOfLine(m, lists);
      const k = l ? String(l._id) : '';
      if (!byList.has(k)) byList.set(k, []);
      byList.get(k).push(m);
    }
    const out = lists.filter((l) => onFor(l) || byList.has(String(l._id)))
      .map((l) => ({ list: l, canAdd: onFor(l), lines: byList.get(String(l._id)) || [] }));
    if (byList.has('')) out.push({ list: { _id: '', name: 'Materials', itemTypes: [] }, canAdd: false, lines: byList.get('') });
    return out;
  };
  return { ...q, data, lists, sectionsFor, isReady: !!data };
}
