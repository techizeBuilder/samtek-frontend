// Feature 47 slice 3 (9 Dec 2026): Campaigns — the register, spend, and each campaign's figures for a period
// (spend, budget used, leads, qualified, won, Billed, CPL, qualified CPL, cost per order, ROAS).
// Server: /api/campaigns (routes/campaign.routes.js). Design: server/docs/client-features-2026-12/47-marketing-slice3-*.md
// Money is the Pakka side only (ROAS = Pakka billed ÷ spend). Spend is a marketing expense tied to the campaign.
import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { InfoTip, Tile } from "@/components/dashboard/DashboardKit";
import ReportFooter, { reportFooterText } from "@/components/dashboard/ReportFooter"; // feature 56
import { useLeadDiscipline } from "@/components/leads/leadDiscipline";
import { GST_STATES } from "@/lib/gstStates";
import { Megaphone, Plus, Download, Wallet, Target, Trophy, TrendingUp, Link2, Receipt, Pencil, Trash2, RefreshCw, Globe, CalendarDays } from "lucide-react";
// Feature 66 slice 2 (16 Dec 2026): Google Ads linked to campaigns — the Ads tab, the link dialog, the daily view.
import AdsTab from "@/components/marketing/AdsTab";
import GoogleLinkDialog from "@/components/marketing/GoogleLinkDialog";
import CampaignAdsDialog from "@/components/marketing/CampaignAdsDialog";
const GOOGLE_LINKABLE = ["Google Ads", "YouTube"];

const inr = (n) => (n == null ? "–" : `₹${Math.round(n).toLocaleString("en-IN")}`);
const roasText = (v) => (v == null ? "–" : `${v}×`);
const PERIODS = { month: "This month", lastMonth: "Last month", "3m": "Last 3 months", fy: "This financial year", custom: "From – to" };
const hotTitle = (r) => (r?.quality && r.leads ? `${r.quality.first.Hot} Hot of ${r.leads.toLocaleString("en-IN")} leads, ${r.quality.labelled.toLocaleString("en-IN")} labelled` : undefined); // feature 55
const STATUS_TONE = { Live: "bg-emerald-50 text-emerald-700", Planned: "bg-blue-50 text-blue-700", Paused: "bg-amber-50 text-amber-700", Ended: "bg-gray-100 text-gray-500" };
const STATES = GST_STATES.map((s) => s.name || s[1]).filter(Boolean);
const dayOf = (d) => (d ? new Date(new Date(d).getTime() + 5.5 * 3600000).toISOString().slice(0, 10) : "");

const T = {
  spend: ["Marketing expenses tied to a campaign, dated in the period. A month's spend counts whole, so early in a month the per-lead figures look high.", "Campaign se judi marketing expenses jo is period mein hain. Mahine ka poora spend gina jaata hai, isliye mahine ki shuruaat mein per-lead figure zyada dikhte hain."],
  cpl: ["Spend ÷ the campaign's leads created in the period (total: all spend ÷ all the period's leads).", "Spend ÷ campaign ki leads jo is period mein aayi (total: poora spend ÷ period ki saari leads)."],
  qcpl: ["Spend ÷ its qualified leads.", "Spend ÷ uski qualified leads."],
  hot: ["Leads whose first label from Sales was Hot (or Star Lead) ÷ the campaign's leads; leads lost as not qualified don't count as Hot. Hover a figure to see how many leads were labelled: if few were, the % says little.", "Jin leads ko Sales ne pehla label Hot (ya Star Lead) diya ÷ campaign ki leads; not qualified mein lost lead Hot nahi ginti. Figure par mouse le jaayein: kitni leads par label laga. Kam par laga ho to % ka matlab kam hai."], // feature 55
  cpo: ["Spend ÷ its won leads (an order made, or result Won).", "Spend ÷ uski won leads (order bana, ya result Won)."],
  roas: ["Pakka bills (Bill + GST) of its leads' orders ÷ spend. Cash is never included, so a deal with a cash part shows a lower return than the real one.", "Uski leads ke orders ke Pakka bill (Bill + GST) ÷ spend. Cash kabhi nahi juda, isliye cash wale deal mein return asal se kam dikhta hai."],
  budget: ["Spend ÷ (monthly budget × the months the period touches).", "Spend ÷ (monthly budget × period ke mahine)."],
  general: ["Marketing expenses with no campaign (e.g. a video shoot). Shown here; not in any campaign's figures.", "Bina campaign wali marketing expenses (jaise video shoot). Yahan dikhti hain; kisi campaign ke figure mein nahi."],
  google: ["Google Ads figures of the Google campaigns linked to this one, in the period, before GST. CTR = clicks ÷ impressions; CPC = Google's cost ÷ clicks; Google conv. = Google's own conversion count (not the ERP's leads). Google's cost is also in Spend, as locked \"Ads Cost\" entries.", "Is campaign se linked Google campaigns ke Google Ads figure, period ke, GST se pehle. CTR = clicks ÷ impressions; CPC = Google cost ÷ clicks; Google conv. = Google ka apna conversion count (ERP ki leads nahi). Google ka cost Spend mein bhi hai, locked \"Ads Cost\" entries ke roop mein."], // feature 66 slice 2
  link: ["Automatic: a lead whose source is the campaign's (and, if set, carries one of its ad ids), created within its dates. Two campaigns fitting equally → none (pick by hand on the lead). A campaign picked by hand is never changed. A lead's order and money count for the source and campaign the lead came with.", "Automatic: jis lead ka source campaign wala hai (aur ad id set ho to wahi id), aur jo campaign ki dates mein bani. Do campaign barabar fit hon → koi nahi (lead par haath se chunein). Haath se chuna campaign kabhi nahi badalta. Lead ka order aur paisa usi source aur campaign mein gina jaata hai jisse lead aayi thi."],
};

const exportCSV = (rows, filename, footer) => {
  if (!rows.length) return;
  const head = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const url = URL.createObjectURL(new Blob([[head.join(","), ...rows.map((r) => head.map((h) => esc(r[h])).join(",")), ...(footer ? ["", esc(footer)] : [])].join("\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = `${filename}.csv`; a.click(); URL.revokeObjectURL(url);
};

const sel = "h-9 w-full rounded-md border border-gray-200 bg-white px-2 text-sm";
const Field = ({ label, children }) => <label className="space-y-1 text-xs text-gray-600"><span>{label}</span>{children}</label>;

function CampaignForm({ open, onClose, campaign, meta, decides, owners = [], canOwner = false, me = "" }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const groups = useLeadDiscipline().data?.settings?.productGroups?.map((g) => g.name) || [];
  const init = () => campaign ? {
    platform: campaign.platform, product: campaign.product, region: campaign.region, objective: campaign.objective,
    startDate: dayOf(campaign.startDate), endDate: dayOf(campaign.endDate), monthlyBudget: campaign.monthlyBudget || "",
    source: campaign.match?.source || "", adIds: (campaign.match?.adIds || []).join(", "), notes: campaign.notes || "", paused: !!campaign.paused,
    owner: campaign.ownerId || "", agency: campaign.agency || "",
  } : { platform: "IndiaMART", product: "All products", region: "All India", objective: "Leads", startDate: dayOf(new Date()), endDate: "", monthlyBudget: "", source: "", adIds: "", notes: "", paused: false, owner: me, agency: "" };
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);
  // Feature 62: the agency running it (active agencies; a campaign keeps an exited one until changed).
  const agencies = useQuery({ queryKey: ["agency-options"], queryFn: () => apiRequest("GET", "/api/marketing/agencies/options"), enabled: open, staleTime: 60 * 1000, retry: false }).data?.agencies || [];
  React.useEffect(() => { if (open) setF(init()); }, [open, campaign?._id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const sources = meta?.sources || [];
  const save = async () => {
    setBusy(true);
    try {
      const body = { ...f, match: { source: f.source, adIds: f.adIds } };
      if (!canOwner) delete body.owner; // feature 53: only the Company Admin / Marketing Head pick the owner
      await apiRequest(campaign ? "PUT" : "POST", campaign ? `/api/campaigns/${campaign._id}` : "/api/campaigns", body);
      qc.invalidateQueries({ queryKey: ["campaigns"] });
      toast({ title: "Saved", description: "Campaign saved" });
      onClose();
    } catch (e) { toast({ title: "Not saved", description: e.message, variant: "destructive" }); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>{campaign ? "Edit campaign" : "New campaign"}</DialogTitle>
        <p className="text-xs text-gray-500">The name is built from platform, product, region, objective and start month (e.g. META_MASALA-SPICE_UP_LEADS_NOV-2026).</p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="Platform"><select className={sel} value={f.platform} onChange={set("platform")}>{(meta?.platforms || []).map((p) => <option key={p}>{p}</option>)}</select></Field>
          <Field label="Objective"><select className={sel} value={f.objective} onChange={set("objective")}>{(meta?.objectives || []).map((p) => <option key={p}>{p}</option>)}</select></Field>
          <Field label="Product"><select className={sel} value={f.product} onChange={set("product")}>{["All products", ...groups.filter((g) => g !== "All products"), ...(f.product && !groups.includes(f.product) && f.product !== "All products" ? [f.product] : [])].map((p) => <option key={p}>{p}</option>)}</select></Field>
          <Field label="Region"><select className={sel} value={f.region} onChange={set("region")}>{["All India", ...STATES].map((p) => <option key={p}>{p}</option>)}</select></Field>
          <Field label="Starts on"><Input type="date" value={f.startDate} onChange={set("startDate")} /></Field>
          <Field label="Ends on (empty = still running)"><Input type="date" value={f.endDate} min={f.startDate} onChange={set("endDate")} /></Field>
          <Field label={decides ? "Monthly budget (₹, optional)" : "Monthly budget (₹, optional): a new or changed budget waits for the Company Admin"}><Input type="number" min={0} value={f.monthlyBudget} onChange={set("monthlyBudget")} /></Field>
          <Field label="Its leads come with source">
            <Input list="campaign-sources" value={f.source} onChange={set("source")} placeholder="e.g. IndiaMART, Facebook Ads, Landing Page 1" />
            <datalist id="campaign-sources">{sources.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
          <div className="md:col-span-2">
            <Field label="Ad ids (optional, comma separated): Google Ads campaign id or name, Facebook form id or ad id. Set them when several campaigns share a source.">
              <Input value={f.adIds} onChange={set("adIds")} placeholder="e.g. 1234567890" />
            </Field>
          </div>
          <div className="md:col-span-2"><Field label="Notes"><Input value={f.notes} onChange={set("notes")} /></Field></div>
          <label className="flex items-center gap-2 text-sm text-gray-600"><input type="checkbox" checked={f.paused} onChange={set("paused")} />Paused</label>
          {/* Feature 53: the accountable person (the creator unless the Company Admin / Marketing Head picks someone). */}
          <Field label={canOwner ? "Owner" : "Owner (the Company Admin or Marketing Head changes it)"}>
            <select className={sel} value={f.owner} onChange={set("owner")} disabled={!canOwner}>
              {!f.owner && <option value="">{campaign ? campaign.ownerName || "–" : "Me"}</option>}
              {[...owners, ...(f.owner && !owners.some((o) => o.id === f.owner) ? [{ id: f.owner, name: campaign?.ownerName || "–", role: "" }] : [])].map((o) => <option key={o.id} value={o.id}>{o.name}{o.role ? ` (${o.role})` : ""}</option>)}
            </select>
          </Field>
          <Field label="Agency (if an agency runs it)">
            <select className={sel} value={f.agency || ""} onChange={set("agency")}>
              <option value="">None (our own)</option>
              {[...agencies, ...(f.agency && !agencies.some((a) => a.id === f.agency) ? [{ id: f.agency, name: campaign?.agencyName || "–" }] : [])].map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
        </div>
        {campaign?.editHistory?.length > 0 && (
          <div className="rounded-md bg-gray-50 p-2 text-xs text-gray-600">
            <p className="mb-1 font-semibold">Edit history</p>
            {campaign.editHistory.slice(-10).reverse().map((h, i) => (
              <p key={i}>{dayOf(h.at)} · {h.byName || "–"}: {(h.changes || []).join("; ")}</p>
            ))}
          </div>
        )}
        {campaign?.budgetHistory?.length > 0 && (
          <div className="rounded-md bg-gray-50 p-2 text-xs text-gray-600">
            <p className="mb-1 font-semibold">Budget history</p>
            {campaign.budgetHistory.slice(-6).reverse().map((h, i) => (
              <p key={i}>{dayOf(h.decidedAt || h.requestedAt)}: {inr(h.amount)} (was {inr(h.from)}) · {h.status}{h.reason ? ` · ${h.reason}` : ""} · asked by {h.requestedByName || "–"}{h.decidedByName ? `, decided by ${h.decidedByName}` : ""}</p>
            ))}
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function SpendForm({ campaign, onClose, meta }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const now = dayOf(new Date());
  const [f, setF] = useState({ amount: "", category: "Ads Cost", mode: "one", date: now, fromMonth: now.slice(0, 7), toMonth: now.slice(0, 7), notes: "" });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    try {
      const body = { amount: f.amount, category: f.category, notes: f.notes, ...(f.mode === "one" ? { date: f.date } : { fromMonth: f.fromMonth, toMonth: f.toMonth }) };
      const r = await apiRequest("POST", `/api/campaigns/${campaign._id}/spend`, body);
      qc.invalidateQueries({ queryKey: ["campaigns"] });
      toast({ title: "Spend added", description: `${r.expenses} expense${r.expenses === 1 ? "" : "s"}, ${inr(r.total)}` });
      onClose();
    } catch (e) { toast({ title: "Not saved", description: e.message, variant: "destructive" }); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!campaign} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogTitle>Add spend</DialogTitle>
        <p className="truncate text-xs text-gray-500">{campaign?.name}. Saved as a marketing expense of this campaign.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount (₹)"><Input type="number" min={0} value={f.amount} onChange={set("amount")} /></Field>
          <Field label="Category"><select className={sel} value={f.category} onChange={set("category")}>{(meta?.categories || ["Ads Cost"]).map((c) => <option key={c}>{c}</option>)}</select></Field>
          <div className="col-span-2 flex gap-4 text-sm">
            <label className="flex items-center gap-1.5"><input type="radio" checked={f.mode === "one"} onChange={() => setF({ ...f, mode: "one" })} />On one date</label>
            <label className="flex items-center gap-1.5"><input type="radio" checked={f.mode === "spread"} onChange={() => setF({ ...f, mode: "spread" })} />Spread over months (e.g. a yearly fee)</label>
          </div>
          {f.mode === "one" ? <Field label="Date"><Input type="date" value={f.date} onChange={set("date")} /></Field> : (
            <>
              <Field label="From month"><Input type="month" value={f.fromMonth} onChange={set("fromMonth")} /></Field>
              <Field label="To month"><Input type="month" value={f.toMonth} min={f.fromMonth} onChange={set("toMonth")} /></Field>
              <p className="col-span-2 text-xs text-gray-500">Split evenly, one expense per month (at most 24).</p>
            </>
          )}
          <div className="col-span-2"><Field label="Notes (optional)"><Input value={f.notes} onChange={set("notes")} /></Field></div>
        </div>
        <div className="flex justify-end gap-2 pt-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy || !(Number(f.amount) > 0)} onClick={save}>{busy ? "Saving…" : "Add spend"}</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function SpendList({ campaign, onClose }) {
  const q = useQuery({ queryKey: ["campaigns", "spend", campaign?._id], queryFn: () => apiRequest("GET", `/api/campaigns/${campaign._id}/spend`), enabled: !!campaign });
  return (
    <Dialog open={!!campaign} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>Spend: {campaign?.name}</DialogTitle>
        {q.isLoading ? <p className="text-sm text-gray-400">Loading…</p> : (
          <div className="max-h-[60vh] overflow-auto">
            <p className="mb-2 text-sm text-gray-600">{q.data?.total || 0} entries, {inr(q.data?.amount)} in all. Change or delete them on Marketing Expenses (entries from Google Ads change with Google).</p>
            <table className="w-full text-sm"><tbody>
              {(q.data?.expenses || []).map((e) => <tr key={e._id} className="border-t border-gray-100"><td className="py-1">{dayOf(e.date)}</td><td>{e.category}{e.ads?.extId && <span className="ml-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-[11px] text-blue-700" title={e.notes}>Google Ads, before GST</span>}</td><td className="text-right tabular-nums">{inr(e.amount)}</td><td className="pl-3 text-xs text-gray-500">{e.ads?.extId ? "Google Ads" : e.addedBy?.fullName || e.addedBy?.username || ""}</td></tr>)}
            </tbody></table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function Campaigns() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { hasFeatureAccess } = usePermissions();
  const isCA = user?.role === "Company Admin";
  const canAdd = isCA || hasFeatureAccess("marketing", "campaigns", "add");
  const canEdit = isCA || hasFeatureAccess("marketing", "campaigns", "edit");
  const canDelete = isCA || hasFeatureAccess("marketing", "campaigns", "delete");
  const [period, setPeriod] = useState("month");
  const today = dayOf(new Date());
  const [from, setFrom] = useState(today.slice(0, 8) + "01");
  const [to, setTo] = useState(today);
  const [form, setForm] = useState(null); // { campaign | null }
  const [spendFor, setSpendFor] = useState(null);
  const [listFor, setListFor] = useState(null);
  const [tab, setTab] = useState(() => (new URLSearchParams(window.location.search).get("tab") === "ads" ? "ads" : "campaigns")); // feature 66 slice 2: campaigns | ads (slice 3: ?tab=ads from the dashboard)
  const [googleFor, setGoogleFor] = useState(null);
  const [dailyFor, setDailyFor] = useState(null);
  const pq = period === "custom" ? `period=custom&from=${from}&to=${to}` : `period=${period}`;
  const reg = useQuery({ queryKey: ["campaigns", "list"], queryFn: () => apiRequest("GET", "/api/campaigns") });
  const res = useQuery({ queryKey: ["campaigns", "results", pq], queryFn: () => apiRequest("GET", `/api/campaigns/results?${pq}`) });
  const meta = useQuery({ queryKey: ["campaigns", "sources"], queryFn: () => apiRequest("GET", "/api/campaigns/sources"), staleTime: 5 * 60 * 1000 }).data;
  // Feature 53: owners and the Owner filter (All / Mine / a person).
  const owners = useQuery({ queryKey: ["campaigns", "owners"], queryFn: () => apiRequest("GET", "/api/campaigns/owners"), staleTime: 5 * 60 * 1000 }).data?.owners || [];
  const canOwner = ["Company Admin", "Super Admin", "Superadmin", "Marketing Head"].includes(user?.role);
  const myId = String(user?._id || user?.id || "");
  const [ownerFilter, setOwnerFilter] = useState("");
  const byId = useMemo(() => new Map((res.data?.rows || []).map((r) => [r.key, r])), [res.data]);
  const k = res.data?.kpis || {};
  const noCampaign = (res.data?.rows || []).find((r) => r.key === "none");
  // Feature 66 slice 2: the Google columns show when reporting is on or any campaign is linked.
  const adsBy = res.data?.ads?.byCampaign || {};
  const adsOn = !!res.data?.ads?.on || Object.keys(adsBy).length > 0;
  const gCols = adsOn ? ["Impr.", "Clicks", "CTR", "CPC", "Google conv."] : [];
  const allCampaigns = reg.data?.campaigns || [];
  const campaigns = !ownerFilter ? allCampaigns : allCampaigns.filter((c) => c.ownerId === (ownerFilter === "mine" ? myId : ownerFilter));

  // Feature 56: the line under the page and at the end of the CSV.
  const footer = { at: res.dataUpdatedAt, period: res.data?.period, filters: [["Owner", ownerFilter && (ownerFilter === "mine" ? user?.fullName || user?.username || "mine" : owners.find((o) => o.id === ownerFilter)?.name || "one person")]] };

  // Feature 47 slice 4: a waiting budget — the Company Admin approves / rejects; the asker (or an editor) withdraws.
  const decide = async (c, what) => {
    let reason;
    if (what === "reject") { reason = window.prompt(`Why is ${inr(c.budgetRequest.amount)} a month not approved?`); if (!reason) return; }
    try {
      await apiRequest("POST", `/api/campaigns/${c._id}/budget/${what}`, reason ? { reason } : {});
      qc.invalidateQueries({ queryKey: ["campaigns"] });
      toast({ title: what === "approve" ? "Budget approved" : what === "reject" ? "Budget not approved" : "Budget change withdrawn" });
    } catch (e) { toast({ title: "Not done", description: e.message, variant: "destructive" }); }
  };
  const link = async (c) => {
    try {
      const r = await apiRequest("POST", `/api/campaigns/${c._id}/link`);
      qc.invalidateQueries({ queryKey: ["campaigns"] });
      toast({ title: "Past leads linked", description: `${r.linked} linked${r.ambiguous ? `; ${r.ambiguous} fit another campaign too (pick those by hand)` : ""}.` });
    } catch (e) { toast({ title: "Not linked", description: e.message, variant: "destructive" }); }
  };
  const remove = async (c) => {
    if (!window.confirm(`Delete ${c.name}? Its leads lose the link.`)) return;
    try { await apiRequest("DELETE", `/api/campaigns/${c._id}`); qc.invalidateQueries({ queryKey: ["campaigns"] }); toast({ title: "Deleted" }); }
    catch (e) { toast({ title: "Not deleted", description: e.message, variant: "destructive" }); }
  };
  const csv = () => exportCSV(campaigns.map((c) => { const r = byId.get(String(c._id)) || {}; return {
    Campaign: c.name, Owner: c.ownerName || "", Agency: c.agencyName || "", Platform: c.platform, Status: c.status, Starts: dayOf(c.startDate), Ends: dayOf(c.endDate), "Monthly budget": c.monthlyBudget || "",
    Spend: r.spend ?? 0, "Budget used %": r.budgetUsed ?? "", Leads: r.leads || 0, Qualified: r.qualified || 0, "Hot %": r.hotPct ?? "", "Hot leads": r.quality?.first?.Hot ?? "", "Labelled leads": r.quality?.labelled ?? "", Won: r.won || 0, "Billed (Pakka)": Math.round(r.billed || 0),
    CPL: r.cpl ?? "", "Qualified CPL": r.qualifiedCpl ?? "", "Cost per order": r.costPerOrder ?? "", ROAS: r.roas ?? "",
    ...(adsOn ? (() => { const a = adsBy[String(c._id)]; return { "Google cost (before GST)": a?.cost ?? "", Impressions: a?.impressions ?? "", Clicks: a?.clicks ?? "", "CTR %": a?.ctr ?? "", CPC: a?.cpc ?? "", "Google conversions": a?.conversions ?? "" }; })() : {}) };
  }), "campaigns", res.data ? reportFooterText(footer) : "");

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900"><Megaphone className="h-6 w-6 text-blue-600" />Campaigns</h1>
          <p className="text-sm text-gray-500">What each campaign cost, and the leads and orders it brought. Money is the Pakka side only.</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-8 rounded-md border border-gray-300 bg-white px-2 text-sm" aria-label="Period">{Object.entries(PERIODS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          {period === "custom" && <><input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-8 rounded-md border border-gray-300 px-2 text-sm" /><input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} className="h-8 rounded-md border border-gray-300 px-2 text-sm" /></>}
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => qc.invalidateQueries({ queryKey: ["campaigns"] })}><RefreshCw className="h-4 w-4" />Refresh</Button>
          <Button size="sm" variant="outline" className="gap-1.5" onClick={csv}><Download className="h-4 w-4" />CSV</Button>
          {canAdd && <Button size="sm" className="gap-1.5" onClick={() => setForm({ campaign: null })}><Plus className="h-4 w-4" />New campaign</Button>}
        </div>
      </div>

      <div className="flex gap-1 border-b border-gray-200">
        {[["campaigns", "Campaigns"], ["ads", "Ads"]].map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${tab === k ? "border-blue-600 font-semibold text-blue-700" : "border-transparent text-gray-500 hover:text-gray-800"}`}>{l}</button>)}
      </div>

      {tab === "ads" ? <AdsTab pq={pq} campaigns={allCampaigns} canEdit={canEdit} /> : (<>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tile icon={Wallet} tone="blue" title="Spend" value={inr(k.spend || 0)} text={T.spend} />
        <Tile icon={Target} tone="purple" title="Cost per lead" value={inr(k.cpl)} sub={res.data ? `${res.data.funnel.leads.toLocaleString("en-IN")} leads` : ""} text={T.cpl} />
        <Tile icon={Trophy} tone="green" title="Cost per order" value={inr(k.costPerOrder)} text={T.cpo} />
        <Tile icon={TrendingUp} tone="green" title="ROAS" value={roasText(k.roas)} text={T.roas} />
        <Tile icon={Receipt} tone="slate" title="Other marketing cost" value={inr(res.data?.generalSpend || 0)} sub="no campaign" text={T.general} />
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center gap-2"><p className="font-semibold text-gray-800">Campaigns</p><InfoTip text={T.link} />
          <select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} className="ml-auto h-8 rounded-md border border-gray-300 bg-white px-2 text-sm" aria-label="Owner">
            <option value="">All owners</option><option value="mine">Mine</option>
            {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </div>
        {reg.isLoading || res.isLoading ? <div className="h-40 animate-pulse rounded bg-gray-100" /> : !campaigns.length ? (
          <p className="py-6 text-center text-sm text-gray-500">No campaign yet.{canAdd ? " Start with IndiaMART: platform IndiaMART, source IndiaMART, its yearly fee as spend spread over the months." : ""}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50 text-[11px] uppercase text-gray-500">
                {["Campaign", "Budget / month", "Spend", "Budget used", "Leads", "Qualified", "Hot %", "Won", "Billed", "CPL", "Qualified CPL", "Cost per order", "ROAS", ...gCols, ""].map((h, i) => <th key={i} className={`px-2 py-1.5 ${i ? "text-right" : "text-left"}`}>{h}{h === "ROAS" && <InfoTip text={T.roas} />}{h === "Hot %" && <InfoTip text={T.hot} />}{h === "Impr." && <InfoTip text={T.google} />}</th>)}
              </tr></thead>
              <tbody>
                {campaigns.map((c) => {
                  const r = byId.get(String(c._id)) || {};
                  const g = adsBy[String(c._id)]; // feature 66 slice 2
                  return (
                    <tr key={c._id} className="border-t border-gray-100 align-top">
                      <td className="px-2 py-2">
                        <p className="font-medium text-gray-900">{c.name}</p>
                        {c.ownerName && <p className="text-[11px] text-gray-500">Owner: {c.ownerName}</p>}
                        {c.agencyName && <p className="text-[11px] text-gray-500">Agency: {c.agencyName}</p>}
                        {g?.linked > 0 && <p className="text-[11px] text-blue-700">Google: {g.linked} linked</p>}
                        <p className="text-xs text-gray-500"><span className={`mr-1.5 rounded px-1.5 py-0.5 ${STATUS_TONE[c.status] || ""}`}>{c.status}</span>{c.platform} · source "{c.match?.source}"{c.match?.adIds?.length ? ` · ad ids ${c.match.adIds.join(", ")}` : ""} · {dayOf(c.startDate)} → {c.endDate ? dayOf(c.endDate) : "running"}</p>
                      </td>
                      <td className="px-2 text-right tabular-nums">
                        {c.monthlyBudget ? inr(c.monthlyBudget) : "–"}
                        {c.budgetRequest?.status === "pending" && (
                          <div className="mt-1 whitespace-nowrap text-[11px]">
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700" title={`Asked by ${c.budgetRequest.requestedByName || "someone"}`}>{inr(c.budgetRequest.amount)} waiting</span>
                            {isCA && <><button type="button" className="ml-1 text-emerald-700 hover:underline" onClick={() => decide(c, "approve")}>Approve</button><button type="button" className="ml-1 text-red-600 hover:underline" onClick={() => decide(c, "reject")}>Reject</button></>}
                            {!isCA && canEdit && <button type="button" className="ml-1 text-gray-600 hover:underline" onClick={() => decide(c, "withdraw")}>Withdraw</button>}
                          </div>
                        )}
                      </td>
                      <td className="px-2 text-right tabular-nums">{inr(r.spend || 0)}</td>
                      <td className={`px-2 text-right tabular-nums ${r.budgetUsed > 100 ? "font-semibold text-red-600" : ""}`}>{r.budgetUsed == null ? "–" : `${r.budgetUsed}%`}</td>
                      {[r.leads, r.qualified].map((v, i) => <td key={i} className="px-2 text-right tabular-nums">{(v || 0).toLocaleString("en-IN")}</td>)}
                      <td className="px-2 text-right tabular-nums" title={hotTitle(r)}>{r.hotPct == null ? "–" : `${r.hotPct}%`}</td>
                      <td className="px-2 text-right tabular-nums">{(r.won || 0).toLocaleString("en-IN")}</td>
                      <td className="px-2 text-right tabular-nums">{r.billed ? inr(r.billed) : "–"}</td>
                      <td className="px-2 text-right tabular-nums">{inr(r.cpl)}</td>
                      <td className="px-2 text-right tabular-nums">{inr(r.qualifiedCpl)}</td>
                      <td className="px-2 text-right tabular-nums">{inr(r.costPerOrder)}</td>
                      <td className="px-2 text-right font-semibold tabular-nums">{roasText(r.roas)}</td>
                      {adsOn && (g ? <>{[g.impressions, g.clicks].map((v, i) => <td key={i} className="px-2 text-right tabular-nums">{(v || 0).toLocaleString("en-IN")}</td>)}<td className="px-2 text-right tabular-nums">{g.ctr == null ? "–" : `${g.ctr}%`}</td><td className="px-2 text-right tabular-nums">{g.cpc == null ? "–" : `₹${g.cpc.toLocaleString("en-IN")}`}</td><td className="px-2 text-right tabular-nums">{(g.conversions || 0).toLocaleString("en-IN")}</td></> : gCols.map((h) => <td key={h} className="px-2 text-right text-gray-400">–</td>))}
                      <td className="whitespace-nowrap px-2 text-right">
                        {canEdit && <Button size="sm" variant="ghost" title="Add spend" onClick={() => setSpendFor(c)}><Wallet className="h-4 w-4" /></Button>}
                        <Button size="sm" variant="ghost" title="Spend list" onClick={() => setListFor(c)}><Receipt className="h-4 w-4" /></Button>
                        {canEdit && <Button size="sm" variant="ghost" title="Link past leads" onClick={() => link(c)}><Link2 className="h-4 w-4" /></Button>}
                        {GOOGLE_LINKABLE.includes(c.platform) && (adsOn || g) && <Button size="sm" variant="ghost" title="Google campaigns (link Google Ads)" onClick={() => setGoogleFor(c)}><Globe className="h-4 w-4" /></Button>}
                        {g?.linked > 0 && <Button size="sm" variant="ghost" title="Google Ads day by day" onClick={() => setDailyFor(c)}><CalendarDays className="h-4 w-4" /></Button>}
                        {canEdit && <Button size="sm" variant="ghost" title="Edit" onClick={() => setForm({ campaign: c })}><Pencil className="h-4 w-4" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" title="Delete (only with no spend)" className="text-red-600" onClick={() => remove(c)}><Trash2 className="h-4 w-4" /></Button>}
                      </td>
                    </tr>
                  );
                })}
                {noCampaign && (
                  <tr className="border-t border-gray-100 text-gray-500">
                    <td className="px-2 py-2">No campaign <span className="text-xs">(pick by hand on the lead)</span></td>
                    <td /><td /><td />
                    {[noCampaign.leads, noCampaign.qualified].map((v, i) => <td key={i} className="px-2 text-right tabular-nums">{(v || 0).toLocaleString("en-IN")}</td>)}
                    <td className="px-2 text-right tabular-nums" title={hotTitle(noCampaign)}>{noCampaign.hotPct == null ? "–" : `${noCampaign.hotPct}%`}</td>
                    <td className="px-2 text-right tabular-nums">{(noCampaign.won || 0).toLocaleString("en-IN")}</td>
                    <td className="px-2 text-right tabular-nums">{noCampaign.billed ? inr(noCampaign.billed) : "–"}</td>
                    <td colSpan={5 + gCols.length} />
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {res.data && <ReportFooter {...footer} />}
      </>)}
      <GoogleLinkDialog campaign={googleFor} canEdit={canEdit} onClose={() => setGoogleFor(null)} />
      <CampaignAdsDialog campaign={dailyFor} onClose={() => setDailyFor(null)} />
      <CampaignForm open={!!form} campaign={form?.campaign || null} meta={meta} decides={isCA || ["Super Admin", "Superadmin"].includes(user?.role)} owners={owners} canOwner={canOwner} me={myId} onClose={() => setForm(null)} />
      <SpendForm campaign={spendFor} meta={meta} onClose={() => setSpendFor(null)} />
      <SpendList campaign={listFor} onClose={() => setListFor(null)} />
    </div>
  );
}
