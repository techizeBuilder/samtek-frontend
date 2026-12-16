// 16 Dec 2026: is a Product Master machine built by us (BOM, QC checklists) or bought? The same rule as the server's
// server/utils/machineSource.js: the "Internal Manufacturing" choice, or "Forward to Design & Prototype", or the old
// Source Type texts in any case / spacing. Not the exact text any more: each company types its own Source Type names.
const OLD_TEXTS = new Set(['inhousemanufacturing', 'outsourcemanufactured', 'outsourcemanufacturing']);
const letters = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');

/** A machine as the R&D machines list sends it (pSourceType, internalManufacturing, forwardToNextPhase). */
export const isBuiltMachine = (m) => !!m && (!!m.internalManufacturing || !!m.forwardToNextPhase || OLD_TEXTS.has(letters(m.pSourceType ?? m.productSourceType)));
