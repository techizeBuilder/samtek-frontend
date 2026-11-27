import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckSquare, Square, Paperclip, Target } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fileHref } from '@/components/accounts/vendor/vendorUi';
import { showSmartToast } from '@/lib/toast-utils';
import { StatusChip, Chips, Progress, RATINGS, TYPE, fmtDue, fmtWhen, fmtTime, toLocalInput, fromLocalInput } from './taskUi';

/** Today's update: what was done, the % (only without steps), an optional blocker. Also used on My tasks → Today. */
export function UpdateBox({ task, busy, onSave }) {
  const today = [...(task.updates || [])].reverse()[0];
  const mine = today && today.day === new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10) ? today : null;
  const [text, setText] = useState(mine?.text || '');
  const [percent, setPercent] = useState(mine?.percent ?? task.lastPercent ?? '');
  const [blocker, setBlocker] = useState('');
  const steps = task.steps?.length > 0;
  return (
    <div className="space-y-1.5">
      <textarea rows={2} className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm" placeholder="What I did today" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        {!steps && <label className="text-xs text-slate-500 flex items-center gap-1">% done <Input type="number" min={0} max={100} value={percent} onChange={(e) => setPercent(e.target.value)} className="h-8 w-20" /></label>}
        {steps && <span className="text-[11px] text-slate-400">Progress comes from the steps ticked.</span>}
        {!task.blocker?.open && <Input placeholder="Anything blocking you? (optional)" value={blocker} onChange={(e) => setBlocker(e.target.value)} className="h-8 flex-1 min-w-[12rem]" />}
        <Button size="sm" disabled={busy || text.trim().length < 3} onClick={() => onSave({ text, percent: steps ? undefined : percent, blocker: blocker || undefined })}>{mine ? 'Update today\'s' : 'Save today\'s update'}</Button>
      </div>
    </div>
  );
}

// Feature 25, slice 2: one task — its KRA, steps (the person ticks them), Start / Submit, the
// review (Accept + rating, or Rework Minor / Major), the due date moved with a reason, cancel,
// comments and the history. What each person may do comes from the server (`can`).
export default function TaskDrawer({ id, onClose }) {
  const qc = useQueryClient();
  const { data: t, refetch } = useQuery({ queryKey: ['kra-task', id], queryFn: () => apiRequest('GET', `/api/kra-tasks/${id}`).then((r) => r?.data) });
  const [mode, setMode] = useState(null); // submit | review | due | cancel
  const [form, setForm] = useState({});
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [comment, setComment] = useState('');
  const done = () => { refetch(); qc.invalidateQueries({ queryKey: ['kra-tasks'] }); setMode(null); setForm({}); setFile(null); };
  const call = async (method, path, body) => {
    setBusy(true);
    try { await apiRequest(method, `/api/kra-tasks/${id}${path}`, body); done(); } catch (e) { showSmartToast(e, 'Not saved'); } finally { setBusy(false); }
  };
  const submit = async () => {
    if (file) { const fd = new FormData(); fd.append('file', file); fd.append('payload', JSON.stringify({ note: form.note || '' })); return call('POST', '/submit', fd); }
    return call('POST', '/submit', { note: form.note || '' });
  };
  if (!t) return <Dialog open onOpenChange={(v) => !v && onClose()}><DialogContent><p className="text-sm text-slate-500">Loading…</p></DialogContent></Dialog>;
  const can = t.can || {};

  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="pr-6">{t.title}</DialogTitle></DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip status={t.status} overdue={t.overdue} t={t} /> <Chips t={t} />
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
            <p><span className="text-slate-400">For:</span> <b>{t.personName}</b>{t.department?.name ? ` · ${t.department.name}` : ''}</p>
            <p><span className="text-slate-400">Given by:</span> {t.assignedByName}</p>
            <p className="flex items-center gap-1"><Target className="h-3.5 w-3.5 text-blue-600" /><span className="text-slate-400">KRA:</span> <b>{t.kra?.name}</b></p>
            <p><span className="text-slate-400">Due:</span> <b className={t.overdue ? 'text-red-600' : ''}>{fmtDue(t.dueAt)}</b></p>
          </div>
          {t.type === 'surprise' && t.surpriseReason && <p className="text-xs text-purple-700">Surprise work: {t.surpriseReason}</p>}
          {t.description && <p className="whitespace-pre-wrap text-slate-700">{t.description}</p>}
          {t.brief?.file && <a href={fileHref(t.brief.file)} target="_blank" rel="noreferrer" className="text-xs text-blue-600 inline-flex items-center gap-1"><Paperclip className="h-3.5 w-3.5" />{t.brief.name}</a>}

          {t.steps?.length > 0 && (
            <div className="rounded-md border border-slate-200 p-2 space-y-1">
              <div className="flex items-center justify-between"><p className="text-xs font-semibold text-slate-600">Steps</p><Progress value={t.progress} /></div>
              {t.steps.map((s) => (
                <button key={s.stepId} type="button" disabled={!can.work || busy} onClick={() => call('POST', `/steps/${s.stepId}`, { done: !s.done })}
                  className="w-full flex items-center gap-2 text-left rounded px-1 py-1 hover:bg-slate-50 disabled:hover:bg-transparent">
                  {s.done ? <CheckSquare className="h-4 w-4 text-emerald-600" /> : <Square className="h-4 w-4 text-slate-400" />}
                  <span className={`flex-1 ${s.done ? 'line-through text-slate-400' : ''}`}>{s.title}</span>
                  <span className="text-[11px] text-slate-400">{s.effortHours} h · {fmtDue(s.dueAt)}</span>
                </button>
              ))}
            </div>
          )}

          {t.blocker?.open && (
            <div className="rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-800 flex items-start gap-2">
              <span className="flex-1"><b>Blocked</b> since {fmtWhen(t.blocker.at)} ({t.blocker.byName}): {t.blocker.reason}. The due date doesn't move by itself.</span>
              {can.unblock && <Button size="sm" variant="outline" className="h-7" disabled={busy} onClick={() => { setForm({}); setMode('unblock'); }}>Clear</Button>}
            </div>
          )}

          {/* Routine item (slice 3) */}
          {t.type === 'routine' && (
            <div className="rounded-md border border-slate-200 p-2 space-y-2 text-xs">
              <p className="text-slate-600">Routine duty for <b>{t.routine?.day}</b>, due by <b>{fmtTime(t.dueAt)}</b>{t.routine?.needsFile ? ' · needs a file' : ''}.
                {t.doneAt && <> Done {fmtWhen(t.doneAt)}{t.late ? ' (late)' : ''}.</>}
                {t.status === 'Missed' && ' Not done by the end of its day: missed.'}
                {t.status === 'Rework' && t.routine?.redoBy && ` Sent back: redo it by ${t.routine.redoBy}.`}
              </p>
              {t.doneFile?.file && <a href={fileHref(t.doneFile.file)} target="_blank" rel="noreferrer" className="text-blue-600 inline-flex items-center gap-1"><Paperclip className="h-3.5 w-3.5" />{t.doneFile.name}</a>}
              {can.tick && (
                <div className="flex flex-wrap items-center gap-2">
                  {t.routine?.needsFile && <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" />}
                  <Button size="sm" disabled={busy || (t.routine?.needsFile && !file)} onClick={() => {
                    if (file) { const fd = new FormData(); fd.append('file', file); return call('POST', '/tick', fd); }
                    return call('POST', '/tick', {});
                  }}>Mark done</Button>
                </div>
              )}
              {can.sendBack && mode !== 'sendBack' && <Button size="sm" variant="outline" className="text-red-600" disabled={busy} onClick={() => { setForm({}); setMode('sendBack'); }}>Send back</Button>}
              {mode === 'sendBack' && (
                <div className="space-y-2">
                  <div className="flex gap-1">{['Minor', 'Major'].map((x) => <button key={x} type="button" onClick={() => setForm({ ...form, severity: x })} className={`px-2 py-1 rounded border ${form.severity === x ? 'bg-red-600 text-white border-red-600' : 'border-slate-200 bg-white'}`}>{x}</button>)}</div>
                  <Input placeholder="What needs redoing" value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                  <div className="flex gap-2"><Button size="sm" disabled={busy || !form.severity} onClick={() => call('POST', '/send-back', { severity: form.severity, note: form.note })}>Send it back</Button><Button size="sm" variant="ghost" onClick={() => setMode(null)}>Back</Button></div>
                </div>
              )}
            </div>
          )}

          {/* Daily updates (slice 3): medium and long work */}
          {t.type !== 'routine' && (t.size === 'medium' || t.size === 'long') && (
            <div className={`rounded-md border p-2 space-y-1.5 ${t.needsUpdate ? 'border-amber-300 bg-amber-50/50' : 'border-slate-200'}`}>
              <div className="flex items-center justify-between"><p className="text-xs font-semibold text-slate-600">Daily updates</p>{t.needsUpdate && <span className="text-[11px] font-semibold text-amber-800">Today's update is due</span>}</div>
              {can.update && <UpdateBox task={t} busy={busy} onSave={(body) => call('POST', '/update', body)} />}
              {[...(t.updates || [])].reverse().slice(0, 30).map((u) => (
                <p key={u.day} className="text-xs text-slate-700"><b>{u.day}</b>{u.percent !== null && u.percent !== undefined ? ` · ${u.percent}%` : ''} — {u.text}</p>
              ))}
              {!t.updates?.length && <p className="text-[11px] text-slate-400">No updates yet. One is due on each working day after the day it was given.</p>}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            {can.block && <Button size="sm" variant="outline" className="text-red-600" disabled={busy} onClick={() => { setForm({}); setMode('block'); }}>I'm blocked</Button>}
            {can.work && t.status === 'Assigned' && !t.steps?.length && <Button size="sm" variant="outline" disabled={busy} onClick={() => call('POST', '/start')}>Start</Button>}
            {can.work && <Button size="sm" disabled={busy} onClick={() => setMode('submit')}>Submit for review</Button>}
            {can.review && <Button size="sm" disabled={busy} onClick={() => setMode('review')}>Review</Button>}
            {can.edit && <Button size="sm" variant="outline" disabled={busy} onClick={() => { setForm({ title: t.title, description: t.description || '', priority: t.priority, effortHours: t.effortHours, steps: (t.steps || []).map((s) => ({ stepId: s.stepId, title: s.title, effortHours: s.effortHours, due: toLocalInput(s.dueAt), done: s.done })) }); setMode('edit'); }}>Edit</Button>}
            {can.manage && <Button size="sm" variant="outline" disabled={busy} onClick={() => { setForm({ due: toLocalInput(t.dueAt) }); setMode('due'); }}>Move due date</Button>}
            {can.manage && <Button size="sm" variant="outline" className="text-red-600" disabled={busy} onClick={() => setMode('cancel')}>Cancel task</Button>}
          </div>
          {mode === 'submit' && (
            <div className="rounded-md border border-blue-200 bg-blue-50/50 p-2 space-y-2">
              <textarea rows={2} className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm" placeholder="A note for the reviewer (optional)" value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} />
              <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" />
              <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={submit}>Submit</Button><Button size="sm" variant="ghost" onClick={() => setMode(null)}>Back</Button></div>
            </div>
          )}
          {mode === 'review' && (
            <div className="rounded-md border border-amber-200 bg-amber-50/50 p-2 space-y-2">
              <div className="flex flex-wrap gap-1">
                {RATINGS.map((x) => <button key={x} type="button" onClick={() => setForm({ ...form, decision: 'Accepted', rating: x })} className={`px-2 py-1 rounded border text-xs ${form.rating === x && form.decision === 'Accepted' ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 bg-white'}`}>Accept · {x}</button>)}
                {['Minor', 'Major'].map((x) => <button key={x} type="button" onClick={() => setForm({ ...form, decision: 'Rework', severity: x, rating: '' })} className={`px-2 py-1 rounded border text-xs ${form.severity === x && form.decision === 'Rework' ? 'bg-red-600 text-white border-red-600' : 'border-slate-200 bg-white'}`}>Rework · {x}</button>)}
              </div>
              <textarea rows={2} className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm" placeholder={form.decision === 'Rework' ? 'What needs reworking (required)' : 'A note (optional)'} value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} />
              <div className="flex gap-2"><Button size="sm" disabled={busy || !form.decision} onClick={() => call('POST', '/review', { decision: form.decision, rating: form.rating, severity: form.severity, note: form.note })}>Save the review</Button><Button size="sm" variant="ghost" onClick={() => setMode(null)}>Back</Button></div>
            </div>
          )}
          {mode === 'block' && (
            <div className="rounded-md border border-red-200 p-2 space-y-2">
              <Input placeholder="What blocks you (the giver is told)" value={form.reason || ''} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
              <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => call('POST', '/blocker', { reason: form.reason })}>Mark blocked</Button><Button size="sm" variant="ghost" onClick={() => setMode(null)}>Back</Button></div>
            </div>
          )}
          {mode === 'unblock' && (
            <div className="rounded-md border border-slate-200 p-2 space-y-2">
              <Input placeholder="A note (optional), e.g. what was done" value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} />
              <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => call('POST', '/unblock', { note: form.note })}>Clear the blocker</Button><Button size="sm" variant="ghost" onClick={() => setMode(null)}>Back</Button></div>
            </div>
          )}
          {mode === 'edit' && (
            <div className="rounded-md border border-slate-200 p-2 space-y-2">
              <Input value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Title" />
              <textarea rows={3} className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What needs doing" />
              <div className="flex gap-2">
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="h-9 rounded-md border border-slate-200 px-2">{['Low', 'Medium', 'High', 'Critical'].map((p) => <option key={p}>{p}</option>)}</select>
                {!form.steps?.length && <Input type="number" min={0.5} step={0.5} value={form.effortHours} onChange={(e) => setForm({ ...form, effortHours: e.target.value })} className="h-9 w-32" placeholder="Planned h" />}
              </div>
              <p className="text-xs font-semibold text-slate-600">Steps {t.size === 'long' ? '(long work keeps at least 2)' : ''}</p>
              {(form.steps || []).map((s, i) => (
                <div key={s.stepId || `n${i}`} className="grid grid-cols-12 gap-2 items-center">
                  <Input className="col-span-12 md:col-span-6 h-8 text-xs" value={s.title} onChange={(e) => setForm({ ...form, steps: form.steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} placeholder={`Step ${i + 1}`} />
                  <Input type="number" min={0.5} step={0.5} className="col-span-4 md:col-span-2 h-8 text-xs" value={s.effortHours} onChange={(e) => setForm({ ...form, steps: form.steps.map((x, j) => (j === i ? { ...x, effortHours: e.target.value } : x)) })} />
                  <Input type="datetime-local" className="col-span-7 md:col-span-3 h-8 text-xs" value={s.due} onChange={(e) => setForm({ ...form, steps: form.steps.map((x, j) => (j === i ? { ...x, due: e.target.value } : x)) })} />
                  <button type="button" className="col-span-1 text-slate-400 hover:text-red-600 text-xs" onClick={() => setForm({ ...form, steps: form.steps.filter((_, j) => j !== i) })}>✕</button>
                </div>
              ))}
              <Button type="button" variant="ghost" size="sm" className="h-7 text-xs text-blue-600" onClick={() => setForm({ ...form, steps: [...(form.steps || []), { title: '', effortHours: '', due: toLocalInput(t.dueAt) }] })}>+ Add a step</Button>
              <div className="flex gap-2">
                <Button size="sm" disabled={busy} onClick={() => call('PUT', '', {
                  title: form.title, description: form.description, priority: form.priority,
                  ...(form.steps?.length || t.steps?.length
                    ? { steps: form.steps.map((s) => ({ stepId: s.stepId, title: s.title, effortHours: Number(s.effortHours), dueAt: fromLocalInput(s.due) })), effortHours: Number(form.effortHours) }
                    : { effortHours: Number(form.effortHours) }),
                })}>Save changes</Button>
                <Button size="sm" variant="ghost" onClick={() => setMode(null)}>Back</Button>
              </div>
            </div>
          )}
          {mode === 'due' && (
            <div className="rounded-md border border-slate-200 p-2 space-y-2">
              <Input type="datetime-local" value={form.due || ''} onChange={(e) => setForm({ ...form, due: e.target.value })} className="h-9 w-60" />
              <Input placeholder="Why it moves (kept on the task)" value={form.reason || ''} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
              <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => call('POST', '/due', { dueAt: fromLocalInput(form.due), reason: form.reason })}>Move it</Button><Button size="sm" variant="ghost" onClick={() => setMode(null)}>Back</Button></div>
            </div>
          )}
          {mode === 'cancel' && (
            <div className="rounded-md border border-red-200 p-2 space-y-2">
              <Input placeholder="Why it's cancelled" value={form.reason || ''} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
              <div className="flex gap-2"><Button size="sm" className="bg-red-600 text-white" disabled={busy} onClick={() => call('POST', '/cancel', { reason: form.reason })}>Cancel the task</Button><Button size="sm" variant="ghost" onClick={() => setMode(null)}>Back</Button></div>
            </div>
          )}

          {(t.reviews?.length > 0 || t.dueChanges?.length > 0 || t.submissions?.length > 0 || t.blockers?.length > 0) && (
            <div className="rounded-md bg-slate-50 p-2 space-y-1 text-xs text-slate-600">
              {t.submissions.map((s, i) => <p key={`s${i}`}>📤 Submitted {fmtWhen(s.at)}{s.note ? `: ${s.note}` : ''} {s.file?.file && <a href={fileHref(s.file.file)} target="_blank" rel="noreferrer" className="text-blue-600">({s.file.name})</a>}</p>)}
              {t.reviews.map((r, i) => <p key={`r${i}`}>{r.decision === 'Accepted' ? `✅ Accepted · ${r.rating}` : `↩️ Rework (${r.severity})`} by {r.byName}, {fmtWhen(r.at)}{r.note ? `: ${r.note}` : ''}</p>)}
              {t.dueChanges.map((d, i) => <p key={`d${i}`}>📅 Due moved {fmtDue(d.from)} → {fmtDue(d.to)} by {d.byName}: {d.reason}</p>)}
              {(t.blockers || []).map((b, i) => <p key={`b${i}`}>⛔ Blocked {fmtWhen(b.at)} ({b.byName}): {b.reason}{b.clearedAt ? ` — cleared ${fmtWhen(b.clearedAt)} by ${b.clearedByName}${b.clearNote ? `: ${b.clearNote}` : ''}` : ''}</p>)}
              {t.status === 'Cancelled' && <p>✖ Cancelled: {t.cancelReason}</p>}
            </div>
          )}

          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-600">Comments</p>
            {(t.comments || []).map((c, i) => <p key={i} className="text-xs"><b>{c.byName}</b> <span className="text-slate-400">{fmtWhen(c.at)}</span> {c.text}</p>)}
            <div className="flex gap-2"><Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a comment" className="h-8" />
              <Button size="sm" variant="outline" disabled={!comment.trim() || busy} onClick={async () => { await call('POST', '/comment', { text: comment }); setComment(''); }}>Send</Button></div>
          </div>
          <details className="text-xs text-slate-500"><summary className="cursor-pointer">History</summary>
            {(t.activity || []).map((a, i) => <p key={i}>{fmtWhen(a.at)} · {a.byName}: {a.text}</p>)}
            <p className="mt-1 text-slate-400">{TYPE[t.type]} · KRA version {t.kra?.version}</p>
          </details>
        </div>
      </DialogContent>
    </Dialog>
  );
}
