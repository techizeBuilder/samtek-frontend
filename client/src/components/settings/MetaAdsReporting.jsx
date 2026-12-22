// Feature 67 slice 1 (19 Dec 2026): Company Settings → Integrations → Meta ads reporting (read only): the company's ad
// account id and its own System User token (decision N: kept sealed on the server, never sent back), Test connection,
// Pull now, the last pull. Server: /api/ads-reporting/meta (services/ads/metaAdsReporting.js).
// server/docs/client-features-2026-12/67-meta-ads-slice1-plan.md
import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Save, PlugZap, RefreshCw, CheckCircle2, AlertTriangle, KeyRound, Trash2 } from 'lucide-react';

const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }) : '–');
const day = (s) => (s ? new Date(`${s}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');
const money = (n, cur) => `${cur && cur !== 'INR' ? `${cur} ` : '₹'}${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function Result({ r }) {
  if (!r) return null;
  const good = r.ok;
  return (
    <div className={`rounded-md border p-2 text-xs ${good ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
      <div className="flex items-start gap-1.5">{good ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}<span>{r.message || r.error}</span></div>
      {r.account && <div className="mt-1 pl-6 text-emerald-700">Currency {r.account.currency} · time zone {r.account.timeZone}</div>}
      {r.warning && <div className="mt-1 pl-6 text-amber-700">{r.warning}</div>}
      {r.ok && r.counts && <div className="mt-1 pl-6">{/* 19 Dec: only for a pull that worked */}{day(r.from)} – {day(r.to)}: {r.counts.campaigns} campaigns, {r.counts.adGroups} ad sets, {r.counts.ads} ads ({r.counts.rows} daily rows)</div>}
    </div>
  );
}

export default function MetaAdsReporting() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useQuery({ queryKey: ['ads-reporting-meta'], queryFn: () => apiRequest('GET', '/api/ads-reporting/meta'), refetchOnMount: 'always' });
  const d = q.data;
  const s = d?.settings;
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);
  useEffect(() => { if (s) setF({ enabled: s.enabled, adAccountId: s.adAccountId, token: '', removeToken: false }); }, [d]);

  const act = async (what) => {
    setBusy(what); setResult(null);
    try {
      if (what === 'save') { await apiRequest('PUT', '/api/ads-reporting/meta', f); toast({ title: 'Saved' }); }
      else { const r = await apiRequest('POST', `/api/ads-reporting/meta/${what}`); setResult(r.result); }
      qc.invalidateQueries({ queryKey: ['ads-reporting-meta'] });
      qc.invalidateQueries({ queryKey: ['integration-health'] });
    } catch (e) { toast({ title: what === 'save' ? 'Not saved' : 'Could not run it', description: e.message, variant: 'destructive' }); }
    finally { setBusy(''); }
  };

  if (q.isError) return <p className="text-sm text-red-600">{q.error.message}</p>;
  if (!f) return <p className="text-sm text-slate-400">Loading…</p>;
  const idTyped = String(f.adAccountId || '').trim().replace(/^act_/i, '').replace(/[\s-]/g, '');
  const dirty = f.enabled !== s.enabled || idTyped !== s.adAccountId || !!f.token.trim() || f.removeToken;
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">Reads your Meta (Facebook / Instagram) ads results every morning (6:40): yesterday's spend, impressions, clicks and Meta's lead count per campaign, ad set and ad. <b>Read only:</b> nothing in Meta is ever changed. Leads from Facebook lead forms stay on the "Facebook Ads" tab.</p>
      <div className="rounded-md border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700">
        <b>In Meta, once</b> (whoever is admin of the ad account; the agency if it is): Business Settings → Users → <b>System users</b> → add one (Employee is enough) → <b>Assign assets</b>: this ad account, "View performance" → <b>Generate new token</b> for an app of your business, with <b>ads_read</b> and <b>no expiry</b>. Paste the token here, with the ad account id (Ads Manager, the number after act_).
      </div>
      <div className="flex items-center justify-between rounded-md border border-slate-200 p-2">
        <div><div className="text-sm font-medium text-slate-800">Meta ads reporting switched on</div><div className="text-[11px] text-slate-500">The morning pull reads this ad account</div></div>
        <Switch checked={f.enabled} onCheckedChange={(v) => setF({ ...f, enabled: v })} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-xs text-slate-600">Ad account id
          <Input value={f.adAccountId} onChange={(e) => setF({ ...f, adAccountId: e.target.value })} placeholder="act_1234567890 or 1234567890" maxLength={30} />
          <span className="block text-[11px] text-slate-400">Ads Manager → the account menu, or the address (act=…)</span>
        </label>
        <label className="block space-y-1 text-xs text-slate-600">System User token
          <Input type="password" autoComplete="off" value={f.token} disabled={f.removeToken} onChange={(e) => setF({ ...f, token: e.target.value })}
            placeholder={s.tokenSaved ? `Saved ${when(s.tokenSavedAt)}: type a new one to replace it` : 'Paste the token'} />
          <span className="flex items-center gap-2 text-[11px] text-slate-400">
            <KeyRound className="h-3 w-3" />{s.tokenSaved ? 'Kept locked on the server; never shown again.' : 'No token saved yet.'}
            {s.tokenSaved && (
              <button type="button" className={`ml-auto inline-flex items-center gap-1 ${f.removeToken ? 'text-red-600' : 'text-slate-500 hover:text-red-600'}`} onClick={() => setF({ ...f, removeToken: !f.removeToken, token: '', enabled: f.removeToken ? f.enabled : false })}>
                <Trash2 className="h-3 w-3" />{f.removeToken ? 'Will be removed on Save (undo)' : 'Remove'}
              </button>
            )}
          </span>
        </label>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="outline" disabled={!!busy || dirty || !s.adAccountId || !s.tokenSaved} onClick={() => act('test')}><PlugZap className="mr-1 h-4 w-4" />{busy === 'test' ? 'Testing…' : 'Test connection'}</Button>
        <Button size="sm" variant="outline" disabled={!!busy || dirty || !s.enabled} onClick={() => act('pull')} title="At most once every 10 minutes"><RefreshCw className="mr-1 h-4 w-4" />{busy === 'pull' ? 'Pulling…' : 'Pull now'}</Button>
        <Button size="sm" disabled={!!busy || !dirty} onClick={() => act('save')}><Save className="mr-1 h-4 w-4" />{busy === 'save' ? 'Saving…' : 'Save'}</Button>
      </div>
      {dirty && <p className="text-right text-[11px] text-slate-400">Save first, then test.</p>}
      <Result r={result} />
      <div className="grid gap-2 rounded-md border border-slate-200 p-3 text-xs text-slate-600 sm:grid-cols-2">
        <div><span className="text-slate-400">Account: </span>{s.accountName || '–'}{s.currency && ` · ${s.currency}`}</div>
        <div><span className="text-slate-400">Last test: </span>{s.lastTestAt ? `${when(s.lastTestAt)} · ${s.lastTestOk ? 'connected' : s.lastTestMessage}` : '–'}</div>
        <div><span className="text-slate-400">Last pull: </span>{s.lastPullAt ? `${when(s.lastPullAt)} (${day(s.lastPullFrom)} – ${day(s.lastPullTo)})` : 'not yet'}</div>
        <div><span className="text-slate-400">Seen: </span>{Number.isFinite(s.lastPullCounts?.campaigns) ? `${s.lastPullCounts.campaigns} campaigns · ${s.lastPullCounts.adGroups} ad sets · ${s.lastPullCounts.ads} ads` : '–'}</div>
        <div><span className="text-slate-400">Yesterday: </span>{d.yesterday ? `${money(d.yesterday.cost, s.currency)} spent (before GST) · ${d.yesterday.clicks} clicks · ${d.yesterday.leads} Meta leads` : '–'}</div>
      </div>
    </div>
  );
}
