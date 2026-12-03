// Feature 43 (2 Dec 2026): a product's customer warranty, read-only (R&D's Product / Motor Master). The Company Admin
// sets it on Pricing Value; never set = the default 12 months, Comprehensive. docs/client-features-2026-12/43-product-warranty-logic.md
import React from 'react';

export const warrantyTypeLabel = (t) => (t === 'Parts Only' ? 'Parts only' : t === 'Labor Only' ? 'Labour only' : 'Comprehensive');

export function warrantyLabel(w) {
  const months = Number.isInteger(w?.period) ? w.period : 12;
  return months === 0 ? 'No warranty' : `${months} mo · ${warrantyTypeLabel(w?.type)}`;
}

export default function WarrantyCell({ w }) {
  const set = !!w?.setAt;
  return (
    <span className={set ? 'text-slate-700' : 'text-slate-400'}>
      {warrantyLabel(w)}
      {!set && <span className="italic"> (default)</span>}
    </span>
  );
}
