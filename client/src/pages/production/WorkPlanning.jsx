// Work Planning — the daily planning board (feature 11, 2026-11-14). Rewritten:
// the old page listed orders by urgency and week and planned nothing.
// Rules: server/docs/client-features-2026-11/11-work-planning-board-logic.md
// Server: GET /api/production-mfg/planning/board (services/planning/boardService.js).
// "Can start" there is Start's own checks, so this board and the Start button
// never disagree. Planning itself happens on Process Execution (the crew panel).
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CalendarDays, Play, ClipboardList, CheckCircle, AlertTriangle, Clock, Users, Search, Printer, ArrowRight, Hourglass } from 'lucide-react';

const IST = 5.5 * 3600 * 1000;
const indiaToday = () => new Date(Date.now() + IST).toISOString().slice(0, 10);
const isPastDue = (d) => !!d && String(d).slice(0, 10) < indiaToday();
const time = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '');
const dayText = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '');
const h = (v) => (v == null ? '–' : `${Math.round(v * 10) / 10} h`);
const KINDS = [['', 'All kinds'], ['Machine', 'Machine'], ['ChildPart', 'Child Part'], ['SubChildPart', 'Sub Child Part']];
const BAND_TONE = { Early: 'bg-emerald-50 text-emerald-700 border-emerald-200', 'On time': 'bg-blue-50 text-blue-700 border-blue-200', Late: 'bg-red-50 text-red-700 border-red-200' };
const CHIP = 'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap';
// Ready / Waiting rows: fixed columns (order · step · due · button), so the steps line up.
const LIST_ROW = 'grid grid-cols-1 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_11rem_7rem] items-center gap-x-4 gap-y-1 px-4 py-2.5';

// Where a row lives on Process Execution (the deep link the Today tab uses).
const peLink = (r) => `/production/process-execution?order=${r.order}&unit=${r.unit}`;

function OrderCell({ r }) {
  return (
    <div className="min-w-0">
      <div className="font-mono text-xs font-bold text-blue-700 whitespace-nowrap">{r.orderNo}{r.units > 1 ? <span className="font-normal text-slate-400"> · unit {r.unit}</span> : null}</div>
      <div className="text-xs text-slate-700 truncate">{r.partName} <span className="text-slate-400 font-mono">{r.partCode}</span></div>
      {r.priority === 'Urgent' && <span className={`${CHIP} bg-red-50 text-red-700 border-red-200 mt-0.5`}>Urgent</span>}
    </div>
  );
}

function CrewChips({ crew }) {
  if (!crew?.length) return <span className="text-xs text-slate-400">Nobody yet</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {crew.map((c) => (
        <span key={String(c.person)} className={`${CHIP} ${c.covering ? 'bg-violet-50 text-violet-700 border-violet-200' : c.borrowed ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-slate-50 text-slate-700 border-slate-200'}`}
          title={c.covering ? `Covering for ${c.covering.name}${c.covering.team ? ` (${c.covering.team})` : ''}` : c.borrowed ? `From ${c.team?.name || 'another team'}` : c.team?.name || ''}>
          {c.name}{c.covering ? ' · cover' : c.borrowed ? ' · borrowed' : ''}
        </span>
      ))}
    </div>
  );
}

function Due({ d }) {
  if (!d) return null;
  const late = isPastDue(d);
  return <span className={`text-[11px] whitespace-nowrap ${late ? 'text-red-600 font-semibold' : 'text-slate-500'}`}>Due {d}{late ? ' · overdue' : ''}</span>;
}

function Section({ icon: Icon, tone, title, hint, count, children }) {
  return (
    <Card className="border-none shadow-sm">
      <CardHeader className="border-b border-slate-50 pb-3">
        <CardTitle className="text-base font-semibold text-slate-800 flex items-center gap-2 flex-wrap">
          <Icon className={`h-5 w-5 ${tone}`} /> {title}
          <span className="text-xs font-semibold text-slate-500 bg-slate-100 rounded-full px-2 py-0.5">{count}</span>
          {hint && <span className="text-xs font-normal text-slate-400">{hint}</span>}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">{children}</CardContent>
    </Card>
  );
}

const Empty = ({ text }) => <p className="px-5 py-5 text-center text-xs text-slate-400">{text}</p>;
const TH = 'text-left px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap';
const TD = 'px-4 py-3 align-top';

export default function WorkPlanning() {
  const [, setLocation] = useLocation();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [team, setTeam] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 350); return () => clearTimeout(t); }, [search]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['planning-board', q, kind, team],
    queryFn: () => apiRequest('GET', `/api/production-mfg/planning/board?search=${encodeURIComponent(q)}&kind=${kind}&team=${team}`),
    refetchInterval: 60000,
  });
  const people = data?.people;
  const reasons = data?.reasons || {};
  const waitingGroups = useMemo(() => {
    const g = new Map();
    for (const w of data?.waiting || []) { if (!g.has(w.reasonKey)) g.set(w.reasonKey, []); g.get(w.reasonKey).push(w); }
    return [...g];
  }, [data?.waiting]);
  const open = (r) => setLocation(peLink(r));

  // Print (replaces Job Cards): one page per team, from running + planned steps.
  const teamName = useMemo(() => new Map((data?.teams || []).map((t) => [String(t._id), t.name])), [data?.teams]);
  const printPages = useMemo(() => {
    const pages = new Map();
    const add = (r, status) => {
      // The step's own team; else its first crew member who isn't borrowed (a cover
      // counts for the team it covers). A retired team isn't in teamName, so it falls through.
      const home = (r.crew || []).find((c) => !c.borrowed) || r.crew?.[0];
      const t = teamName.get(r.stepTeam) || (home?.covering ? home.covering.team : home?.team?.name);
      const key = t || 'No team';
      if (!pages.has(key)) pages.set(key, []);
      pages.get(key).push({ ...r, status });
    };
    (data?.running || []).forEach((r) => add(r, 'Running'));
    (data?.planned || []).forEach((r) => add(r, 'Planned'));
    return [...pages].sort((a, b) => a[0].localeCompare(b[0]));
  }, [data?.running, data?.planned, teamName]);

  return (
    <div className="p-6 space-y-5 bg-slate-50 min-h-screen">
      <style>{`
        #planning-print { display: none; }
        @media print {
          /* The plan is rendered straight into <body> (a portal), and everything
             else is removed, not just hidden: hidden content still takes space, so
             the printout used to run as long as the whole board, with blank pages. */
          body > *:not(#planning-print) { display: none !important; }
          html, body { height: auto !important; min-height: 0 !important; overflow: visible !important; background: #fff !important; }
          #planning-print { display: block !important; }
          /* Blocks share a page while they fit; one that would be cut moves whole to
             the next page. A list longer than a page splits, with its heading row
             repeated, and a title never sits alone at the bottom of a page. */
          .print-page { break-inside: avoid; page-break-inside: avoid; }
          #planning-print h2 { break-after: avoid; page-break-after: avoid; }
          #planning-print thead { display: table-header-group; }
          #planning-print tr { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><CalendarDays className="h-6 w-6 text-blue-600" /> Work Planning</h1>
          <p className="text-slate-500 text-sm mt-0.5">{data?.date ? `${dayText(data.date)}: ` : ''}who is on what, what can start, what is stuck.</p>
        </div>
        <Button variant="outline" onClick={() => window.print()} disabled={!data}>
          <Printer className="h-4 w-4 mr-1.5" /> Print today's plan
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Order, part, step or person" className="pl-8 h-9 w-64 bg-white" />
        </div>
        <select value={kind} onChange={(e) => setKind(e.target.value)} className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm">
          {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select value={team} onChange={(e) => setTeam(e.target.value)} className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm">
          <option value="">All teams</option>
          {(data?.teams || []).map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
        </select>
        {isLoading && <span className="text-xs text-slate-400">Loading…</span>}
        {error && <span className="text-xs text-red-600">{error.message}</span>}
      </div>

      {/* People today */}
      {people && (
        <Card className="border-none shadow-sm">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Users className="h-4 w-4 text-blue-600" />
              <span className="text-sm font-semibold text-slate-700">People today</span>
              <span className="text-xs text-slate-500 mr-1">{people.counts.total} in Production</span>
              {[
                ['Present', people.counts.present, 'bg-emerald-50 text-emerald-700 border-emerald-200'],
                ['Working', people.counts.working, 'bg-blue-50 text-blue-700 border-blue-200'],
                ['Planned only', people.counts.plannedOnly, 'bg-violet-50 text-violet-700 border-violet-200'],
                ['Free', people.counts.free, 'bg-emerald-50 text-emerald-800 border-emerald-300'],
                ['Absent', people.counts.absent, 'bg-red-50 text-red-700 border-red-200'],
                ['Not punched in', people.counts.notIn, 'bg-slate-50 text-slate-600 border-slate-200'],
              ].map(([l, n, tone]) => <span key={l} className={`${CHIP} ${tone}`}>{l} {n}</span>)}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-500">Free to plan:</span>
              {people.free.length === 0
                ? <span className="text-xs text-slate-400">nobody free and present right now</span>
                : people.free.map((p) => (
                  <span key={String(p.person)} className={`${CHIP} bg-white text-slate-700 border-slate-200`}
                    title={`${p.team?.name || 'No team'}${p.skills?.length ? ` · skills: ${p.skills.join(', ')}` : ''}`}>
                    {p.name}{p.team ? <span className="font-normal text-slate-400 ml-1">{p.team.name}</span> : null}
                  </span>
                ))}
            </div>
          </CardContent>
        </Card>
      )}

      {data && (<>
        {/* A. Running */}
        <Section icon={Play} tone="text-blue-500" title="Running now" count={data.running.length}>
          {data.running.length === 0 ? <Empty text="Nothing is running right now." /> : (
            <div className="overflow-x-auto thin-scrollbar"><table className="w-full text-sm">
              <thead><tr className="bg-slate-50 border-b border-slate-100"><th className={TH}>Order</th><th className={TH}>Step</th><th className={TH}>Crew</th><th className={TH}>Time</th><th className={TH} /></tr></thead>
              <tbody>{data.running.map((r) => {
                const pct = r.plannedHours > 0 ? Math.min(100, Math.round(((r.took || 0) / r.plannedHours) * 100)) : 0;
                return (
                  <tr key={`${r.order}-${r.unit}-${r.stepIndex}`} className="border-b border-slate-50">
                    <td className={TD}><OrderCell r={r} /></td>
                    <td className={`${TD} font-semibold text-slate-800`}>{r.stepName}</td>
                    <td className={TD}><CrewChips crew={r.crew} /></td>
                    <td className={`${TD} text-xs whitespace-nowrap`}>
                      <div className="text-slate-500">since {time(r.since)}</div>
                      <div className={r.overPlan ? 'text-red-600 font-semibold' : 'text-slate-700'}>{h(r.took)} of {r.plannedHours ? h(r.plannedHours) : 'no plan'}{r.plannedSource === 'standard' ? ' standard' : ''}{r.overPlan ? ' · over plan' : ''}{r.flag === 'Pending' ? ' · flagged' : ''}</div>
                      {r.plannedHours > 0 && <div className="w-24 h-1.5 bg-slate-200 rounded-full overflow-hidden mt-1"><div className={`h-full rounded-full ${r.overPlan ? 'bg-red-500' : 'bg-blue-500'}`} style={{ width: `${pct}%` }} /></div>}
                    </td>
                    <td className={`${TD} text-right`}><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => open(r)}>Open</Button></td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
        </Section>

        {/* B. Planned */}
        <Section icon={ClipboardList} tone="text-violet-500" title="Planned, not started" count={data.planned.length}>
          {data.planned.length === 0 ? <Empty text="Nobody is planned on a step that hasn't started." /> : (
            <div className="overflow-x-auto thin-scrollbar"><table className="w-full text-sm">
              <thead><tr className="bg-slate-50 border-b border-slate-100"><th className={TH}>Order</th><th className={TH}>Step</th><th className={TH}>Planned crew</th><th className={TH}>Can it start?</th><th className={TH} /></tr></thead>
              <tbody>{data.planned.map((r) => (
                <tr key={`${r.order}-${r.unit}-${r.stepIndex}`} className="border-b border-slate-50">
                  <td className={TD}><OrderCell r={r} /><Due d={r.deliveryDate} /></td>
                  <td className={`${TD} font-semibold text-slate-800`}>{r.stepName}<div className="text-[11px] font-normal text-slate-500">{r.plannedHours ? (r.plannedSource === 'standard' ? `standard ${h(r.plannedHours)} for this crew` : `planned ${h(r.plannedHours)} (typed, not scored)`) : <span className="text-amber-700">no standard: type planned hours</span>}</div></td>
                  <td className={TD}><CrewChips crew={r.crew} /></td>
                  <td className={`${TD} text-xs`}>
                    {r.block
                      ? <span className="text-amber-700 flex items-start gap-1"><AlertTriangle className="h-3.5 w-3.5 mt-px flex-shrink-0" />{r.block.reason}</span>
                      : r.needsPlannedHours
                        ? <span className="text-amber-700">Type the planned hours, then it can start</span>
                        : <span className={`${CHIP} bg-emerald-50 text-emerald-700 border-emerald-200`}><CheckCircle className="h-3 w-3 mr-1" />Can start</span>}
                  </td>
                  <td className={`${TD} text-right`}><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => open(r)}>Open</Button></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </Section>

        {/* C. Ready */}
        <Section icon={ArrowRight} tone="text-emerald-600" title="Ready, nobody planned" hint="can start now: put people on it" count={data.ready.length}>
          {data.ready.length === 0 ? <Empty text="No step is ready and waiting for people." /> : (
            <div className="divide-y divide-slate-50">{data.ready.map((r) => (
              <div key={`${r.order}-${r.unit}-${r.stepIndex}`} className={LIST_ROW}>
                <OrderCell r={r} />
                <div className="font-semibold text-sm text-slate-800">{r.stepName}</div>
                <div><Due d={r.deliveryDate} /></div>
                <div className="sm:text-right"><Button size="sm" className="h-7 text-xs" onClick={() => open(r)}>Plan people</Button></div>
              </div>
            ))}</div>
          )}
        </Section>

        {/* D. Waiting */}
        <Section icon={Hourglass} tone="text-amber-600" title="Waiting" hint="the next step can't move yet" count={data.waiting.length}>
          {data.waiting.length === 0 ? <Empty text="Nothing is stuck." /> : (
            <div className="divide-y divide-slate-100">{waitingGroups.map(([key, rows]) => (
              <details key={key} open={rows.length <= 8} className="group">
                <summary className="flex items-center gap-2 px-4 py-2.5 cursor-pointer bg-slate-50/60 text-sm font-semibold text-slate-700">
                  {reasons[key] || key}<span className="text-xs font-semibold text-slate-500 bg-white border border-slate-200 rounded-full px-2">{rows.length}</span>
                </summary>
                <div className="divide-y divide-slate-50">{rows.map((r) => (
                  <div key={`${r.order}-${r.unit}-${r.stepIndex}`} className={LIST_ROW}>
                    <OrderCell r={r} />
                    <div className="text-sm text-slate-800 min-w-0"><span className="font-semibold">{r.stepName}</span><div className="text-xs text-slate-500">{r.reason}</div></div>
                    <div><Due d={r.deliveryDate} /></div>
                    <div className="sm:text-right"><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => open(r)}>Open</Button></div>
                  </div>
                ))}</div>
              </details>
            ))}</div>
          )}
        </Section>

        {/* E. Finished today */}
        <Section icon={CheckCircle} tone="text-emerald-600" title="Finished today" count={data.finished.length}>
          {data.finished.length === 0 ? <Empty text="Nothing finished yet today." /> : (
            <div className="overflow-x-auto thin-scrollbar"><table className="w-full text-sm">
              <thead><tr className="bg-slate-50 border-b border-slate-100"><th className={TH}>Order</th><th className={TH}>Step</th><th className={TH}>Crew</th><th className={TH}>Took vs planned</th></tr></thead>
              <tbody>{data.finished.map((r, i) => (
                <tr key={`${r.order}-${r.stepIndex}-${i}`} className="border-b border-slate-50">
                  <td className={TD}><OrderCell r={r} /></td>
                  <td className={`${TD} font-semibold text-slate-800`}>{r.stepName}{r.rework && <span className={`${CHIP} bg-violet-50 text-violet-700 border-violet-200 ml-1`}>redo</span>}<div className="text-[11px] font-normal text-slate-400">at {time(r.completedAt)}</div></td>
                  <td className={TD}><CrewChips crew={r.crew} /></td>
                  <td className={`${TD} text-xs whitespace-nowrap`}>
                    {h(r.took)} of {r.plannedHours ? h(r.plannedHours) : 'no plan'}
                    {r.band && <span className={`${CHIP} ${BAND_TONE[r.band]} ml-1.5`}>{r.band}</span>}
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </Section>
      </>)}

      {/* Print view (replaces Job Cards): a block per team, then Ready. Blocks share a page while they fit (see the @media print block). Hidden on screen. */}
      {data && createPortal(
        <div id="planning-print" className="text-black">
          {printPages.length === 0 && data.ready.length === 0 && <p>Nothing planned or running today.</p>}
          {printPages.map(([teamLabel, rows]) => (
            <div key={teamLabel} className="print-page px-6 py-4">
              <h2 className="text-xl font-bold">{teamLabel}: work plan</h2>
              <p className="text-sm mb-3">{dayText(data.date)}</p>
              <table className="w-full text-sm border-collapse">
                <thead><tr>{['Order', 'Part', 'Unit', 'Step', 'Status', 'Planned', 'People'].map((x) => <th key={x} className="border border-black px-2 py-1 text-left">{x}</th>)}</tr></thead>
                <tbody>{rows.map((r) => (
                  <tr key={`${r.order}-${r.unit}-${r.stepIndex}`}>
                    <td className="border border-black px-2 py-1">{r.orderNo}</td>
                    <td className="border border-black px-2 py-1">{r.partName} ({r.partCode})</td>
                    <td className="border border-black px-2 py-1">{r.unit}</td>
                    <td className="border border-black px-2 py-1 font-semibold">{r.stepName}</td>
                    <td className="border border-black px-2 py-1">{r.status}</td>
                    <td className="border border-black px-2 py-1">{r.plannedHours ? h(r.plannedHours) : ''}</td>
                    <td className="border border-black px-2 py-1">{(r.crew || []).map((c) => `${c.name}${c.covering ? ` (covering for ${c.covering.name})` : c.borrowed ? ' (borrowed)' : ''}`).join(', ')}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ))}
          {data.ready.length > 0 && (
            <div className="print-page px-6 py-4">
              <h2 className="text-xl font-bold">Ready, nobody planned</h2>
              <p className="text-sm mb-3">{dayText(data.date)}</p>
              <table className="w-full text-sm border-collapse">
                <thead><tr>{['Order', 'Part', 'Unit', 'Step', 'Due'].map((x) => <th key={x} className="border border-black px-2 py-1 text-left">{x}</th>)}</tr></thead>
                <tbody>{data.ready.map((r) => (
                  <tr key={`${r.order}-${r.unit}-${r.stepIndex}`}>
                    <td className="border border-black px-2 py-1">{r.orderNo}</td>
                    <td className="border border-black px-2 py-1">{r.partName} ({r.partCode})</td>
                    <td className="border border-black px-2 py-1">{r.unit}</td>
                    <td className="border border-black px-2 py-1 font-semibold">{r.stepName}</td>
                    <td className="border border-black px-2 py-1">{r.deliveryDate || ''}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
