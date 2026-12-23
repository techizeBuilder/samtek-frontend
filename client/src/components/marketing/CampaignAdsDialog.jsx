// Feature 66 slice 2 (16 Dec 2026): a campaign's Google Ads day by day (the last 30 days to yesterday), with its ad groups
// and ads (status, approval). Server: GET /api/campaigns/:id/ads. Google's figures are before GST; leads are the ERP's.
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { InfoTip } from '@/components/dashboard/DashboardKit';

// F15 (23 Dec 2026): whole rupees stay whole; an amount with paise always shows 2 decimals (₹34.50, not ₹34.5)
const inr = (n) => (n == null ? '–' : `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(Math.round(Number(n) * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 })}`);
const num = (n) => Number(n || 0).toLocaleString('en-IN');
const pctT = (n) => (n == null ? '–' : `${n}%`);
const APPROVAL = { APPROVED: ['Approved', 'bg-emerald-50 text-emerald-700'], APPROVED_LIMITED: ['Limited', 'bg-amber-50 text-amber-700'], DISAPPROVED: ['Disapproved', 'bg-red-50 text-red-700'], AREA_OF_INTEREST_ONLY: ['Limited (area)', 'bg-amber-50 text-amber-700'], WITH_ISSUES: ['With issues', 'bg-amber-50 text-amber-700'] }; // WITH_ISSUES: Meta (feature 67)
// Feature 67 slice 2 (19 Dec 2026): the words follow the linked platforms (Google / Meta / both).
const META_TIP = [
  "Meta's figures per day, before GST: cost, impressions, clicks, CTR (clicks ÷ impressions), CPC (cost ÷ clicks), and Meta's own lead count. Leads are the ERP's leads linked to this campaign, created that day. Meta's leads and ours are counted differently; a big gap can mean lost leads or broken tracking.",
  "Meta ke roz ke figure, GST se pehle: cost, impressions, clicks, CTR (clicks ÷ impressions), CPC (cost ÷ clicks), aur Meta ki apni lead count. Leads ERP ki woh leads hain jo is campaign se judi hain aur us din bani. Meta ki leads aur hamari leads alag tarah gini jaati hain; bada fark matlab leads chhoot rahi hain ya tracking toot gayi hai.",
];
const TIP = [
  "Google's figures per day, before GST: cost, impressions, clicks, CTR (clicks ÷ impressions), CPC (cost ÷ clicks), and Google's own conversion count. Leads are the ERP's leads linked to this campaign, created that day. Google's conversions and our leads are counted differently; a big gap can mean lost leads or broken tracking. Performance Max shows only at the campaign level.",
  "Google ke roz ke figure, GST se pehle: cost, impressions, clicks, CTR (clicks ÷ impressions), CPC (cost ÷ clicks), aur Google ka apna conversion count. Leads ERP ki woh leads hain jo is campaign se judi hain aur us din bani. Google ke conversions aur hamari leads alag tarah gine jaate hain; bada fark matlab leads chhoot rahi hain ya tracking toot gayi hai. Performance Max sirf campaign level par dikhta hai.",
];

export default function CampaignAdsDialog({ campaign, onClose }) {
  const [tab, setTab] = useState('days');
  const q = useQuery({ queryKey: ['campaigns', 'ads-daily', campaign?._id], queryFn: () => apiRequest('GET', `/api/campaigns/${campaign._id}/ads?days=30`), enabled: !!campaign });
  const d = q.data;
  const plats = [...new Set((d?.googleCampaigns || []).map((g) => g.platform || 'google'))];
  const only = plats.length > 1 ? 'both' : plats[0] || 'google';
  const L = only === 'meta' ? { title: 'Meta, day by day', conv: 'Meta leads', groups: 'Ad sets', group: 'Ad set', tip: META_TIP }
    : only === 'both' ? { title: 'Ads, day by day', conv: 'Conv.', groups: 'Ad groups / sets', group: 'Ad group / set', tip: TIP }
    : { title: 'Google Ads, day by day', conv: 'Google conv.', groups: 'Ad groups', group: 'Ad group', tip: TIP };
  const th = 'px-2 py-1 text-right';
  const Tab = ({ k, children }) => <button type="button" onClick={() => setTab(k)} className={`rounded-md px-2.5 py-1 text-sm ${tab === k ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>{children}</button>;
  return (
    <Dialog open={!!campaign} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogTitle className="flex items-center gap-1.5">{L.title} <InfoTip text={L.tip} /></DialogTitle>
        <p className="truncate text-xs text-gray-500">{campaign?.name}{d ? ` · ${d.from} to ${d.to} · ${d.googleCampaigns.map((g) => g.name).join(', ')}` : ''}</p>
        {/* Walkthrough 21 Dec: the window is always on the page; closed, it has no data and its query isn't "loading"
            (React Query 5), so the figures were read from nothing and the whole Campaigns page crashed. Draw them only with data. */}
        {q.isError ? <p className="text-sm text-red-600">{q.error?.message}</p> : !d ? <p className="text-sm text-gray-400">Loading…</p> : (
          <>
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-6">
              {[['Cost (before GST)', inr(d.totals.cost)], ['Impressions', num(d.totals.impressions)], ['Clicks', num(d.totals.clicks)], ['CTR', pctT(d.totals.ctr)], [L.conv, num(d.totals.conversions)], ['ERP leads', `${num(d.totals.leads)}${d.totals.cpl != null ? ` · ${inr(d.totals.cpl)} each` : ''}`]].map(([l, v]) => (
                <div key={l} className="rounded-lg border border-gray-200 p-2"><p className="text-[11px] text-gray-500">{l}</p><p className="font-semibold tabular-nums text-gray-900">{v}</p></div>
              ))}
            </div>
            <div className="flex gap-1"><Tab k="days">Days</Tab><Tab k="groups">{L.groups} ({d.adGroups.length})</Tab><Tab k="ads">Ads ({d.ads.length})</Tab></div>
            <div className="max-h-[50vh] overflow-auto">
              {tab === 'days' && (
                <table className="w-full text-sm">
                  <thead><tr className="bg-gray-50 text-[11px] uppercase text-gray-500"><th className="px-2 py-1 text-left">Day</th><th className={th}>Cost</th><th className={th}>Impr.</th><th className={th}>Clicks</th><th className={th}>CTR</th><th className={th}>CPC</th><th className={th}>{L.conv}</th><th className={th}>ERP leads</th></tr></thead>
                  <tbody>{d.days.map((r) => (
                    <tr key={r.date} className={`border-t border-gray-100 tabular-nums ${r.cost || r.leads ? '' : 'text-gray-400'}`}>
                      <td className="px-2 py-1">{r.date}</td><td className="px-2 text-right">{inr(r.cost)}</td><td className="px-2 text-right">{num(r.impressions)}</td><td className="px-2 text-right">{num(r.clicks)}</td>
                      <td className="px-2 text-right">{pctT(r.ctr)}</td><td className="px-2 text-right">{inr(r.cpc)}</td><td className="px-2 text-right">{num(r.conversions)}</td><td className="px-2 text-right">{num(r.leads)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
              {tab !== 'days' && ((tab === 'groups' ? d.adGroups : d.ads).length === 0 ? (
                <p className="py-4 text-center text-sm text-gray-500">None read.{only !== 'meta' ? ' Performance Max campaigns have no ad groups or ads here: their figures are the campaign\'s.' : ''}</p>
              ) : (
                <table className="w-full text-sm">
                  <thead><tr className="bg-gray-50 text-[11px] uppercase text-gray-500"><th className="px-2 py-1 text-left">{tab === 'groups' ? L.group : 'Ad'}</th><th className="px-2 text-left">Status</th><th className={th}>Cost</th><th className={th}>Clicks</th><th className={th}>CTR</th><th className={th}>Conv.</th></tr></thead>
                  <tbody>{(tab === 'groups' ? d.adGroups : d.ads).map((r) => {
                    const ap = APPROVAL[r.approval];
                    return (
                      <tr key={r.extId} className="border-t border-gray-100 align-top tabular-nums">
                        <td className="px-2 py-1"><p className="text-gray-900">{r.name || (tab === 'ads' ? `${(r.adType || 'Ad').replace(/_/g, ' ').toLowerCase()} ${r.extId.split('~')[1] || ''}` : r.extId)}</p><p className="text-[11px] text-gray-500">{tab === 'ads' ? `${r.adGroup} · ` : ''}{r.campaign}</p></td>
                        <td className="px-2"><span className="text-xs text-gray-600">{(r.status || '').toLowerCase()}</span>{ap && <span className={`ml-1 rounded px-1.5 py-0.5 text-[11px] ${ap[1]}`}>{ap[0]}</span>}</td>
                        <td className="px-2 text-right">{inr(r.cost)}</td><td className="px-2 text-right">{num(r.clicks)}</td><td className="px-2 text-right">{pctT(r.ctr)}</td><td className="px-2 text-right">{num(r.conversions)}</td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              ))}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
