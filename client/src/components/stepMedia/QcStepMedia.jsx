import React from 'react';
import { Camera } from 'lucide-react';
import StepMediaViewer, { useUnitMedia } from './StepMediaViewer';
import { countText } from './uploadStepMedia';

// Feature 23 (client, 23 Nov 2026): what QC sees of Production's photos / video on a step
// (decision D): the submission's own, and — folded — the earlier steps of the same unit, so at
// Final QC work that's now hidden (welds under paint, parts inside a body) can still be seen.
// orderRef: the QC job's sourceRefId (the order number). attempt: the submission being shown.
export default function QcStepMedia({ orderRef, unitNumber = 1, category, stepName, attempt = null, showEarlier = true }) {
  const { data, isLoading } = useUnitMedia(orderRef, unitNumber);
  if (!orderRef) return null;
  if (isLoading) return <p className="text-[11px] text-slate-400">Loading Production's photos…</p>;
  if (!data) return null;
  const idx = data.steps?.find((s) => s.category === category && s.stepName === stepName)?.stepIndex;
  const own = idx == null ? [] : data.media.filter((m) => m.stepIndex === idx && (attempt == null || m.attempt == null || m.attempt === attempt));
  const earlier = idx == null ? [] : data.media.filter((m) => m.stepIndex < idx);
  const byStep = [...new Set(earlier.map((m) => m.stepIndex))].map((i) => ({ stepIndex: i, items: earlier.filter((m) => m.stepIndex === i) }));
  const liveCount = (items, kind) => items.filter((m) => !m.deletedAt && m.kind === kind).length;

  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1"><Camera className="h-3 w-3" /> Production's photos / video</p>
      <StepMediaViewer items={own} emptyText="None sent with this submission." compact />
      {showEarlier && byStep.length > 0 && (
        <details className="rounded-md border border-slate-100 bg-slate-50/60 px-2 py-1.5">
          <summary className="text-[11px] text-slate-600 cursor-pointer select-none">
            From earlier steps of this unit: {byStep.map((g) => `${data.steps[g.stepIndex]?.stepName || `Step ${g.stepIndex + 1}`} (${countText(liveCount(g.items, 'photo'), liveCount(g.items, 'video')) || 'removed'})`).join(' · ')}
          </summary>
          <div className="mt-2 space-y-2">
            {byStep.map((g) => (
              <div key={g.stepIndex}>
                <p className="text-[11px] font-medium text-slate-700">{data.steps[g.stepIndex]?.stepName || `Step ${g.stepIndex + 1}`}</p>
                <StepMediaViewer items={g.items} compact />
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
