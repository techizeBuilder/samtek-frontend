// Sales' delivery estimate (rebuilt 18 Nov 2026; the old RDBOM estimator is retired).
// Pick items + quantities (or start from a lead's quotation), set travel days, and
// get the likely date, the date to commit (with the Company Admin's buffer) and
// "delivered by", with what decided it and who it counted on. From a lead, "Use
// this date" saves it on the lead and the order form starts from it.
// Server: /api/delivery-estimate. Design: docs/delivery-estimate/01-logic.md.
import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, X, Plus, CalendarClock, AlertTriangle, Loader2, Users, CheckCircle2 } from 'lucide-react';
import DeliveryEstimateExplain from './DeliveryEstimateExplain';

const fmt = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '–');

// One line of "what decided it", in words.
// Revision 19 Nov: reasons name the step, and a unit can wait for a part's unit.
function reasonText(w) {
  const at = w.step ? ` — ${w.step}` : '';
  // I4 (19 Nov): a wait inside one day says it was hours, not "free only from" the same date.
  if (w.kind === 'people' && w.readyFrom === w.startedOn) return `${w.part}${at}: waited ${w.waitHours ? `${w.waitHours} h` : 'a few hours'} on ${fmt(w.readyFrom)} for people to be free`;
  if (w.kind === 'people') return `${w.part}${at}: ready from ${fmt(w.readyFrom)}, but people are free only from ${fmt(w.startedOn)}`;
  if (w.kind === 'material') return `${w.why || `${w.part}: material`}${w.step ? ` (needed for ${w.step})` : ''} — ${fmt(w.date)}`;
  if (w.kind === 'part') return `${w.part} unit ${w.unit}${at}: waited for ${w.child} unit ${w.childUnit}, ready ${fmt(w.readyOn)}`;
  if (w.kind === 'jobwork') return `${w.part}: ${w.step} goes out ${fmt(w.sentOn)}, back ${fmt(w.back)}${w.usableFrom !== w.back ? `, usable ${fmt(w.usableFrom)}` : ''}`;
  if (w.kind === 'stockOrder') return `From ${w.part}, already being built for stock — finishing ${fmt(w.date)}`;
  return '';
}
// §13 (19 Nov): Purchase owns the usual days to buy and job-work time, on Purchase → Inventory.
const unknownText = (u) => (u.kind === 'step' ? `No time known for "${u.what}" on ${u.job} — R&D can type its usual hours per piece on the BOM step`
  : u.kind === 'jobwork' ? `No usual days for job work "${u.what}" on ${u.job} — Purchase can type them on Purchase → Inventory → Job Work Time`
  : u.kind === 'material' ? `${u.what} — Purchase can type its usual days to buy on Purchase → Inventory${u.listed === false ? ' (tick Purchase on the item first, so it\'s listed there)' : ''}`
  : `${u.job}: ${u.what}`);

export default function DeliveryEstimatorModal({ open, onOpenChange, lead = null, onSaved }) {
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const [chosen, setChosen] = useState([]); // [{ _id, name, code, route, qty }]
  const [travel, setTravel] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);

  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    apiRequest('GET', `/api/delivery-estimate/items?search=${encodeURIComponent(q)}&limit=20`).then((d) => { if (alive) setFound(d.items || []); }).catch(() => {});
    return () => { alive = false; };
  }, [q, open]);
  // Start: the usual travel days, and a lead's quotation items (looked up by code).
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setResult(null); setError(''); setSaved(null); setSearch('');
    apiRequest('GET', '/api/delivery-estimate/settings').then((d) => { if (alive) setTravel(String(d.data?.travelDaysDefault ?? 2)); }).catch(() => setTravel('2'));
    const lines = (lead?.quotationItems || []).filter((it) => it?.code);
    if (!lines.length) { setChosen([]); return () => { alive = false; }; }
    Promise.all(lines.map((it) => apiRequest('GET', `/api/delivery-estimate/items?search=${encodeURIComponent(it.code)}&limit=5`)
      .then((d) => { const m = (d.items || []).find((x) => x.code === it.code); return m ? { ...m, qty: Number(it.quantity) || 1 } : null; })
      .catch(() => null)))
      .then((rows) => { if (alive) setChosen(rows.filter(Boolean)); });
    return () => { alive = false; };
  }, [open, lead?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (it) => { setResult(null); setChosen((c) => (c.some((x) => x._id === it._id) ? c : [...c, { ...it, qty: 1 }])); };
  const run = async () => {
    setBusy(true); setError(''); setResult(null); setSaved(null);
    try {
      const d = await apiRequest('POST', '/api/delivery-estimate/estimate', { items: chosen.map((c) => ({ itemId: c._id, qty: Number(c.qty) || 1 })), travelDays: travel === '' ? undefined : Number(travel) });
      setResult(d.data);
    } catch (e) { setError(e?.message || 'Could not estimate'); } finally { setBusy(false); }
  };
  const useDate = async () => {
    if (!lead?._id || !result?.canEstimate) return;
    setBusy(true); setError('');
    try {
      const why = (result.items || []).flatMap((i) => i.decidedBy || []).map(reasonText).filter(Boolean).slice(0, 4).join(' · ');
      const d = await apiRequest('PUT', `/api/delivery-estimate/leads/${lead._id}`, { ...result, why });
      setSaved(d.data);
      onSaved?.(d.data.deliveryEstimate);
    } catch (e) { setError(e?.message || 'Could not save'); } finally { setBusy(false); }
  };

  const prev = lead?.deliveryEstimate || null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CalendarClock className="h-5 w-5 text-blue-600" /> Estimate delivery date{lead?.leadCode ? ` — ${lead.leadCode}` : ''}</DialogTitle>
          <DialogDescription>Uses stock, open POs, job work and who is really free. Nothing is reserved or assigned.</DialogDescription>
        </DialogHeader>

        {/* Pick items */}
        <div className="grid md:grid-cols-2 gap-3">
          <div className="space-y-2">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search machines and motors" className="pl-8 h-9" />
            </div>
            <div className="border border-slate-100 rounded-md max-h-48 overflow-y-auto divide-y divide-slate-50">
              {found.length === 0 && <p className="text-xs text-slate-400 p-2">Nothing found.</p>}
              {found.map((it) => (
                <button key={it._id} type="button" onClick={() => add(it)} className="w-full text-left px-2 py-1.5 text-xs hover:bg-blue-50 flex items-center justify-between gap-2">
                  <span><span className="font-medium text-slate-800">{it.name}</span> <span className="text-slate-400">{it.code}</span></span>
                  <span className="flex items-center gap-1"><Badge variant="outline" className="text-[10px]">{it.route}</Badge><Plus className="h-3.5 w-3.5 text-blue-600" /></span>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-600">This order</p>
            {chosen.length === 0 && <p className="text-xs text-slate-400">Pick one or more items on the left.</p>}
            {chosen.map((c) => (
              <div key={c._id} className="flex items-center gap-2 text-xs">
                <span className="flex-1 truncate"><span className="font-medium">{c.name}</span> <span className="text-slate-400">{c.code}</span></span>
                <Input type="number" min="1" className="h-7 w-16" value={c.qty} onChange={(e) => { setResult(null); setChosen((s) => s.map((x) => (x._id === c._id ? { ...x, qty: e.target.value } : x))); }} />
                <button type="button" onClick={() => { setResult(null); setChosen((s) => s.filter((x) => x._id !== c._id)); }} className="text-slate-400 hover:text-red-500"><X className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            <label className="flex items-center gap-2 text-xs text-slate-600 pt-1">
              Travel to the customer
              <Input type="number" min="0" className="h-7 w-16" value={travel} onChange={(e) => { setResult(null); setTravel(e.target.value); }} /> days
            </label>
            <Button onClick={run} disabled={busy || !chosen.length} className="w-full">{busy && !result ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <CalendarClock className="h-4 w-4 mr-1.5" />}Estimate</Button>
          </div>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        {/* §11 change 7: the date is still given, but Production can't start the machine until R&D approves its BOM. */}
        {(result?.warnings || []).length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 space-y-0.5">
            {result.warnings.map((w, i) => (
              <p key={i} className="flex items-start gap-1.5"><AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-600" />
                {w.kind === 'bom' ? `${w.part}: R&D hasn't approved its BOM yet. The date counts on the current BOM, and Production can't start it until R&D approves.` : (w.text || w.part)}</p>
            ))}
          </div>
        )}

        {/* Result */}
        {result && !result.canEstimate && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm space-y-1">
            <p className="font-semibold text-amber-800 flex items-center gap-1.5"><AlertTriangle className="h-4 w-4" /> {result.beyond ? 'More than a year of work — no date.' : 'Can\'t estimate yet'}</p>
            {(result.unknown || []).map((u, i) => <p key={i} className="text-xs text-amber-900">• {unknownText(u)}</p>)}
          </div>
        )}
        {result?.canEstimate && (
          <div className="space-y-3">
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs text-blue-700">Date to commit</p>
                <p className="text-2xl font-bold text-blue-900">{fmt(result.commit)}</p>
                <p className="text-xs text-blue-700">Likely {fmt(result.likely)} + buffer {result.buffer} working day{result.buffer === 1 ? '' : 's'}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-600">Delivered by</p>
                <p className="text-lg font-semibold text-slate-800">{fmt(result.deliveredBy)}</p>
                <p className="text-xs text-slate-500">+ {result.travelDays} travel day{result.travelDays === 1 ? '' : 's'}</p>
              </div>
              <Badge className={result.sure === 'Good' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}>How sure: {result.sure}</Badge>
            </div>
            {(result.items || []).map((it) => (
              <div key={it.key} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                <p className="font-semibold text-slate-800">{it.label} × {it.qty} — likely {fmt(it.likely)}{(result.items || []).length > 1 && it.likely === result.likely ? ' (sets the date)' : ''}</p>
                {(it.decidedBy || []).map((w, i) => <p key={i} className="text-slate-600">• {reasonText(w)}</p>)}
              </div>
            ))}
            {(result.countedOn || []).length > 0 && (
              <p className="text-xs text-slate-600 flex items-start gap-1.5"><Users className="h-3.5 w-3.5 mt-0.5" /> Counted on: {result.countedOn.map((c) => `${c.team} (${c.people} ${c.people === 1 ? 'person' : 'people'}) from ${fmt(c.from)}`).join('; ')}. Production can plan them in to keep the date.</p>
            )}
            {(result.fasterWith || []).map((f) => <p key={f.part} className="text-xs text-slate-500">Could be faster with up to {f.most} people on {f.part} (usually {f.usual}).</p>)}
            {result.sure === 'Rough' && (
              <p className="text-xs text-amber-700">Rough because: {[
                // I5 (20 Nov) / feature 19 (21 Nov): step hours that are R&D's figures, not approved by the Company Admin yet.
                (result.typed || []).length ? `typed numbers used (${result.typed.slice(0, 4).join(', ')}${result.typed.length > 4 ? '…' : ''})${(result.typedHours || []).length ? ', including step hours R&D typed that the Company Admin hasn\'t approved yet' : ''}` : '',
                (result.roughOrders || []).length ? `${result.roughOrders.length} open order${result.roughOrders.length === 1 ? ' has' : 's have'} steps with no time (counted 1 day each)` : '',
              ].filter(Boolean).join('; ') || 'little history yet'}.</p>
            )}
            <p className="text-[11px] text-slate-400">Attendance: {result.attendance}. An estimate, not a promise — the buffer covers the usual surprises.</p>
            <DeliveryEstimateExplain />
            {lead?._id && (
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                <p className="text-xs text-slate-500">{prev ? `Saved before: commit ${fmt(prev.commit)} (estimated ${new Date(prev.at).toLocaleDateString('en-IN')})` : 'Not saved on this lead yet.'}</p>
                {saved
                  ? <span className="text-xs text-emerald-700 flex items-center gap-1"><CheckCircle2 className="h-4 w-4" /> Saved on the lead{saved.previous ? ` (was ${fmt(saved.previous.commit)})` : ''}. The order form starts from {fmt(saved.deliveryEstimate.deliveredBy)}.</span>
                  : <Button size="sm" onClick={useDate} disabled={busy}>Use this date</Button>}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
