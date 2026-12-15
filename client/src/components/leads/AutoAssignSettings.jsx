// Feature 49 (10 Dec 2026): auto-assign new leads — the Sales Head's / Company Admin's setting.
// Off / Equally / By source / By product; each row → a team (in turn) or the crunchers (in turn); "Everyone else"
// catches what no row takes. Server: GET/PUT /api/leads/auto-assign (services/leads/autoAssign.js).
// Design: server/docs/client-features-2026-12/49-auto-assign-leads-logic.md
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Shuffle, ChevronDown, ChevronRight } from 'lucide-react';

const EDITORS = ['Sales Head', 'Company Admin', 'Super Admin', 'Superadmin'];
export const canSetAutoAssign = (role) => EDITORS.includes(role);
const MODES = [['off', 'Off'], ['equal', 'Equally'], ['source', 'By source'], ['product', 'By product']];
export const MODE_NAME = Object.fromEntries(MODES);
const ALL = 'all';
const ELSE = 'else';

export function useAutoAssign(enabled = true) {
  return useQuery({ queryKey: ['lead-auto-assign'], queryFn: () => apiRequest('GET', '/api/leads/auto-assign'), staleTime: 60 * 1000, enabled });
}

const LANG_KEY = 'samtek.autoAssignExplainLang';
const TEXT = {
  en: {
    title: 'How auto-assign works',
    points: [
      ['Which leads', 'Every new lead that arrives without an owner: IndiaMART, Website, Google Ads, Facebook, IVR. A lead added by hand keeps the person who added it. Leads already waiting are not touched.'],
      ['In turn', 'Each row keeps its own turn: 6 leads for a team of 3 → 2 each (A, B, C, A, B, C). The turn is remembered across days.'],
      ['Crunchers', 'A row set to "Crunchers" sends its leads to the cruncher(s) first (Sales Employees with the Cruncher designation). The cruncher checks the lead and passes it on by hand.'],
      ['By product', 'A new lead has only the buyer\'s text, so it goes by the product group read from that text (the groups in Lead Settings). "Buyer call", "General enquiry" match no group → Everyone else.'],
      ['Away', 'Anyone inactive, without the Leads page, or on approved leave today is skipped; their turn comes back when they return. If nobody in a row is free, the lead goes to Everyone else.'],
      ['Nobody free', 'If Everyone else has nobody either, the lead stays unassigned and the Sales Head gets a bell.'],
      ['Same customer', 'A repeat enquiry (same mobile as an open lead of the last 60 days) goes to the person who has the earlier lead, outside the turn.'],
      ['At night', 'Leads are assigned at once, day or night. The first-contact time counts only office hours, so a 2 a.m. lead\'s hours start at 9:30.'],
    ],
  },
  hi: {
    title: 'Auto-assign kaise kaam karta hai',
    points: [
      ['Kaun si leads', 'Har nayi lead jo bina owner ke aati hai: IndiaMART, Website, Google Ads, Facebook, IVR. Haath se add ki hui lead usi ke paas rehti hai jisne add ki. Pehle se padi leads ko nahi chheda jaata.'],
      ['Baari baari', 'Har row ki apni baari hoti hai: 3 logon ki team ko 6 leads → 2-2 (A, B, C, A, B, C). Baari din badalne par bhi yaad rehti hai.'],
      ['Crunchers', '"Crunchers" wali row ki leads pehle cruncher ke paas jaati hain (Cruncher designation wale Sales Employees). Cruncher lead check karke haath se aage deta hai.'],
      ['By product', 'Nayi lead mein sirf buyer ka likha hota hai, isliye lead us text se nikle product group se jaati hai (Lead Settings ke groups). "Buyer call", "General enquiry" kisi group mein nahi → Everyone else.'],
      ['Chhutti', 'Jo inactive hai, jiske paas Leads page nahi, ya aaj approved leave par hai, use chhod diya jaata hai; wapas aane par uski baari phir aati hai. Row mein koi free nahi → lead Everyone else ko.'],
      ['Koi free nahi', 'Everyone else mein bhi koi nahi → lead unassigned rehti hai aur Sales Head ko bell jaati hai.'],
      ['Wahi customer', 'Dobara enquiry (pichhle 60 din ki khuli lead wala same mobile) usi ke paas jaati hai jiske paas pehli lead hai, baari ke bahar.'],
      ['Raat mein', 'Lead turant assign hoti hai, din ho ya raat. First-contact ka time sirf office hours mein ginta hai, to raat 2 baje ki lead ke ghante 9:30 se shuru hote hain.'],
    ],
  },
};

function Explain() {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState(() => { try { return localStorage.getItem(LANG_KEY) === 'hi' ? 'hi' : 'en'; } catch { return 'en'; } });
  const pick = (l) => { setLang(l); try { localStorage.setItem(LANG_KEY, l); } catch { /* private window */ } };
  const t = TEXT[lang];
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium text-slate-700">
        <span className="flex items-center gap-1.5">{open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}{t.title}</span>
        {open && (
          <span className="flex text-xs rounded-md border border-slate-200 overflow-hidden" onClick={(e) => e.stopPropagation()}>
            {[['en', 'English'], ['hi', 'Hinglish']].map(([k, l]) => (
              <span key={k} role="button" tabIndex={0} onClick={() => pick(k)} className={`px-2 py-0.5 cursor-pointer ${lang === k ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'}`}>{l}</span>
            ))}
          </span>
        )}
      </button>
      {open && (
        <ul className="px-4 pb-3 space-y-1.5 text-xs text-slate-600">
          {t.points.map(([h, b]) => <li key={h}><span className="font-semibold text-slate-700">{h}:</span> {b}</li>)}
        </ul>
      )}
    </div>
  );
}

/** One row: Team (tick people, in turn) or Crunchers. */
function Row({ label, hint, row, people, hasCrunchers, onChange }) {
  const r = row || { to: 'team', team: [] };
  const toggle = (id) => onChange({ ...r, to: 'team', team: r.team.includes(id) ? r.team.filter((x) => x !== id) : [...r.team, id] });
  const nameOf = (id) => people.find((p) => p._id === id)?.name || 'someone no longer here';
  return (
    <div className="rounded-lg border border-gray-200 p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-gray-800 text-sm">{label}</span>
        {hint && <span className="text-[11px] text-gray-500">{hint}</span>}
        <span className="ml-auto flex text-xs rounded-md border border-gray-200 overflow-hidden">
          <button type="button" onClick={() => onChange({ ...r, to: 'team' })} className={`px-2 py-0.5 ${r.to !== 'crunchers' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600'}`}>Team</button>
          <button type="button" disabled={!hasCrunchers} title={hasCrunchers ? '' : 'No Sales Employee has the Cruncher designation yet'} onClick={() => onChange({ ...r, to: 'crunchers', team: [] })} className={`px-2 py-0.5 ${r.to === 'crunchers' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600'} disabled:opacity-40`}>Crunchers</button>
        </span>
      </div>
      {r.to === 'crunchers' ? (
        <p className="text-xs text-gray-600">To the crunchers in turn: {people.filter((p) => p.cruncher).map((p) => `${p.name}${p.noLeads ? ' (no Leads page: skipped)' : ''}`).join(', ')}. They check each lead and pass it on.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {people.filter((p) => !p.cruncher).map((p) => (
              // No Leads page: they'd never see the lead, so they can't be ticked (only unticked).
              <button key={p._id} type="button" onClick={() => toggle(p._id)} disabled={p.noLeads && !r.team.includes(p._id)}
                title={p.noLeads ? 'Cannot open the Leads page, so auto-assign skips them. Switch on Sales → Leads → View in their permissions.' : undefined}
                className={`text-xs rounded-full border px-2.5 py-0.5 ${p.noLeads ? 'bg-gray-100 border-gray-200 text-gray-400' : r.team.includes(p._id) ? 'bg-blue-50 border-blue-400 text-blue-800' : 'bg-white border-gray-200 text-gray-600'}`}>
                {r.team.includes(p._id) ? '✓ ' : ''}{p.name}{p.noLeads ? ' (no Leads page)' : p.onLeave ? ' (on leave today)' : ''}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-gray-500">{r.team.length ? `In turn: ${r.team.map(nameOf).join(' → ')}` : 'Nobody ticked: these leads go to Everyone else.'}</p>
        </>
      )}
    </div>
  );
}

/** The setting itself (a card on the Company Admin's Lead Settings, or inside the Sales Head's dialog). */
export function AutoAssignSettings({ onSaved }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const q = useAutoAssign();
  const d = q.data;
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  if (q.isLoading) return <p className="text-sm text-gray-500 p-4">Loading…</p>;
  if (q.isError || !d) return null;
  const s = f || { mode: d.mode, rows: Object.fromEntries((d.rows || []).map((r) => [r.key, { to: r.to, team: r.team }])) };
  const people = d.people || [];
  const hasCrunchers = people.some((p) => p.cruncher);
  const setRow = (key, row) => setF({ ...s, rows: { ...s.rows, [key]: row } });
  const keys = s.mode === 'equal' ? [ALL] : s.mode === 'source' ? d.doors.map((x) => x.key) : s.mode === 'product' ? d.productGroups.map((g) => g.name) : [];
  const label = (k) => (k === ALL ? 'All new leads' : d.doors.find((x) => x.key === k)?.name || k);
  const hint = (k) => (s.mode === 'product' ? (d.productGroups.find((g) => g.name === k)?.keywords || []).slice(0, 6).join(', ') : '');
  const save = async () => {
    setBusy(true);
    try {
      const wanted = s.mode === 'off' ? [] : [...keys, ...(s.mode === 'equal' ? [] : [ELSE])];
      const rows = wanted.map((k) => ({ key: k, ...(s.rows[k] || { to: 'team', team: [] }) })).filter((r) => r.to === 'crunchers' || r.team.length);
      await apiRequest('PUT', '/api/leads/auto-assign', { mode: s.mode, rows });
      qc.invalidateQueries({ queryKey: ['lead-auto-assign'] });
      setF(null);
      toast({ title: 'Saved', description: s.mode === 'off' ? 'Auto-assign is off' : `New leads are assigned ${MODE_NAME[s.mode].toLowerCase()}` });
      onSaved?.();
    } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">New leads that arrive without an owner (IndiaMART, Website, Google Ads, Facebook, IVR) are given to your people automatically, in turn.</p>
      <div className="flex flex-wrap gap-2">
        {MODES.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setF({ ...s, mode: k })}
            className={`text-sm rounded-lg border px-3 py-1.5 ${s.mode === k ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-200'}`}>{l}</button>
        ))}
      </div>
      {s.mode === 'off' && <p className="text-sm text-gray-600">Off: new leads come in unassigned, and you (or a cruncher) assign them by hand.</p>}
      {s.mode !== 'off' && (
        <div className="space-y-2">
          {!people.length && <p className="text-sm text-amber-700">There are no active Sales Employees yet.</p>}
          {keys.map((k) => <Row key={k} label={label(k)} hint={hint(k)} row={s.rows[k]} people={people} hasCrunchers={hasCrunchers} onChange={(r) => setRow(k, r)} />)}
          {s.mode !== 'equal' && (
            <Row label="Everyone else" hint={s.mode === 'product' ? 'no group matched, or nobody free in its row' : 'other sources, or nobody free in its row'} row={s.rows[ELSE]} people={people} hasCrunchers={hasCrunchers} onChange={(r) => setRow(ELSE, r)} />
          )}
          {s.mode === 'product' && <p className="text-[11px] text-gray-500">The product groups and their words are set in Lead Settings (Company Admin).</p>}
        </div>
      )}
      <Explain />
      <div className="flex items-center gap-2">
        <Button onClick={save} disabled={busy || !f}>{busy ? 'Saving…' : 'Save'}</Button>
        {f && <Button variant="outline" onClick={() => setF(null)} disabled={busy}>Undo changes</Button>}
      </div>
      {!!d.history?.length && (
        <details className="text-xs text-gray-500">
          <summary className="cursor-pointer">Changes ({d.history.length})</summary>
          <ul className="mt-1 space-y-0.5">
            {d.history.map((h, i) => <li key={i}>{new Date(h.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} · {h.byName || 'someone'}: {h.from} → {h.to}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

/** The Company Admin's card on Lead Settings. */
export function AutoAssignCard() {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 mb-5 space-y-2">
      <p className="font-semibold text-gray-800 flex items-center gap-2"><Shuffle className="h-4 w-4 text-blue-600" /> Auto-assign new leads</p>
      <AutoAssignSettings />
    </div>
  );
}

/** The Sales Head's button on the Leads page ("Auto-assign: By source"), opening the setting in a dialog. */
export function AutoAssignButton({ role }) {
  const [open, setOpen] = useState(false);
  const ok = canSetAutoAssign(role);
  const q = useAutoAssign(ok);
  if (!ok || q.isError) return null;
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} className="gap-1.5">
        <Shuffle className="h-4 w-4" /> Auto-assign: {MODE_NAME[q.data?.mode] || '…'}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogTitle>Auto-assign new leads</DialogTitle>
          <AutoAssignSettings onSaved={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
