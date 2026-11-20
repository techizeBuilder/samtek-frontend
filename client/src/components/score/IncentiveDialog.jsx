// Feature 10 (2026-11-13): ask for, give, approve or reject an incentive.
// mode: 'request' (a department head: reason + optional suggested amount),
// 'give' (HR, directly), 'approve' (HR: amount + month), 'reject' (HR: reason).
import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiRequest } from '@/lib/queryClient';
import { thisMonth, monthName } from './ScoreParts';

const TITLES = { request: 'Request an incentive', give: 'Give an incentive', approve: 'Approve the incentive', reject: 'Reject the request' };
const rs = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`;

// capUrl(month) (feature 15, 2026-11-18): for give / approve, the URL of the cap lookup
// (null until a person is picked). The box then shows the cap, and above it the
// button says "Send to Company Admin".
export default function IncentiveDialog({ mode, personName, initial = {}, onSubmit, onClose, children = null, capUrl = null }) {
  const open = !!mode;
  const [month, setMonth] = useState(thisMonth());
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setMonth(initial.month || thisMonth());
    setAmount(initial.amount != null ? String(initial.amount) : '');
    setReason('');
    setError('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const needsAmount = mode === 'give' || mode === 'approve';
  const needsReason = mode === 'request' || mode === 'reject';
  const capLink = open && needsAmount && capUrl && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? capUrl(month) : null;
  const [cap, setCap] = useState(null); // { cap, approvedBefore, admin }
  useEffect(() => {
    if (!capLink) { setCap(null); return undefined; }
    let alive = true;
    apiRequest('GET', capLink).then((d) => { if (alive) setCap(d?.data || null); }).catch(() => { if (alive) setCap(null); });
    return () => { alive = false; };
  }, [capLink]);
  const over = !!cap && !cap.admin && cap.cap != null && Number(amount) > 0 && cap.approvedBefore + Number(amount) > cap.cap;
  const showMonth = mode !== 'reject';
  const submit = async () => {
    setError('');
    if (needsReason && !reason.trim()) return setError(mode === 'reject' ? 'Say why it is rejected.' : 'Say why they deserve it.');
    if (needsAmount && !(Number(amount) > 0)) return setError('Enter the amount, above 0.');
    if (mode === 'request' && amount !== '' && !(Number(amount) > 0)) return setError('A suggested amount must be above 0, or left empty.');
    setBusy(true);
    try {
      await onSubmit({ month, amount: amount === '' ? null : Number(amount), reason: reason.trim() });
    } catch (e) {
      setError(e?.message || 'Could not save');
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{TITLES[mode] || ''}{personName ? ` — ${personName}` : ''}</DialogTitle></DialogHeader>
        <div className="space-y-3 py-1">
          {children}
          {showMonth && (
            <div>
              <label className="text-xs font-semibold text-slate-600">Paid with the payroll of</label>
              <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-slate-200 px-2 text-sm" />
              <p className="text-[11px] text-slate-400 mt-0.5">{monthName(month)}. Not a month whose payroll is already run.</p>
            </div>
          )}
          {mode !== 'reject' && (
            <div>
              <label className="text-xs font-semibold text-slate-600">{mode === 'request' ? 'Suggested amount (optional)' : 'Amount (required)'}</label>
              <Input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="₹" className="mt-1" />
              {cap && (cap.admin
                ? <p className="text-[11px] text-slate-400 mt-0.5">No cap for the Company Admin.</p>
                : cap.cap == null
                  ? <p className="text-[11px] text-slate-400 mt-0.5">No cap set: HR approves any amount.</p>
                  : <p className={`text-[11px] mt-0.5 ${over ? 'text-amber-700 font-semibold' : 'text-slate-500'}`}>
                    HR approves alone up to {rs(cap.cap)} a month for this person; {rs(cap.approvedBefore)} already approved for {monthName(month)}.
                    {over ? ' This is above it, so the Company Admin decides.' : ''}
                  </p>)}
            </div>
          )}
          {mode !== 'approve' && (
            <div>
              <label className="text-xs font-semibold text-slate-600">{mode === 'reject' ? 'Why not' : mode === 'give' ? 'Reason (optional)' : 'Why they deserve it'}</label>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm" />
            </div>
          )}
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy} className={mode === 'reject' ? 'bg-red-600 hover:bg-red-700 text-white' : ''}>
            {busy ? 'Saving...' : over ? 'Send to Company Admin' : mode === 'request' ? 'Send to HR' : mode === 'reject' ? 'Reject' : mode === 'approve' ? 'Approve' : 'Give'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
