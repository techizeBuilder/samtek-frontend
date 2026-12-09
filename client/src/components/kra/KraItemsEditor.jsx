import React from 'react';
import { Plus, Trash2, Repeat, Cog } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { WEEKDAYS, blankItem, blankDuty, stepWorkItem, weightTotal } from './kraUi';

// Feature 25 (client, 23 Nov 2026): editing a KRA set — items (name, target in words, weight,
// description, a temporary end date) and each item's routine duties with HR's switch
// "Track daily in My tasks". The weights must add up to 100 (the server checks too).
// allowStepWork (28 Nov 2026): only Production's roles (not the Head) can have Step work — only they are
// ever put on a step. The server refuses it elsewhere too.
export default function KraItemsEditor({ items, onChange, minDate, allowStepWork = false }) {
  const set = (i, patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setDuty = (i, k, patch) => set(i, { routine: items[i].routine.map((d, j) => (j === k ? { ...d, ...patch } : d)) });
  const total = weightTotal(items);
  const hasStepWork = items.some((i) => i.builtIn === 'stepWork');

  return (
    <div className="space-y-3">
      <div className={`flex items-center justify-between rounded-md px-3 py-2 text-sm ${total === 100 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
        <span>Weights add up to <b>{total}%</b>{total !== 100 && ' — they must add up to 100%'}</span>
        <span className="text-xs">{items.length} item{items.length === 1 ? '' : 's'} (3 to 7 works best)</span>
      </div>
      {items.map((it, i) => (
        <div key={i} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
          <div className="grid grid-cols-12 gap-2 items-start">
            <div className="col-span-12 md:col-span-5">
              <label className="text-[11px] text-slate-500">KRA</label>
              {it.builtIn === 'stepWork'
                ? <p className="h-9 flex items-center gap-1.5 text-sm font-medium text-slate-700"><Cog className="h-3.5 w-3.5" /> {it.name}</p>
                : <Input value={it.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="e.g. Lead management" className="h-9" />}
            </div>
            <div className="col-span-6 md:col-span-2">
              <label className="text-[11px] text-slate-500">Weight %</label>
              <Input type="number" min={1} max={100} value={it.weight} onChange={(e) => set(i, { weight: e.target.value })} className="h-9" />
            </div>
            <div className="col-span-6 md:col-span-3">
              <label className="text-[11px] text-slate-500">Temporary: ends on</label>
              <Input type="date" min={minDate} value={it.endsOn || ''} onChange={(e) => set(i, { endsOn: e.target.value })} className="h-9" />
            </div>
            <div className="col-span-12 md:col-span-2 flex md:justify-end md:pt-5">
              <Button type="button" variant="ghost" size="sm" className="text-red-600" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4 mr-1" /> Remove</Button>
            </div>
          </div>
          <div>
            <label className="text-[11px] text-slate-500">What good looks like (KPI / target, in words)</label>
            <Input value={it.kpi} onChange={(e) => set(i, { kpi: e.target.value })} placeholder="e.g. Every assigned lead followed up within 2 days" className="h-9" />
          </div>
          {it.builtIn !== 'stepWork' && (
            <div>
              <label className="text-[11px] text-slate-500">Description (optional)</label>
              <textarea value={it.description} onChange={(e) => set(i, { description: e.target.value })} rows={2} className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm" />
            </div>
          )}
          {it.builtIn === 'stepWork' && <p className="text-[11px] text-slate-500">Measured from Process Execution (the steps this person works on), as the scorecard does today. Meant for Production roles.</p>}

          {/* Routine duties, with HR's switch */}
          {it.builtIn !== 'stepWork' && (
            <div className="rounded-md bg-slate-50 p-2 space-y-2">
              <p className="text-xs font-semibold text-slate-600 flex items-center gap-1"><Repeat className="h-3.5 w-3.5" /> Routine duties</p>
              {it.routine.length === 0 && <p className="text-[11px] text-slate-400">None. Regular duties of this KRA (e.g. a daily report) go here.</p>}
              {it.routine.map((d, k) => (
                <div key={k} className="grid grid-cols-12 gap-2 items-center">
                  <Input className="col-span-12 md:col-span-4 h-8 text-xs" value={d.title} onChange={(e) => setDuty(i, k, { title: e.target.value })} placeholder="e.g. Daily sales report" />
                  <select className="col-span-6 md:col-span-2 h-8 rounded-md border border-slate-200 px-1 text-xs" value={d.frequency} onChange={(e) => setDuty(i, k, { frequency: e.target.value })}>
                    <option value="daily">Working days</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                  {d.frequency === 'weekly' && (
                    <select className="col-span-6 md:col-span-2 h-8 rounded-md border border-slate-200 px-1 text-xs" value={d.weekday} onChange={(e) => setDuty(i, k, { weekday: Number(e.target.value) })}>
                      {WEEKDAYS.map((w, n) => <option key={w} value={n}>{w}</option>)}
                    </select>
                  )}
                  {d.frequency === 'monthly' && (
                    <select className="col-span-6 md:col-span-2 h-8 rounded-md border border-slate-200 px-1 text-xs" value={d.monthDay} onChange={(e) => setDuty(i, k, { monthDay: Number(e.target.value) })}>
                      {Array.from({ length: 31 }, (_, n) => <option key={n} value={n + 1}>Day {n + 1}</option>)}
                    </select>
                  )}
                  {d.frequency === 'daily' && <span className="hidden md:block md:col-span-2" />}
                  <Input type="time" className="col-span-4 md:col-span-1 h-8 text-xs px-1" value={d.dueTime} onChange={(e) => setDuty(i, k, { dueTime: e.target.value })} title="Due by" />
                  <button type="button" className="col-span-2 md:col-span-3 text-slate-400 hover:text-red-600 justify-self-end" title="Remove" onClick={() => set(i, { routine: it.routine.filter((_, j) => j !== k) })}><Trash2 className="h-3.5 w-3.5" /></button>
                  <div className="col-span-12 flex flex-wrap items-center gap-x-4 gap-y-1 pb-1">
                    <label className="flex items-center gap-1 text-[11px] text-slate-700" title="On: the system creates it in My tasks on its days and it's scored. Off: only written on the KRA.">
                      <input type="checkbox" checked={d.track} onChange={(e) => setDuty(i, k, { track: e.target.checked })} /> Track daily in My tasks
                    </label>
                    <label className="flex items-center gap-1 text-[11px] text-slate-600"><input type="checkbox" checked={d.needsFile} disabled={!d.track} onChange={(e) => setDuty(i, k, { needsFile: e.target.checked })} /> File</label>
                    <label className="flex items-center gap-1 text-[11px] text-slate-600" title="On: after it is marked done, the head, reporting manager or HR accepts it or sends it back. Off: marked done is done."><input type="checkbox" checked={!!d.needsReview} disabled={!d.track} onChange={(e) => setDuty(i, k, { needsReview: e.target.checked })} /> Needs review</label>
                  </div>
                </div>
              ))}
              <Button type="button" variant="ghost" size="sm" className="h-7 text-xs text-blue-600" onClick={() => set(i, { routine: [...it.routine, blankDuty()] })}><Plus className="h-3.5 w-3.5 mr-1" /> Add a routine duty</Button>
            </div>
          )}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, blankItem()])}><Plus className="h-4 w-4 mr-1" /> Add a KRA</Button>
        {allowStepWork && !hasStepWork && <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, stepWorkItem()])}><Cog className="h-4 w-4 mr-1" /> Add Step work (Production)</Button>}
      </div>
    </div>
  );
}
