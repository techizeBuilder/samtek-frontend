// Feature 60 slice 3 (15 Dec 2026): Sales sends the library's material to a buyer.
//   <MaterialWindow lead={…} open onClose />  — the lead card's "Material" button (server: /api/leads/:id/material…)
//   <MaterialPanel />                          — the Marketing Content page, no lead (server: /api/sales/material…)
// The server picks what may be offered (approved, not an Ad design, own company) and checks every send again.
// server/docs/client-features-2026-12/60-marketing-library-slice3-logic.md, -plan.md
import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { mediaUrl, mediaOrigin } from '@/lib/mediaUrl';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { FileText, Film, Image as ImageIcon, Link2, ExternalLink, Search, Send, MessageCircle, Mail, Megaphone, X } from 'lucide-react';

const MAX = 20;
const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }) : '');
const iconOf = (f) => (f.isLink ? Link2 : f.kind === 'Photo' ? ImageIcon : f.kind === 'Video' ? Film : FileText);

function FileRow({ f, on, toggle }) {
  const Icon = iconOf(f);
  return (
    <label className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-sm ${on ? 'border-blue-300 bg-blue-50' : 'border-slate-200 bg-white hover:bg-slate-50'}`}>
      <input type="checkbox" className="h-4 w-4" checked={on} onChange={toggle} />
      <Icon className="h-4 w-4 flex-shrink-0 text-slate-500" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-slate-800">{f.title}</span>
        <span className="flex flex-wrap gap-x-2 text-[11px] text-slate-500">
          <span>{f.kind}</span>
          {f.marked && <span className="font-semibold text-amber-700">★ {f.marked}</span>}
          {f.from === 'productMaster' && <span>From the Product Master</span>}
          {f.sentCount > 0 && <span>Sent {f.sentCount} {f.sentCount === 1 ? 'time' : 'times'}</span>}
        </span>
      </span>
      {f.url && (
        <a href={mediaUrl(f.url)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="flex-shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-600" title="Open">
          <ExternalLink className="h-4 w-4" />
        </a>
      )}
    </label>
  );
}

function Group({ title, note, files, picked, toggle }) {
  if (!files?.length) return null;
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}{note && <span className="ml-2 font-normal normal-case tracking-normal text-slate-400">{note}</span>}</p>
      {files.map((f) => <FileRow key={f.id} f={f} on={picked.has(f.id)} toggle={() => toggle(f.id)} />)}
    </div>
  );
}

/** The window's body. lead: the lead (its _id, leadCode, productRequired), or null on Marketing Content. */
export function MaterialPanel({ lead = null, onSent }) {
  const { toast } = useToast();
  const leadId = lead?._id || null;
  const base = leadId ? `/api/leads/${leadId}/material` : '/api/sales/material';
  const [productId, setProductId] = useState('');
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [picked, setPicked] = useState(new Set());
  const [method, setMethod] = useState('WhatsApp');
  const [to, setTo] = useState(null);
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['material', leadId || 'page', productId],
    queryFn: () => apiRequest('GET', `${base}${productId ? `?product=${productId}` : ''}`),
    // F33 (25 Dec 2026): what Marketing approved a minute ago must show: fetched fresh each time the window opens or the
    // product changes (the app-wide rule keeps answers until a reload).
    staleTime: 0,
    refetchOnMount: 'always',
  });
  useEffect(() => { if (to === null && data) setTo(data.buyer || { name: '', mobile: '', email: '' }); }, [data, to]);
  useEffect(() => { setPicked(new Set()); }, [productId]);
  useEffect(() => {
    const s = q.trim();
    if (!s) { setResults([]); return undefined; }
    const t = setTimeout(async () => {
      try { setResults((await apiRequest('GET', `${base}/products?q=${encodeURIComponent(s)}`)).products || []); } catch { setResults([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [q, base]);

  const toggle = (id) => setPicked((p) => {
    const n = new Set(p);
    if (n.has(id)) n.delete(id);
    else if (n.size >= MAX) toast({ title: `At most ${MAX} files at once`, variant: 'destructive' });
    else n.add(id);
    return n;
  });
  const pick = (p) => { setProductId(p.id); setQ(''); setResults([]); };
  const who = to || { name: '', mobile: '', email: '' };

  const send = async () => {
    setBusy(true);
    try {
      const r = await apiRequest('POST', `${base}/send`, { files: [...picked], method, name: who.name, mobile: who.mobile, email: who.email, product: data?.product?.id || '', base: mediaOrigin() });
      if (r.how === 'opened' && r.waMeUrl) window.open(r.waMeUrl, '_blank');
      if (r.how === 'mailto' && r.mailto) window.open(`mailto:${r.mailto.to}?subject=${encodeURIComponent(r.mailto.subject)}&body=${encodeURIComponent(r.mailto.body)}`, '_blank');
      toast({ title: r.how === 'sent' ? `Sent by ${method}` : method === 'WhatsApp' ? 'WhatsApp opened: press Send there' : 'Email app opened: press Send there', description: r.recorded });
      setPicked(new Set());
      refetch();
      onSent?.();
    } catch (e) { toast({ title: 'Not sent', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  const askNow = async () => {
    setBusy(true);
    try {
      await apiRequest('POST', `/api/leads/${leadId}/material/ask`, { product: data?.product?.id || '', productName: data?.product?.name || ask.productName, notes: ask.notes } /* F31: the name of the product the id is */);
      toast({ title: 'Asked Marketing', description: 'You get a bell when they answer; the files then show here.' });
      setAsk(null);
      refetch();
    } catch (e) { toast({ title: 'Not sent', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };

  const answered = (data?.requests || []).filter((r) => r.status === 'Approved' && r.files.length);
  const open = (data?.requests || []).filter((r) => r.status !== 'Approved' || !r.files.length);
  const nothing = data && !answered.length && !data.productFiles?.length && !data.generalFiles?.length;

  return (
    <div className="space-y-4">
      {/* Which product */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-500">Product:</span>
          {data?.product ? <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">{data.product.name}{data.product.code ? ` · ${data.product.code}` : ''}</span>
            : <span className="text-xs text-slate-400">{lead ? 'none matched the lead\'s words' : 'search one'}</span>}
          {(data?.suggestions || []).filter((s) => s.id !== data?.product?.id).map((s) => (
            <button key={s.id} type="button" onClick={() => pick(s)} className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:border-blue-300 hover:text-blue-700">{s.name}</button>
          ))}
        </div>
        {lead?.productRequired && <p className="text-[11px] text-slate-400">The lead asked for: {lead.productRequired}</p>}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search another product by name or code" className="pl-8" />
          {results.length > 0 && (
            <div className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-slate-200 bg-white shadow">
              {results.map((p) => <button key={p.id} type="button" onClick={() => pick(p)} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50">{p.name}{p.code ? <span className="ml-2 text-xs text-slate-400">{p.code}</span> : null}</button>)}
            </div>
          )}
        </div>
      </div>

      {isLoading ? <p className="text-sm text-slate-400">Loading…</p> : error ? <p className="text-sm text-red-600">{error.message}</p> : (
        <div className="space-y-4">
          {answered.map((r) => <Group key={r.id} title="Sent by Marketing for this lead" note={`${r.product} · ${day(r.answeredAt)}`} files={r.files} picked={picked} toggle={toggle} />)}
          <Group title={data?.product ? `${data.product.name}` : 'Product files'} files={data?.productFiles} picked={picked} toggle={toggle} />
          <Group title="Company files" note="certificates, company profile …" files={data?.generalFiles} picked={picked} toggle={toggle} />
          {nothing && <p className="rounded-lg border border-dashed border-slate-200 py-4 text-center text-sm text-slate-400">No approved files for this {data?.product ? 'product' : 'company'} yet.</p>}
          {open.length > 0 && (
            <div className="space-y-1 text-xs text-slate-500">
              {open.map((r) => <p key={r.id}>Asked Marketing for "{r.product}" on {day(r.at)}: <span className="font-medium">{r.status === 'Pending' ? 'waiting' : r.status === 'Rejected' ? `said no${r.rejectReason ? ` (${r.rejectReason})` : ''}` : 'answered'}</span></p>)}
            </div>
          )}
        </div>
      )}

      {/* Send */}
      <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
        <div className="flex gap-2">
          {[['WhatsApp', MessageCircle], ['Email', Mail]].map(([m, I]) => (
            <button key={m} type="button" onClick={() => setMethod(m)} className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm ${method === m ? 'border-blue-500 bg-white font-semibold text-blue-700' : 'border-slate-200 text-slate-600'}`}><I className="h-4 w-4" />{m}</button>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Input value={who.name} onChange={(e) => setTo({ ...who, name: e.target.value })} placeholder="Buyer's name" />
          {method === 'WhatsApp'
            ? <Input value={who.mobile} onChange={(e) => setTo({ ...who, mobile: e.target.value })} placeholder="Mobile" inputMode="tel" />
            : <Input value={who.email} onChange={(e) => setTo({ ...who, email: e.target.value })} placeholder="Email" type="email" />}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">{method === 'Email' ? 'Sent from the Sales mailbox, as links. Without one, your email app opens.' : 'Sent as links. If WhatsApp can\'t send it by itself, WhatsApp opens with the text ready.'}</p>
          <Button onClick={send} disabled={busy || !picked.size} className="gap-1.5"><Send className="h-4 w-4" />Send {picked.size ? `${picked.size} ${picked.size === 1 ? 'file' : 'files'}` : ''}</Button>
        </div>
      </div>

      {/* Ask Marketing (a lead only) */}
      {leadId && (ask ? (
        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <div className="flex items-center justify-between"><p className="text-sm font-semibold text-amber-900">Ask Marketing</p><button type="button" onClick={() => setAsk(null)}><X className="h-4 w-4 text-amber-700" /></button></div>
          <Input value={data?.product ? data.product.name : ask.productName} onChange={(e) => setAsk({ ...ask, productName: e.target.value })} placeholder="Which product" disabled={!!data?.product} />{/* F31: follows the product picked above while open */}
          <textarea value={ask.notes} onChange={(e) => setAsk({ ...ask, notes: e.target.value })} placeholder="What the buyer needs (e.g. a video of it running, a spec sheet in Hindi)" className="min-h-[70px] w-full rounded-md border border-amber-200 bg-white px-3 py-2 text-sm" maxLength={500} />
          <div className="flex justify-end"><Button onClick={askNow} disabled={busy || (!data?.product && !ask.productName.trim())} className="gap-1.5"><Megaphone className="h-4 w-4" />Send to Marketing</Button></div>
        </div>
      ) : (
        <button type="button" onClick={() => setAsk({ productName: data?.product?.name || lead?.productRequired || '', notes: '' })} className="flex items-center gap-1.5 text-sm font-medium text-amber-700 hover:text-amber-900">
          <Megaphone className="h-4 w-4" />Nothing fits? Ask Marketing
        </button>
      ))}
    </div>
  );
}

/** The lead card's window. */
export default function MaterialWindow({ lead, open, onClose }) {
  if (!lead) return null;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogTitle className="text-lg font-bold">Material · {lead.leadCode}{lead.companyName ? <span className="ml-2 text-sm font-normal text-slate-500">{lead.companyName}</span> : null}</DialogTitle>
        {open && <MaterialPanel lead={lead} />}
      </DialogContent>
    </Dialog>
  );
}
