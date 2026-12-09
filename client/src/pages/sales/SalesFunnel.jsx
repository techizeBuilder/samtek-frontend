// Feature 47 slice 2 (9 Dec 2026): the Sales Funnel page — Funnel report (part A) and Dashboard (part B).
// Server: /api/sales-funnel (services/salesFunnel/). Design: server/docs/client-features-2026-12/47-marketing-slice2-funnel-logic.md
// Opened from Sales, Marketing and the Company Admin's menu; the server decides who may (decision H).
// Money is the Pakka side only: Billed (Pakka bills) and Collected (verified payments). Never a deal value or cash.
import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { InfoTip, Tile } from "@/components/dashboard/DashboardKit";
import FunnelDashboard from "@/components/salesFunnel/FunnelDashboard";
import {
  Filter, RefreshCw, Download, PhoneCall, BadgeCheck, FileText, Trophy, Percent, Timer, Copy, Target, CalendarClock, Wallet, TrendingUp,
} from "lucide-react";

export const inr = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
const pctText = (v) => (v == null ? "–" : `${v}%`);
export const minText = (m) => (m == null ? "–" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);

// "How it's worked out" — [English, Hinglish].
export const TEXT = {
  leads: ["Leads created in the chosen period (with the filters). How far each has got is as of today.", "Chuni hui period mein bani leads (filters ke saath). Har lead kitna aage gayi, woh aaj tak ka hai."],
  contacted: ["Leads whose owner made first contact (a note, call, meeting, stage or result change), or whose stage is the \"Contacted\" stage or later, or that went further.", "Woh leads jinse owner ne pehla contact kiya (note, call, meeting, stage ya result badla), ya jinki stage \"Contacted\" ya usse aage hai, ya jo aur aage gayi."],
  qualified: ["Leads whose stage is the \"Qualified\" stage or later, or that got a quotation or an order.", "Woh leads jinki stage \"Qualified\" ya usse aage hai, ya jinko quotation / order mil gaya."],
  quotation: ["Leads whose stage is the quotation stage or later, or that were sent a quotation from the ERP, or that were won.", "Woh leads jinki stage quotation wali ya usse aage hai, ya jinko ERP se quotation bheja gaya, ya jo won hui."],
  won: ["Leads whose result is Won, or that have an order (not cancelled or rejected). A stage named \"Deal Won\" alone does not count.", "Woh leads jinka result Won hai, ya jinka order bana (cancel / reject nahi). Sirf stage ka naam \"Deal Won\" hona kaafi nahi."],
  billed: ["Pakka bills (Bill + GST) on the orders made from these leads, whatever the bill date. Kachha bills and cash are never included.", "In leads se bane orders ke Pakka bill (Bill + GST), bill ki date kuch bhi ho. Kachha bill aur cash kabhi nahi jude."],
  collected: ["Verified payments of the won leads. Pending or rejected payments are not counted.", "Won leads ke verified payments. Pending ya rejected payment nahi gine jaate."],
  stillToCollect: ["On the billed orders: Billed − the verified payments of those leads (never below 0).", "Bill hue orders par: Billed − un leads ke verified payments (0 se kam nahi)."],
  contactRate: ["Contacted ÷ Leads.", "Contacted ÷ Leads."],
  leadQuality: ["Qualified ÷ Leads: how many leads are real enquiries.", "Qualified ÷ Leads: kitni leads kaam ki hain."],
  quotationRate: ["Quotation ÷ Qualified.", "Quotation ÷ Qualified."],
  quotationToOrder: ["Won ÷ Quotation: how many quotations become orders.", "Won ÷ Quotation: kitne quotation order bane."],
  leadToOrder: ["Won ÷ Leads.", "Won ÷ Leads."],
  winRateClosed: ["Won ÷ (Won + Lost), of these leads. Open and nurture leads are left out.", "Won ÷ (Won + Lost), in leads mein se. Open aur nurture leads shamil nahi."],
  daysToWin: ["The middle (median) number of days from a lead coming in to its first order.", "Lead aane se uske pehle order tak ke din, beech wala (median)."],
  response: ["The middle (median) office time from assignment to the owner's first contact, and how many were inside the first-contact limit. Only leads assigned since 8 Dec 2026 have it.", "Assign hone se pehle contact tak ka office time, beech wala (median), aur kitni leads limit ke andar contact hui. Sirf 8 Dec 2026 ke baad assign hui leads mein hota hai."],
  repeat: ["Leads whose mobile (last 10 digits) was already on an earlier lead of this period or on an older lead, ÷ Leads.", "Woh leads jinka mobile (aakhri 10 ank) is period ki pehli lead ya kisi purani lead par pehle se tha, ÷ Leads."],
  breakdown: ["The same funnel split into rows. Product groups and the \"Contacted\" / \"Quotation\" stages are set by the Company Admin (Lead & Quotation Settings).", "Wahi funnel rows mein. Product groups aur \"Contacted\" / \"Quotation\" stage Company Admin set karte hain (Lead & Quotation Settings)."],
  capacity: ["kg/hr from the lead's qualification, else a capacity written in the product (\"100 Kg/hr …\"). A weight without a time is not a capacity.", "Lead ki qualification se kg/hr, warna product mein likhi capacity (\"100 Kg/hr …\"). Bina time ka weight capacity nahi."],
  lostReasons: ["This period's lost leads per reason. Older leads: the reason is their status.", "Is period ki lost leads, reason ke hisaab se. Purani leads mein reason unka status hai."],
  duplicates: ["Same customer = the same last 10 digits of the mobile. Nothing is merged or changed.", "Same customer = mobile ke aakhri 10 ank same. Kuch merge ya badla nahi jaata."],
  // Slice 3: campaigns and spend.
  spend: ["Marketing expenses tied to a campaign, dated in the period. A month's spend counts whole, so early in a month the per-lead figures look high.", "Campaign se judi marketing expenses jo is period mein hain. Mahine ka poora spend gina jaata hai, isliye mahine ki shuruaat mein per-lead figure zyada dikhte hain."],
  cpl: ["Spend ÷ leads (the total: all campaign spend ÷ all the period's leads).", "Spend ÷ leads (total: poora campaign spend ÷ period ki saari leads)."],
  costPerOrder: ["Spend ÷ won leads.", "Spend ÷ won leads."],
  roas: ["Pakka bills (Bill + GST) of these leads' orders ÷ spend. Cash is never included, so deals with a cash part show a lower return than the real one.", "In leads ke orders ke Pakka bill (Bill + GST) ÷ spend. Cash kabhi nahi juda, isliye cash wale deal mein return asal se kam dikhta hai."],
  campaign: ["The lead's campaign: set automatically by its source (and ad id) within the campaign's dates, or picked by hand. Spend is the campaign's marketing expenses in the period.", "Lead ka campaign: source (aur ad id) se campaign ki dates mein apne aap, ya haath se chuna. Spend = period mein campaign ki marketing expenses."],
};

const PERIODS = { month: "This month", lastMonth: "Last month", "3m": "Last 3 months", fy: "This financial year", custom: "From – to" };
const DIMS = [["source", "Source"], ["product", "Product"], ["capacity", "Capacity (kg/hr)"], ["region", "Region"], ["industry", "Industry"], ["salesperson", "Salesperson"], ["campaign", "Campaign"], ["platform", "Platform"]];
const MONEY_DIMS = ["campaign", "platform"]; // slice 3: these rows carry spend, CPL, cost per order, ROAS
const roasText = (v) => (v == null ? "–" : `${v}×`);
const inrOrDash = (v) => (v == null ? "–" : inr(v));

const exportCSV = (rows, filename) => {
  if (!rows.length) return;
  const head = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [head.join(","), ...rows.map((r) => head.map((h) => esc(r[h])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = `${filename}.csv`; a.click(); URL.revokeObjectURL(url);
};

function Section({ title, tip, right, children }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2"><p className="font-semibold text-gray-800">{title}</p><InfoTip text={tip} /><div className="ml-auto">{right}</div></div>
      {children}
    </div>
  );
}

function FunnelBars({ f }) {
  const steps = [["Leads", "leads"], ["Contacted", "contacted"], ["Qualified", "qualified"], ["Quotation", "quotation"], ["Won", "won"]];
  return (
    <div className="space-y-2">
      {steps.map(([label, k], i) => {
        const v = f[k] || 0, prev = i ? f[steps[i - 1][1]] : null;
        const w = f.leads ? Math.max(2, (v / f.leads) * 100) : 0;
        return (
          <div key={k} className="grid grid-cols-[110px_1fr_150px] items-center gap-3 text-sm">
            <div className="flex items-center gap-1 text-gray-600">{label}<InfoTip text={TEXT[k]} /></div>
            <div className="h-7 rounded bg-gray-100"><div className="flex h-7 items-center rounded bg-blue-500 px-2 text-xs font-semibold text-white" style={{ width: `${w}%` }}>{v.toLocaleString("en-IN")}</div></div>
            <div className="text-xs text-gray-500 tabular-nums">{i ? <>▸ {pctText(prev ? Math.round((v / prev) * 1000) / 10 : null)} of before · </> : null}{pctText(f.leads ? Math.round((v / f.leads) * 1000) / 10 : null)} of all</div>
          </div>
        );
      })}
    </div>
  );
}

function Cities({ query, state }) {
  const q = useQuery({ queryKey: ["sales-funnel", "cities", query, state], queryFn: () => apiRequest("GET", `/api/sales-funnel/cities?${query}&state=${encodeURIComponent(state)}`) });
  if (q.isLoading) return <p className="px-3 py-2 text-xs text-gray-400">Loading cities…</p>;
  return (
    <table className="ml-6 my-1 text-xs">
      <tbody>
        {(q.data?.rows || []).map((c) => (
          <tr key={c.label}><td className="pr-4 py-0.5 text-gray-600">{c.label}</td><td className="pr-3 tabular-nums">{c.leads} leads</td><td className="pr-3 tabular-nums">{c.qualified} qualified</td><td className="tabular-nums">{c.won} won</td></tr>
        ))}
      </tbody>
    </table>
  );
}

function Breakdown({ rep, query }) {
  const [dim, setDim] = useState("source");
  const [openState, setOpenState] = useState(null);
  const rows = rep.breakdowns?.[dim] || [];
  const f = rep.funnel;
  const csv = () => exportCSV([...rows, { label: "Total", leads: f.leads, contacted: f.contacted, qualified: f.qualified, quotation: f.quotation, won: f.won, leadToOrder: rep.kpis.leadToOrder, billed: f.billed, collected: f.collected }].map((r) => ({
    [DIMS.find((d) => d[0] === dim)[1]]: r.label, Leads: r.leads, Contacted: r.contacted, Qualified: r.qualified, Quotation: r.quotation, Won: r.won,
    "Lead-to-order %": r.leadToOrder ?? "", "Billed (Pakka)": Math.round(r.billed || 0), Collected: Math.round(r.collected || 0), "Top lost reason": r.topLostReason ? `${r.topLostReason.reason} (${r.topLostReason.count})` : "",
    ...(MONEY_DIMS.includes(dim) ? { Spend: r.spend ?? "", CPL: r.cpl ?? "", "Cost per order": r.costPerOrder ?? "", ROAS: r.roas ?? "" } : {}),
  })), `sales-funnel-by-${dim}`);
  return (
    <Section title="Breakdown" tip={dim === "capacity" ? TEXT.capacity : MONEY_DIMS.includes(dim) ? TEXT.campaign : TEXT.breakdown} right={<Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={csv}><Download className="h-3.5 w-3.5" />Download CSV</Button>}>
      <div className="mb-3 flex flex-wrap gap-1">
        {DIMS.map(([k, l]) => <button key={k} type="button" onClick={() => { setDim(k); setOpenState(null); }} className={`rounded-md px-3 py-1 text-sm ${dim === k ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>{l}</button>)}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="bg-gray-50 text-[11px] uppercase text-gray-500">
            {["", "Leads", "Contacted", "Qualified", "Quotation", "Won", "Lead → order", "Billed", "Collected", "Lost (top reason)", ...(MONEY_DIMS.includes(dim) ? ["Spend", "CPL", "Cost / order", "ROAS"] : [])].map((h, i) => <th key={i} className={`px-2 py-1.5 ${i ? "text-right" : "text-left"}`}>{h}</th>)}
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <React.Fragment key={r.key}>
                <tr className={`border-t border-gray-100 ${dim === "region" && !["Not given", "Other"].includes(r.label) ? "cursor-pointer hover:bg-blue-50/40" : ""}`} onClick={() => dim === "region" && !["Not given", "Other"].includes(r.label) && setOpenState(openState === r.label ? null : r.label)}>
                  <td className="px-2 py-1.5 font-medium">{dim === "region" && !["Not given", "Other"].includes(r.label) ? `${openState === r.label ? "▾" : "▸"} ` : ""}{r.label}</td>
                  {[r.leads, r.contacted, r.qualified, r.quotation, r.won].map((v, i) => <td key={i} className="px-2 text-right tabular-nums">{v.toLocaleString("en-IN")}</td>)}
                  <td className="px-2 text-right tabular-nums">{pctText(r.leadToOrder)}</td>
                  <td className="px-2 text-right tabular-nums">{r.billed ? inr(r.billed) : "–"}</td>
                  <td className="px-2 text-right tabular-nums">{r.collected ? inr(r.collected) : "–"}</td>
                  <td className="px-2 text-right text-xs text-gray-500">{r.topLostReason ? `${r.lost} · ${r.topLostReason.reason}` : r.lost || "–"}</td>
                  {MONEY_DIMS.includes(dim) && <>
                    <td className="px-2 text-right tabular-nums">{inrOrDash(r.spend)}</td>
                    <td className="px-2 text-right tabular-nums">{inrOrDash(r.cpl)}</td>
                    <td className="px-2 text-right tabular-nums">{inrOrDash(r.costPerOrder)}</td>
                    <td className="px-2 text-right font-semibold tabular-nums">{roasText(r.roas)}</td>
                  </>}
                </tr>
                {openState === r.label && <tr><td colSpan={10}><Cities query={query} state={r.label} /></td></tr>}
              </React.Fragment>
            ))}
            <tr className="border-t-2 border-gray-200 font-semibold">
              <td className="px-2 py-1.5">Total</td>
              {[f.leads, f.contacted, f.qualified, f.quotation, f.won].map((v, i) => <td key={i} className="px-2 text-right tabular-nums">{v.toLocaleString("en-IN")}</td>)}
              <td className="px-2 text-right tabular-nums">{pctText(rep.kpis.leadToOrder)}</td>
              <td className="px-2 text-right tabular-nums">{inr(f.billed)}</td>
              <td className="px-2 text-right tabular-nums">{inr(f.collected)}</td>
              <td className="px-2 text-right tabular-nums">{f.lost}</td>
              {MONEY_DIMS.includes(dim) && <>
                <td className="px-2 text-right tabular-nums">{rep.kpis.spend ? inr(rep.kpis.spend) : "–"}</td>
                <td className="px-2 text-right tabular-nums">{inrOrDash(rep.kpis.cpl)}</td>
                <td className="px-2 text-right tabular-nums">{inrOrDash(rep.kpis.costPerOrder)}</td>
                <td className="px-2 text-right tabular-nums">{roasText(rep.kpis.roas)}</td>
              </>}
            </tr>
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function Duplicates({ query }) {
  const q = useQuery({ queryKey: ["sales-funnel", "duplicates", query], queryFn: () => apiRequest("GET", `/api/sales-funnel/duplicates?${query}`) });
  const d = q.data;
  return (
    <Section title="Duplicate leads" tip={TEXT.duplicates}>
      {q.isLoading ? <p className="text-sm text-gray-400">Loading…</p> : !d ? <p className="text-sm text-red-600">Could not load.</p> : (
        <div className="space-y-4">
          <p className="text-sm text-gray-700">
            <b>{d.totals.repeats.toLocaleString("en-IN")}</b> of {d.totals.leads.toLocaleString("en-IN")} leads ({pctText(d.totals.repeatPct)}) are repeats:
            {" "}{d.totals.inPeriod.toLocaleString("en-IN")} repeat a number already seen this period, {d.totals.ofOlder.toLocaleString("en-IN")} repeat an older lead.
            {" "}Salespeople marked {d.totals.markedDuplicate.toLocaleString("en-IN")} as lost for "Duplicate".
          </p>
          <div className="grid gap-4 lg:grid-cols-2">
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50 text-[11px] uppercase text-gray-500"><th className="px-2 py-1.5 text-left">Source</th><th className="px-2 text-right">Leads</th><th className="px-2 text-right">Repeat this period</th><th className="px-2 text-right">Repeat of older</th><th className="px-2 text-right">Repeat %</th></tr></thead>
              <tbody>{d.bySource.map((r) => <tr key={r.label} className="border-t border-gray-100"><td className="px-2 py-1">{r.label}</td><td className="px-2 text-right tabular-nums">{r.leads}</td><td className="px-2 text-right tabular-nums">{r.inPeriod}</td><td className="px-2 text-right tabular-nums">{r.ofOlder}</td><td className="px-2 text-right tabular-nums">{pctText(r.repeatPct)}</td></tr>)}</tbody>
            </table>
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50 text-[11px] uppercase text-gray-500"><th className="px-2 py-1.5 text-left">Number</th><th className="px-2 text-right">This period</th><th className="px-2 text-right">Older</th><th className="px-2 text-left">Company / source / owner</th></tr></thead>
              <tbody>{d.numbers.map((n) => <tr key={n.mobile} className="border-t border-gray-100 align-top"><td className="px-2 py-1 tabular-nums">{n.mobile}</td><td className="px-2 text-right tabular-nums">{n.leads}</td><td className="px-2 text-right tabular-nums">{n.older}</td><td className="px-2 text-xs text-gray-600">{[n.companies.join(", "), n.sources.join(", "), n.owners.join(", ")].filter(Boolean).join(" · ")}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      )}
    </Section>
  );
}

function Report({ query }) {
  const q = useQuery({ queryKey: ["sales-funnel", "report", query], queryFn: () => apiRequest("GET", `/api/sales-funnel/report?${query}`), staleTime: 60 * 1000 });
  const dq = useQuery({ queryKey: ["sales-funnel", "duplicates", query], queryFn: () => apiRequest("GET", `/api/sales-funnel/duplicates?${query}`), staleTime: 60 * 1000 });
  if (q.isLoading) return <div className="h-64 animate-pulse rounded-xl bg-gray-100" />;
  if (q.isError) return <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{q.error?.message || "The report could not be loaded."}</p>;
  const rep = q.data, f = rep.funnel, k = rep.kpis;
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Section title="The funnel" tip={TEXT.leads}>
          {f.leads ? <FunnelBars f={f} /> : <p className="text-sm text-gray-400">No leads in this period.</p>}
          <p className="mt-3 text-xs text-gray-500">Of these, {f.open.toLocaleString("en-IN")} are still open (or nurture) and {f.lost.toLocaleString("en-IN")} were lost.</p>
        </Section>
        <div className="grid gap-3">
          <Tile icon={FileText} tone="blue" title="Billed (Pakka)" value={inr(f.billed)} sub={`${f.ordersBilled} order${f.ordersBilled === 1 ? "" : "s"} billed`} text={TEXT.billed} />
          <Tile icon={Trophy} tone="green" title="Collected" value={inr(f.collected)} text={TEXT.collected} />
          <Tile icon={CalendarClock} tone="amber" title="Still to collect on bills" value={inr(f.stillToCollect)} text={TEXT.stillToCollect} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Tile icon={PhoneCall} tone="slate" title="Contact rate" value={pctText(k.contactRate)} text={TEXT.contactRate} />
        <Tile icon={BadgeCheck} tone="purple" title="Lead quality" value={pctText(k.leadQuality)} text={TEXT.leadQuality} />
        <Tile icon={FileText} tone="blue" title="Quotation rate" value={pctText(k.quotationRate)} text={TEXT.quotationRate} />
        <Tile icon={Target} tone="green" title="Quotation → order" value={pctText(k.quotationToOrder)} text={TEXT.quotationToOrder} />
        <Tile icon={Percent} tone="green" title="Lead → order" value={pctText(k.leadToOrder)} text={TEXT.leadToOrder} />
        <Tile icon={Trophy} tone="amber" title="Win rate (closed)" value={pctText(k.winRateClosed)} text={TEXT.winRateClosed} />
        <Tile icon={CalendarClock} tone="slate" title="Days to win" value={k.daysToWin == null ? "–" : `${k.daysToWin} days`} text={TEXT.daysToWin} />
        <Tile icon={Timer} tone="purple" title="First response" value={minText(k.response.median)} sub={k.response.count ? `${pctText(k.response.withinPct)} within ${rep.settings.firstContactHours} h (${k.response.count} leads)` : "no leads with a time yet"} text={TEXT.response} />
        <Tile icon={Copy} tone="red" title="Repeat leads" value={pctText(dq.data?.totals?.repeatPct)} sub={dq.data ? `${dq.data.totals.repeats.toLocaleString("en-IN")} of ${dq.data.totals.leads.toLocaleString("en-IN")}` : ""} text={TEXT.repeat} />
      </div>
      {k.spend > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tile icon={Wallet} tone="blue" title="Campaign spend" value={inr(k.spend)} sub={rep.generalSpend ? `+ ${inr(rep.generalSpend)} other marketing cost` : ""} text={TEXT.spend} />
          <Tile icon={Target} tone="purple" title="Cost per lead" value={inrOrDash(k.cpl)} text={TEXT.cpl} />
          <Tile icon={Trophy} tone="green" title="Cost per order" value={inrOrDash(k.costPerOrder)} text={TEXT.costPerOrder} />
          <Tile icon={TrendingUp} tone="green" title="ROAS" value={roasText(k.roas)} text={TEXT.roas} />
        </div>
      )}
      {rep.spendHidden && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Spend, cost per lead and ROAS are left out while filtered by source, product, state, industry, salesperson or old leads: a campaign's spend can't be split that way. Filter by Campaign instead.</p>}
      <Breakdown rep={rep} query={query} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Lost reasons" tip={TEXT.lostReasons}>
          {rep.lostReasons.length ? (
            <table className="w-full text-sm"><tbody>
              {rep.lostReasons.map((r) => <tr key={r.reason} className="border-t border-gray-100"><td className="py-1">{r.reason}</td><td className="text-right tabular-nums">{r.count.toLocaleString("en-IN")}</td><td className="w-16 text-right tabular-nums text-gray-500">{pctText(r.share)}</td></tr>)}
            </tbody></table>
          ) : <p className="text-sm text-gray-400">None lost.</p>}
        </Section>
        <Section title="First response per salesperson" tip={TEXT.response}>
          {rep.response.length ? (
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50 text-[11px] uppercase text-gray-500"><th className="px-2 py-1.5 text-left">Salesperson</th><th className="px-2 text-right">Median</th><th className="px-2 text-right">Within limit</th><th className="px-2 text-right">Leads</th></tr></thead>
              <tbody>{rep.response.map((r) => <tr key={r.person} className="border-t border-gray-100"><td className="px-2 py-1">{r.name}</td><td className="px-2 text-right tabular-nums">{minText(r.median)}</td><td className="px-2 text-right tabular-nums">{pctText(r.withinPct)}</td><td className="px-2 text-right tabular-nums">{r.count}</td></tr>)}</tbody>
            </table>
          ) : <p className="text-sm text-gray-400">No lead in this period has a first-contact time yet (only leads assigned since 8 Dec 2026 do).</p>}
        </Section>
      </div>
      <Duplicates query={query} />
      <p className="text-xs text-gray-400">Stages used: contacted from "{rep.settings.contactStage || "—"}", qualified from "{rep.settings.qualifiedStage}", quotation from "{rep.settings.quotationStage || "—"}".</p>
    </div>
  );
}

export default function SalesFunnel() {
  const [tab, setTab] = useState("report");
  const [period, setPeriod] = useState("month");
  const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(today.slice(0, 8) + "01");
  const [to, setTo] = useState(today);
  const [flt, setFlt] = useState({ source: "", product: "", state: "", industry: "", owner: "", campaign: "" });
  const camps = useQuery({ queryKey: ["campaigns", "options"], queryFn: () => apiRequest("GET", "/api/campaigns/options"), staleTime: 5 * 60 * 1000 }).data?.campaigns || [];
  const [hideOld, setHideOld] = useState(false);
  const [stamp, setStamp] = useState(0);
  const periodQuery = period === "custom" ? `period=custom&from=${from}&to=${to}` : `period=${period}`;
  const query = useMemo(() => {
    const p = new URLSearchParams(periodQuery);
    for (const [k, v] of Object.entries(flt)) if (v) p.set(k, v);
    if (hideOld) p.set("hideOld", "1");
    if (stamp) p.set("_", String(stamp));
    return p.toString();
  }, [periodQuery, flt, hideOld, stamp]);
  const opt = useQuery({ queryKey: ["sales-funnel", "options", periodQuery], queryFn: () => apiRequest("GET", `/api/sales-funnel/options?${periodQuery}`), enabled: tab === "report", staleTime: 5 * 60 * 1000 });
  const o = opt.data || {};
  const sel = (k, label, list) => (
    <select value={flt[k]} onChange={(e) => setFlt({ ...flt, [k]: e.target.value })} aria-label={label} className="h-8 max-w-[180px] rounded-md border border-gray-300 bg-white px-2 text-sm">
      <option value="">{label}: all</option>
      {(list || []).map((x) => typeof x === "string" ? <option key={x} value={x}>{x}</option> : <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  );
  const anyFilter = Object.values(flt).some(Boolean) || hideOld;

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sales Funnel</h1>
          <p className="text-sm text-gray-500">Leads → contacted → qualified → quotation → won → billed → collected. Money is the Pakka side only.</p>
        </div>
        <Button size="sm" variant="outline" className="ml-auto gap-1.5" onClick={() => setStamp(Date.now())}><RefreshCw className="h-4 w-4" />Refresh</Button>
      </div>
      <div className="flex gap-1 border-b border-gray-200">
        {[["report", "Funnel report"], ["dashboard", "Dashboard"]].map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500 hover:text-gray-700"}`}>{l}</button>
        ))}
      </div>
      {tab === "dashboard" ? <FunnelDashboard stamp={stamp} /> : (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
            <Filter className="h-4 w-4 text-gray-500" />
            <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Period" className="h-8 rounded-md border border-gray-300 bg-white px-2 text-sm">
              {Object.entries(PERIODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            {period === "custom" && (
              <>
                <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-8 rounded-md border border-gray-300 px-2 text-sm" aria-label="From" />
                <span className="text-sm text-gray-500">to</span>
                <input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} className="h-8 rounded-md border border-gray-300 px-2 text-sm" aria-label="To" />
              </>
            )}
            {sel("source", "Source", o.sources)}
            {sel("product", "Product", o.products)}
            {sel("state", "State", o.states)}
            {sel("industry", "Industry", o.industries)}
            {sel("owner", "Salesperson", o.salespeople)}
            {camps.length > 0 && sel("campaign", "Campaign", [...camps.map((c) => ({ id: c.id, name: c.name })), { id: "none", name: "No campaign" }])}
            <label className="flex items-center gap-1.5 text-sm text-gray-600"><input type="checkbox" checked={hideOld} onChange={(e) => setHideOld(e.target.checked)} />Leave out old-system leads</label>
            {anyFilter && <Button size="sm" variant="ghost" onClick={() => { setFlt({ source: "", product: "", state: "", industry: "", owner: "", campaign: "" }); setHideOld(false); }}>Clear</Button>}
          </div>
          <Report query={query} />
        </>
      )}
    </div>
  );
}
