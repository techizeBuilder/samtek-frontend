// Feature 51 (12 Dec 2026): the same buyer's other leads (matched by the mobile's last 10 digits).
//   RepeatBadge        — next to the lead code: "Repeat N" (earlier leads) / "Came again N" (later leads)
//   RelatedLeadsDialog — the lists (GET /api/leads/:id/related); a lead you may open has "Show" (searches for it)
//   BuyerMatchList     — the rows, also used by Add Lead's warning
// docs/client-features-2026-12/51-repeat-buyer-link-logic.md
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
const RESULT_CLS = { Open: 'bg-blue-50 text-blue-700', Won: 'bg-emerald-50 text-emerald-700', Lost: 'bg-red-50 text-red-700', Nurture: 'bg-amber-50 text-amber-800' };

/** The rows: code, date, source, product, owner, result; "Show" only for a lead you may open. */
export function BuyerMatchList({ rows = [], onShow }) {
  if (!rows.length) return <p className="py-2 text-xs text-gray-400">None.</p>;
  return (
    <ul className="divide-y rounded-md border border-gray-100">
      {rows.map((r) => (
        <li key={r._id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
          <div className="min-w-0 flex-1">
            <span className="font-semibold text-gray-800">#{r.leadCode}</span>
            <span className="ml-2 text-gray-500">{day(r.createdAt)} · {r.source || '–'}</span>
            <div className="truncate text-gray-600">{r.productRequired || '–'} · {r.ownerName}</div>
          </div>
          <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${RESULT_CLS[r.result] || 'bg-gray-50 text-gray-600'}`}>
            {r.result}{r.lostReason ? `: ${r.lostReason}` : ''}
          </span>
          {r.canOpen && onShow
            ? <button type="button" onClick={() => onShow(r.leadCode)} className="text-[11px] font-semibold text-blue-600 hover:underline">Show</button>
            : <span className="text-[11px] text-gray-400" title="Another salesperson's lead">not yours</span>}
        </li>
      ))}
    </ul>
  );
}

export function RelatedLeadsDialog({ lead, open, onOpenChange, onShow }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['lead-related', lead?._id], enabled: open && !!lead?._id,
    queryFn: () => apiRequest('GET', `/api/leads/${lead._id}/related`),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogTitle className="flex items-center gap-2"><Users className="h-4 w-4 text-amber-600" /> Same buyer: #{lead?.leadCode}</DialogTitle>
        <p className="text-xs text-gray-500">Leads with the same mobile number (its last 10 digits). Nothing is merged: each enquiry keeps its own lead.</p>
        {isLoading ? <p className="py-4 text-center text-xs text-gray-400">Loading…</p> : error ? <p className="text-xs text-red-600">{error.message}</p> : (
          <div className="space-y-3">
            <div>
              <p className="mb-1 text-xs font-semibold text-gray-700">Earlier leads ({data?.earlierCount || 0}{data?.earlierCount > 10 ? ', latest 10' : ''})</p>
              <BuyerMatchList rows={data?.earlier} onShow={(c) => { onOpenChange(false); onShow?.(c); }} />
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold text-gray-700">Later leads ({data?.laterCount || 0}{data?.laterCount > 10 ? ', latest 10' : ''})</p>
              <BuyerMatchList rows={data?.later} onShow={(c) => { onOpenChange(false); onShow?.(c); }} />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** "Repeat N" / "Came again N" next to the lead code; opens the dialog. Nothing when the buyer came once. */
export function RepeatBadge({ lead, onShow }) {
  const [open, setOpen] = useState(false);
  const earlier = lead?.repeatOf?.count || 0;
  const later = lead?.laterCount || 0;
  if (!earlier && !later) return null;
  return (
    <>
      {earlier > 0 && (
        <button type="button" onClick={() => setOpen(true)} title={`This buyer had ${earlier} earlier lead${earlier === 1 ? '' : 's'} (latest #${lead.repeatOf.leadCode})`}
          className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-200">Repeat {earlier}</button>
      )}
      {later > 0 && (
        <button type="button" onClick={() => setOpen(true)} title={`This buyer came again: ${later} later lead${later === 1 ? '' : 's'}`}
          className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-200">Came again {later}</button>
      )}
      <RelatedLeadsDialog lead={lead} open={open} onOpenChange={setOpen} onShow={onShow} />
    </>
  );
}
