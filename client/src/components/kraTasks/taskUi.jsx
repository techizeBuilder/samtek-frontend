// Feature 25, slice 2 (client, 23 Nov 2026): helpers shared by the new Task Management screens.
import React from 'react';

export const TOP_ADMINS = ['HR-Admin', 'MIS Admin', 'Company Admin', 'Super Admin', 'Admin'];
const HEAD_ROLES = ['Manager', 'Finance Manager', 'Unit Head', 'Unit Manager'];
export const isTopAdmin = (role) => TOP_ADMINS.includes(role);
export const isHead = (role) => HEAD_ROLES.includes(role) || /Head$/.test(String(role || ''));
export const canGive = (role) => isTopAdmin(role) || isHead(role);

export const STATUS = {
  Assigned: { label: 'Not started', cls: 'bg-slate-100 text-slate-600' },
  InProgress: { label: 'In progress', cls: 'bg-blue-50 text-blue-700' },
  Submitted: { label: 'Waiting for review', cls: 'bg-amber-50 text-amber-700' },
  Rework: { label: 'Rework', cls: 'bg-red-50 text-red-700' },
  Accepted: { label: 'Accepted', cls: 'bg-emerald-50 text-emerald-700' },
  Cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-400 line-through' },
  Missed: { label: 'Missed', cls: 'bg-red-100 text-red-700' },
};
export const SIZE = { short: 'Short', medium: 'Medium', long: 'Long' };
export const TYPE = { oneTime: 'One-time', surprise: 'Surprise', routine: 'Routine' };
export const RATINGS = ['Excellent', 'Good', 'Average', 'Poor'];

export const fmtDue = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }) : '');
export const fmtWhen = fmtDue;
export const fmtTime = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }) : '');
/** Today in India, 'YYYY-MM-DD'. */
export const todayIndia = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
/** 'YYYY-MM-DDTHH:mm' in India time, for a datetime-local input. */
export const toLocalInput = (d) => new Date(new Date(d).getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 16);
/** A datetime-local value (India time) to an ISO string. */
export const fromLocalInput = (v) => (v ? new Date(`${v}:00+05:30`).toISOString() : '');

export function StatusChip({ status, overdue, t = null }) {
  const s = t?.type === 'routine' && status === 'Accepted' ? { label: t.late ? 'Done late' : 'Done', cls: t.late ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700' }
    : t?.type === 'routine' && status === 'Assigned' ? { label: 'Not yet', cls: 'bg-slate-100 text-slate-600' }
    : t?.type === 'routine' && status === 'Rework' ? { label: 'Sent back', cls: 'bg-red-50 text-red-700' }
    : STATUS[status] || STATUS.Assigned;
  return (
    <span className="inline-flex items-center gap-1">
      <span className={`text-[11px] px-1.5 py-0.5 rounded font-semibold ${s.cls}`}>{s.label}</span>
      {overdue && t?.type !== 'routine' && <span className="text-[11px] px-1.5 py-0.5 rounded font-semibold bg-red-600 text-white">Overdue</span>}
      {t?.blocker?.open && <span className="text-[11px] px-1.5 py-0.5 rounded font-semibold bg-red-50 text-red-700 border border-red-200" title={t.blocker.reason}>Blocked</span>}
    </span>
  );
}
export function Chips({ t }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <span className={`text-[10px] px-1.5 py-0.5 rounded ${t.type === 'surprise' ? 'bg-purple-50 text-purple-700' : 'bg-slate-100 text-slate-600'}`}>{TYPE[t.type]}</span>
      {t.type === 'routine'
        ? <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{t.routine?.day} · by {fmtTime(t.dueAt)}{t.routine?.needsFile ? ' · file' : ''}</span>
        : <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{SIZE[t.size]} · {t.effortHours} h</span>}
      {t.shared && <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700" title={(t.members || []).map((m) => `${m.name} ${m.hours} h`).join(', ')}>Shared · {t.members?.length || 0}{t.myHours != null && t.myHours !== t.effortHours ? ` · mine ${t.myHours} h` : ''}</span>}
      {t.needsUpdate && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Update due today</span>}
      {(t.priority === 'High' || t.priority === 'Critical') && <span className="text-[10px] px-1.5 py-0.5 rounded bg-orange-50 text-orange-700">{t.priority}</span>}
    </span>
  );
}
export function Progress({ value }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className="h-1.5 w-20 rounded bg-slate-100"><div className="h-1.5 rounded bg-blue-500" style={{ width: `${Math.min(100, value || 0)}%` }} /></div>
      <span className="text-[11px] text-slate-500 tabular-nums">{value || 0}%</span>
    </div>
  );
}
