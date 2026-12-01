import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2, X } from 'lucide-react';
import PeoplePicker from './PeoplePicker';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SIZE, toLocalInput, fromLocalInput } from './taskUi';

// Feature 25, slice 2: giving a task. Each person's KRA is picked from THEIR KRA items only
// (the server checks too). Size follows the planned hours; long work must be split into steps
// of at most 2 working days (HR's settings).
// Feature 36 (30 Nov 2026): with 2+ people, one task each or ONE SHARED task (hours split between the
// members, a step may be given to one of them). docs/client-features-2026-11/36-shared-tasks-logic.md
const splitEqual = (total, n) => {
  if (!(total > 0) || !n) return Array(n).fill('');
  let base = Math.floor((total / n) * 2) / 2;
  if (base <= 0) base = Math.floor((total / n) * 100) / 100;
  const out = Array(n).fill(base);
  out[0] = Math.round((total - base * (n - 1)) * 100) / 100;
  return out;
};
export default function TaskForm({ onClose, onDone }) {
  const [picked, setPicked] = useState([]); // [{ _id, name, kraItemId, items: [...]|null, error }]
  const [type, setType] = useState('oneTime');
  const [surpriseReason, setSurpriseReason] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [effortHours, setEffortHours] = useState('');
  const [due, setDue] = useState(toLocalInput(Date.now() + 2 * 86400000));
  const [steps, setSteps] = useState([]);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shared, setShared] = useState(false); // feature 36
  const [hours, setHours] = useState({}); // personId → hours (shared)
  const [hoursTouched, setHoursTouched] = useState(false);

  const settings = useQuery({ queryKey: ['kra-task-settings'], queryFn: () => apiRequest('GET', '/api/kra-tasks/settings').then((r) => r?.data) }).data
    || { shortMaxHours: 4, mediumMaxDays: 5, hoursPerDay: 8, stepMaxDays: 2 };

  const addPerson = async (p) => {
    if (picked.some((x) => x._id === p._id)) return;
    setPicked((list) => [...list, { ...p, kraItemId: '', items: null }]);
    try {
      const r = await apiRequest('GET', `/api/kra/person/${p._id}`);
      const items = (r?.data?.now?.items || []).filter((i) => i.builtIn !== 'stepWork');
      setPicked((list) => list.map((x) => (x._id === p._id ? { ...x, items, kraItemId: items.length === 1 ? String(items[0].itemId) : '' } : x)));
    } catch (e) {
      setPicked((list) => list.map((x) => (x._id === p._id ? { ...x, items: [], error: e.message } : x)));
    }
  };

  const stepsSum = steps.reduce((a, s) => a + (Number(s.effortHours) || 0), 0);
  const effort = steps.length ? stepsSum : Number(effortHours) || 0;
  const size = useMemo(() => (effort <= 0 ? null : effort <= settings.shortMaxHours ? 'short' : effort <= settings.mediumMaxDays * settings.hoursPerDay ? 'medium' : 'long'), [effort, settings]);
  const stepMax = settings.stepMaxDays * settings.hoursPerDay;
  const needSteps = size === 'long' && steps.length < 2;
  const isShared = shared && picked.length >= 2;
  // The equal split follows the people and the total until the giver types their own hours.
  useEffect(() => {
    if (hoursTouched) return;
    const eq = splitEqual(effort, picked.length);
    setHours(Object.fromEntries(picked.map((p, i) => [p._id, eq[i]])));
  }, [effort, picked.length, hoursTouched]); // eslint-disable-line react-hooks/exhaustive-deps
  const hoursSum = Math.round(picked.reduce((a, p) => a + (Number(hours[p._id]) || 0), 0) * 100) / 100;
  const hoursOk = !isShared || (effort > 0 && Math.abs(hoursSum - effort) <= 0.01 && picked.every((p) => Number(hours[p._id]) > 0));

  const submit = async () => {
    setError('');
    if (!picked.length) return setError('Pick who the task is for.');
    const missing = picked.find((p) => !p.kraItemId);
    if (missing) return setError(`Pick ${missing.name}'s KRA for this task.`);
    if (needSteps) return setError(`Long work must be split into steps of up to ${settings.stepMaxDays} working days (${stepMax} h).`);
    if (!hoursOk) return setError(`The members' hours add up to ${hoursSum} h: they must add up to the task's ${effort} h, each more than 0.`);
    const body = {
      shared: isShared,
      assignments: picked.map((p) => ({ person: p._id, kraItemId: p.kraItemId, ...(isShared ? { hours: Number(hours[p._id]) } : {}) })),
      type, surpriseReason, title, description, priority, effortHours: effort, dueAt: fromLocalInput(due),
      steps: steps.map((s) => ({ title: s.title, effortHours: Number(s.effortHours), dueAt: fromLocalInput(s.due), ...(isShared && s.forPerson && picked.some((p) => p._id === s.forPerson) ? { forPerson: s.forPerson } : {}) })),
    };
    setBusy(true);
    try {
      if (file) { const fd = new FormData(); fd.append('file', file); fd.append('payload', JSON.stringify(body)); await apiRequest('POST', '/api/kra-tasks', fd); }
      else await apiRequest('POST', '/api/kra-tasks', body);
      onDone?.();
    } catch (e) { setError(e.message || 'Not saved'); } finally { setBusy(false); }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle>New task</DialogTitle></DialogHeader>
        <div className="space-y-3 text-sm">
          {/* People and their KRA */}
          <div className="space-y-1.5">
            <span className="text-xs text-slate-500">For ({isShared ? 'one shared task' : 'one task each'}; each person's own KRA)</span>
            <PeoplePicker picked={picked.map((p) => p._id)} onPick={addPerson} keepOpen label="-- Pick who the task is for --" />
            {picked.map((p) => (
              <div key={p._id} className="flex items-center gap-2 rounded-md border border-slate-200 px-2 py-1.5">
                <span className="font-medium min-w-[8rem]">{p.name}</span>
                {p.items === null ? <span className="text-xs text-slate-400">Loading their KRA…</span>
                  : p.items.length === 0 ? <span className="text-xs text-red-600">{p.error || 'No KRA set: ask HR to set one first.'}</span>
                    : (
                      <select value={p.kraItemId} onChange={(e) => setPicked((list) => list.map((x) => (x._id === p._id ? { ...x, kraItemId: e.target.value } : x)))} className="h-8 flex-1 rounded-md border border-slate-200 px-2 text-xs">
                        <option value="">Pick their KRA…</option>
                        {p.items.map((i) => <option key={String(i.itemId)} value={String(i.itemId)}>{i.name} ({i.weight}%)</option>)}
                      </select>
                    )}
                {isShared && (
                  <label className="flex items-center gap-1 text-xs text-slate-500">
                    <Input type="number" min={0.5} step={0.5} value={hours[p._id] ?? ''} onChange={(e) => { setHoursTouched(true); setHours({ ...hours, [p._id]: e.target.value }); }} className="h-8 w-20 text-xs" /> h
                  </label>
                )}
                <button type="button" onClick={() => setPicked((list) => list.filter((x) => x._id !== p._id))} className="text-slate-400 hover:text-red-600"><X className="h-4 w-4" /></button>
              </div>
            ))}
            {picked.length >= 2 && (
              <div className="space-y-1">
                <div className="flex text-xs rounded-md border border-slate-200 overflow-hidden w-fit">
                  {[[false, 'One task each'], [true, 'One shared task']].map(([k, l]) => (
                    <button key={l} type="button" onClick={() => setShared(k)} className={`px-3 py-1 ${shared === k ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'}`}>{l}</button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">{isShared
                  ? 'Done together: one set of steps, any member submits for everyone, one review counts for all. Each member writes their own daily update; the score counts each member\x27s share of the hours.'
                  : 'Each person gets their own copy of the task, with their own steps, submission and review.'}</p>
                {isShared && (
                  <p className={`text-[11px] ${hoursOk || !(effort > 0) ? 'text-slate-500' : 'text-red-600 font-semibold'}`}>
                    {!(effort > 0) ? 'Members\x27 hours: split equally once the task has its planned hours (or steps).'
                      : <>Members' hours: {hoursSum} of {effort} h{hoursOk ? '' : ' — they must add up to the task\x27s hours'}</>}
                    {hoursTouched && <button type="button" className="ml-2 text-blue-600 underline" onClick={() => setHoursTouched(false)}>Split equally</button>}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex text-xs rounded-md border border-slate-200 overflow-hidden w-fit">
            {[['oneTime', 'One-time'], ['surprise', 'Surprise work']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setType(k)} className={`px-3 py-1 ${type === k ? (k === 'surprise' ? 'bg-purple-600 text-white' : 'bg-blue-600 text-white') : 'bg-white text-slate-600'}`}>{l}</button>
            ))}
          </div>
          {type === 'surprise' && <Input value={surpriseReason} onChange={(e) => setSurpriseReason(e.target.value)} placeholder="Why it came up unplanned (required)" />}
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="What needs doing" className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <label className="space-y-1"><span className="text-xs text-slate-500">Due</span><Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className="h-9" /></label>
            <label className="space-y-1"><span className="text-xs text-slate-500">Planned hours</span>
              <Input type="number" min={0.5} step={0.5} value={steps.length ? stepsSum : effortHours} disabled={steps.length > 0} onChange={(e) => setEffortHours(e.target.value)} className="h-9" />
            </label>
            <label className="space-y-1"><span className="text-xs text-slate-500">Priority</span>
              <select value={priority} onChange={(e) => setPriority(e.target.value)} className="h-9 w-full rounded-md border border-slate-200 px-2">{['Low', 'Medium', 'High', 'Critical'].map((p) => <option key={p}>{p}</option>)}</select>
            </label>
            <div className="space-y-1"><span className="text-xs text-slate-500">Size</span>
              <p className={`h-9 flex items-center font-semibold ${size === 'long' ? 'text-purple-700' : 'text-slate-700'}`}>{size ? `${SIZE[size]} (${effort} h)` : '–'}</p>
            </div>
          </div>

          {/* Steps */}
          <div className={`rounded-md p-2 space-y-2 ${needSteps ? 'bg-amber-50 border border-amber-200' : 'bg-slate-50'}`}>
            <p className="text-xs font-semibold text-slate-600">Steps {size === 'long' ? '(required for long work)' : '(optional)'} · each up to {settings.stepMaxDays} working days ({stepMax} h)</p>
            {needSteps && <p className="text-[11px] text-amber-800">Long work is split into small steps so it can be followed day by day.</p>}
            {steps.map((s, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <Input className="col-span-12 md:col-span-6 h-8 text-xs" value={s.title} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} placeholder={`Step ${i + 1}`} />
                <Input type="number" min={0.5} step={0.5} className={`col-span-4 md:col-span-2 h-8 text-xs ${Number(s.effortHours) > stepMax ? 'border-red-400' : ''}`} value={s.effortHours} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, effortHours: e.target.value } : x)))} placeholder="h" />
                <Input type="datetime-local" className="col-span-7 md:col-span-3 h-8 text-xs" value={s.due} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, due: e.target.value } : x)))} />
                <button type="button" className="col-span-1 text-slate-400 hover:text-red-600" onClick={() => setSteps(steps.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></button>
                {isShared && (
                  <select value={s.forPerson || ''} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, forPerson: e.target.value } : x)))} className="col-span-12 md:col-span-6 h-7 rounded-md border border-slate-200 px-2 text-[11px] text-slate-600">
                    <option value="">For: any member</option>
                    {picked.map((p) => <option key={p._id} value={p._id}>For: {p.name} only</option>)}
                  </select>
                )}
              </div>
            ))}
            <Button type="button" variant="ghost" size="sm" className="h-7 text-xs text-blue-600" onClick={() => setSteps([...steps, { title: '', effortHours: '', due }])}><Plus className="h-3.5 w-3.5 mr-1" /> Add a step</Button>
          </div>
          <label className="block space-y-1"><span className="text-xs text-slate-500">Attach a brief (optional: photo, PDF, Word, Excel; 10 MB)</span><input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" /></label>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? 'Saving…' : isShared ? `Give the shared task (${picked.length} people)` : picked.length > 1 ? `Give ${picked.length} tasks` : 'Give the task'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
