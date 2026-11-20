// Order Tracking (feature 12, 2026-11-14): where a customer's order is, in a
// sentence the team can read out, with details for the team and a notes list of
// what customers were told. Read-only apart from the notes.
// Rules: server/docs/client-features-2026-11/12-order-tracker-logic.md
// Server: /api/order-tracking (services/orderTracking/trackerService.js).
import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { Search, ArrowLeft, Copy, Phone, MapPin, MessageSquarePlus, Clock, ChevronLeft, ChevronRight, AlertTriangle } from 'lucide-react';

const SHOWS = [['open', 'On their way'], ['delivered', 'Delivered'], ['all', 'All']];
const CHIP = 'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap';
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const STATE_TONE = {
  verified: 'bg-emerald-50 text-emerald-700 border-emerald-200', approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200', rejected: 'bg-red-50 text-red-700 border-red-200',
};

// The 8-step bar; `bar` is the step the order (or item) is in now.
function StageBar({ labels, bar, compact = false }) {
  if (compact) {
    return (
      <div className="flex items-center gap-0.5" title={labels[bar]}>
        {labels.map((l, i) => <span key={l} className={`h-1.5 w-3 rounded-full ${i < bar ? 'bg-blue-500' : i === bar ? (bar === labels.length - 1 ? 'bg-emerald-500' : 'bg-amber-400') : 'bg-slate-200'}`} />)}
      </div>
    );
  }
  return (
    <div className="flex items-start w-full overflow-x-auto thin-scrollbar pb-1">
      {labels.map((l, i) => {
        const done = i < bar || bar === labels.length - 1;
        const now = i === bar && bar !== labels.length - 1;
        return (
          <div key={l} className="flex-1 min-w-[5.5rem] flex flex-col items-center relative">
            {i > 0 && <span className={`absolute top-2.5 right-1/2 w-full h-0.5 ${i <= bar ? 'bg-blue-500' : 'bg-slate-200'}`} />}
            <span className={`relative z-10 h-5 w-5 rounded-full border-2 ${done ? 'bg-blue-500 border-blue-500' : now ? 'bg-amber-400 border-amber-400 ring-4 ring-amber-100' : 'bg-white border-slate-300'}`} />
            <span className={`mt-1.5 text-[11px] text-center leading-tight ${now ? 'font-bold text-amber-700' : done ? 'text-slate-700' : 'text-slate-400'}`}>{l}</span>
          </div>
        );
      })}
    </div>
  );
}

function OrderList({ onOpen }) {
  const [search, setSearch] = useState('');
  const [searchFor, setSearchFor] = useState('');
  const [show, setShow] = useState('open');
  const [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setSearchFor(search.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['order-tracking', 'list', searchFor, show, page],
    queryFn: () => apiRequest('GET', `/api/order-tracking/orders?${new URLSearchParams({ search: searchFor, show, page: String(page), limit: '20' })}`),
    placeholderData: (prev) => prev,
  });
  const rows = data?.orders || [];
  const pg = data?.pagination || { page: 1, pages: 1, total: 0 };

  // While searching: matches per tab. If none here, open the tab that has it
  // (decided once per search; picking a tab yourself is never undone) — the same
  // as Production → Orders. "All" only when the order is in neither of the others
  // (e.g. a cancelled one).
  const counts = searchFor && data?.searchCounts?.search === searchFor ? data.searchCounts : null;
  const decidedFor = useRef(null);
  const [jumped, setJumped] = useState(null);
  useEffect(() => {
    if (!counts || decidedFor.current === searchFor) return;
    decidedFor.current = searchFor;
    if ((counts[show] || 0) > 0 || counts.all === 0) return;
    const other = SHOWS.map(([k]) => k).filter((k) => k !== show && k !== 'all' && counts[k] > 0);
    const to = other.length === 1 ? other[0] : 'all';
    setJumped({ from: show, to, search: searchFor });
    setShow(to); setPage(1);
  }, [counts, searchFor, show]);
  const pickShow = (k) => { decidedFor.current = searchFor; setJumped(null); setShow(k); setPage(1); };
  const label = (k) => SHOWS.find(([x]) => x === k)?.[1] || k;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[16rem] max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input className="pl-9" placeholder="Order no., mobile, customer or company name" value={search} onChange={(e) => { setSearch(e.target.value); setJumped(null); }} />
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 gap-1">
          {SHOWS.map(([k, text]) => (
            <button key={k} onClick={() => pickShow(k)}
              className={`px-3 py-1.5 rounded-md text-sm font-semibold transition-colors inline-flex items-center gap-1.5 ${show === k ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
              {text}
              {counts && (
                <span className={`min-w-[1.25rem] px-1.5 rounded-full text-[11px] leading-5 text-center ${show === k ? 'bg-white/25 text-white' : counts[k] > 0 ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-400'}`}>{counts[k]}</span>
              )}
            </button>
          ))}
        </div>
        {isFetching && !isLoading && <span className="text-xs text-slate-400">Updating…</span>}
      </div>
      {counts && jumped?.search === searchFor && (
        <p className="text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded-md px-3 py-2">
          No order {jumped.from === 'open' ? 'on its way' : 'delivered'} matches “{searchFor}”, so this is <b>{label(jumped.to)}</b>, where it was found.
        </p>
      )}

      <Card className="border-none shadow-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto thin-scrollbar">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-left">
                  {['Order', 'Customer', 'Ordered', 'Promised', 'Where it is', ''].map((h) => <th key={h} className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 whitespace-nowrap">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={6} className="text-center py-12 text-slate-400">Loading orders…</td></tr>
                ) : error && !data ? (
                  <tr><td colSpan={6} className="text-center py-12 text-red-600">{/403|Access denied/i.test(error.message || '') ? "You don't have the Order Tracking permission. Ask your Company Admin." : (error.message || 'Could not load the orders.')}</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-12 text-slate-400">{searchFor ? `No order matches "${searchFor}".` : 'No orders here.'}</td></tr>
                ) : rows.map((o) => (
                  <tr key={o.orderCode} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => onOpen(o.orderCode)}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-blue-700 whitespace-nowrap">{o.orderCode}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800 truncate max-w-[16rem]">{o.name}</div>
                      <div className="text-xs text-slate-500">{o.mobile}{o.company && o.company !== o.name ? ` · ${o.company}` : ''}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{fmtDate(o.orderDate)}</td>
                    <td className={`px-4 py-3 text-xs whitespace-nowrap ${o.lateDays ? 'text-red-600 font-semibold' : 'text-slate-600'}`}>
                      {o.promised ? fmtDate(o.promised) : <span className="text-slate-400">No date</span>}{o.lateDays ? ` · ${o.lateDays} d late` : ''}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <StageBar labels={['Placed', 'Verified', 'Order form', 'In work', 'Final QC', 'Packing', 'Dispatched', 'Delivered']} bar={o.bar} compact />
                        <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">{o.stage}</span>
                        {o.flag && <span className={`${CHIP} bg-slate-100 text-slate-600 border-slate-200`}>{o.flag}</span>}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{o.items} item{o.items === 1 ? '' : 's'}</div>
                    </td>
                    <td className="px-4 py-3 text-right"><Button size="sm" variant="outline" className="h-7 text-xs" onClick={(e) => { e.stopPropagation(); onOpen(o.orderCode); }}>Open</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pg.total > 0 && (
            <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-100 text-xs text-slate-500">
              <span>{pg.total} order{pg.total === 1 ? '' : 's'} · page {pg.page} of {pg.pages}</span>
              <div className="flex gap-1">
                <Button size="sm" variant="outline" className="h-7" disabled={pg.page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="outline" className="h-7" disabled={pg.page >= pg.pages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function OrderDetail({ orderCode, onBack }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const { data, isLoading, error } = useQuery({
    queryKey: ['order-tracking', 'one', orderCode],
    queryFn: () => apiRequest('GET', `/api/order-tracking/orders/${encodeURIComponent(orderCode)}`).then((r) => r.data),
  });
  const addNote = useMutation({
    mutationFn: () => apiRequest('POST', `/api/order-tracking/orders/${encodeURIComponent(orderCode)}/notes`, { note }),
    onSuccess: () => { setNote(''); qc.invalidateQueries({ queryKey: ['order-tracking', 'one', orderCode] }); toast({ title: 'Note saved' }); },
    onError: (e) => toast({ title: 'Could not save the note', description: e.message, variant: 'destructive' }),
  });
  const copy = (text) => {
    try { navigator.clipboard.writeText(text); toast({ title: 'Copied' }); } catch { /* clipboard blocked */ }
  };

  if (isLoading) return <p className="text-slate-400 py-12 text-center">Loading {orderCode}…</p>;
  if (error || !data) {
    return (
      <div className="space-y-3">
        <Button variant="outline" size="sm" onClick={onBack}><ArrowLeft className="h-4 w-4 mr-1" /> Back to list</Button>
        <p className="text-red-600">{error?.message || 'Order not found.'}</p>
      </div>
    );
  }
  const h = data.header;
  return (
    <div className="space-y-4">
      <Button variant="outline" size="sm" onClick={onBack}><ArrowLeft className="h-4 w-4 mr-1" /> Back to list</Button>

      {/* Header */}
      <Card className="border-none shadow-sm">
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="font-mono text-lg font-bold text-blue-700">{data.orderCode}</div>
              <div className="text-base font-semibold text-slate-900">{h.name}</div>
              <div className="text-sm text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5">
                {h.mobile && <a href={`tel:${h.mobile}`} className="inline-flex items-center gap-1 hover:text-blue-700"><Phone className="h-3.5 w-3.5" />{h.mobile}</a>}
                {h.company && h.company !== h.name && <span>{h.company}</span>}
                <span>Ordered {fmtDate(h.orderDate)}</span>
              </div>
            </div>
            <div className="text-right space-y-1.5">
              <div className={`text-sm font-semibold ${h.lateDays ? 'text-red-600' : h.promised ? 'text-emerald-700' : 'text-slate-500'}`}>{h.promiseText}</div>
              <div className="flex flex-wrap justify-end gap-1.5">
                <span className={`${CHIP} ${STATE_TONE[h.dealVerification] || STATE_TONE.pending}`}>Deal verification: {h.dealVerification}</span>
                <span className={`${CHIP} ${STATE_TONE[h.paymentCheck] || STATE_TONE.pending}`}>Payment check: {h.paymentCheck}</span>
                {h.flag && <span className={`${CHIP} bg-slate-100 text-slate-700 border-slate-200`}>{h.flag}</span>}
              </div>
            </div>
          </div>
          <StageBar labels={data.barLabels} bar={data.bar} />
        </CardContent>
      </Card>

      {/* Items */}
      {data.items.length === 0 && (
        <Card className="border-none shadow-sm"><CardContent className="p-5 text-sm text-slate-500">
          {data.bar <= 1 ? "Sales hasn't submitted the order form yet, so there are no items to follow." : 'No items on this order.'}
        </CardContent></Card>
      )}
      {data.items.map((it) => (
        <Card key={String(it.saleItemId)} className="border-none shadow-sm">
          <CardContent className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-slate-900">{it.name} <span className="text-slate-500 font-normal">× {it.qty}</span></div>
              <span className={`${CHIP} bg-blue-50 text-blue-700 border-blue-200`}>{data.barLabels[it.bar]}{it.qty > 1 && it.ready > 0 && it.ready < it.qty ? ` · ${it.ready} of ${it.qty} ready` : ''}</span>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 mb-0.5">Tell the customer</div>
                  <p className="text-[15px] text-slate-900 leading-snug">{it.sentence}</p>
                </div>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-emerald-700" onClick={() => copy(it.sentence)} title="Copy"><Copy className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
            {it.detail.length > 0 && (
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1">For the team</div>
                <ul className="space-y-0.5">
                  {it.detail.map((d, i) => <li key={i} className="text-xs text-slate-600 flex gap-1.5"><span className="text-slate-300">•</span><span>{d}</span></li>)}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      ))}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Timeline */}
        <Card className="border-none shadow-sm">
          <CardContent className="p-5">
            <div className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-1.5"><Clock className="h-4 w-4 text-blue-500" /> Timeline</div>
            {data.timeline.length === 0 ? <p className="text-xs text-slate-400">Nothing dated yet.</p> : (
              <ol className="relative border-l border-slate-200 ml-1.5 space-y-2.5">
                {data.timeline.map((e, i) => (
                  <li key={i} className="ml-4">
                    <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-blue-400" />
                    <div className="text-xs text-slate-400">{e.dayOnly ? fmtDate(e.at) : fmtDateTime(e.at)}</div>
                    <div className="text-sm text-slate-700">{e.text}</div>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        {/* Enquiry notes */}
        <Card className="border-none shadow-sm">
          <CardContent className="p-5 space-y-3">
            <div className="text-sm font-bold text-slate-800 flex items-center gap-1.5"><MessageSquarePlus className="h-4 w-4 text-violet-500" /> What the customer was told</div>
            {data.canAddNote && (
              <div className="space-y-1.5">
                <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} rows={2}
                  placeholder="e.g. Customer asked about delivery; told it's in production, 2 of 4 steps done."
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">{note.length}/500 · the current stage ({data.barLabels[data.bar]}) is saved with it</span>
                  <Button size="sm" disabled={!note.trim() || addNote.isPending} onClick={() => addNote.mutate()}>{addNote.isPending ? 'Saving…' : 'Add note'}</Button>
                </div>
              </div>
            )}
            {data.notes.length === 0 ? <p className="text-xs text-slate-400">No enquiries noted yet.</p> : (
              <ul className="divide-y divide-slate-100">
                {data.notes.map((n) => (
                  <li key={n._id} className="py-2">
                    <div className="text-xs text-slate-400">{fmtDateTime(n.at)} · {n.byName}{n.toldStage ? ` · at ${n.toldStage}` : ''}</div>
                    <div className="text-sm text-slate-700 whitespace-pre-wrap">{n.note}</div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <p className="text-[11px] text-slate-400 flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> The sentence to read out never shows costs, people's names or vendor names. Those stay in the team details.</p>
    </div>
  );
}

export default function OrderTracking() {
  // ?order=ORD-0127 opens that order straight away.
  const [open, setOpen] = useState(() => {
    try { return new URLSearchParams(window.location.search).get('order') || null; } catch { return null; }
  });
  const go = (code) => {
    setOpen(code);
    try {
      const url = new URL(window.location.href);
      if (code) url.searchParams.set('order', code); else url.searchParams.delete('order');
      window.history.replaceState(null, '', url.toString());
    } catch { /* ignore */ }
  };
  return (
    <div className="p-6 space-y-5 bg-slate-50 min-h-screen">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><MapPin className="h-6 w-6 text-blue-600" /> Order Tracking</h1>
        <p className="text-slate-500 text-sm mt-0.5">Where a customer's order is, and what to tell them.</p>
      </div>
      {open ? <OrderDetail orderCode={open} onBack={() => go(null)} /> : <OrderList onOpen={go} />}
    </div>
  );
}
