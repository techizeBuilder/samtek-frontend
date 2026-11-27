import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { showSmartToast } from '@/lib/toast-utils';
import StepMediaPicker from './StepMediaPicker';
import { uploadStepMedia } from './uploadStepMedia';

// Feature 23 (client, 23 Nov 2026): "Add photos / video" on a finished step (decision C: until
// QC decides that submission, or until the next step starts).
export default function AddStepMediaDialog({ orderId, stepIndex, unit = 1, stepName, have, onClose, onDone }) {
  const [files, setFiles] = useState([]);
  const [progress, setProgress] = useState(null);
  const qc = useQueryClient();
  const send = async () => {
    setProgress(0);
    try {
      await uploadStepMedia({ orderId, stepIndex, unit, files, onProgress: setProgress });
      qc.invalidateQueries({ queryKey: ['step-crew'] });
      qc.invalidateQueries({ queryKey: ['step-media'] });
      showSmartToast({ message: `Attached to ${stepName}.` }, '');
      onDone?.();
      onClose();
    } catch (e) {
      showSmartToast(e, 'Upload failed');
      setProgress(null);
    }
  };
  return (
    <Dialog open onOpenChange={(v) => { if (!v && progress == null) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Add photos / video · {stepName}</DialogTitle></DialogHeader>
        <StepMediaPicker files={files} onChange={setFiles} have={have} label="Photos / video" onError={(m) => showSmartToast(new Error(m), 'Not added')} />
        {progress != null && (
          <div className="space-y-1">
            <Progress value={progress} className="h-2" />
            <p className="text-[11px] text-slate-500">Uploading… {progress}%</p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={progress != null} onClick={onClose}>Cancel</Button>
          <Button disabled={!files.length || progress != null} onClick={send}>Attach</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
