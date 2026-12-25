// Feature 47 slice 2, part B (9 Dec 2026): the Sales Funnel's management dashboard — Today, This month, Team, the
// last 6 months. Server: GET /api/sales-funnel/dashboard (services/salesFunnel/dashboard.js).
// A tile opens the matching Leads tab when the person can open Leads; otherwise it is a plain figure.
import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { apiRequest } from "@/lib/queryClient";
import { usePermissions } from "@/hooks/usePermissions";
import { InfoTip, Tile } from "@/components/dashboard/DashboardKit";
import { UserPlus, Hourglass, UserX, CalendarClock, AlertTriangle, Send, Trophy, Wallet, FileText, BadgeCheck, Users, Flag } from "lucide-react";

// Feature 47 slice 4 (decision D): a figure against its monthly target — "52% of 100 · ahead".
const tsub = (x, money = false) => (x ? `${x.pct == null ? "–" : `${x.pct}%`} of ${money ? inr(x.target) : x.target.toLocaleString("en-IN")} · ${x.ahead ? "ahead" : "behind"}` : undefined);
const TARGET_TIP = ["Of target = achieved ÷ the month's target. Ahead / behind compares with where the month should be by today (target × days passed ÷ days in the month).", "Of target = ab tak ÷ mahine ka target. Ahead / behind: aaj tak jitna hona chahiye (target × beete din ÷ mahine ke din) usse tulna."];

function TargetsDialog({ open, onClose, team }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const month = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 7);
  const q = useQuery({ queryKey: ["sales-funnel", "targets", month], queryFn: () => apiRequest("GET", `/api/sales-funnel/targets?month=${month}`), enabled: open });
  const [co, setCo] = useState({});
  const [people, setPeople] = useState({});
  useEffect(() => {
    if (!q.data) return;
    setCo(q.data.company || {});
    setPeople(Object.fromEntries((q.data.people || []).map((p) => [String(p.person), { ordersWon: p.ordersWon ?? "", billed: p.billed ?? "" }])));
  }, [q.data]);
  const done = (what) => { qc.invalidateQueries({ queryKey: ["sales-funnel"] }); toast({ title: what }); };
  const fail = (e) => toast({ title: "Not saved", description: e.message, variant: "destructive" });
  const saveCompany = () => apiRequest("PUT", "/api/sales-funnel/targets/company", { month, figures: co }).then(() => done("Company targets saved")).catch(fail);
  const savePeople = () => apiRequest("PUT", "/api/sales-funnel/targets/people", { month, people: Object.entries(people).map(([person, v]) => ({ person, ...v })) }).then(() => done("Salespeople's targets saved")).catch(fail);
  const copy = () => apiRequest("POST", "/api/sales-funnel/targets/copy", { month }).then(() => { q.refetch(); done("Last month's targets copied"); }).catch(fail);
  const d = q.data;
  const rows = (team || []).filter((r) => r.person !== "none");
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>Targets for {month}</DialogTitle>
        {!d ? <p className="text-sm text-gray-400">Loading…</p> : (
          <div className="-mx-1 max-h-[70vh] space-y-4 overflow-auto px-1 py-1">{/* F22: room for the fields' focus outline inside the scroll box */}
            <div>
              <p className="mb-2 text-sm font-semibold text-gray-700">Company {d.canSetCompany ? "" : "(set by the Company Admin)"}</p>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
                {[["leads", "New leads"], ["qualified", "Qualified"], ["ordersWon", "Orders won"], ["billed", "Billed ₹ (Pakka)"], ["collected", "Collected ₹"]].map(([k, l]) => (
                  <label key={k} className="space-y-1 text-xs text-gray-600"><span>{l}</span><Input type="number" min={0} disabled={!d.canSetCompany} value={co[k] ?? ""} onChange={(e) => setCo({ ...co, [k]: e.target.value })} /></label>
                ))}
              </div>
              {d.canSetCompany && <Button size="sm" className="mt-2" onClick={saveCompany}>Save company targets</Button>}
            </div>
            {d.canSetPeople && (
              <div>
                <p className="mb-2 text-sm font-semibold text-gray-700">Salespeople</p>
                <table className="w-full text-sm">
                  <thead><tr className="text-[11px] uppercase text-gray-500"><th className="text-left">Salesperson</th><th className="text-right">Orders won</th><th className="text-right">Billed ₹</th></tr></thead>
                  <tbody>
                    {rows.map((r) => {
                      const v = people[r.person] || { ordersWon: "", billed: "" };
                      const setV = (k) => (e) => setPeople({ ...people, [r.person]: { ...v, [k]: e.target.value } });
                      return <tr key={r.person}><td className="py-1">{r.name}</td><td className="py-1 pl-2"><Input type="number" min={0} value={v.ordersWon} onChange={setV("ordersWon")} /></td><td className="py-1 pl-2"><Input type="number" min={0} value={v.billed} onChange={setV("billed")} /></td></tr>;
                    })}
                  </tbody>
                </table>
                <p className="mt-1 text-xs text-gray-500">People with open leads or a target this month are listed.</p>
                <Button size="sm" className="mt-2" onClick={savePeople}>Save salespeople's targets</Button>
              </div>
            )}
            <div className="border-t pt-3"><Button size="sm" variant="outline" onClick={copy}>Copy last month's targets</Button></div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

const inr = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
const minText = (m) => (m == null ? "–" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const T = {
  newLeads: ["Leads that came in today (India time).", "Aaj aayi leads (India time)."],
  waiting: ["Open leads with an owner but no first contact yet (a note, call, meeting, stage or result change). \"Past the limit\": the Sales Head has already been told they are late.", "Woh open leads jinka owner hai par abhi tak pehla contact nahi hua (note, call, meeting, stage ya result). \"Limit paar\": Sales Head ko late hone ki bell ja chuki hai."],
  notAssigned: ["Open leads with no salesperson.", "Woh open leads jinka koi salesperson nahi."],
  followUps: ["Open leads whose next follow-up date is today / is already past.", "Woh open leads jinki next follow-up date aaj hai / nikal chuki hai."],
  quotes: ["Quotations sent from the ERP (different leads). Moving a stage has no date, so it is not counted here.", "ERP se bheje gaye quotation (alag-alag leads). Stage badalne ki date nahi hoti, isliye yahan nahi gina."],
  orders: ["Orders made from a lead (not cancelled or rejected).", "Lead se bane orders (cancel / reject nahi)."],
  collectedToday: ["Customer payments verified today.", "Aaj verify hue customer payments."],
  monthLeads: ["Leads created this month, against the same days of last month.", "Is mahine bani leads, pichhle mahine ke utne hi dinon se tulna."],
  qualified: ["Of this month's valid leads, the share already qualified (the funnel's step), against the same days of last month (in points). Leads lost as Junk Enquiry, Duplicate Leads or Invalid Contact Number are left out. A target counts all qualified leads.", "Is mahine ki valid leads mein se kitni qualified ho chuki (funnel wala step), pichhle mahine ke utne dinon se (points mein). Junk Enquiry, Duplicate Leads ya Invalid Contact Number mein lost leads bahar hain. Target saari qualified leads ginta hai."],
  billed: ["Pakka bills by bill date − approved returns: the same figure as the Company Admin's dashboard. Cash is never included.", "Bill date ke hisaab se Pakka bill − approved returns: Company Admin dashboard wala hi figure. Cash kabhi nahi juda."],
  collected: ["Customer payments verified this month.", "Is mahine verify hue customer payments."],
  lost: ["Leads marked lost this month, per reason (only leads marked since 8 Dec 2026 carry the date).", "Is mahine lost mark hui leads, reason ke hisaab se (sirf 8 Dec 2026 ke baad mark hui leads mein date hoti hai)."],
  team: ["Per salesperson: open leads now, and this month's median first response, quotations sent and orders won (counted for the lead's owner).", "Har salesperson: abhi ki open leads, aur is mahine ka median pehla response, bheje quotation aur jeete orders (lead ke owner ke naam)."],
  chart: ["New leads and orders won per month, the last 6 months. Counts only, no money.", "Pichhle 6 mahine, har mahine nayi leads aur jeete orders. Sirf ginti, paisa nahi."],
};

export default function FunnelDashboard({ stamp = 0 }) {
  const { hasFeatureAccess } = usePermissions();
  const { user } = useAuth();
  const [targetsOpen, setTargetsOpen] = useState(false);
  const setsTargets = ["Company Admin", "Sales Head", "Super Admin", "Superadmin"].includes(user?.role);
  const canLeads = hasFeatureAccess("sales", "leads", "view");
  const leadsTab = (tab) => (canLeads ? `/sales/leads?tab=${encodeURIComponent(tab)}` : undefined);
  const q = useQuery({ queryKey: ["sales-funnel", "dashboard", stamp], queryFn: () => apiRequest("GET", "/api/sales-funnel/dashboard"), staleTime: 60 * 1000 });
  if (q.isLoading) return <div className="h-64 animate-pulse rounded-xl bg-gray-100" />;
  if (q.isError) return <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{q.error?.message || "The dashboard could not be loaded."}</p>;
  const { today: t, month: m, team, chart, firstContactHours, targets: tg = {} } = q.data;
  const chartRows = chart.map((c) => ({ ...c, label: `${MONTHS[+c.month.slice(5, 7) - 1]} ${c.month.slice(2, 4)}` }));

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">Today</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tile icon={UserPlus} tone="blue" title="New leads" value={t.newLeads} text={T.newLeads} href={leadsTab("New Leads")} />
          <Tile icon={Hourglass} tone={t.pastLimit ? "red" : "amber"} title="Waiting for first contact" value={t.waitingFirstContact} sub={t.pastLimit ? `${t.pastLimit} past the ${firstContactHours} h limit` : "none past the limit"} text={T.waiting} href={leadsTab("All Active Leads")} />
          <Tile icon={UserX} tone="slate" title="Not assigned" value={t.notAssigned} text={T.notAssigned} href={leadsTab("Unassigned Leads")} />
          <Tile icon={CalendarClock} tone="purple" title="Follow-ups today" value={t.followUpsToday} text={T.followUps} href={leadsTab("Today's Follow-up")} />
          <Tile icon={AlertTriangle} tone={t.overdue ? "red" : "green"} title="Overdue follow-ups" value={t.overdue} text={T.followUps} href={leadsTab("Pending Follow-up")} />
          <Tile icon={Send} tone="blue" title="Quotations sent" value={t.quotationsSent} text={T.quotes} />
          <Tile icon={Trophy} tone="green" title="Orders won" value={t.ordersWon} text={T.orders} href={leadsTab("Won")} />
          <Tile icon={Wallet} tone="green" title="Collected" value={inr(t.collected)} text={T.collectedToday} />
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center gap-2">
          <p className="text-sm font-semibold uppercase tracking-wide text-gray-500">This month</p>
          {(tg.leads || tg.billed || tg.ordersWon) && <InfoTip text={TARGET_TIP} />}
          {setsTargets && <Button size="sm" variant="outline" className="ml-auto h-7 gap-1.5" onClick={() => setTargetsOpen(true)}><Flag className="h-3.5 w-3.5" />Targets</Button>}
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Tile icon={UserPlus} tone="blue" title="New leads" value={m.newLeads.cur} change={m.newLeads.change} sub={tsub(tg.leads)} text={T.monthLeads} />
          <Tile icon={BadgeCheck} tone="purple" title="Qualified" value={m.qualifiedPct.cur == null ? "–" : `${m.qualifiedPct.cur}%`} change={m.qualifiedPct.change} points sub={tg.qualified ? `${tg.qualified.achieved} · ${tsub(tg.qualified)}` : undefined} text={T.qualified} />
          <Tile icon={Send} tone="blue" title="Quotations sent" value={m.quotationsSent.cur} change={m.quotationsSent.change} text={T.quotes} />
          <Tile icon={Trophy} tone="green" title="Orders won" value={m.ordersWon.cur} change={m.ordersWon.change} sub={tsub(tg.ordersWon)} text={T.orders} />
          <Tile icon={FileText} tone="blue" title="Billed (Pakka)" value={inr(m.billed.cur)} change={m.billed.change} sub={tsub(tg.billed, true)} text={T.billed} />
          <Tile icon={Wallet} tone="green" title="Collected" value={inr(m.collected.cur)} change={m.collected.change} sub={tsub(tg.collected, true)} text={T.collected} />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2"><Users className="h-4 w-4 text-blue-600" /><p className="font-semibold text-gray-800">Team</p><InfoTip text={T.team} /></div>
          {team.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="bg-gray-50 text-[11px] uppercase text-gray-500">
                  {["Salesperson", "Open", "Overdue", "Today", "No date", "Not contacted", "First response (month)", "Quotations", "Orders", "Billed (month)"].map((h, i) => <th key={h} className={`px-2 py-1.5 ${i ? "text-right" : "text-left"}`}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {team.map((r) => (
                    <tr key={r.person} className="border-t border-gray-100">
                      <td className="px-2 py-1.5 font-medium">{r.name}</td>
                      <td className="px-2 text-right tabular-nums">{r.open}</td>
                      <td className={`px-2 text-right tabular-nums ${r.overdue ? "font-semibold text-red-600" : ""}`}>{r.overdue}</td>
                      <td className="px-2 text-right tabular-nums">{r.dueToday}</td>
                      <td className={`px-2 text-right tabular-nums ${r.noDate ? "text-amber-700" : ""}`}>{r.noDate}</td>
                      <td className={`px-2 text-right tabular-nums ${r.lateContact ? "font-semibold text-red-600" : r.notContacted ? "text-amber-700" : ""}`}>{r.notContacted}</td>
                      <td className="px-2 text-right tabular-nums">{r.responseCount ? `${minText(r.responseMedian)} (${r.responseCount})` : "–"}</td>
                      <td className="px-2 text-right tabular-nums">{r.quotations}</td>
                      <td className="px-2 text-right tabular-nums">{r.ordersWon}{r.targetOrders != null && <span className={`text-xs ${r.ordersWon >= r.targetOrders ? "text-emerald-600" : "text-gray-400"}`}> / {r.targetOrders}</span>}</td>
                      <td className="px-2 text-right tabular-nums">{r.billedMonth ? inr(r.billedMonth) : "–"}{r.targetBilled != null && <span className={`text-xs ${r.billedMonth >= r.targetBilled ? "text-emerald-600" : "text-gray-400"}`}> / {inr(r.targetBilled)}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-gray-400">No open leads.</p>}
        </div>
        <div className="space-y-5">
          <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="mb-2 flex items-center gap-2"><p className="font-semibold text-gray-800">Lost this month</p><InfoTip text={T.lost} /></div>
            {m.lostByReason.length ? (
              <table className="w-full text-sm"><tbody>{m.lostByReason.map((r) => <tr key={r.reason} className="border-t border-gray-100"><td className="py-1">{r.reason}</td><td className="text-right tabular-nums">{r.count}</td></tr>)}</tbody></table>
            ) : <p className="text-sm text-gray-400">None marked lost this month.</p>}
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="mb-2 flex items-center gap-2"><p className="font-semibold text-gray-800">Last 6 months</p><InfoTip text={T.chart} /></div>
            <div className="h-56" role="img" aria-label="New leads and orders won per month, last 6 months">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartRows} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f3" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="leads" name="New leads" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="ordersWon" name="Orders won" fill="#10b981" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <table className="sr-only"><tbody>{chartRows.map((c) => <tr key={c.month}><td>{c.label}</td><td>{c.leads} new leads</td><td>{c.ordersWon} orders won</td></tr>)}</tbody></table>
          </div>
        </div>
      </div>
      {setsTargets && <TargetsDialog open={targetsOpen} onClose={() => setTargetsOpen(false)} team={team} />}
    </div>
  );
}
