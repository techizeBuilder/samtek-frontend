/** @format */
// @ts-nocheck
// The Company Admin's dashboard (feature 42, 2 Dec 2026). docs/client-features-2026-12/42-company-admin-dashboard-logic.md
// What's waiting for you → today → this month (+ the 6-month chart) → needs attention. Every figure is the Company
// Admin's own company; money follows the money rule (billed figures only). Every figure has an ⓘ in English / Hinglish.
// The hidden cash view (decision P): a double-click on "Billed" or the chart asks GET /api/company-dashboard/cash and
// flips them to "Billed + cash"; nothing on the page hints at it, and the cash is never fetched before the click.
import React, { useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  RefreshCw, CheckCircle2, UserCheck, ShoppingCart, Truck, Store, Timer, Award, AlertTriangle, ClipboardList,
  Users, PackageCheck, IndianRupee, Factory, Info, ShieldCheck, Building2, Briefcase, Settings,
  TrendingUp, Receipt, Wallet, CalendarCheck, Target, PackageX, Clock3, Megaphone,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";
import { InfoTip, ActionCard, Tile as KitTile, Banner, PeriodSelect, PERIOD_LABEL } from "@/components/dashboard/DashboardKit";

const inr = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;

// ─── "How it's worked out" (English / Hinglish, remembered) ────────────────────
const EXPLAIN = {
  headRoles: ["People HR made a Department Head (a new user, a role change, or giving a login). They wait for your approval before the role reaches them.", "HR ne kisi ko Department Head banaya (naya user, role badla ya login diya). Aapki approval ke baad hi role milta hai."],
  purchaseOrders: ["POs above the approval limit (or with a selection / charges exception), plus Purchase's requests to cancel a PO.", "Approval limit se upar ke PO (ya selection / charges wale), aur Purchase ki PO cancel karne ki requests."],
  outsourceOrders: ["Outsource (job-work) orders waiting for your approval.", "Outsource (job-work) orders jo aapki approval ka intezaar kar rahe hain."],
  vendors: ["Vendor requests from Purchase: a new vendor, a change to a vendor's details, suspend / blacklist / reinstate.", "Purchase ki vendor requests: naya vendor, vendor ki details badalna, suspend / blacklist / reinstate."],
  standardHours: ["Step hours R&D set or changed, figures the history proposes, and steps Production flagged as unusual. All wait for your approval.", "R&D ke set ya badle step ke ghante, history se aaye naye figure, aur Production ke flag kiye steps. Sab aapki approval ka intezaar."],
  incentives: ["Incentives HR approved or gave above the cap. Above the cap, only you decide.", "HR ne cap se upar incentive diya ya approve kiya. Cap se upar ka faisla sirf aapka."],
  warnings: ["Conduct warnings HR sent up for immediate action.", "HR ne conduct warning turant action ke liye aapko bheji."],
  leadSettings: ["The Sales Head's requests to change Lead & Quotation settings.", "Sales Head ki Lead & Quotation settings badalne ki requests."],
  campaignBudgets: ["Campaign budgets the Marketing Head set or changed, waiting for your approval (the approved budget applies meanwhile).", "Marketing Head ne campaign ka budget set ya badla, aapki approval ka intezaar (tab tak purana approved budget chalta hai)."],
  marketingFiles: ["Marketing files that need your approval before they can be used or sent: brochures and spec sheets (you pick the types in the library).", "Marketing files jinhe use ya bhejne se pehle aapki approval chahiye: brochure aur spec sheet (types aap library mein chunte hain)."],
  agencyBills: ["Agency bills Marketing entered: each waits for your OK before it counts as spend. Approve (a note when the month's delivery was short) or send back on the agency's page.", "Marketing ke daale agency bills: aapke OK ke baad hi spend me ginte hain. Agency ke page par approve karein (delivery kam ho to note) ya wapas bhejein."], // feature 62 slice 2
  people: ["Active people of your company. Present = punched in today (Present or Half day). On leave = an approved leave covering today. Not in yet = everyone else.", "Company ke active log. Present = aaj punch kiya (Present ya Half day). Leave = aaj ki approved leave. Abhi nahi aaye = baaki sab."],
  deliveries: ["Open orders not yet delivered whose delivery date is today, and those due within the next 7 days (today included).", "Khule orders jo deliver nahi hue aur jinki delivery date aaj hai, aur agle 7 din mein (aaj milake)."],
  moneyIn: ["Customer payments Accounts verified today (billed side).", "Aaj Accounts ne customer ke jo payments verify kiye (billed side)."],
  inProduction: ["Orders now In production.", "Abhi production mein chal rahe orders."],
  billed: ["Real Pakka bills (Bill + GST) dated in the period, minus approved returns. The same Net Sales as Accounts → Financial Summary. Compared with the same days of the period before.", "Period mein bane asli Pakka bill (Bill + GST), approved returns ghata ke. Accounts → Financial Summary ki Net Sales jaisa hi. Pichhle period ke utne hi dinon se tulna."],
  billedCash: ["Billed (Pakka bills − returns) plus the cash on the order forms submitted in the period. The difference from Billed is the cash.", "Billed (Pakka bills − returns) aur period mein submit hue order forms ka cash. Billed se jitna zyada, utna cash."],
  cashToCollect: ["Cash on submitted order forms that Accounts hasn't marked received yet (all open orders, not just this period).", "Submitted order forms ka cash jise Accounts ne abhi received mark nahi kiya (saare khule orders, sirf is period ke nahi)."],
  orders: ["Orders whose deal the Service team verified in the period (Deal Verifications, after Sales marks the lead Deal Won). It isn't the Order Form or the advance payment. Counted whether the order is still open or already billed.", "Period mein jin orders ki deal Service team ne verify ki (Deal Verifications, Sales ke lead ko Deal Won karne ke baad). Order Form ya advance payment se nahi. Order abhi khula ho ya bill ho chuka, dono gine jaate hain."],
  leads: ["New = leads created in the period. Converted = orders made from a lead in the period. Conversion = converted ÷ new.", "New = period mein bani leads. Converted = period mein lead se bane orders. Conversion = converted ÷ new."],
  received: ["Customer payments Accounts verified in the period (billed side).", "Period mein Accounts ne customer ke jo payments verify kiye (billed side)."],
  customersOwe: ["What customers owe today: each customer's outstanding (Bill + GST − advance).", "Aaj customers ka bakaya: har customer ka outstanding (Bill + GST − advance)."],
  completed: ["Orders Accounts billed in the period: a Pakka or Kachha bill made from the order closes it as completed. Billed, not necessarily delivered (delivery is tracked separately).", "Period mein jin orders ka Accounts ne bill banaya: order se Pakka ya Kachha bill bante hi order completed ho jaata hai. Bill bana hai, delivery zaroori nahi hui (delivery alag track hoti hai)."],
  late: ["Open orders not delivered whose delivery date has passed (today's figure).", "Khule orders jo deliver nahi hue aur delivery date nikal gayi (aaj ka figure)."],
  vendorsOwed: ["What we owe vendors now and how much of it is overdue: the same figures as Purchase Approvals → Dashboard.", "Vendors ko abhi kitna dena hai aur usme kitna overdue: Purchase Approvals → Dashboard jaise hi figures."],
  attendance: ["(Present + half of Half days) ÷ (Present + Half day + Absent) of the period's attendance records. The change is in points.", "(Present + Half day ka aadha) ÷ (Present + Half day + Absent), period ke attendance records se. Badlav points mein."],
  chart: ["Billed (Pakka − returns) by month, the last 6 months.", "Har mahine ka Billed (Pakka − returns), pichhle 6 mahine."],
  lateOrders: ["The oldest late orders first: open, not delivered, delivery date passed.", "Sabse purane late orders pehle: khule, deliver nahi hue, delivery date nikal gayi."],
  lowStock: ["Items whose stock is below their minimum stock, the biggest shortfall first (fabrication items are counted by size on their own page).", "Jin items ka stock minimum se kam hai, sabse zyada kami pehle (fabrication items size-wise apne page par)."],
};
// The ⓘ, cards, tiles and ▲/▼ come from the shared dashboard kit (feature 44, 5 Dec 2026); the texts stay here.
const Tip = ({ k }) => <InfoTip text={EXPLAIN[k]} />;

// ─── Waiting for you ──────────────────────────────────────────────────────────
const QUEUE = {
  headRoles: { label: "Head roles", icon: UserCheck, href: "/hrms/CompanyAdmin/user-management?headWaiting=1" },
  purchaseOrders: { label: "Purchase orders", icon: ShoppingCart, href: "/hrms/CompanyAdmin/purchase-approvals?tab=POApprovals", sub: (q) => `${q.approvals} to approve · ${q.cancellations} cancellation${q.cancellations === 1 ? "" : "s"}` },
  outsourceOrders: { label: "Outsource orders", icon: Truck, href: "/hrms/CompanyAdmin/purchase-approvals?tab=OutsourceApprovals" },
  vendors: { label: "Vendor requests", icon: Store, href: "/hrms/CompanyAdmin/purchase-approvals?tab=NewVendor" },
  standardHours: { label: "Standard hours", icon: Timer, href: "/hrms/CompanyAdmin/standard-hours", sub: (q) => `${q.figures} figure${q.figures === 1 ? "" : "s"} · ${q.flags} flag${q.flags === 1 ? "" : "s"}` },
  incentives: { label: "Incentives above the cap", icon: Award, href: "/hrms/CompanyAdmin/employee-performance?tab=requests" },
  warnings: { label: "Immediate-action warnings", icon: AlertTriangle, href: "/hrms/CompanyAdmin/employee-performance?tab=notes" },
  leadSettings: { label: "Lead & Quotation settings", icon: ClipboardList, href: "/hrms/CompanyAdmin/lead-settings" },
  campaignBudgets: { label: "Campaign budgets", icon: Megaphone, href: "/hrms/CompanyAdmin/campaigns" }, // feature 47 slice 4
  marketingFiles: { label: "Marketing files", icon: ClipboardList, href: "/hrms/CompanyAdmin/library?tab=approval" }, // feature 60 slice 2
  agencyBills: { label: "Agency bills", icon: ClipboardList, href: "/hrms/CompanyAdmin/agencies" }, // feature 62 slice 2
};
function QueueCard({ q }) {
  const meta = QUEUE[q.key];
  if (!meta) return null;
  return <ActionCard label={meta.label} icon={meta.icon} href={meta.href} count={q.count} oldestAt={q.oldestAt} sub={meta.sub ? meta.sub(q) : null} text={EXPLAIN[q.key]} />;
}

const Tile = ({ k, ...rest }) => <KitTile text={EXPLAIN[k]} {...rest} />;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (k) => `${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}`;
const short = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `₹${Math.round(n / 1e3)}k` : `₹${Math.round(n)}`);

// One series, so no legend: the title names it. dataviz: thin columns (≤ 24 px), 4 px rounded tops, a recessive
// grid, a hover tooltip, a screen-reader table.
const BAR = "#257de0";
function BilledChart({ rows, valueKey, title, onDoubleClick }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm" onDoubleClick={onDoubleClick}>
      <div className="mb-2 flex items-center gap-1.5 select-none">
        <p className="text-sm font-medium text-gray-700">{title}, last 6 months</p><Tip k="chart" />
      </div>
      <div className="h-52" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#eef0f3" />
            <XAxis dataKey="month" tickFormatter={monthName} tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={{ stroke: "#e5e7eb" }} tickLine={false} />
            <YAxis tickFormatter={short} tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} width={52} />
            <Tooltip cursor={{ fill: "rgba(37,125,224,0.06)" }} formatter={(v) => [inr(v), title]} labelFormatter={monthName} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
            <Bar dataKey={valueKey} fill={BAR} maxBarSize={24} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{title} by month</caption>
        <tbody>{rows.map((r) => <tr key={r.month}><th>{monthName(r.month)}</th><td>{inr(r[valueKey])}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

// Feature 59: the Marketing card, for the period picked above. It loads by itself, so the page doesn't wait for it.
const MKT_TEXT = ["For the leads created in the period: spend = the campaigns' marketing expenses; budget = each campaign's approved monthly budget for the months it ran in the period, set against the spend of those campaigns (one with no budget is left out of that line); orders, Billed (Pakka bills) and Collected (verified payments) of these leads; ROAS = Billed ÷ spend. Cash is never included. Billed here is only these leads' orders, so it differs from the Billed tile.", "Period mein bani leads ke liye: spend = campaigns ki marketing expenses; budget = har campaign ka approved monthly budget, period mein jitne mahine woh chala, unhi campaigns ke spend ke saamne (bina budget wala us line mein nahi); in leads ke orders, Billed (Pakka bill) aur Collected (verified payment); ROAS = Billed ÷ spend. Cash kabhi nahi juda. Yahan Billed sirf in leads ke orders ka hai, isliye Billed tile se alag hai."];
function MarketingCard({ period }) {
  const { data: m, isError } = useQuery({ queryKey: ["company-dashboard", "marketing", period], queryFn: () => apiRequest("GET", `/api/company-dashboard/marketing?period=${period}`), refetchOnMount: "always" });
  const cell = (label, value, sub = "") => (
    <div key={label}><p className="text-xs text-gray-500">{label}</p><p className="text-lg font-semibold text-gray-900">{value}</p>{sub && <p className="text-xs text-gray-500">{sub}</p>}</div>
  );
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-1.5"><Megaphone className="h-4 w-4 text-blue-500" /><p className="text-sm font-medium text-gray-700">Marketing</p><InfoTip text={MKT_TEXT} />
        <Link href="/hrms/CompanyAdmin/sales-funnel" className="ml-auto text-xs text-blue-600 hover:underline">Open the Sales Funnel</Link>
      </div>
      {isError ? <p className="text-sm text-gray-400">Could not be loaded.</p> : !m ? <div className="h-12 animate-pulse rounded bg-gray-100" /> : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {cell("Spend", inr(m.spend), m.budget ? `${inr(m.budgetedSpend)} of ${inr(m.budget)} budget (${m.used}%)` : "no budget set")}
          {cell("Qualified leads", m.qualified.toLocaleString("en-IN"), `of ${m.leads.toLocaleString("en-IN")} leads`)}
          {cell("Orders", m.orders)}
          {cell("Billed", inr(m.billed))}
          {cell("Collected", inr(m.collected))}
          {cell("ROAS", m.roas == null ? "–" : `${m.roas}×`)}
        </div>
      )}
    </div>
  );
}

const SHORTCUTS = [
  { label: "Roles & Permissions", href: "/hrms/CompanyAdmin/user-management", icon: ShieldCheck },
  { label: "Departments", href: "/hrms/CompanyAdmin/departments", icon: Building2 },
  { label: "Designations", href: "/hrms/CompanyAdmin/designations", icon: Briefcase },
  { label: "Company Settings", href: "/hrms/CompanyAdmin/company-settings", icon: Settings },
];

export default function CompanyAdminDashboard() {
  const { user } = useAuth() as any;
  const { data: myCompany } = useQuery({
    queryKey: ["sidebar-my-company", user?.companyId],
    queryFn: () => apiRequest("GET", `/api/super-admin/companies/${user.companyId}`),
    enabled: !!user?.companyId,
    staleTime: 1000 * 60 * 10,
  });
  const [period, setPeriod] = useState("month");
  const [cash, setCash] = useState(null); // the hidden view: filled only at the double-click, dropped on flip back
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["company-dashboard", period],
    queryFn: () => apiRequest("GET", `/api/company-dashboard?period=${period}`),
    refetchOnMount: "always",
    placeholderData: (prev) => prev, // the page stays while another period loads
  });
  const waiting = data?.waiting;
  const today = data?.today;
  const month = data?.month;
  const changePeriod = (p) => { setCash(null); setPeriod(p); };
  const toggleCash = async () => {
    if (cash) { setCash(null); return; }
    try { setCash(await apiRequest("GET", `/api/company-dashboard/cash?period=${period}`)); } catch { /* stays billed */ }
  };
  const company = myCompany?.company;
  const updatedMin = data?.generatedAt ? Math.floor((Date.now() - new Date(data.generatedAt).getTime()) / 60000) : null;

  return (
    <div className="space-y-6 p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Welcome, {user?.fullName || "Admin"}</h1>
          <p className="mt-0.5 text-sm text-gray-500">{company?.name || "Your company"}{company?.unitName ? ` · ${company.unitName}` : ""}</p>
        </div>
        <div className="flex items-center gap-3">
          {updatedMin != null && <span className="text-xs text-gray-400">updated {updatedMin < 1 ? "just now" : `${updatedMin} min ago`}</span>}
          <button type="button" onClick={() => { setCash(null); refetch(); }} disabled={isFetching} className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Refresh
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {SHORTCUTS.map((s) => (
          <Link key={s.href} href={s.href} className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-600 hover:border-blue-300 hover:text-blue-700">
            <s.icon className="h-3.5 w-3.5" />{s.label}
          </Link>
        ))}
      </div>

      {error && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error.message}</p>}

      {/* 1. Waiting for you */}
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Waiting for your approval</h2>
          <p className="text-xs text-gray-500">Click a card to open its approvals; the ⓘ explains what it counts.</p>
        </div>
        <Banner total={waiting?.total} loading={isLoading} clearText="All clear: nothing is waiting for you"
          waitingText={(n) => `${n} thing${n === 1 ? " is" : "s are"} waiting for you`} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(waiting?.items || []).map((q) => <QueueCard key={q.key} q={q} />)}
        </div>
      </section>

      {/* 2. Today */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-gray-900">Today</h2>
        {today && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile k="people" icon={Users} title="People today" value={`${today.people.present} / ${today.people.total}`} sub={`present · ${today.people.onLeave} on leave · ${today.people.notIn} not in yet`} tone="green" />
            <Tile k="deliveries" icon={PackageCheck} title="Deliveries due" value={today.deliveries.today} sub={`today · ${today.deliveries.next7Days} within 7 days`} tone="amber" />
            <Tile k="moneyIn" icon={IndianRupee} title="Money in today" value={inr(today.moneyIn.amount)} sub={`${today.moneyIn.count} payment${today.moneyIn.count === 1 ? "" : "s"} verified`} tone="blue" />
            <Tile k="inProduction" icon={Factory} title="In production" value={today.inProduction} sub="orders" tone="purple" />
          </div>
        )}
      </section>

      {/* 3. This month (or another period) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-gray-900">{PERIOD_LABEL[period]}</h2>
          <PeriodSelect value={period} onChange={changePeriod} />
        </div>
        {month && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {cash ? (
                <Tile k="billedCash" icon={TrendingUp} title="Billed + cash" value={inr(cash.billedPlusCash.cur)} change={cash.billedPlusCash.change} tone="blue" onDoubleClick={toggleCash} />
              ) : (
                <Tile k="billed" icon={TrendingUp} title="Billed" value={inr(month.sales.billed.cur)} change={month.sales.billed.change} tone="blue" onDoubleClick={toggleCash} />
              )}
              <Tile k="orders" icon={Receipt} title="Orders approved" value={month.sales.orders.cur} change={month.sales.orders.change} tone="blue" />
              <Tile k="leads" icon={Target} title="Leads" value={month.sales.newLeads.cur} change={month.sales.newLeads.change}
                sub={`new · ${month.sales.converted.cur} converted${month.sales.conversion != null ? ` (${month.sales.conversion}%)` : ""}`} tone="purple" />
              <Tile k="received" icon={IndianRupee} title="Received" value={inr(month.money.received.cur)} change={month.money.received.change} tone="green" />
              <Tile k="customersOwe" icon={Wallet} title="Customers owe" value={inr(month.money.customersOwe)} sub="today" tone="amber" />
              <Tile k="completed" icon={CheckCircle2} title="Orders completed" value={month.production.completed.cur} change={month.production.completed.change} tone="green" />
              <Tile k="late" icon={Clock3} title="Late orders" value={month.production.late} sub="today" tone={month.production.late ? "red" : "slate"} />
              <Tile k="vendorsOwed" icon={ShoppingCart} title="We owe vendors" value={inr(month.purchase.owedNow)} href="/hrms/CompanyAdmin/purchase-approvals"
                sub={month.purchase.overdue ? `${inr(month.purchase.overdue)} overdue (${month.purchase.overdueBills} bill${month.purchase.overdueBills === 1 ? "" : "s"})` : "nothing overdue"} tone={month.purchase.overdue ? "red" : "slate"} />
              <Tile k="attendance" icon={CalendarCheck} title="Attendance rate" value={month.people.attendanceRate.cur == null ? "—" : `${month.people.attendanceRate.cur}%`}
                change={month.people.attendanceRate.cur == null ? undefined : month.people.attendanceRate.change} points tone="green" />
              {cash && (
                <Tile k="cashToCollect" icon={Wallet} title="Cash still to collect" value={inr(cash.cashToCollect.amount)}
                  sub={`${cash.cashToCollect.orders} order${cash.cashToCollect.orders === 1 ? "" : "s"}`} tone="amber" />
              )}
            </div>
            <MarketingCard period={period} />
            <BilledChart rows={cash ? cash.chart : month.chart} valueKey={cash ? "billedPlusCash" : "billed"} title={cash ? "Billed + cash" : "Billed"} onDoubleClick={toggleCash} />
          </>
        )}
      </section>

      {/* 4. Needs attention */}
      {month && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-gray-900">Needs attention</h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="mb-2 flex items-center gap-1.5"><Clock3 className="h-4 w-4 text-red-500" /><p className="text-sm font-medium text-gray-700">Late orders ({month.attention.lateOrders.count})</p><Tip k="lateOrders" /></div>
              {month.attention.lateOrders.rows.length === 0 ? <p className="text-sm text-gray-400">None late.</p> : (
                <ul className="divide-y divide-gray-50 text-sm">
                  {month.attention.lateOrders.rows.map((o) => (
                    <li key={o.orderCode} className="flex items-baseline justify-between gap-2 py-1.5">
                      <span className="min-w-0 truncate"><span className="font-medium">{o.orderCode}</span> <span className="text-gray-500">{o.customer}</span></span>
                      <span className="shrink-0 text-xs font-medium text-red-600">{o.daysLate} day{o.daysLate === 1 ? "" : "s"} late</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="mb-2 flex items-center gap-1.5"><PackageX className="h-4 w-4 text-amber-500" /><p className="text-sm font-medium text-gray-700">Low stock ({month.attention.lowStock.count})</p><Tip k="lowStock" /></div>
              {month.attention.lowStock.rows.length === 0 ? <p className="text-sm text-gray-400">Nothing below its minimum.</p> : (
                <ul className="divide-y divide-gray-50 text-sm">
                  {month.attention.lowStock.rows.map((i) => (
                    <li key={i.code} className="flex items-baseline justify-between gap-2 py-1.5">
                      <span className="min-w-0 truncate"><span className="font-medium">{i.name}</span> <span className="text-xs text-gray-400">{i.code}</span></span>
                      <span className="shrink-0 text-xs text-gray-600">{i.qty} / {i.minStock} {i.unit}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Link href="/hrms/CompanyAdmin/purchase-approvals" className="block rounded-xl border border-gray-200 bg-white p-4 shadow-sm hover:shadow-md">
              <div className="mb-2 flex items-center gap-1.5"><ShoppingCart className="h-4 w-4 text-blue-500" /><p className="text-sm font-medium text-gray-700">Vendor payments</p><Tip k="vendorsOwed" /></div>
              <p className="text-sm text-gray-700">{month.attention.purchase.overdue ? <><span className="font-semibold text-red-600">{inr(month.attention.purchase.overdue)}</span> overdue on {month.attention.purchase.overdueBills} bill{month.attention.purchase.overdueBills === 1 ? "" : "s"}</> : "Nothing overdue."}</p>
              <p className="mt-1 text-xs text-blue-600">Open the Purchase dashboard →</p>
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
