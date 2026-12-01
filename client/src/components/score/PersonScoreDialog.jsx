// One person's scorecard for a month (feature 13, 2026-11-17; was feature 10's
// score): the 13 parts, six months of history, the steps behind the work parts,
// the month's conduct notes, and their incentives. `url` is Production's or HR's
// person route; `notesBase` their conduct-notes route (to open a note's file);
// `actions` is the footer (Record note / Request incentive / Give incentive).
import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import ListPager from '@/components/ListPager';
import { ScoreValue, num, hoursText, dateText, timingTone, monthName, shortMonth, resultPeriod, IncentiveStatus, rupees, gradeTone, NoteStatus, noteTitle } from './ScoreParts';
import ScoreBreakdown from './ScoreBreakdown';
import { openNoteFile } from './ConductNoteDialog';
import KraScoreBox from '@/components/kraTasks/KraScoreBox'; // feature 25: KRA tasks in the work parts

export default function PersonScoreDialog({ url, notesBase = null, onClose, actions = null, refreshKey = 0 }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  // The score uses every step; the list below shows them 20 at a time (paged on the server).
  const [stepsPage, setStepsPage] = useState(1);
  // Their incentives, 10 at a time (paged on the server).
  const [incPage, setIncPage] = useState(1);
  useEffect(() => { setStepsPage(1); setIncPage(1); setData(null); }, [url]);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    setError('');
    const sep = url.includes('?') ? '&' : '?';
    apiRequest('GET', url + sep + 'stepsPage=' + stepsPage + '&stepsLimit=20&incPage=' + incPage).then((d) => { if (alive) setData(d); }).catch((e) => { if (alive) setError(e?.message || 'Could not load the score'); });
    return () => { alive = false; };
  }, [url, refreshKey, stepsPage, incPage]);

  const openFile = (n) => openNoteFile(`${notesBase}/${n._id}/file`).catch((e) => setError(e.message));

  return (
    <Dialog open={!!url} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{data ? `${data.name}${data.employeeId ? ` · ${data.employeeId}` : ''}` : 'Score'}</DialogTitle>
        </DialogHeader>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {!data && !error && <p className="text-sm text-slate-400 py-6 text-center">Loading...</p>}
        {data && (
          <div className="space-y-4">
            <p className="text-xs text-slate-500">
              {data.department?.name ? `${data.department.name} · ` : ''}{resultPeriod(data)}
              {data.noAttendance && <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700">No attendance recorded</span>}
            </p>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
              <div className="col-span-2 rounded-lg bg-slate-50 p-3"><ScoreValue s={data} size="lg" /></div>
              <Tile label="Days present" value={num(data.presentDays)} />
              <Tile label="Steps finished" value={data.measuredSteps} />
              <Tile label="Hours on steps" value={hoursText(data.hours)} />
              <div className="rounded-lg bg-slate-50 p-2">
                <p className="text-[11px] text-slate-500 mb-1">Last 6 months</p>
                <div className="flex items-end gap-1 h-10">
                  {(data.history || []).map((h) => (
                    <div key={h.month} className="flex-1 flex flex-col items-center justify-end" title={`${monthName(h.month)}: ${h.score == null ? 'no score' : `${num(h.score)} ${h.grade}`}`}>
                      <div className={`w-full rounded-sm ${h.score == null ? 'bg-slate-200' : gradeTone(h.grade).bg}`} style={{ height: `${h.score == null ? 6 : Math.max(8, Math.round(h.score * 0.32))}px` }} />
                      <span className="text-[9px] text-slate-400">{shortMonth(h.month)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <ScoreBreakdown parts={data.parts} groups={data.groups} />

            <KraScoreBox kra={data.kra} />

            {(data.unfinished || []).length > 0 && (
              <div className="rounded-lg border border-amber-100 bg-amber-50/50 p-2 text-xs">
                <p className="font-semibold text-amber-800 mb-1">Left open past their planned hours (Task completion)</p>
                {data.unfinished.map((u, i) => (
                  <p key={i} className="text-amber-900">{u.orderNo} · {u.stepName}{u.unit > 1 ? ` (unit ${u.unit})` : ''}: planned {hoursText(u.planned)}, {hoursText(u.soFar)} so far · their hours {hoursText(u.hours)}</p>
                ))}
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-1">Conduct notes in this period</p>
              {(data.notes || []).length === 0 ? (
                <p className="text-xs text-slate-400">None.</p>
              ) : (
                <div className="space-y-1">
                  {data.notes.map((n) => (
                    <div key={n._id} className="rounded border border-slate-100 px-2 py-1.5 text-xs flex flex-wrap items-center gap-2">
                      <NoteStatus n={n} />
                      <span className="font-semibold">{noteTitle(n)}</span>
                      <span className="text-slate-500">{dateText(n.date)}</span>
                      <span className="text-slate-700">· {n.reason}</span>
                      {/* An auto-counted warning has no verifier (feature 24 browser test, 28 Nov: it read "verified by Counted at once"). */}
                      <span className="text-slate-400">· by {n.recordedByName}{n.autoCounted ? ' · counted at once (warning rule)' : n.decidedByName ? `, ${n.status === 'Rejected' ? 'rejected' : 'verified'} by ${n.decidedByName}` : ''}</span>
                      {n.status === 'Rejected' && n.decisionReason && <span className="text-red-600">· {n.decisionReason}</span>}
                      {n.status === 'Cancelled' && <span className="text-slate-500">· cancelled: {n.cancelReason}</span>}
                      {n.attachment && notesBase && <button type="button" className="text-blue-600 underline" onClick={() => openFile(n)}>{n.attachment.name || 'file'}</button>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <p className="text-xs font-semibold text-slate-700 mb-1">Finished steps</p>
              <table className="w-full text-xs border border-slate-100">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="text-left px-2 py-2">Finished</th>
                    <th className="text-left px-2 py-2">Order · part</th>
                    <th className="text-left px-2 py-2">Step</th>
                    <th className="text-right px-2 py-2">Planned</th>
                    <th className="text-right px-2 py-2">Took</th>
                    <th className="text-left px-2 py-2">Timing</th>
                    <th className="text-left px-2 py-2">QC</th>
                    <th className="text-right px-2 py-2">Their hours</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.steps || []).length === 0 && (
                    <tr><td colSpan={8} className="px-2 py-4 text-center text-slate-400">No finished steps in this period.</td></tr>
                  )}
                  {(data.steps || []).map((s, i) => (
                    <tr key={i} className="border-t border-slate-50">
                      <td className="px-2 py-1.5 whitespace-nowrap">{dateText(s.completedAt)}</td>
                      <td className="px-2 py-1.5">{s.orderNo} · {s.partName}</td>
                      <td className="px-2 py-1.5">{s.stepName}{s.unit > 1 ? ` (unit ${s.unit})` : ''}{s.rework && <span className="ml-1 text-purple-600">redo</span>}</td>
                      <td className="px-2 py-1.5 text-right">{hoursText(s.planned)}{s.planWhy === 'flagApproved' && <span className="block text-[10px] text-emerald-700">flag approved</span>}{s.planWhy === 'standard' && <span className="block text-[10px] text-slate-400">standard</span>}</td>
                      <td className="px-2 py-1.5 text-right">{hoursText(s.took)}</td>
                      <td className="px-2 py-1.5">
                        {s.rework ? <span className="text-slate-400">not counted</span>
                          : s.timing == null ? <span className="text-slate-400">{s.planWhy === 'typed' ? 'typed hours, not scored' : s.planWhy === 'flagWaiting' ? 'flagged, waiting for the Company Admin' : 'no plan'}</span>
                            : <span className={timingTone(s.band)}>{s.band} · {num(s.timing)}</span>}
                      </td>
                      <td className="px-2 py-1.5">
                        {s.qc ? <span>{s.qc.result}{!s.qc.ownStep && <span className="text-slate-400"> (at {s.qc.step})</span>}</span>
                          : <span className="text-slate-400">no QC</span>}
                      </td>
                      <td className="px-2 py-1.5 text-right">{hoursText(s.hours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ListPager page={data.stepsPage || 1} total={data.stepsTotal} limit={data.stepsLimit || 20} onPage={setStepsPage} />

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-1">Incentives</p>
              {(data.incentives || []).length === 0 ? (
                <p className="text-xs text-slate-400">None yet.</p>
              ) : (
                <div className="space-y-1">
                  {data.incentives.map((i) => (
                    <div key={i._id} className="rounded border border-slate-100 px-2 py-1.5 text-xs flex flex-wrap items-center gap-2">
                      <IncentiveStatus i={i} />
                      <span className="font-semibold">{i.status === 'Approved' || i.status === 'AwaitingAdmin' ? rupees(i.amount) : i.suggestedAmount ? `suggested ${rupees(i.suggestedAmount)}` : ''}</span>
                      <span className="text-slate-500">paid with {monthName(i.month)}</span>
                      {i.scoreSnapshot?.grade && <span className="text-slate-500">· score then {num(i.scoreSnapshot.score)} {i.scoreSnapshot.grade}</span>}
                      {i.reason && <span className="text-slate-600">· {i.reason}</span>}
                      <span className="text-slate-400">· {i.direct ? `by ${i.decidedByName}` : `asked by ${i.requestedByName}`}{!i.direct && i.decidedByName ? `, decided by ${i.decidedByName}` : ''}</span>
                      {i.status === 'Rejected' && i.rejectReason && <span className="text-red-600">· {i.rejectReason}</span>}
                    </div>
                  ))}
                </div>
              )}
              <ListPager page={data.incentivesPage || 1} total={data.incentivesTotal} limit={data.incentivesLimit || 10} onPage={setIncPage} className="mt-1" />
            </div>
          </div>
        )}
        <DialogFooter>
          {actions}
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Tile({ label, value }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-sm font-bold text-slate-800">{value}</p>
      <p className="text-[11px] text-slate-500">{label}</p>
    </div>
  );
}
