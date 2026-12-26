// Feature 60 slice 1 (14 Dec 2026): the Marketing Library. It replaces Upload Content, the old (always empty) Library and
// Categories. Server: /api/marketing/library (services/marketing/library.js), by the Library / Upload ticks.
// Design: server/docs/client-features-2026-12/60-marketing-library-logic.md
import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { config } from '@/config/environment';
import { usePermissions } from '@/hooks/usePermissions';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { InfoTip } from '@/components/dashboard/DashboardKit';
import HappyCustomers from '@/components/marketing/HappyCustomers'; // feature 60 slice 4
import { useAuth } from '@/hooks/useAuth';
import { Plus, Search, FileText, Film, Link2, Pencil, Trash2, Star, ArrowLeft, X, ExternalLink, Check, Undo2, Send, Megaphone } from 'lucide-react';

const BASE = '/api/marketing/library';
const href = (u) => (!u ? null : /^(https?:|data:)/.test(u) ? u : `${config.baseURL}${u}`);
const MARK = { photo: 'Main photo (quotation)', brochure: 'Current brochure', video: 'Current video' };
const IMAGES = ['JPG', 'JPEG', 'PNG', 'WEBP'];
const EXT = { JPG: '.jpg,.jpeg', JPEG: '.jpeg', PNG: '.png', WEBP: '.webp', MP4: '.mp4', MOV: '.mov', PDF: '.pdf', DOC: '.doc', DOCX: '.docx' };
const day = (d) => new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
const TODAY = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const APPROVAL_TIP = [
  "Nothing goes out before it is approved. The Marketing Head approves; the types set below also need the Company Admin. The Marketing Head's own files are approved at once, except those types. Until then a file can't be used on a product or sent to a customer, and it opens only inside the app.",
  "Approve hue bina kuch bahar nahi jaata. Marketing Head approve karte hain; neeche set kiye types ko Company Admin bhi. Marketing Head ki apni file turant approve, un types ko chhodkar. Tab tak file product par nahi lag sakti, customer ko nahi ja sakti, aur sirf app ke andar khulti hai.",
];
/** A file that isn't approved has no public address: fetched with the login, shown from memory. */
async function openPrivate(f) {
  const r = await fetch(`${config.baseURL}${BASE}/${f.id}/file?v=${f.rev || ''}`, { /* F29: a swapped file is fetched again */ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.message || 'The file could not be opened.');
  return URL.createObjectURL(await r.blob());
}
const STATUS = { Waiting: 'bg-amber-50 text-amber-800', 'Sent back': 'bg-red-50 text-red-700', Draft: 'bg-gray-100 text-gray-600' };
const statusText = (f) => (f.status === 'Waiting' ? `Waiting for the ${f.waitingFor === 'admin' ? 'Company Admin' : 'Marketing Head'}` : f.status);
const TIP = [
  "Every marketing file in one place. Mark one photo as 'Main photo (quotation)': quotations and product lists use it. 'Current brochure' and 'Current video' are what Sales sends. Marking another file keeps the old one here. If the photo is changed in the Product Master, that photo shows as 'Set from the Product Master' until you mark one again.",
  "Saari marketing files ek jagah. Ek photo ko 'Main photo (quotation)' mark karein: quotation aur product list wahi dikhate hain. 'Current brochure' aur 'Current video' Sales bhejta hai. Doosri file mark karne par purani yahin rehti hai. Product Master mein photo badli to woh 'Set from the Product Master' dikhegi, jab tak aap phir mark na karein.",
];

function useDebounced(v, ms = 350) { const [d, setD] = useState(v); useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]); return d; }
const Pager = ({ d, setPage }) => (d?.pages > 1 ? (
  <div className="flex items-center justify-center gap-3 pt-2 text-sm text-gray-600"><Button size="sm" variant="outline" disabled={d.page <= 1} onClick={() => setPage(d.page - 1)}>Previous</Button>Page {d.page} of {d.pages}<Button size="sm" variant="outline" disabled={d.page >= d.pages} onClick={() => setPage(d.page + 1)}>Next</Button></div>
) : null);

function Preview({ f }) {
  const [broken, setBroken] = useState(false); const [mem, setMem] = useState(null);
  const closed = !f.url && IMAGES.includes(f.fileType);
  useEffect(() => { if (!closed) return undefined; let url = null, gone = false; openPrivate(f).then((u) => { url = u; if (gone) URL.revokeObjectURL(u); else setMem(u); }).catch(() => setBroken(true)); return () => { gone = true; if (url) URL.revokeObjectURL(url); }; }, [f.id, f.createdAt, f.rev, closed]); // eslint-disable-line react-hooks/exhaustive-deps
  if (closed && !mem && !broken) return <div className="h-full w-full animate-pulse bg-gray-100" />;
  if (IMAGES.includes(f.fileType) && !broken) return <img src={mem || href(f.url)} alt={f.title} loading="lazy" className="h-full w-full object-contain" onError={() => setBroken(true)} />;
  const Icon = f.isLink ? Link2 : ['MP4', 'MOV'].includes(f.fileType) ? Film : FileText;
  return <div className="flex flex-col items-center gap-1 text-gray-400"><Icon className="h-8 w-8" /><span className="text-xs">{f.isLink ? 'Link' : f.fileType}</span></div>;
}

/** One file. product: the product being looked at (then its marker can be set here). */
function FileCard({ f, product, can, onMark, onEdit, onDelete, flow }) {
  const { toast } = useToast(); const closed = !f.url;
  const open = async (e) => { if (!closed) return; e.preventDefault(); const w = window.open('', '_blank'); try { const u = await openPrivate(f); if (w) w.location = u; } catch (err) { if (w) w.close(); toast({ title: 'Not opened', description: err.message, variant: 'destructive' }); } };
  const marked = f.products.filter((p) => p.marked), here = product && f.products.find((p) => p.id === product.id)?.marked;
  return (
    <div className={`flex flex-col overflow-hidden rounded-xl border bg-white shadow-sm ${here ? 'border-blue-400 ring-1 ring-blue-300' : 'border-gray-200'}`}>
      <a href={href(f.url) || '#'} onClick={open} target="_blank" rel="noreferrer" title="Open" className="flex h-36 items-center justify-center bg-gray-50"><Preview f={f} /></a>
      <div className="flex flex-1 flex-col gap-1 p-3 text-sm">
        <p className="line-clamp-2 font-medium text-gray-900" title={f.title}>{f.title}</p>
        <p className="text-xs text-gray-500">{f.kind || f.fileType} · {day(f.createdAt)}{f.uploadedBy ? ` · ${f.uploadedBy}` : ''}</p>
        {f.kind === 'Testimonial' && <p className={`text-xs ${f.consent ? 'text-emerald-700' : 'text-amber-700'}`}>{f.consent ? `Customer agreed${f.customerName ? ` · ${f.customerName}` : ''}` : 'Customer agreement not recorded: link it in Happy customers'}</p>}
        {f.sentCount > 0 && <p className="text-xs text-emerald-700">Sent to buyers {f.sentCount} {f.sentCount === 1 ? 'time' : 'times'}{f.lastSentAt ? ` · last ${day(f.lastSentAt)}` : ''}</p>}
        {!product && <p className="line-clamp-2 text-xs text-gray-600">{[f.general && 'General', ...f.products.map((p) => p.name)].filter(Boolean).join(', ')}</p>}
        {f.agency && <p className="text-xs text-gray-500">By {f.agency.name}</p>}
        {f.status !== 'Approved' && <p className={`self-start rounded px-1.5 py-0.5 text-xs font-medium ${STATUS[f.status]}`}>{statusText(f)}</p>}
        {f.sentBack && <p className="text-xs text-red-700">"{f.sentBack.comment}" <span className="text-gray-400">{f.sentBack.name}, {day(f.sentBack.at)}</span></p>}
        {f.status === 'Approved' && f.approvals.length > 0 && <p className="text-xs text-gray-400">Approved by {f.approvals.map((x) => x.name).join(', then ')}, {day(f.approvals.at(-1).at)}</p>}
        {f.status === 'Waiting' && f.approvals.length > 0 && <p className="text-xs text-gray-400">{f.approvals.map((x) => x.name).join(', ')} approved</p>}
        {f.posts.length > 0 && <p className="line-clamp-2 text-xs text-gray-500">Posted: {f.posts.map((p, i) => <span key={p.id}>{i ? ', ' : ''}{p.url ? <a className="text-blue-600 hover:underline" href={p.url} target="_blank" rel="noreferrer">{p.platform}</a> : p.platform} {day(p.at)}</span>)}</p>}
        {f.tags.length > 0 && <p className="line-clamp-1 text-xs text-gray-400">{f.tags.map((t) => `#${t}`).join(' ')}</p>}
        {(product ? here : marked.length > 0) && <p className="inline-flex items-center gap-1 text-xs font-medium text-blue-700"><Star className="h-3.5 w-3.5 fill-blue-600 text-blue-600" />{MARK[f.markAs]}{product ? '' : `: ${marked.map((p) => p.name).slice(0, 2).join(', ')}${marked.length > 2 ? ` +${marked.length - 2}` : ''}`}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
          {f.canApprove && <><Button size="sm" className="h-7 gap-1 bg-emerald-600 px-2 text-xs hover:bg-emerald-700" onClick={() => flow.approve(f)}><Check className="h-3.5 w-3.5" />Approve</Button><Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" onClick={() => flow.sendBack(f)}><Undo2 className="h-3.5 w-3.5" />Send back</Button></>}
          {f.canSend && can.add && <><Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => flow.swap(f)}>Change the file</Button><Button size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => flow.send(f)} title={f.sendAs === 'send' ? undefined : "You are the Marketing Head: sending another person's file is your approval"}><Send className="h-3.5 w-3.5" />{f.sendAs === 'approve' ? 'Approve as it is' : f.sendAs === 'approveToAdmin' ? 'Approve and send to the Company Admin' : 'Send for approval'}</Button></>}{/* F28 */}
          {f.status === 'Approved' && can.edit && <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Mark as posted" onClick={() => flow.post(f)}><Megaphone className="h-3.5 w-3.5" /></Button>}
          {product && f.markAs && !here && f.status === 'Approved' && can.edit && <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => onMark(f)}>Make it the {MARK[f.markAs].toLowerCase()}</Button>}
          <span className="ml-auto flex">
            {can.edit && <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Edit" onClick={() => onEdit(f)}><Pencil className="h-3.5 w-3.5" /></Button>}
            {can.remove && <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-600" title="Delete" onClick={() => onDelete(f)}><Trash2 className="h-3.5 w-3.5" /></Button>}
          </span>
        </div>
      </div>
    </div>
  );
}

function ProductPicker({ value, onChange }) {
  const [q, setQ] = useState(''); const dq = useDebounced(q);
  const r = useQuery({ queryKey: ['mkt-library', 'products', dq, 1], queryFn: () => apiRequest('GET', `${BASE}/products?q=${encodeURIComponent(dq)}`), enabled: dq.trim().length > 1 });
  const left = (r.data?.products || []).filter((p) => !value.some((v) => v.id === p.id));
  return (
    <div className="space-y-1.5">
      {value.length > 0 && <div className="flex flex-wrap gap-1">{value.map((p) => <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-800">{p.name}<button type="button" aria-label={`Remove ${p.name}`} onClick={() => onChange(value.filter((v) => v.id !== p.id))}><X className="h-3 w-3" /></button></span>)}</div>}
      <Input className="h-9" placeholder="Search a product by name or code" value={q} onChange={(e) => setQ(e.target.value)} />
      {dq.trim().length > 1 && <div className="max-h-36 overflow-y-auto rounded-md border border-gray-200 text-sm">{r.isLoading ? <p className="p-2 text-gray-400">Searching…</p> : !left.length ? <p className="p-2 text-gray-400">No product found.</p> : left.map((p) => <button key={p.id} type="button" className="block w-full px-2 py-1 text-left hover:bg-gray-50" onClick={() => { onChange([...value, { id: p.id, name: p.name }]); setQ(''); }}>{p.name} <span className="text-xs text-gray-400">{p.code}</span></button>)}</div>}
    </div>
  );
}

/** Add files (file = null) or edit one. */
function FileForm({ open, file, product, kinds, onClose, onSaved }) {
  const { toast } = useToast();
  const [f, setF] = useState({}); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setF(file ? { kind: file.kind || '', title: file.title, products: file.products.map(({ id, name }) => ({ id, name })), general: file.general, agency: file.agency?.id || '', agencyLine: file.agencyLine || '', tags: file.tags.join(', '), note: file.note, files: [], link: '' } : { send: true, agency: '', agencyLine: '', kind: 'Photo', title: '', products: product ? [{ id: product.id, name: product.name }] : [], general: false, tags: '', note: '', files: [], link: '', useLink: false }); }, [open, file, product]);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const accepts = kinds.find((k) => k.name === f.kind)?.accepts || [], linkOk = accepts.includes('LINK');
  // Feature 62: made by an agency, and the scope line it delivers (this or last month's library lines).
  const agencies = useQuery({ queryKey: ['agency-options'], queryFn: () => apiRequest('GET', '/api/marketing/agencies/options'), enabled: !!open, staleTime: 60 * 1000, retry: false }).data?.agencies || [];
  const agLines = agencies.find((a) => a.id === f.agency)?.lines || [];
  const ready = f.kind && (f.products?.length || f.general) && (file ? f.title?.trim() : f.useLink && linkOk ? f.link?.trim() && f.title?.trim() : f.files?.length);
  const save = async () => {
    setBusy(true);
    try {
      const common = { kind: f.kind, title: f.title || '', general: !!f.general, note: f.note || '', agency: f.agency || '', agencyLine: f.agency ? f.agencyLine || '' : '' }, products = f.products.map((p) => p.id), tags = f.tags.split(',').map((t) => t.trim()).filter(Boolean);
      if (file) await apiRequest('PUT', `${BASE}/${file.id}`, { ...common, products, tags });
      else { const fd = new FormData(); for (const [k, v] of Object.entries(common)) fd.append(k, String(v)); fd.append('products', JSON.stringify(products)); fd.append('tags', JSON.stringify(tags)); fd.append('send', String(!!f.send)); if (f.useLink && linkOk) fd.append('link', f.link.trim()); else for (const x of f.files) fd.append('files', x); await apiRequest('POST', BASE, fd); }
      toast({ title: file ? 'Saved' : 'Added to the library', description: file ? undefined : f.send ? 'If it needs approval, it is under "Waiting for approval".' : 'Saved as a draft, under "Waiting for approval".' }); onSaved(); onClose();
    } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  const sel = 'h-9 w-full rounded-md border border-gray-200 bg-white px-2 text-sm';
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
        <DialogTitle>{file ? 'Edit the file' : 'Add to the library'}</DialogTitle>
        <div className="space-y-3 text-sm">
          <label className="block space-y-1"><span className="text-gray-600">Type</span>
            <select className={sel} value={f.kind || ''} onChange={(e) => setF((p) => ({ ...p, kind: e.target.value, files: [], useLink: false }))}>{!f.kind && <option value="">Pick a type</option>}{kinds.filter((k) => !file || k.accepts.includes(file.fileType)).map((k) => <option key={k.name}>{k.name}</option>)}</select></label>
          {!file && linkOk && <div className="flex gap-1">{[[false, 'A file'], [true, 'YouTube / Google Drive link']].map(([v, l]) => <button key={l} type="button" onClick={() => set('useLink', v)} className={`rounded-md px-3 py-1 ${!!f.useLink === v ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600'}`}>{l}</button>)}</div>}
          {!file && (f.useLink && linkOk
            ? <label className="block space-y-1"><span className="text-gray-600">Link</span><Input className="h-9" placeholder="https://youtu.be/…" value={f.link} onChange={(e) => set('link', e.target.value)} /><span className="block text-xs text-gray-500">We can't hide a link until it is approved: keep the video "Unlisted" on YouTube till then.</span></label>
            : <label className="block space-y-1"><span className="text-gray-600">File(s), up to 10, 50 MB each ({accepts.filter((a) => a !== 'LINK').join(', ')})</span><input key={f.kind} type="file" multiple accept={accepts.map((a) => EXT[a]).filter(Boolean).join(',')} onChange={(e) => set('files', [...e.target.files])} className="block w-full text-sm" /></label>)}
          <label className="block space-y-1"><span className="text-gray-600">Title{!file && !f.useLink ? ' (empty = the file\'s name)' : ''}</span><Input className="h-9" value={f.title || ''} maxLength={120} onChange={(e) => set('title', e.target.value)} /></label>
          <div className="space-y-1"><span className="text-gray-600">Product(s)</span><ProductPicker value={f.products || []} onChange={(v) => set('products', v)} /></div>
          <label className="flex items-center gap-2 text-gray-600"><input type="checkbox" checked={!!f.general} onChange={(e) => set('general', e.target.checked)} />General (the company's own, not one product's)</label>
          <label className="block space-y-1"><span className="text-gray-600">Tags (comma separated)</span><Input className="h-9" value={f.tags || ''} onChange={(e) => set('tags', e.target.value)} /></label>
          {(agencies.length > 0 || f.agency) && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1"><span className="text-gray-600">Made by agency</span>
                <select className={sel} value={f.agency || ''} onChange={(e) => setF((p) => ({ ...p, agency: e.target.value, agencyLine: '' }))}><option value="">– (our own)</option>{[...agencies, ...(f.agency && !agencies.some((a) => a.id === f.agency) ? [{ id: f.agency, name: file?.agency?.name || '–' }] : [])].map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              <label className="block space-y-1"><span className="text-gray-600">Delivers (scope line)</span>
                <select className={sel} value={f.agencyLine || ''} disabled={!f.agency} onChange={(e) => set('agencyLine', e.target.value)}><option value="">–</option>{[...agLines, ...(f.agencyLine && !agLines.some((l) => l.id === f.agencyLine) ? [{ id: f.agencyLine, what: 'Its line', monthName: '' }] : [])].map((l) => <option key={l.id} value={l.id}>{l.what}{l.qty ? ` × ${l.qty}` : ''}{l.monthName ? ` (${l.monthName})` : ''}</option>)}</select></label>
            </div>
          )}
          <label className="block space-y-1"><span className="text-gray-600">Note</span><Input className="h-9" value={f.note || ''} maxLength={500} onChange={(e) => set('note', e.target.value)} /></label>
          {!file && <label className="flex items-center gap-2 text-gray-600"><input type="checkbox" checked={!!f.send} onChange={(e) => set('send', e.target.checked)} />Send for approval now (unticked: keep it as a draft)</label>}
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={save} disabled={busy || !ready}>{busy ? (file ? 'Saving…' : 'Uploading…') : 'Save'}</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Delete; a file a product uses asks which one comes next. */
function DeleteDialog({ file, onClose, onDone }) {
  const { toast } = useToast();
  const [ask, setAsk] = useState(null); const [next, setNext] = useState('none'); const [busy, setBusy] = useState(false);
  useEffect(() => { setAsk(null); setNext('none'); }, [file]);
  const go = async () => {
    setBusy(true);
    try { await apiRequest('DELETE', `${BASE}/${file.id}${ask ? `?next=${next}` : ''}`); toast({ title: 'Deleted' }); onDone(); onClose(); }
    catch (e) { if (e.status === 409 && e.responseData?.uses) setAsk({ message: e.message, choices: e.responseData.choices || [] }); else toast({ title: 'Not deleted', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!file} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>Delete "{file?.title}"?</DialogTitle>
        <p className="text-sm text-gray-600">{ask ? ask.message : file?.sentCount ? `Sent to buyers ${file.sentCount} ${file.sentCount === 1 ? 'time' : 'times'}: links already sent stop working. It can't be brought back.` : "It can't be brought back. Links to it already sent to customers stop working."}</p>
        {ask && <div className="max-h-48 space-y-1 overflow-y-auto text-sm">{[...ask.choices, { id: 'none', title: 'None: leave it empty' }].map((c) => <label key={c.id} className="flex items-center gap-2"><input type="radio" name="next" checked={next === c.id} onChange={() => setNext(c.id)} />{c.title}</label>)}</div>}
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="destructive" onClick={go} disabled={busy}>{busy ? 'Deleting…' : 'Delete'}</Button></div>
      </DialogContent>
    </Dialog>
  );
}

/** Send back (a comment), change the file, mark as posted: one small window for the three. */
function FlowDialog({ ask, kinds, platforms, onClose, onDone }) {
  const { toast } = useToast(); const [v, setV] = useState({}); const [busy, setBusy] = useState(false);
  useEffect(() => { setV({ comment: '', file: null, link: '', platform: '', url: '', date: TODAY() }); }, [ask]);
  if (!ask) return null;
  const { what, f } = ask, accepts = kinds.find((k) => k.name === f.kind)?.accepts || [];
  const ready = what === 'sendBack' ? v.comment?.trim().length > 2 : what === 'swap' ? v.file || v.link?.trim() : v.platform && v.date;
  const go = async () => {
    setBusy(true);
    try {
      if (what === 'sendBack') await apiRequest('POST', `${BASE}/${f.id}/send-back`, { comment: v.comment });
      else if (what === 'swap') { const fd = new FormData(); if (v.link?.trim()) fd.append('link', v.link.trim()); else fd.append('files', v.file); await apiRequest('POST', `${BASE}/${f.id}/replace`, fd); } else await apiRequest('POST', `${BASE}/${f.id}/posts`, { platform: v.platform, url: v.url, date: v.date });
      toast({ title: what === 'sendBack' ? 'Sent back' : what === 'swap' ? 'File changed: now send it for approval' : 'Saved' }); onDone(); onClose();
    } catch (e) { toast({ title: 'Not done', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{what === 'sendBack' ? 'What has to change?' : what === 'swap' ? 'Change the file' : 'Where was it posted?'}</DialogTitle>
        <div className="space-y-3 text-sm">
          <p className="text-gray-500">{f.title}</p>
          {what === 'sendBack' && <textarea autoFocus maxLength={500} rows={3} className="w-full rounded-md border border-gray-200 p-2" placeholder="The person who added it sees this" value={v.comment || ''} onChange={(e) => setV({ ...v, comment: e.target.value })} />}
          {what === 'swap' && <><input type="file" accept={accepts.map((a) => EXT[a]).filter(Boolean).join(',')} onChange={(e) => setV({ ...v, file: e.target.files[0] || null })} className="block w-full" />{accepts.includes('LINK') && <Input className="h-9" placeholder="or a YouTube / Google Drive link" value={v.link || ''} onChange={(e) => setV({ ...v, link: e.target.value })} />}</>}
          {what === 'post' && <><select aria-label="Where" className="h-9 w-full rounded-md border border-gray-200 bg-white px-2" value={v.platform || ''} onChange={(e) => setV({ ...v, platform: e.target.value })}><option value="">Pick where</option>{platforms.map((p) => <option key={p}>{p}</option>)}</select><Input type="date" className="h-9" max={TODAY()} value={v.date || ''} onChange={(e) => setV({ ...v, date: e.target.value })} /><Input className="h-9" placeholder="Web address (if any)" value={v.url || ''} onChange={(e) => setV({ ...v, url: e.target.value })} /></>}
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={go} disabled={busy || !ready}>{busy ? 'Saving…' : what === 'sendBack' ? 'Send back' : 'Save'}</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The Company Admin: which types also need their approval. */
function AdminKinds({ kinds, chosen }) {
  const { toast } = useToast(); const qc = useQueryClient(); const [v, setV] = useState(null); const now = v || chosen; const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { await apiRequest('PUT', `${BASE}/admin-kinds`, { kinds: now }); qc.invalidateQueries({ queryKey: ['mkt-library-kinds'] }); setV(null); toast({ title: 'Saved', description: 'From now on these types also wait for you.' }); } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); } finally { setBusy(false); } };
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white p-3 text-sm">
      <span className="text-gray-600">Also need your approval:</span>
      {kinds.map((k) => <button key={k.name} type="button" aria-pressed={now.includes(k.name)} onClick={() => setV(now.includes(k.name) ? now.filter((x) => x !== k.name) : [...now, k.name])} className={`rounded-full border px-2.5 py-0.5 text-xs ${now.includes(k.name) ? 'border-blue-400 bg-blue-50 text-blue-800' : 'border-gray-200 text-gray-600'}`}>{now.includes(k.name) ? '✓ ' : ''}{k.name}</button>)}
      {v && <Button size="sm" className="h-7" disabled={busy} onClick={save}>Save</Button>}
    </div>
  );
}

function ProductView({ id, can, onBack, onEdit, onDelete, onAdd, flow }) {
  const { toast } = useToast(); const qc = useQueryClient();
  const r = useQuery({ queryKey: ['mkt-library', 'product', id], queryFn: () => apiRequest('GET', `${BASE}/products/${id}`) });
  const mark = async (f) => { try { qc.setQueryData(['mkt-library', 'product', id], await apiRequest('POST', `${BASE}/${f.id}/mark`, { product: id })); qc.invalidateQueries({ queryKey: ['mkt-library'] }); toast({ title: `${MARK[f.markAs]} changed`, description: f.title }); } catch (e) { toast({ title: 'Not changed', description: e.message, variant: 'destructive' }); } };
  const d = r.data;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="ghost" className="gap-1" onClick={onBack}><ArrowLeft className="h-4 w-4" />Products</Button>{d && <p className="font-semibold text-gray-900">{d.product.name} <span className="text-sm font-normal text-gray-400">{d.product.code}</span></p>}{d && can.add && <Button size="sm" className="ml-auto gap-1" onClick={() => onAdd(d.product)}><Plus className="h-4 w-4" />Add files</Button>}</div>
      {r.isError ? <p className="text-sm text-red-600">{r.error.message}</p> : !d ? <div className="h-40 animate-pulse rounded-xl bg-gray-100" /> : (
        <>
          {d.outside.map((o) => (
            <div key={o.as} className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-sm">
              {o.as === 'photo' && <img src={href(o.url)} alt="" className="h-14 w-14 rounded border bg-white object-contain" />}
              <div><p className="font-medium text-gray-800">{MARK[o.as]}: set from the Product Master</p><p className="text-xs text-gray-500">Mark a file below to use that instead; this one is then kept in the library.</p></div>
              {o.as !== 'photo' && <a className="ml-auto inline-flex items-center gap-1 text-blue-600 hover:underline" href={href(o.url)} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" />Open</a>}
            </div>
          ))}
          {!d.files.length ? <p className="text-sm text-gray-400">No files for this product yet.</p> : <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{d.files.map((f) => <FileCard key={f.id} f={f} product={d.product} can={can} onMark={mark} onEdit={onEdit} onDelete={onDelete} flow={flow} />)}</div>}
        </>
      )}
    </div>
  );
}

export default function MarketingLibrary() {
  const { hasFeatureAccess } = usePermissions(); const qc = useQueryClient();
  const can = { add: hasFeatureAccess('marketing', 'upload', 'add'), edit: hasFeatureAccess('marketing', 'library', 'edit'), remove: hasFeatureAccess('marketing', 'library', 'delete') };
  const { user } = useAuth(); const { toast } = useToast(); const isCA = user?.role === 'Company Admin';
  const [tab, setTab] = useState(() => { try { const t = new URLSearchParams(window.location.search).get('tab'); return ['approval', 'happy'].includes(t) ? t : 'files'; } catch { return 'files'; } }); const [kind, setKind] = useState(''); const [q, setQ] = useState(''); const dq = useDebounced(q); const [page, setPage] = useState(1);
  const [productId, setProductId] = useState(null); const [form, setForm] = useState(null); const [del, setDel] = useState(null);
  useEffect(() => { setPage(1); }, [tab, kind, dq]);
  const setup = useQuery({ queryKey: ['mkt-library-kinds'], queryFn: () => apiRequest('GET', `${BASE}/kinds`), staleTime: 5 * 60 * 1000 }).data || {}; const kinds = setup.kinds || [];
  const general = kind === 'General';
  const files = useQuery({ queryKey: ['mkt-library', 'files', kind, dq, page], queryFn: () => apiRequest('GET', `${BASE}?page=${page}&q=${encodeURIComponent(dq)}${general ? '&general=1' : kind ? `&kind=${encodeURIComponent(kind)}` : ''}`), enabled: tab === 'files', placeholderData: (p) => p });
  const approval = useQuery({ queryKey: ['mkt-library', 'approval', tab === 'approval' ? dq : '', tab === 'approval' ? page : 1], queryFn: () => apiRequest('GET', `${BASE}?show=approval&page=${tab === 'approval' ? page : 1}&q=${encodeURIComponent(tab === 'approval' ? dq : '')}`), refetchOnMount: 'always', placeholderData: (p) => p });
  const products = useQuery({ queryKey: ['mkt-library', 'products', dq, page], queryFn: () => apiRequest('GET', `${BASE}/products?page=${page}&q=${encodeURIComponent(dq)}`), enabled: tab === 'products' && !productId, placeholderData: (p) => p });
  const refresh = () => qc.invalidateQueries({ queryKey: ['mkt-library'] });
  const [ask, setAsk] = useState(null);
  const act = async (f, what, done) => { try { const r = await apiRequest('POST', `${BASE}/${f.id}/${what}`); const now = r.files?.[0]; toast({ title: now?.status === 'Approved' ? 'Approved' : done, description: now?.status === 'Waiting' ? statusText(now) : f.title }); refresh(); } catch (e) { toast({ title: 'Not done', description: e.message, variant: 'destructive' }); refresh(); } };
  const flow = { approve: (f) => act(f, 'approve', 'Approved'), send: (f) => act(f, 'send', 'Sent for approval'), sendBack: (f) => setAsk({ what: 'sendBack', f }), swap: (f) => setAsk({ what: 'swap', f }), post: (f) => setAsk({ what: 'post', f }) };
  const pick = (k) => { setTab(k); setProductId(null); setQ(''); };
  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div><h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">Library <InfoTip text={TIP} /></h1><p className="text-sm text-gray-500">Photos, videos, brochures and every other marketing file.</p></div>
        {can.add && !productId && <Button className="ml-auto gap-1.5" onClick={() => setForm({})}><Plus className="h-4 w-4" />Add files</Button>}
      </div>
      <div className="flex gap-1 border-b border-gray-200">{[['files', 'All files'], ['products', 'By product'], ['approval', `Waiting for approval${approval.data?.notApproved ? ` (${approval.data.notApproved})` : ''}`], ['happy', 'Happy customers']].map(([k, l]) => <button key={k} type="button" onClick={() => pick(k)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>{l}</button>)}</div>
      {tab === 'happy' ? <HappyCustomers can={can} /> : productId ? <ProductView id={productId} can={can} onBack={() => setProductId(null)} onEdit={(f) => setForm({ file: f })} onDelete={setDel} onAdd={(p) => setForm({ product: p })} flow={flow} /> : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative"><Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" /><Input className="h-9 w-64 pl-8" placeholder={tab === 'products' ? 'Product name or code' : 'Title, tag or product'} value={q} onChange={(e) => setQ(e.target.value)} /></div>
            {tab === 'files' && <select aria-label="Type" className="h-9 rounded-md border border-gray-200 bg-white px-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All types</option>{kinds.map((k) => <option key={k.name}>{k.name}</option>)}<option value="General">General (no product)</option></select>}
            <span className="text-sm text-gray-400">{{ files, products, approval }[tab].data ? `${{ files, products, approval }[tab].data.total.toLocaleString('en-IN')} ${tab === 'products' ? 'products' : 'files'}` : ''}</span>
            {tab === 'approval' && <InfoTip text={APPROVAL_TIP} />}
          </div>
          {tab === 'approval' && isCA && kinds.length > 0 && <AdminKinds kinds={kinds} chosen={setup.adminKinds || []} />}
          {tab === 'approval' && (approval.isError ? <p className="text-sm text-red-600">{approval.error.message}</p> : !approval.data ? <div className="h-48 animate-pulse rounded-xl bg-gray-100" /> : !approval.data.files.length ? <p className="py-8 text-center text-sm text-gray-400">{dq ? 'Nothing found.' : 'Nothing is waiting.'}</p> : (
            <><div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{approval.data.files.map((f) => <FileCard key={f.id} f={f} can={can} onEdit={(x) => setForm({ file: x })} onDelete={setDel} flow={flow} />)}</div><Pager d={approval.data} setPage={setPage} /></>
          ))}
          {tab === 'approval' ? null : tab === 'files' ? (files.isError ? <p className="text-sm text-red-600">{files.error.message}</p> : files.isLoading ? <div className="h-48 animate-pulse rounded-xl bg-gray-100" /> : !files.data.files.length ? <p className="py-8 text-center text-sm text-gray-400">{dq || kind ? 'Nothing found.' : 'The library is empty. Start with the photos and brochures Sales sends most.'}</p> : (
            <><div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{files.data.files.map((f) => <FileCard key={f.id} f={f} can={can} onEdit={(x) => setForm({ file: x })} onDelete={setDel} flow={flow} />)}</div><Pager d={files.data} setPage={setPage} /></>
          )) : (products.isError ? <p className="text-sm text-red-600">{products.error.message}</p> : products.isLoading ? <div className="h-48 animate-pulse rounded-xl bg-gray-100" /> : !products.data.products.length ? <p className="py-8 text-center text-sm text-gray-400">No product found.</p> : (
            <><div className="overflow-x-auto rounded-xl border border-gray-200 bg-white"><table className="w-full text-sm">
              <thead><tr className="bg-gray-50 text-[11px] uppercase text-gray-500">{['Product', 'Main photo', 'Brochure', 'Video', 'Files'].map((h, i) => <th key={h} className={`px-3 py-2 ${i ? 'text-center' : 'text-left'}`}>{h}</th>)}</tr></thead>
              <tbody>{products.data.products.map((p) => <tr key={p.id} className="cursor-pointer border-t border-gray-100 hover:bg-blue-50/40" onClick={() => setProductId(p.id)}><td className="px-3 py-2"><button type="button" className="text-left font-medium text-gray-900 hover:underline">{p.name}</button> <span className="text-xs text-gray-400">{p.code}</span></td><td className="px-3 text-center">{p.image ? <img src={href(p.image)} alt="" className="mx-auto h-9 w-9 rounded border object-contain" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : '–'}</td>{[p.brochure, p.video].map((v, i) => <td key={i} className="px-3 text-center">{v ? '✓' : '–'}</td>)}<td className="px-3 text-center tabular-nums">{p.files}</td></tr>)}</tbody>
            </table></div><Pager d={products.data} setPage={setPage} /></>
          ))}
        </>
      )}
      <FileForm open={!!form} file={form?.file || null} product={form?.product || null} kinds={kinds} onClose={() => setForm(null)} onSaved={refresh} />
      <FlowDialog ask={ask} kinds={kinds} platforms={setup.platforms || []} onClose={() => setAsk(null)} onDone={refresh} />
      <DeleteDialog file={del} onClose={() => setDel(null)} onDone={refresh} />
    </div>
  );
}
