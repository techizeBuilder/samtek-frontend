// Feature 13 (2026-11-17): a person's scorecard — the five groups and their 13
// parts, each with the counts behind it ("Punctuality 6.96 / 8: on time 20 of 23
// days present"). Parts not measured are greyed, with why.
import React from 'react';
import { GROUPS, num } from './ScoreParts';

const WHY = {
  steps: 'fewer than 3 finished steps in this period',
  qc: 'no QC result on their steps yet',
  plan: 'no planned hours on their steps',
  none: 'no attendance recorded in this period (not on the device yet, or never marked)',
  // Feature 25 (KRA tasks):
  tasks: 'fewer than 3 KRA tasks in this period',
  kra: 'nothing in their KRA measured this period (steps count only when Step work is in the KRA)',
};

function detail(p) {
  if (!p.measured) {
    if (p.max === 0) return 'set to 0 points';
    if (p.why) return `not measured: ${WHY[p.why] || p.why}`;
    if (p.key === 'punctuality') return 'not measured: no days from the attendance device';
    if (p.key === 'attendance') return 'not measured: no working days yet';
    return 'not measured';
  }
  // Feature 25: a work part made from the KRA items (weight: result).
  if (p.fromKra && (p.items || []).length) {
    const val = (x) => (p.key === 'quality' ? num(x.share * 100, 0) : `${num(x.share * 100, 0)}%`);
    return `from the KRA: ${p.items.map((x) => `${x.name} ${x.weight}%: ${val(x)}`).join(' · ')}`;
  }
  switch (p.key) {
    case 'attendance': return `${num(p.present)} of ${num(p.eligible)} working days present`;
    case 'punctuality': return `on time ${p.onTime} of ${p.days} days present`;
    case 'noDelay': return `${p.steps - p.late} of ${p.steps} steps not late`;
    case 'accuracy': return `${p.firstTime} of ${p.steps} fully right at the first QC check${p.sentBack ? ` · ${p.sentBack} with some sent back (counted by the share sent back${p.minor ? `; ${p.minor} minor = half` : ''})` : ''}`;
    case 'quality': return `QC pass rate ${num(p.average)} over ${p.steps} steps`;
    case 'productivity': return `planned ÷ taken averages ${num(p.average)} over ${p.steps} steps`;
    case 'taskCompletion': return `${p.finished} finished${p.unfinished ? ` · ${p.unfinished} left open past plan` : ''}`;
    case 'learning': return (p.evidence || []).length ? (p.evidence.map((e) => e.label).join(', ')) : 'nothing new in the last 3 months (half points)';
    default: return p.notes ? `${p.notes} verified note${p.notes > 1 ? 's' : ''} · −${num(p.off, 2)}` : 'no verified notes';
  }
}

export default function ScoreBreakdown({ parts = [], groups = [] }) {
  if (!parts.length) return null;
  return (
    <div className="grid md:grid-cols-2 gap-3">
      {GROUPS.map((g) => {
        const gt = groups.find((x) => x.key === g.key);
        return (
          <div key={g.key} className="rounded-lg border border-slate-100">
            <div className="flex items-center justify-between bg-slate-50 px-3 py-1.5 rounded-t-lg">
              <p className="text-xs font-semibold text-slate-700">{g.key}. {g.label}</p>
              <p className="text-xs font-semibold text-slate-700">{gt?.points == null ? '–' : num(gt.points, 2)} <span className="text-slate-400 font-normal">/ {gt?.max ?? '–'}</span></p>
            </div>
            <div className="divide-y divide-slate-50">
              {parts.filter((p) => p.group === g.key).map((p) => (
                <div key={p.key} className={`px-3 py-1.5 text-xs ${p.measured ? '' : 'text-slate-400'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={p.measured ? 'font-medium text-slate-700' : ''}>{p.label}</span>
                    <span className={p.measured ? 'font-semibold text-slate-800' : ''}>{p.measured ? num(p.points, 2) : '–'} <span className="text-slate-400 font-normal">/ {p.max}</span></span>
                  </div>
                  <p className="text-[11px] text-slate-500">{detail(p)}</p>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
