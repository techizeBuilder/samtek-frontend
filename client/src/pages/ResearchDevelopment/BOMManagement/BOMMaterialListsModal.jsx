// Feature 78 (18 Dec 2026): R&D → BOM Management → Material Lists. The sections under Sub Child Parts / Child Parts
// in the Child Part BOM and the Machine BOM: a name, the Inventory Item Types each offers (one list per type), which
// BOMs use it, on / off, the order. A list BOMs already use can't be removed (switch it off).
// Server: GET / PUT /api/rd/bom-material-lists (services/bom/materialLists.js checks everything again).
// docs/client-features-2026-12/78-bom-material-lists-logic.md
import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ListChecks, ArrowUp, ArrowDown, Trash2, Plus, AlertTriangle } from 'lucide-react';
import { showSuccessToast, showSmartToast } from '@/lib/toast-utils';
import { useBOMMaterialLists } from '@/lib/useBOMMaterialLists';

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

export default function BOMMaterialListsModal({ open, onOpenChange }) {
  const qc = useQueryClient();
  const { data, isLoading, refetch } = useBOMMaterialLists('childPart');
  const [rows, setRows] = useState([]);

  useEffect(() => {
    if (open) refetch();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (open && data) setRows((data.lists || []).map((l) => ({ ...l, itemTypes: [...(l.itemTypes || [])] })));
  }, [open, data]);

  const types = data?.itemTypes || [];
  const canEdit = !!data?.canEdit;
  const maxLists = data?.maxLists || 12;
  const ownerOf = (type, exceptIdx) => {
    const i = rows.findIndex((r, j) => j !== exceptIdx && (r.itemTypes || []).some((t) => norm(t) === norm(type)));
    return i >= 0 ? rows[i].name || `List ${i + 1}` : null;
  };
  const unlisted = types.filter((t) => !rows.some((r) => (r.itemTypes || []).some((x) => norm(x) === norm(t.name))));

  const patch = (i, p) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const toggleType = (i, name) => setRows((prev) => prev.map((r, j) => {
    if (j !== i) return r;
    const has = r.itemTypes.some((t) => norm(t) === norm(name));
    return { ...r, itemTypes: has ? r.itemTypes.filter((t) => norm(t) !== norm(name)) : [...r.itemTypes, name] };
  }));
  const move = (i, d) => setRows((prev) => {
    const j = i + d;
    if (j < 0 || j >= prev.length) return prev;
    const next = [...prev];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
  const remove = (i) => setRows((prev) => prev.filter((_, j) => j !== i));
  const add = () => setRows((prev) => [...prev, { _id: null, name: '', itemTypes: [], forChildPart: true, forMachine: true, active: true, lines: 0, starting: false }]);

  const save = useMutation({
    mutationFn: () => apiRequest('PUT', '/api/rd/bom-material-lists', {
      lists: rows.map(({ _id, name, itemTypes, forChildPart, forMachine, active }) => ({ _id: _id || undefined, name, itemTypes, forChildPart, forMachine, active })),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bom-material-lists'] });
      qc.invalidateQueries({ queryKey: ['machine-bom'] });
      qc.invalidateQueries({ queryKey: ['child-part-master'] });
      showSuccessToast('Saved', 'Material lists saved. The BOM pages show them now.');
      onOpenChange(false);
    },
    onError: (e) => showSmartToast(e, 'Could not save the material lists'),
  });

  const Tick = ({ checked, onChange, label, disabled }) => (
    <label className={`inline-flex items-center gap-1.5 text-xs ${disabled ? 'text-slate-400' : 'text-slate-700 cursor-pointer'}`}>
      <input type="checkbox" className="h-4 w-4" checked={!!checked} disabled={disabled} onChange={onChange} /> {label}
    </label>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ListChecks className="h-5 w-5 text-indigo-600" /> Material Lists</DialogTitle>
          <DialogDescription>
            The material sections of the Child Part BOM and the Machine BOM (after Sub Child Parts / Child Parts, which stay fixed).
            Each list offers the Inventory Item Types ticked on it; an Item Type belongs to one list only.
          </DialogDescription>
        </DialogHeader>

        {isLoading || !data ? (
          <p className="text-sm text-slate-400 py-6 text-center">Loading…</p>
        ) : (
          <div className="space-y-3 py-1">
            {unlisted.length > 0 && (
              <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                <p>Not in any list, so these materials can't be picked in a BOM: {unlisted.map((t) => `${t.name} (${t.count})`).join(', ')}.</p>
              </div>
            )}
            {rows.map((r, i) => (
              <div key={r._id || `new-${i}`} className={`rounded-lg border p-3 space-y-2.5 ${r.active ? 'border-slate-200' : 'border-slate-200 bg-slate-50 opacity-80'}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono text-slate-400 w-5">{i + 1}</span>
                  <Input value={r.name} maxLength={40} disabled={!canEdit} placeholder="List name, e.g. Raw Material"
                    onChange={(e) => patch(i, { name: e.target.value })} className="h-9 max-w-xs font-semibold" />
                  <span className="text-[11px] text-slate-400">{r.lines ? `used by ${r.lines} BOM line${r.lines === 1 ? '' : 's'}` : 'not used yet'}</span>
                  {canEdit && (
                    <div className="ml-auto flex items-center gap-1">
                      <Button type="button" size="sm" variant="ghost" className="h-8 w-8 p-0" disabled={i === 0} onClick={() => move(i, -1)} title="Move up"><ArrowUp className="h-4 w-4" /></Button>
                      <Button type="button" size="sm" variant="ghost" className="h-8 w-8 p-0" disabled={i === rows.length - 1} onClick={() => move(i, 1)} title="Move down"><ArrowDown className="h-4 w-4" /></Button>
                      <Button type="button" size="sm" variant="ghost" className="h-8 w-8 p-0 text-slate-400 hover:text-red-600"
                        disabled={!!r.lines || r.starting || rows.length === 1} onClick={() => remove(i)}
                        title={r.lines || r.starting ? 'In use (or a starting list): switch it off instead' : 'Remove this list'}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-1.5 pl-7">
                  <Tick label="On" checked={r.active} disabled={!canEdit} onChange={() => patch(i, { active: !r.active })} />
                  <Tick label="Child Part BOM" checked={r.forChildPart} disabled={!canEdit} onChange={() => patch(i, { forChildPart: !r.forChildPart })} />
                  <Tick label="Machine BOM" checked={r.forMachine} disabled={!canEdit} onChange={() => patch(i, { forMachine: !r.forMachine })} />
                </div>
                <div className="pl-7">
                  <p className="text-[11px] font-semibold text-slate-500 mb-1">Item Types it offers</p>
                  {types.length === 0 ? (
                    <p className="text-xs text-slate-400">No Item Types in Inventory yet.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1">
                      {types.map((t) => {
                        const mine = r.itemTypes.some((x) => norm(x) === norm(t.name));
                        const other = !mine && ownerOf(t.name, i);
                        return (
                          <Tick key={t.name} checked={mine} disabled={!canEdit || !!other}
                            label={<span>{t.name} <span className="text-slate-400">({t.count}){other ? ` · in ${other}` : ''}</span></span>}
                            onChange={() => toggleType(i, t.name)} />
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {canEdit && rows.length < maxLists && (
              <Button type="button" variant="outline" size="sm" onClick={add}><Plus className="h-4 w-4 mr-1" /> Add a list</Button>
            )}
            {!canEdit && <p className="text-xs text-slate-400">Only people who can change BOM Format can change these lists.</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{canEdit ? 'Cancel' : 'Close'}</Button>
          {canEdit && (
            <Button onClick={() => save.mutate()} disabled={save.isPending || rows.some((r) => !r.name.trim())} className="bg-indigo-600 hover:bg-indigo-700 text-white">
              {save.isPending ? 'Saving…' : 'Save lists'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
