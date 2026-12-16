// Feature 66 slice 1 (15 Dec 2026): Super Admin → Settings → Ads reporting: the ERP's own Google key (a service
// account's key file), used for every company's Google Ads reporting. Stored encrypted; never shown again.
// Server: /api/ads-reporting/platform/google. server/docs/client-features-2026-12/66-google-ads-slice1-plan.md
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { KeyRound, Upload, Trash2, CheckCircle2 } from 'lucide-react';

const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '');

export default function AdsPlatformKey() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useQuery({ queryKey: ['ads-platform-google'], queryFn: () => apiRequest('GET', '/api/ads-reporting/platform/google') });
  const k = q.data;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const run = async (what) => {
    if (what === 'remove' && !window.confirm('Remove the ERP\'s Google key? Every company\'s Google Ads reporting stops until a key is saved again.')) return;
    setBusy(what);
    try {
      if (what === 'save') { await apiRequest('PUT', '/api/ads-reporting/platform/google', { key: text }); setText(''); toast({ title: 'Key saved' }); }
      else { await apiRequest('DELETE', '/api/ads-reporting/platform/google'); toast({ title: 'Key removed' }); }
      qc.invalidateQueries({ queryKey: ['ads-platform-google'] });
    } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); }
    finally { setBusy(''); }
  };
  const load = (file) => { if (!file) return; const r = new FileReader(); r.onload = () => setText(String(r.result || '')); r.readAsText(file); };

  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-xl font-semibold text-gray-900">Ads reporting</h1>
      <p className="-mt-3 text-sm text-gray-500">The ERP's own Google key. Every company's Company Admin then gives only their Google Ads account number (Company Settings → Integrations → Google Ads reporting), and the ERP reads their results each morning. Read only.</p>
      <div className="space-y-4 rounded-lg border border-gray-200 bg-white p-6">
        <div className="flex items-center gap-2 text-sm font-medium text-gray-800"><KeyRound className="h-4 w-4" /> Google Ads: service account key</div>
        {q.isError ? <p className="text-sm text-red-600">{q.error.message}</p> : !k ? <p className="text-sm text-gray-400">Loading…</p> : k.saved ? (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            <div className="flex items-center gap-1.5 font-medium"><CheckCircle2 className="h-4 w-4" /> Saved</div>
            <div className="mt-1 text-xs">Service account: <code className="break-all">{k.clientEmail}</code></div>
            <div className="text-xs">Project: {k.projectId || '–'} · saved {when(k.savedAt)}{k.savedByName ? ` by ${k.savedByName}` : ''}</div>
            <div className="mt-1 text-xs text-emerald-700">Each company's Google Ads admin adds this email as a Read-only user.</div>
          </div>
        ) : <p className="rounded-md border border-amber-100 bg-amber-50 p-3 text-sm text-amber-800">Not saved yet: Google Ads reporting can't run for any company.</p>}
        <div className="space-y-2">
          <label className="text-xs text-gray-600">{k?.saved ? 'Replace it with a new key file' : 'The key file'} (JSON, from Google Cloud)</label>
          <input type="file" accept=".json,application/json" className="block text-sm" onChange={(e) => load(e.target.files?.[0])} />
          <Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder='…or paste it: { "type": "service_account", … }' className="font-mono text-xs" autoComplete="off" />
          <div className="flex justify-end gap-2">
            {k?.saved && <Button variant="outline" size="sm" disabled={!!busy} onClick={() => run('remove')}><Trash2 className="mr-1 h-4 w-4" />Remove</Button>}
            <Button size="sm" disabled={!!busy || !text.trim()} onClick={() => run('save')}><Upload className="mr-1 h-4 w-4" />{busy === 'save' ? 'Saving…' : 'Save key'}</Button>
          </div>
          <p className="text-[11px] text-gray-400">Stored encrypted and never shown again; only the service account's email is.</p>
        </div>
      </div>
      <div className="rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-600">
        <div className="mb-2 font-medium text-gray-800">Getting the key (once)</div>
        <ol className="list-decimal space-y-1 pl-5 text-xs">
          <li>In Google Cloud Console, make a project and turn on the <b>Google Ads API</b> (this gives Test access: Google Ads test accounts only).</li>
          <li>On the project's Google Ads API page, apply for <b>Explorer</b> access (real accounts; usually approved automatically).</li>
          <li>IAM &amp; Admin → Service accounts: make one, then Keys → Add key → JSON. Upload that file here.</li>
          <li>No developer token is needed: Google retired them on 9 Sep 2026.</li>
        </ol>
      </div>
    </div>
  );
}
