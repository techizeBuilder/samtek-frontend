// Feature 13 (2026-11-17): record a conduct note about a person — a concern
// (Minor / Major / Serious) or an appreciation — with the date, a written reason
// and an optional photo or PDF. It counts only once HR verifies it.
// `url` is Production's or HR's POST route.
import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/queryClient';
import { config } from '@/config/environment';

/** Opens a note's photo / PDF: served only through the API, with the login token. */
export async function openNoteFile(url) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${config.baseURL}${url}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error('The file could not be opened.');
  const href = URL.createObjectURL(await res.blob());
  window.open(href, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export const CONDUCT_TYPES = ['Behaviour', 'Discipline', 'Teamwork', 'Ownership', 'Safety'];
const SEVERITIES = [
  ['Minor', 'takes 25% of the part off'],
  ['Major', 'takes 50% off'],
  ['Serious', 'takes the whole part off'],
];
const todayIndia = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

// byVerifier: written on Employee Performance (HR or the Company Admin), so it isn't "sent to HR";
// someone else verifies it (18 Nov 2026).
export default function ConductNoteDialog({ person, url, onDone, onClose, deductions = null, byVerifier = false }) {
  const open = !!person;
  const [kind, setKind] = useState('Concern');
  const [type, setType] = useState('Discipline');
  const [severity, setSeverity] = useState('Minor');
  const [date, setDate] = useState(todayIndia());
  const [reason, setReason] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setKind('Concern'); setType('Discipline'); setSeverity('Minor'); setDate(todayIndia()); setReason(''); setFile(null); setError('');
  }, [open]);

  const pct = (s) => (deductions ? `takes ${deductions[s.toLowerCase()]}% of the part off` : SEVERITIES.find(([k]) => k === s)[1]);
  const submit = async () => {
    setError('');
    if (reason.trim().length < 5) return setError('Write what happened. A note needs a written reason.');
    const body = { person: person.person, kind, type, severity: kind === 'Concern' ? severity : null, date, reason: reason.trim() };
    setBusy(true);
    try {
      if (file) {
        const fd = new FormData();
        fd.append('attachment', file);
        fd.append('payload', JSON.stringify(body));
        await apiRequest('POST', url, fd);
      } else {
        await apiRequest('POST', url, body);
      }
      onDone?.();
    } catch (e) {
      setError(e?.message || 'Could not save the note');
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Conduct note · {person?.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="flex text-xs rounded-md border border-slate-200 overflow-hidden w-fit">
            {['Concern', 'Appreciation'].map((k) => (
              <button key={k} type="button" onClick={() => setKind(k)}
                className={`px-3 py-1 ${kind === k ? (k === 'Concern' ? 'bg-amber-500 text-white' : 'bg-emerald-600 text-white') : 'bg-white text-slate-600'}`}>{k}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-slate-500">About</span>
              <select value={type} onChange={(e) => setType(e.target.value)} className="h-9 w-full rounded-md border border-slate-200 px-2 text-sm">
                {CONDUCT_TYPES.map((t) => <option key={t} value={t}>{t === 'Safety' ? 'Safety & rules' : t}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-500">Date it happened</span>
              <Input type="date" value={date} max={todayIndia()} onChange={(e) => setDate(e.target.value)} className="h-9" />
            </label>
          </div>
          {kind === 'Concern' && (
            <div className="space-y-1">
              <span className="text-xs text-slate-500">How serious</span>
              <div className="flex flex-wrap gap-2">
                {SEVERITIES.map(([s]) => (
                  <button key={s} type="button" onClick={() => setSeverity(s)}
                    className={`rounded-md border px-2.5 py-1 text-xs text-left ${severity === s ? (s === 'Serious' ? 'border-red-500 bg-red-50 text-red-700' : s === 'Major' ? 'border-amber-500 bg-amber-50 text-amber-700' : 'border-blue-500 bg-blue-50 text-blue-700') : 'border-slate-200 text-slate-600'}`}>
                    <span className="font-semibold">{s}</span><span className="block text-[10px] opacity-80">{pct(s)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <label className="block space-y-1">
            <span className="text-xs text-slate-500">What happened (required)</span>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3}
              className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm" placeholder={byVerifier ? 'Write what happened, so the person verifying it understands' : "Write it as you'd explain it to HR"} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-slate-500">Photo or PDF (optional, up to 10 MB)</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" />
          </label>
          <p className="text-[11px] text-slate-500">
            {kind === 'Concern'
              ? (byVerifier
                ? "It counts in the scorecard only after someone else verifies it (another HR person or the Company Admin). You can't verify your own note."
                : 'It counts in the scorecard only after HR verifies it. HR sees the note and can reject it.')
              :'An appreciation is kept on their record. It adds no points (these parts start full).'}
          </p>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? 'Saving...' : byVerifier ? 'Save note' : 'Send to HR'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
