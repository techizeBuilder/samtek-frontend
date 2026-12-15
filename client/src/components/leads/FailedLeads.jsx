// Feature 50 part (b) (12 Dec 2026): Failed leads — a lead that reached us but couldn't be saved (a Facebook lead
// whose details fetch failed, or a webhook lead our save failed on). Retried automatically every 15 minutes for
// 24 hours; here the Company Admin or the Sales Head can Retry now or Dismiss (with a reason).
// Opened from the Integration health card (Company Admin) and the Leads page button (Sales Head).
// docs/client-features-2026-12/50-no-silent-failure-logic.md (decisions B, F).
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }) : '–');
const TABS = [['open', 'Open'], ['saved', 'Saved'], ['dismissed', 'Dismissed']];

/** The open count (for a button). Polls slowly; only for the Company Admin / Sales Head. */
export function useFailedLeadCount(enabled = true) {
  const q = useQuery({ queryKey: ['failed-leads', 'count'], queryFn: () => apiRequest('GET', '/api/leads/failed?limit=1'), enabled, refetchInterval: 5 * 60 * 1000, staleTime: 60 * 1000 });
  return q.data?.openCount || 0;
}

export function FailedLeadsDialog({ open, onOpenChange }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [tab, setTab] = useState('open');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [dismissing, setDismissing] = useState(null);
  const [reason, setReason] = useState('');
  const { data, isLoading, error } = useQuery({
    queryKey: ['failed-leads', tab, page], enabled: open,
    queryFn: () => apiRequest('GET', `/api/leads/failed?status=${tab}&page=${page}&limit=20`),
  });
  const rows = data?.rows || [];
  const refresh = () => { qc.invalidateQueries({ queryKey: ['failed-leads'] }); qc.invalidateQueries({ queryKey: ['integration-health'] }); };
  const retry = async (r) => {
    setBusy(r._id);
    try {
      const res = await apiRequest('POST', `/api/leads/failed/${r._id}/retry`);
      toast({ title: res.saved ? 'Saved' : 'Still failing', description: res.message, variant: res.saved ? undefined : 'destructive' });
      refresh();
    } catch (e) { toast({ title: 'Not done', description: e.message, variant: 'destructive' }); }
    finally { setBusy(''); }
  };
  const doDismiss = async () => {
    if (!reason.trim()) return;
    setBusy(dismissing._id);
    try {
      await apiRequest('POST', `/api/leads/failed/${dismissing._id}/dismiss`, { reason: reason.trim() });
      toast({ title: 'Dismissed' });
      setDismissing(null); setReason(''); refresh();
    } catch (e) { toast({ title: 'Not done', description: e.message, variant: 'destructive' }); }
    finally { setBusy(''); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogTitle className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-red-600" /> Failed leads</DialogTitle>
        <p className="text-xs text-slate-500">Leads that reached us but couldn't be saved. Each is retried by itself every 15 minutes for 24 hours. Fix the cause (for example a new Facebook token), then press <b>Retry now</b>; or add the lead by hand and <b>Dismiss</b> it.</p>
        <div className="flex gap-1">
          {TABS.map(([k, l]) => (
            <button key={k} type="button" onClick={() => { setTab(k); setPage(1); }}
              className={`rounded-md border px-3 py-1 text-xs font-semibold ${tab === k ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-200 bg-white text-slate-600'}`}>
              {l}{k === 'open' && data?.openCount ? ` (${data.openCount})` : ''}
            </button>
          ))}
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {isLoading ? <p className="py-6 text-center text-xs text-slate-400">Loading…</p>
            : error ? <p className="py-6 text-center text-xs text-red-600">{error.message}</p>
            : !rows.length ? <p className="py-6 text-center text-xs text-slate-400">{tab === 'open' ? 'No failed leads. Every lead that came in was saved.' : 'Nothing here.'}</p>
            : (
              <ul className="divide-y">
                {rows.map((r) => (
                  <li key={r._id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1 space-y-0.5 text-xs">
                      <p className="font-semibold text-slate-800">{r.label} · {[r.buyer?.name, r.buyer?.mobile].filter(Boolean).join(', ') || (r.externalId ? `id ${r.externalId}` : 'no details')}</p>
                      <p className="text-slate-500">Came {when(r.createdAt)} · tried {r.attempts} time{r.attempts === 1 ? '' : 's'}{r.lastTriedAt ? `, last ${when(r.lastTriedAt)}` : ''}</p>
                      {r.status === 'retrying' && <p className="text-amber-700">Retrying by itself until {when(r.until)}</p>}
                      {r.status === 'failed' && <p className="font-medium text-red-700">Stopped retrying {when(r.until)}</p>}
                      {(r.status === 'retrying' || r.status === 'failed') && <p className="text-red-600">{r.lastError}</p>}
                      {r.status === 'saved' && <p className="text-emerald-700">Saved as {r.savedLeadCode || 'a lead'} {when(r.savedAt)}{r.savedByName ? ` (Retry now by ${r.savedByName})` : ' (automatic retry)'}</p>}
                      {r.status === 'dismissed' && <p className="text-slate-600">Dismissed by {r.dismissedByName || '–'} {when(r.dismissedAt)}: {r.dismissReason}</p>}
                    </div>
                    {(r.status === 'retrying' || r.status === 'failed') && (
                      <div className="flex shrink-0 gap-1">
                        <Button size="sm" variant="outline" disabled={busy === r._id} onClick={() => retry(r)}><RotateCcw className="mr-1 h-3.5 w-3.5" />{busy === r._id ? 'Trying…' : 'Retry now'}</Button>
                        <Button size="sm" variant="ghost" disabled={busy === r._id} onClick={() => { setDismissing(r); setReason(''); }}><X className="mr-1 h-3.5 w-3.5" />Dismiss</Button>
                      </div>
                    )}
                    {dismissing?._id === r._id && (
                      <div className="flex w-full items-center gap-2">
                        <input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why? e.g. added by hand as LD-…, or a test / junk"
                          className="h-9 flex-1 rounded-md border border-slate-300 px-2 text-sm" maxLength={300} />
                        <Button size="sm" disabled={!reason.trim() || busy === r._id} onClick={doDismiss}>Dismiss</Button>
                        <Button size="sm" variant="ghost" onClick={() => setDismissing(null)}>Cancel</Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
        </div>
        {data?.pages > 1 && (
          <div className="flex items-center justify-end gap-2 text-xs">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span>Page {page} of {data.pages}</span>
            <Button size="sm" variant="outline" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The Leads page button for the Sales Head (shown only when something is waiting). */
export function FailedLeadsButton() {
  const [open, setOpen] = useState(false);
  const n = useFailedLeadCount(true);
  if (!n && !open) return null;
  return (
    <>
      <Button size="sm" variant="outline" className="border-red-300 text-red-700" onClick={() => setOpen(true)}>
        <AlertTriangle className="mr-1 h-4 w-4" /> Failed leads ({n})
      </Button>
      <FailedLeadsDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
