// Company Settings → Integrations (feature 37, 1 Dec 2026): the company's own lead sources (Acefone,
// IndiaMART, website form, Google Ads, Facebook) and WhatsApp. Leads from these come into THIS company
// only. Moved here from Super Admin → Settings → API, where one setup served the group and each source
// listed the companies it fed. Secrets never come back in full: a saved one shows as ••••1234, and a box
// left blank keeps it. The keys that go into a webhook URL can be shown on request ("Show URL").
// docs/client-features-2026-12/37-settings-to-company-admin-logic.md
import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PhoneCall, Globe, Zap, Megaphone, Facebook, MessageCircle, Save, Plus, Eye, EyeOff, Copy, CheckCircle2, Link2, BarChart3, Bot } from 'lucide-react';
import { adminSettingsApi } from '@/api/adminSettingsApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import IntegrationHealthCard from '@/components/settings/IntegrationHealthCard'; // feature 50
import GoogleAdsReporting from '@/components/settings/GoogleAdsReporting'; // feature 66
import MetaAdsReporting from '@/components/settings/MetaAdsReporting'; // feature 67

const SOURCES = [
  ['ivr', 'Acefone (calls)', PhoneCall],
  ['indiamart', 'IndiaMART', Globe],
  ['website', 'Website form', Zap],
  ['aiBot', 'AI Bot', Bot], // feature 77: leads pushed in by the company's AI Bot
  ['googleAds', 'Google Ads', Megaphone],
  ['facebook', 'Facebook Ads', Facebook],
  ['whatsapp', 'WhatsApp', MessageCircle],
  ['googleAdsReporting', 'Google Ads reporting', BarChart3], // feature 66: figures, read only (its own form and save)
  ['metaAdsReporting', 'Meta ads reporting', BarChart3], // feature 67: figures, read only (its own form and save)
];
const origin = typeof window !== 'undefined' ? window.location.origin : '';
const randomKey = () => {
  const bytes = new Uint8Array(24);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

/** A secret box: empty, with the saved value's last 4 as a hint. Left blank, the saved one stays. */
function SecretInput({ label, value, onChange, saved, savedHint, placeholder, onGenerate, hint }) {
  const [show, setShow] = useState(false);
  return (
    <label className="block space-y-1 text-xs text-slate-600">{label}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input type={show ? 'text' : 'password'} className="pr-9" value={value} onChange={(e) => onChange(e.target.value)} autoComplete="new-password"
            placeholder={saved ? `Saved ${savedHint}: leave blank to keep` : placeholder} />
          <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
        </div>
        {onGenerate && <Button type="button" variant="outline" size="sm" className="h-9" onClick={onGenerate}>Generate</Button>}
      </div>
      {hint && <span className="block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}

/** A webhook URL: built from the key just typed, or (for a saved key) fetched on request. */
function WebhookUrl({ label, base, typedKey, revealKey, revealAccount, saved, toast }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const full = typedKey || key;
  const url = full ? `${origin}${base}?q=${full}` : '';
  const reveal = async () => {
    setBusy(true);
    try { setKey((await adminSettingsApi.revealIntegrationKey(revealKey, revealAccount)).value || ''); }
    catch (e) { toast({ title: 'Could not show it', description: e.message, variant: 'destructive' }); }
    finally { setBusy(false); }
  };
  if (!typedKey && !saved) return null;
  return (
    <div className="space-y-1 text-xs text-slate-600">
      <span className="flex items-center gap-1"><Link2 className="h-3.5 w-3.5" /> {label}</span>
      {url ? (
        <div className="flex items-start gap-2">
          <code className="flex-1 break-all rounded bg-slate-100 p-2 text-[11px] text-slate-700">{url}</code>
          <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => { navigator.clipboard?.writeText(url); toast({ title: 'Copied' }); }}><Copy className="h-3.5 w-3.5" /></Button>
        </div>
      ) : (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={reveal}>Show URL</Button>
      )}
    </div>
  );
}

const Toggle = ({ label, note, checked, onChange }) => (
  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3">
    <div><p className="text-sm font-medium text-slate-800">{label}</p>{note && <p className="text-xs text-slate-500">{note}</p>}</div>
    <Switch checked={!!checked} onCheckedChange={onChange} />
  </div>
);

export default function IntegrationsSettings() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [tab, setTab] = useState('ivr');
  const { data, isLoading, error } = useQuery({ queryKey: ['company-integrations'], queryFn: () => adminSettingsApi.getIntegrations(), refetchOnMount: 'always' });
  const s = data?.integrations || {};
  const [f, setF] = useState({});
  // Each form starts from what's saved, with every secret box empty (blank keeps the saved one).
  useEffect(() => {
    if (!data?.integrations) return;
    const i = data.integrations;
    setF({
      ivr: { enabled: !!i.ivr?.enabled, apiKey: '', callerID: i.ivr?.callerID || '' },
      indiamart: { enabled: !!i.indiamart?.enabled, accounts: (i.indiamart?.accounts || []).map((a) => ({ _id: a._id, apiName: a.apiName, sellerMobile: a.sellerMobile, authKey: '', saved: a.authKeySet, hint: a.authKey, lastSyncedAt: a.lastSyncedAt })) },
      website: { enabled: !!i.website?.enabled, apiKey: '' },
      aiBot: { enabled: !!i.aiBot?.enabled, apiKey: '' }, // feature 77
      googleAds: { enabled: !!i.googleAds?.enabled, webhookKey: '' },
      facebook: { enabled: !!i.facebook?.enabled, verifyToken: '', pageAccessToken: '', pageId: i.facebook?.pageId || '' },
      whatsapp: { enabled: !!i.whatsapp?.enabled, phoneNumberId: i.whatsapp?.phoneNumberId || '', accessToken: '' },
    });
  }, [data]);
  const set = (ch, patch) => setF((x) => ({ ...x, [ch]: { ...x[ch], ...patch } }));
  const saveM = useMutation({
    mutationFn: ({ ch, body }) => adminSettingsApi.saveIntegration(ch, body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['company-integrations'] }); toast({ title: 'Saved' }); },
    onError: (e) => toast({ title: 'Not saved', description: e.message, variant: 'destructive' }),
  });
  const save = (ch) => {
    const body = { ...f[ch] };
    if (ch === 'indiamart') body.accounts = (body.accounts || []).map(({ _id, apiName, sellerMobile, authKey }) => ({ _id, apiName, sellerMobile, authKey }));
    saveM.mutate({ ch, body });
  };

  if (isLoading || !f.ivr) return <p className="text-sm text-slate-400">{error ? error.message : 'Loading…'}</p>;
  const saveBtn = (ch) => (
    <div className="flex justify-end"><Button size="sm" disabled={saveM.isPending} onClick={() => save(ch)}><Save className="mr-1 h-4 w-4" />{saveM.isPending ? 'Saving…' : 'Save'}</Button></div>
  );

  return (
    <div className="space-y-4">
      <IntegrationHealthCard />
      <p className="text-xs text-slate-500">Your company's own lead sources and WhatsApp. Leads from these come into your company only.</p>
      <div className="flex flex-wrap gap-1">
        {SOURCES.map(([k, label, Icon]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`flex items-center gap-1.5 rounded-md border px-3 py-1 text-xs font-semibold ${tab === k ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-200 bg-white text-slate-600'}`}>
            <Icon className="h-3.5 w-3.5" /> {label}{s[k]?.enabled && <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />}
          </button>
        ))}
      </div>

      <div className="space-y-3 rounded-lg border border-slate-200 p-4">
        {tab === 'ivr' && (<>
          <Toggle label="Acefone switched on" note="Click-to-call for Sales, call logs and IVR leads" checked={f.ivr.enabled} onChange={(v) => set('ivr', { enabled: v })} />
          <SecretInput label="Acefone API key" value={f.ivr.apiKey} onChange={(v) => set('ivr', { apiKey: v })} saved={s.ivr?.apiKeySet} savedHint={s.ivr?.apiKey} placeholder="API key from Acefone" />
          <label className="block space-y-1 text-xs text-slate-600">Caller ID shown to customers
            <Input value={f.ivr.callerID} onChange={(e) => set('ivr', { callerID: e.target.value })} placeholder="e.g. 9240246800" />
          </label>
          <WebhookUrl label="Call-log URL (give this to Acefone)" base="/api/leads/ivr-webhook" typedKey={f.ivr.apiKey} saved={false} toast={toast} />
          {saveBtn('ivr')}
        </>)}

        {tab === 'indiamart' && (<>
          <Toggle label="IndiaMART switched on" note="Leads are fetched every 10 minutes. They arrive unassigned, unless auto-assign is on (Lead Settings / the Sales Head's Leads page)" checked={f.indiamart.enabled} onChange={(v) => set('indiamart', { enabled: v })} />
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-700">Accounts</p>
            <Button size="sm" variant="outline" onClick={() => set('indiamart', { accounts: [...f.indiamart.accounts, { apiName: '', sellerMobile: '', authKey: '', saved: false }] })}><Plus className="mr-1 h-3.5 w-3.5" />Add account</Button>
          </div>
          {f.indiamart.accounts.length === 0 && <p className="text-sm italic text-slate-400">No accounts yet.</p>}
          {f.indiamart.accounts.map((a, i) => {
            const upd = (patch) => set('indiamart', { accounts: f.indiamart.accounts.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
            return (
              <div key={a._id || `new-${i}`} className="space-y-2 rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between text-xs"><span className="font-semibold text-slate-600">Account {i + 1}</span>
                  <button type="button" className="text-red-500" onClick={() => set('indiamart', { accounts: f.indiamart.accounts.filter((_, j) => j !== i) })}>Remove</button></div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className="space-y-1 text-xs text-slate-600">Label<Input value={a.apiName} onChange={(e) => upd({ apiName: e.target.value })} placeholder="Primary" /></label>
                  <label className="space-y-1 text-xs text-slate-600">Seller mobile<Input value={a.sellerMobile} onChange={(e) => upd({ sellerMobile: e.target.value })} placeholder="7042115971" /></label>
                  <SecretInput label="API key" value={a.authKey} onChange={(v) => upd({ authKey: v })} saved={a.saved} savedHint={a.hint} placeholder="IndiaMART CRM key" />
                </div>
                <WebhookUrl label="Webhook URL (give this to IndiaMART)" base="/api/leads/indiamart-webhook" typedKey={a.authKey} saved={a.saved && !!a._id} revealKey="indiamart" revealAccount={a._id} toast={toast} />
                {a.lastSyncedAt && <p className="flex items-center gap-1 text-xs text-emerald-600"><CheckCircle2 className="h-3 w-3" />Last synced {new Date(a.lastSyncedAt).toLocaleString('en-IN')}</p>}
              </div>
            );
          })}
          {saveBtn('indiamart')}
        </>)}

        {tab === 'website' && (<>
          <Toggle label="Website form switched on" note="Leads from your website's contact form" checked={f.website.enabled} onChange={(v) => set('website', { enabled: v })} />
          <SecretInput label="Website key" value={f.website.apiKey} onChange={(v) => set('website', { apiKey: v })} saved={s.website?.apiKeySet} savedHint={s.website?.apiKey}
            placeholder="Generate a key" onGenerate={() => set('website', { apiKey: randomKey() })} hint="A new key replaces the old one when you save: update the website form with the new URL." />
          <WebhookUrl label="Webhook URL (for your website form)" base="/api/leads/website-webhook" typedKey={f.website.apiKey} saved={s.website?.apiKeySet} revealKey="website" toast={toast} />
          {saveBtn('website')}
        </>)}

        {/* Feature 77: the AI Bot pushes the leads it reviewed (docs/client-features-2026-12/77-ai-bot-webhook-guide.html) */}
        {tab === 'aiBot' && (<>
          <Toggle label="AI Bot switched on" note="Leads your AI Bot has reviewed come straight into Leads, marked “via AI Bot”" checked={f.aiBot.enabled} onChange={(v) => set('aiBot', { enabled: v })} />
          <SecretInput label="AI Bot key" value={f.aiBot.apiKey} onChange={(v) => set('aiBot', { apiKey: v })} saved={s.aiBot?.apiKeySet} savedHint={s.aiBot?.apiKey}
            placeholder="Generate a key" onGenerate={() => set('aiBot', { apiKey: randomKey() })}
            hint="Give this key to the AI Bot's setup. A new key replaces the old one when you save; switch off to stop the bot's leads (it then gets “invalid key”)." />
          <WebhookUrl label="Webhook URL (for the AI Bot)" base="/api/leads/ai-bot-webhook" typedKey={f.aiBot.apiKey} saved={s.aiBot?.apiKeySet} revealKey="aiBot" toast={toast} />
          {saveBtn('aiBot')}
        </>)}

        {tab === 'googleAds' && (<>
          <Toggle label="Google Ads switched on" note="Leads from Google Ads Lead Form extensions" checked={f.googleAds.enabled} onChange={(v) => set('googleAds', { enabled: v })} />
          <SecretInput label="Webhook key" value={f.googleAds.webhookKey} onChange={(v) => set('googleAds', { webhookKey: v })} saved={s.googleAds?.webhookKeySet} savedHint={s.googleAds?.webhookKey}
            placeholder="Generate a key" onGenerate={() => set('googleAds', { webhookKey: randomKey() })} hint={'Paste the same key into Google Ads → Lead Form → Lead delivery → Webhook "Key".'} />
          <WebhookUrl label="Webhook URL (for Google Ads)" base="/api/leads/google-ads-webhook" typedKey={f.googleAds.webhookKey} saved={s.googleAds?.webhookKeySet} revealKey="googleAds" toast={toast} />
          {saveBtn('googleAds')}
        </>)}

        {tab === 'facebook' && (<>
          <Toggle label="Facebook Ads switched on" note="Leads from Facebook / Instagram Lead Ads forms" checked={f.facebook.enabled} onChange={(v) => set('facebook', { enabled: v })} />
          <label className="block space-y-1 text-xs text-slate-600">Facebook Page ID
            <Input value={f.facebook.pageId} onChange={(e) => set('facebook', { pageId: e.target.value })} placeholder="Your Facebook Page ID" />
            <span className="block text-[11px] text-slate-400">Needed: a Facebook lead finds your company by its page.</span>
          </label>
          <SecretInput label="Verify token" value={f.facebook.verifyToken} onChange={(v) => set('facebook', { verifyToken: v })} saved={s.facebook?.verifyTokenSet} savedHint={s.facebook?.verifyToken}
            placeholder="Generate a token" onGenerate={() => set('facebook', { verifyToken: randomKey() })} hint={'Paste the same token into Facebook App → Webhooks → "Verify Token".'} />
          {(f.facebook.verifyToken || s.facebook?.verifyTokenSet) && <RevealOnly label="Verify token" which="facebookVerify" typed={f.facebook.verifyToken} toast={toast} />}
          <SecretInput label="Page access token" value={f.facebook.pageAccessToken} onChange={(v) => set('facebook', { pageAccessToken: v })} saved={s.facebook?.pageAccessTokenSet} savedHint={s.facebook?.pageAccessToken}
            placeholder="Long-lived Page Access Token" hint="Needed to fetch each lead's answers from Facebook." />
          <div className="space-y-1 text-xs text-slate-600">Callback URL (for Facebook)
            <code className="block break-all rounded bg-slate-100 p-2 text-[11px] text-slate-700">{`${origin}/api/leads/facebook-webhook`}</code>
          </div>
          {saveBtn('facebook')}
        </>)}

        {tab === 'googleAdsReporting' && <GoogleAdsReporting />}
        {tab === 'metaAdsReporting' && <MetaAdsReporting />}

        {tab === 'whatsapp' && (<>
          <Toggle label="WhatsApp sending switched on" note="Send messages directly instead of only opening the WhatsApp app" checked={f.whatsapp.enabled} onChange={(v) => set('whatsapp', { enabled: v })} />
          <label className="block space-y-1 text-xs text-slate-600">Phone Number ID
            <Input value={f.whatsapp.phoneNumberId} onChange={(e) => set('whatsapp', { phoneNumberId: e.target.value })} placeholder="Meta WhatsApp Business Phone Number ID" />
          </label>
          <SecretInput label="Access token" value={f.whatsapp.accessToken} onChange={(v) => set('whatsapp', { accessToken: v })} saved={s.whatsapp?.accessTokenSet} savedHint={s.whatsapp?.accessToken}
            placeholder="Permanent System User token" hint="Use a permanent System User token, not the 24-hour test token." />
          <p className="rounded-md border border-amber-100 bg-amber-50 p-2 text-[11px] text-amber-800">A free-text message only goes if the customer wrote to you in the last 24 hours; otherwise Meta needs an approved template. Every "Send WhatsApp" button falls back to opening the WhatsApp app when it's refused.</p>
          {saveBtn('whatsapp')}
        </>)}
      </div>
    </div>
  );
}

/** A generated token shown in full on request (the Facebook verify token has no URL to carry it). */
function RevealOnly({ label, which, typed, toast }) {
  const [value, setValue] = useState('');
  const shown = typed || value;
  if (shown) return <p className="break-all text-[11px] text-slate-500">{label}: <code className="rounded bg-slate-100 px-1">{shown}</code></p>;
  return (
    <Button type="button" size="sm" variant="outline" onClick={async () => {
      try { setValue((await adminSettingsApi.revealIntegrationKey(which)).value || ''); }
      catch (e) { toast({ title: 'Could not show it', description: e.message, variant: 'destructive' }); }
    }}>Show the saved {label.toLowerCase()}</Button>
  );
}
