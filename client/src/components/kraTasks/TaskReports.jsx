// Feature 25, slice 4 (23 Nov 2026): Task Management → Reports. Per person for a month or dates,
// from the same rules as the scorecard. Heads: their department; HR and the top admins: everyone.
import React, { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PeriodPicker, defaultPeriod, periodQuery, periodReady, resultPeriod, num } from '@/components/score/ScoreParts';
import KraScoreBox from './KraScoreBox';

const pct = (v) => (v == null ? '–' : `${num(v, 0)}%`);

export default function TaskReports() {
  const [period, setPeriod] = useState(defaultPeriod());
  const [department, setDepartment] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => { setPage(1); }, [department, period]);
  const pq = periodQuery(period);
  const rep = useQuery({
    queryKey: ['kra-task-report', pq, department, q, page],
    queryFn: () => apiRequest('GET', `/api/kra-tasks/report?${pq}&department=${department}&search=${encodeURIComponent(q)}&page=${page}`).then((r) => r?.data),
    placeholderData: keepPreviousData, enabled: periodReady(period),
  });
  const d = rep.data;
  const pages = Math.max(1, Math.ceil((d?.total || 0) / (d?.limit || 20)));
  return (
    <div className="space-y-3 py-1">
      <div className="flex flex-wrap items-center gap-2">
        <PeriodPicker value={period} onChange={setPeriod} />
        {d?.scope === 'all' && (
          <select value={department} onChange={(e) => setDepartment(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 text-sm">
            <option value="">All departments</option>
            {(d.departments || []).map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}
          </select>
        )}
        <div className="relative ml-auto"><Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a person" className="pl-8 h-9 w-56" /></div>
      </div>
      <p className="text-xs text-slate-500">{d ? resultPeriod(d) : ''} · Finished = accepted in the period. On time = first submitted by the due date + grace. First time right counts routine items too; a daily duty waiting for review counts as done, and is judged only once reviewed. Open past due = due and not submitted (or sent back). These are the same rules the scorecard uses.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="bg-slate-50 text-xs text-slate-500 uppercase">
            <th className="text-left px-3 py-2">Person</th><th className="text-right px-2 py-2">Finished</th><th className="text-right px-2 py-2">On time</th><th className="text-right px-2 py-2">First time right</th>
            <th className="text-right px-2 py-2">Rating</th><th className="text-right px-2 py-2">Open past due</th><th className="text-right px-2 py-2">Waiting</th><th className="text-right px-2 py-2">Routine done / missed</th><th className="text-right px-3 py-2">Blocked now</th>
          </tr></thead>
          <tbody>
            {rep.isLoading && <tr><td colSpan={9} className="px-3 py-6 text-center text-xs text-slate-400">Loading…</td></tr>}
            {!rep.isLoading && (d?.people || []).length === 0 && <tr><td colSpan={9} className="px-3 py-6 text-center text-xs text-slate-400">Nobody with a KRA or tasks in this period.</td></tr>}
            {(d?.people || []).map((p) => (
              <tr key={p.person} className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => setOpen(p)}>
                <td className="px-3 py-2"><p className="font-medium text-slate-800">{p.name}</p><p className="text-[11px] text-slate-400">{p.role}{p.department ? ` · ${p.department.name}` : ''}{!p.hasKra ? ' · no KRA' : ''}</p></td>
                <td className="px-2 py-2 text-right tabular-nums">{p.finished}</td>
                <td className="px-2 py-2 text-right tabular-nums">{pct(p.onTimePct)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{pct(p.firstTimeRightPct)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{p.avgRating ?? '–'}</td>
                <td className={`px-2 py-2 text-right tabular-nums ${p.openPastDue ? 'text-red-600 font-semibold' : ''}`}>{p.openPastDue}</td>
                <td className="px-2 py-2 text-right tabular-nums">{p.waiting}</td>
                <td className="px-2 py-2 text-right tabular-nums">{p.routineDone}{p.routineLate ? ` (${p.routineLate} late)` : ''} / <span className={p.routineMissed ? 'text-red-600 font-semibold' : ''}>{p.routineMissed}</span></td>
                <td className="px-3 py-2 text-right tabular-nums">{p.blockedNow}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs">
          <Button size="sm" variant="outline" className="h-7" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
          <span>Page {page} of {pages}</span>
          <Button size="sm" variant="outline" className="h-7" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      )}
      {open && <PersonKra person={open} pq={pq} onClose={() => setOpen(null)} />}
    </div>
  );
}

function PersonKra({ person, pq, onClose }) {
  const q = useQuery({ queryKey: ['kra-task-report-person', person.person, pq], queryFn: () => apiRequest('GET', `/api/kra-tasks/report/person/${person.person}?${pq}`).then((r) => r?.data) });
  const d = q.data;
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{person.name}</DialogTitle></DialogHeader>
        {q.isLoading && <p className="text-sm text-slate-400">Loading…</p>}
        {q.error && <p className="text-sm text-red-600">{q.error.message}</p>}
        {d && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">{resultPeriod(d)}</p>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              {(d.parts || []).map((p) => (
                <div key={p.key} className={`rounded-lg p-2 ${p.measured ? 'bg-slate-50' : 'bg-slate-50/50 text-slate-400'}`}>
                  <p className="text-[11px] text-slate-500">{p.label}</p>
                  <p className="text-sm font-semibold">{p.measured ? `${num(p.points, 2)} / ${p.max}` : 'not measured'}</p>
                </div>
              ))}
            </div>
            {d.kra ? <KraScoreBox kra={d.kra} /> : <p className="text-sm text-slate-500">No KRA: scored from steps alone, as before.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
