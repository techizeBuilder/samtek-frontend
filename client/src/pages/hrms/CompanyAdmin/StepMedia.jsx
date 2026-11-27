// Photos & Videos (feature 23, client 23 Nov 2026): Production's step photos / videos take space
// on the server; the Company Admin deletes the old ones here. Only files uploaded more than two
// calendar months ago can be deleted (the server checks too); a "removed by … on …" note stays
// where they were. Server: /api/step-media/admin. Design: server/docs/client-features-2026-11/23-step-media-logic.md
import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Image as ImageIcon, Search, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { showSmartToast } from '@/lib/toast-utils';
import StepMediaViewer, { useUnitMedia } from '@/components/stepMedia/StepMediaViewer';
import { fmtSize, countText } from '@/components/stepMedia/uploadStepMedia';

const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');
const keyOf = (k) => `${k.order}|${k.unitIndex}|${k.stepIndex}|${k.attempt ?? ''}`;
const AGES = [{ v: 2, label: 'Older than 2 months' }, { v: 6, label: 'Older than 6 months' }, { v: 12, label: 'Older than 1 year' }];
const KINDS = [{ v: '', label: 'Photos and videos' }, { v: 'video', label: 'Videos only' }, { v: 'photo', label: 'Photos only' }];

export default function StepMedia() {
  const qc = useQueryClient();
  const [age, setAge] = useState(2);
  const [kind, setKind] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState(new Map()); // key → row
  const [confirm, setConfirm] = useState(null); // { all: bool, files, bytes }
  const [busy, setBusy] = useState(false);
  const [viewRow, setViewRow] = useState(null);
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => { setPage(1); setPicked(new Map()); }, [age, kind, q]);

  const summary = useQuery({ queryKey: ['step-media-admin-summary'], queryFn: () => apiRequest('GET', '/api/step-media/admin/summary').then((r) => r?.data) });
  const list = useQuery({
    queryKey: ['step-media-admin-list', age, kind, q, page],
    queryFn: () => apiRequest('GET', `/api/step-media/admin/list?age=${age}&kind=${kind}&q=${encodeURIComponent(q)}&page=${page}`).then((r) => r?.data),
    placeholderData: keepPreviousData,
  });
  const s = summary.data, l = list.data;
  const rows = l?.rows || [];
  const pickedRows = [...picked.values()];
  const pickedFiles = pickedRows.reduce((n, r) => n + r.photos + r.videos, 0);
  const pickedBytes = pickedRows.reduce((n, r) => n + r.bytes, 0);
  const allOnPage = rows.length > 0 && rows.every((r) => picked.has(keyOf(r.key)));
  const toggle = (r) => setPicked((m) => { const n = new Map(m); if (n.has(keyOf(r.key))) n.delete(keyOf(r.key)); else n.set(keyOf(r.key), r); return n; });
  const togglePage = () => setPicked((m) => { const n = new Map(m); rows.forEach((r) => (allOnPage ? n.delete(keyOf(r.key)) : n.set(keyOf(r.key), r))); return n; });

  const doDelete = async () => {
    setBusy(true);
    try {
      const body = confirm.all ? { all: true, age, kind, q } : { age, groups: pickedRows.map((r) => r.key) };
      const r = await apiRequest('POST', '/api/step-media/admin/delete', body);
      showSmartToast({ message: `Deleted ${r?.data?.deleted || 0} file${r?.data?.deleted === 1 ? '' : 's'} (${fmtSize(r?.data?.bytes || 0)} freed).` }, '');
      setPicked(new Map()); setConfirm(null);
      qc.invalidateQueries({ queryKey: ['step-media-admin-summary'] });
      qc.invalidateQueries({ queryKey: ['step-media-admin-list'] });
      qc.invalidateQueries({ queryKey: ['step-media'] });
    } catch (e) { showSmartToast(e, 'Not deleted'); } finally { setBusy(false); }
  };

  const card = (title, value, sub) => (
    <div className="bg-white rounded-lg border border-slate-200 p-4">
      <p className="text-xs text-slate-500">{title}</p>
      <p className="text-xl font-bold text-slate-800 mt-1">{value}</p>
      {sub && <p className="text-[11px] text-slate-400 mt-0.5">{sub}</p>}
    </div>
  );

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      <div>
        <h1 className="text-xl font-bold text-slate-800 flex items-center gap-2"><ImageIcon className="h-5 w-5 text-blue-600" /> Photos &amp; Videos</h1>
        <p className="text-sm text-slate-500 mt-1">Photos and videos Production attaches when it finishes a step, for QC. Delete old ones to free space on the server. Only the files go: QC and Production see a short "removed" note where they were.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {card('Space used', s ? fmtSize(s.total.bytes) : '…', s ? `${s.total.count} files` : '')}
        {card('Videos', s ? fmtSize(s.videos.bytes) : '…', s ? `${s.videos.count} videos` : '')}
        {card('Photos', s ? fmtSize(s.photos.bytes) : '…', s ? `${s.photos.count} photos` : '')}
        {card('Can be deleted now', s ? fmtSize(s.deletable.bytes) : '…', s ? `${s.deletable.count} files uploaded before ${fmtDay(s.deletableBefore)}` : '')}
      </div>

      <div className="bg-white rounded-lg border border-slate-200">
        <div className="p-4 border-b border-slate-100 space-y-3">
          <p className="text-xs text-amber-700">Files from {fmtDay(l?.deletableBefore || s?.deletableBefore)} onwards can't be deleted yet (the last two months stay).</p>
          <div className="flex flex-wrap items-center gap-2">
            <select value={age} onChange={(e) => setAge(Number(e.target.value))} className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm">
              {AGES.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}
            </select>
            <select value={kind} onChange={(e) => setKind(e.target.value)} className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm">
              {KINDS.map((k) => <option key={k.v} value={k.v}>{k.label}</option>)}
            </select>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2.5" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Order number" className="h-9 pl-8 w-48" />
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={!pickedRows.length || busy} onClick={() => setConfirm({ all: false, files: pickedFiles, bytes: pickedBytes })}>
                <Trash2 className="h-4 w-4 mr-1" /> Delete selected{pickedRows.length ? ` (${pickedFiles})` : ''}
              </Button>
              <Button size="sm" className="bg-red-600 hover:bg-red-700 text-white" disabled={!l?.files || busy} onClick={() => setConfirm({ all: true, files: l.files, bytes: l.bytes })}>
                Delete all that match ({l?.files || 0})
              </Button>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2 w-8"><Checkbox checked={allOnPage} onCheckedChange={togglePage} /></th>
                <th className="text-left px-3 py-2">Order</th>
                <th className="text-left px-3 py-2">Step</th>
                <th className="text-left px-3 py-2">Uploaded</th>
                <th className="text-left px-3 py-2">Files</th>
                <th className="text-right px-3 py-2">Size</th>
              </tr>
            </thead>
            <tbody>
              {list.isLoading ? <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-400">Loading…</td></tr>
                : rows.length === 0 ? <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-400">Nothing old enough to delete with these filters.</td></tr>
                  : rows.map((r) => (
                    <tr key={keyOf(r.key)} className="border-t border-slate-100 hover:bg-slate-50/60">
                      <td className="px-3 py-2"><Checkbox checked={picked.has(keyOf(r.key))} onCheckedChange={() => toggle(r)} /></td>
                      <td className="px-3 py-2">
                        <p className="font-medium text-slate-800">{r.orderNo}</p>
                        <p className="text-[11px] text-slate-500">{r.itemName}{r.unitNumber > 1 ? ` · unit ${r.unitNumber}` : ''}</p>
                      </td>
                      <td className="px-3 py-2">
                        <p className="text-slate-700">{r.stepName}</p>
                        {r.attempt ? <p className="text-[11px] text-slate-500">QC submission {r.attempt}</p> : null}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-600">{fmtDay(r.from)}{fmtDay(r.to) !== fmtDay(r.from) ? ` – ${fmtDay(r.to)}` : ''}<p className="text-[11px] text-slate-400">{r.by.join(', ')}</p></td>
                      <td className="px-3 py-2"><button type="button" className="text-blue-600 hover:underline text-xs" onClick={() => setViewRow(r)}>{countText(r.photos, r.videos)}</button></td>
                      <td className="px-3 py-2 text-right tabular-nums text-xs">{fmtSize(r.bytes)}</td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        {l && l.pages > 1 && (
          <div className="flex items-center justify-between p-3 border-t border-slate-100 text-xs text-slate-500">
            <span>{l.total} finishes · {l.files} files · {fmtSize(l.bytes)}</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" className="h-7" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
              <span>Page {l.page} of {l.pages}</span>
              <Button size="sm" variant="outline" className="h-7" disabled={page >= l.pages} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
        )}
      </div>

      {confirm && (
        <Dialog open onOpenChange={(v) => !v && !busy && setConfirm(null)}>
          <DialogContent className="max-w-sm">
            <DialogHeader><DialogTitle>Delete {confirm.files} file{confirm.files === 1 ? '' : 's'}?</DialogTitle></DialogHeader>
            <p className="text-sm text-slate-600">
              {confirm.all ? `Every ${kind ? `${kind} ` : 'file '}that matches the filters (${AGES.find((a) => a.v === age)?.label.toLowerCase()}${q ? `, order "${q}"` : ''}).` : `The ${pickedRows.length} selected finish${pickedRows.length === 1 ? '' : 'es'}.`}
              {' '}This frees {fmtSize(confirm.bytes)} and can't be undone. QC and Production will see "removed by you".
            </p>
            <DialogFooter>
              <Button variant="outline" disabled={busy} onClick={() => setConfirm(null)}>Cancel</Button>
              <Button className="bg-red-600 hover:bg-red-700 text-white" disabled={busy} onClick={doDelete}>{busy ? 'Deleting…' : 'Delete'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {viewRow && <RowViewer row={viewRow} onClose={() => setViewRow(null)} />}
    </div>
  );
}

/** The files of one finish (order, unit, step, submission). */
function RowViewer({ row, onClose }) {
  const { data, isLoading } = useUnitMedia(row.key.order, row.unitNumber);
  const items = useMemo(() => (data?.media || []).filter((m) => m.stepIndex === row.key.stepIndex && (m.attempt ?? null) === (row.key.attempt ?? null)), [data, row]);
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle className="text-sm">{row.orderNo} · {row.stepName}{row.attempt ? ` · QC submission ${row.attempt}` : ''}</DialogTitle></DialogHeader>
        {isLoading ? <p className="text-sm text-slate-500">Loading…</p> : <StepMediaViewer items={items} emptyText="No files." />}
        <DialogFooter><Button variant="outline" onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
