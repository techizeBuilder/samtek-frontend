// Standard Hours (feature 19, client 20 Nov 2026): the Company Admin approves each step's
// standard — R&D's figures, history's proposals — and decides on steps Production flagged.
// Server: /api/standard-hours. Design: server/docs/client-features-2026-11/19-standard-hours-logic.md
import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Timer, Check, X, Search, History, Flag, FlaskConical, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import StandardExplain from '@/components/standards/StandardExplain';

const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const fmtDT = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }) : '');
const h = (x) => (x == null ? '–' : `${Math.round(x * 100) / 100} h`);
const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;
const KIND_LABEL = { Machine: 'Machine', ChildPart: 'Child Part', SubChildPart: 'Sub Child Part' };

function Std({ s }) {
  if (!s) return <span className="text-slate-400">None yet</span>;
  return (
    <span>
      <b className="text-slate-800">{h(s.hoursPerPiece)}</b> per piece with {people(s.crew)}
      {s.setupHours ? <> · setup {h(s.setupHours)}</> : null}
      {s.splitAnswer ? <> · more people help: {s.splitAnswer}</> : null}
    </span>
  );
}
function Examples({ list }) {
  if (!list?.length) return null;
  return <span className="text-[11px] text-slate-400">1 piece: {list.map((e) => `${people(e.people)} ${h(e.hours)}`).join(' · ')}</span>;
}

export default function StandardHours() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [rejectAsk, setRejectAsk] = useState(null); // the item being rejected
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [versionsOf, setVersionsOf] = useState(null);
  // Two tabs (28 Nov 2026, the user): a flag is a one-job exception for the score, not a change to the
  // standard, so it isn't listed among R&D's figures. ?tab=flags opens the flags (the flag bell links there).
  const [tab, setTab] = useState(() => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('tab') === 'flags' ? 'flags' : 'standards'));

  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  const waiting = useQuery({ queryKey: ['standard-hours-waiting'], queryFn: () => apiRequest('GET', '/api/standard-hours/waiting') });
  const approved = useQuery({
    queryKey: ['standard-hours-approved', q, page],
    queryFn: () => apiRequest('GET', `/api/standard-hours/approved?search=${encodeURIComponent(q)}&page=${page}&limit=25`),
    placeholderData: keepPreviousData,
  });
  const versions = useQuery({
    queryKey: ['standard-hours-versions', versionsOf?.partCode, versionsOf?.stepName],
    queryFn: () => apiRequest('GET', `/api/standard-hours/versions?partCode=${encodeURIComponent(versionsOf.partCode)}&stepName=${encodeURIComponent(versionsOf.stepName)}`),
    enabled: !!versionsOf,
  });

  const keyOf = (it) => (it.kind === 'flag' ? `flag:${it._id}` : `${it.kind}:${it.partCode}:${it.stepName}`);
  const decide = async (it, action, why = '') => {
    setBusy(keyOf(it)); setErr(''); setMsg('');
    try {
      await apiRequest('POST', '/api/standard-hours/decide', { action, kind: it.kind, partCode: it.partCode, stepName: it.stepName, flagId: it._id, note: why });
      setMsg(`${action === 'approve' ? 'Approved' : 'Rejected'}: ${it.partName || it.orderNo} · ${it.stepName}`);
      // 1 Dec 2026: the row stays busy until the waiting list has reloaded without it (a quick
      // second click used to approve the same step twice).
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['standard-hours-waiting'] }),
        qc.invalidateQueries({ queryKey: ['standard-hours-approved'] }),
      ]);
    } catch (e) { setErr(e?.message || 'Could not save the decision'); } finally { setBusy(''); setRejectAsk(null); setNote(''); }
  };
  const actions = (it) => (
    <div className="flex items-center gap-1.5 shrink-0">
      <Button size="sm" className="h-7 bg-emerald-600 hover:bg-emerald-700 text-white" disabled={busy === keyOf(it)} onClick={() => decide(it, 'approve')}><Check className="h-3.5 w-3.5 mr-1" />Approve</Button>
      <Button size="sm" variant="outline" className="h-7 text-red-600 border-red-200 hover:bg-red-50" disabled={busy === keyOf(it)} onClick={() => { setNote(''); setRejectAsk(it); }}><X className="h-3.5 w-3.5 mr-1" />Reject</Button>
    </div>
  );

  const w = waiting.data?.data || { rd: [], history: [], flags: [] };
  const count = w.rd.length + w.history.length;
  const flagCount = w.flags.length;
  const tabBtn = (key, label, n, Icon) => (
    <button type="button" onClick={() => setTab(key)}
      className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 -mb-px ${tab === key ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
      <Icon className="h-4 w-4" />{label}
      {n > 0 && <span className="text-[11px] font-semibold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full">{n}</span>}
    </button>
  );
  const rows = approved.data?.data?.rows || [];
  const total = approved.data?.data?.total ?? 0;
  const pages = approved.data?.data?.pages ?? 1;

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center"><Timer className="w-5 h-5" /></div>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-800">Standard Hours</h1>
          <p className="text-sm text-slate-500 mt-0.5">The hours each production step should take. R&amp;D proposes them, history suggests better ones, and you approve. Production and the delivery estimate use what you approve.</p>
        </div>
      </div>
      <StandardExplain />
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      {err && <p className="text-sm text-red-600">{err}</p>}

      <div className="flex flex-wrap gap-1 border-b border-slate-200" role="tablist">
        {tabBtn('standards', 'Standards', count, Timer)}
        {tabBtn('flags', 'Flagged jobs', flagCount, Flag)}
      </div>

      {tab === 'flags' && (
        <section className="space-y-3">
          <div className="space-y-0.5">
            <h2 className="text-lg font-semibold text-slate-800">Flagged jobs</h2>
            <p className="text-sm text-slate-500">Production says one particular job needs different hours (for example warped sheets). Approving makes the asked hours count for <b>that job's score only</b>; rejecting keeps the standard. It never changes the standard, and an approved job is left out of the history that suggests new standards.</p>
          </div>
          {waiting.isLoading ? <p className="text-sm text-slate-400">Loading…</p> : flagCount === 0 ? <p className="text-sm text-slate-500">No flagged jobs waiting.</p> : (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {w.flags.map((it) => (
                <div key={keyOf(it)} className="px-4 py-3 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5 text-sm">
                    <p className="font-medium text-slate-900">{it.orderNo}{it.unit > 1 ? ` · unit ${it.unit}` : ''} · {it.stepName} <span className="text-xs text-slate-400">{it.partName}</span></p>
                    <p className="text-slate-600">Standard {h(it.standardHours)}; <b className="text-slate-800">asks {h(it.requestedHours)}</b>: “{it.reason}”</p>
                    <p className="text-xs text-slate-500">{it.flaggedByName} · {fmtDT(it.flaggedAt)}. Its score waits for you; the work doesn't.</p>
                  </div>
                  {actions(it)}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'standards' && <>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-800">Waiting for you {count > 0 && <span className="ml-1 text-xs font-semibold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">{count}</span>}</h2>
        {waiting.isLoading ? <p className="text-sm text-slate-400">Loading…</p> : count === 0 ? <p className="text-sm text-slate-500">Nothing waiting.</p> : null}

        {w.rd.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <p className="px-4 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5"><FlaskConical className="h-3.5 w-3.5" />R&amp;D's figures</p>
            {w.rd.map((it) => (
              <div key={keyOf(it)} className="px-4 py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5 text-sm">
                  <p className="font-medium text-slate-900">{it.partName} <span className="text-xs text-slate-400">{it.partCode} · {KIND_LABEL[it.partKind]}</span> · {it.stepName}</p>
                  <p className="text-slate-600">New: <Std s={it.proposed} />{!it.proposed.crewGiven && <span className="text-amber-700"> (people count not given: 1 assumed)</span>}</p>
                  <Examples list={it.proposed.examples} />
                  <p className="text-xs text-slate-500">Now: <Std s={it.current} />{it.current && <> · approved {fmtDay(it.current.decidedAt)}</>}{it.editedAt && <> · changed {fmtDT(it.editedAt)}</>}</p>
                </div>
                {actions(it)}
              </div>
            ))}
          </div>
        )}

        {w.history.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <p className="px-4 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5"><History className="h-3.5 w-3.5" />History says</p>
            {w.history.map((it) => (
              <div key={keyOf(it)} className="px-4 py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5 text-sm">
                  <p className="font-medium text-slate-900">{it.partName} <span className="text-xs text-slate-400">{it.partCode}</span> · {it.stepName}</p>
                  <p className="text-slate-600">Standard {h(it.current?.hoursPerPiece)} per piece with {people(it.current?.crew || 1)}; <b className="text-slate-800">history says {h(it.proposed.hoursPerPiece)}</b> ({it.proposed.runs} runs, blended with the standard)</p>
                  <Examples list={it.proposed.examples} />
                  <p className="text-xs text-slate-500">Latest run {fmtDay(it.proposed.lastRunAt)}</p>
                </div>
                {actions(it)}
              </div>
            ))}
          </div>
        )}

      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-800">Approved standards</h2>
          <div className="relative w-full max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search part or step" className="pl-8 h-9" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-2.5 text-left">Part</th>
                  <th className="px-4 py-2.5 text-left">Step</th>
                  <th className="px-4 py-2.5 text-left">Standard</th>
                  <th className="px-4 py-2.5 text-left">From</th>
                  <th className="px-4 py-2.5 text-left">Approved</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {approved.isLoading ? <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>
                  : rows.length === 0 ? <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">{q ? 'Nothing matches.' : 'No standards approved yet.'}</td></tr>
                  : rows.map((r) => (
                    <tr key={`${r.partCode}|${r.stepName}`} className="border-t border-slate-100 align-top">
                      <td className="px-4 py-2.5"><div className="font-medium text-slate-900">{r.partName}</div><div className="text-[11px] text-slate-400">{r.partCode} · {KIND_LABEL[r.partKind]}</div></td>
                      <td className="px-4 py-2.5 text-slate-700">{r.stepName}</td>
                      <td className="px-4 py-2.5 text-slate-600"><Std s={r} /><div><Examples list={r.examples} /></div></td>
                      <td className="px-4 py-2.5 text-slate-600">{r.source === 'History' ? `History (${r.basedOnRuns} runs)` : 'R&D'}</td>
                      <td className="px-4 py-2.5 text-slate-600">{fmtDay(r.decidedAt)}<div className="text-[11px] text-slate-400">{r.decidedByName}</div></td>
                      <td className="px-4 py-2.5 text-right"><button type="button" onClick={() => setVersionsOf(r)} className="text-xs text-blue-600 hover:underline">{r.versions} version{r.versions === 1 ? '' : 's'}</button></td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {total > 0 && (
            <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Page {page} of {pages} · {total} standard{total === 1 ? '' : 's'}</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 disabled:opacity-40"><ChevronLeft className="w-3.5 h-3.5" />Prev</button>
                <button type="button" disabled={page >= pages} onClick={() => setPage((p) => Math.min(pages, p + 1))} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 disabled:opacity-40">Next<ChevronRight className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          )}
        </div>
      </section>
      </>}

      {rejectAsk && (
        <Dialog open onOpenChange={(o) => !o && setRejectAsk(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle>Reject: {rejectAsk.partName || rejectAsk.orderNo} · {rejectAsk.stepName}</DialogTitle></DialogHeader>
            <label className="text-sm text-slate-600 space-y-1 block">
              <span>Why? (optional; {rejectAsk.kind === 'flag' ? 'Production sees it' : 'R&D sees it'})</span>
              <Input id="standard-reject-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={rejectAsk.kind === 'flag' ? 'e.g. the standard already covers this' : 'e.g. too high for this step'} />
            </label>
            <p className="text-xs text-slate-500">{rejectAsk.kind === 'flag' ? 'The standard counts for this step\'s score.' : 'The standard in force stays as it is.'}</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRejectAsk(null)}>Cancel</Button>
              <Button className="bg-red-600 hover:bg-red-700 text-white" disabled={busy === keyOf(rejectAsk)} onClick={() => decide(rejectAsk, 'reject', note)}>Reject</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {versionsOf && (
        <Dialog open onOpenChange={(o) => !o && setVersionsOf(null)}>
          <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{versionsOf.partName} · {versionsOf.stepName}: every decision</DialogTitle></DialogHeader>
            {versions.isLoading ? <p className="text-sm text-slate-400">Loading…</p> : (
              <ol className="divide-y divide-slate-100 border-y border-slate-100">
                {(versions.data?.data || []).map((v) => (
                  <li key={v._id} className="py-2 text-sm space-y-0.5">
                    <p><span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${v.status === 'Approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{v.status}</span> <span className="text-slate-500">{fmtDay(v.decidedAt)} · {v.decidedByName} · {v.source === 'History' ? `history (${v.basedOnRuns} runs)` : 'R&D'}</span></p>
                    <p className="text-slate-700"><Std s={v} /></p>
                    {v.note && <p className="text-xs text-slate-500">“{v.note}”</p>}
                  </li>
                ))}
              </ol>
            )}
            <DialogFooter><Button variant="outline" onClick={() => setVersionsOf(null)}>Close</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
