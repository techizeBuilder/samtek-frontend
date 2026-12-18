// Feature 73 (17 Dec 2026): "Price List Format" — which product fields the Price List quotation shows.
// Feature 75 (18 Dec 2026): for every salesperson, in layers:
//   Apply to this list   → only the list on screen (and its PDF / print / email); not saved (onApply → Quotation.jsx)
//   Save as my default   → PUT /api/sales/price-list-format/mine (this person only)
//   Back to company format → DELETE …/mine
//   Save for everyone    → PUT /api/sales/price-list-format (the company's; Sales Head / Company Admin / Super Admin)
// Each switched-on field any product has filled is a column (client/src/lib/priceListTable.js).
// docs/client-features-2026-12/75-price-list-format-for-everyone-logic.md
import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Settings2 } from 'lucide-react';
import { showSuccessToast, showSmartToast } from '@/lib/toast-utils';

const sameSet = (a = [], b = []) => a.length === b.length && a.every((k) => b.includes(k));

export default function PriceListFormatModal({ open, onOpenChange, format, current = null, onApply = () => {} }) {
  const qc = useQueryClient();
  const [machine, setMachine] = useState([]);
  const [motor, setMotor] = useState([]);
  // Opens on the switches in use now: this list's, else the person's default / the company's.
  useEffect(() => {
    if (open && format) {
      const from = current || format;
      setMachine(from.machineFields || []);
      setMotor(from.motorFields || []);
    }
  }, [open, format, current]);

  const done = (msg) => {
    qc.invalidateQueries({ queryKey: ['price-list-format'] });
    onApply(null); // the list follows the (new) default again
    showSuccessToast('Saved', msg);
    onOpenChange(false);
  };
  const saveMine = useMutation({
    mutationFn: () => apiRequest('PUT', '/api/sales/price-list-format/mine', { machineFields: machine, motorFields: motor }),
    onSuccess: () => done('Your price lists will start with these fields'),
    onError: (e) => showSmartToast(e, 'Could not save your price list format'),
  });
  const clearMine = useMutation({
    mutationFn: () => apiRequest('DELETE', '/api/sales/price-list-format/mine'),
    onSuccess: () => done('Your price lists start from the company format again'),
    onError: (e) => showSmartToast(e, 'Could not remove your price list format'),
  });
  const saveCompany = useMutation({
    mutationFn: () => apiRequest('PUT', '/api/sales/price-list-format', { machineFields: machine, motorFields: motor }),
    onSuccess: () => done('Company format updated (people with their own default keep theirs)'),
    onError: (e) => showSmartToast(e, 'Could not save the company format'),
  });
  const busy = saveMine.isPending || clearMine.isPending || saveCompany.isPending;

  const apply = () => {
    // Back to exactly the default → no list-only change.
    const isDefault = sameSet(machine, format?.machineFields) && sameSet(motor, format?.motorFields);
    onApply(isDefault ? null : { machineFields: machine, motorFields: motor });
    onOpenChange(false);
  };

  const toggle = (list, set, key) => set(list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
  const Group = ({ title, catalog, list, set }) => (
    <div>
      <p className="text-sm font-semibold text-slate-700 mb-2">{title}</p>
      <div className="grid grid-cols-2 gap-x-6 gap-y-3">
        {(catalog || []).map((f) => (
          <label key={f.key} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input type="checkbox" className="h-4 w-4" checked={list.includes(f.key)} onChange={() => toggle(list, set, f.key)} />
            {f.label}
          </label>
        ))}
      </div>
    </div>
  );

  const startedFrom = format?.mine ? 'your own default' : 'the company format';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Settings2 className="h-5 w-5 text-indigo-600" />Price List Format</DialogTitle>
          <DialogDescription>
            Choose which product fields appear as columns (a field no product has filled is left out).
            Your price lists start from <strong>{startedFrom}</strong>{current ? '; this list has its own changes' : ''}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5 py-2">
          <Group title="Machines (Product Master)" catalog={format?.machineCatalog} list={machine} set={setMachine} />
          <Group title="Motors (Motor Master)" catalog={format?.motorCatalog} list={motor} set={setMotor} />
        </div>
        <div className="rounded-md bg-slate-50 border p-3 text-xs text-slate-600 space-y-1">
          <p><strong>Apply to this list</strong>: only the price list you are making now. Nothing is saved.</p>
          <p><strong>Save as my default</strong>: your price lists start with these fields. Nobody else's change.</p>
          {format?.canEdit && <p><strong>Save for everyone</strong>: the company format, for people without their own default.</p>}
        </div>
        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <div>
            {format?.mine && (
              <Button variant="ghost" onClick={() => clearMine.mutate()} disabled={busy} className="text-slate-600">
                Back to company format
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
            <Button variant="outline" onClick={apply} disabled={busy}>Apply to this list</Button>
            <Button variant="outline" onClick={() => saveMine.mutate()} disabled={busy}>
              {saveMine.isPending ? 'Saving…' : 'Save as my default'}
            </Button>
            {format?.canEdit && (
              <Button onClick={() => saveCompany.mutate()} disabled={busy} className="bg-indigo-600 hover:bg-indigo-700 text-white">
                {saveCompany.isPending ? 'Saving…' : 'Save for everyone'}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
