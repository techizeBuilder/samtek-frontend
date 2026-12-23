// Feature 66 slice 2 (16 Dec 2026): link Google Ads campaigns to one of our campaigns (Campaigns → a Google Ads / YouTube
// campaign's "Google campaigns" button). Feature 67 slice 2 (19 Dec 2026): Meta too (platform="meta": our Meta campaigns'
// "Meta campaigns" button). Server: /api/campaigns/:id/ad-campaigns?platform=, /ad-links.
// Linking counts the platform's cost for EVERY day the ERP holds, as locked "Ads Cost" entries; unlinking deletes them;
// "Move here" takes one from another campaign with its spend. server/docs/client-features-2026-12/66-google-ads-slice2-plan.md,
// 67-meta-ads-slice2-plan.md
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { InfoTip } from '@/components/dashboard/DashboardKit';

// F15 (23 Dec 2026): whole rupees stay whole; an amount with paise always shows 2 decimals (₹13,162.50, not ₹13,162.5)
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(Math.round(Number(n || 0) * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 })}`;
const TONE = { ENABLED: 'bg-emerald-50 text-emerald-700', ACTIVE: 'bg-emerald-50 text-emerald-700', PAUSED: 'bg-amber-50 text-amber-700', REMOVED: 'bg-gray-100 text-gray-500', DELETED: 'bg-gray-100 text-gray-500', ARCHIVED: 'bg-gray-100 text-gray-500' };
// The words per platform. Google's are feature 66's, word for word.
const W = {
  google: {
    name: 'Google', label: 'Google Ads', linkable: 'a Google Ads or YouTube campaign', setup: 'adds the account number in Company Settings → Integrations → Google Ads reporting', pull: '6:30',
    tip: [
      "Linking makes Google's daily cost this campaign's spend, for every day the ERP holds (up to 25 months), as locked \"Ads Cost\" entries, before GST. Each morning's pull keeps them in step with Google. Hand \"Ads Cost\" on those days is then refused; ones typed before show on the Ads tab's reconciliation as possible double entries. Unlinking deletes the entries.",
      "Link karne se Google ka roz ka kharcha is campaign ka spend ban jaata hai, ERP ke paas jitne din hain un sab ke liye (25 mahine tak), locked \"Ads Cost\" entries ke roop mein, GST se pehle. Roz subah ka pull inhe Google ke saath milata rehta hai. Un dino par haath se \"Ads Cost\" phir nahi daala ja sakta; pehle se daale gaye Ads tab ke reconciliation mein possible double entry dikhte hain. Unlink karne par entries hat jaati hain.",
    ],
  },
  meta: {
    name: 'Meta', label: 'Meta', linkable: 'a Meta campaign', setup: 'adds the ad account id and the System User token in Company Settings → Integrations → Meta ads reporting', pull: '6:40',
    tip: [
      "Linking makes Meta's daily cost this campaign's spend, for every day the ERP holds (up to 25 months), as locked \"Ads Cost\" entries, before GST. Each morning's pull keeps them in step with Meta. Hand \"Ads Cost\" on those days is then refused; ones typed before show on the Ads tab's reconciliation as possible double entries. Unlinking deletes the entries.",
      "Link karne se Meta ka roz ka kharcha is campaign ka spend ban jaata hai, ERP ke paas jitne din hain un sab ke liye (25 mahine tak), locked \"Ads Cost\" entries ke roop mein, GST se pehle. Roz subah ka pull inhe Meta ke saath milata rehta hai. Un dino par haath se \"Ads Cost\" phir nahi daala ja sakta; pehle se daale gaye Ads tab ke reconciliation mein possible double entry dikhte hain. Unlink karne par entries hat jaati hain.",
    ],
  },
};

export default function GoogleLinkDialog({ campaign, onClose, canEdit, platform = 'google' }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const w = W[platform] || W.google;
  const [busy, setBusy] = useState('');
  const q = useQuery({ queryKey: ['campaigns', platform, campaign?._id], queryFn: () => apiRequest('GET', `/api/campaigns/${campaign._id}/ad-campaigns?platform=${platform}`), enabled: !!campaign });
  const d = q.data;
  const done = () => { qc.invalidateQueries({ queryKey: ['campaigns'] }); qc.invalidateQueries({ queryKey: ['mkt-expenses'] }); qc.invalidateQueries({ queryKey: ['mkt-expense-summary'] }); };
  const link = async (g, move = false) => {
    if (move && !window.confirm(`Move ${g.name} from ${g.linkedToName} to this campaign? Its spend moves with it.`)) return;
    setBusy(g.extId);
    try {
      const r = await apiRequest('POST', `/api/campaigns/${campaign._id}/ad-links`, { platform, extIds: [g.extId], move });
      done();
      toast({ title: move ? 'Moved here' : 'Linked', description: `${g.name}: ${r.entries} day${r.entries === 1 ? '' : 's'} of ${w.name} cost now count as this campaign's spend.` });
    } catch (e) { toast({ title: 'Not linked', description: e.message, variant: 'destructive' }); } finally { setBusy(''); }
  };
  const unlink = async (g) => {
    if (!window.confirm(`Unlink ${g.name}? Its ${w.name} cost stops counting as this campaign's spend (all days), and goes back to "Not linked".`)) return;
    setBusy(g.extId);
    try {
      const r = await apiRequest('DELETE', `/api/campaigns/${campaign._id}/ad-links/${platform}/${g.extId}`);
      done();
      toast({ title: 'Unlinked', description: `${r.removed} spend entr${r.removed === 1 ? 'y' : 'ies'} removed.` });
    } catch (e) { toast({ title: 'Not unlinked', description: e.message, variant: 'destructive' }); } finally { setBusy(''); }
  };
  const Row = ({ g }) => (
    <tr className="border-t border-gray-100 align-top">
      <td className="py-1.5 pr-2">
        <p className="font-medium text-gray-900">{g.name || g.extId}{g.suggested && <span className="ml-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-[11px] text-blue-700">suggested</span>}</p>
        <p className="text-[11px] text-gray-500">No. {g.extId}{g.channelType ? ` · ${g.channelType.replace(/_/g, ' ').toLowerCase()}` : ''}{g.account !== d?.account ? ` · account ${g.account}` : ''}</p>
      </td>
      <td className="pr-2"><span className={`rounded px-1.5 py-0.5 text-[11px] ${TONE[g.status] || 'bg-gray-100 text-gray-600'}`}>{(g.status || '–').toLowerCase()}</span></td>
      <td className="pr-2 text-right tabular-nums">{inr(g.cost30)}</td>
      <td className="whitespace-nowrap text-right">
        {g.here ? (
          <>{<span className="mr-2 text-xs text-emerald-700">Linked here</span>}{canEdit && <Button size="sm" variant="ghost" className="text-red-600" disabled={!!busy} onClick={() => unlink(g)}>Unlink</Button>}</>
        ) : g.linkedTo ? (
          <>{<span className="mr-2 text-xs text-gray-500">Linked to {g.linkedToName}</span>}{canEdit && <Button size="sm" variant="outline" disabled={!!busy} onClick={() => link(g, true)}>Move here</Button>}</>
        ) : canEdit && <Button size="sm" disabled={!!busy} onClick={() => link(g)}>{busy === g.extId ? 'Linking…' : 'Link'}</Button>}
      </td>
    </tr>
  );
  return (
    <Dialog open={!!campaign} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogTitle className="flex items-center gap-1.5">{w.name} campaigns <InfoTip text={w.tip} /></DialogTitle>
        <p className="truncate text-xs text-gray-500">{campaign?.name}. {w.name}'s figures are before GST.</p>
        {q.isLoading ? <p className="text-sm text-gray-400">Loading…</p> : q.isError ? <p className="text-sm text-red-600">{q.error?.message}</p> : !d?.campaign?.linkable ? (
          <p className="text-sm text-gray-600">Only {w.linkable} can be linked to {w.name}.</p>
        ) : !d.account ? (
          <p className="text-sm text-gray-600">{w.label} reporting isn't set up: the Company Admin {w.setup}.</p>
        ) : (
          <div className="max-h-[60vh] space-y-3 overflow-auto">
            <p className="text-xs text-gray-500">Account {d.accountName ? `${d.accountName} (${d.account})` : d.account}{d.on ? '' : ' · reporting is switched off'}{d.currency && d.currency !== 'INR' ? ` · currency ${d.currency}: its cost is not counted as spend` : ''}</p>
            {!d.campaigns.length ? <p className="text-sm text-gray-500">No {w.name} campaign read yet. The pull runs at {w.pull} each morning (or "Pull now" on the Company Admin's card).</p> : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-[11px] uppercase text-gray-500"><th className="py-1">{w.name} campaign</th><th>Status</th><th className="text-right">Last 30 days</th><th /></tr></thead>
                <tbody>{d.campaigns.map((g) => <Row key={g.extId} g={g} />)}</tbody>
              </table>
            )}
            {d.otherAccount?.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-semibold text-gray-600">Other account (linked before the {platform === 'meta' ? 'ad account id' : 'account number'} changed; its entries stay as spend)</p>
                <table className="w-full text-sm"><tbody>{d.otherAccount.map((g) => <Row key={`${g.account}-${g.extId}`} g={g} />)}</tbody></table>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
