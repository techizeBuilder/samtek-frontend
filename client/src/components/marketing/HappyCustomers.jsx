// Feature 60 slice 4 (15 Dec 2026): Library → "Happy customers". Installations the customer rated 4–5 stars and
// complaints the customer closed as satisfied (read live by the server), what Marketing did about each (To ask / Asked /
// Got it / Said no), and "Got it": a Testimonial linked with the customer's agreement to be shown publicly.
// Server: /api/marketing/library/happy (services/marketing/happyCustomers.js).
// server/docs/client-features-2026-12/60-marketing-library-slice4-logic.md
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Star, Phone, Mail, Wrench, Truck } from 'lucide-react';

const BASE = '/api/marketing/library';
const STATUSES = ['To ask', 'Asked', 'Got it', 'Said no'];
const CHIP = { 'To ask': 'bg-amber-50 text-amber-800', Asked: 'bg-blue-50 text-blue-700', 'Got it': 'bg-emerald-50 text-emerald-700', 'Said no': 'bg-gray-100 text-gray-500' };
const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : '–');

/** "Got it": pick a Testimonial or upload one, with the customer's agreement. */
function LinkDialog({ row, canAdd, onClose, onDone }) {
  const { toast } = useToast();
  const [pick, setPick] = useState('');
  const [mode, setMode] = useState('pick');
  const [title, setTitle] = useState(row ? `${row.customer} – testimonial` : '');
  const [file, setFile] = useState(null);
  const [link, setLink] = useState('');
  const [consent, setConsent] = useState(false);
  const [note, setNote] = useState(row?.note || '');
  const [busy, setBusy] = useState(false);
  const list = useQuery({
    queryKey: ['mkt-library', 'testimonials'], enabled: !!row,
    queryFn: async () => {
      const [ok, waiting] = await Promise.all([apiRequest('GET', `${BASE}?kind=Testimonial`), apiRequest('GET', `${BASE}?show=approval`)]);
      return [...(ok.files || []), ...(waiting.files || []).filter((f) => f.kind === 'Testimonial')];
    },
  });
  if (!row) return null;
  const save = async () => {
    setBusy(true);
    try {
      let asset = pick;
      if (mode === 'new') {
        const fd = new FormData();
        fd.append('kind', 'Testimonial'); fd.append('general', 'true'); fd.append('title', title);
        if (link.trim()) fd.append('link', link.trim()); else if (file) fd.append('files', file);
        const r = await apiRequest('POST', BASE, fd);
        asset = r.files?.[0]?.id;
      }
      await apiRequest('POST', `${BASE}/happy/${row.source}/${row.id}/link`, { asset, consent, note });
      toast({ title: 'Got it', description: mode === 'new' ? 'The testimonial is added (it goes through approval) and linked.' : 'Linked.' });
      onDone();
    } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  const ready = consent && (mode === 'pick' ? !!pick : title.trim() && (file || link.trim()));
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogTitle>Testimonial · {row.customer}</DialogTitle>
        <div className="flex gap-2 text-sm">
          {[['pick', 'Pick from the library'], ...(canAdd ? [['new', 'Upload a new one']] : [])].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setMode(k)} className={`rounded-md border px-3 py-1.5 ${mode === k ? 'border-blue-500 font-semibold text-blue-700' : 'border-gray-200 text-gray-600'}`}>{l}</button>
          ))}
        </div>
        {mode === 'pick' ? (
          <div className="max-h-56 space-y-1 overflow-y-auto text-sm">
            {list.isLoading ? <p className="text-gray-400">Loading…</p> : !(list.data || []).length ? <p className="text-gray-400">No testimonial in the library yet: upload one.</p>
              : list.data.map((f) => (
                <label key={f.id} className="flex items-center gap-2 rounded px-2 py-1 hover:bg-gray-50">
                  <input type="radio" name="testimonial" checked={pick === f.id} onChange={() => setPick(f.id)} />
                  <span className="flex-1 truncate">{f.title}</span>
                  <span className="text-xs text-gray-400">{f.status}{f.customerName ? ` · ${f.customerName}` : ''}</span>
                </label>
              ))}
          </div>
        ) : (
          <div className="space-y-2 text-sm">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" maxLength={120} />
            <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="A YouTube / Google Drive link (or choose a file below)" />
            {!link.trim() && <input type="file" accept="video/mp4,video/quicktime,image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} />}
            <p className="text-xs text-gray-500">It goes through approval like any file.</p>
          </div>
        )}
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" maxLength={500} className="min-h-[60px] w-full rounded-md border border-gray-200 px-3 py-2 text-sm" />
        <label className="flex items-start gap-2 rounded-md bg-amber-50 p-2 text-sm text-amber-900">
          <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>The customer agreed to be shown publicly. Without it, Sales isn't offered the testimonial and it can't be posted.</span>
        </label>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={save} disabled={busy || !ready}>{busy ? 'Saving…' : 'Got it'}</Button></div>
      </DialogContent>
    </Dialog>
  );
}

/** "Asked" / "Said no": a short note. */
function NoteDialog({ ask, onClose, onDone }) {
  const { toast } = useToast();
  const [note, setNote] = useState(ask?.row.note || '');
  const [busy, setBusy] = useState(false);
  if (!ask) return null;
  const save = async () => {
    setBusy(true);
    try { await apiRequest('POST', `${BASE}/happy/${ask.row.source}/${ask.row.id}`, { status: ask.status, note }); toast({ title: ask.status }); onDone(); }
    catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{ask.status} · {ask.row.customer}</DialogTitle>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={ask.status === 'Asked' ? 'e.g. Called, will send a video on Monday' : 'e.g. Not comfortable on camera'} maxLength={500} className="min-h-[80px] w-full rounded-md border border-gray-200 px-3 py-2 text-sm" autoFocus />
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={save} disabled={busy}>Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}

export default function HappyCustomers({ can = {} }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [linkRow, setLinkRow] = useState(null);
  const [ask, setAsk] = useState(null);
  const qs = new URLSearchParams({ page: String(page), ...(from ? { from } : {}), ...(to ? { to } : {}), ...(status ? { status } : {}) }).toString();
  const res = useQuery({ queryKey: ['mkt-library', 'happy', qs], queryFn: () => apiRequest('GET', `${BASE}/happy?${qs}`), placeholderData: (p) => p });
  const refresh = () => { setLinkRow(null); setAsk(null); qc.invalidateQueries({ queryKey: ['mkt-library'] }); };
  const reset = async (row) => {
    try { await apiRequest('POST', `${BASE}/happy/${row.source}/${row.id}`, { status: 'To ask' }); refresh(); } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); }
  };
  const d = res.data;
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500">Customers who rated their installation 4 or 5 stars, or closed a complaint as satisfied. Ask them for a video or a few words, and add it as a Testimonial.</p>
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label className="space-y-1 text-xs text-gray-500"><span className="block">From</span><Input type="date" value={from || d?.range?.from || ''} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="h-9 w-40" /></label>
        <label className="space-y-1 text-xs text-gray-500"><span className="block">To</span><Input type="date" value={to || d?.range?.to || ''} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="h-9 w-40" /></label>
        <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="h-9 rounded-md border border-gray-200 bg-white px-2">
          <option value="">Any status</option>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <span className="text-gray-400">{d ? `${d.total.toLocaleString('en-IN')} customer${d.total === 1 ? '' : 's'}` : ''}</span>
      </div>
      {res.isError ? <p className="text-sm text-red-600">{res.error.message}</p> : !d ? <div className="h-48 animate-pulse rounded-xl bg-gray-100" /> : !d.rows.length ? (
        <p className="rounded-xl border border-dashed border-gray-200 py-10 text-center text-sm text-gray-400">No happy customer in this period{status ? ` with "${status}"` : ''}.</p>
      ) : (
        <div className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
          {d.rows.map((r) => (
            <div key={`${r.source}:${r.id}`} className="flex flex-col gap-2 p-3 text-sm md:flex-row md:items-start">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-gray-900">{r.customer || 'No name'}</span>
                  <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${CHIP[r.status]}`}>{r.status}</span>
                  <span className="flex items-center gap-1 text-xs text-gray-500">{r.source === 'installation' ? <><Truck className="h-3.5 w-3.5" />Installation · {Array.from({ length: r.stars || 0 }).map((_, i) => <Star key={i} className="h-3 w-3 fill-amber-400 text-amber-400" />)}</> : <><Wrench className="h-3.5 w-3.5" />Complaint closed as satisfied</>}</span>
                  <span className="text-xs text-gray-400">{day(r.at)}{r.ref ? ` · ${r.ref}` : ''}</span>
                </p>
                <p className="text-xs text-gray-600">{r.machine}</p>
                <p className={`text-sm ${r.ownWords ? 'text-gray-800' : 'italic text-gray-400'}`}>{r.ownWords ? `"${r.comment}"` : 'No words of their own'}</p>
                <p className="flex flex-wrap gap-3 text-xs text-gray-500">
                  {r.phone && <a href={`tel:${r.phone}`} className="flex items-center gap-1 hover:text-blue-700"><Phone className="h-3 w-3" />{r.phone}</a>}
                  {r.email && <a href={`mailto:${r.email}`} className="flex items-center gap-1 hover:text-blue-700"><Mail className="h-3 w-3" />{r.email}</a>}
                </p>
                {(r.note || r.byName) && <p className="text-xs text-gray-500">{r.note ? `"${r.note}"` : ''} {r.byName && <span className="text-gray-400">{r.byName}, {day(r.statusAt)}</span>}</p>}
                {r.testimonial && <p className="text-xs text-emerald-700">Testimonial: {r.testimonial.title} ({r.testimonial.status})</p>}
              </div>
              {can.edit && (
                <div className="flex flex-wrap gap-1.5">
                  {r.status !== 'Asked' && <Button size="sm" variant="outline" onClick={() => setAsk({ row: r, status: 'Asked' })}>Asked</Button>}
                  <Button size="sm" variant="outline" className="text-emerald-700" onClick={() => setLinkRow(r)}>{r.status === 'Got it' ? 'Change testimonial' : 'Got it'}</Button>
                  {r.status !== 'Said no' && <Button size="sm" variant="ghost" onClick={() => setAsk({ row: r, status: 'Said no' })}>Said no</Button>}
                  {r.status !== 'To ask' && <Button size="sm" variant="ghost" className="text-gray-400" onClick={() => reset(r)}>Undo</Button>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {d && d.pages > 1 && (
        <div className="flex items-center justify-center gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-gray-500">Page {d.page} of {d.pages}</span>
          <Button size="sm" variant="outline" disabled={page >= d.pages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
      {linkRow && <LinkDialog key={`${linkRow.source}:${linkRow.id}`} row={linkRow} canAdd={can.add} onClose={() => setLinkRow(null)} onDone={refresh} />}
      {ask && <NoteDialog key={`${ask.row.source}:${ask.row.id}:${ask.status}`} ask={ask} onClose={() => setAsk(null)} onDone={refresh} />}
    </div>
  );
}
