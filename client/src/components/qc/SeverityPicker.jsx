// How bad a production reject is (feature 13, 2026-11-17): Minor / Major /
// Critical. The employee scorecard's Accuracy counts a Minor reject as half a
// mistake. Not chosen = Major.
import React from 'react';

export const SEVERITIES = ['Minor', 'Major', 'Critical'];
const TONE = { Minor: 'bg-white shadow-sm text-slate-900', Major: 'bg-amber-500 text-white', Critical: 'bg-red-600 text-white' };

export default function SeverityPicker({ value = 'Major', onChange }) {
  return (
    <div>
      <label className="text-xs font-semibold text-slate-600 mb-1 block">How bad is it?</label>
      <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
        {SEVERITIES.map((s) => (
          <button key={s} type="button" onClick={() => onChange(s)}
            className={`text-xs px-3 py-1 rounded-md font-medium ${value === s ? TONE[s] : 'text-slate-500 hover:text-slate-700'}`}>{s}</button>
        ))}
      </div>
      <p className="text-[11px] text-slate-400 mt-1">Minor: a small fix. Major: the work has to be redone. Critical: unsafe or scrapped. A Minor reject counts as half a mistake on the scorecard.</p>
    </div>
  );
}
