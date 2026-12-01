// Stage 5 (2026-11-12): who works a production step, its planned hours, and the
// lunch check when it's completed. Server: services/crew/crewService.js; rules:
// server/docs/client-features-2026-11/02e-assign-and-hours-logic.md
import React, { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Users, X, Search, Clock, UserPlus, AlertTriangle, Flag } from 'lucide-react';
import WhenPicker, { nowWhen, whenToIso, whenProblem } from './WhenPicker';
import StandardExplain from '@/components/standards/StandardExplain';
import StepMediaLine from '@/components/stepMedia/StepMediaLine'; // feature 23

const base = (orderId, stepIndex) => `/api/production-mfg/orders/${orderId}/processes/${stepIndex}`;
const fmtH = (h) => (h == null ? '–' : `${Math.round(h * 10) / 10} h`);
// Standard figures to 2 decimals, as the Company Admin's Standard Hours page shows them (feature 19 browser test,
// 27 Nov: 2.96 h showed as "3 h" here). Worked hours keep fmtH.
const fmtStd = (h) => (h == null ? '–' : `${Math.round(h * 100) / 100} h`);
const todayClass = { present: 'bg-emerald-50 text-emerald-700', absent: 'bg-red-50 text-red-700', 'not-in': 'bg-amber-50 text-amber-700' };
// Feature 9 (2026-11-12): working = on a running step; planned elsewhere = not started.
const whereText = (p, running) => (p.working
  ? `Working on ${p.working.orderNo} · ${p.working.stepName} now${running ? ' (would be moved)' : ' (stays there; planned here)'}`
  : p.plannedElsewhere ? `Free · planned on ${p.plannedElsewhere} other step${p.plannedElsewhere === 1 ? '' : 's'}` : 'Free');
// Feature 18 (client, 20 Nov): full dates and times in India time, e.g. "Thu, 20 Nov, 10:30".
const IST = 'Asia/Kolkata';
export const fmtDT = (d) => (d ? new Date(d).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: IST }) : '');
const fmtClock = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: IST }) : '');
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: IST });
const fmtSpan = (a, b) => {
  const m = Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000));
  const h = Math.floor(m / 60);
  return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
};
const fmtUntil = (from, to) => (dayKey(from) === dayKey(to) ? fmtClock(to) : fmtDT(to));

/** A crew chip's hover: when they were put on and by whom, then since when they work (feature 18). */
const chipTitle = (c, step) => [
  c.assignedAt ? `Put on ${fmtDT(c.assignedAt)}${c.addedByName ? ` by ${c.addedByName}` : ''}` : '',
  step.status === 'Pending' && !step.startedAt
    ? 'planned, starts with the step'
    : `working since ${fmtDT(c.joinedAt)}${c.joinedEnteredAt ? ` (entered ${fmtDT(c.joinedEnteredAt)})` : ''}`,
].filter(Boolean).join(' · ');

/**
 * Feature 18: the step's timeline, oldest first, from what the crew panel already loaded —
 * who was put on (when, by whom), plan changes, the start, people joining and taken off,
 * the finish with each person's hours.
 */
export function stepEvents({ step, crew = [], history = [], planChanges = [], hours, media }) {
  const ev = [];
  // Feature 23: photos / video attached (grouped by who and the minute), and the Company Admin's removals.
  const groups = new Map();
  for (const m of media?.items || []) {
    const add = (key, at, base) => {
      const g = groups.get(key) || { ...base, at, photos: 0, videos: 0 };
      g[m.kind === 'video' ? 'videos' : 'photos'] += 1;
      groups.set(key, g);
    };
    add(`a|${m.uploadedByName}|${String(m.uploadedAt).slice(0, 16)}`, m.uploadedAt, { what: 'attached', by: m.uploadedByName, attempt: m.attempt });
    if (m.deletedAt) add(`r|${m.deletedByName}|${String(m.deletedAt).slice(0, 10)}`, m.deletedAt, { what: 'removed', by: m.deletedByName });
  }
  for (const g of groups.values()) {
    const what = [g.photos && `${g.photos} photo${g.photos === 1 ? '' : 's'}`, g.videos && `${g.videos} video${g.videos === 1 ? '' : 's'}`].filter(Boolean).join(' and ');
    ev.push({ at: g.at, rank: 4.5, text: `${what} ${g.what}${g.by ? ` by ${g.by}` : ''}`, tags: g.what === 'removed' ? ['to save space'] : g.attempt ? [`QC submission ${g.attempt}`] : [] });
  }
  const started = step.startedAt ? new Date(step.startedAt) : null;
  const finishedAt = step.completedAt && ['QC Pending', 'Completed'].includes(step.status) ? new Date(step.completedAt) : null;
  const all = [...crew, ...history];
  const nameOfPerson = new Map(all.map((c) => [String(c.person), c.name]));
  const startedWith = [];
  // Planned = put on before Start was PRESSED (feature 18 browser test, 27 Nov): with a back-dated start,
  // someone planned at 16:15 for a step started "at 14:20" (pressed 16:38) was still planned.
  const startPressed = step.startedEnteredAt ? new Date(step.startedEnteredAt) : started;
  for (const c of all) {
    const planned = !!c.assignedAt && (!startPressed || new Date(c.assignedAt) < startPressed);
    const tags = [
      planned ? 'planned' : '',
      c.covering ? `covering for ${c.covering.name}` : (c.borrowed && c.team ? `from ${c.team.name}` : ''),
      c.rework ? 'redo' : '',
    ].filter(Boolean);
    const by = c.addedByName ? ` by ${c.addedByName}` : '';
    // Added to a running step with an earlier "Working since": one line at that time, not two.
    const lateJoin = !planned && started && c.joinedAt && c.assignedAt && Math.abs(new Date(c.joinedAt) - new Date(c.assignedAt)) > 60000;
    if (c.assignedAt && !lateJoin) ev.push({ at: c.assignedAt, rank: 0, text: `${c.name} put on${by}`, tags });
    if (planned && started) startedWith.push(c.name);
    else if (lateJoin) {
      ev.push({ at: c.joinedAt, rank: 2, text: `${c.name} put on${by}, working since ${fmtClock(c.joinedAt)}`, tags, note: c.joinedEnteredAt ? `entered ${fmtDT(c.joinedEnteredAt)}` : '' });
    }
    // Closed with the step's finish (and nobody took them off): that's the finish line below.
    const closedByFinish = c.leftAt && finishedAt && !c.removedByName && Math.abs(new Date(c.leftAt) - finishedAt) < 60000;
    if (c.leftAt && !closedByFinish) {
      ev.push({
        at: c.leftAt, rank: 3, text: `${c.name} taken off${c.removedByName ? ` by ${c.removedByName}` : ''}`,
        note: `on the step ${fmtClock(c.joinedAt)}–${fmtUntil(c.joinedAt, c.leftAt)}${c.leftEnteredAt ? ` · entered ${fmtDT(c.leftEnteredAt)}` : ''}`,
      });
    }
  }
  for (const p of planChanges) {
    if (p.plannedAt) ev.push({ at: p.plannedAt, rank: 0, text: `${p.name} put on${p.plannedByName ? ` by ${p.plannedByName}` : ''}`, tags: ['planned'] });
    ev.push({ at: p.removedAt, rank: 1, text: `${p.name} removed from the plan${p.removedByName ? ` by ${p.removedByName}` : ''}`, tags: ['before the start'] });
  }
  if (started) {
    ev.push({
      at: started, rank: 1.5, kind: 'start', text: 'Step started',
      note: [startedWith.length ? `${startedWith.join(', ')} start working` : '', step.startedEnteredAt ? `entered ${fmtDT(step.startedEnteredAt)}${step.startedEnteredBy ? ` by ${step.startedEnteredBy}` : ''}` : ''].filter(Boolean).join(' · '),
    });
  }
  if (finishedAt) {
    const per = (hours?.perPerson || []).filter((x) => x.hours > 0).map((x) => `${nameOfPerson.get(String(x.person)) || 'Someone'} ${fmtH(x.hours)}`);
    ev.push({
      at: finishedAt, rank: 4, kind: 'finish', text: `Step finished${started ? ` (${fmtSpan(started, finishedAt)} after the start)` : ''}`,
      note: [per.length ? per.join(' · ') : '', step.completedEnteredAt ? `entered ${fmtDT(step.completedEnteredAt)}${step.completedEnteredBy ? ` by ${step.completedEnteredBy}` : ''}` : ''].filter(Boolean).join(' · '),
    });
  }
  return ev.sort((a, b) => (new Date(a.at) - new Date(b.at)) || (a.rank - b.rank));
}

function StepHistoryDialog({ data, unit, onClose }) {
  const events = stepEvents(data);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>History: {data.step.name}{unit > 1 ? ` · unit ${unit}` : ''}</DialogTitle></DialogHeader>
        {events.length === 0 ? <p className="text-sm text-slate-500">Nobody has been put on this step yet.</p> : (
          <ol className="divide-y divide-slate-100 border-y border-slate-100">
            {events.map((e, i) => (
              <li key={i} className="grid grid-cols-[132px_1fr] gap-3 py-2 text-sm">
                <span className="text-xs text-slate-500 tabular-nums pt-0.5">{fmtDT(e.at)}</span>
                <span className="min-w-0">
                  <span className={e.kind ? 'font-semibold text-slate-800' : 'text-slate-800'}>{e.text}</span>
                  {(e.tags || []).map((t) => <span key={t} className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 whitespace-nowrap">{t}</span>)}
                  {e.note && <span className="block text-xs text-slate-500">{e.note}</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
        <p className="text-[11px] text-slate-400">Plan changes are kept from 21 Nov 2026. After a QC redo the step keeps its latest finish; people on the redo are marked "redo".</p>
        <DialogFooter><Button variant="outline" onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// "Usually 2.9 h with 2 people (2 runs)" / "About 1.7 h with 3 people, estimated" / nothing yet.
export function averageText(avg) {
  if (!avg || avg.basis === 'none' || avg.hours == null) return 'No finished runs of this step yet';
  const who = `${avg.people} ${avg.people === 1 ? 'person' : 'people'}`;
  return avg.basis === 'runs'
    ? `Usually ${fmtH(avg.hours)} with ${who} (${avg.runCount} ${avg.runCount === 1 ? 'run' : 'runs'})`
    : `About ${fmtH(avg.hours)} with ${who}, estimated: no runs with ${who} yet`;
}

const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: IST }) : '');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * Feature 19 (client, 20 Nov 2026): the step's approved standard — for the crew on it
 * now (it changes as people are planned), what it has earned so far when the crew
 * changed, and the earned figure once finished.
 */
function standardText(std, step, scored) {
  const finished = ['QC Pending', 'Completed'].includes(step.status);
  const pieces = plural(std.pieces, 'piece', 'pieces');
  const approved = std.approvedAt ? ` (approved ${fmtDay(std.approvedAt)})` : '';
  if (finished) {
    const earned = std.earned ?? scored?.planned ?? step.plannedHours;
    return { main: `Standard earned ${fmtStd(earned)} for ${pieces}`, extra: approved };
  }
  const now = `Standard ${fmtStd(std.forCrewNow)} for ${pieces} with ${plural(std.crewNow, 'person', 'people')}`;
  const soFar = step.status === 'In Progress' && std.earned != null && Math.abs(std.earned - std.forCrewNow) >= 0.05
    ? ` · ${fmtStd(std.earned)} for the crew so far` : '';
  return { main: now, extra: `${soFar}${approved}` };
}

/** "Flagged: needs 16 h · waiting for the Company Admin" and the like. */
function FlagLine({ flag }) {
  if (!flag) return null;
  const tone = flag.status === 'Pending' ? 'bg-amber-50 text-amber-800 border-amber-200'
    : flag.status === 'Approved' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-800 border-red-200';
  const text = flag.status === 'Pending'
    ? `Flagged by ${flag.flaggedByName}: needs ${fmtH(flag.requestedHours)} (${flag.reason}). Waiting for the Company Admin: this step's score waits, the work doesn't.`
    : flag.status === 'Approved'
      ? `Flag approved by ${flag.decidedByName}: ${fmtH(flag.requestedHours)} counts for the score.`
      : `Flag rejected by ${flag.decidedByName}: the standard counts.${flag.note ? ` ${flag.note}` : ''}`;
  return <p className={`text-[11px] border rounded px-2 py-1 ${tone}`}><Flag className="inline h-3 w-3 mr-1 -mt-0.5" />{text}</p>;
}

/** Production says this job is unusual: the hours it needs and why (decision D). */
function FlagDialog({ orderId, stepIndex, unit, stepName, standardHours, onClose, onDone }) {
  const [hours, setHours] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const send = async () => {
    setErr(''); setBusy(true);
    try { await apiRequest('POST', `${base(orderId, stepIndex)}/flag?unit=${unit}`, { hours: Number(hours), reason }); onDone(); }
    catch (e) { setErr(e.message); setBusy(false); }
  };
  const h = Number(hours);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Flag {stepName}{unit > 1 ? ` · unit ${unit}` : ''} as unusual</DialogTitle></DialogHeader>
        <div className="space-y-3 py-1 text-sm">
          <p className="text-xs text-slate-500">
            The standard says {fmtStd(standardHours)}. If this job needs more (or less) for a real reason, say how much and why.
            The work goes on as normal; only this step's score waits until the Company Admin decides.
          </p>
          <label className="block text-xs font-medium text-slate-700">Hours this job needs
            <Input value={hours} onChange={(e) => setHours(e.target.value)} inputMode="decimal" placeholder="e.g. 16" className="mt-1 h-8 w-28" />
          </label>
          <label className="block text-xs font-medium text-slate-700">Why is it unusual?
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500}
              className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm" placeholder="e.g. the plates came warped and had to be straightened first" />
          </label>
          {err && <p className="text-xs text-red-600">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={send} disabled={busy || !(h > 0) || reason.trim().length < 3}>Send to Company Admin</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The crew line on a step card: people, planned hours, add / take off. */
export function StepCrewPanel({ orderId, stepIndex, unit, canEdit, teams = [], onChanged }) {
  const qc = useQueryClient();
  const key = ['step-crew', orderId, stepIndex, unit];
  const { data } = useQuery({ queryKey: key, queryFn: () => apiRequest('GET', `${base(orderId, stepIndex)}/crew?unit=${unit}`), enabled: !!orderId });
  const [addOpen, setAddOpen] = useState(false);
  // Feature 7 (2026-11-12): taking someone off — left now, or left at a time.
  const [offAsk, setOffAsk] = useState(null); // a crew row
  const [offWhen, setOffWhen] = useState(nowWhen());
  const [planned, setPlanned] = useState('');
  const [histOpen, setHistOpen] = useState(false); // feature 18
  const [flagOpen, setFlagOpen] = useState(false); // feature 19
  const [howOpen, setHowOpen] = useState(false); // feature 19
  const [err, setErr] = useState('');
  const refresh = () => { qc.invalidateQueries({ queryKey: key }); onChanged?.(); };
  useEffect(() => { setPlanned(data?.step?.plannedHours != null ? String(data.step.plannedHours) : ''); }, [data?.step?.plannedHours]);

  if (!data) return <div className="mt-2 text-xs text-slate-400">Loading crew…</div>;
  const { step, crew, hours, averages, standard: std, flag, scored } = data;
  const open = step.open && canEdit;
  const avgNow = averages?.[Math.max(0, (crew.length || 1) - 1)];

  const savePlanned = async () => {
    setErr('');
    if (String(step.plannedHours ?? '') === planned.trim()) return;
    try { await apiRequest('PUT', `${base(orderId, stepIndex)}/planned-hours?unit=${unit}`, { hours: Number(planned) }); refresh(); }
    catch (e) { setErr(e.message); }
  };
  const takeOff = async (personId, leftAt = null) => {
    setErr('');
    try { await apiRequest('DELETE', `${base(orderId, stepIndex)}/crew/${personId}?unit=${unit}${leftAt ? `&leftAt=${encodeURIComponent(leftAt)}` : ''}`); refresh(); }
    catch (e) { setErr(e.message); }
  };

  const finished = ['QC Pending', 'Completed'].includes(step.status);
  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex items-center gap-1.5 flex-wrap">
        <Users className="h-3.5 w-3.5 text-blue-500" />
        {crew.length > 0 && step.status === 'Pending' && <span className="text-xs font-medium text-slate-500" title="Put on ahead of time. Their hours start when the step starts.">Planned:</span>}
        {crew.length === 0 ? (
          <span className="text-xs text-slate-400">{finished ? 'Finished' : 'No one on this step'}</span>
        ) : crew.map((c) => (
          <span key={c._id} title={chipTitle(c, step)} className="inline-flex items-center gap-1 text-xs bg-white border border-slate-200 px-2 py-0.5 rounded-full">
            <span className="font-medium text-slate-800">{c.name}</span>
            {c.covering
              ? <span className="text-[10px] text-purple-600">covering for {c.covering.name}{c.covering.team ? ` (${c.covering.team})` : ''}</span>
              : c.borrowed && c.team && <span className="text-[10px] text-purple-600">from {c.team.name}</span>}
            {c.today?.state !== 'present' && <span className={`text-[10px] px-1 rounded ${todayClass[c.today?.state] || ''}`}>{c.today?.label}</span>}
            {open && <button type="button" title={step.status === 'Pending' ? 'Remove from the plan' : 'Take off this step'} onClick={() => { if (step.status === 'Pending') { takeOff(c.person); return; } /* feature 9: only planned, nothing worked */ setOffWhen(nowWhen()); setOffAsk(c); }} className="text-slate-400 hover:text-red-600"><X className="h-3 w-3" /></button>}
          </span>
        ))}
        {open && (
          <Button size="sm" variant="ghost" className="h-6 text-xs text-blue-600 px-2" onClick={() => setAddOpen(true)}>
            <UserPlus className="h-3.5 w-3.5 mr-1" /> Add people
          </Button>
        )}
      </div>

      {step.type === 'In-House' && (
        <div className="flex items-center gap-2 flex-wrap text-xs text-slate-600">
          <Clock className="h-3.5 w-3.5 text-slate-400" />
          {/* Feature 19: an approved standard is worked out, not typed. Without one: typed hours, not scored. */}
          {std ? (() => {
            const t = standardText(std, step, scored);
            return (
              <span>
                <b>{t.main}</b>{t.extra}
                <button type="button" onClick={() => setHowOpen(true)} className="ml-1 text-blue-600 hover:underline">How?</button>
              </span>
            );
          })() : open && step.status === 'Pending' ? (
            <>
              <label className="flex items-center gap-1">
                Planned hours
                <Input value={planned} onChange={(e) => setPlanned(e.target.value)} onBlur={savePlanned} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                  inputMode="decimal" placeholder="Type" className="h-6 w-16 text-xs px-1.5" />
              </label>
              <span className="text-amber-700">No approved standard yet: typed hours, this step isn't scored</span>
            </>
          ) : (
            <span>
              Planned: <b>{step.plannedHours != null ? fmtH(step.plannedHours) : '–'}</b>
              {step.plannedSource === 'typed' && <span className="text-amber-700"> (typed, no standard: not scored)</span>}
            </span>
          )}
          {!finished && <span className="text-slate-400">· {averageText(avgNow)}</span>}
          {std && canEdit && flag?.status !== 'Pending' && (
            <Button size="sm" variant="ghost" className="h-6 text-xs text-amber-700 px-2" onClick={() => setFlagOpen(true)} title="This job is unusual: ask the Company Admin to count other hours for its score">
              <Flag className="h-3.5 w-3.5 mr-1" /> Flag
            </Button>
          )}
          {(finished || step.status === 'In Progress') && hours?.personHours > 0 && (
            <span>
              · {finished ? 'Actual' : 'So far'}: <b>{fmtH(hours.personHours)}</b> person-hours
              {finished && (scored?.planned ?? std?.earned ?? step.plannedHours) != null && hours.crewSize > 0 && (() => {
                const took = hours.workingHours;
                // While a flag waits (not scored yet) compare with the earned standard, not the start-time
                // planned hours (feature 19 browser test, 28 Nov: it showed 1.7 h under instead of 1.3 h).
                const diff = Math.round((took - (scored?.planned ?? std?.earned ?? step.plannedHours)) * 10) / 10;
                return <span className={diff > 0 ? 'text-red-600' : 'text-emerald-600'}> · took {fmtH(took)}, {diff > 0 ? `${diff} h over plan` : diff < 0 ? `${-diff} h under plan` : 'on plan'}</span>;
              })()}
            </span>
          )}
        </div>
      )}
      {/* Feature 18 (client, 20 Nov): the start and finish always, with the date; History for the timeline. */}
      {(step.startedAt || crew.length > 0 || (data.history || []).length > 0 || (data.planChanges || []).length > 0) && (
        <p className="text-[11px] text-slate-500 flex flex-wrap items-baseline gap-x-1">
          {step.startedAt ? (
            <span>
              Started <b className="font-semibold text-slate-700">{fmtDT(step.startedAt)}</b>
              {step.startedEnteredAt && <> (entered {fmtDT(step.startedEnteredAt)}{step.startedEnteredBy ? ` by ${step.startedEnteredBy}` : ''})</>}
            </span>
          ) : <span>Not started yet</span>}
          {finished && step.startedAt && step.completedAt && (
            <span>
              · Finished <b className="font-semibold text-slate-700">{fmtUntil(step.startedAt, step.completedAt)}</b> ({fmtSpan(step.startedAt, step.completedAt)})
              {step.completedEnteredAt && <> (entered {fmtDT(step.completedEnteredAt)}{step.completedEnteredBy ? ` by ${step.completedEnteredBy}` : ''})</>}
            </span>
          )}
          <button type="button" onClick={() => setHistOpen(true)} className="ml-1 text-blue-600 hover:underline">History</button>
        </p>
      )}
      <FlagLine flag={flag} />
      {step.type === 'In-House' && <StepMediaLine orderId={orderId} stepIndex={stepIndex} unit={unit} stepName={step.name} media={data.media} canEdit={canEdit} />}
      {histOpen && <StepHistoryDialog data={data} unit={unit} onClose={() => setHistOpen(false)} />}
      {flagOpen && (
        <FlagDialog orderId={orderId} stepIndex={stepIndex} unit={unit} stepName={step.name}
          standardHours={std?.earned ?? std?.forCrewNow} onClose={() => setFlagOpen(false)} onDone={() => { setFlagOpen(false); refresh(); }} />
      )}
      {howOpen && (
        <Dialog open onOpenChange={(o) => !o && setHowOpen(false)}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Standard hours: {step.name}</DialogTitle></DialogHeader>
            {std && (
              <div className="text-xs text-slate-600 space-y-1">
                <p>For {plural(std.pieces, 'piece', 'pieces')}: {(std.perPeople || []).map((x) => `${fmtStd(x.hours)} with ${x.people}`).join(' · ')}</p>
                {std.setup > 0 && <p>Includes {fmtStd(std.setup)} setup, once per job.</p>}
              </div>
            )}
            <StandardExplain defaultOpen />
            <DialogFooter><Button variant="outline" onClick={() => setHowOpen(false)}>Close</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {err && <p className="text-xs text-red-600">{err}</p>}

      {addOpen && (
        <AddCrewDialog orderId={orderId} stepIndex={stepIndex} unit={unit} stepName={step.name} teams={teams}
          running={step.status === 'In Progress'} roundStart={step.roundStart}
          averages={averages} onClose={() => setAddOpen(false)} onAdded={() => { setAddOpen(false); refresh(); }} />
      )}
      {offAsk && (
        <Dialog open onOpenChange={() => setOffAsk(null)}>
          <DialogContent className="max-w-sm">
            <DialogHeader><DialogTitle>Take {offAsk.name} off {step.name}</DialogTitle></DialogHeader>
            <div className="py-2 space-y-2">
              <p className="text-xs text-slate-500">If they stopped working on it before now, say when: their hours stop there.</p>
              <WhenPicker value={offWhen} onChange={setOffWhen} nowLabel="Left now" atLabel="Left at" min={offAsk.joinedAt} minWhy="they joined" />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOffAsk(null)}>Cancel</Button>
              <Button className="bg-red-600 hover:bg-red-700 text-white" disabled={!!whenProblem(offWhen, offAsk.joinedAt, 'they joined')}
                onClick={() => { const c = offAsk; setOffAsk(null); takeOff(c.person, whenToIso(offWhen)); }}>Take off</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function AddCrewDialog({ orderId, stepIndex, unit, stepName, teams, averages, onClose, onAdded, running = false, roundStart = null }) {
  const [mode, setMode] = useState('people');
  const [search, setSearch] = useState('');
  const [people, setPeople] = useState([]);
  const [picked, setPicked] = useState([]);
  // Feature 8 (2026-11-12): whole teams, members ticked to work, replacements for absent ones.
  const [teamIds, setTeamIds] = useState([]);
  const [teamData, setTeamData] = useState([]); // [{ _id, name, members: [...] }]
  const [ticked, setTicked] = useState(new Set());
  const [covers, setCovers] = useState(new Map()); // absent member id → replacement person
  const [replaceFor, setReplaceFor] = useState(null); // absent member being replaced
  const [repSearch, setRepSearch] = useState('');
  const [repPeople, setRepPeople] = useState([]);
  const [err, setErr] = useState('');
  const [moves, setMoves] = useState(null);
  const [warnings, setWarnings] = useState(null);
  const [busy, setBusy] = useState(false);
  // Feature 7: someone added to a running step — joining now, or working since.
  const [sinceWhen, setSinceWhen] = useState(nowWhen());
  const sinceProblem = running ? whenProblem(sinceWhen, roundStart, 'the step started') : null;

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const r = await apiRequest('GET', `${base(orderId, stepIndex)}/crew/candidates?unit=${unit}&search=${encodeURIComponent(search.trim())}`);
        setPeople(r?.people || []);
      } catch { setPeople([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [search, orderId, stepIndex, unit]);

  useEffect(() => {
    if (!teamIds.length) { setTeamData([]); setTicked(new Set()); setCovers(new Map()); return; }
    let live = true;
    (async () => {
      try {
        const r = await apiRequest('GET', `${base(orderId, stepIndex)}/crew/team-members?unit=${unit}&teams=${teamIds.join(',')}`);
        if (!live) return;
        const list = r?.teams || [];
        setTeamData(list);
        // Present members are ticked; absent / not punched in, already on the step or not eligible aren't.
        const all = list.flatMap((t) => t.members);
        setTicked(new Set(all.filter((m) => m.eligible && !m.onThisStep && m.today?.state === 'present').map((m) => String(m._id))));
        setCovers((prev) => new Map([...prev].filter(([id]) => all.some((m) => String(m._id) === id))));
      } catch (e) { if (live) setErr(e.message); }
    })();
    return () => { live = false; };
  }, [teamIds.join(','), orderId, stepIndex, unit]);

  useEffect(() => {
    if (!replaceFor) return undefined;
    const t = setTimeout(async () => {
      try {
        const r = await apiRequest('GET', `${base(orderId, stepIndex)}/crew/candidates?unit=${unit}&search=${encodeURIComponent(repSearch.trim())}`);
        setRepPeople(r?.people || []);
      } catch { setRepPeople([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [replaceFor, repSearch, orderId, stepIndex, unit]);

  const memberIds = new Set(teamData.flatMap((t) => t.members.map((m) => String(m._id))));
  const coverPersonIds = new Set([...covers.values()].map((p) => String(p._id)));
  const repChoices = repPeople
    .filter((p) => !memberIds.has(String(p._id)) && !coverPersonIds.has(String(p._id)))
    .sort((a, b) => (a.today?.state === 'present' ? 0 : 1) - (b.today?.state === 'present' ? 0 : 1));
  const toggleTeam = (id) => setTeamIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const toggleMember = (id) => {
    setTicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    setCovers((m) => { const n = new Map(m); n.delete(id); return n; });
  };
  const count = mode === 'team' ? ticked.size + covers.size : picked.length;
  const avg = count > 0 ? averages?.[count - 1] || null : null;
  const toggle = (p) => setPicked((list) => (list.some((x) => String(x._id) === String(p._id)) ? list.filter((x) => String(x._id) !== String(p._id)) : [...list, p]));

  const submit = async (confirmMove = false) => {
    setErr(''); setBusy(true);
    try {
      const since = running ? whenToIso(sinceWhen) : null;
      const body = {
        ...(mode === 'team'
          ? { teams: teamIds, include: [...ticked], covers: [...covers].map(([f, p]) => ({ for: f, person: p._id })) }
          : { people: picked.map((p) => p._id) }),
        confirmMove, ...(since ? { since } : {}),
      };
      const r = await apiRequest('POST', `${base(orderId, stepIndex)}/crew?unit=${unit}`, body);
      if (r?.absentWarnings?.length || r?.laterThanAsked?.length) setWarnings({ absent: r.absentWarnings || [], later: r.laterThanAsked || [] });
      else onAdded();
    } catch (e) {
      // Someone is on another step: the message says where; ask to move them.
      if (/Move them here\?/.test(String(e.message))) setMoves({ message: String(e.message).replace(/^\d+:\s*/, ''), moves: [] });
      else setErr(e.message);
    } finally { setBusy(false); }
  };

  if (warnings) {
    return (
      <Dialog open onOpenChange={() => onAdded()}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-amber-500" /> Added, but check</DialogTitle></DialogHeader>
          {warnings.absent.length > 0 && (
            <>
              <ul className="text-sm space-y-1">{warnings.absent.map((w) => <li key={w.person}><b>{w.name}</b>: {w.today}</li>)}</ul>
              <p className="text-xs text-slate-500">Hours only count while someone is present, so this costs nothing if they don't come in.</p>
            </>
          )}
          {warnings.later.length > 0 && (
            <ul className="text-sm space-y-1">{warnings.later.map((w) => <li key={w.person}><b>{w.name}</b> counts from {fmtT(w.from)}, when they left their other step: an hour is never paid twice.</li>)}</ul>
          )}
          <DialogFooter><Button onClick={onAdded}>OK</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Put people on {stepName}</DialogTitle></DialogHeader>
        {/* Feature 7: on a running step, when they joined — at the top (2026-11-13),
            since at the bottom it was hidden below a long list. */}
        {running && (
          <div className="rounded-md border border-blue-200 bg-blue-50/50 p-2">
            <p className="text-xs font-semibold text-slate-700 mb-1">{stepName} is running. When did they start on it?</p>
            <WhenPicker value={sinceWhen} onChange={setSinceWhen} nowLabel="Joining now" atLabel="Working since" min={roundStart} minWhy="the step started" />
          </div>
        )}
        <div className="flex gap-2">
          {[['people', 'People'], ['team', 'Whole team']].map(([k, label]) => (
            <button key={k} type="button" onClick={() => { setMode(k); setErr(''); setMoves(null); }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold border ${mode === k ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200'}`}>{label}</button>
          ))}
        </div>

        {mode === 'team' ? (
          <div className="space-y-2">
            {teams.length === 0 && <p className="text-xs text-slate-400">No teams yet. Build them on Manpower.</p>}
            {teams.map((t) => {
              const on = teamIds.includes(String(t._id));
              return (
                <label key={t._id} className={`flex items-start gap-2 w-full text-left p-2.5 rounded-lg border-2 cursor-pointer ${on ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:border-blue-300'}`}>
                  <input type="checkbox" className="mt-1" checked={on} onChange={() => toggleTeam(String(t._id))} />
                  <span>
                    <span className="font-semibold text-sm">{t.name} <span className="text-xs font-normal text-slate-500">· {t.members?.length || 0} people</span></span>
                    <span className="block text-xs text-slate-500">Skills: {(t.skills || []).join(', ') || 'none yet'}</span>
                  </span>
                </label>
              );
            })}

            {teamData.map((t) => (
              <div key={t._id} className="border rounded-lg p-2 space-y-1">
                <p className="text-xs font-semibold text-slate-700">{t.name}: who works today</p>
                {t.members.map((m) => {
                  const id = String(m._id);
                  const blocked = !m.eligible || m.onThisStep;
                  const rep = covers.get(id);
                  return (
                    <div key={id} className="flex items-center gap-2 flex-wrap text-sm">
                      <input type="checkbox" disabled={blocked} checked={ticked.has(id)} onChange={() => toggleMember(id)} />
                      <span className={blocked ? 'text-slate-400' : 'text-slate-800'}>{m.name}</span>
                      {m.supervisor && <span className="text-[10px] text-slate-500">(supervisor)</span>}
                      <span className={`text-[10px] px-1 rounded ${todayClass[m.today?.state] || ''}`}>{m.today?.label}</span>
                      {!m.hasSkill && <span className="text-[10px] text-slate-400">no "{stepName}" skill</span>}
                      {m.onThisStep && <span className="text-[10px] text-slate-400">already on this step</span>}
                      {!m.eligible && <span className="text-[10px] text-slate-400">not in Production now</span>}
                      {m.working && ticked.has(id) && <span className="text-[10px] text-amber-700">working on {m.working.orderNo} · {m.working.stepName}{running ? ' (would be moved)' : ' (stays there; planned here)'}</span>}
                      {!m.working && m.plannedElsewhere > 0 && <span className="text-[10px] text-slate-400">planned on {m.plannedElsewhere} other step{m.plannedElsewhere === 1 ? '' : 's'}</span>}
                      {!ticked.has(id) && !m.onThisStep && (rep ? (
                        <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">
                          Replace: {rep.name}
                          <button type="button" onClick={() => setCovers((mm) => { const n = new Map(mm); n.delete(id); return n; })}><X className="w-3 h-3" /></button>
                        </span>
                      ) : (
                        <button type="button" className="text-xs text-blue-600 hover:underline" onClick={() => { setRepSearch(''); setRepPeople([]); setReplaceFor({ id, name: m.name }); }}>Replace</button>
                      ))}
                    </div>
                  );
                })}
              </div>
            ))}

            {replaceFor && (
              <div className="border border-purple-200 rounded-lg p-2 space-y-1.5 bg-purple-50/40">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-purple-800">Who replaces {replaceFor.name} on this step?</p>
                  <button type="button" onClick={() => setReplaceFor(null)} className="text-slate-400 hover:text-slate-600"><X className="w-3.5 h-3.5" /></button>
                </div>
                <Input className="h-8 text-sm" placeholder="Name, Employee ID or device code…" value={repSearch} onChange={(e) => setRepSearch(e.target.value)} />
                <div className="border rounded-md divide-y max-h-48 overflow-y-auto bg-white">
                  {repChoices.length === 0 && <p className="text-xs text-slate-400 text-center py-3">No one from another team matches.</p>}
                  {repChoices.map((p) => {
                    const blocked = !p.hasSkill || !p.team || p.onThisStep;
                    return (
                      <button key={p._id} type="button" disabled={blocked}
                        onClick={() => { setCovers((mm) => new Map(mm).set(replaceFor.id, p)); setReplaceFor(null); }}
                        className="w-full text-left px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed">
                        <span className="font-medium">{p.name}</span>
                        {p.team && <span className="text-[11px] text-slate-500"> · {p.team.name}</span>}
                        <span className={`ml-1 text-[10px] px-1 rounded ${todayClass[p.today?.state] || ''}`}>{p.today?.label}</span>
                        <span className="block text-[11px] text-slate-500">
                          {p.onThisStep ? 'Already on this step' : !p.team ? 'Not in a team yet' : !p.hasSkill ? `Doesn't have the "${stepName}" skill`
                            : whereText(p, running)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {teamIds.length > 0 && (
              <p className="text-xs text-slate-700 bg-slate-50 rounded px-2 py-1.5">
                Crew: {ticked.size} from the team{teamIds.length > 1 ? 's' : ''} + {covers.size} replacement{covers.size === 1 ? '' : 's'} = <b>{count}</b>
              </p>
            )}
            <p className="text-[11px] text-slate-400">
              Present members are ticked. Untick to leave someone off; <b>Replace</b> fills an absent member's place for this step only, and Manpower's teams don't change. Someone on the crew needs the "{stepName}" skill, and each replacement must have it.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {picked.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {picked.map((p) => (
                  <span key={p._id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-700">
                    {p.name}<button type="button" onClick={() => toggle(p)}><X className="w-3 h-3" /></button>
                  </span>
                ))}
              </div>
            )}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input className="pl-9" placeholder="Name, Employee ID or device code…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="border rounded-md divide-y max-h-64 overflow-y-auto">
              {people.length === 0 && <p className="text-xs text-slate-400 text-center py-4">No one in Production matches.</p>}
              {people.map((p) => {
                const isPicked = picked.some((x) => String(x._id) === String(p._id));
                const blocked = !p.hasSkill || !p.team || p.onThisStep;
                return (
                  <button key={p._id} type="button" disabled={blocked} onClick={() => toggle(p)}
                    className={`w-full text-left px-3 py-2 text-sm ${isPicked ? 'bg-blue-50' : 'hover:bg-slate-50'} disabled:opacity-50 disabled:cursor-not-allowed`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">{p.name}</span>
                      <span className="text-xs text-slate-400">{p.employeeId}</span>
                      {p.team && <span className="text-[11px] text-slate-500">{p.team.name}{p.borrowed ? ' (other team)' : ''}</span>}
                      <span className={`text-[10px] px-1 rounded ${todayClass[p.today?.state] || ''}`}>{p.today?.label}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {p.onThisStep ? 'Already on this step'
                        : !p.team ? 'Not in a team yet'
                          : !p.hasSkill ? `Doesn't have the "${stepName}" skill`
                            : whereText(p, running)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {count > 0 && <p className="text-xs text-slate-600 bg-slate-50 rounded px-2 py-1.5">{averageText(avg)}</p>}
        {moves && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800 space-y-1">
            <p className="font-semibold">{moves.message}</p>
            {moves.moves.map((m) => <p key={String(m.person)}>{m.name}: {m.orderNo} · {m.partName} · unit {m.unit} · {m.stepName}</p>)}
            <div className="flex gap-2 pt-1">
              <Button size="sm" onClick={() => submit(true)} disabled={busy}>Move them here</Button>
              <Button size="sm" variant="outline" onClick={() => setMoves(null)}>Cancel</Button>
            </div>
          </div>
        )}
        {err && <p className="text-sm text-red-600">{err}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => submit(false)} disabled={busy || !!moves || !!sinceProblem || (mode === 'team' ? !teamIds.length || count === 0 : picked.length === 0)}>
            {busy ? 'Adding…' : 'Put on step'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The lunch check before completing a step. confirmThen(orderId, unit, stepIndex, go)
 * asks only when lunches fall inside the step; otherwise go() runs straight away.
 */
export function useLunchConfirm() {
  const [state, setState] = useState(null); // { orderId, unit, stepIndex, stepName, lines, answers, go }
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // until (feature 7): an earlier "finished at" — the lunches up to that time only.
  // onCancel (27 Nov 2026): told when the lunch question is closed without completing, so the page can
  // stop showing "Completing…" on the step.
  const confirmThen = useCallback(async (orderId, unit, stepIndex, go, until = null, onCancel = null) => {
    try {
      const r = await apiRequest('GET', `${base(orderId, stepIndex)}/crew?unit=${unit}${until ? `&until=${encodeURIComponent(until)}` : ''}`);
      const lines = r?.lunch || [];
      if (!lines.length || r?.step?.type !== 'In-House') return go();
      setErr('');
      setState({
        orderId, unit, stepIndex, stepName: r.step.name, lines, go, onCancel,
        answers: lines.map((l) => ({ person: l.person, date: l.date, kind: l.answer.kind, from: l.answer.from || '', to: l.answer.to || '' })),
      });
    } catch { go(); } // the check never blocks completing
  }, []);

  const setAnswer = (i, patch) => setState((s) => ({ ...s, answers: s.answers.map((a, j) => (j === i ? { ...a, ...patch } : a)) }));
  const submit = async () => {
    setErr(''); setBusy(true);
    try {
      await apiRequest('PUT', `${base(state.orderId, state.stepIndex)}/lunch?unit=${state.unit}`, { answers: state.answers.map((a) => (a.kind === 'later' ? a : { person: a.person, date: a.date, kind: a.kind })) });
      const go = state.go;
      setState(null);
      go();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const cancel = () => { const c = state?.onCancel; setState(null); c?.(); };
  const dialog = state ? (
    <Dialog open onOpenChange={(o) => { if (!o) cancel(); }}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Lunch during {state.stepName}</DialogTitle></DialogHeader>
        <p className="text-xs text-slate-500">These lunches fall inside the step. Confirm when each person really ate, so their hours are right.</p>
        <div className="space-y-2">
          {state.lines.map((l, i) => {
            const a = state.answers[i];
            return (
              <div key={`${l.person}-${l.date}`} className="border rounded-lg p-2.5 text-sm">
                <div className="font-medium">{l.name} <span className="text-xs text-slate-500">· {l.date} · {l.shift} shift, usual lunch {l.usual.from}–{l.usual.to}</span></div>
                <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs">
                  {[['usual', 'At the usual time'], ['later', 'Later'], ['none', 'No lunch']].map(([k, label]) => (
                    <label key={k} className="flex items-center gap-1 cursor-pointer">
                      <input type="radio" name={`lunch-${i}`} checked={a.kind === k} onChange={() => setAnswer(i, { kind: k })} /> {label}
                    </label>
                  ))}
                  {a.kind === 'later' && (
                    <span className="flex items-center gap-1">
                      <Input type="time" value={a.from} onChange={(e) => setAnswer(i, { from: e.target.value })} className="h-7 w-24 text-xs" />
                      to
                      <Input type="time" value={a.to} onChange={(e) => setAnswer(i, { to: e.target.value })} className="h-7 w-24 text-xs" />
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={cancel} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Confirm and complete'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ) : null;

  return { confirmThen, lunchDialog: dialog };
}
