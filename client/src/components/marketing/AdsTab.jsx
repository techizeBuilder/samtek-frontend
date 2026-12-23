// Feature 66 slice 2 (16 Dec 2026): Campaigns → Ads tab — the client guide's dashboard (cards, daily spend and leads,
// by platform, the campaign table, filters), Not linked, and the monthly reconciliation (decisions G, H).
// Feature 67 slice 2 (19 Dec 2026): Meta too — the platform filter, the words follow it (Google's / Meta's / the
// platforms'), spend per day stacked by platform, a Meta row links to a Meta campaign, the reconciliation per platform.
// Server: /api/campaigns/ads/overview, /ads/reconciliation, /:id/ad-links. The platforms' figures are before GST.
// Charts: one measure per chart (never two y-axes); colours follow the platform (Google blue, Meta orange).
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { InfoTip, Tile } from '@/components/dashboard/DashboardKit';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList } from 'recharts';
import { Wallet, Eye, MousePointerClick, Percent, IndianRupee, Users, Target, CheckCircle2, TrendingUp } from 'lucide-react';

// F15 (23 Dec 2026): whole rupees stay whole; an amount with paise always shows 2 decimals (₹34.50, not ₹34.5)
// F19 (23 Dec 2026): the chart scale in thousands keeps up to 2 decimals (₹1.4k, ₹1.05k), so two lines never read the same ₹1k.
const axisInr = (v) => (v >= 1000 ? `₹${Number((v / 1000).toFixed(2))}k` : `₹${v}`);
const inr = (n) => (n == null ? '–' : `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(Math.round(Number(n) * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 })}`);
const inr0 = (n) => (n == null ? '–' : `₹${Math.round(n).toLocaleString('en-IN')}`);
const num = (n) => Number(n || 0).toLocaleString('en-IN');
const PLATFORM_COLOR = { google: '#257de0', meta: '#f47230' }; // dataviz slots 1 and 2, validated (light)
const LEADS_COLOR = '#00b894'; // slot 3: the ERP's leads
const AXIS = { fontSize: 11, fill: '#6b7280' };
const shortDay = (d) => `${+d.slice(8, 10)}/${+d.slice(5, 7)}`;
// Which of our campaign platforms each ads platform links to (the server's rule, services/ads/adsSpend.js).
const LINKABLE = { google: ['Google Ads', 'YouTube'], meta: ['Meta'] };
const NAME = { google: 'Google Ads', meta: 'Meta' };
const RUNNING = ['ENABLED', 'ACTIVE'];

// The words, by the platform filter. Google's are feature 66's, word for word.
const WORDS = {
  google: { who: 'Google', whose: "Google's", conv: 'Google conversions', convShort: 'Google conv.', status: 'Google status' },
  meta: { who: 'Meta', whose: "Meta's", conv: 'Meta leads', convShort: 'Meta leads', status: 'Meta status' },
  all: { who: 'the platforms', whose: "The platforms'", conv: 'Platform conversions', convShort: 'Conv.', status: 'Platform status' },
};
const tips = (w) => ({
  spend: [`${w.whose} cost for the linked campaigns in the period, before GST (the platform's invoice adds GST). The sub-line is spend on platform campaigns linked to none of ours.`, `Period mein linked campaigns ka ${w.who} cost, GST se pehle (platform ke invoice mein GST judta hai). Neeche wali line: spend jo kisi campaign se linked nahi.`],
  ctr: ['Clicks ÷ impressions.', 'Clicks ÷ impressions.'],
  cpc: [`${w.whose} cost ÷ clicks.`, `${w.who} cost ÷ clicks.`],
  leads: ['ERP leads linked to these campaigns, created in the period.', 'In campaigns se judi ERP leads jo is period mein bani.'],
  cpl: [`${w.whose} cost ÷ those leads. The Campaigns tab's CPL uses all the campaign's spend (agency fee, design …), so it can be higher.`, `${w.who} cost ÷ woh leads. Campaigns tab ka CPL campaign ka poora spend leta hai (agency fee, design …), isliye zyada ho sakta hai.`],
  conv: ["Google's own conversion count (as set up in Google Ads) and Meta's own lead count. They aren't the ERP's lead count: compare them on the reconciliation.", 'Google ka apna conversion count (Google Ads mein jaisa set hai) aur Meta ki apni lead count. Yeh ERP ki lead count nahi: reconciliation par dono milaayein.'],
  roas: [`Pakka bills (Bill + GST) of these campaigns' leads ÷ ${w.whose.toLowerCase()} cost. Cash is never included.`, `In campaigns ki leads ke Pakka bill (Bill + GST) ÷ ${w.who} cost. Cash kabhi nahi juda.`],
  notLinked: ["Platform campaigns (Google Ads, Meta) that spent in the period but belong to none of our campaigns. Link each one, so its cost counts as a campaign's spend.", 'Platform campaigns (Google Ads, Meta) jinhone period mein kharcha kiya par kisi campaign se linked nahi. Har ek ko link karein taaki uska cost campaign ka spend bane.'],
});
const RECON_TIP = ["One month: what each platform charged (before GST) against what the ERP holds. Hand-typed \"Ads Cost\" on linked campaigns may be a double entry (the platform's cost already counts): delete it on Marketing Expenses if so. An agency bill that re-bills the platform's cost also counts twice.", 'Ek mahina: har platform ne kitna liya (GST se pehle) aur ERP mein kya hai. Linked campaigns par haath se daala "Ads Cost" double entry ho sakta hai (platform ka cost pehle se gina hai): aisa ho to Marketing Expenses se delete karein. Agency ka bill jo platform ka cost dobara bill kare, woh bhi do baar gina jaata hai.'];

function ChartBox({ title, children, empty }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <p className="mb-2 text-sm font-semibold text-gray-800">{title}</p>
      {empty ? <p className="py-10 text-center text-sm text-gray-400">{empty}</p> : <div className="h-48">{children}</div>}
    </div>
  );
}

function Reconciliation({ month, setMonth }) {
  const q = useQuery({ queryKey: ['campaigns', 'ads-recon', month], queryFn: () => apiRequest('GET', `/api/campaigns/ads/reconciliation?month=${month}`) });
  const R = q.data;
  const line = (label, value, strong = false) => <div className="flex justify-between gap-4 py-0.5"><span className="text-gray-600">{label}</span><span className={`tabular-nums ${strong ? 'font-semibold text-gray-900' : ''}`}>{value}</span></div>;
  const block = (p, b) => (
    <div key={p} className="mb-2">
      <p className="mb-1 text-xs font-semibold uppercase text-gray-500">{NAME[p]} (before GST)</p>
      {line(`${p === 'meta' ? "Meta's" : "Google's"} cost`, inr(b.total), true)}
      {line('· on linked campaigns', inr(b.linked))}
      {line('· not linked', inr(b.notLinked))}
    </div>
  );
  const metaShown = R?.meta && (R.meta.total > 0 || R.campaigns?.some((c) => c.platforms?.includes('meta')));
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="font-semibold text-gray-800">Reconciliation</p><InfoTip text={RECON_TIP} />
        <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="ml-auto h-8 rounded-md border border-gray-300 px-2 text-sm" aria-label="Month" />
      </div>
      {q.isLoading ? <div className="h-24 animate-pulse rounded bg-gray-100" /> : q.isError ? <p className="text-sm text-red-600">{q.error?.message}</p> : (
        <div className="grid gap-4 text-sm md:grid-cols-2">
          <div>
            {block('google', R.google)}
            {metaShown && block('meta', R.meta)}
            {line('Locked spend entries in the ERP', `${inr(R.locked.total)} (${R.locked.entries})`)}
            {R.locked.differs && <p className="text-xs text-amber-700">Differs from the platforms' linked cost: the next morning's pull puts it right.</p>}
            <p className="mb-1 mt-3 text-xs font-semibold uppercase text-gray-500">Platform conversions vs ERP leads</p>
            {R.campaigns.length ? R.campaigns.map((c) => line(c.name, `${num(c.conversions)} ${(c.platforms || []).length === 1 && c.platforms[0] === 'meta' ? 'Meta leads' : 'conv.'} · ${num(c.leads)} leads`)) : <p className="text-gray-400">No linked campaign.</p>}
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold uppercase text-gray-500">Possible double entries ({inr(R.possibleDoubles.total)})</p>
            {R.possibleDoubles.rows.length ? R.possibleDoubles.rows.map((e) => (
              <div key={e.id} className="flex justify-between gap-3 border-t border-gray-100 py-1 text-xs"><span>{e.date} · {e.campaign}{e.by ? ` · ${e.by}` : ''}</span><span className="tabular-nums">{inr(e.amount)}</span></div>
            )) : <p className="text-xs text-gray-400">None: no hand "Ads Cost" on linked campaigns this month.</p>}
            <p className="mb-1 mt-3 text-xs font-semibold uppercase text-gray-500">Approved agency bills ({inr(R.agencyBills.total)})</p>
            {R.agencyBills.rows.length ? R.agencyBills.rows.map((b) => (
              <div key={b.agency} className="flex justify-between gap-3 border-t border-gray-100 py-1 text-xs"><span>{b.agency}{b.runsLinked ? ' · runs a linked campaign: check its bill doesn\'t include the platform\'s cost' : ''}</span><span className="tabular-nums">{inr(b.amount)}</span></div>
            )) : <p className="text-xs text-gray-400">None for this month.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdsTab({ pq, campaigns = [], canEdit }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [platform, setPlatform] = useState('all');
  const [campaign, setCampaign] = useState('');
  const [month, setMonth] = useState(new Date(Date.now() + 19800000).toISOString().slice(0, 7));
  const [pick, setPick] = useState({}); // not-linked row → our campaign id
  const q = useQuery({ queryKey: ['campaigns', 'ads-overview', pq, platform, campaign], queryFn: () => apiRequest('GET', `/api/campaigns/ads/overview?${pq}&platform=${platform}${campaign ? `&campaign=${campaign}` : ''}`) });
  const d = q.data;
  const w = WORDS[platform] || WORDS.all;
  const T = tips(w);
  const linkableFor = (p) => campaigns.filter((c) => (LINKABLE[p] || []).includes(c.platform));
  const filterCampaigns = campaigns.filter((c) => (platform === 'all' ? [...LINKABLE.google, ...LINKABLE.meta] : LINKABLE[platform] || []).includes(c.platform));
  // F16 (23 Dec 2026): while a link runs, its button reads "Linking…" and the list's Link buttons wait (no repeat clicks).
  const [linkingKey, setLinkingKey] = useState('');
  const linkIt = async (g) => {
    const key = `${g.platform}-${g.extId}`;
    const to = pick[key];
    if (!to || linkingKey) return;
    setLinkingKey(key);
    try {
      const r = await apiRequest('POST', `/api/campaigns/${to}/ad-links`, { platform: g.platform, extIds: [g.extId] });
      qc.invalidateQueries({ queryKey: ['campaigns'] });
      toast({ title: 'Linked', description: `${g.name}: ${r.entries} day${r.entries === 1 ? '' : 's'} of ${g.platform === 'meta' ? 'Meta' : 'Google'} cost now count as spend.` });
    } catch (e) { toast({ title: 'Not linked', description: e.message, variant: 'destructive' }); }
    finally { setLinkingKey(''); }
  };

  if (q.isLoading) return <div className="h-60 animate-pulse rounded-xl bg-gray-100" />;
  if (q.isError) return <p className="text-sm text-red-600">{q.error?.message}</p>;
  const k = d.cards;
  const on = d.platformsOn || { google: { on: d.on, currency: d.currency }, meta: { on: false, currency: '' } };
  const shownPlatforms = platform === 'all' ? ['google', 'meta'] : [platform];
  const off = shownPlatforms.filter((p) => !on[p]?.on);
  const otherCurrency = shownPlatforms.filter((p) => on[p]?.currency && on[p].currency !== 'INR');
  const noData = !d.campaigns.length && !d.notLinked.length;
  const stacked = platform === 'all';
  return (
    <div className="space-y-4">
      {off.length > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {off.map((p) => `${NAME[p]} reporting`).join(' and ')} {off.length === 1 ? 'is' : 'are'} off. The Company Admin switches {off.length === 1 ? 'it' : 'them'} on in Company Settings → Integrations → {off.map((p) => (p === 'meta' ? 'Meta ads reporting' : 'Google Ads reporting')).join(' / ')}.
        </p>
      )}
      {otherCurrency.map((p) => <p key={p} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">The {NAME[p]} account's currency is {on[p].currency}: its figures are in {on[p].currency}, and its cost is not counted as campaign spend.</p>)}
      <div className="flex flex-wrap items-center gap-2">
        <select value={platform} onChange={(e) => { setPlatform(e.target.value); setCampaign(''); }} className="h-8 rounded-md border border-gray-300 bg-white px-2 text-sm" aria-label="Platform">
          <option value="all">Google + Meta</option><option value="google">Google Ads</option><option value="meta">Meta</option>
        </select>
        <select value={campaign} onChange={(e) => setCampaign(e.target.value)} className="h-8 rounded-md border border-gray-300 bg-white px-2 text-sm" aria-label="Campaign">
          <option value="">All linked campaigns</option>
          {filterCampaigns.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>
        <span className="text-xs text-gray-500">{d.period.from} to {d.period.to} · {platform === 'all' ? "the platforms'" : w.whose} figures are before GST</span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Tile icon={Wallet} tone="blue" title="Spend" value={inr0(k.cost)} sub={k.notLinkedSpend ? `+ ${inr0(k.notLinkedSpend)} not linked` : 'before GST'} text={T.spend} />
        <Tile icon={Eye} tone="slate" title="Impressions" value={num(k.impressions)} />
        <Tile icon={MousePointerClick} tone="slate" title="Clicks" value={num(k.clicks)} />
        <Tile icon={Percent} tone="slate" title="CTR" value={k.ctr == null ? '–' : `${k.ctr}%`} text={T.ctr} />
        <Tile icon={IndianRupee} tone="slate" title="CPC" value={inr(k.cpc)} text={T.cpc} />
        <Tile icon={Users} tone="purple" title="Leads" value={num(k.leads)} text={T.leads} />
        <Tile icon={Target} tone="purple" title="Cost per lead" value={inr0(k.cpl)} text={T.cpl} />
        <Tile icon={CheckCircle2} tone="green" title={w.conv} value={num(k.conversions)} text={T.conv} />
        <Tile icon={TrendingUp} tone="green" title="ROAS" value={k.roas == null ? '–' : `${k.roas}×`} sub={k.billed ? `${inr0(k.billed)} billed` : ''} text={T.roas} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartBox title={`${platform === 'all' ? 'Ad' : NAME[platform]} spend per day (₹, before GST)`} empty={noData ? `No ${platform === 'all' ? 'platform' : NAME[platform]} figures for the period.` : ''}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.daily} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#eef0f3" />
              <XAxis dataKey="date" tickFormatter={shortDay} tick={AXIS} axisLine={false} tickLine={false} minTickGap={12} />
              <YAxis tick={AXIS} axisLine={false} tickLine={false} width={52} tickFormatter={axisInr} />
              <Tooltip cursor={{ fill: '#f3f4f6' }} formatter={(v, n) => [inr(v), n === 'spend' ? 'Spend' : NAME[n] || n]} labelFormatter={(l) => l} />
              {stacked ? (
                <>
                  <Bar dataKey="google" stackId="s" fill={PLATFORM_COLOR.google} maxBarSize={18} />
                  <Bar dataKey="meta" stackId="s" fill={PLATFORM_COLOR.meta} radius={[4, 4, 0, 0]} maxBarSize={18} />
                </>
              ) : <Bar dataKey="spend" fill={PLATFORM_COLOR[platform] || PLATFORM_COLOR.google} radius={[4, 4, 0, 0]} maxBarSize={18} />}
            </BarChart>
          </ResponsiveContainer>
        </ChartBox>
        <ChartBox title="ERP leads per day (same days)" empty={noData ? 'No linked campaign yet.' : ''}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.daily} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#eef0f3" />
              <XAxis dataKey="date" tickFormatter={shortDay} tick={AXIS} axisLine={false} tickLine={false} minTickGap={12} />
              <YAxis tick={AXIS} axisLine={false} tickLine={false} width={32} allowDecimals={false} />
              <Tooltip cursor={{ fill: '#f3f4f6' }} formatter={(v) => [num(v), 'Leads']} labelFormatter={(l) => l} />
              <Bar dataKey="leads" fill={LEADS_COLOR} radius={[4, 4, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </ChartBox>
        <ChartBox title="Spend by platform (₹, before GST)" empty={d.platforms.length ? '' : 'No spend on a linked campaign yet.'}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.platforms} layout="vertical" margin={{ top: 4, right: 70, left: 0, bottom: 0 }}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="name" tick={AXIS} axisLine={false} tickLine={false} width={80} />
              <Tooltip cursor={{ fill: '#f3f4f6' }} formatter={(v, n, p) => [`${inr(v)} · ${num(p.payload.leads)} leads · CPL ${inr0(p.payload.cpl)}`, p.payload.name]} />
              <Bar dataKey="cost" radius={[0, 4, 4, 0]} maxBarSize={22} shape={(props) => <rect x={props.x} y={props.y} width={Math.max(props.width, 0)} height={props.height} rx={4} fill={PLATFORM_COLOR[props.payload.platform] || '#6b7280'} />}>
                <LabelList dataKey="cost" position="right" formatter={inr0} style={{ fontSize: 11, fill: '#374151' }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartBox>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <p className="mb-2 font-semibold text-gray-800">Linked campaigns</p>
        {!d.campaigns.length ? <p className="py-4 text-center text-sm text-gray-500">No campaign is linked to {platform === 'all' ? 'Google or Meta' : NAME[platform]} yet. On the Campaigns tab, use a campaign's "Google campaigns" / "Meta campaigns" button, or link from "Not linked" below.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50 text-[11px] uppercase text-gray-500">{['Campaign', 'Platform', w.status, 'Spend', 'Impr.', 'Clicks', 'CTR', 'CPC', 'Leads', 'CPL', w.convShort].map((h, i) => <th key={h} className={`px-2 py-1.5 ${i > 2 ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
              <tbody>{d.campaigns.map((c) => (
                <tr key={c.id} className="border-t border-gray-100 align-top tabular-nums">
                  <td className="px-2 py-1.5 font-medium text-gray-900">{c.name}</td>
                  <td className="px-2">{c.platform}</td>
                  <td className="px-2 text-xs">{c.google.map((g) => <p key={`${g.platform}-${g.extId}`}>{platform === 'all' && g.platform ? <span className="text-gray-400">{NAME[g.platform]} · </span> : null}{g.name}: <span className={RUNNING.includes(g.status) ? 'text-emerald-700' : 'text-amber-700'}>{(g.status || '–').toLowerCase()}</span></p>)}</td>
                  <td className="px-2 text-right">{inr0(c.cost)}</td><td className="px-2 text-right">{num(c.impressions)}</td><td className="px-2 text-right">{num(c.clicks)}</td>
                  <td className="px-2 text-right">{c.ctr == null ? '–' : `${c.ctr}%`}</td><td className="px-2 text-right">{inr(c.cpc)}</td>
                  <td className="px-2 text-right">{num(c.leads)}</td><td className="px-2 text-right">{inr0(c.cpl)}</td><td className="px-2 text-right">{num(c.conversions)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center gap-1.5"><p className="font-semibold text-gray-800">Not linked</p><InfoTip text={T.notLinked} /><span className="ml-auto text-sm tabular-nums text-gray-600">{inr(k.notLinkedSpend)}</span></div>
        {!d.notLinked.length ? <p className="text-sm text-gray-500">Every {platform === 'all' ? 'platform' : NAME[platform]} campaign that spent in the period is linked.</p> : (
          <table className="w-full text-sm"><tbody>{d.notLinked.map((g) => {
            const key = `${g.platform}-${g.extId}`;
            const targets = linkableFor(g.platform);
            return (
              <tr key={`${g.platform}-${g.account}-${g.extId}`} className="border-t border-gray-100">
                <td className="py-1.5 pr-2"><p className="text-gray-900">{g.name}</p><p className="text-[11px] text-gray-500">{g.platformName} · No. {g.extId} · {(g.status || '').toLowerCase()}</p></td>
                <td className="pr-2 text-right tabular-nums">{inr(g.cost)}<p className="text-[11px] text-gray-500">{num(g.clicks)} clicks</p></td>
                <td className="whitespace-nowrap text-right">{canEdit && (targets.length ? (
                  <>
                    <select value={pick[key] || ''} onChange={(e) => setPick({ ...pick, [key]: e.target.value })} className="h-8 max-w-[14rem] rounded-md border border-gray-300 bg-white px-2 text-sm" aria-label="Link to">
                      <option value="">Link to…</option>{targets.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                    </select>
                    <Button size="sm" className="ml-1" disabled={!pick[key] || !!linkingKey} onClick={() => linkIt(g)}>{linkingKey === key ? 'Linking…' : 'Link'}</Button>
                  </>
                ) : <span className="text-xs text-gray-400">No {g.platform === 'meta' ? 'Meta' : 'Google Ads / YouTube'} campaign of ours to link to</span>)}</td>
              </tr>
            );
          })}</tbody></table>
        )}
      </div>

      <Reconciliation month={month} setMonth={setMonth} />
    </div>
  );
}
