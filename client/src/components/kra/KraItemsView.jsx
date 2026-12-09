import React from 'react';
import { Repeat, Clock, Cog } from 'lucide-react';
import { dutyWhen, dayText } from './kraUi';

// Feature 25 (client, 23 Nov 2026): a KRA set, read-only — each item with its weight, what
// good looks like (KPI), and its routine duties (tracked daily in My tasks, or only described).
export default function KraItemsView({ items = [], compact = false }) {
  if (!items.length) return <p className="text-sm text-slate-400">No KRA set yet.</p>;
  return (
    <div className="space-y-2">
      {items.map((i) => (
        <div key={String(i.itemId)} className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                {i.builtIn === 'stepWork' && <Cog className="h-3.5 w-3.5 text-slate-500" />}
                {i.name}
                {i.endsOn && <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">until {dayText(i.endsOn)}</span>}
              </p>
              {i.kpi && <p className="text-xs text-slate-600 mt-0.5"><span className="text-slate-400">Target:</span> {i.kpi}</p>}
              {!compact && i.description && <p className="text-xs text-slate-500 mt-0.5">{i.description}</p>}
            </div>
            <div className="text-right shrink-0">
              <p className="text-lg font-bold text-blue-700 leading-none">{i.weight}%</p>
              <div className="mt-1 h-1.5 w-20 rounded bg-slate-100"><div className="h-1.5 rounded bg-blue-500" style={{ width: `${Math.min(100, i.weight)}%` }} /></div>
            </div>
          </div>
          {(i.routine || []).length > 0 && (
            <ul className="mt-2 space-y-1 border-t border-slate-100 pt-2">
              {i.routine.map((d) => (
                <li key={String(d.dutyId)} className="text-xs text-slate-600 flex items-center gap-1.5 flex-wrap">
                  <Repeat className="h-3 w-3 text-slate-400" />
                  <span className="font-medium text-slate-700">{d.title}</span>
                  <span className="text-slate-400 flex items-center gap-0.5"><Clock className="h-3 w-3" /> {dutyWhen(d)}</span>
                  {d.track
                    ? <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">tracked daily in My tasks{d.needsFile ? ' · file needed' : ''}{d.needsReview ? ' · reviewed' : ''}</span>
                    : <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">described only</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
