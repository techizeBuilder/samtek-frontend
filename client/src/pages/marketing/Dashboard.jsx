// Feature 59 (14 Dec 2026): the Marketing Dashboard and "My work" (the old page counted the files of an empty library).
// Server: GET /api/marketing/dashboard (services/marketing/dashboard.js) sends only the parts this person may see, so a
// part that isn't in the answer isn't shown. No Billed, Collected or ROAS here until the client decides.
// Design: server/docs/client-features-2026-12/59-marketing-dashboard-logic.md
import React from 'react';
import { Link } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useAuth } from '@/hooks/useAuth';
import { InfoTip, Tile } from '@/components/dashboard/DashboardKit';
import { Users, BadgeCheck, Flame, Wallet, Target, Trophy, RefreshCw, AlertTriangle, CheckCircle2 } from 'lucide-react';

const inr = (n) => (n == null ? '–' : `₹${Math.round(n).toLocaleString('en-IN')}`);
const num = (n) => (n || 0).toLocaleString('en-IN');
const pctText = (v) => (v == null ? '–' : `${v}%`);
const day = (d) => new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' });
const LINKS = { campaigns: '/marketing/campaigns', funnel: '/marketing/funnel', tasks: '/marketing/task-management', approval: '/marketing/library?tab=approval', happy: '/marketing/library?tab=happy', agencies: '/marketing/agencies' }; // + feature 60 slice 4, feature 62
// The Company Admin's Library is their own page (feature 60 slice 2).
const hrefOf = (k, role) => (role !== 'Company Admin' ? LINKS[k] : k === 'agencies' ? '/hrms/CompanyAdmin/agencies' : ['approval', 'happy'].includes(k) ? `/hrms/CompanyAdmin/library?tab=${k}` : LINKS[k]);
const TONE = { red: 'text-red-600', amber: 'text-amber-600', slate: 'text-gray-500' };

const T = {
  leads: ["New leads this month, and how many of them are qualified by now. ▲ ▼ against the same days of last month.", "Is mahine ki nayi leads, aur unme se ab tak kitni qualified. ▲ ▼ pichhle mahine ke utne hi dinon se."],
  quality: ["Qualified ÷ valid leads, as on the Sales Funnel: leads lost as junk, duplicate or wrong number are left out.", "Qualified ÷ valid leads, Sales Funnel jaisa hi: junk, duplicate ya galat number wali leads bahar."],
  hot: ["Leads whose first label from Sales was Hot (or Star Lead) ÷ all leads. If few leads were labelled, the % says little.", "Jin leads ko Sales ne pehla label Hot (ya Star Lead) diya ÷ saari leads. Kam leads par label ho to % ka matlab kam hai."],
  spend: ["Campaign spend dated this month. Under it, the spend of the campaigns that have a budget against those budgets (each campaign's approved monthly budget, for the months it ran); a campaign with no budget is left out of that line. A month's fee counts whole, so early in the month it looks high.", "Is mahine ka campaign spend. Neeche: jin campaigns ka budget hai unka spend, unke budget ke saamne (har campaign ka approved monthly budget, jitne mahine woh chala); bina budget wala campaign us line mein nahi. Mahine ki fees poori gini jaati hai, isliye shuruaat mein zyada dikhta hai."],
  cpl: ["Campaign spend ÷ all the month's leads.", "Campaign spend ÷ mahine ki saari leads."],
  qcpl: ["Campaign spend ÷ the month's qualified leads.", "Campaign spend ÷ mahine ki qualified leads."],
  attention: ["Only what needs somebody now. Cost-per-lead jumps and low lead quality are last month's, as the bells told.", "Sirf woh jo abhi dekhna zaroori hai. Cost per lead ka uchhaal aur low lead quality pichhle mahine ke hain, jaise bell ne bataya."],
  sources: ["This month's leads by source, the biggest first. Lead quality as on the Sales Funnel.", "Is mahine ki leads source ke hisaab se, sabse badi pehle. Lead quality Sales Funnel jaisi."],
  machines: ["Service tickets of the last 90 days, by machine type: think twice before promoting a machine with many complaints.", "Pichhle 90 din ke service tickets, machine ke hisaab se: zyada complaint wali machine ko promote karne se pehle sochein."],
  tasks: ["My open tasks that are overdue, due today, or due in the next 7 days. Daily duties are in My Task.", "Mere khule task jo overdue hain, aaj ke hain, ya agle 7 din mein. Roz ki duties My Task mein."],
  campaigns: ["The campaigns I own (or made, when no owner was set), with this month's leads and spend.", "Mere campaigns (ya jo maine banaye, jab owner set nahi), is mahine ki leads aur spend ke saath."],
  // Feature 66 slice 3 (19 Dec 2026)
  meta: ["The last day this morning's Meta pull brought: Meta's cost (before GST), clicks and impressions of the ad account, Meta's own lead count, and the ERP leads that day on the campaigns linked to Meta.", "Aaj subah ke Meta pull ka aakhri din: ad account ka Meta cost (GST se pehle), clicks aur impressions, Meta ki apni lead count, aur us din Meta se jude campaigns ki ERP leads."], // feature 67 slice 2
  google: ["The last day this morning's Google Ads pull brought: Google's cost (before GST), clicks and impressions of the account, and the ERP leads that day on the campaigns linked to Google.", "Aaj subah ke Google Ads pull ka aakhri din: account ka Google cost (GST se pehle), clicks aur impressions, aur us din Google se jude campaigns ki ERP leads."],
};

const Card = ({ title, tip, href, linkText, children }) => (
  <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
    <div className="mb-2 flex items-center gap-1.5"><p className="font-semibold text-gray-800">{title}</p><InfoTip text={tip} />
      {href && <Link href={href} className="ml-auto text-xs text-blue-600 hover:underline">{linkText}</Link>}
    </div>
    {children}
  </div>
);
const None = ({ children }) => <p className="text-sm text-gray-400">{children}</p>;

function Attention({ rows, can }) {
  const { user } = useAuth();
  return (
    <Card title="Needs attention" tip={T.attention}>
      {!rows.length ? <p className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" />Nothing needs attention.</p> : (
        <ul className="divide-y divide-gray-50 text-sm">
          {rows.map((r, i) => {
            const body = <><AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${TONE[r.tone] || TONE.slate}`} /><span className="min-w-0 text-gray-700">{r.text}{r.since ? <span className="text-gray-400"> Since {day(r.since)}.</span> : null}</span></>;
            return <li key={i} className="py-1.5">{r.link && can[r.link] ? <Link href={hrefOf(r.link, user?.role)} className="flex items-start gap-2 hover:underline">{body}</Link> : <span className="flex items-start gap-2">{body}</span>}</li>;
          })}
        </ul>
      )}
    </Card>
  );
}

function MyWork({ mine, can }) {
  const t = mine.tasks, shown = t.rows.length, all = t.overdue + t.today + t.week;
  const when = { overdue: ['Overdue', 'bg-red-50 text-red-700'], today: ['Today', 'bg-amber-50 text-amber-700'], week: ['', ''] };
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-gray-900">My work</h2>
      {/* Feature 60 slice 4: my library files sent back, and my drafts not sent. */}
      {(mine.files?.sentBack > 0 || mine.files?.drafts > 0) && (
        <Link href={LINKS.approval} className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 hover:underline">
          <AlertTriangle className="h-4 w-4" />
          {[mine.files.sentBack > 0 && `${mine.files.sentBack} of your files ${mine.files.sentBack === 1 ? 'was' : 'were'} sent back`, mine.files.drafts > 0 && `${mine.files.drafts} draft${mine.files.drafts === 1 ? '' : 's'} not sent for approval`].filter(Boolean).join(' · ')}
        </Link>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="My tasks" tip={T.tasks} href="/marketing/my-task" linkText="Open My Task">
          <p className="mb-2 text-xs text-gray-500"><b className={t.overdue ? 'text-red-600' : ''}>{t.overdue}</b> overdue · <b>{t.today}</b> due today · <b>{t.week}</b> in the next 7 days</p>
          {!shown ? <None>Nothing due in the next 7 days.</None> : (
            <ul className="divide-y divide-gray-50 text-sm">
              {t.rows.map((x) => (
                <li key={x.id}><Link href={`/marketing/my-task?task=${x.id}`} className="flex items-baseline gap-2 py-1.5 hover:underline">
                  <span className="min-w-0 truncate text-gray-800">{x.title}</span>
                  {x.blocked && <span className="shrink-0 rounded bg-gray-100 px-1.5 text-[11px] text-gray-600">Blocked</span>}
                  <span className="ml-auto shrink-0 text-xs text-gray-500">{when[x.when][0] && <span className={`mr-1.5 rounded px-1.5 py-0.5 ${when[x.when][1]}`}>{when[x.when][0]}</span>}{day(x.dueAt)}</span>
                </Link></li>
              ))}
            </ul>
          )}
          {all > shown && <p className="mt-2 text-xs text-gray-500">The first {shown} of {all}.</p>}
        </Card>
        <Card title="My campaigns" tip={T.campaigns} href={can.campaigns ? LINKS.campaigns : undefined} linkText="Open Campaigns">
          {!mine.campaigns.length ? <None>You don't own a campaign.</None> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-[11px] uppercase text-gray-500"><th className="py-1 text-left">Campaign</th><th className="px-2 text-right">Leads</th><th className="text-right">Spend / budget</th></tr></thead>
              <tbody>{mine.campaigns.map((c) => (
                <tr key={c.id} className="border-t border-gray-100"><td className="py-1.5">{c.name} <span className="text-xs text-gray-400">{c.status}</span></td><td className="px-2 text-right tabular-nums">{num(c.leads)}</td><td className="whitespace-nowrap text-right tabular-nums">{inr(c.spend)} / {c.budget ? inr(c.budget) : 'no budget'}</td></tr>
              ))}</tbody>
            </table></div>
          )}
        </Card>
      </div>
    </section>
  );
}

export default function MarketingDashboard() {
  const { user } = useAuth();
  const { data: d, isLoading, isFetching, error, refetch } = useQuery({ queryKey: ['marketing-dashboard'], queryFn: () => apiRequest('GET', '/api/marketing/dashboard'), refetchOnMount: 'always', staleTime: 60 * 1000 });
  const s = d?.spend;
  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{user?.role === 'Marketing Employee' && !d?.leads && !s ? 'My dashboard' : 'Marketing Dashboard'}</h1>
          {d && <p className="text-sm text-gray-500">{day(d.period.start)} – {day(d.period.end)}, against the same days of last month</p>}
        </div>
        <button type="button" onClick={() => refetch()} disabled={isFetching} className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"><RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />Refresh</button>
      </div>
      {error && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error.message}</p>}
      {isLoading && <div className="h-64 animate-pulse rounded-xl bg-gray-100" />}
      {d && (
        <>
          {(d.leads || s) && (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-gray-900">This month</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {d.leads && <Tile icon={Users} tone="blue" title="Leads" value={num(d.leads.cur)} change={d.leads.change} sub={`${num(d.leads.qualified)} qualified`} text={T.leads} />}
                {d.quality && <Tile icon={BadgeCheck} tone="purple" title="Lead quality" value={pctText(d.quality.cur)} change={d.quality.change} points sub={d.quality.validLeads ? `${num(d.quality.validQualified)} of ${num(d.quality.validLeads)} valid leads` : undefined} text={T.quality} />}
                {d.hot && <Tile icon={Flame} tone="red" title="Hot" value={pctText(d.hot.cur)} change={d.hot.change} points sub={`${num(d.hot.hot)} hot · ${num(d.hot.labelled)} of ${num(d.leads.cur)} labelled`} text={T.hot} />}
                {s && <Tile icon={Wallet} tone="blue" title="Spend" value={inr(s.cur)} change={s.change} good="none" sub={`${s.budget ? `${inr(s.budgetedSpend)} of ${inr(s.budget)} budget (${pctText(s.used)})` : 'no budget set'}${s.other ? ` · + ${inr(s.other)} other marketing cost` : ''}`} text={T.spend} />}
                {d.cpl && <Tile icon={Target} tone="slate" title="Cost per lead" value={inr(d.cpl.cur)} change={d.cpl.cur == null ? undefined : d.cpl.change} good="down" text={T.cpl} />}
                {d.qualifiedCpl && <Tile icon={Trophy} tone="slate" title="Cost per qualified lead" value={inr(d.qualifiedCpl.cur)} change={d.qualifiedCpl.cur == null ? undefined : d.qualifiedCpl.change} good="down" text={T.qcpl} />}
              </div>
            </section>
          )}
          {/* Feature 66 slice 3: yesterday on Google Ads (the Campaigns people, when reporting is on). */}
          {d.googleYesterday && (() => {
            const g = d.googleYesterday;
            const money = g.currency && g.currency !== 'INR' ? `${g.currency} ${(g.cost || 0).toLocaleString('en-IN')}` : inr(g.cost);
            return (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-2.5 text-sm text-gray-800">
                <span className="font-semibold">Yesterday ({day(`${g.day}T12:00:00+05:30`)}) on Google Ads:</span>
                <span className="tabular-nums">{money} · {num(g.clicks)} clicks · {num(g.impressions)} impressions · {num(g.leads)} lead{g.leads === 1 ? '' : 's'}</span>
                <InfoTip text={T.google} />
                <Link href={`${LINKS.campaigns}?tab=ads`} className="ml-auto text-xs text-blue-600 hover:underline">Open Ads</Link>
              </div>
            );
          })()}
          {/* Feature 67 slice 2: yesterday on Meta (the same rule as Google's line). */}
          {d.metaYesterday && (() => {
            const g = d.metaYesterday;
            const money = g.currency && g.currency !== 'INR' ? `${g.currency} ${(g.cost || 0).toLocaleString('en-IN')}` : inr(g.cost);
            return (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-orange-100 bg-orange-50/60 px-4 py-2.5 text-sm text-gray-800">
                <span className="font-semibold">Yesterday ({day(`${g.day}T12:00:00+05:30`)}) on Meta:</span>
                <span className="tabular-nums">{money} · {num(g.clicks)} clicks · {num(g.impressions)} impressions · {num(g.platformLeads)} Meta leads · {num(g.leads)} ERP lead{g.leads === 1 ? '' : 's'}</span>
                <InfoTip text={T.meta} />
                <Link href={`${LINKS.campaigns}?tab=ads`} className="ml-auto text-xs text-blue-600 hover:underline">Open Ads</Link>
              </div>
            );
          })()}
          {(d.leads || s || d.machines) && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Attention rows={d.attention} can={d.can} />
              {d.sources && (
                <Card title="Leads by source" tip={T.sources} href={LINKS.funnel} linkText="Open the Sales Funnel">
                  {!d.sources.length ? <None>No leads this month.</None> : (
                    <table className="w-full text-sm">
                      <thead><tr className="text-[11px] uppercase text-gray-500"><th className="py-1 text-left">Source</th><th className="px-2 text-right">Leads</th><th className="px-2 text-right">Qualified</th><th className="text-right">Lead quality</th></tr></thead>
                      <tbody>{d.sources.map((r) => <tr key={r.name} className="border-t border-gray-100"><td className="py-1.5">{r.name}</td><td className="px-2 text-right tabular-nums">{num(r.leads)}</td><td className="px-2 text-right tabular-nums">{num(r.qualified)}</td><td className="text-right tabular-nums">{pctText(r.quality)}</td></tr>)}</tbody>
                    </table>
                  )}
                </Card>
              )}
              {d.machines && (
                <Card title="Complaints by machine, last 90 days" tip={T.machines}>
                  {!d.machines.length ? <None>No complaints in the last 90 days.</None> : (
                    <table className="w-full text-sm"><tbody>{d.machines.map((m) => <tr key={m.name} className="border-t border-gray-100 first:border-0"><td className="py-1.5">{m.name}</td><td className="text-right tabular-nums">{num(m.count)}</td></tr>)}</tbody></table>
                  )}
                </Card>
              )}
            </div>
          )}
          {d.mine && <MyWork mine={d.mine} can={d.can} />}
        </>
      )}
    </div>
  );
}
