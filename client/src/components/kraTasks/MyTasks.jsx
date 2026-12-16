// My tasks (feature 25, slices 2–3, client 23 Nov 2026): Today (routine items to tick, daily
// updates to write, due / overdue, sent back, blocked), then the person's task lists, and their KRA.
// Replaces the old My Task page on every department's menu.
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { showSmartToast } from '@/lib/toast-utils';
import { TaskList } from './TaskBoard';
import TaskDrawer, { UpdateBox } from './TaskDrawer';
import MyKraCard from '@/components/kra/MyKraCard';
import { StatusChip, Chips, fmtDue, fmtTime } from './taskUi';

export default function MyTasks() {
  const [view, setView] = useState('tasks');
  const header = (
    <div className="flex gap-1">
      {[['tasks', 'My tasks'], ['kra', 'My KRA']].map(([k, l]) => (
        <button key={k} type="button" onClick={() => setView(k)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border ${view === k ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200'}`}>{l}</button>
      ))}
    </div>
  );
  if (view === 'kra') {
    return (
      <div className="p-6 space-y-4 bg-slate-50 min-h-screen">
        <h1 className="text-2xl font-bold text-slate-900">My tasks</h1>
        {header}
        <MyKraCard />
      </div>
    );
  }
  return (
    <TaskList title="My tasks" subtitle="Your tasks, each under one of your KRAs: tick routine items, write a short update on medium and long work each day, tick the steps, then submit for review."
      scope="mine" header={header} initialTab="today"
      tabsFor={(c) => [['today', 'Today'], ['open', `Open (${c.open ?? 0})`], ['overdue', `Overdue (${c.overdue ?? 0})`], ['review', 'Waiting for review'], ['blocked', `Blocked (${c.blocked ?? 0})`], ['done', 'Done'], ['all', 'All']]}>
      <TodayPanel />
    </TaskList>
  );
}

function Section({ title, hint, children, empty }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-semibold text-slate-700">{title} {hint && <span className="text-xs font-normal text-slate-400">{hint}</span>}</p>
      {children || <p className="text-xs text-slate-400">{empty}</p>}
    </div>
  );
}

/** My tasks → Today. One request (/api/kra-tasks/today), bounded to open work and today's routine items. */
function TodayPanel() {
  const qc = useQueryClient();
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(null);
  const [files, setFiles] = useState({});
  const { data: d, refetch, isLoading } = useQuery({ queryKey: ['kra-tasks', 'today'], queryFn: () => apiRequest('GET', '/api/kra-tasks/today').then((r) => r?.data) });
  const act = async (id, path, body) => {
    setBusy(id);
    try { await apiRequest('POST', `/api/kra-tasks/${id}${path}`, body); await refetch(); qc.invalidateQueries({ queryKey: ['kra-tasks'] }); }
    catch (e) { showSmartToast(e, 'Not saved'); } finally { setBusy(null); }
  };
  const tick = (t) => {
    const f = files[t._id];
    if (f) { const fd = new FormData(); fd.append('file', f); return act(t._id, '/tick', fd); }
    return act(t._id, '/tick', {});
  };
  if (isLoading || !d) return <p className="text-sm text-slate-400 py-6 text-center">Loading…</p>;
  const row = (t) => (
    <button key={t._id} type="button" onClick={() => setOpenId(t._id)} className="w-full text-left flex flex-wrap items-center gap-2 rounded-md border border-slate-200 px-3 py-2 hover:bg-slate-50">
      {t.number ? <span className="mr-1.5 font-mono text-xs text-slate-500">T-{String(t.number).padStart(4, '0')}</span> : null}<span className="font-medium text-slate-800">{t.title}</span><Chips t={t} />
      <span className="text-xs text-slate-500">{t.kra?.name}</span>
      <span className={`ml-auto text-xs ${t.overdue ? 'text-red-600 font-semibold' : 'text-slate-500'}`}>{fmtDue(t.dueAt)}</span>
      <StatusChip status={t.status} overdue={t.overdue} t={t} />
    </button>
  );
  return (
    <div className="space-y-5 py-2">
      {d.onLeave && <p className="rounded-md bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-800">You're on leave today: no routine items or daily updates are due.</p>}
      {!d.working && !d.onLeave && <p className="rounded-md bg-slate-100 px-3 py-2 text-xs text-slate-600">Today is a day off: no routine items or daily updates are due.</p>}

      <Section title="Routine today" hint="from your KRA duties; done after the time shows as late" empty="No routine items today.">
        {d.routine.length > 0 && d.routine.map((t) => (
          <div key={t._id} className="flex flex-wrap items-center gap-2 rounded-md border border-slate-200 px-3 py-2">
            {t.number ? <span className="mr-1.5 font-mono text-xs text-slate-500">T-{String(t.number).padStart(4, '0')}</span> : null}<button type="button" onClick={() => setOpenId(t._id)} className="font-medium text-slate-800 hover:underline">{t.title}</button>
            <span className="text-xs text-slate-500">{t.kra?.name} · by {fmtTime(t.dueAt)}</span>
            <span className="ml-auto flex items-center gap-2">
              <StatusChip status={t.status} overdue={false} t={t} />
              {t.can?.tick && t.routine?.needsFile && <input type="file" className="text-xs w-44" onChange={(e) => setFiles({ ...files, [t._id]: e.target.files?.[0] || null })} />}
              {t.can?.tick && <Button size="sm" className="h-7" disabled={busy === t._id || (t.routine?.needsFile && !files[t._id])} onClick={() => tick(t)}>Mark done</Button>}
            </span>
          </div>
        ))}
      </Section>

      <Section title="Updates to write" hint="medium and long work, once each working day" empty="Nothing to write today.">
        {d.updates.length > 0 && d.updates.map((t) => (
          <div key={t._id} className="rounded-md border border-amber-200 bg-amber-50/40 px-3 py-2 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">{t.number ? <span className="mr-1.5 font-mono text-xs text-slate-500">T-{String(t.number).padStart(4, '0')}</span> : null}<button type="button" onClick={() => setOpenId(t._id)} className="font-medium text-slate-800 hover:underline">{t.title}</button><Chips t={t} /><span className="text-xs text-slate-500">{t.kra?.name}</span></div>
            <UpdateBox task={t} busy={busy === t._id} onSave={(body) => act(t._id, '/update', body)} />
          </div>
        ))}
      </Section>

      <Section title="Due today and overdue" empty="Nothing due today.">{d.due.length > 0 && d.due.map(row)}</Section>
      {d.sentBack.length > 0 && <Section title="Sent back for rework">{d.sentBack.map(row)}</Section>}
      {d.blocked.length > 0 && <Section title="Blocked" hint="the due date doesn't move by itself; ask the one who gave it">{d.blocked.map(row)}</Section>}
      {openId && <TaskDrawer id={openId} onClose={() => { setOpenId(null); refetch(); }} />}
    </div>
  );
}
