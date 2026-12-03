// Company Settings → Email (feature 37, 1 Dec 2026): the company's own department mailboxes. Every
// email the app sends for this company goes from the mailbox of its department (quotations from
// Sales, POs from Purchase, …). Moved here from Super Admin → Settings → SMTP, where one set served
// every company. Passwords never come back from the server: an edit with the password left blank
// keeps the saved one. docs/client-features-2026-12/37-settings-to-company-admin-logic.md
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Mail, Save, Trash2, Eye, EyeOff, Pencil, X } from 'lucide-react';
import { adminSettingsApi } from '@/api/adminSettingsApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';

const DEPARTMENTS = [
  { value: 'SALES', label: 'Sales', use: 'quotations, meeting invites' },
  { value: 'ACCOUNTS', label: 'Accounts', use: 'payment reminders' },
  { value: 'PURCHASE', label: 'Purchase', use: 'POs, quotation requests, RFQs, QC results to vendors' },
  { value: 'HR', label: 'HR', use: 'tasks, training' },
  { value: 'INFO', label: 'Info (support)', use: 'complaint / service emails' },
  { value: 'CASH_ACCESS', label: 'Cash Access', use: 'the Cash Access OTP' },
];
const labelOf = (d) => DEPARTMENTS.find((x) => x.value === d)?.label || d;
const EMPTY = { department: '', provider: 'Gmail', mailServer: 'smtp.gmail.com', port: 587, email: '', password: '' };

export default function EmailSettings() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null); // the mailbox being edited (null = adding)
  const [showPass, setShowPass] = useState(false);
  const { data, isLoading, error } = useQuery({ queryKey: ['company-smtp'], queryFn: () => adminSettingsApi.getSmtp(), refetchOnMount: 'always' });
  const list = (data?.smtp || []).filter(Boolean);
  const reset = () => { setForm(EMPTY); setEditingId(null); setShowPass(false); };
  const after = (title) => ({
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['company-smtp'] }); toast({ title }); reset(); },
    onError: (e) => toast({ title: 'Not saved', description: e.message, variant: 'destructive' }),
  });
  const addM = useMutation({ mutationFn: (b) => adminSettingsApi.addSmtp(b), ...after('Mailbox added') });
  const updM = useMutation({ mutationFn: ({ id, body }) => adminSettingsApi.updateSmtp(id, body), ...after('Mailbox saved') });
  const delM = useMutation({ mutationFn: (id) => adminSettingsApi.deleteSmtp(id), ...after('Mailbox removed') });
  const busy = addM.isPending || updM.isPending || delM.isPending;

  const startEdit = (m) => {
    setEditingId(m._id);
    setForm({ department: m.department, provider: m.provider || 'Gmail', mailServer: m.mailServer || '', port: m.port || 587, email: m.email || '', password: '' });
  };
  const save = () => {
    if (editingId) updM.mutate({ id: editingId, body: form });
    else addM.mutate(form);
  };

  if (isLoading) return <p className="text-sm text-slate-400">Loading…</p>;
  if (error) return <p className="text-sm text-red-600">{error.message}</p>;

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">One mailbox per department. Every email the system sends for your company goes from its department's mailbox; a department without one can't send email until it's set here.</p>

      <div className="space-y-3 rounded-lg border border-slate-200 p-4">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Mail className="h-4 w-4" /> {editingId ? `Edit the ${labelOf(form.department)} mailbox` : 'Add a mailbox'}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-slate-600">Department
            <select className="h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-sm" value={form.department} disabled={!!editingId}
              onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}>
              <option value="">Choose…</option>
              {DEPARTMENTS.map((d) => {
                const taken = !editingId && list.some((m) => m.department === d.value);
                return <option key={d.value} value={d.value} disabled={taken}>{d.label}{taken ? ' (already set: edit it below)' : ''}</option>;
              })}
            </select>
          </label>
          <div className="space-y-1 text-xs text-slate-600">Provider
            <div className="flex h-9 items-center gap-4">
              {['Gmail', 'Other'].map((p) => (
                <label key={p} className="flex items-center gap-1.5 text-sm">
                  <input type="radio" checked={form.provider === p} onChange={() => setForm((f) => ({ ...f, provider: p, mailServer: p === 'Gmail' ? 'smtp.gmail.com' : f.mailServer }))} /> {p}
                </label>
              ))}
            </div>
          </div>
          <label className="space-y-1 text-xs text-slate-600">Mail server
            <Input value={form.mailServer} onChange={(e) => setForm((f) => ({ ...f, mailServer: e.target.value }))} placeholder="smtp.gmail.com" />
          </label>
          <label className="space-y-1 text-xs text-slate-600">Port
            <Input type="number" value={form.port} onChange={(e) => setForm((f) => ({ ...f, port: parseInt(e.target.value, 10) || 587 }))} />
          </label>
          <label className="space-y-1 text-xs text-slate-600">Email
            <Input value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="e.g. purchase@yourcompany.com" />
          </label>
          <label className="space-y-1 text-xs text-slate-600">Password {editingId && <span className="text-slate-400">(saved: leave blank to keep it)</span>}
            <div className="relative">
              <Input type={showPass ? 'text' : 'password'} className="pr-9" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                placeholder={editingId ? '••••••••' : 'App password'} autoComplete="new-password" />
              <button type="button" onClick={() => setShowPass((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400">{showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
            </div>
          </label>
        </div>
        <div className="flex gap-2">
          <Button size="sm" disabled={busy || !form.department || !form.email || (!editingId && !form.password)} onClick={save}>
            <Save className="mr-1 h-4 w-4" />{editingId ? 'Save' : 'Add'}
          </Button>
          {editingId && <Button size="sm" variant="outline" onClick={reset}><X className="mr-1 h-4 w-4" />Cancel</Button>}
        </div>
      </div>

      <div className="space-y-2">
        {list.length === 0 && <p className="text-sm italic text-slate-400">No mailboxes yet: your company can't send email.</p>}
        {list.map((m) => (
          <div key={m._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
            <div className="min-w-0 text-sm">
              <span className="font-semibold text-slate-800">{labelOf(m.department)}</span>
              <span className="ml-2 text-slate-600">{m.email}</span>
              <span className="ml-2 text-xs text-slate-400">{m.mailServer}:{m.port}{m.passwordSet ? ' · password saved' : ' · no password'}</span>
              <p className="text-[11px] text-slate-400">Used for {DEPARTMENTS.find((d) => d.value === m.department)?.use || 'its emails'}</p>
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Edit" onClick={() => startEdit(m)}><Pencil className="h-3.5 w-3.5" /></Button>
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-500" title="Remove" disabled={busy}
                onClick={() => { if (window.confirm(`Remove the ${labelOf(m.department)} mailbox? Its emails stop until a new one is added.`)) delM.mutate(m._id); }}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
