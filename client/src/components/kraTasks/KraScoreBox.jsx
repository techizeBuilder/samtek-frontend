// Feature 25, slice 4 (23 Nov 2026): the KRA box — how each KRA item fed the scorecard's work parts
// this period. Used in the scorecard window and in Task Management → Reports.
// Rules: server/docs/client-features-2026-11/25-kra-tasks-logic.md → "Slice 4 details".
import React from 'react';
import { Target } from 'lucide-react';

const pct = (v) => (v == null ? '–' : `${Math.round(v * 100)}%`);
const quality = (v) => (v == null ? '–' : Math.round(v * 100));
const WHY = { steps: 'no measured steps', tasks: 'fewer than 3 tasks in the period', none: 'no tasks this period' };

export default function KraScoreBox({ kra }) {
  if (!kra) return null;
  const rows = kra.rows || [];
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-700 flex items-center gap-1"><Target className="h-3.5 w-3.5 text-blue-600" /> KRA — how the work parts were made</p>
        <span className="text-[11px] text-slate-500">{kra.source === 'own' ? 'Their own KRA' : "The role's KRA"} · version {kra.version}</span>
      </div>
      <p className="text-[11px] text-slate-500">Each work part = the KRA weights × each item's result. An item with nothing this period is left out, not zero. Productivity comes from steps only.</p>
      {kra.stepsWithoutStepWork && <p className="text-[11px] rounded bg-amber-50 border border-amber-200 px-2 py-1 text-amber-800">Steps were done, but Step work isn't in this KRA, so they don't count. HR can add Step work in HR → KRA.</p>}
      {!kra.enoughTasks && kra.counted > 0 && <p className="text-[11px] text-slate-500">Only {kra.counted} task{kra.counted === 1 ? '' : 's'} this period: tasks count from 3.</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead><tr className="text-[10px] uppercase text-slate-400 text-left">
            <th className="py-1 pr-2">KRA</th><th className="py-1 px-2 text-right">Weight</th><th className="py-1 px-2 text-right">Tasks</th>
            <th className="py-1 px-2 text-right">No delay</th><th className="py-1 px-2 text-right">First time right</th><th className="py-1 px-2 text-right">Quality</th><th className="py-1 pl-2 text-right">Completion</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.itemId} className={`border-t border-slate-100 ${r.leftOut ? 'text-slate-400' : 'text-slate-700'}`}>
                <td className="py-1.5 pr-2">
                  <span className="font-medium">{r.name}</span>
                  {r.dropped && <span className="ml-1 text-[10px] text-slate-400">(since removed)</span>}
                  {r.leftOut && <span className="block text-[10px]">left out: {WHY[r.why] || 'nothing this period'}</span>}
                </td>
                <td className="py-1.5 px-2 text-right tabular-nums">{r.weight}%</td>
                <td className="py-1.5 px-2 text-right tabular-nums">{r.builtIn === 'stepWork' ? `${r.steps || 0} steps` : `${r.finished} done${r.open ? ` · ${r.open} open` : ''}`}</td>
                <td className="py-1.5 px-2 text-right tabular-nums">{pct(r.noDelay)}</td>
                <td className="py-1.5 px-2 text-right tabular-nums">{pct(r.accuracy)}</td>
                <td className="py-1.5 px-2 text-right tabular-nums">{quality(r.quality)}</td>
                <td className="py-1.5 pl-2 text-right tabular-nums">{pct(r.completion)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
