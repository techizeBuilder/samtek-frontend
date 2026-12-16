// Feature 62 (15 Dec 2026): Marketing → Agencies (and Company Admin → Agencies). The agency, its campaigns' ERP figures,
// its monthly scope and delivery (library lines counted from approved files marked with them; others ticked by hand),
// what was given to it, and the exit (only when everything is back, or with a written reason).
// Server: /api/marketing/agencies (services/marketing/agencies.js).
// server/docs/client-features-2026-12/62-marketing-agencies-logic.md, -plan.md
import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/hooks/usePermissions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { ArrowLeft, Plus, Trash2, Undo2, Check, Copy, Pencil, LogOut, RotateCcw } from 'lucide-react';

const BASE = '/api/marketing/agencies';
const SERVICES = ['Ads', 'SEO', 'Social media', 'Website', 'Content', 'Other'];
const inr = (n) => (n == null ? '–' : `₹${Math.round(n).toLocaleString('en-IN')}`);
const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : '–');
const isoDay = (d) => (d ? new Date(new Date(d).getTime() + 19800000).toISOString().slice(0, 10) : '');
const thisMonth = () => new Date(Date.now() + 19800000).toISOString().slice(0, 7);
const sel = 'h-9 w-full rounded-md border border-gray-200 bg-white px-2 text-sm';

function useAccess() {
  const { user } = useAuth();
  const { hasFeatureAccess } = usePermissions();
  const ca = user?.role === 'Company Admin';
  return { add: ca || hasFeatureAccess('marketing', 'agencies', 'add'), edit: ca || hasFeatureAccess('marketing', 'agencies', 'edit') };
}

function AgencyForm({ agency, onClose, onSaved }) {
  const { toast } = useToast();
  const people = useQuery({ queryKey: ['campaigns', 'owners'], queryFn: () => apiRequest('GET', '/api/campaigns/owners'), staleTime: 5 * 60 * 1000, retry: false }).data?.owners || [];
  const [f, setF] = useState(() => ({ name: '', contact: '', phone: '', email: '', services: [], startDate: '', monthlyFee: '', handledBy: '', ...(agency ? { ...agency, startDate: isoDay(agency.startDate), handledBy: agency.handledBy || '' } : {}) }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    try {
      const body = { name: f.name, contact: f.contact, phone: f.phone, email: f.email, services: f.services, startDate: f.startDate, monthlyFee: f.monthlyFee, handledBy: f.handledBy };
      const r = await apiRequest(agency ? 'PUT' : 'POST', agency ? `${BASE}/${agency.id}` : BASE, body);
      toast({ title: 'Saved' }); onSaved(r.agency);
    } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogTitle>{agency ? `Edit ${agency.name}` : 'New agency'}</DialogTitle>
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <label className="space-y-1 sm:col-span-2"><span className="text-gray-600">Name</span><Input value={f.name} onChange={set('name')} maxLength={80} /></label>
          <label className="space-y-1"><span className="text-gray-600">Contact person</span><Input value={f.contact} onChange={set('contact')} maxLength={80} /></label>
          <label className="space-y-1"><span className="text-gray-600">Phone</span><Input value={f.phone} onChange={set('phone')} maxLength={20} /></label>
          <label className="space-y-1"><span className="text-gray-600">Email</span><Input value={f.email} onChange={set('email')} maxLength={120} /></label>
          <label className="space-y-1"><span className="text-gray-600">Started</span><Input type="date" value={f.startDate} onChange={set('startDate')} /></label>
          <label className="space-y-1"><span className="text-gray-600">Monthly fee (₹)</span><Input type="number" min="0" value={f.monthlyFee} onChange={set('monthlyFee')} /></label>
          <label className="space-y-1"><span className="text-gray-600">Handled by</span>
            <select className={sel} value={f.handledBy} onChange={set('handledBy')}><option value="">–</option>{[...people, ...(f.handledBy && !people.some((p) => p.id === f.handledBy) ? [{ id: f.handledBy, name: agency?.handledByName || '–' }] : [])].map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <div className="space-y-1 sm:col-span-2"><span className="text-gray-600">Services</span>
            <div className="flex flex-wrap gap-2">{SERVICES.map((s) => <label key={s} className="flex items-center gap-1.5"><input type="checkbox" checked={f.services.includes(s)} onChange={(e) => setF({ ...f, services: e.target.checked ? [...f.services, s] : f.services.filter((x) => x !== s) })} />{s}</label>)}</div></div>
        </div>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={save} disabled={busy || !f.name.trim()}>Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function Figures({ figures }) {
  const rows = [['Leads', (x) => x.leads], ['Valid leads', (x) => x.validLeads], ['Lead quality', (x) => (x.leadQuality == null ? '–' : `${x.leadQuality}%`)], ['Hot %', (x) => (x.hotPct == null ? '–' : `${x.hotPct}%`)], ['Spend', (x) => inr(x.spend)], ['Cost per lead', (x) => inr(x.cpl)]];
  return (
    <table className="w-full text-sm">
      <thead><tr className="text-left text-xs text-gray-500"><th className="py-1 font-medium" /><th className="py-1 text-right font-medium">This month</th><th className="py-1 text-right font-medium">Last month</th></tr></thead>
      <tbody>{rows.map(([l, f]) => <tr key={l} className="border-t border-gray-50"><td className="py-1.5 text-gray-600">{l}</td><td className="py-1.5 text-right tabular-nums">{f(figures.thisMonth)}</td><td className="py-1.5 text-right tabular-nums text-gray-500">{f(figures.lastMonth)}</td></tr>)}</tbody>
    </table>
  );
}

function Scope({ agencyId, canEdit }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [month, setMonth] = useState(thisMonth());
  const q = useQuery({ queryKey: ['agency-month', agencyId, month], queryFn: () => apiRequest('GET', `${BASE}/${agencyId}/months/${month}`) });
  const [lines, setLines] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setLines(null); }, [month, agencyId]);
  const view = lines || (q.data?.lines || []).map((l) => ({ ...l, due: isoDay(l.due) }));
  const edit = (i, k, v) => setLines(view.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const done = () => { setLines(null); qc.invalidateQueries({ queryKey: ['agency-month', agencyId] }); qc.invalidateQueries({ queryKey: ['agencies'] }); };
  const save = async () => {
    setBusy(true);
    try { await apiRequest('PUT', `${BASE}/${agencyId}/months/${month}`, { lines: view.map(({ id, what, qty, due, fromLibrary, delivered, note }) => ({ id, what, qty: Number(qty), due, fromLibrary, delivered: Number(delivered || 0), note })) }); toast({ title: 'Saved' }); done(); }
    catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  const copy = async () => {
    setBusy(true);
    try { await apiRequest('POST', `${BASE}/${agencyId}/months/${month}/copy`); toast({ title: 'Copied from last month' }); done(); }
    catch (e) { toast({ title: 'Not copied', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  const d = q.data;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="h-9 w-44" />
        {d && <span className="text-sm text-gray-600">{d.qty ? <><b>{d.delivered}</b> of {d.qty} delivered</> : 'No scope for this month'}</span>}
        {canEdit && d && !d.lines.length && !lines && <Button size="sm" variant="outline" className="gap-1" onClick={copy} disabled={busy}><Copy className="h-3.5 w-3.5" />Copy last month</Button>}
      </div>
      {q.isError ? <p className="text-sm text-red-600">{q.error.message}</p> : !d ? <div className="h-24 animate-pulse rounded-lg bg-gray-100" /> : (
        <div className="space-y-2">
          {view.map((l, i) => (
            <div key={l.id || `new${i}`} className={`grid grid-cols-2 gap-2 rounded-lg border p-2 text-sm md:grid-cols-[2fr_5rem_9rem_8rem_6rem_2fr_auto] md:items-center ${l.short ? 'border-red-200 bg-red-50' : 'border-gray-200'}`}>
              {canEdit ? <Input value={l.what} onChange={(e) => edit(i, 'what', e.target.value)} placeholder="What (e.g. Reels)" maxLength={80} className="h-8" /> : <span className="font-medium">{l.what}</span>}
              {canEdit ? <Input type="number" min="1" value={l.qty} onChange={(e) => edit(i, 'qty', e.target.value)} className="h-8" title="How many" /> : <span>× {l.qty}</span>}
              {canEdit ? <Input type="date" value={l.due || ''} onChange={(e) => edit(i, 'due', e.target.value)} className="h-8" title="Due by" /> : <span className="text-xs text-gray-500">{l.due ? `by ${day(l.due)}` : ''}</span>}
              {canEdit && !l.id ? (
                <select className="h-8 rounded-md border border-gray-200 bg-white px-1 text-xs" value={l.fromLibrary ? 'lib' : 'hand'} onChange={(e) => edit(i, 'fromLibrary', e.target.value === 'lib')}><option value="lib">From the library</option><option value="hand">Ticked by hand</option></select>
              ) : <span className="text-xs text-gray-500">{l.fromLibrary ? 'From the library' : 'By hand'}</span>}
              {l.fromLibrary || !canEdit ? <span className={`tabular-nums ${l.short ? 'font-semibold text-red-700' : ''}`}>{l.delivered ?? 0} of {l.qty}</span>
                : <Input type="number" min="0" value={l.delivered} onChange={(e) => edit(i, 'delivered', e.target.value)} className="h-8" title="Delivered" />}
              {canEdit && !l.fromLibrary ? <Input value={l.note || ''} onChange={(e) => edit(i, 'note', e.target.value)} placeholder="Note" maxLength={300} className="h-8" /> : <span className="text-xs text-gray-500">{l.note}</span>}
              {canEdit && <button type="button" title="Remove the line" onClick={() => setLines(view.filter((_, j) => j !== i))} className="justify-self-end rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
            </div>
          ))}
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" className="gap-1" onClick={() => setLines([...view, { what: '', qty: 1, due: '', fromLibrary: true, delivered: 0, note: '' }])}><Plus className="h-3.5 w-3.5" />Add a line</Button>
              {lines && <><Button size="sm" onClick={save} disabled={busy}>Save the month</Button><Button size="sm" variant="ghost" onClick={() => setLines(null)} disabled={busy}>Cancel</Button></>}
            </div>
          )}
          <p className="text-xs text-gray-500">"From the library": counted when a file marked with this agency and line is approved (Library → Add files → Made by agency). Otherwise tick the number delivered by hand.</p>
        </div>
      )}
    </div>
  );
}

function Given({ agency, canEdit, onChange }) {
  const { toast } = useToast();
  const [item, setItem] = useState(''); const [at, setAt] = useState('');
  const run = async (fn, ok) => { try { onChange((await fn()).agency); if (ok) toast({ title: ok }); } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); } };
  return (
    <div className="space-y-2 text-sm">
      {!agency.given.length ? <p className="text-gray-400">Nothing recorded yet.</p> : (
        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
          {agency.given.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-2 p-2">
              <span className={`flex-1 ${g.back ? 'text-gray-400 line-through' : 'text-gray-800'}`}>{g.item}</span>
              <span className="text-xs text-gray-500">given {day(g.givenAt)}{g.givenBy ? `, ${g.givenBy}` : ''}</span>
              {g.back ? <span className="text-xs text-emerald-700">taken back {day(g.back.at)}, {g.back.byName}</span> : <span className="text-xs font-medium text-amber-700">with the agency</span>}
              {canEdit && (g.back
                ? <button type="button" title="Undo" onClick={() => run(() => apiRequest('POST', `${BASE}/${agency.id}/given/${g.id}/back`, { undo: true }))} className="rounded p-1 text-gray-400 hover:bg-gray-100"><Undo2 className="h-4 w-4" /></button>
                : <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => run(() => apiRequest('POST', `${BASE}/${agency.id}/given/${g.id}/back`), 'Taken back')}><Check className="h-3.5 w-3.5" />Taken back / access removed</Button>)}
            </li>
          ))}
        </ul>
      )}
      {canEdit && agency.status === 'Active' && (
        <div className="flex flex-wrap gap-2">
          <Input value={item} onChange={(e) => setItem(e.target.value)} placeholder="What was given (e.g. Facebook page Editor role)" maxLength={120} className="h-9 min-w-[16rem] flex-1" />
          <Input type="date" value={at} onChange={(e) => setAt(e.target.value)} className="h-9 w-40" title="Given on" />
          <Button size="sm" disabled={!item.trim()} onClick={() => run(() => apiRequest('POST', `${BASE}/${agency.id}/given`, { item, givenAt: at }), 'Added').then(() => { setItem(''); setAt(''); })}>Add</Button>
        </div>
      )}
      <p className="text-xs text-gray-500">Ad accounts, pages and the domain stay Samtek's: give the agency access (e.g. Google Ads "Standard"), never ownership.</p>
    </div>
  );
}

function ExitDialog({ agency, onClose, onDone }) {
  const { toast } = useToast();
  const held = agency.given.filter((g) => !g.back);
  const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { onDone((await apiRequest('POST', `${BASE}/${agency.id}/exit`, { reason })).agency); toast({ title: `${agency.name} exited` }); }
    catch (e) { toast({ title: 'Not done', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{agency.name} exits</DialogTitle>
        {held.length ? <p className="text-sm text-amber-800">Still with the agency: {held.map((g) => g.item).join(', ')}. Take it back first, or write why it can exit anyway.</p> : <p className="text-sm text-gray-600">Everything given has been taken back.</p>}
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={held.length ? 'Why it can exit anyway (at least 10 letters)' : 'Note (optional)'} maxLength={500} className="min-h-[80px] w-full rounded-md border border-gray-200 px-3 py-2 text-sm" />
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="destructive" onClick={go} disabled={busy || (held.length > 0 && reason.trim().length < 10)}>Mark as exited</Button></div>
      </DialogContent>
    </Dialog>
  );
}

// Slice 2 (15 Dec 2026): the agency's bills. Marketing's wait for the Company Admin, who approves (a note when the month
// was short) or sends back (a reason). Only an approved bill counts as spend. Payment is unchanged (Accounts pays).
const BILL_CHIP = { Waiting: 'bg-amber-50 text-amber-800', Approved: 'bg-emerald-50 text-emerald-700', 'Sent back': 'bg-red-50 text-red-700' };
const CATEGORIES = ['Marketing Consultant Cost', 'Ads Cost', 'SEO Cost', 'Graphics Cost', 'Video Shooting Cost', 'Video Editing Cost', 'Influencer Marketing Cost', 'Web Development Cost', 'Marketing Platform Cost', 'Other Marketing Expense'];

function BillForm({ agencyId, bill, campaigns, onClose, onSaved }) {
  const { toast } = useToast();
  const [f, setF] = useState(() => (bill
    ? { amount: bill.amount, date: isoDay(bill.date), forMonth: bill.forMonth, category: bill.category, campaignId: bill.campaign?.id || '', note: bill.note }
    : { amount: '', date: isoDay(new Date()), forMonth: thisMonth(), category: 'Marketing Consultant Cost', campaignId: '', note: '' }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    try {
      await apiRequest(bill ? 'PUT' : 'POST', bill ? `${BASE}/${agencyId}/bills/${bill.id}` : `${BASE}/${agencyId}/bills`, { ...f, amount: Number(f.amount) });
      toast({ title: 'Saved' }); onSaved();
    } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{bill ? 'Change the bill' : 'Add a bill'}</DialogTitle>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="space-y-1"><span className="text-gray-600">Amount (₹)</span><Input type="number" min="1" value={f.amount} onChange={set('amount')} /></label>
          <label className="space-y-1"><span className="text-gray-600">Bill date</span><Input type="date" value={f.date} onChange={set('date')} /></label>
          <label className="space-y-1"><span className="text-gray-600">Pays for the month</span><Input type="month" value={f.forMonth} onChange={set('forMonth')} /></label>
          <label className="space-y-1"><span className="text-gray-600">Category</span><select className={sel} value={f.category} onChange={set('category')}>{[...new Set([f.category, ...CATEGORIES])].map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="col-span-2 space-y-1"><span className="text-gray-600">Campaign (its spend, once approved)</span><select className={sel} value={f.campaignId} onChange={set('campaignId')}><option value="">None</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="col-span-2 space-y-1"><span className="text-gray-600">Note</span><Input value={f.note} onChange={set('note')} maxLength={500} /></label>
        </div>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={save} disabled={busy || !(Number(f.amount) > 0) || !f.forMonth}>Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function DecideDialog({ agencyId, bill, month, onClose, onDone }) {
  const { toast } = useToast();
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false);
  const short = (month?.lines || []).filter((l) => l.delivered < l.qty);
  const go = async (decision) => {
    setBusy(true);
    try { await apiRequest('POST', `${BASE}/${agencyId}/bills/${bill.id}/decide`, decision === 'approve' ? { decision, note: text } : { decision, reason: text }); toast({ title: decision === 'approve' ? 'Approved' : 'Sent back' }); onDone(); }
    catch (e) { toast({ title: 'Not done', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{inr(bill.amount)} for {bill.monthName}</DialogTitle>
        <div className="space-y-1 rounded-md bg-gray-50 p-3 text-sm">
          <p className="font-medium text-gray-700">{bill.monthName}: {month?.qty ? `${month.delivered} of ${month.qty} delivered` : 'no scope recorded'}</p>
          {(month?.lines || []).map((l) => <p key={l.id} className={l.delivered < l.qty ? 'text-red-700' : 'text-gray-600'}>{l.what}: {l.delivered} of {l.qty}</p>)}
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={short.length ? 'Note (needed to approve a short month) or the reason to send it back' : 'Note, or the reason to send it back'} maxLength={500} className="min-h-[70px] w-full rounded-md border border-gray-200 px-3 py-2 text-sm" />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="outline" className="text-red-700" onClick={() => go('send back')} disabled={busy || text.trim().length < 3}>Send back</Button>
          <Button onClick={() => go('approve')} disabled={busy || (short.length > 0 && text.trim().length < 3)}>Approve</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Bills({ agencyId, campaigns, canEdit }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();
  const ca = user?.role === 'Company Admin';
  const q = useQuery({ queryKey: ['agency-bills', agencyId], queryFn: () => apiRequest('GET', `${BASE}/${agencyId}/bills`) });
  const [form, setForm] = useState(null);
  const [decide, setDecide] = useState(null);
  const refresh = () => { setForm(null); setDecide(null); qc.invalidateQueries({ queryKey: ['agency-bills', agencyId] }); qc.invalidateQueries({ queryKey: ['agencies'] }); };
  const act = async (method, url, ok) => { try { await apiRequest(method, url); toast({ title: ok }); refresh(); } catch (e) { toast({ title: 'Not done', description: e.message, variant: 'destructive' }); } };
  const mine = (b) => ca || user?.role === 'Marketing Head' || b.addedBy === user?._id;
  const d = q.data;
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {d?.waiting?.count > 0 && <span className="rounded bg-amber-50 px-2 py-0.5 text-amber-800">{inr(d.waiting.total)} waiting for the Company Admin (not counted as spend yet)</span>}
        {canEdit && <Button size="sm" variant="outline" className="ml-auto gap-1" onClick={() => setForm({})}><Plus className="h-3.5 w-3.5" />Add a bill</Button>}
      </div>
      {q.isError ? <p className="text-red-600">{q.error.message}</p> : !d ? <div className="h-16 animate-pulse rounded-lg bg-gray-100" /> : !d.bills.length ? <p className="text-gray-400">No bills yet.</p> : (
        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
          {d.bills.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-2 p-2">
              <span className="w-28 font-medium tabular-nums">{inr(b.amount)}</span>
              <span className="text-gray-600">for {b.monthName}</span>
              <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${BILL_CHIP[b.status]}`}>{b.status}</span>
              <span className="text-xs text-gray-500">{b.category}{b.campaign ? ` · ${b.campaign.name}` : ''} · {day(b.date)} · {b.addedByName}</span>
              {b.decision && <span className={`w-full text-xs ${b.status === 'Sent back' ? 'text-red-700' : 'text-gray-500'}`}>{b.status} by {b.decision.byName}, {day(b.decision.at)}{b.decision.reason ? `: "${b.decision.reason}"` : b.decision.note ? `: "${b.decision.note}"` : ''}</span>}
              <span className="ml-auto flex gap-1">
                {ca && b.status === 'Waiting' && <Button size="sm" className="h-7 text-xs" onClick={() => setDecide(b)}>Decide</Button>}
                {canEdit && mine(b) && (b.status !== 'Approved' || ca) && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setForm({ bill: b })}><Pencil className="h-3.5 w-3.5" /></Button>}
                {canEdit && mine(b) && b.status === 'Sent back' && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => act('POST', `${BASE}/${agencyId}/bills/${b.id}/send`, 'Sent again')}>Send again</Button>}
                {canEdit && mine(b) && (b.status !== 'Approved' || ca) && <Button size="sm" variant="ghost" className="h-7 text-xs text-gray-400" onClick={() => window.confirm('Delete this bill?') && act('DELETE', `${BASE}/${agencyId}/bills/${b.id}`, 'Deleted')}><Trash2 className="h-3.5 w-3.5" /></Button>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-gray-500">The Company Admin's approval is the "OK to pay"; Accounts pays as today. A bill counts as spend once approved.</p>
      {form && <BillForm agencyId={agencyId} bill={form.bill} campaigns={campaigns} onClose={() => setForm(null)} onSaved={refresh} />}
      {decide && <DecideDialog agencyId={agencyId} bill={decide} month={d?.months?.[decide.forMonth]} onClose={() => setDecide(null)} onDone={refresh} />}
    </div>
  );
}

const Card = ({ title, children, right }) => <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4"><div className="flex items-center justify-between"><h2 className="font-semibold text-gray-900">{title}</h2>{right}</div>{children}</section>;

function AgencyPage({ id, onBack }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const can = useAccess();
  const q = useQuery({ queryKey: ['agencies', 'one', id], queryFn: () => apiRequest('GET', `${BASE}/${id}`) });
  const [form, setForm] = useState(false);
  const [exit, setExit] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['agencies'] });
  if (q.isError) return <p className="text-sm text-red-600">{q.error.message}</p>;
  if (!q.data) return <div className="h-64 animate-pulse rounded-xl bg-gray-100" />;
  const { agency: a, campaigns, figures } = q.data;
  const reopen = async () => { try { await apiRequest('POST', `${BASE}/${a.id}/reopen`); toast({ title: 'Active again' }); refresh(); } catch (e) { toast({ title: 'Not done', description: e.message, variant: 'destructive' }); } };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" className="gap-1" onClick={onBack}><ArrowLeft className="h-4 w-4" />Agencies</Button>
        <h1 className="text-2xl font-bold text-gray-900">{a.name}</h1>
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${a.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>{a.status}</span>
        {can.edit && <div className="ml-auto flex gap-2">
          <Button size="sm" variant="outline" className="gap-1" onClick={() => setForm(true)}><Pencil className="h-3.5 w-3.5" />Edit</Button>
          {a.status === 'Active' ? <Button size="sm" variant="outline" className="gap-1 text-red-700" onClick={() => setExit(true)}><LogOut className="h-3.5 w-3.5" />Exit</Button>
            : <Button size="sm" variant="outline" className="gap-1" onClick={reopen}><RotateCcw className="h-3.5 w-3.5" />Reopen</Button>}
        </div>}
      </div>
      {a.exited && <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600">Exited {day(a.exited.at)} by {a.exited.byName}{a.exited.reason ? `: "${a.exited.reason}"` : ''}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Details">
          <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
            {[['Contact', a.contact], ['Phone', a.phone], ['Email', a.email], ['Services', a.services.join(', ')], ['Started', day(a.startDate)], ['Monthly fee', inr(a.monthlyFee)], ['Handled by', a.handledByName]].map(([k, v]) => <React.Fragment key={k}><dt className="text-gray-500">{k}</dt><dd className="text-gray-800">{v || '–'}</dd></React.Fragment>)}
          </dl>
        </Card>
        <Card title="Its campaigns: the ERP's figures">
          {!campaigns.length ? <p className="text-sm text-gray-400">No campaign is tagged to this agency (Campaigns → a campaign → Agency).</p> : (
            <>
              <p className="text-xs text-gray-500">{campaigns.map((c) => c.name).join(', ')}</p>
              <Figures figures={figures} />
              <p className="text-xs text-gray-500">From the ERP's own leads and spend: compare with the agency's report.</p>
            </>
          )}
        </Card>
      </div>
      <Card title="Scope and delivery"><Scope agencyId={a.id} canEdit={can.edit} /></Card>
      <Card title="Given to the agency"><Given agency={a} canEdit={can.edit} onChange={() => refresh()} /></Card>
      <Card title="Bills"><Bills agencyId={a.id} campaigns={campaigns} canEdit={can.edit} /></Card>
      {form && <AgencyForm agency={a} onClose={() => setForm(false)} onSaved={() => { setForm(false); refresh(); }} />}
      {exit && <ExitDialog agency={a} onClose={() => setExit(false)} onDone={() => { setExit(false); refresh(); }} />}
    </div>
  );
}

export default function Agencies() {
  const can = useAccess();
  const qc = useQueryClient();
  const [status, setStatus] = useState('Active');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(() => { try { return new URLSearchParams(window.location.search).get('id'); } catch { return null; } });
  const [form, setForm] = useState(false);
  const q = useQuery({ queryKey: ['agencies', 'list', status, page], queryFn: () => apiRequest('GET', `${BASE}?page=${page}${status ? `&status=${status}` : ''}`), placeholderData: (p) => p });
  if (open) return <div className="p-4 md:p-6"><AgencyPage id={open} onBack={() => setOpen(null)} /></div>;
  const d = q.data;
  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div><h1 className="text-2xl font-bold text-gray-900">Agencies</h1><p className="text-sm text-gray-500">Who works for Marketing, what they deliver each month, and what they hold.</p></div>
        {can.add && <Button className="ml-auto gap-1.5" onClick={() => setForm(true)}><Plus className="h-4 w-4" />New agency</Button>}
      </div>
      <div className="flex gap-1 border-b border-gray-200">{[['Active', 'Active'], ['Exited', 'Exited'], ['', 'All']].map(([k, l]) => <button key={l} type="button" onClick={() => { setStatus(k); setPage(1); }} className={`-mb-px border-b-2 px-4 py-2 text-sm ${status === k ? 'border-gray-900 font-semibold text-gray-900' : 'border-transparent text-gray-500'}`}>{l}</button>)}</div>
      {q.isError ? <p className="text-sm text-red-600">{q.error.message}</p> : !d ? <div className="h-48 animate-pulse rounded-xl bg-gray-100" /> : !d.agencies.length ? (
        <p className="rounded-xl border border-dashed border-gray-200 py-10 text-center text-sm text-gray-400">No {status ? status.toLowerCase() : ''} agency yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b text-left text-xs text-gray-500"><th className="px-3 py-2 font-medium">Agency</th><th className="px-3 py-2 font-medium">Services</th><th className="px-3 py-2 font-medium">Handled by</th><th className="px-3 py-2 text-right font-medium">Monthly fee</th><th className="px-3 py-2 text-right font-medium">This month</th><th className="px-3 py-2 font-medium">Holds</th><th className="px-3 py-2 text-right font-medium">Bills waiting</th></tr></thead>
            <tbody>{d.agencies.map((x) => (
              <tr key={x.id} className="cursor-pointer border-b border-gray-50 hover:bg-gray-50" onClick={() => setOpen(x.id)}>
                <td className="px-3 py-2 font-medium text-gray-900">{x.name}{x.status === 'Exited' && <span className="ml-2 rounded bg-gray-100 px-1.5 text-[11px] text-gray-500">Exited</span>}</td>
                <td className="px-3 py-2 text-gray-600">{x.services.join(', ') || '–'}</td>
                <td className="px-3 py-2 text-gray-600">{x.handledByName || '–'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{inr(x.monthlyFee)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{x.thisMonth.qty ? `${x.thisMonth.delivered} of ${x.thisMonth.qty}` : '–'}</td>
                <td className="px-3 py-2 text-xs">{x.holding ? <span className="text-amber-700">{x.holding} item{x.holding === 1 ? '' : 's'}</span> : <span className="text-gray-400">nothing</span>}</td>
                <td className="px-3 py-2 text-right text-xs tabular-nums">{x.waiting?.count ? <span className="text-amber-800">{inr(x.waiting.total)} ({x.waiting.count})</span> : <span className="text-gray-400">–</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {d && d.pages > 1 && <div className="flex items-center justify-center gap-2 text-sm"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span className="text-gray-500">Page {d.page} of {d.pages}</span><Button size="sm" variant="outline" disabled={page >= d.pages} onClick={() => setPage(page + 1)}>Next</Button></div>}
      {form && <AgencyForm onClose={() => setForm(false)} onSaved={(a) => { setForm(false); qc.invalidateQueries({ queryKey: ['agencies'] }); if (a?.id) setOpen(a.id); }} />}
    </div>
  );
}
