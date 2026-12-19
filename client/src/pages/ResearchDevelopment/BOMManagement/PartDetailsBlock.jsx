// 19 Dec 2026 (the client): a part's specification and materials on the BOM pickers' cards and Quantity step.
// The first `limit` materials, then "+N more" (shows them all; "Show less" folds back). The link never selects the card.
// server/docs/client-features-2026-12/bom-picker-spec-materials-2026-12-19-logic.md
import React, { useState } from 'react';

export default function PartDetailsBlock({ details, limit = 3 }) {
  const [all, setAll] = useState(false);
  const spec = details?.spec || '';
  const materials = details?.materials || [];
  if (!spec && !materials.length) return <p className="mt-1 text-[11px] italic text-slate-400">No specification or materials recorded</p>;
  const shown = all ? materials : materials.slice(0, limit);
  const more = materials.length - shown.length;
  const flip = (e) => { e.stopPropagation(); e.preventDefault(); setAll(!all); };
  return (
    <div className="mt-1.5 space-y-1 text-[11px] leading-snug text-slate-600">
      {spec && <p className="whitespace-normal break-words"><span className="font-semibold text-slate-700">Spec:</span> {spec}</p>}
      {materials.length > 0 && (
        <div>
          <p className="font-semibold text-slate-700">Materials:</p>
          <ul className="list-disc space-y-0.5 pl-4">
            {shown.map((m, i) => <li key={i} className="whitespace-normal break-words">{m}</li>)}
          </ul>
          {(more > 0 || all) && materials.length > limit && (
            <span role="button" tabIndex={0} onClick={flip} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') flip(e); }}
              className="mt-0.5 inline-block cursor-pointer font-semibold text-blue-600 hover:underline">
              {all ? 'Show less' : `+${more} more`}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
