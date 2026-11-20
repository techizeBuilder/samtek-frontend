// Feature 7 (2026-11-12): "now", or the real time Production types because they
// clicked late — for Start, Complete, Add people and Take off. The server checks
// the same limits (utils/actionTime.js); rules in
// server/docs/client-features-2026-11/07-step-times-logic.md
import React from 'react';

/** A Date as the value of a datetime-local input (this browser's own time). */
export function toLocalInput(d) {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 16);
}

export const nowWhen = () => ({ mode: 'now', at: toLocalInput(new Date()) });

/** The time to send: null for "now", else an ISO time. */
export const whenToIso = (w) => (w?.mode === 'at' && w.at ? new Date(w.at).toISOString() : null);

/** A message when the typed time can't be used, else null. */
export function whenProblem(w, min, minWhy = 'the start') {
  if (w?.mode !== 'at') return null;
  if (!w.at) return 'Pick the date and time.';
  const t = new Date(w.at).getTime();
  if (t > Date.now() + 60000) return "It can't be in the future.";
  if (min && t < new Date(min).getTime() - 60000) return `It can't be before ${minWhy} (${new Date(min).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}).`;
  return null;
}

export default function WhenPicker({ value, onChange, nowLabel, atLabel, min = null, minWhy }) {
  const problem = whenProblem(value, min, minWhy);
  return (
    <div className="space-y-1.5 text-sm">
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="radio" checked={value.mode === 'now'} onChange={() => onChange({ ...value, mode: 'now' })} /> {nowLabel}
      </label>
      <label className="flex items-center gap-2 cursor-pointer flex-wrap">
        <input type="radio" checked={value.mode === 'at'} onChange={() => onChange({ ...value, mode: 'at' })} /> {atLabel}
        <input type="datetime-local" value={value.at} max={toLocalInput(new Date())} min={min ? toLocalInput(min) : undefined}
          onChange={(e) => onChange({ mode: 'at', at: e.target.value })} className="border rounded px-2 py-1 text-sm" />
      </label>
      {value.mode === 'at' && !problem && <p className="text-[11px] text-slate-500">Hours count from this time, not the click. When it was entered is kept too.</p>}
      {problem && <p className="text-[11px] text-red-600">{problem}</p>}
    </div>
  );
}
