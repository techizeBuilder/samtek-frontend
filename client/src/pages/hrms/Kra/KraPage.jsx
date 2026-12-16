// KRA (feature 25, client 23 Nov 2026): HR (and the Company Admin) set each role's Key Result
// Areas — items with a weight, the target in words and routine duties with the "Track daily
// in My tasks" switch — give one person their own, and keep every version. A task (slice 2)
// always falls under the person's KRA. Server: /api/kra. Design: server/docs/client-features-2026-11/25-kra-tasks-logic.md
import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Target, Search, History, Users, Pencil, ChevronLeft, ChevronRight, UserCog } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/hooks/usePermissions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { showSmartToast } from '@/lib/toast-utils';
import KraItemsView from '@/components/kra/KraItemsView';
import KraItemsEditor from '@/components/kra/KraItemsEditor';
import { dayText, todayIndia, editableItems, itemsToSend, weightTotal } from '@/components/kra/kraUi';

const enc = encodeURIComponent;

export default function KraPage() {
  const { user } = useAuth();
  const { hasFeatureAccess } = usePermissions();
  const canEdit = user?.role === 'Company Admin' || hasFeatureAccess('hrms', 'kra', 'edit');
  const [role, setRole] = useState(null);
  const overview = useQuery({ queryKey: ['kra-roles'], queryFn: () => apiRequest('GET', '/api/kra/roles').then((r) => r?.data) });
  const deps = overview.data?.departments || [];
  useEffect(() => { if (!role && deps.length) setRole(deps[0]?.roles?.[0]?.role || null); }, [deps.length]);
  const qc = useQueryClient();
  const waiting = useQuery({ queryKey: ['kra-pending'], queryFn: () => apiRequest('GET', '/api/kra/pending').then((r) => r?.data) });
  const pending = waiting.data?.items || [];
  const canApprove = APPROVERS.includes(user?.role);
  const [reviewing, setReviewing] = useState(null);
  const decided = () => { setReviewing(null); ['kra-pending', 'kra-roles', 'kra-role', 'kra-person'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); };

  return (
    <div className="p-6 space-y-4 bg-slate-50 min-h-screen">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><Target className="h-6 w-6 text-blue-600" /> KRA</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Key Result Areas for each role: what people in it are responsible for, how much each part counts (adding up to 100%), and their routine duties.
          A person can be given their own. Every change is kept as a version from a date, so earlier tasks and months never change.
        </p>
      </div>
      <TaskSizesCard canEdit={canEdit} />
      <WaitingCard items={pending} canApprove={canApprove} onOpen={setReviewing} />
      {reviewing && <ApprovalDialog pending={reviewing} canApprove={canApprove} canEdit={canEdit} onClose={() => setReviewing(null)} onDone={decided} />}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 xl:col-span-3 bg-white rounded-xl shadow-sm p-3 space-y-3 max-h-[80vh] overflow-y-auto">
          {overview.isLoading && <p className="text-sm text-slate-400">Loading…</p>}
          {deps.map((d) => (
            <div key={d.name}>
              <p className="text-[11px] font-semibold uppercase text-slate-400 px-1">{d.name}</p>
              {d.roles.map((r) => (
                <button key={r.role} type="button" onClick={() => setRole(r.role)}
                  className={`w-full text-left rounded-md px-2 py-1.5 mt-0.5 ${role === r.role ? 'bg-blue-50 border border-blue-200' : 'hover:bg-slate-50 border border-transparent'}`}>
                  <p className="text-sm font-medium text-slate-800">{r.role}</p>
                  <p className="text-[11px] text-slate-500">
                    {r.current ? `v${r.current.version} · ${r.current.items} KRA${r.current.items === 1 ? '' : 's'}` : <span className="text-amber-600">Not set</span>}
                    {' · '}{r.people} {r.people === 1 ? 'person' : 'people'}
                    {r.ownKra > 0 && ` · ${r.ownKra} with their own`}
                    {r.upcoming && <span className="text-blue-600"> · changes {dayText(r.upcoming.effectiveFrom)}</span>}
                    {pending.some((p) => p.role === r.role) && <span className="text-amber-700 font-semibold"> · waiting for approval</span>}
                    {r.stepsNoStepWork && <span className="block text-amber-700" title="People in this role worked on production steps in the last 30 days, but Step work is not in its KRA, so those steps do not count in their score.">Did steps: add Step work?</span>}
                  </p>
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="lg:col-span-8 xl:col-span-9">
          {role ? <RolePanel key={role} role={role} canEdit={canEdit} onSaved={() => overview.refetch()} /> : <p className="text-sm text-slate-500">Pick a role.</p>}
        </div>
      </div>
    </div>
  );
}

/** Feature 25 slice 2: the task size limits (short / medium / long) and the longest step. */
function TaskSizesCard({ canEdit }) {
  const q = useQuery({ queryKey: ['kra-task-settings'], queryFn: () => apiRequest('GET', '/api/kra-tasks/settings').then((r) => r?.data) });
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const s = q.data;
  if (!s) return null;
  const save = async () => {
    setBusy(true);
    try { await apiRequest('PUT', '/api/kra-tasks/settings', f); await q.refetch(); setF(null); showSmartToast('Task sizes saved'); }
    catch (e) { showSmartToast(e, 'Not saved'); } finally { setBusy(false); }
  };
  const num = (k, step = 0.5) => <Input type="number" step={step} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} className="h-8 w-20 inline-block mx-1" />;
  return (
    <div className="bg-white rounded-xl shadow-sm p-3 text-sm">
      {!f ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-semibold text-slate-700">Task sizes</span>
          <span className="text-slate-600">Short ≤ {s.shortMaxHours} h</span>
          <span className="text-slate-600">Medium ≤ {s.mediumMaxDays} working days ({s.mediumMaxDays * s.hoursPerDay} h)</span>
          <span className="text-slate-600">Long = more, split into steps of ≤ {s.stepMaxDays} working days ({s.stepMaxDays * s.hoursPerDay} h)</span>
          <span className="text-slate-400">A working day = {s.hoursPerDay} h</span>
          <span className="text-slate-600">On time with a grace of {s.graceShortMinutes} min (short) · {s.graceMediumHours} h (medium) · {s.graceLongDays} day{s.graceLongDays === 1 ? '' : 's'} (long)</span>
          <span className="text-slate-600">Tell management after {s.escalateAfterDays ?? 3} working days overdue</span>
          {canEdit && <Button size="sm" variant="outline" className="h-7 ml-auto" onClick={() => setF({ shortMaxHours: s.shortMaxHours, mediumMaxDays: s.mediumMaxDays, hoursPerDay: s.hoursPerDay, stepMaxDays: s.stepMaxDays, graceShortMinutes: s.graceShortMinutes, graceMediumHours: s.graceMediumHours, graceLongDays: s.graceLongDays, escalateAfterDays: s.escalateAfterDays ?? 3 })}><Pencil className="h-3.5 w-3.5 mr-1" /> Change</Button>}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="font-semibold text-slate-700">Task sizes</span>
          <span>Short ≤{num('shortMaxHours')}h</span>
          <span>Medium ≤{num('mediumMaxDays')}working days</span>
          <span>A step ≤{num('stepMaxDays')}working days</span>
          <span>A working day ={num('hoursPerDay', 1)}h</span>
          <span>Grace: short{num('graceShortMinutes', 5)}min · medium{num('graceMediumHours')}h · long{num('graceLongDays')}days</span>
          <span>Tell management after{num('escalateAfterDays')}working days overdue</span>
          <span className="ml-auto flex gap-2"><Button size="sm" className="h-7" disabled={busy} onClick={save}>Save</Button><Button size="sm" variant="ghost" className="h-7" onClick={() => setF(null)}>Cancel</Button></span>
          <p className="w-full text-[11px] text-slate-400">New sizes apply to tasks given from now on; tasks already given keep their size. The grace is how late a first submission can be and still count as on time in the score (No delay).</p>
        </div>
      )}
    </div>
  );
}

function RolePanel({ role, canEdit, onSaved }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const canApprove = APPROVERS.includes(user?.role);
  const [tab, setTab] = useState('kra');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  const data = useQuery({
    queryKey: ['kra-role', role, page, q],
    queryFn: () => apiRequest('GET', `/api/kra/role/${enc(role)}?page=${page}&search=${enc(q)}`).then((r) => r?.data),
    placeholderData: keepPreviousData,
  });
  const d = data.data;
  const [editing, setEditing] = useState(null); // { items, effectiveFrom, note }
  const [asking, setAsking] = useState(null); // own-KRA people to keep / follow
  const [busy, setBusy] = useState(false);
  const [viewSet, setViewSet] = useState(null);
  const [person, setPerson] = useState(null);

  const startEdit = () => {
    const base = d?.upcoming || d?.current;
    setEditing({ items: editableItems(base?.items || []), effectiveFrom: d?.upcoming?.effectiveFrom || todayIndia(), note: '' });
  };
  const save = async (people = []) => {
    setBusy(true);
    try {
      const res = await apiRequest('PUT', `/api/kra/role/${enc(role)}`, { items: itemsToSend(editing.items), effectiveFrom: editing.effectiveFrom, note: editing.note, people });
      showSmartToast({ message: res?.data?.pending ? `${role}: sent to the Company Admin for approval. The old KRA stays until then.` : `${role}: KRA saved, from ${dayText(editing.effectiveFrom)}.` }, '');
      qc.invalidateQueries({ queryKey: ['kra-pending'] });
      setEditing(null); setAsking(null);
      qc.invalidateQueries({ queryKey: ['kra-role', role] });
      onSaved?.();
    } catch (e) { showSmartToast(e, 'Not saved'); } finally { setBusy(false); }
  };
  const trySave = () => {
    if (weightTotal(editing.items) !== 100) return showSmartToast(new Error('The weights must add up to 100%.'), 'Not saved');
    // 28 Nov 2026: a change needs a reason (the server checks too, and refuses a save that changes nothing).
    if ((d?.current || d?.upcoming || d?.history?.length) && !String(editing.note || '').trim()) return showSmartToast(new Error('Say why it changed (it is kept in the history).'), 'Not saved');
    if (d?.ownPeople?.length) return setAsking(d.ownPeople.map((p) => ({ ...p, action: 'keep' })));
    save();
  };

  if (data.isLoading) return <div className="bg-white rounded-xl shadow-sm p-4 text-sm text-slate-400">Loading…</div>;
  return (
    <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <p className="text-lg font-bold text-slate-800">{role}</p>
          <p className="text-xs text-slate-500">
            {d?.current ? `Version ${d.current.version}, from ${dayText(d.current.effectiveFrom)}${d.current.savedByName ? ` · by ${d.current.savedByName}` : ''}` : 'No KRA set yet'}
            {d?.upcoming && <span className="text-blue-600"> · version {d.upcoming.version} from {dayText(d.upcoming.effectiveFrom)}</span>}
          </p>
        </div>
        <div className="flex gap-1">
          {[['kra', 'KRA', Target], ['history', 'History', History], ['people', `People (${d?.total || 0})`, Users]].map(([k, label, Icon]) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={`px-3 py-1.5 rounded-md text-sm font-medium flex items-center gap-1 ${tab === k ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}><Icon className="h-4 w-4" /> {label}</button>
          ))}
        </div>
      </div>

      {tab === 'kra' && !editing && (
        <div className="space-y-3">
          {d?.pending && <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">A change by {d.pending.savedByName} is waiting for the Company Admin's approval (see the box above).{canApprove ? ' Saving your own change replaces it.' : ' Withdraw it to make a different one.'}</p>}
          {canEdit && (canApprove || !d?.pending) && <Button size="sm" onClick={startEdit}><Pencil className="h-4 w-4 mr-1" /> {d?.current || d?.upcoming ? 'Change the KRA' : 'Set the KRA'}</Button>}
          {d?.upcoming && (
            <div className="rounded-md border border-blue-200 bg-blue-50 p-3">
              <p className="text-sm font-semibold text-blue-800">From {dayText(d.upcoming.effectiveFrom)} (version {d.upcoming.version}){d.upcoming.note ? `: ${d.upcoming.note}` : ''}</p>
              <div className="mt-2"><KraItemsView items={d.upcoming.items} compact /></div>
            </div>
          )}
          {d?.current ? <KraItemsView items={d.current.items} /> : !d?.upcoming && <p className="text-sm text-slate-500">Nobody in this role has a KRA yet{canEdit ? ': set it above.' : '.'}</p>}
        </div>
      )}
      {tab === 'kra' && editing && (
        <div className="space-y-3">
          <KraItemsEditor items={editing.items} onChange={(items) => setEditing((e) => ({ ...e, items }))} minDate={editing.effectiveFrom} allowStepWork={!!d?.stepWorkAllowed} />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-slate-100 pt-3">
            <label className="space-y-1">
              <span className="text-xs text-slate-500">Applies from (never earlier than today)</span>
              <Input type="date" min={todayIndia()} value={editing.effectiveFrom} onChange={(e) => setEditing((x) => ({ ...x, effectiveFrom: e.target.value }))} />
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="text-xs text-slate-500">Why it changed (kept in the history{d?.current || d?.upcoming || d?.history?.length ? '; required' : ''})</span>
              <Input value={editing.note} onChange={(e) => setEditing((x) => ({ ...x, note: e.target.value }))} placeholder="e.g. Added customer relationship; less weight on reporting" />
            </label>
          </div>
          <div className="flex gap-2">
            <Button onClick={trySave} disabled={busy}>{busy ? 'Saving…' : canApprove ? 'Save as a new version' : 'Send for approval'}</Button>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <table className="w-full text-sm">
          <thead><tr className="bg-slate-50 text-xs text-slate-500 uppercase"><th className="text-left px-3 py-2">Version</th><th className="text-left px-3 py-2">From</th><th className="text-left px-3 py-2">Why</th><th className="text-left px-3 py-2">By</th><th className="px-3 py-2" /></tr></thead>
          <tbody>
            {(d?.history || []).length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-xs text-slate-400">No versions yet.</td></tr>}
            {(d?.history || []).map((h) => (
              <tr key={h._id} className="border-t border-slate-100">
                <td className="px-3 py-2 font-medium">v{h.version}<ApprovalChip status={h.status} reason={h.reason} /></td>
                <td className="px-3 py-2 text-xs">{dayText(h.effectiveFrom)}</td>
                <td className="px-3 py-2 text-xs text-slate-600">{h.note || '–'}</td>
                <td className="px-3 py-2 text-xs text-slate-500">{h.savedByName}</td>
                <td className="px-3 py-2 text-right"><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setViewSet(h._id)}>Open</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === 'people' && (
        <div className="space-y-2">
          <div className="relative w-64"><Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name" className="pl-8 h-9" /></div>
          <table className="w-full text-sm">
            <tbody>
              {(d?.people || []).length === 0 && <tr><td className="px-3 py-6 text-center text-xs text-slate-400">Nobody in this role.</td></tr>}
              {(d?.people || []).map((p) => (
                <tr key={p._id} className="border-t border-slate-100">
                  <td className="px-3 py-2"><p className="font-medium text-slate-800">{p.name}</p><p className="text-[11px] text-slate-400">{p.employeeId}</p></td>
                  <td className="px-3 py-2 text-xs">{p.ownKra ? <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold">Their own KRA</span> : <span className="text-slate-500">The role's KRA</span>}</td>
                  <td className="px-3 py-2 text-right"><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setPerson(p)}><UserCog className="h-3.5 w-3.5 mr-1" /> Open</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {d && d.total > d.limit && (
            <div className="flex items-center justify-end gap-2 text-xs">
              <Button size="sm" variant="outline" className="h-7" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
              <span>Page {page} of {Math.ceil(d.total / d.limit)}</span>
              <Button size="sm" variant="outline" className="h-7" disabled={page >= Math.ceil(d.total / d.limit)} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          )}
        </div>
      )}

      {asking && (
        <Dialog open onOpenChange={(v) => !v && !busy && setAsking(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle>These people have their own KRA</DialogTitle></DialogHeader>
            <p className="text-xs text-slate-500">From {dayText(editing?.effectiveFrom)}, should each keep their own, or follow the role's new KRA?</p>
            <div className="space-y-2">
              {asking.map((p, i) => (
                <div key={p._id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium">{p.name}</span>
                  <select value={p.action} onChange={(e) => setAsking(asking.map((x, j) => (j === i ? { ...x, action: e.target.value } : x)))} className="h-8 rounded-md border border-slate-200 px-2 text-xs">
                    <option value="keep">Keep their own</option>
                    <option value="follow">Follow the role's new KRA</option>
                  </select>
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAsking(null)} disabled={busy}>Back</Button>
              <Button onClick={() => save(asking.map((p) => ({ person: p._id, action: p.action })))} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {viewSet && <VersionDialog setId={viewSet} onClose={() => setViewSet(null)} />}
      {person && <PersonKraDialog personId={person._id} canEdit={canEdit} onClose={() => setPerson(null)} onSaved={() => { qc.invalidateQueries({ queryKey: ['kra-role', role] }); onSaved?.(); }} />}
    </div>
  );
}

// ── Feature 46 (8 Dec 2026): a change by HR applies only once the Company Admin approves it ──
const APPROVERS = ['Company Admin', 'Super Admin', 'Superadmin'];
const STATUS_CHIP = { pending: ['Waiting for approval', 'bg-amber-50 text-amber-700'], rejected: ['Rejected', 'bg-red-50 text-red-700'], withdrawn: ['Withdrawn', 'bg-slate-100 text-slate-500'] };
function ApprovalChip({ status, reason }) {
  const c = STATUS_CHIP[status];
  if (!c) return null;
  return <span className={`ml-1 text-[10px] px-1.5 py-0.5 rounded font-semibold ${c[1]}`} title={reason || ''}>{c[0]}{status === 'rejected' && reason ? `: ${reason}` : ''}</span>;
}
const targetOf = (p) => (p.scope === 'person' ? `${p.personName} (their own KRA)` : `${p.role} (role)`);

function WaitingCard({ items, canApprove, onOpen }) {
  if (!items.length) return null;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1">
      <p className="text-sm font-semibold text-amber-800">Waiting for the Company Admin's approval ({items.length})</p>
      <p className="text-xs text-amber-700">The old KRA stays in force until it is approved.</p>
      {items.map((p) => (
        <div key={p._id} className="flex flex-wrap items-center gap-2 rounded-md bg-white border border-amber-100 px-3 py-1.5 text-sm">
          <span className="font-medium text-slate-800">{targetOf(p)}</span>
          <span className="text-xs text-slate-500">by {p.savedByName} · from {dayText(p.effectiveFrom)}{p.note ? ` · ${p.note}` : ''}</span>
          <Button size="sm" variant="outline" className="ml-auto h-7 text-xs" onClick={() => onOpen(p)}>{canApprove ? 'Review' : 'Open'}</Button>
        </div>
      ))}
    </div>
  );
}

function ApprovalDialog({ pending: p, canApprove, canEdit, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = async (what, body, message) => {
    setBusy(true);
    try { await apiRequest('POST', `/api/kra/version/${p._id}/${what}`, body); showSmartToast({ message }, ''); onDone(); }
    catch (e) { showSmartToast(e, 'Not saved'); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{targetOf(p)}</DialogTitle></DialogHeader>
        <p className="text-xs text-slate-500">Changed by {p.savedByName}, to apply from {dayText(p.effectiveFrom)}.{p.note ? ` Why: ${p.note}` : ''}{p.followCount ? ` ${p.followCount} with their own KRA will follow the role.` : ''}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div><p className="text-xs font-semibold text-slate-500 uppercase mb-1">Now</p>{p.current.length ? <KraItemsView items={p.current} compact /> : <p className="text-sm text-slate-400">No KRA yet.</p>}</div>
          <div className="rounded-md border border-amber-200 p-2"><p className="text-xs font-semibold text-amber-700 uppercase mb-1">Proposed</p>{p.followsRole ? <p className="text-sm text-slate-600">Back to the role's KRA.</p> : <KraItemsView items={p.items} compact />}</div>
        </div>
        {rejecting && <Input placeholder="Why is it rejected?" value={reason} onChange={(e) => setReason(e.target.value)} />}
        <DialogFooter>
          {canEdit && !canApprove && <Button variant="outline" disabled={busy} onClick={() => act('withdraw', {}, 'Withdrawn.')}>Withdraw</Button>}
          {canApprove && !rejecting && <Button variant="outline" className="text-red-600" disabled={busy} onClick={() => setRejecting(true)}>Reject</Button>}
          {canApprove && rejecting && <Button variant="outline" className="text-red-600" disabled={busy || reason.trim().length < 3} onClick={() => act('reject', { reason }, 'Rejected.')}>Confirm reject</Button>}
          {canApprove && <Button disabled={busy} onClick={() => act('approve', {}, 'Approved.')}>Approve</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function VersionDialog({ setId, onClose }) {
  const v = useQuery({ queryKey: ['kra-version', setId], queryFn: () => apiRequest('GET', `/api/kra/version/${setId}`).then((r) => r?.data) });
  const s = v.data;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{s ? `Version ${s.version}, from ${dayText(s.effectiveFrom)}` : 'Loading…'}</DialogTitle></DialogHeader>
        {s?.note && <p className="text-xs text-slate-500">Why: {s.note} · by {s.savedByName}</p>}
        {s && (s.followsRole ? <p className="text-sm text-slate-600">Back to the role's KRA from this date.</p> : <KraItemsView items={s.items} />)}
      </DialogContent>
    </Dialog>
  );
}

/** One person: their KRA now (role's or their own), the next change, their own history; HR can give them their own or put them back on the role's. */
function PersonKraDialog({ personId, canEdit, onClose, onSaved }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const canApprove = APPROVERS.includes(user?.role);
  const q = useQuery({ queryKey: ['kra-person', personId], queryFn: () => apiRequest('GET', `/api/kra/person/${personId}`).then((r) => r?.data) });
  const d = q.data;
  const [editing, setEditing] = useState(null);
  const [follow, setFollow] = useState(null); // { effectiveFrom, note }
  const [busy, setBusy] = useState(false);
  const [viewSet, setViewSet] = useState(null);
  const send = async (body) => {
    setBusy(true);
    try {
      const res = await apiRequest('PUT', `/api/kra/person/${personId}`, body);
      showSmartToast({ message: res?.data?.approval?.status === 'pending' ? `${d.person.name}: sent to the Company Admin for approval.` : `${d.person.name}: saved, from ${dayText(body.effectiveFrom)}.` }, '');
      qc.invalidateQueries({ queryKey: ['kra-pending'] });
      setEditing(null); setFollow(null);
      qc.invalidateQueries({ queryKey: ['kra-person', personId] });
      onSaved?.();
    } catch (e) { showSmartToast(e, 'Not saved'); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{d ? `${d.person.name} · ${d.person.role}` : 'Loading…'}</DialogTitle></DialogHeader>
        {d && !editing && !follow && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              {d.now ? (d.now.source === 'own' ? `Their own KRA, version ${d.now.set.version}, from ${dayText(d.now.set.effectiveFrom)}` : `The ${d.person.role} KRA (version ${d.now.set.version})`) : 'No KRA yet: their role has none set.'}
            </p>
            {d.upcoming && <p className="text-xs text-blue-700">Changes from {dayText(d.upcoming.effectiveFrom)}: {d.upcoming.followsRole ? 'back to the role\'s KRA' : d.upcoming.source === 'own' ? 'their own KRA' : `the role's version ${d.upcoming.version}`}.</p>}
            {d.pending && <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">A change by {d.pending.savedByName} is waiting for the Company Admin's approval.</p>}
            {d.now && <KraItemsView items={d.now.items} />}
            {canEdit && (canApprove || !d.pending) && (
              <div className="flex gap-2 flex-wrap">
                <Button size="sm" onClick={() => setEditing({ items: editableItems(d.now?.items || []), effectiveFrom: todayIndia(), note: '' })}>
                  <Pencil className="h-4 w-4 mr-1" /> {d.now?.source === 'own' ? 'Change their own KRA' : 'Give them their own KRA'}
                </Button>
                {d.now?.source === 'own' && <Button size="sm" variant="outline" onClick={() => setFollow({ effectiveFrom: todayIndia(), note: '' })}>Back to the role's KRA</Button>}
              </div>
            )}
            {d.ownHistory?.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-1">Their own versions</p>
                {d.ownHistory.map((h) => (
                  <button key={h._id} type="button" onClick={() => setViewSet(h._id)} className="block w-full text-left text-xs text-slate-600 hover:bg-slate-50 rounded px-2 py-1">
                    v{h.version} · from {dayText(h.effectiveFrom)} · {h.followsRole ? 'back to the role\'s KRA' : `${h.items} KRAs`}{h.note ? ` · ${h.note}` : ''} · {h.savedByName}<ApprovalChip status={h.status} reason={h.reason} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {d && editing && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">Starts from what they have now. Their own KRA replaces the role's for them, from the date below.</p>
            <KraItemsEditor items={editing.items} onChange={(items) => setEditing((e) => ({ ...e, items }))} minDate={editing.effectiveFrom} allowStepWork={!!d?.stepWorkAllowed} />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="space-y-1"><span className="text-xs text-slate-500">Applies from</span><Input type="date" min={todayIndia()} value={editing.effectiveFrom} onChange={(e) => setEditing((x) => ({ ...x, effectiveFrom: e.target.value }))} /></label>
              <label className="space-y-1 md:col-span-2"><span className="text-xs text-slate-500">Why</span><Input value={editing.note} onChange={(e) => setEditing((x) => ({ ...x, note: e.target.value }))} placeholder="e.g. Covers customer relationship while Asha is away" /></label>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button>
              <Button disabled={busy || weightTotal(editing.items) !== 100} onClick={() => send({ items: itemsToSend(editing.items), effectiveFrom: editing.effectiveFrom, note: editing.note })}>{busy ? 'Saving…' : canApprove ? 'Save their KRA' : 'Send for approval'}</Button>
            </DialogFooter>
          </div>
        )}
        {d && follow && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">From this date, {d.person.name} follows the {d.person.role} KRA again. Their own versions stay in the history.</p>
            <label className="space-y-1 block w-56"><span className="text-xs text-slate-500">From</span><Input type="date" min={todayIndia()} value={follow.effectiveFrom} onChange={(e) => setFollow((x) => ({ ...x, effectiveFrom: e.target.value }))} /></label>
            <DialogFooter>
              <Button variant="outline" onClick={() => setFollow(null)} disabled={busy}>Cancel</Button>
              <Button disabled={busy} onClick={() => send({ followsRole: true, effectiveFrom: follow.effectiveFrom })}>{busy ? 'Saving…' : 'Back to the role\'s KRA'}</Button>
            </DialogFooter>
          </div>
        )}
        {viewSet && <VersionDialog setId={viewSet} onClose={() => setViewSet(null)} />}
      </DialogContent>
    </Dialog>
  );
}
