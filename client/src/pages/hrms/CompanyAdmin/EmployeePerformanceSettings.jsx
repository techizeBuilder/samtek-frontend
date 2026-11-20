// Employee Performance Settings (feature 13, 2026-11-17): the Company Admin sets
// the scorecard's points for each of the 13 parts (whole numbers adding up to
// 100) and how much a verified conduct note takes off. A change applies from a
// month the admin picks (this month or later), so earlier months keep their
// scores. Every save is kept as a version. HR reads them on Employee Performance.
// Server: GET/PUT /api/scorecard-settings. Rules:
// server/docs/client-features-2026-11/13-employee-scorecard-logic.md §14
import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Award, Save } from 'lucide-react';
import { GROUPS, PARAMS, monthName, dateText } from '@/components/score/ScoreParts';

// The history table's column heads: readable short names (the full name shows on hover). 18 Nov 2026.
const SHORT = {
  attendance: 'Attend.', punctuality: 'Punctual', noDelay: 'No delay', accuracy: 'Accuracy', quality: 'Quality',
  productivity: 'Product.', taskCompletion: 'Tasks', behaviour: 'Behav.', discipline: 'Discipl.', teamwork: 'Team',
  ownership: 'Owner.', safety: 'Safety', learning: 'Learning',
};

const HINTS = {
  attendance: 'Present days ÷ working days (approved leave and holidays left out)',
  punctuality: 'On-time days from the attendance device',
  noDelay: 'Steps finished within their planned hours',
  accuracy: 'Steps right at the first QC check (Minor = half a mistake)',
  quality: 'QC pass rate',
  productivity: 'Planned hours ÷ hours taken',
  taskCompletion: 'Steps finished vs left open past their plan',
  behaviour: 'Verified conduct notes',
  discipline: 'Verified conduct notes',
  teamwork: 'Verified conduct notes',
  ownership: 'Verified conduct notes',
  safety: 'Verified conduct notes',
  learning: 'New skill or training passed in 3 months',
};

export default function EmployeePerformanceSettings() {
  const [view, setView] = useState(null);
  const [points, setPoints] = useState({});
  const [deductions, setDeductions] = useState({ minor: 25, major: 50, serious: 100 });
  // Feature 15 (2026-11-18): HR approves incentives alone up to this per person per month; '' = no limit.
  const [cap, setCap] = useState('');
  const [from, setFrom] = useState('');
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    apiRequest('GET', `/api/scorecard-settings?page=${page}&limit=10`).then((d) => {
      if (!alive) return;
      setView(d);
      if (reload === 0 && page === 1 && !Object.keys(points).length) {
        const start = d.upcoming || d.current;
        setPoints({ ...start.points });
        setDeductions({ ...start.deductions });
        setCap(start.incentiveCap == null ? '' : String(start.incentiveCap));
        setFrom(d.upcoming?.effectiveFrom || nextMonth(d.month));
      }
    }).catch((e) => { if (alive) setError(e?.message || 'Could not load the settings'); });
    return () => { alive = false; };
  }, [page, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = useMemo(() => PARAMS.reduce((s, p) => s + (Number(points[p.key]) || 0), 0), [points]);
  const allWhole = PARAMS.every((p) => Number.isInteger(Number(points[p.key])) && Number(points[p.key]) >= 0)
    && ['minor', 'major', 'serious'].every((k) => Number.isInteger(Number(deductions[k])) && Number(deductions[k]) >= 0 && Number(deductions[k]) <= 100);
  const capOk = String(cap).trim() === '' || (Number.isInteger(Number(cap)) && Number(cap) >= 0);

  const save = async () => {
    setMsg(''); setError(''); setBusy(true);
    try {
      await apiRequest('PUT', '/api/scorecard-settings', {
        effectiveFrom: from,
        points: Object.fromEntries(PARAMS.map((p) => [p.key, Number(points[p.key])])),
        deductions: { minor: Number(deductions.minor), major: Number(deductions.major), serious: Number(deductions.serious) },
        incentiveCap: String(cap).trim() === '' ? null : Number(cap),
      });
      setMsg(`Saved. From ${monthName(from)}, scores use these points and the incentive cap is ${String(cap).trim() === '' ? 'no limit' : `₹${Number(cap).toLocaleString('en-IN')} per person`}; earlier months keep theirs.`);
      setPage(1); setReload((r) => r + 1);
    } catch (e) {
      setError(e?.message || 'Could not save');
    } finally { setBusy(false); }
  };

  const groupTotal = (g) => PARAMS.filter((p) => p.group === g).reduce((s, p) => s + (Number(points[p.key]) || 0), 0);
  const versions = view?.versions || [];
  const pages = Math.max(1, Math.ceil((view?.total || 0) / 10));

  return (
    <div className="p-6 space-y-4 bg-slate-50 min-h-screen">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><Award className="h-6 w-6 text-blue-600" /> Employee Performance Settings</h1>
        <p className="text-slate-500 text-sm mt-0.5">How many points each part of the monthly scorecard is worth, and how much a verified conduct note takes off. HR sees these on Employee Performance but can't change them.</p>
      </div>

      {view && (
        <div className="bg-white rounded-xl shadow-sm p-4 text-sm space-y-1">
          <p><span className="font-semibold">In force for {monthName(view.month)}:</span> {view.current.defaults ? "the client's defaults" : `saved by ${view.current.savedByName || 'the Company Admin'}, applying from ${monthName(view.current.effectiveFrom)}`}.</p>
          <p className="text-slate-600">Incentives HR can approve alone this month: {view.current.incentiveCap == null ? 'no limit' : `up to ₹${Number(view.current.incentiveCap).toLocaleString('en-IN')} per person`}.</p>
          {view.upcoming && <p className="text-blue-700">A change is waiting: it applies from {monthName(view.upcoming.effectiveFrom)} (saved by {view.upcoming.savedByName || 'the Company Admin'}).</p>}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm p-4 space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          {GROUPS.map((g) => (
            <div key={g.key} className="rounded-lg border border-slate-100">
              <div className="flex items-center justify-between bg-slate-50 px-3 py-1.5 rounded-t-lg">
                <p className="text-sm font-semibold text-slate-700">{g.key}. {g.label}</p>
                <p className="text-sm font-semibold text-slate-700">{groupTotal(g.key)}</p>
              </div>
              <div className="divide-y divide-slate-50">
                {PARAMS.filter((p) => p.group === g.key).map((p) => (
                  <div key={p.key} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div>
                      <p className="text-sm text-slate-800">{p.label}</p>
                      <p className="text-[11px] text-slate-400">{HINTS[p.key]}</p>
                    </div>
                    <Input type="number" min="0" max="100" step="1" className="w-20 h-8" value={points[p.key] ?? ''}
                      onChange={(e) => setPoints((s) => ({ ...s, [p.key]: e.target.value }))} />
                  </div>
                ))}
              </div>
            </div>
          ))}
          <div className="rounded-lg border border-slate-100">
            <div className="bg-slate-50 px-3 py-1.5 rounded-t-lg">
              <p className="text-sm font-semibold text-slate-700">A verified conduct note takes off</p>
            </div>
            <div className="divide-y divide-slate-50">
              {[['minor', 'Minor'], ['major', 'Major'], ['serious', 'Serious']].map(([k, label]) => (
                <div key={k} className="flex items-center justify-between gap-3 px-3 py-2">
                  <p className="text-sm text-slate-800">{label}</p>
                  <div className="flex items-center gap-1">
                    <Input type="number" min="0" max="100" step="1" className="w-20 h-8" value={deductions[k] ?? ''}
                      onChange={(e) => setDeductions((s) => ({ ...s, [k]: e.target.value }))} />
                    <span className="text-xs text-slate-500">% of that part</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-lg border border-slate-100">
            <div className="bg-slate-50 px-3 py-1.5 rounded-t-lg">
              <p className="text-sm font-semibold text-slate-700">Incentives HR can approve alone</p>
            </div>
            <div className="px-3 py-2 space-y-1">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-slate-800">Up to, per person per month</p>
                <div className="flex items-center gap-1">
                  <span className="text-xs text-slate-500">₹</span>
                  <Input type="number" min="0" step="1" className="w-28 h-8" placeholder="no limit" value={cap}
                    onChange={(e) => setCap(e.target.value)} />
                </div>
              </div>
              <p className="text-[11px] text-slate-400">Everything approved for that person with that month's payroll counts. Above it, the incentive waits for you (Employee Performance → Incentives). Empty = no limit. Your own incentives have no cap.</p>
              {!capOk && <p className="text-[11px] text-red-600">Whole rupees, 0 or more, or empty.</p>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
          <p className={`text-sm font-semibold ${total === 100 ? 'text-emerald-700' : 'text-red-600'}`}>Total {total} of 100</p>
          <label className="flex items-center gap-2 text-sm">
            Applies from
            <input type="month" value={from} min={view?.month} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 text-sm" />
          </label>
          <Button onClick={save} disabled={busy || total !== 100 || !allWhole || !capOk || !from}><Save className="w-4 h-4 mr-1.5" />{busy ? 'Saving...' : 'Save'}</Button>
          <Button variant="outline" onClick={() => { if (view) { setPoints({ ...view.defaults.points }); setDeductions({ ...view.defaults.deductions }); setCap(''); } }}>Client's defaults</Button>
          {total !== 100 && <span className="text-xs text-red-600">Whole numbers that add up to 100.</span>}
        </div>
        <p className="text-xs text-slate-500">A change can't apply to a month that has passed. Setting a part to 0 leaves it out. Grades (A+ 90+, A 80+, B 70+, C 60+, D 50+, E below 50), the minimums and the grace time (Attendance Policy) aren't set here.</p>
        {msg && <p className="text-sm text-emerald-700">{msg}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      <div className="bg-white rounded-xl shadow-sm p-4 space-y-2">
        <p className="font-semibold text-slate-800">Change history</p>
        {versions.length === 0 ? <p className="text-xs text-slate-400">No changes yet: the client's defaults are in force.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 uppercase">
                  <th className="text-left px-2 py-2">Saved</th>
                  <th className="text-left px-2 py-2">By</th>
                  <th className="text-left px-2 py-2">Applies from</th>
                  {PARAMS.map((p) => <th key={p.key} className="text-right px-1 py-2 whitespace-nowrap" title={p.label}>{SHORT[p.key] || p.label}</th>)}
                  <th className="text-right px-2 py-2">Notes −%</th>
                  <th className="text-right px-2 py-2 whitespace-nowrap" title="Incentives HR can approve alone, per person per month">Cap</th>
                </tr>
              </thead>
              <tbody>
                {versions.map((v) => (
                  <tr key={v._id} className="border-b border-slate-50">
                    <td className="px-2 py-1.5 whitespace-nowrap">{dateText(v.createdAt)}</td>
                    <td className="px-2 py-1.5">{v.savedByName}</td>
                    <td className="px-2 py-1.5">{monthName(v.effectiveFrom)}</td>
                    {PARAMS.map((p) => <td key={p.key} className="px-1 py-1.5 text-right">{v.points?.[p.key]}</td>)}
                    <td className="px-2 py-1.5 text-right whitespace-nowrap">{v.deductions?.minor}/{v.deductions?.major}/{v.deductions?.serious}</td>
                    <td className="px-2 py-1.5 text-right whitespace-nowrap">{v.incentiveCap == null ? <span className="text-slate-400">no limit</span> : `₹${Number(v.incentiveCap).toLocaleString('en-IN')}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-end gap-2 text-xs">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((x) => x - 1)}>Previous</Button>
            <span>Page {page} of {pages}</span>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((x) => x + 1)}>Next</Button>
          </div>
        )}
      </div>
    </div>
  );
}

function nextMonth(m) {
  if (!/^\d{4}-\d{2}$/.test(m || '')) return '';
  const [y, mo] = m.split('-').map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
}
