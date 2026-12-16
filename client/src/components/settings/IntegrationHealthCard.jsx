// Feature 50 (12 Dec 2026): the Integration health card, top of Company Settings → Integrations (the Company Admin).
// One row per lead connection: working / not working / quiet / off, last success, last failure and its error,
// leads today, last lead. docs/client-features-2026-12/50-no-silent-failure-logic.md (part 4).
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, RefreshCw } from 'lucide-react';
import { adminSettingsApi } from '@/api/adminSettingsApi';
import { InfoTip } from '@/components/dashboard/DashboardKit';
import { FailedLeadsDialog } from '@/components/leads/FailedLeads'; // part (b)

const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }) : '–');
const CHIP = {
  ok: ['Working', 'bg-emerald-50 text-emerald-700 border-emerald-200'],
  failing: ['Not working', 'bg-red-50 text-red-700 border-red-200'],
  failed: ['Failed once', 'bg-amber-50 text-amber-800 border-amber-200'], // below the "Not working" limit (15 Dec)
  quiet: ['Quiet', 'bg-amber-50 text-amber-800 border-amber-200'],
  nodata: ['No calls yet', 'bg-slate-50 text-slate-600 border-slate-200'],
  off: ['Off', 'bg-slate-50 text-slate-400 border-slate-200'],
};
const EXPLAIN = [
  "Every pull and every webhook call of IndiaMART, the website form, Google Ads and Facebook is recorded (kept 90 days). " +
  "Not working: it failed several times in a row (the number is on the lead rules card, default 2); the Company Admin, Sales Head and Marketing Head get a bell, at most once a day, and another when it works again. " +
  "Failed once: the last call failed, but not yet enough times in a row for the bell; the error is shown. It turns back to Working at the next success. " +
  "Quiet: a connection that usually brings leads (at least 5 in the last 30 days) has brought none for 48 hours. A broken form or a lead form without our webhook shows up this way. " +
  "No calls yet: switched on, but nothing has come in since this card started.",
  "IndiaMART, website form, Google Ads aur Facebook ki har pull aur har webhook call record hoti hai (90 din tak). " +
  "Not working: lagatar kai baar fail hua (ginti lead rules card par, default 2); Company Admin, Sales Head aur Marketing Head ko bell, din mein ek baar se zyada nahi, aur theek hone par ek aur bell. " +
  "Failed once: aakhri call fail hui, par bell ke liye abhi utni baar lagatar nahi; error dikhta hai. Agli baar chalne par wapas Working. " +
  "Quiet: jo connection aam taur par leads laata hai (pichhle 30 din mein kam se kam 5) usse 48 ghante se koi lead nahi aayi. Toota form ya bina webhook ka Google lead form isi tarah pakda jaata hai. " +
  "No calls yet: on hai, par yeh card shuru hone ke baad abhi tak kuch nahi aaya.",
];

export default function IntegrationHealthCard() {
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['integration-health'], queryFn: () => adminSettingsApi.getIntegrationHealth(), refetchOnMount: 'always', refetchInterval: 5 * 60 * 1000,
  });
  const rows = data?.connections || [];
  const [failedOpen, setFailedOpen] = useState(false);
  const failed = data?.failedOpen || 0;
  const bad = rows.filter((r) => r.status === 'failing' || r.status === 'quiet').length;
  return (
    <div className={`rounded-xl border bg-white p-4 ${bad ? 'border-red-200' : 'border-slate-200'}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-slate-600" />
          <h3 className="text-sm font-semibold text-slate-800">Integration health</h3>
          <InfoTip text={EXPLAIN} />
          {bad > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">{bad} need attention</span>}
        </div>
        <div className="flex items-center gap-3">
        <button type="button" onClick={() => setFailedOpen(true)} className={`text-xs font-semibold ${failed ? 'text-red-700 hover:text-red-900' : 'text-slate-500 hover:text-slate-800'}`}>
          Failed leads ({failed})
        </button>
        <button type="button" onClick={() => refetch()} className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
        </button>
        </div>
      </div>
      <FailedLeadsDialog open={failedOpen} onOpenChange={setFailedOpen} />
      {isLoading ? <p className="text-xs text-slate-400">Loading…</p> : error ? <p className="text-xs text-red-600">{error.message}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-xs">
            <thead><tr className="border-b text-left text-[11px] uppercase tracking-wide text-slate-400">
              <th className="py-1.5 pr-3 font-semibold">Connection</th><th className="py-1.5 pr-3 font-semibold">Status</th>
              <th className="py-1.5 pr-3 font-semibold">Last success</th><th className="py-1.5 pr-3 font-semibold">Last failure</th>
              <th className="py-1.5 pr-3 text-right font-semibold">Leads today</th><th className="py-1.5 font-semibold">Last lead</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => {
                const [chip, cls] = CHIP[r.status] || CHIP.nodata;
                const label = r.status === 'failed' && r.failStreak > 1 ? `Failed ${r.failStreak} times` : chip;
                return (
                  <tr key={`${r.channel}|${r.account}`} className="border-b last:border-0 align-top">
                    <td className="py-2 pr-3 font-medium text-slate-800">{r.label}</td>
                    <td className="py-2 pr-3">
                      <span className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{label}</span>
                      {r.since && (r.status === 'failing' || r.status === 'quiet') && <div className="mt-0.5 text-[11px] text-slate-500">since {when(r.since)}</div>}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap text-slate-600">{when(r.lastOkAt)}</td>
                    <td className="py-2 pr-3 text-slate-600">
                      <div className="whitespace-nowrap">{when(r.lastFailAt)}</div>
                      {r.lastError && (r.status === 'failing' || r.status === 'failed') && <div className="mt-0.5 max-w-[260px] text-[11px] text-red-600">{r.lastError}</div>}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-800">{r.enabled && r.kind !== 'report' ? r.leadsToday : '–'}</td>
                    <td className="py-2 whitespace-nowrap text-slate-600">{r.kind === 'report' ? '–' : when(r.lastLeadAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
