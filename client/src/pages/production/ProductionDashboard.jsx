// The Production Dashboard, rebuilt on today's Production (feature 44, 5 Dec 2026).
// docs/client-features-2026-12/44-production-dashboard-{logic,plan}.md
// Needs your action → Today on the floor (Work Planning's own numbers) → This month (+ the 6-month chart) → Needs attention,
// with "My work today" for whoever is on a step's crew. Own company only; every figure has an ⓘ (English / Hinglish).
// A card links only to a page the person has the switch for. It replaced the old batch-flow page (groups / batches).
import React, { useState } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  RefreshCw, PlayCircle, RotateCcw, PackageCheck, ListChecks, Flag, Users, Activity, CheckCircle2, Hourglass,
  ClipboardList, CalendarRange, Cog, UserCog, PackageCheck as Done, Timer, AlertOctagon, IndianRupee, Award, Clock3, CalendarClock, Truck,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { apiRequest } from "@/lib/queryClient";
import { InfoTip, ActionCard, Tile, Banner, PeriodSelect, PERIOD_LABEL, ageText } from "@/components/dashboard/DashboardKit";

// ─── "How it's worked out" (English / Hinglish) ───────────────────────────────
const EXPLAIN = {
  newOrders: ["Open production orders where no step has started on any unit yet. Oldest = when the order came in.", "Khule production orders jinke kisi bhi unit par abhi koi step shuru nahi hua. Oldest = order kab aaya."],
  sentBack: ["Steps QC rejected that are open again for Production to fix and resubmit (any unit). Oldest = the date of the latest rejection.", "Woh steps jinhe QC ne reject kiya aur Production ko theek karke dobara bhejna hai (koi bhi unit). Oldest = aakhri rejection ki date."],
  materialArrived: ["Material lines Store has sent to Production that nobody has marked received yet (Process & QC → Receive).", "Store ne jo material Production ko bheja aur abhi tak kisi ne received mark nahi kiya (Process & QC → Receive)."],
  ready: ["Steps that can start now: nothing blocks them (Work Planning's \"Ready\"). Oldest = since the step before finished, or the order came in.", "Woh steps jo abhi shuru ho sakte hain, koi rukawat nahi (Work Planning ka \"Ready\"). Oldest = pichhla step kab khatam hua, ya order kab aaya."],
  flags: ["Steps you flagged as unusual, still waiting for the Company Admin's decision. Nothing to do here; shown so you know.", "Aapke flag kiye unusual steps jin par Company Admin ka faisla baaki hai. Yahan kuch karna nahi, sirf jaankari."],
  people: ["Production's people today, as on Work Planning. Present = punched in. Working = on a running step's crew. Free = present and on no step. Not in = not punched in yet.", "Aaj Production ke log, Work Planning jaise hi. Present = punch kiya. Working = chalte step ki crew mein. Free = present par kisi step par nahi. Not in = abhi punch nahi kiya."],
  running: ["Steps running now, and those planned (a crew is on them, not started) and ready to start. The same sections as Work Planning.", "Abhi chal rahe steps, aur planned (crew lagi hai, shuru nahi hua) aur ready steps. Work Planning ke hi sections."],
  finished: ["Steps finished today (all units).", "Aaj khatam hue steps (saare units)."],
  waitingBy: ["The next step of each unit that can't start yet, by the reason it waits (Work Planning's \"Waiting\").", "Har unit ka agla step jo abhi shuru nahi ho sakta, rukne ki wajah ke hisaab se (Work Planning ka \"Waiting\")."],
  completed: ["Production orders completed in the period (the last step done), by kind, with their units (a Sub Child Part order counts its pieces). Compared with the same days of the period before.", "Period mein complete hue production orders (aakhri step ho gaya), kind ke hisaab se, units ke saath (Sub Child Part order mein uske pieces). Pichhle period ke utne hi dinon se tulna."],
  onTime: ["Of the orders completed in the period, the share finished on or before their delivery date (India date). The change is in points.", "Period mein complete hue orders mein se kitne apni delivery date tak ya pehle complete hue (India date). Badlav points mein."],
  stepTiming: ["Steps finished in the period that had planned hours: Early = took under 90% of planned, On time = 90–110%, Late = over 110% (the performance score's rule). Rework rounds aren't counted.", "Period mein khatam hue steps jinke planned ghante the: Early = planned ke 90% se kam, On time = 90–110%, Late = 110% se zyada (performance score ka rule). Rework rounds nahi gine jaate."],
  qcRejections: ["Times QC sent a step back to Production in the period (each rejection counts once).", "Period mein QC ne kitni baar step Production ko wapas bheja (har rejection ek baar)."],
  expenses: ["Production's own expenses dated in the period (the Expenses page's total). No sales or customer money here.", "Period mein Production ke apne kharche (Expenses page ka total). Yahan sales ya customer ka paisa nahi."],
  topTeams: ["The three best team scores for the period (Manpower → scores: the hours-weighted average of the team's people).", "Period ke teen sabse achhe team scores (Manpower → scores: team ke logon ka ghanton ke hisaab se average)."],
  chart: ["Production orders completed per month, the last 6 months, split by kind.", "Har mahine complete hue production orders, pichhle 6 mahine, kind ke hisaab se."],
  late: ["Open orders past their delivery date, the oldest first, with steps done of all units' steps.", "Khule orders jinki delivery date nikal gayi, sabse purane pehle, saare units ke steps mein se kitne ho gaye."],
  dueSoon: ["Open orders due within the next 7 days (today included), the nearest first.", "Khule orders jinki delivery agle 7 din mein hai (aaj milake), sabse paas wale pehle."],
  waitingLongest: ["The steps waiting the longest (Work Planning's \"Waiting\"), with the reason and since when.", "Sabse lambe samay se ruke steps (Work Planning ka \"Waiting\"), wajah aur kab se."],
  overTime: ["Running steps past their planned hours: hours so far against planned, the most over first.", "Chalte steps jo planned ghanton se aage nikal gaye: ab tak ke ghante planned ke saamne, sabse zyada pehle."],
  atVendor: ["Outsourced steps sent to a vendor and not back yet, the longest away first.", "Vendor ko bheje outsource steps jo abhi wapas nahi aaye, sabse lambe samay se bahar wale pehle."],
  mine: ["The steps you're on the crew of, as Work Planning shows them: running, planned, ready or waiting.", "Jin steps ki crew mein aap ho, Work Planning jaise: chal raha, planned, ready ya waiting."],
};

// Cards → the page where the work is done, and the switch that page needs.
const CARDS = {
  newOrders: { label: "New orders to start", icon: PlayCircle, page: "orders", feature: "orders" },
  sentBack: { label: "Sent back by QC", icon: RotateCcw, page: "process-execution", feature: "processQc" },
  materialArrived: { label: "Material arrived", icon: PackageCheck, page: "process-execution", feature: "processQc", sub: () => "lines to receive" },
  ready: { label: "Ready to start", icon: ListChecks, page: "work-planning", feature: "workPlanning" },
  flags: { label: "Flags with the Company Admin", icon: Flag, page: "process-execution", feature: "processQc", sub: () => "waiting for their decision" },
};
const SHORTCUTS = [
  { label: "Orders", page: "orders", feature: "orders", icon: ClipboardList },
  { label: "Work Planning", page: "work-planning", feature: "workPlanning", icon: CalendarRange },
  { label: "Process & QC", page: "process-execution", feature: "processQc", icon: Cog },
  { label: "Manpower", page: "manpower", feature: "manpower", icon: UserCog },
];
const STATE = {
  running: { label: "Running", cls: "bg-emerald-50 text-emerald-700" },
  planned: { label: "Planned", cls: "bg-blue-50 text-blue-700" },
  ready: { label: "Ready", cls: "bg-sky-50 text-sky-700" },
  waiting: { label: "Waiting", cls: "bg-amber-50 text-amber-700" },
  other: { label: "On crew", cls: "bg-gray-100 text-gray-600" },
};
const hrs = (h) => (h == null ? "—" : `${Math.round(h * 10) / 10} h`);


const KIND = { Machine: { label: "Machine", color: "#2a78d6" }, ChildPart: { label: "Child Part", color: "#1baf7a" }, SubChildPart: { label: "Sub Child Part", color: "#e3a23b" } };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (k) => `${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}`;
const inr = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;

// One stacked bar per month, by kind. dataviz: thin columns, a recessive grid, legend for the 3 kinds, a tooltip,
// a screen-reader table.
function CompletedChart({ rows }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-1.5"><p className="text-sm font-medium text-gray-700">Orders completed, last 6 months</p><InfoTip text={EXPLAIN.chart} /></div>
      <div className="h-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#eef0f3" />
            <XAxis dataKey="month" tickFormatter={monthName} tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={{ stroke: "#e5e7eb" }} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} width={32} />
            <Tooltip cursor={{ fill: "rgba(42,120,214,0.06)" }} labelFormatter={monthName} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
            {Object.entries(KIND).map(([k, v], i, all) => (
              <Bar key={k} dataKey={k} name={v.label} stackId="k" fill={v.color} maxBarSize={24} radius={i === all.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Orders completed by month and kind</caption>
        <thead><tr><th>Month</th>{Object.values(KIND).map((v) => <th key={v.label}>{v.label}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.month}><th>{monthName(r.month)}</th>{Object.keys(KIND).map((k) => <td key={k}>{r[k]}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function ListCard({ icon: Icon, tone, title, list, explain, empty, row }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-1.5"><Icon className={`h-4 w-4 ${tone}`} /><p className="text-sm font-medium text-gray-700">{title} ({list.count})</p><InfoTip text={explain} /></div>
      {list.rows.length === 0 ? <p className="text-sm text-gray-400">{empty}</p> : (
        <ul className="divide-y divide-gray-50 text-sm">{list.rows.map(row)}</ul>
      )}
      {list.count > list.rows.length && <p className="mt-1 text-xs text-gray-400">+ {list.count - list.rows.length} more</p>}
    </div>
  );
}
const unitText = (r) => (r.units > 1 ? ` · unit ${r.unit}/${r.units}` : "");

function MyWork({ rows }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-1.5"><h2 className="text-lg font-semibold text-gray-900">My work today</h2><InfoTip text={EXPLAIN.mine} /></div>
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr><th className="px-4 py-2">Order</th><th className="px-4 py-2">Step</th><th className="px-4 py-2">State</th><th className="px-4 py-2 text-right">Planned</th><th className="px-4 py-2 text-right">So far</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((r) => (
              <tr key={`${r.order}-${r.unit}-${r.stepName}`}>
                <td className="px-4 py-2"><span className="font-medium">{r.orderNo}</span> <span className="text-gray-500">{r.partName}</span>{r.units > 1 && <span className="text-xs text-gray-400"> · unit {r.unit}/{r.units}</span>}</td>
                <td className="px-4 py-2">{r.stepName}{r.reason && <p className="text-xs text-amber-700">{r.reason}</p>}</td>
                <td className="px-4 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATE[r.state]?.cls}`}>{STATE[r.state]?.label}</span></td>
                <td className="px-4 py-2 text-right tabular-nums">{hrs(r.plannedHours)}</td>
                <td className={`px-4 py-2 text-right tabular-nums ${r.overPlan ? "font-medium text-red-600" : ""}`}>{r.state === "running" ? hrs(r.soFar) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function WaitingBy({ rows, total }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-1.5"><Hourglass className="h-4 w-4 text-amber-500" /><p className="text-sm font-medium text-gray-700">Why work is waiting ({total})</p><InfoTip text={EXPLAIN.waitingBy} /></div>
      {rows.length === 0 ? <p className="text-sm text-gray-400">Nothing is waiting.</p> : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.key} className="grid grid-cols-[minmax(0,12rem)_1fr_2.5rem] items-center gap-3 text-sm">
              <span className="truncate text-gray-600">{r.label}</span>
              <span className="h-2 rounded-full bg-gray-100"><span className="block h-2 rounded-full bg-amber-400" style={{ width: `${(r.count / max) * 100}%` }} /></span>
              <span className="text-right tabular-nums font-medium text-gray-800">{r.count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ProductionDashboard() {
  const { user } = useAuth();
  const { hasFeatureAccess } = usePermissions();
  const [location] = useLocation();
  // The page is also mounted under /super-admin/production and /unit-head/production: links stay in that area.
  const base = location.startsWith("/super-admin/") ? "/super-admin/production" : location.startsWith("/unit-head/") ? "/unit-head/production" : "/production";
  const can = (feature) => hasFeatureAccess("production", feature, "view");
  const hrefOf = (meta) => (can(meta.feature) ? `${base}/${meta.page}` : undefined);

  const { data: myCompany } = useQuery({
    queryKey: ["sidebar-my-company", user?.companyId],
    queryFn: () => apiRequest("GET", `/api/super-admin/companies/${user.companyId}`),
    enabled: !!user?.companyId,
    staleTime: 1000 * 60 * 10,
  });
  const [period, setPeriod] = useState("month");
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["production-dashboard", period],
    queryFn: () => apiRequest("GET", `/api/production-dashboard?period=${period}`),
    refetchOnMount: "always",
    placeholderData: (prev) => prev, // the page stays while another period loads
  });
  const action = data?.action;
  const today = data?.today;
  const mine = data?.mine || [];
  const month = data?.month;
  const att = data?.attention;
  const updatedMin = data?.generatedAt ? Math.floor((Date.now() - new Date(data.generatedAt).getTime()) / 60000) : null;

  return (
    <div className="space-y-6 p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Welcome, {user?.fullName || "there"}</h1>
          <p className="mt-0.5 text-sm text-gray-500">{myCompany?.company?.name || "Your company"} · Production</p>
        </div>
        <div className="flex items-center gap-3">
          {updatedMin != null && <span className="text-xs text-gray-400">updated {updatedMin < 1 ? "just now" : `${updatedMin} min ago`}</span>}
          <button type="button" onClick={() => refetch()} disabled={isFetching} className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Refresh
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {SHORTCUTS.filter((s) => can(s.feature)).map((s) => (
          <Link key={s.page} href={`${base}/${s.page}`} className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-600 hover:border-blue-300 hover:text-blue-700">
            <s.icon className="h-3.5 w-3.5" />{s.label}
          </Link>
        ))}
      </div>

      {error && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error.message}</p>}

      {mine.length > 0 && <MyWork rows={mine} />}

      {/* 1. Needs your action */}
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Needs your action</h2>
          <p className="text-xs text-gray-500">Click a card to open the page where it's done; the ⓘ explains what it counts.</p>
        </div>
        <Banner total={action?.total} loading={isLoading} clearText="All clear: nothing needs you right now"
          waitingText={(n) => `${n} thing${n === 1 ? " needs" : "s need"} you`} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {(action?.cards || []).map((c) => {
            const meta = CARDS[c.key];
            if (!meta) return null;
            return <ActionCard key={c.key} label={meta.label} icon={meta.icon} href={hrefOf(meta)} count={c.count} oldestAt={c.oldestAt} sub={meta.sub ? meta.sub(c) : null} text={EXPLAIN[c.key]} />;
          })}
        </div>
      </section>

      {/* 2. Today on the floor */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-gray-900">Today on the floor</h2>
          {can("workPlanning") && <Link href={`${base}/work-planning`} className="text-xs text-blue-600 hover:underline">Open Work Planning →</Link>}
        </div>
        {today && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-3 xl:col-span-2">
              <Tile text={EXPLAIN.people} icon={Users} title="People present" value={`${today.people.present} / ${today.people.total}`}
                sub={`${today.people.working} working · ${today.people.free} free · ${today.people.notIn} not in`} tone="green" />
              <Tile text={EXPLAIN.running} icon={Activity} title="Steps running" value={today.steps.running}
                sub={`${today.steps.planned} planned · ${today.steps.ready} ready · ${today.steps.waiting} waiting`} tone="blue" />
              <Tile text={EXPLAIN.finished} icon={CheckCircle2} title="Finished today" value={today.steps.finished} sub="steps" tone="purple" />
            </div>
            <div className="lg:col-span-3 xl:col-span-1"><WaitingBy rows={today.waitingBy} total={today.steps.waiting} /></div>
          </div>
        )}
      </section>

      {/* 3. This month (or another period) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-gray-900">{PERIOD_LABEL[period]}</h2>
          <PeriodSelect value={period} onChange={setPeriod} />
        </div>
        {month && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Tile text={EXPLAIN.completed} icon={Done} title="Orders completed" value={month.completed.cur} change={month.completed.change} tone="green"
                sub={`${month.completed.byKind.Machine} machine · ${month.completed.byKind.ChildPart} child part · ${month.completed.byKind.SubChildPart} sub child part · ${month.completed.units} units`} />
              <Tile text={EXPLAIN.onTime} icon={CalendarClock} title="On time" value={month.onTime.cur == null ? "—" : `${month.onTime.cur}%`}
                change={month.onTime.cur == null ? undefined : month.onTime.change} points sub={month.onTime.of ? `${month.onTime.onTime} of ${month.onTime.of} orders` : "no orders completed"} tone="blue" />
              <Tile text={EXPLAIN.stepTiming} icon={Timer} title="Step timing" value={month.stepTiming.total ? `${month.stepTiming.Late} late` : "—"}
                sub={month.stepTiming.total ? `${month.stepTiming.Early} early · ${month.stepTiming["On time"]} on time · of ${month.stepTiming.total} steps` : "no timed steps"} tone={month.stepTiming.Late ? "amber" : "slate"} />
              <Tile text={EXPLAIN.qcRejections} icon={AlertOctagon} title="QC rejections" value={month.qcRejections.cur} change={month.qcRejections.change} tone={month.qcRejections.cur ? "red" : "slate"} />
              <Tile text={EXPLAIN.expenses} icon={IndianRupee} title="Production expenses" value={inr(month.expenses.cur)} change={month.expenses.change} tone="purple"
                href={can("expenses") ? `${base}/expenses` : undefined} />
              <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                <div className="mb-2 flex items-center gap-1.5"><Award className="h-4 w-4 text-amber-500" /><p className="text-sm text-gray-500">Top teams</p><InfoTip text={EXPLAIN.topTeams} /></div>
                {month.topTeams.length === 0 ? <p className="text-sm text-gray-400">No team scores yet.</p> : (
                  <ol className="space-y-1 text-sm">
                    {month.topTeams.map((t, i) => (
                      <li key={t.team} className="flex items-baseline justify-between gap-2"><span className="truncate"><span className="text-gray-400">{i + 1}.</span> {t.name}</span><span className="tabular-nums font-semibold">{t.score}{t.grade ? <span className="ml-1 text-xs font-normal text-gray-500">{t.grade}</span> : null}</span></li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
            <CompletedChart rows={month.chart} />
          </>
        )}
      </section>

      {/* 4. Needs attention */}
      {att && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-gray-900">Needs attention</h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
            <ListCard icon={Clock3} tone="text-red-500" title="Late orders" list={att.late} explain={EXPLAIN.late} empty="None late."
              row={(o) => <li key={o.order} className="flex items-baseline justify-between gap-2 py-1.5"><span className="min-w-0 truncate"><span className="font-medium">{o.orderNo}</span> <span className="text-gray-500">{o.partName}</span> <span className="text-xs text-gray-400">{o.done}/{o.total} steps</span></span><span className="shrink-0 text-xs font-medium text-red-600">{o.daysLate} day{o.daysLate === 1 ? "" : "s"} late</span></li>} />
            <ListCard icon={CalendarClock} tone="text-amber-500" title="Due in the next 7 days" list={att.dueSoon} explain={EXPLAIN.dueSoon} empty="Nothing due this week."
              row={(o) => <li key={o.order} className="flex items-baseline justify-between gap-2 py-1.5"><span className="min-w-0 truncate"><span className="font-medium">{o.orderNo}</span> <span className="text-gray-500">{o.partName}</span> <span className="text-xs text-gray-400">{o.done}/{o.total} steps</span></span><span className="shrink-0 text-xs text-gray-600">{o.daysLeft === 0 ? "today" : `in ${o.daysLeft} day${o.daysLeft === 1 ? "" : "s"}`}</span></li>} />
            <ListCard icon={Hourglass} tone="text-amber-500" title="Waiting longest" list={att.waitingLongest} explain={EXPLAIN.waitingLongest} empty="Nothing is waiting."
              row={(r) => <li key={`${r.order}-${r.unit}-${r.stepName}`} className="py-1.5"><div className="flex items-baseline justify-between gap-2"><span className="min-w-0 truncate"><span className="font-medium">{r.orderNo}</span> {r.stepName}<span className="text-xs text-gray-400">{unitText(r)}</span></span><span className="shrink-0 text-xs text-gray-600">{ageText(r.since)}</span></div><p className="truncate text-xs text-amber-700">{r.reason}</p></li>} />
            <ListCard icon={Timer} tone="text-red-500" title="Running over time" list={att.overTime} explain={EXPLAIN.overTime} empty="Nothing over its planned hours."
              row={(r) => <li key={`${r.order}-${r.unit}-${r.stepName}`} className="flex items-baseline justify-between gap-2 py-1.5"><span className="min-w-0 truncate"><span className="font-medium">{r.orderNo}</span> {r.stepName}<span className="text-xs text-gray-400">{unitText(r)}</span></span><span className="shrink-0 text-xs font-medium text-red-600">{r.took} / {r.plannedHours} h</span></li>} />
            <ListCard icon={Truck} tone="text-blue-500" title="At the vendor longest" list={att.atVendor} explain={EXPLAIN.atVendor} empty="Nothing at a vendor."
              row={(r, i) => <li key={`${r.order}-${i}`} className="flex items-baseline justify-between gap-2 py-1.5"><span className="min-w-0 truncate"><span className="font-medium">{r.orderNo}</span> <span className="text-gray-500">{r.steps}</span></span><span className="shrink-0 text-xs text-gray-600">{ageText(r.sentAt)}</span></li>} />
          </div>
        </section>
      )}
    </div>
  );
}
