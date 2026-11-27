import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, ImagePlus } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/queryClient';
import { showSmartToast } from '@/lib/toast-utils';
import { useAuth } from '@/hooks/useAuth';
import StepMediaViewer, { useUnitMedia } from './StepMediaViewer';
import AddStepMediaDialog from './AddStepMediaDialog';
import { countText } from './uploadStepMedia';

// Feature 23 (client, 23 Nov 2026): on a step card, "3 photos · 1 video" (opens them) and
// "Add photos / video" while that's still allowed (decision C). `media` comes with the step's
// crew read (stepCrewView): { photos, videos, removed, items, canAdd, why }.
export default function StepMediaLine({ orderId, stepIndex, unit = 1, stepName, media, canEdit }) {
  const [viewOpen, setViewOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  if (!media) return null;
  const has = media.photos + media.videos + media.removed > 0;
  const canAdd = canEdit && media.canAdd;
  if (!has && !canAdd) return null;
  return (
    <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-600">
      <Camera className="h-3.5 w-3.5 text-slate-400" />
      {has ? (
        <button type="button" className="text-blue-600 hover:underline" onClick={() => setViewOpen(true)}>
          {countText(media.photos, media.videos) || 'Photos removed'}
          {media.removed > 0 && media.photos + media.videos > 0 ? ` (${media.removed} removed)` : ''}
        </button>
      ) : <span className="text-slate-400">No photos</span>}
      {canAdd && (
        <button type="button" className="inline-flex items-center gap-0.5 text-blue-600 hover:underline" onClick={() => setAddOpen(true)}>
          <ImagePlus className="h-3 w-3" /> Add photos / video
        </button>
      )}
      {viewOpen && <StepMediaDialog orderId={orderId} stepIndex={stepIndex} unit={unit} stepName={stepName} canAdd={canAdd} onClose={() => setViewOpen(false)} onAdd={() => { setViewOpen(false); setAddOpen(true); }} />}
      {addOpen && (
        <AddStepMediaDialog orderId={orderId} stepIndex={stepIndex} unit={unit} stepName={stepName}
          have={{ photos: liveOfLatest(media, 'photo'), videos: liveOfLatest(media, 'video') }} onClose={() => setAddOpen(false)} />
      )}
    </div>
  );
}

// What an ordinary step's finish already has, so the picker stops at 5 photos / 1 video in all.
// On a QC step the open submission may be a new one with none yet, so there the server counts.
function liveOfLatest(media, kind) {
  const items = (media.items || []).filter((i) => !i.deletedAt);
  if (items.some((i) => i.attempt != null)) return 0;
  return items.filter((i) => i.kind === kind).length;
}

/** The step's photos / video, by QC submission; the uploader can remove their own while allowed. */
function StepMediaDialog({ orderId, stepIndex, unit, stepName, canAdd, onClose, onAdd }) {
  const { data, isLoading } = useUnitMedia(orderId, unit);
  const { user } = useAuth();
  const qc = useQueryClient();
  const me = String(user?._id || user?.id || '');
  const items = (data?.media || []).filter((m) => m.stepIndex === stepIndex);
  const attempts = [...new Set(items.map((m) => m.attempt ?? 0))].sort((a, b) => a - b);
  const latest = attempts[attempts.length - 1];
  const remove = async (m) => {
    try {
      await apiRequest('DELETE', `/api/production-mfg/orders/${orderId}/processes/${stepIndex}/media/${m._id}?unit=${unit}`);
      qc.invalidateQueries({ queryKey: ['step-media'] });
      qc.invalidateQueries({ queryKey: ['step-crew'] });
    } catch (e) { showSmartToast(e, 'Not removed'); }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Photos / video · {stepName}{unit > 1 ? ` · unit ${unit}` : ''}</DialogTitle></DialogHeader>
        {isLoading ? <p className="text-sm text-slate-500">Loading…</p> : items.length === 0 ? <p className="text-sm text-slate-500">No photos or video on this step.</p> : (
          <div className="space-y-3">
            {attempts.map((a) => (
              <div key={a} className="space-y-1">
                {(attempts.length > 1 || a > 0) && <p className="text-xs font-semibold text-slate-600">{a > 0 ? `QC submission ${a}` : 'At the finish'}</p>}
                <StepMediaViewer items={items.filter((m) => (m.attempt ?? 0) === a)}
                  canRemove={(m) => canAdd && a === latest && String(m.uploadedBy) === me} onRemove={remove} />
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          {canAdd && <Button variant="outline" onClick={onAdd}>Add photos / video</Button>}
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
