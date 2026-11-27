import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Download, Play, Trash2, ImageOff } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { fileHref } from '@/components/accounts/vendor/vendorUi';
import { fmtWhen } from '@/components/qc/QcCheckRow';
import { fmtSize } from './uploadStepMedia';

// Feature 23 (client, 23 Nov 2026): Production's photos / video on a step's finish.
// Used by Process Execution, QC's reviews and the Company Admin's Photos & Videos page.
// items: [{ _id, kind, url (null once removed), fileName, size, uploadedByName, uploadedAt, deletedAt, deletedByName }]

/** One order unit's media and steps (GET /api/step-media/order/:ref?unit=N). */
export function useUnitMedia(orderRef, unit = 1, enabled = true) {
  return useQuery({
    queryKey: ['step-media', String(orderRef || ''), Number(unit) || 1],
    queryFn: () => apiRequest('GET', `/api/step-media/order/${encodeURIComponent(orderRef)}?unit=${Number(unit) || 1}`).then((r) => r?.data),
    enabled: !!orderRef && enabled,
    staleTime: 30 * 1000,
  });
}

async function download(url, name) {
  try {
    const res = await fetch(fileHref(url));
    if (!res.ok) throw new Error();
    const href = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = href; a.download = name || url.split('/').pop();
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(href);
  } catch { window.open(fileHref(url), '_blank', 'noopener'); }
}

export default function StepMediaViewer({ items = [], canRemove, onRemove, emptyText = '', compact = false }) {
  const [open, setOpen] = useState(null);
  const live = items.filter((m) => !m.deletedAt && m.url);
  const removed = items.filter((m) => m.deletedAt);
  if (!items.length) return emptyText ? <p className="text-[11px] text-slate-400 flex items-center gap-1"><ImageOff className="h-3 w-3" /> {emptyText}</p> : null;
  const size = compact ? 'h-12 w-12' : 'h-16 w-16';

  return (
    <div className="space-y-1.5">
      {live.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {live.map((m) => (
            <div key={m._id} className={`relative ${size} rounded-md overflow-hidden border border-slate-200 bg-slate-900/5`}>
              <button type="button" className="h-full w-full" onClick={() => setOpen(m)} title={`${m.fileName || m.kind} · ${m.uploadedByName}, ${fmtWhen(m.uploadedAt)}`}>
                {m.kind === 'photo'
                  ? <img src={fileHref(m.url)} alt={m.fileName} loading="lazy" className="h-full w-full object-cover" />
                  : <span className="h-full w-full flex flex-col items-center justify-center bg-slate-800 text-white"><Play className="h-5 w-5" /><span className="text-[9px] mt-0.5">{fmtSize(m.size)}</span></span>}
              </button>
              {canRemove?.(m) && (
                <button type="button" title="Remove" onClick={() => onRemove?.(m)}
                  className="absolute top-0.5 right-0.5 h-5 w-5 rounded-full bg-white/90 text-slate-600 hover:text-red-600 flex items-center justify-center">
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {removed.length > 0 && (
        <p className="text-[11px] text-slate-400">
          {removedText(removed)}
        </p>
      )}
      {open && (
        <Dialog open onOpenChange={(v) => !v && setOpen(null)}>
          <DialogContent className="max-w-3xl">
            <DialogHeader><DialogTitle className="text-sm">{open.kind === 'photo' ? 'Photo' : 'Video'} · {open.uploadedByName}, {fmtWhen(open.uploadedAt)}</DialogTitle></DialogHeader>
            <div className="flex justify-center bg-slate-900/5 rounded-md">
              {open.kind === 'photo'
                ? <img src={fileHref(open.url)} alt={open.fileName} className="max-h-[70vh] object-contain" />
                : <video src={fileHref(open.url)} controls preload="metadata" playsInline className="max-h-[70vh] w-full" />}
            </div>
            <div className="flex justify-between items-center text-xs text-slate-500">
              <span>{open.fileName} · {fmtSize(open.size)}</span>
              <button type="button" className="inline-flex items-center gap-1 text-blue-600 hover:underline" onClick={() => download(open.url, open.fileName)}><Download className="h-3.5 w-3.5" /> Download</button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/** "2 photos and 1 video removed by Company Admin on 5 Feb (to save space)". */
export function removedText(removed) {
  const groups = new Map();
  for (const m of removed) {
    const k = `${m.deletedByName}|${new Date(m.deletedAt).toDateString()}`;
    const g = groups.get(k) || { by: m.deletedByName, at: m.deletedAt, photos: 0, videos: 0 };
    g[m.kind === 'video' ? 'videos' : 'photos'] += 1;
    groups.set(k, g);
  }
  return [...groups.values()].map((g) => {
    const what = [g.photos && `${g.photos} photo${g.photos === 1 ? '' : 's'}`, g.videos && `${g.videos} video${g.videos === 1 ? '' : 's'}`].filter(Boolean).join(' and ');
    return `${what} removed by ${g.by || 'the Company Admin'} on ${new Date(g.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} (to save space)`;
  }).join('; ');
}
