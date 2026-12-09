// Feature 47 slice 1 (8 Dec 2026): lead discipline on the Leads page — Mark as Lost / Nurture / Reopen, reassigning
// with a reason, the qualification fields, the result chip, the Sales Head's team panel, and the Company Admin's
// settings card. Server: /api/leads (services/leads/leadDiscipline.js).
// Design: server/docs/client-features-2026-12/47-marketing-slice1-lead-discipline-logic.md
import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Users, ChevronDown, ChevronUp } from 'lucide-react';

export const OTHER = 'Other';
const IST = 5.5 * 3600 * 1000;
export const todayIndia = () => new Date(Date.now() + IST).toISOString().slice(0, 10);
const plusDays = (n) => new Date(Date.now() + IST + n * 86400000).toISOString().slice(0, 10);
export const minutesText = (m) => (m == null ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
const HEADS = ['Sales Head', 'Manager', 'Company Admin', 'Super Admin', 'Superadmin'];
export const canReopen = (role) => HEADS.includes(role);

/** The settings every lead screen needs (reasons, stages, industries, the rules). */
export function useLeadDiscipline() {
  return useQuery({ queryKey: ['lead-discipline'], queryFn: () => apiRequest('GET', '/api/leads/discipline'), staleTime: 5 * 60 * 1000 });
}

/** A lead's result, also for one saved before feature 47 (as the server reads it). */
export function resultOf(lead, reasons = []) {
  if (lead?.result) return lead.result;
  if (lead?.status === 'Won') return 'Won';
  return reasons.includes(lead?.status) ? 'Lost' : 'Open';
}

const CHIP = { Open: 'bg-blue-50 text-blue-700', Won: 'bg-emerald-50 text-emerald-700', Lost: 'bg-red-50 text-red-700', Nurture: 'bg-amber-50 text-amber-700' };
/** Result chip + first contact line, for the lead card. */
export function LeadResultLine({ lead, reasons }) {
  const r = resultOf(lead, reasons);
  const fmt = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] px-1 mb-2">
      <span className={`px-1.5 py-0.5 rounded font-semibold ${CHIP[r]}`}>{r}{r === 'Lost' && (lead.lostReason || lead.status) ? `: ${lead.lostReason || lead.status}` : ''}{r === 'Nurture' && lead.nurtureUntil ? ` until ${fmt(lead.nurtureUntil)}` : ''}</span>
      {r === 'Open' && lead.assignedAt && (lead.firstContactAt
        ? <span className="text-gray-500">Contacted after {minutesText(lead.responseMinutes) || '0 min'} (office time)</span>
        : <span className="text-amber-700 font-semibold">Not contacted yet</span>)}
    </div>
  );
}

// Feature 47 slice 3 (9 Dec 2026): the lead's campaign — automatic (source + dates + ad id) or picked by a head.
const CAMPAIGN_PICKERS = ['Company Admin', 'Sales Head', 'Marketing Head', 'Super Admin', 'Superadmin'];
export function useCampaignOptions() {
  return useQuery({ queryKey: ['campaigns', 'options'], queryFn: () => apiRequest('GET', '/api/campaigns/options'), staleTime: 5 * 60 * 1000 });
}
export function LeadCampaignLine({ lead, role }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const opts = useCampaignOptions().data?.campaigns || [];
  const [editing, setEditing] = useState(false);
  const canPick = CAMPAIGN_PICKERS.includes(role);
  if (!opts.length && !lead.campaignId) return null; // the company has no campaigns yet
  const name = lead.campaignId ? opts.find((c) => c.id === String(lead.campaignId))?.name || 'a removed campaign' : null;
  const pick = async (value) => {
    try {
      await apiRequest('PUT', `/api/leads/${lead._id}/campaign`, { campaignId: value || null });
      qc.invalidateQueries({ queryKey: ['leads'] });
      toast({ title: 'Campaign saved', description: value ? opts.find((c) => c.id === value)?.name : 'No campaign' });
      setEditing(false);
    } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] px-1 mb-2 text-gray-600">
      <span className="text-gray-400">Campaign:</span>
      {editing ? (
        <select autoFocus className="h-6 max-w-[260px] rounded border border-gray-300 px-1 text-[11px]" defaultValue={lead.campaignId ? String(lead.campaignId) : ''} onChange={(e) => pick(e.target.value)} onBlur={() => setEditing(false)}>
          <option value="">No campaign</option>
          {opts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      ) : (
        <>
          <span className="font-medium text-gray-700">{name || 'none'}</span>
          {name && <span className="text-gray-400">({lead.campaignBy === 'hand' ? 'by hand' : 'automatic'})</span>}
          {canPick && <button type="button" className="text-blue-600 hover:underline" onClick={() => setEditing(true)}>change</button>}
        </>
      )}
    </div>
  );
}

/** Mark as Lost / Nurture, or (Sales Head) Reopen. Replaces the old Disqualify dialog. */
export function LeadResultDialog({ lead, open, onClose, reasons = [], role }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const current = lead ? resultOf(lead, reasons) : 'Open';
  const closed = current === 'Lost' || current === 'Nurture';
  const [mode, setMode] = useState('Lost');
  const [f, setF] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setMode(closed ? 'Open' : 'Lost'); setF({ nurtureUntil: plusDays(30), nextFollowUpDate: todayIndia() }); } }, [open, lead?._id]);
  if (!lead) return null;
  const mayReopen = current === 'Nurture' || canReopen(role);
  const send = async () => {
    const body = mode === 'Lost' ? { result: 'Lost', lostReason: f.lostReason, lostNote: f.lostNote }
      : mode === 'Nurture' ? { result: 'Nurture', nurtureUntil: f.nurtureUntil, reason: f.reason }
        : { result: 'Open', reason: f.reason, nextFollowUpDate: f.nextFollowUpDate };
    setBusy(true);
    try {
      await apiRequest('POST', `/api/leads/${lead._id}/result`, body);
      toast({ title: 'Saved', description: mode === 'Lost' ? 'Marked as lost' : mode === 'Nurture' ? 'Moved to Nurture' : 'Reopened' });
      qc.invalidateQueries({ queryKey: ['leads'] });
      onClose();
    } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  const ready = mode === 'Lost' ? !!f.lostReason && (f.lostReason !== OTHER || (f.lostNote || '').trim().length >= 3)
    : mode === 'Nurture' ? !!f.nurtureUntil : (current !== 'Lost' || (f.reason || '').trim().length >= 3) && !!f.nextFollowUpDate;
  const modes = [...(current !== 'Lost' ? ['Lost'] : []), ...(current !== 'Lost' ? ['Nurture'] : []), ...(closed && mayReopen ? ['Open'] : [])];
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle className="text-lg font-bold text-gray-800">{lead.leadCode} · {current}</DialogTitle>
        {modes.length === 0 ? <p className="text-sm text-gray-500">Only the Sales Head reopens a lost lead.</p> : (
          <div className="space-y-3">
            <div className="flex gap-1">
              {modes.map((m) => <button key={m} type="button" onClick={() => setMode(m)} className={`px-3 py-1.5 rounded-md text-sm font-medium ${mode === m ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{m === 'Open' ? 'Reopen' : m === 'Lost' ? 'Mark as Lost' : 'Nurture (later)'}</button>)}
            </div>
            {mode === 'Lost' && (
              <div className="space-y-1 max-h-[45vh] overflow-y-auto">
                {[...reasons, OTHER].map((r) => (
                  <label key={r} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer py-0.5">
                    <input type="radio" name="lostReason" checked={f.lostReason === r} onChange={() => setF({ ...f, lostReason: r })} /> {r}
                  </label>
                ))}
                {f.lostReason === OTHER && <Input placeholder="Short explanation (required)" value={f.lostNote || ''} onChange={(e) => setF({ ...f, lostNote: e.target.value })} />}
              </div>
            )}
            {mode === 'Nurture' && (
              <div className="space-y-2">
                <p className="text-xs text-gray-500">Not buying now. It comes back to the owner as an open lead on this date.</p>
                <Input type="date" min={plusDays(1)} value={f.nurtureUntil || ''} onChange={(e) => setF({ ...f, nurtureUntil: e.target.value })} />
                <Input placeholder="Why (optional)" value={f.reason || ''} onChange={(e) => setF({ ...f, reason: e.target.value })} />
              </div>
            )}
            {mode === 'Open' && (
              <div className="space-y-2">
                <Input placeholder={current === 'Lost' ? 'Why it is reopened (required)' : 'Why (optional)'} value={f.reason || ''} onChange={(e) => setF({ ...f, reason: e.target.value })} />
                <label className="text-xs text-gray-500 block">Next follow-up<Input type="date" min={todayIndia()} value={f.nextFollowUpDate || ''} onChange={(e) => setF({ ...f, nextFollowUpDate: e.target.value })} /></label>
              </div>
            )}
            <div className="flex justify-end"><Button disabled={busy || !ready} onClick={send}>{busy ? 'Saving…' : 'Save'}</Button></div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Moving a lead that already has an owner: a reason is required. onSave(reason). */
export function ReassignDialog({ open, toName, onClose, onSave, busy }) {
  const [reason, setReason] = useState('');
  useEffect(() => { if (open) setReason(''); }, [open]);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogTitle className="text-base font-bold">Move the lead to {toName || 'someone else'}?</DialogTitle>
        <Input autoFocus placeholder="Why (required, kept on the lead)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy || reason.trim().length < 3} onClick={() => onSave(reason.trim())}>Move</Button></div>
      </DialogContent>
    </Dialog>
  );
}

const Q_FIELDS = [
  ['industry', 'Industry', 'industry'],
  ['capacity', 'Capacity', 'text'], ['capacityUnit', 'Unit', ['kg/hr', 'ton/day', 'ton/hr', 'pcs/hr']],
  ['material', 'Material to process', 'text'], ['output', 'Output / mesh size', 'text'],
  ['machineMaterial', 'Machine material', ['SS 304', 'SS 316', 'MS', 'Other']], ['automation', 'Automation', ['Manual', 'Semi-automatic', 'Fully automatic']],
  ['budgetDecided', 'Budget', ['Decided', 'Not decided']], ['budgetRange', 'Budget range', 'text'],
  ['timeline', 'Purchase timeline', ['0–30 days', '31–90 days', '90+ days']],
  ['decisionMaker', 'Decision maker', ['Owner', 'Purchase', 'Consultant']], ['readiness', 'Project readiness', ['Ready', 'In progress', 'Planning']],
  ['projectType', 'Plant', ['New plant', 'Expansion']],
];
/** The qualification fields (slides 5, 6). Capacity and timeline are needed for the "Qualified" stage or later. */
export function QualificationDialog({ lead, open, onClose, industries = [] }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open && lead) setQ({ capacity: lead.capacity || '', timeline: '', industry: lead.industry || '', budgetRange: lead.budget || '', ...(lead.qualification || {}) });
  }, [open, lead?._id]);
  if (!lead) return null;
  const save = async () => {
    setBusy(true);
    try {
      await apiRequest('PUT', `/api/leads/${lead._id}`, { qualification: q });
      toast({ title: 'Saved', description: 'Qualification saved' });
      qc.invalidateQueries({ queryKey: ['leads'] });
      onClose();
    } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogTitle className="text-lg font-bold">Qualification · {lead.leadCode}</DialogTitle>
        <p className="text-xs text-gray-500">Fill these during the call. Capacity and purchase timeline are needed before the lead moves to the qualified stage.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {Q_FIELDS.map(([k, label, kind]) => {
            const opts = kind === 'industry' ? industries : Array.isArray(kind) ? kind : null;
            return (
              <label key={k} className="text-xs text-gray-600 space-y-1">
                <span>{label}</span>
                {opts ? (
                  <select className="w-full h-9 rounded-md border border-gray-200 px-2 text-sm" value={q[k] || ''} onChange={(e) => setQ({ ...q, [k]: e.target.value })}>
                    <option value="">—</option>
                    {[...new Set([...opts, ...(q[k] && !opts.includes(q[k]) ? [q[k]] : [])])].map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : <Input value={q[k] || ''} onChange={(e) => setQ({ ...q, [k]: e.target.value })} />}
              </label>
            );
          })}
        </div>
        <div className="flex justify-end"><Button disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button></div>
      </DialogContent>
    </Dialog>
  );
}

/** The Sales Head's team panel: per salesperson open, overdue, no date, not contacted, this month's response time. */
export function TeamFollowups() {
  const [open, setOpen] = useState(true);
  const q = useQuery({ queryKey: ['leads', 'team-followups'], queryFn: () => apiRequest('GET', '/api/leads/team-followups'), staleTime: 60 * 1000 });
  const rows = q.data?.rows || [];
  if (q.isError || (!q.isLoading && !rows.length)) return null;
  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm mb-4">
      <button type="button" onClick={() => setOpen(!open)} className="w-full flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-gray-700">
        <Users className="h-4 w-4 text-blue-600" /> Team follow-ups {open ? <ChevronUp className="h-4 w-4 ml-auto" /> : <ChevronDown className="h-4 w-4 ml-auto" />}
      </button>
      {open && (
        <div className="overflow-x-auto px-2 pb-2">
          <table className="w-full text-sm">
            <thead><tr className="text-[11px] uppercase text-gray-500 bg-gray-50"><th className="text-left px-2 py-1.5">Salesperson</th><th className="text-right px-2">Open</th><th className="text-right px-2">Overdue</th><th className="text-right px-2">No date</th><th className="text-right px-2">Not contacted</th><th className="text-right px-2">Avg first response (this month)</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.person} className="border-t border-gray-100">
                  <td className="px-2 py-1.5 font-medium">{r.name}</td>
                  <td className="text-right px-2 tabular-nums">{r.open}</td>
                  <td className={`text-right px-2 tabular-nums ${r.overdue ? 'text-red-600 font-semibold' : ''}`}>{r.overdue}</td>
                  <td className={`text-right px-2 tabular-nums ${r.noDate ? 'text-amber-700' : ''}`}>{r.noDate}</td>
                  <td className={`text-right px-2 tabular-nums ${r.notContacted ? 'text-amber-700' : ''}`}>{r.notContacted}</td>
                  <td className="text-right px-2 tabular-nums">{r.avgResponseMinutes == null ? '–' : `${minutesText(r.avgResponseMinutes) || '0 min'} (${r.contactedThisMonth})`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** The Company Admin's card: first-contact limit, idle days, office hours, the qualified stage, industries. */
export function LeadDisciplineSettings() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const q = useLeadDiscipline();
  const d = q.data;
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!d?.canEdit) return null;
  const s = f || {
    ...d.settings, industriesText: (d.settings.industries || []).join(', '),
    // Feature 47 slice 2: what was saved ('' = found by name), and the product groups as rows.
    contactStage: d.settings.contactStageSet || '', quotationStage: d.settings.quotationStageSet || '',
    groups: (d.settings.productGroups || []).map((g) => ({ name: g.name, keywordsText: (g.keywords || []).join(', ') })),
    groupsTouched: false, groupsReset: false,
  };
  const setGroups = (groups) => setF({ ...s, groups, groupsTouched: true, groupsReset: false });
  const moveGroup = (i, by) => { const g = [...s.groups]; const [x] = g.splice(i, 1); g.splice(i + by, 0, x); setGroups(g); };
  const save = async () => {
    setBusy(true);
    try {
      const { groups, groupsTouched, groupsReset, industriesText, productGroups, productGroupsDefault, contactStageSet, quotationStageSet, industries, ...rest } = s;
      const body = { ...rest, industries: String(industriesText || '').split(',').map((x) => x.trim()).filter(Boolean) };
      if (groupsReset) body.productGroups = null;
      else if (groupsTouched) body.productGroups = groups.map((g) => ({ name: g.name.trim(), keywords: g.keywordsText.split(',').map((k) => k.trim()).filter(Boolean) }));
      await apiRequest('PUT', '/api/leads/discipline', body);
      qc.invalidateQueries({ queryKey: ['lead-discipline'] });
      setF(null);
      toast({ title: 'Saved', description: 'Lead follow-up rules saved' });
    } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  const field = (k, label, props = {}) => (
    <label className="text-xs text-gray-600 space-y-1"><span>{label}</span><Input value={s[k] ?? ''} onChange={(e) => setF({ ...s, [k]: e.target.value })} {...props} /></label>
  );
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 mb-5 space-y-3">
      <p className="font-semibold text-gray-800">Lead follow-up rules</p>
      <p className="text-xs text-gray-500">The Sales Head is told when a lead isn't contacted in time, or an open lead has nothing done for the set days. Time counts only in office hours on working days.</p>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {field('firstContactHours', 'First contact within (office hours)', { type: 'number', min: 1, max: 72 })}
        {field('staleDays', 'No activity for (days)', { type: 'number', min: 1, max: 90 })}
        {field('officeStart', 'Office opens', { type: 'time' })}
        {field('officeEnd', 'Office closes', { type: 'time' })}
        <label className="text-xs text-gray-600 space-y-1"><span>"Qualified" from stage</span>
          <select className="w-full h-9 rounded-md border border-gray-200 px-2 text-sm" value={s.qualifiedStage || ''} onChange={(e) => setF({ ...s, qualifiedStage: e.target.value })}>
            {[...new Set([...(d.stages || []), s.qualifiedStage].filter(Boolean))].map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
      </div>
      {field('industriesText', 'Industries (comma separated)')}
      {/* Feature 47 slice 2: the Sales Funnel's "Contacted" and "Quotation" steps, and its product groups. */}
      {/* Feature 47 slice 4: the campaign bells. */}
      <p className="font-semibold text-gray-800 pt-2">Campaign bells</p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {field('campaignNoLeadDays', 'A campaign with no new lead for (days)', { type: 'number', min: 1, max: 90 })}
        {field('cplJumpPct', 'Cost per lead jumped by (%) over the 3 months before', { type: 'number', min: 10, max: 500 })}
        {field('cplJumpMinLeads', '…only with at least (leads that month)', { type: 'number', min: 1, max: 1000 })}
      </div>
      <p className="font-semibold text-gray-800 pt-2">Sales Funnel report</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {[['contactStage', '"Contacted" from stage', d.settings.contactStage], ['quotationStage', '"Quotation" from stage', d.settings.quotationStage]].map(([k, label, found]) => (
          <label key={k} className="text-xs text-gray-600 space-y-1"><span>{label}</span>
            <select className="w-full h-9 rounded-md border border-gray-200 px-2 text-sm" value={s[k] || ''} onChange={(e) => setF({ ...s, [k]: e.target.value })}>
              <option value="">Found by name{found && !s[k] ? ` (now: ${found})` : ''}</option>
              {(d.stages || []).map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="space-y-2">
        <p className="text-xs text-gray-600">Product groups: a lead goes to the <b>first</b> group with one of its words in the product (case ignored). Anything else is "Other".</p>
        {s.groupsReset ? (
          <p className="text-xs text-amber-700">The built-in groups will be used after saving.</p>
        ) : s.groups.map((g, i) => (
          <div key={i} className="flex flex-wrap md:flex-nowrap gap-2 items-center">
            <span className="text-xs text-gray-400 w-5 text-right">{i + 1}</span>
            <Input className="md:w-48" placeholder="Group name" value={g.name} onChange={(e) => setGroups(s.groups.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            <Input className="flex-1" placeholder="Words, comma separated" value={g.keywordsText} onChange={(e) => setGroups(s.groups.map((x, j) => (j === i ? { ...x, keywordsText: e.target.value } : x)))} />
            <Button type="button" size="sm" variant="ghost" disabled={i === 0} onClick={() => moveGroup(i, -1)} aria-label="Move up"><ChevronUp className="h-4 w-4" /></Button>
            <Button type="button" size="sm" variant="ghost" disabled={i === s.groups.length - 1} onClick={() => moveGroup(i, 1)} aria-label="Move down"><ChevronDown className="h-4 w-4" /></Button>
            <Button type="button" size="sm" variant="ghost" className="text-red-600" disabled={s.groups.length === 1} onClick={() => setGroups(s.groups.filter((_, j) => j !== i))}>Remove</Button>
          </div>
        ))}
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={s.groupsReset || s.groups.length >= 30} onClick={() => setGroups([...s.groups, { name: '', keywordsText: '' }])}>Add group</Button>
          {!d.settings.productGroupsDefault && !s.groupsReset && <Button type="button" size="sm" variant="ghost" onClick={() => setF({ ...s, groupsTouched: true, groupsReset: true })}>Back to the built-in groups</Button>}
        </div>
      </div>
      {f && <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button><Button size="sm" variant="ghost" onClick={() => setF(null)}>Cancel</Button></div>}
    </div>
  );
}
