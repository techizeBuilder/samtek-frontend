import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { X, ChevronUp, ChevronDown, ShieldCheck, BadgeCheck } from 'lucide-react';

// Shared Category -> Internal Process picker for all three BOM Management
// tabs (Sub Child Part / Child Part / Machine) — see
// server/docs/process-inhouse-outsource-redesign-discussion-2026-09.md.
// Pure controlled component, same pattern as FabricationVariantAmountFields/
// UnitAmountField: the page owns the value and its own save mutation, this
// only ever calls onChange with the next full array.
//
// This is a PICKER only — it selects from the master Category/Internal
// Process catalog, it never creates new catalog entries itself. Catalog
// management (add/rename/delete categories and steps) lives in its own
// screen, ProcessTemplateManagerDialog.jsx, reached via a "Process
// Templates" button on each tab — confirmed with the user 2026-09-22: BOM
// creation should only ever be selecting from an already-built template, not
// growing the template inline.
//
// value shape: [{ label, internalProcesses: [{ name, type: 'InHouse'|
// 'OutSource', materialSource: 'ExplicitMaterials'|'AssembledPart',
// materialRefs: [id], materialQuantities: [{ref, qty}], qcRequired: boolean,
// finalQc: boolean }] }]. Ordering is array position — no explicit sequence
// field, matching this codebase's one existing convention
// (ProductionOrder.js's hardcoded step arrays).
//
// QC (QC multi-checkpoint redesign, 2026-09-25 — see
// server/docs/qc-multi-checkpoint-redesign-discussion-2026-09.md):
// qcRequired is a plain per-step toggle at EVERY level, Sub Child Part
// included — any number of steps can be QC steps, at least one required.
// Each QC step gets its own checklist in QC Parameters. finalQc is Machine
// only — exactly one step, mandatory, carries the machine's Final checklist
// (it can also be a QC step). The server enforces both rules too.
//
// materialLines/assemblyLines (Child Part / Machine only — both omitted for
// Sub Child Part, which has no lines of its own, its one sourceItem is the
// implicit material regardless of step) are this BOM's own already-built
// rows — materialLines = raw Materials/Tools, assemblyLines = the
// sub-assembly references (a Child Part's subChildParts[], a Machine's
// childParts[]). materialRefs only ever references these by _id, never
// re-derives a quantity.
//
// The picker applies to EVERY internal process now (2026-09-23, generalized
// off Out-Source-only — see ProcessDefinitionSchema.js's own comment for the
// full reasoning: an In-House step had no material association at all,
// which is what let Production start work without ever issuing material).
// The very first internal process overall (first category, first process)
// has nothing built before it, so it always shows the picker with no
// "includes the assembled part" choice at all (forced ExplicitMaterials,
// enforced server-side too) — every OTHER step gets that choice, and picking
// materials/sub-assemblies is independently available regardless of it
// (2026-09-23 — the two used to be mutually exclusive, no longer are: a step
// can genuinely need both the assembled sub-build and something extra on
// top of it). A sub-assembly reference (assemblyLines only, never a plain
// material line) can only ever be picked by ONE step across the whole
// definition — chips already claimed by an earlier step render disabled
// here, computed live by walking the definition in its current order, so
// reordering/deleting steps during editing can't leave anything stale.
// Confirmed with the user 2026-09-22/23 — categories aren't guaranteed to be
// one continuous chain (two categories can build separate things that only
// meet at a later one), so this is deliberately NOT a "once assembled,
// nothing later can pick materials" rule, which would wrongly block that.
export function summarizeProcessDefinition(processDefinition) {
  const all = (processDefinition || []).flatMap(c => c.internalProcesses || []);
  if (all.length === 0) return 'Not defined';
  const hasOut = all.some(p => p.type === 'OutSource');
  const hasIn = all.some(p => p.type === 'InHouse');
  if (hasOut && hasIn) return 'Hybrid';
  return hasOut ? 'Outsourced' : 'In-House';
}

// Feature 19 (client, 20 Nov 2026): a step's standard hours — hours per piece with a people
// count, optional setup, and whether more people help (σ). docs/client-features-2026-11/19-standard-hours-logic.md
const SPLIT_HELP = {
  Yes: 'It splits well: 2 → 4 people is about 41% faster',
  Partly: 'More people help, not fully: 2 → 4 people is about 27% faster',
  Hardly: 'Little to share: 2 → 4 people is about 13% faster',
  No: 'A machine or fixture sets the pace: more people are no faster',
};
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

function StandardFields({ proc, disabled, status, onPatch }) {
  const num = (v) => (v === '' ? null : Number(v));
  const typed = proc.usualHoursPerPiece > 0;
  const a = status?.approved;
  return (
    <div className="mt-1.5 space-y-1 text-xs text-slate-600">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span>Standard <span className="text-slate-500">(the Company Admin approves it; Production is measured on it)</span>:</span>
        <Input type="number" min="0" step="0.25" disabled={disabled} className="h-7 w-20 placeholder:text-slate-400 disabled:opacity-100 disabled:bg-slate-50 disabled:text-slate-700" placeholder="hours"
          value={proc.usualHoursPerPiece ?? ''} onChange={e => onPatch({ usualHoursPerPiece: num(e.target.value) })} />
        <span>h per piece with</span>
        <Input type="number" min="1" step="1" disabled={disabled} className="h-7 w-16 placeholder:text-slate-400 disabled:opacity-100 disabled:bg-slate-50 disabled:text-slate-700" placeholder="people"
          value={proc.standardCrew ?? ''} onChange={e => onPatch({ standardCrew: num(e.target.value) })} />
        <span>{Number(proc.standardCrew) === 1 ? 'person' : 'people'} · setup</span>
        <Input type="number" min="0" step="0.25" disabled={disabled} className="h-7 w-16 placeholder:text-slate-400 disabled:opacity-100 disabled:bg-slate-50 disabled:text-slate-700" placeholder="0"
          value={proc.setupHours ?? ''} onChange={e => onPatch({ setupHours: num(e.target.value) })} />
        <span>h</span>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap">
        <span>Do more people make this step faster?</span>
        {['Yes', 'Partly', 'Hardly', 'No'].map((ans) => (
          <button key={ans} type="button" disabled={disabled} title={SPLIT_HELP[ans]}
            onClick={() => onPatch({ splitAnswer: proc.splitAnswer === ans ? null : ans })}
            className={`px-2 py-0.5 rounded border disabled:opacity-80 disabled:cursor-not-allowed ${proc.splitAnswer === ans ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-slate-200 text-slate-600 hover:border-blue-300'}`}>
            {ans}
          </button>
        ))}
        {!proc.splitAnswer && typed && <span className="text-slate-500">(not answered: counted as Partly)</span>}
      </div>
      {typed && !(proc.standardCrew >= 1) && <p className="text-amber-700">Give the people count these hours are for (1 is assumed).</p>}
      <p className={status?.waiting ? 'text-amber-700' : status?.rejected ? 'text-red-600' : a ? 'text-emerald-700' : 'text-slate-500'}>
        {status?.waiting ? 'Waiting for the Company Admin to approve. ' : ''}
        {status?.rejected ? `Not approved on ${fmtDay(status.rejected.decidedAt)}${status.rejected.note ? `: ${status.rejected.note}` : ''}. ` : ''}
        {a ? `In force: ${a.hoursPerPiece} h per piece with ${a.crew} ${a.crew === 1 ? 'person' : 'people'}${a.setupHours ? `, setup ${a.setupHours} h` : ''} · ${a.source === 'History' ? `from history (${a.basedOnRuns} runs)` : 'from R&D'} · approved ${fmtDay(a.decidedAt)}`
          : !status?.waiting && (typed ? 'Save, then the Company Admin approves it.' : 'No standard yet: Production types hours for this step, and it isn\'t scored.')}
      </p>
    </div>
  );
}

export default function ProcessDefinitionEditor({ bomLevel, value, onChange, materialLines = [], assemblyLines = [], disabled = false, partCode }) {
  // Feature 19: each In-House step's standard status (approved / waiting / rejected), for a saved part.
  const { data: statusData } = useQuery({
    queryKey: ['bom-standard-status', partCode],
    queryFn: () => apiRequest('GET', `/api/standard-hours/bom-status?partCode=${encodeURIComponent(partCode)}`),
    enabled: !!partCode,
    refetchOnWindowFocus: true,
    // The app keeps data forever (staleTime Infinity), so refocusing never refetched; a Company
    // Admin's decision shows when the part is opened again (feature 19 browser test, 27 Nov).
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const statusByStep = new Map((statusData?.data || []).map((s) => [s.stepKey, s]));
  const categories = value || [];

  const { data: catalogResponse } = useQuery({
    queryKey: ['process-category-options', bomLevel],
    queryFn: () => apiRequest('GET', `/api/rd/process-category-options?bomLevel=${bomLevel}`),
    enabled: !!bomLevel,
  });
  const catalog = catalogResponse?.data || [];

  const setCategories = (next) => onChange(next);

  const addCategory = (label) => {
    if (categories.some(c => c.label === label)) return;
    setCategories([...categories, { label, internalProcesses: [] }]);
  };
  const removeCategory = (label) => setCategories(categories.filter(c => c.label !== label));
  const moveCategory = (index, dir) => {
    const next = [...categories];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setCategories(next);
  };

  const updateCategory = (label, patch) => {
    setCategories(categories.map(c => (c.label === label ? { ...c, ...patch } : c)));
  };

  const addInternalProcess = (categoryLabel, name) => {
    const cat = categories.find(c => c.label === categoryLabel);
    if (!cat || cat.internalProcesses.some(p => p.name === name)) return;
    updateCategory(categoryLabel, { internalProcesses: [...cat.internalProcesses, { name, type: 'InHouse', materialSource: 'ExplicitMaterials', materialRefs: [], materialQuantities: [], qcRequired: false, finalQc: false }] });
  };
  const removeInternalProcess = (categoryLabel, name) => {
    const cat = categories.find(c => c.label === categoryLabel);
    if (!cat) return;
    updateCategory(categoryLabel, { internalProcesses: cat.internalProcesses.filter(p => p.name !== name) });
  };
  const moveInternalProcess = (categoryLabel, index, dir) => {
    const cat = categories.find(c => c.label === categoryLabel);
    if (!cat) return;
    const next = [...cat.internalProcesses];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    updateCategory(categoryLabel, { internalProcesses: next });
  };
  const setProcessType = (categoryLabel, name, type) => {
    const cat = categories.find(c => c.label === categoryLabel);
    if (!cat) return;
    // Operations per piece are Out Source only for now — switching to
    // In-House drops them (the server refuses them there).
    updateCategory(categoryLabel, { internalProcesses: cat.internalProcesses.map(p => (p.name === name ? { ...p, type, operation: type === 'OutSource' ? p.operation : null } : p)) });
  };
  // Operations per piece (2026-10-22, outsource "per job work" pricing —
  // docs/outsource-v2/pricing-types-logic-2026-10.md R3): e.g. drilling: 4
  // holes. Both empty clears it.
  const setOperation = (categoryLabel, name, patch) => {
    const cat = categories.find(c => c.label === categoryLabel);
    if (!cat) return;
    updateCategory(categoryLabel, {
      internalProcesses: cat.internalProcesses.map(p => {
        if (p.name !== name) return p;
        const next = { name: '', perPiece: '', ...(p.operation || {}), ...patch };
        const empty = !String(next.name || '').trim() && (next.perPiece === '' || next.perPiece == null);
        return { ...p, operation: empty ? null : next };
      }),
    });
  };
  // No longer clears materialRefs on switching to 'AssembledPart' (corrected
  // 2026-09-23 — the two aren't mutually exclusive anymore, see this file's
  // own header comment: a step can genuinely need both the assembled
  // sub-build and something extra on top of it).
  const setMaterialSource = (categoryLabel, name, materialSource) => {
    const cat = categories.find(c => c.label === categoryLabel);
    if (!cat) return;
    updateCategory(categoryLabel, {
      internalProcesses: cat.internalProcesses.map(p => (p.name === name ? { ...p, materialSource } : p)),
    });
  };
  // QC step — a plain toggle on this one step; any number can be flagged.
  const toggleQcStep = (categoryLabel, name) => {
    const cat = categories.find(c => c.label === categoryLabel);
    if (!cat) return;
    updateCategory(categoryLabel, {
      internalProcesses: cat.internalProcesses.map(p => (p.name === name ? { ...p, qcRequired: !p.qcRequired } : p)),
    });
  };
  // Machine only — exactly one Final QC step across the WHOLE definition, so
  // this touches every category: clicking the already-flagged step clears
  // it, clicking a different step moves the flag there.
  const setFinalQcStep = (categoryLabel, name) => {
    setCategories(categories.map(c => ({
      ...c,
      internalProcesses: c.internalProcesses.map(p => {
        const isTarget = c.label === categoryLabel && p.name === name;
        return { ...p, finalQc: isTarget ? !p.finalQc : false };
      }),
    })));
  };
  const toggleProcessMaterial = (categoryLabel, name, materialId) => {
    const cat = categories.find(c => c.label === categoryLabel);
    if (!cat) return;
    updateCategory(categoryLabel, {
      internalProcesses: cat.internalProcesses.map(p => {
        if (p.name !== name) return p;
        const has = (p.materialRefs || []).includes(materialId);
        return {
          ...p,
          materialRefs: has ? p.materialRefs.filter(id => id !== materialId) : [...(p.materialRefs || []), materialId],
          // Drop this ref's quantity split (if any) the moment it's
          // unpicked — nothing left to allocate a quantity against.
          materialQuantities: has ? (p.materialQuantities || []).filter(q => q.ref !== materialId) : (p.materialQuantities || []),
        };
      }),
    });
  };
  // Only meaningful once a material/tool line (never a sub-assembly — those
  // use the "total qty" pool rule, not a split) is picked by more than one
  // step (2026-09-23, worked example: a BOM line of 4 nut-bolts, 2 + 2
  // across two steps) — see this file's render logic for where that's
  // detected. An empty/non-numeric value clears the entry, falling back to
  // "no explicit split recorded for this step" (server rejects a save where
  // that's still required — see processDefinitionValidation.js).
  const setProcessMaterialQuantity = (categoryLabel, name, materialId, rawQty) => {
    const cat = categories.find(c => c.label === categoryLabel);
    if (!cat) return;
    const qty = rawQty === '' ? undefined : Number(rawQty);
    updateCategory(categoryLabel, {
      internalProcesses: cat.internalProcesses.map(p => {
        if (p.name !== name) return p;
        const rest = (p.materialQuantities || []).filter(q => q.ref !== materialId);
        const next = (qty !== undefined && Number.isFinite(qty)) ? [...rest, { ref: materialId, qty }] : rest;
        return { ...p, materialQuantities: next };
      }),
    });
  };

  const availableCategoryOptions = catalog.filter(o => !categories.some(c => c.label === o.label));

  const totalProcesses = categories.reduce((sum, c) => sum + c.internalProcesses.length, 0);
  const isMachine = bomLevel === 'Machine';
  const qcStepCount = categories.reduce((sum, c) => sum + c.internalProcesses.filter(p => p.qcRequired).length, 0);
  const finalQcCount = categories.reduce((sum, c) => sum + c.internalProcesses.filter(p => p.finalQc).length, 0);

  // Live pool-depletion for assembly-reference chips (2026-09-23) — each
  // reference can only ever be claimed by one step across the whole
  // definition; walking in current array order (the same order execution
  // runs in) tells each step's own card which chips are already gone,
  // with no new stored state — correct automatically through reordering or
  // deleting a step mid-edit. See this file's own header comment.
  const assemblyIdSet = new Set(assemblyLines.map(a => a._id));
  const consumedBeforeStep = new Map(); // "catIndex:procIndex" -> Set(ids already consumed by an earlier step)
  const consumedSoFar = new Set();
  categories.forEach((cat, ci) => {
    cat.internalProcesses.forEach((proc, pi) => {
      consumedBeforeStep.set(`${ci}:${pi}`, new Set(consumedSoFar));
      for (const refId of (proc.materialRefs || [])) {
        if (assemblyIdSet.has(refId)) consumedSoFar.add(refId);
      }
    });
  });

  // A material/tool line only needs a quantity input once it's actually
  // referenced by more than one step (2026-09-23) — a single-step pick
  // stays exactly as simple as it's always been, implicit full quantity.
  const materialRefCounts = new Map(); // material id -> how many steps reference it
  categories.forEach(cat => {
    cat.internalProcesses.forEach(proc => {
      for (const refId of (proc.materialRefs || [])) {
        if (!assemblyIdSet.has(refId)) materialRefCounts.set(refId, (materialRefCounts.get(refId) || 0) + 1);
      }
    });
  });

  return (
    <div className="space-y-3">
      {totalProcesses > 0 && (() => {
        const needsQc = qcStepCount === 0 && finalQcCount === 0;
        const needsFinal = isMachine && finalQcCount !== 1;
        const ok = !needsQc && !needsFinal;
        return (
          <p className={`text-[11px] ${ok ? 'text-slate-500' : 'text-amber-600 font-medium'}`}>
            {ok
              ? `${qcStepCount} QC step${qcStepCount === 1 ? '' : 's'}${isMachine ? ' + the Final QC step' : ''} — each QC step gets its own checklist in QC Parameters.`
              : [needsQc && 'Flag at least one step for QC.', needsFinal && 'Pick exactly one Final QC step.'].filter(Boolean).join(' ') + ' Required before saving.'}
          </p>
        );
      })()}
      {categories.length === 0 && catalog.length > 0 && (
        <p className="text-xs text-slate-500 italic">No process categories picked yet — add one below.</p>
      )}
      {categories.map((cat, catIndex) => {
        const catalogOption = catalog.find(o => o.label === cat.label);
        const availableProcessOptions = (catalogOption?.internalProcesses || []).filter(
          n => !cat.internalProcesses.some(p => p.name === n)
        );
        return (
          <div key={cat.label} className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-700 text-white text-[11px] font-semibold flex-shrink-0">{catIndex + 1}</span>
                {cat.label}
              </p>
              {!disabled && (
                <div className="flex items-center gap-1">
                  <button type="button" disabled={catIndex === 0} onClick={() => moveCategory(catIndex, -1)} className="text-slate-500 hover:text-slate-700 disabled:opacity-30"><ChevronUp className="h-4 w-4" /></button>
                  <button type="button" disabled={catIndex === categories.length - 1} onClick={() => moveCategory(catIndex, 1)} className="text-slate-500 hover:text-slate-700 disabled:opacity-30"><ChevronDown className="h-4 w-4" /></button>
                  <button type="button" onClick={() => removeCategory(cat.label)} className="text-slate-500 hover:text-red-500 ml-1"><X className="h-4 w-4" /></button>
                </div>
              )}
            </div>

            <div className="mt-2 space-y-2">
              {cat.internalProcesses.map((proc, procIndex) => (
                <div key={proc.name} className="rounded-md border border-slate-200 bg-white p-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-sm text-slate-700 flex items-center gap-2">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-slate-700 text-[11px] font-semibold flex-shrink-0">{procIndex + 1}</span>
                      {proc.name}
                    </span>
                    <div className="flex items-center gap-3">
                      <label className={`flex items-center gap-1.5 text-xs cursor-pointer ${proc.qcRequired ? 'text-emerald-700 font-medium' : 'text-slate-500'}`}>
                        <Checkbox
                          disabled={disabled}
                          checked={!!proc.qcRequired}
                          onCheckedChange={() => toggleQcStep(cat.label, proc.name)}
                        />
                        <ShieldCheck className="h-3.5 w-3.5" /> QC
                      </label>
                      {isMachine && (
                        <label className={`flex items-center gap-1.5 text-xs cursor-pointer ${proc.finalQc ? 'text-purple-700 font-medium' : 'text-slate-500'}`}>
                          <Checkbox
                            disabled={disabled}
                            checked={!!proc.finalQc}
                            onCheckedChange={() => setFinalQcStep(cat.label, proc.name)}
                          />
                          <BadgeCheck className="h-3.5 w-3.5" /> Final QC
                        </label>
                      )}
                      <RadioGroup
                        disabled={disabled}
                        value={proc.type}
                        onValueChange={(v) => setProcessType(cat.label, proc.name, v)}
                        className="flex items-center gap-3"
                      >
                        <label className={`flex items-center gap-1.5 text-xs cursor-pointer ${proc.type === 'InHouse' ? 'text-blue-600 font-medium' : 'text-slate-500'}`}>
                          <RadioGroupItem value="InHouse" />
                          In-House
                        </label>
                        <label className={`flex items-center gap-1.5 text-xs cursor-pointer ${proc.type === 'OutSource' ? 'text-amber-600 font-medium' : 'text-slate-500'}`}>
                          <RadioGroupItem value="OutSource" />
                          Out Source
                        </label>
                      </RadioGroup>
                      {!disabled && (
                        <div className="flex items-center gap-1">
                          <button type="button" disabled={procIndex === 0} onClick={() => moveInternalProcess(cat.label, procIndex, -1)} className="text-slate-500 hover:text-slate-700 disabled:opacity-30"><ChevronUp className="h-3.5 w-3.5" /></button>
                          <button type="button" disabled={procIndex === cat.internalProcesses.length - 1} onClick={() => moveInternalProcess(cat.label, procIndex, 1)} className="text-slate-500 hover:text-slate-700 disabled:opacity-30"><ChevronDown className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => removeInternalProcess(cat.label, proc.name)} className="text-slate-500 hover:text-red-500 ml-1"><X className="h-3.5 w-3.5" /></button>
                        </div>
                      )}
                    </div>
                  </div>
                  {proc.type === 'OutSource' && (
                    <div className="mt-1.5 flex items-center gap-1.5 flex-wrap text-xs text-slate-600">
                      <span>Operations per piece <span className="text-slate-500">(optional — lets Purchase price it per operation)</span>:</span>
                      <Input type="number" min="1" step="1" disabled={disabled} className="h-7 w-20 placeholder:text-slate-400 disabled:opacity-100 disabled:bg-slate-50 disabled:text-slate-700" placeholder="count"
                        value={proc.operation?.perPiece ?? ''} onChange={e => setOperation(cat.label, proc.name, { perPiece: e.target.value === '' ? '' : Number(e.target.value) })} />
                      <Input disabled={disabled} className="h-7 w-40 placeholder:text-slate-400 disabled:opacity-100 disabled:bg-slate-50 disabled:text-slate-700" placeholder="what — e.g. holes, threads"
                        value={proc.operation?.name ?? ''} onChange={e => setOperation(cat.label, proc.name, { name: e.target.value })} />
                    </div>
                  )}
                  {proc.type === 'InHouse' && (
                    // Feature 19 (2026-11-21): R&D's standard for the step; the Company Admin approves it.
                    <StandardFields proc={proc} disabled={disabled} status={statusByStep.get(String(proc.name || '').trim().toLowerCase())}
                      onPatch={(patch) => updateCategory(cat.label, { internalProcesses: cat.internalProcesses.map(p => (p.name === proc.name ? { ...p, ...patch } : p)) })} />
                  )}
                  {bomLevel === 'SubChildPart' && (
                    <p className="text-[10px] text-slate-500 mt-1.5">Ships/consumes this Sub Child Part's own source material — implicit, not per-step.</p>
                  )}
                  {bomLevel !== 'SubChildPart' && (() => {
                    const isFirstStepOverall = catIndex === 0 && procIndex === 0;
                    const materialSource = proc.materialSource || 'ExplicitMaterials';
                    const includesAssembled = materialSource === 'AssembledPart';
                    const hasAnyLines = materialLines.length > 0 || assemblyLines.length > 0;
                    const consumedByEarlier = consumedBeforeStep.get(`${catIndex}:${procIndex}`) || new Set();
                    return (
                      <div className="mt-2 pt-2 border-t border-slate-100">
                        {!isFirstStepOverall && (
                          <label className="flex items-center gap-1.5 text-xs cursor-pointer text-slate-600 mb-2">
                            <Checkbox
                              disabled={disabled}
                              checked={includesAssembled}
                              onCheckedChange={() => setMaterialSource(cat.label, proc.name, includesAssembled ? 'ExplicitMaterials' : 'AssembledPart')}
                            />
                            Includes the assembled part built so far
                          </label>
                        )}
                        {!hasAnyLines ? (
                          <p className="text-[10px] text-slate-500">No materials or sub-assemblies on this BOM yet to pick from.</p>
                        ) : (
                          <>
                            <p className="text-[10px] text-slate-500 uppercase tracking-wide mb-1">
                              {includesAssembled ? 'Additional materials for this step (optional)' : 'Materials for this step'}
                            </p>
                            <div className="flex flex-wrap gap-1.5 items-center">
                              {assemblyLines.map(a => {
                                const active = (proc.materialRefs || []).includes(a._id);
                                if (!active && consumedByEarlier.has(a._id)) {
                                  return (
                                    <span key={a._id} title="Already consumed by an earlier step"
                                      className="text-xs px-2 py-0.5 rounded-full border border-slate-200 text-slate-500 bg-slate-50 line-through cursor-not-allowed">
                                      {a.code} — {a.name}
                                    </span>
                                  );
                                }
                                return (
                                  <button type="button" key={a._id} disabled={disabled}
                                    onClick={() => toggleProcessMaterial(cat.label, proc.name, a._id)}
                                    className={`text-xs px-2 py-0.5 rounded-full border transition-colors ${active ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-300'}`}>
                                    {a.code} — {a.name}
                                  </button>
                                );
                              })}
                              {materialLines.map(m => {
                                const active = (proc.materialRefs || []).includes(m._id);
                                const shared = (materialRefCounts.get(m._id) || 0) > 1;
                                const qtyEntry = (proc.materialQuantities || []).find(q => q.ref === m._id);
                                return (
                                  <span key={m._id} className="inline-flex items-center gap-1">
                                    <button type="button" disabled={disabled}
                                      onClick={() => toggleProcessMaterial(cat.label, proc.name, m._id)}
                                      className={`text-xs px-2 py-0.5 rounded-full border transition-colors ${active ? 'bg-amber-600 border-amber-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-amber-300'}`}>
                                      {m.code} — {m.item}
                                    </button>
                                    {active && shared && (
                                      <input
                                        type="number" min="0" disabled={disabled}
                                        placeholder="qty"
                                        value={qtyEntry?.qty ?? ''}
                                        onChange={e => setProcessMaterialQuantity(cat.label, proc.name, m._id, e.target.value)}
                                        title={`Shared across ${materialRefCounts.get(m._id)} steps — this BOM's own quantity is ${m.quantity} ${m.unit}, split across them.`}
                                        className="w-14 h-5 text-[11px] border border-amber-300 rounded px-1"
                                      />
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ))}
            </div>

            {!disabled && availableProcessOptions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {availableProcessOptions.map(name => (
                  <button type="button" key={name} onClick={() => addInternalProcess(cat.label, name)}
                    className="text-xs px-2.5 py-1 rounded-full border border-dashed border-slate-300 text-slate-500 hover:border-blue-300 hover:text-blue-600">
                    + {name}
                  </button>
                ))}
              </div>
            )}
            {!disabled && (catalogOption?.internalProcesses || []).length === 0 && (
              <p className="text-[11px] text-slate-500 italic mt-2">No steps defined for this category yet — use "Process Templates" above to add some.</p>
            )}
          </div>
        );
      })}

      {!disabled && availableCategoryOptions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {availableCategoryOptions.map(o => (
            <button type="button" key={o.label} onClick={() => addCategory(o.label)}
              className="text-xs px-2.5 py-1 rounded-full border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-600">
              + {o.label}
            </button>
          ))}
        </div>
      )}
      {!disabled && catalog.length === 0 && (
        <p className="text-xs text-slate-500 italic">No process categories defined yet — use the "Process Templates" button above to create some first.</p>
      )}
    </div>
  );
}
