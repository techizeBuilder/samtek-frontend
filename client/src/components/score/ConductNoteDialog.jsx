// Feature 13 (2026-11-17): record a conduct note about a person — a concern
// (Minor / Major / Serious) or an appreciation — with the date, a written reason
// and an optional photo or PDF. It counts only once HR verifies it.
// Feature 24 (2026-11-23): a Warning comes first. A concern on a type is possible only once
// the person has had HR's number of warnings for it (last 3 months); before that, only HR
// can record immediate action, which the Company Admin approves. A Safety concern or
// warning needs a photo. `url` is Production's or HR's POST route; `warningsUrl` their
// GET …/conduct-notes/warnings route.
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
const KIND_TONE = { Concern: 'bg-amber-500 text-white', Warning: 'bg-orange-600 text-white', Appreciation: 'bg-emerald-600 text-white' };
const isImage = (f) => !!f && /^image\/(jpeg|png|webp)$/.test(f.type);

// byVerifier: written on Employee Performance (HR or the Company Admin), so it isn't "sent to HR";
// someone else verifies it (18 Nov 2026). canImmediate: HR's page (immediate action allowed).
export default function ConductNoteDialog({ person, url, onDone, onClose, deductions = null, byVerifier = false, warningsUrl = '', canImmediate = false }) {
  const open = !!person;
  const [kind, setKind] = useState('Warning');
  const [type, setType] = useState('Discipline');
  const [severity, setSeverity] = useState('Minor');
  const [date, setDate] = useState(todayIndia());
  const [reason, setReason] = useState('');
  const [file, setFile] = useState(null);
  const [immediate, setImmediate] = useState(false);
  const [immediateReason, setImmediateReason] = useState('');
  const [warn, setWarn] = useState(null); // { since, months, types: { T: { allowed, countsAt, counted, pending } } }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setKind('Warning'); setType('Discipline'); setSeverity('Minor'); setDate(todayIndia()); setReason(''); setFile(null);
    setImmediate(false); setImmediateReason(''); setError(''); setWarn(null);
    if (!warningsUrl) return;
    let alive = true;
    apiRequest('GET', `${warningsUrl}?person=${person.person}`).then((r) => { if (alive) setWarn(r?.data || null); }).catch(() => { if (alive) setWarn(null); });
    return () => { alive = false; };
  }, [open]);

  const s = warn?.types?.[type] || null;
  const canWarn = !s || s.counted + s.pending < s.allowed;
  const canConcern = !s || s.counted >= s.allowed;
  // Concern / Warning follow the type's warnings: a warning while some are left, a concern once they're used up.
  useEffect(() => {
    if (!s || kind === 'Appreciation') return;
    if (canConcern) setKind('Concern');
    else if (canWarn) setKind('Warning');
    setImmediate(false);
  }, [type, warn]);

  const safetyPhoto = type === 'Safety' && kind !== 'Appreciation';
  const concernBlocked = kind === 'Concern' && !canConcern && !immediate;
  const warningBlocked = kind === 'Warning' && !canWarn;
  const pct = (x) => (deductions ? `takes ${deductions[x.toLowerCase()]}% of the part off` : SEVERITIES.find(([k]) => k === x)[1]);
  const who = person?.name || 'They';

  const submit = async () => {
    setError('');
    if (reason.trim().length < 5) return setError('Write what happened. A note needs a written reason.');
    if (safetyPhoto && !isImage(file)) return setError("A Safety note needs a photo (JPG, PNG or WEBP): a PDF alone isn't enough.");
    if (kind === 'Concern' && immediate && immediateReason.trim().length < 5) return setError("Say why it can't wait for a warning.");
    const body = {
      person: person.person, kind, type, severity: kind === 'Concern' ? severity : null, date, reason: reason.trim(),
      ...(kind === 'Concern' && immediate ? { immediate: true, immediateReason: immediateReason.trim() } : {}),
    };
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

  const footnote = kind === 'Appreciation' ? 'An appreciation is kept on their record. It adds no points (these parts start full).'
    : kind === 'Warning' ? `A warning takes no points off. ${s?.countsAt === 'once' ? `It counts at once (HR's rule for ${type.toLowerCase()}).` : 'It counts once HR approves it.'}`
      : immediate ? 'Immediate action: it counts only after the Company Admin approves it.'
        : byVerifier ? "It counts in the scorecard only after someone else verifies it (another HR person or the Company Admin). You can't verify your own note."
          : 'It counts in the scorecard only after HR verifies it. HR sees the note and can reject it.';
  const sendLabel = busy ? 'Saving...' : kind === 'Concern' && immediate ? 'Send to the Company Admin'
    : kind === 'Warning' && s?.countsAt === 'once' ? 'Give warning' : byVerifier ? 'Save note' : 'Send to HR';

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Conduct note · {person?.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="flex text-xs rounded-md border border-slate-200 overflow-hidden w-fit">
            {['Warning', 'Concern', 'Appreciation'].map((k) => (
              <button key={k} type="button" onClick={() => { setKind(k); setImmediate(false); }}
                className={`px-3 py-1 ${kind === k ? KIND_TONE[k] : 'bg-white text-slate-600'}`}>{k}</button>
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

          {/* Feature 24: where this person stands on this type's warnings. */}
          {s && kind !== 'Appreciation' && (
            <p className="text-xs text-slate-600 rounded-md bg-slate-50 border border-slate-100 px-2 py-1.5">
              {type} warnings: <b>{s.counted} of {s.allowed}</b> in the last {warn.months} months
              {s.pending > 0 && <span className="text-amber-700"> · {s.pending} waiting for HR</span>}
              <span className="text-slate-400"> · a warning counts {s.countsAt === 'once' ? 'at once' : 'after HR approves'}</span>
            </p>
          )}
          {warningBlocked && (
            <p className="text-xs text-red-600">{s.counted < s.allowed
              ? `A ${type.toLowerCase()} warning is waiting for HR. Once HR approves it, the next note can be a concern.`
              : `${who} has had all ${s.allowed} ${type.toLowerCase()} warning${s.allowed === 1 ? '' : 's'}. This one has to be a concern.`}</p>
          )}
          {kind === 'Concern' && !canConcern && (
            <div className="space-y-2">
              {!immediate && <p className="text-xs text-red-600">Give a warning first: {who} has {s.counted} of {s.allowed} {type.toLowerCase()} warning{s.allowed === 1 ? '' : 's'}{s.pending ? `, and ${s.pending} waiting for HR` : ''}. A concern is possible once the warnings are used up.</p>}
              {canImmediate && (
                <label className="flex items-start gap-2 text-xs rounded-md border border-red-200 bg-red-50/50 p-2">
                  <input type="checkbox" className="mt-0.5" checked={immediate} onChange={(e) => setImmediate(e.target.checked)} />
                  <span><b className="text-red-700">Immediate action (no warning first)</b> — for something serious that can't wait, like a dangerous act or theft. The Company Admin approves it.</span>
                </label>
              )}
              {immediate && (
                <label className="block space-y-1">
                  <span className="text-xs text-slate-500">Why it can't wait for a warning (required)</span>
                  <Input value={immediateReason} onChange={(e) => setImmediateReason(e.target.value)} placeholder="e.g. Removed the machine guard while it was running" />
                </label>
              )}
            </div>
          )}

          {kind === 'Concern' && (canConcern || immediate) && (
            <div className="space-y-1">
              <span className="text-xs text-slate-500">How serious</span>
              <div className="flex flex-wrap gap-2">
                {SEVERITIES.map(([x]) => (
                  <button key={x} type="button" onClick={() => setSeverity(x)}
                    className={`rounded-md border px-2.5 py-1 text-xs text-left ${severity === x ? (x === 'Serious' ? 'border-red-500 bg-red-50 text-red-700' : x === 'Major' ? 'border-amber-500 bg-amber-50 text-amber-700' : 'border-blue-500 bg-blue-50 text-blue-700') : 'border-slate-200 text-slate-600'}`}>
                    <span className="font-semibold">{x}</span><span className="block text-[10px] opacity-80">{pct(x)}</span>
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
            <span className={`text-xs ${safetyPhoto ? 'font-semibold text-slate-700' : 'text-slate-500'}`}>
              {safetyPhoto ? 'Photo (required for Safety, up to 10 MB)' : 'Photo or PDF (optional, up to 10 MB)'}
            </span>
            <input type="file" accept={safetyPhoto ? 'image/jpeg,image/png,image/webp' : 'image/jpeg,image/png,image/webp,application/pdf'} capture={safetyPhoto ? 'environment' : undefined}
              onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" />
          </label>
          <p className="text-[11px] text-slate-500">{footnote}</p>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy || concernBlocked || warningBlocked || (safetyPhoto && !isImage(file))}>{sendLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
