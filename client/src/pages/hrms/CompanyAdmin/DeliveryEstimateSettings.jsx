// Delivery Settings (2026-11-18): the Company Admin's numbers for Sales' delivery
// estimate — the buffer (a % of the working days, never below a minimum),
// packing and dispatch days, and the travel days Sales starts from.
// Server: GET/PUT /api/delivery-estimate/settings. Design: docs/delivery-estimate/.
import React, { useEffect, useState } from 'react';
import { Truck, Save } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const FIELDS = [
  { key: 'bufferPercent', label: 'Buffer', unit: '% of the working days', hint: 'Added to the likely date to get the date Sales commits to. Bigger jobs carry more risk, so they get more.', step: '1' },
  { key: 'bufferMinDays', label: 'Buffer, at least', unit: 'working days', hint: 'A small job still gets this much.', step: '1' },
  { key: 'packingDays', label: 'Packing', unit: 'working days', hint: 'After the final QC.', step: '1' },
  { key: 'dispatchDays', label: 'Dispatch', unit: 'working days', hint: 'Leaving the factory: the likely date is the dispatch day.', step: '1' },
  { key: 'travelDaysDefault', label: 'Usual travel to the customer', unit: 'days', hint: 'Sales starts from this and changes it per customer, for "delivered by".', step: '1' },
];

export default function DeliveryEstimateSettings() {
  const [form, setForm] = useState(null);
  const [view, setView] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiRequest('GET', '/api/delivery-estimate/settings')
      .then((d) => { setView(d.data); setForm(Object.fromEntries(FIELDS.map((f) => [f.key, String(d.data[f.key] ?? '')]))); })
      .catch((e) => setError(e?.message || 'Could not load the settings'));
  }, []);

  const save = async () => {
    setMsg(''); setError(''); setBusy(true);
    try {
      const d = await apiRequest('PUT', '/api/delivery-estimate/settings', Object.fromEntries(FIELDS.map((f) => [f.key, Number(form[f.key])])));
      setView(d.data);
      setMsg('Saved. Every estimate from now on uses these numbers.');
    } catch (e) {
      setError(e?.message || 'Could not save');
    } finally { setBusy(false); }
  };

  const example = form ? (() => {
    const wd = 12;
    const b = Math.max(Number(form.bufferMinDays) || 0, Math.ceil((wd * (Number(form.bufferPercent) || 0)) / 100 - 1e-9));
    return `Example: a likely date 12 working days away gets ${b} day${b === 1 ? '' : 's'} of buffer (${form.bufferPercent}% of 12 = ${((12 * (Number(form.bufferPercent) || 0)) / 100).toFixed(1)}, at least ${form.bufferMinDays}).`;
  })() : '';

  return (
    <div className="p-6 space-y-4 bg-slate-50 min-h-screen">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><Truck className="h-6 w-6 text-blue-600" /> Delivery Settings</h1>
        <p className="text-slate-500 text-sm mt-0.5">The numbers Sales' delivery estimate adds after the plan: the buffer, packing, dispatch and the usual travel time. Sales sees the likely date and the date to commit.</p>
      </div>
      {view && (
        <div className="bg-white rounded-xl shadow-sm p-4 text-sm">
          {view.defaults ? 'In use: the defaults (15%, at least 2 days; packing 1, dispatch 1, travel 2).' : `In use: saved by ${view.savedByName || 'the Company Admin'}.`}
        </div>
      )}
      {form && (
        <div className="bg-white rounded-xl shadow-sm p-4 space-y-3 max-w-2xl">
          {FIELDS.map((f) => (
            <div key={f.key} className="flex items-center justify-between gap-3 border-b border-slate-50 pb-2">
              <div>
                <p className="text-sm text-slate-800">{f.label}</p>
                <p className="text-[11px] text-slate-400">{f.hint}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <Input type="number" min="0" step={f.step} className="w-20 h-8" value={form[f.key]} onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))} />
                <span className="text-xs text-slate-500 w-36">{f.unit}</span>
              </div>
            </div>
          ))}
          <p className="text-xs text-slate-500">{example}</p>
          <div className="flex items-center gap-3">
            <Button onClick={save} disabled={busy}><Save className="w-4 h-4 mr-1.5" />{busy ? 'Saving...' : 'Save'}</Button>
            {msg && <span className="text-sm text-emerald-700">{msg}</span>}
            {error && <span className="text-sm text-red-600">{error}</span>}
          </div>
        </div>
      )}
      {!form && error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
