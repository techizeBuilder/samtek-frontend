import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2, X, Search } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SIZE, toLocalInput, fromLocalInput } from './taskUi';

// Feature 25, slice 2: giving a task. Each person's KRA is picked from THEIR KRA items only
// (the server checks too). Size follows the planned hours; long work must be split into steps
// of at most 2 working days (HR's settings).
export default function TaskForm({ onClose, onDone }) {
  const [picked, setPicked] = useState([]); // [{ _id, name, kraItemId, items: [...]|null, error }]
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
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
  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 300); return () => clearTimeout(t); }, [search]);

  const settings = useQuery({ queryKey: ['kra-task-settings'], queryFn: () => apiRequest('GET', '/api/kra-tasks/settings').then((r) => r?.data) }).data
    || { shortMaxHours: 4, mediumMaxDays: 5, hoursPerDay: 8, stepMaxDays: 2 };
  const people = useQuery({ queryKey: ['kra-task-people', q], queryFn: () => apiRequest('GET', `/api/kra-tasks/people?search=${encodeURIComponent(q)}&limit=8`).then((r) => r?.data), enabled: q.length > 0 });

  const addPerson = async (p) => {
    if (picked.some((x) => x._id === p._id)) return;
    setPicked((list) => [...list, { ...p, kraItemId: '', items: null }]);
    setSearch('');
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

  const submit = async () => {
    setError('');
    if (!picked.length) return setError('Pick who the task is for.');
    const missing = picked.find((p) => !p.kraItemId);
    if (missing) return setError(`Pick ${missing.name}'s KRA for this task.`);
    if (needSteps) return setError(`Long work must be split into steps of up to ${settings.stepMaxDays} working days (${stepMax} h).`);
    const body = {
      assignments: picked.map((p) => ({ person: p._id, kraItemId: p.kraItemId })),
      type, surpriseReason, title, description, priority, effortHours: effort, dueAt: fromLocalInput(due),
      steps: steps.map((s) => ({ title: s.title, effortHours: Number(s.effortHours), dueAt: fromLocalInput(s.due) })),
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
            <span className="text-xs text-slate-500">For (one task each; each person's own KRA)</span>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a person" className="pl-8 h-9" />
              {q && (people.data?.people || []).length > 0 && (
                <div className="absolute z-10 mt-1 w-full rounded-md border border-slate-200 bg-white shadow-lg max-h-56 overflow-y-auto">
                  {people.data.people.map((p) => (
                    <button key={p._id} type="button" onClick={() => addPerson(p)} className="w-full text-left px-3 py-1.5 hover:bg-slate-50">
                      <span className="font-medium">{p.name}</span> <span className="text-xs text-slate-400">{p.role}{p.department ? ` · ${p.department}` : ''}</span>
                    </button>
                  ))}
                </div>
              )}
              {q && people.data && !people.data.people.length && <p className="text-xs text-slate-400 mt-1">Nobody found you can give a task to.</p>}
            </div>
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
                <button type="button" onClick={() => setPicked((list) => list.filter((x) => x._id !== p._id))} className="text-slate-400 hover:text-red-600"><X className="h-4 w-4" /></button>
              </div>
            ))}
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
              </div>
            ))}
            <Button type="button" variant="ghost" size="sm" className="h-7 text-xs text-blue-600" onClick={() => setSteps([...steps, { title: '', effortHours: '', due }])}><Plus className="h-3.5 w-3.5 mr-1" /> Add a step</Button>
          </div>
          <label className="block space-y-1"><span className="text-xs text-slate-500">Attach a brief (optional: photo, PDF, Word, Excel; 10 MB)</span><input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" /></label>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? 'Saving…' : picked.length > 1 ? `Give ${picked.length} tasks` : 'Give the task'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
