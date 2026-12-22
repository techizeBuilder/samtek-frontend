// Feature 66 slice 1 (15 Dec 2026): Company Settings → Integrations → Google Ads reporting (read only): the company's
// Google Ads account number, Test connection, Pull now, the last pull. The ERP's own key is the Super Admin's
// (Settings → Ads reporting). Server: /api/ads-reporting/google (services/ads/googleAdsReporting.js).
// server/docs/client-features-2026-12/66-google-ads-slice1-plan.md
import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Save, PlugZap, RefreshCw, CheckCircle2, AlertTriangle, Copy } from 'lucide-react';

const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }) : '–');
const day = (s) => (s ? new Date(`${s}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');
const pretty = (d) => (d && d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : d || '');
const money = (n, cur) => `${cur && cur !== 'INR' ? `${cur} ` : '₹'}${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function Result({ r }) {
  if (!r) return null;
  const good = r.ok;
  return (
    <div className={`rounded-md border p-2 text-xs ${good ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
      <div className="flex items-start gap-1.5">{good ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}<span>{r.message || r.error}</span></div>
      {r.account && <div className="mt-1 pl-6 text-emerald-700">Currency {r.account.currency} · time zone {r.account.timeZone}</div>}
      {r.warning && <div className="mt-1 pl-6 text-amber-700">{r.warning}</div>}
      {r.ok && r.counts && <div className="mt-1 pl-6">{/* 19 Dec: only for a pull that worked */}{day(r.from)} – {day(r.to)}: {r.counts.campaigns} campaigns, {r.counts.adGroups} ad groups, {r.counts.ads} ads ({r.counts.rows} daily rows)</div>}
    </div>
  );
}

export default function GoogleAdsReporting() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useQuery({ queryKey: ['ads-reporting-google'], queryFn: () => apiRequest('GET', '/api/ads-reporting/google'), refetchOnMount: 'always' });
  const d = q.data;
  const s = d?.settings;
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);
  useEffect(() => { if (s) setF({ enabled: s.enabled, customerId: pretty(s.customerId), managerId: pretty(s.managerId) }); }, [d]);

  const act = async (what) => {
    setBusy(what); setResult(null);
    try {
      if (what === 'save') { await apiRequest('PUT', '/api/ads-reporting/google', f); toast({ title: 'Saved' }); }
      else { const r = await apiRequest('POST', `/api/ads-reporting/google/${what}`); setResult(r.result); }
      qc.invalidateQueries({ queryKey: ['ads-reporting-google'] });
      qc.invalidateQueries({ queryKey: ['integration-health'] });
    } catch (e) { toast({ title: what === 'save' ? 'Not saved' : 'Could not run it', description: e.message, variant: 'destructive' }); }
    finally { setBusy(''); }
  };
  const copy = async (t) => { try { await navigator.clipboard.writeText(t); toast({ title: 'Copied' }); } catch { /* the browser refused */ } };

  if (q.isError) return <p className="text-sm text-red-600">{q.error.message}</p>;
  if (!f) return <p className="text-sm text-slate-400">Loading…</p>;
  const dirty = f.enabled !== s.enabled || f.customerId.replace(/[\s-]/g, '') !== s.customerId || f.managerId.replace(/[\s-]/g, '') !== s.managerId;
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">Reads your Google Ads results every morning (6:30): yesterday's spend, clicks, impressions and conversions per campaign, ad group and ad. <b>Read only:</b> nothing in Google Ads is ever changed. Leads from Google's lead forms stay on the "Google Ads" tab.</p>
      {!d.platform.ready ? (
        <p className="rounded-md border border-amber-100 bg-amber-50 p-2 text-xs text-amber-800">Not set up for the ERP yet: the Super Admin first saves the ERP's Google key (Settings → Ads reporting). You can fill in your account number meanwhile.</p>
      ) : (
        <div className="rounded-md border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700">
          Ask your Google Ads admin to add this email as a user with <b>Read only</b> access (Google Ads → Admin → Access and security → Users):
          <div className="mt-1 flex items-center gap-2"><code className="break-all rounded bg-white px-1.5 py-0.5 text-[11px]">{d.platform.clientEmail}</code>
            <button type="button" className="text-slate-500 hover:text-slate-800" onClick={() => copy(d.platform.clientEmail)}><Copy className="h-3.5 w-3.5" /></button></div>
        </div>
      )}
      <div className="flex items-center justify-between rounded-md border border-slate-200 p-2">
        <div><div className="text-sm font-medium text-slate-800">Google Ads reporting switched on</div><div className="text-[11px] text-slate-500">The morning pull reads this account</div></div>
        <Switch checked={f.enabled} onCheckedChange={(v) => setF({ ...f, enabled: v })} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-xs text-slate-600">Google Ads account number
          <Input value={f.customerId} onChange={(e) => setF({ ...f, customerId: e.target.value })} placeholder="123-456-7890" maxLength={14} />
          <span className="block text-[11px] text-slate-400">Top right in Google Ads, next to the account name</span>
        </label>
        <label className="block space-y-1 text-xs text-slate-600">Manager account number (optional)
          <Input value={f.managerId} onChange={(e) => setF({ ...f, managerId: e.target.value })} placeholder="Only if reached through an agency's manager account" maxLength={14} />
        </label>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="outline" disabled={!!busy || dirty || !s.customerId} onClick={() => act('test')}><PlugZap className="mr-1 h-4 w-4" />{busy === 'test' ? 'Testing…' : 'Test connection'}</Button>
        <Button size="sm" variant="outline" disabled={!!busy || dirty || !s.enabled} onClick={() => act('pull')} title="At most once every 10 minutes"><RefreshCw className="mr-1 h-4 w-4" />{busy === 'pull' ? 'Pulling…' : 'Pull now'}</Button>
        <Button size="sm" disabled={!!busy || !dirty} onClick={() => act('save')}><Save className="mr-1 h-4 w-4" />{busy === 'save' ? 'Saving…' : 'Save'}</Button>
      </div>
      {dirty && <p className="text-right text-[11px] text-slate-400">Save first, then test.</p>}
      <Result r={result} />
      <div className="grid gap-2 rounded-md border border-slate-200 p-3 text-xs text-slate-600 sm:grid-cols-2">
        <div><span className="text-slate-400">Account: </span>{s.accountName ? `${s.accountName}${s.testAccount ? ' (test account)' : ''}` : '–'}{s.currency && ` · ${s.currency}`}</div>
        <div><span className="text-slate-400">Last test: </span>{s.lastTestAt ? `${when(s.lastTestAt)} · ${s.lastTestOk ? 'connected' : s.lastTestMessage}` : '–'}</div>
        <div><span className="text-slate-400">Last pull: </span>{s.lastPullAt ? `${when(s.lastPullAt)} (${day(s.lastPullFrom)} – ${day(s.lastPullTo)})` : 'not yet'}</div>
        <div><span className="text-slate-400">Seen: </span>{Number.isFinite(s.lastPullCounts?.campaigns) ? `${s.lastPullCounts.campaigns} campaigns · ${s.lastPullCounts.adGroups} ad groups · ${s.lastPullCounts.ads} ads` : '–'}</div>
        <div><span className="text-slate-400">Yesterday: </span>{d.yesterday ? `${money(d.yesterday.cost, s.currency)} spent (before GST) · ${d.yesterday.clicks} clicks` : '–'}</div>
      </div>
    </div>
  );
}
