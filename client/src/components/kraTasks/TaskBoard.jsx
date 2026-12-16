// Task Management (feature 25, slice 2, client 23 Nov 2026): every task is under one of the
// person's KRA items. Heads see their department; HR and the top admins see everyone.
// Server: /api/kra-tasks. Design: server/docs/client-features-2026-11/25-kra-tasks-logic.md
import React, { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useSearch } from 'wouter';
import { Plus, Search, ListChecks, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/hooks/usePermissions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import TaskForm from './TaskForm';
import TaskDrawer from './TaskDrawer';
import TaskReports from './TaskReports'; // slice 4
import { StatusChip, Chips, Progress, fmtDue, fmtTime, todayIndia, isTopAdmin, isHead, canGive, TYPE } from './taskUi';

// Feature 33 (25 Nov 2026): the Task Management switch, in any module that has the page (the server
// checks the same: services/kraTasks/taskAccess.js). The Company Admin and a Super Admin by role.
const TASK_MODULES = ['hrms', 'production', 'packing', 'dispatches', 'sales', 'accounts', 'rnd', 'Store', 'store', 'quality-control', 'complaints', 'marketing'];

export default function TaskBoard() {
  const { user } = useAuth();
  const { hasFeatureAccess } = usePermissions();
  const role = user?.role;
  const byRole = role === 'Company Admin' || role === 'Super Admin' || role === 'Superadmin';
  const may = (action) => byRole || TASK_MODULES.some((m) => hasFeatureAccess(m, 'taskManagement', action));
  // Feature 46: "My team" = the people whose reporting manager is me, in any department.
  const team = useQuery({ queryKey: ['kra-tasks-my-team'], queryFn: () => apiRequest('GET', '/api/kra-tasks/my-team').then((r) => r?.data) });
  const reports = team.data?.reports || 0;
  const teamScope = reports ? [['reports', `My team (${reports} reporting to me)`]] : [];
  // A Manager's own people come first; a department head still opens on the department.
  const deptScope = isHead(role) ? [['team', 'My department']] : [];
  const scopes = [...(isTopAdmin(role) ? [['all', 'Everyone']] : []), ...(role === 'Manager' ? [...teamScope, ...deptScope] : [...deptScope, ...teamScope]), ['given', 'Given by me']];
  const [picked, setScope] = useState(null);
  const scope = picked || scopes[0]?.[0] || 'given';
  if (!may('view')) {
    return (
      <div className="p-6 bg-slate-50 min-h-screen">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><ListChecks className="h-6 w-6 text-blue-600" /> Task Management</h1>
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Task Management isn't switched on for you. Ask HR or the Company Admin. Your own tasks are under My tasks.
        </p>
      </div>
    );
  }
  if (team.isLoading) return <div className="p-6 text-sm text-slate-400">Loading…</div>;
  return <TaskList title="Task Management" subtitle="Every task is under one of the person's KRA items. Long work is split into small steps so it can be followed day by day."
    scope={scope} scopes={scopes} onScope={setScope} canCreate={canGive(role) && may('add')} showPerson withReports={canGive(role)} />;
}

/** A paged task list with tabs and filters; shared by Task Management and My tasks. */
export function TaskList({ title, subtitle, scope, scopes = [], onScope, canCreate = false, showPerson = false, tabsFor = null, header = null, initialTab = 'open', children = null, withReports = false }) {
  const [tab, setTab] = useState(initialTab);
  const [day, setDay] = useState(todayIndia());
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [department, setDepartment] = useState(''); // Everyone, one department (30 Nov 2026)
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);
  // A bell opens its task here (?task=<id>, 30 Nov 2026), also when the page is already open.
  const qs = useSearch();
  useEffect(() => { const id = new URLSearchParams(qs).get('task'); if (id) setOpenId(id); }, [qs]);
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => { setPage(1); }, [tab, scope, type, day, department]);
  const dept = scope === 'all' ? department : '';
  const list = useQuery({
    queryKey: ['kra-tasks', scope, tab, q, type, page, tab === 'routine' ? day : '', dept],
    queryFn: () => apiRequest('GET', `/api/kra-tasks?scope=${scope}&tab=${tab}&search=${encodeURIComponent(q)}&type=${tab === 'routine' ? '' : type}&page=${page}${dept ? `&department=${dept}` : ''}${tab === 'routine' ? `&day=${day}&limit=100` : ''}`).then((r) => r?.data),
    placeholderData: keepPreviousData, // on Today it only fills the tab counts
  });
  const d = list.data, c = d?.counts || {};
  const routineTab = scope === 'team' || scope === 'all' || scope === 'reports';
  const tabs = (typeof tabsFor === 'function' ? tabsFor(c) : tabsFor) || [['open', `Open (${c.open ?? 0})`], ['review', `To review (${c.review ?? 0})`], ['overdue', `Overdue (${c.overdue ?? 0})`], ['noUpdate', `No update today (${c.noUpdate ?? 0})`], ['blocked', `Blocked (${c.blocked ?? 0})`], ...(routineTab ? [['routine', 'Routine']] : []), ['done', 'Done'], ['all', 'All'], ...(withReports ? [['reports', 'Reports']] : [])];
  useEffect(() => { if (tab === 'routine' && !routineTab && !tabsFor) setTab('open'); }, [routineTab]);
  const pages = (x) => Math.max(1, Math.ceil((x?.total || 0) / (x?.limit || 20)));
  const cur = d;

  return (
    <div className="p-6 space-y-4 bg-slate-50 min-h-screen">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><ListChecks className="h-6 w-6 text-blue-600" /> {title}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        {canCreate && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4 mr-1" /> New task</Button>}
      </div>
      {header}
      <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {scopes.length > 1 && (
            <select value={scope} onChange={(e) => onScope(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 text-sm">
              {scopes.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          )}
          {scope === 'all' && (d?.departments || []).length > 0 && tab !== 'reports' && (
            <select value={department} onChange={(e) => setDepartment(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 text-sm">
              <option value="">All departments</option>
              {d.departments.map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}
            </select>
          )}
          <div className="flex flex-wrap gap-1">
            {tabs.map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} className={`px-3 py-1.5 rounded-md text-sm font-medium ${tab === k ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{l}</button>)}
          </div>
          {tab === 'routine' && (
            <div className="ml-auto flex gap-2 items-center">
              <span className="text-xs text-slate-500">Day</span>
              <Input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="h-9 w-40" />
              <div className="relative"><Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search duty or person" className="pl-8 h-9 w-48" /></div>
            </div>
          )}
          {tab !== 'routine' && tab !== 'today' && tab !== 'reports' && (
            <div className="ml-auto flex gap-2">
              <select value={type} onChange={(e) => setType(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 text-sm"><option value="">All types</option>{Object.entries(TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <div className="relative"><Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title or person" className="pl-8 h-9 w-56" /></div>
            </div>
          )}
        </div>
        <div className="overflow-x-auto">
          {tab === 'today' ? children : tab === 'reports' ? <TaskReports /> : tab === 'routine' ? (
            <table className="w-full text-sm">
              <thead><tr className="bg-slate-50 text-xs text-slate-500 uppercase"><th className="text-left px-3 py-2">Person</th><th className="text-left px-3 py-2">Routine duty</th><th className="text-left px-3 py-2">KRA</th><th className="text-left px-3 py-2">Due by</th><th className="text-left px-3 py-2">State</th></tr></thead>
              <tbody>
                {!list.isLoading && (d?.items || []).length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-xs text-slate-400">No routine items on this day. They are made each working day from the KRA duties HR marks "Track daily".</td></tr>}
                {(d?.items || []).map((t) => (
                  <tr key={t._id} className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => setOpenId(t._id)}>
                    <td className="px-3 py-2 text-xs font-medium">{t.personName}</td>
                    <td className="px-3 py-2">{t.title}{t.routine?.needsFile && <span className="ml-1 text-[10px] text-slate-400">(file)</span>}</td>
                    <td className="px-3 py-2 text-xs text-slate-700">{t.kra?.name}</td>
                    <td className="px-3 py-2 text-xs">{fmtTime(t.dueAt)}</td>
                    <td className="px-3 py-2"><StatusChip status={t.status} overdue={false} t={t} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="bg-slate-50 text-xs text-slate-500 uppercase"><th className="text-left px-3 py-2">Task</th>{showPerson && <th className="text-left px-3 py-2">For</th>}<th className="text-left px-3 py-2">KRA</th><th className="text-left px-3 py-2">Progress</th><th className="text-left px-3 py-2">Due</th><th className="text-left px-3 py-2">Status</th></tr></thead>
              <tbody>
                {list.isLoading && <tr><td colSpan={6} className="px-3 py-6 text-center text-xs text-slate-400">Loading…</td></tr>}
                {!list.isLoading && (d?.items || []).length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-xs text-slate-400">Nothing here.</td></tr>}
                {(d?.items || []).map((t) => (
                  <tr key={t._id} className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => setOpenId(t._id)}>
                    <td className="px-3 py-2"><p className="font-medium text-slate-800">{t.number ? <span className="mr-1.5 font-mono text-xs text-slate-500">T-{String(t.number).padStart(4, '0')}</span> : null}{t.title}</p><Chips t={t} /></td>
                    {showPerson && <td className="px-3 py-2 text-xs">{t.shared
                      ? <><p className="font-medium">{(t.members || []).slice(0, 2).map((m) => m.name).join(', ')}{(t.members || []).length > 2 ? ` +${t.members.length - 2}` : ''}</p><p className="text-indigo-600">shared task</p></>
                      : <><p className="font-medium">{t.personName}</p><p className="text-slate-400">{t.department?.name}</p></>}</td>}
                    <td className="px-3 py-2 text-xs text-slate-700">{t.shared && showPerson ? [...new Set((t.members || []).map((m) => m.kraName))].join(' · ') : t.kra?.name}</td>
                    <td className="px-3 py-2">{t.steps?.length ? <Progress value={t.progress} /> : <span className="text-[11px] text-slate-400">no steps</span>}</td>
                    <td className={`px-3 py-2 text-xs whitespace-nowrap ${t.overdue ? 'text-red-600 font-semibold' : ''}`}>{fmtDue(t.dueAt)}</td>
                    <td className="px-3 py-2"><StatusChip status={t.status} overdue={t.overdue} t={t} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {tab !== 'today' && tab !== 'reports' && pages(cur) > 1 && (
          <div className="flex items-center justify-end gap-2 text-xs">
            <Button size="sm" variant="outline" className="h-7" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <span>Page {page} of {pages(cur)}</span>
            <Button size="sm" variant="outline" className="h-7" disabled={page >= pages(cur)} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        )}
      </div>
      {creating && <TaskForm onClose={() => setCreating(false)} onDone={() => { setCreating(false); list.refetch(); }} />}
      {openId && <TaskDrawer id={openId} onClose={() => { setOpenId(null); list.refetch(); }} />}
    </div>
  );
}
