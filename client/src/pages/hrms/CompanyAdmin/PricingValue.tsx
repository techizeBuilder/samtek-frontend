/** @format */
import ProductName from '@/components/products/ProductName'; // feature 68: name, variant under it
import { productLabel, variantOf } from '@/lib/productLabel'; // feature 68: one line in sentences
import { useEffect, useState } from "react";
import axios from "axios";
import { Percent, Save, Search, ShieldCheck, X } from "lucide-react";
import { toast } from "../../Alert/Toast";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/useAuth";

// Feature 43 (2 Dec 2026): the product's customer warranty, set by the Company Admin only.
// docs/client-features-2026-12/43-product-warranty-logic.md
const WARRANTY_TYPES = [
  { value: "Comprehensive", label: "Comprehensive" },
  { value: "Parts Only", label: "Parts only (labour charged)" },
  { value: "Labor Only", label: "Labour only (parts charged)" },
];
const typeShort = (t?: string) => (t === "Parts Only" ? "Parts only" : t === "Labor Only" ? "Labour only" : "Comprehensive");
interface Warranty { period?: number; type?: string; terms?: string; setAt?: string | null }
const warrantyText = (w?: Warranty) => {
  const months = Number.isInteger(w?.period) ? (w!.period as number) : 12;
  return months === 0 ? "No warranty" : `${months} mo · ${typeShort(w?.type)}`;
};

const API_BASE = import.meta.env.VITE_API_URL || "/api";

interface PricingItem {
  _id: string;
  code: string;
  name: string;
  category?: string;
  subCategory?: string;
  unit?: string;
  costSource: "Manual" | "BOM" | "Purchase";
  stdCost?: number;
  purchaseCost?: number;
  mrp?: number;
  salePrice?: number;
  profitPercent?: number | null;
  discountPercent?: number | null;
  billAmountPercent?: number | null;
  warranty?: Warranty;
}

/** Feature 43: set one product's warranty (months, type, terms). */
function WarrantyDialog({ item, onClose, onSaved }: { item: PricingItem; onClose: () => void; onSaved: (it: PricingItem) => void }) {
  const token = localStorage.getItem("token");
  const w = item.warranty || {};
  const [months, setMonths] = useState(String(Number.isInteger(w.period) ? w.period : 12));
  const [type, setType] = useState(w.type || "Comprehensive");
  const [terms, setTerms] = useState(w.terms || "");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const res = await axios.put(`${API_BASE}/pricing-value/items/${item._id}/warranty`, { months: months === "" ? null : Number(months), type, terms },
        { headers: { Authorization: `Bearer ${token}` } });
      onSaved(res.data.item);
      toast({ type: "success", title: "Warranty saved", message: `${item.code}: ${warrantyText(res.data.item.warranty)}` });
    } catch (err: any) {
      toast({ type: "error", title: "Not saved", message: err?.response?.data?.message || "Could not save the warranty" });
    } finally { setSaving(false); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Warranty</h2>
            <p className="text-sm text-gray-500">{item.code} · {item.name}</p>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-gray-700">Months</span>
          <input type="number" min={0} max={120} step={1} value={months} onChange={(e) => setMonths(e.target.value)}
            className="w-32 rounded-lg border border-gray-300 px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-orange-400" />
          <span className="block text-xs text-gray-500">0 = no warranty. Counted from delivery ("Reached Safely").</span>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-gray-700">What it covers</span>
          <select value={type} onChange={(e) => setType(e.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5">
            {WARRANTY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-gray-700">Terms <span className="font-normal text-gray-400">(optional)</span></span>
          <textarea value={terms} onChange={(e) => setTerms(e.target.value)} rows={3} maxLength={500} placeholder="e.g. Wear parts and mishandling not covered"
            className="w-full rounded-lg border border-gray-300 px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-orange-400" />
        </label>
        <p className="text-xs text-gray-500">Applies to deals won from now on. A deal already won keeps the warranty agreed then.</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button type="button" onClick={save} disabled={saving} className="flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-orange-600 disabled:opacity-50">
            <Save className="h-3.5 w-3.5" />{saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

const money = (n?: number) =>
  n != null ? `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "—";

const resolvedCost = (item: PricingItem) => {
  if (item.costSource === "BOM") return item.stdCost || 0;
  if (item.costSource === "Purchase") return item.purchaseCost || 0;
  return null; // cost not resolved yet — R&D's manual mrp/salePrice stand
};

export default function PricingValue() {
  const token = localStorage.getItem("token");
  const { hasFeatureAccess } = usePermissions();
  const canEdit = hasFeatureAccess("hrms", "pricingValue", "edit");
  // Feature 43: only the Company Admin sets warranty (the server checks the same).
  const { user } = useAuth() as any;
  const canSetWarranty = ["Company Admin", "Super Admin", "Superadmin"].includes(user?.role);
  const [warrantyItem, setWarrantyItem] = useState<PricingItem | null>(null);

  const [items, setItems] = useState<PricingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, pages: 1 });
  const [drafts, setDrafts] = useState<Record<string, { profitPercent: string; discountPercent: string; billAmountPercent: string }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const fetchItems = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${API_BASE}/pricing-value/items`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { page, limit: 20, ...(search.trim() && { search: search.trim() }) },
      });
      const list: PricingItem[] = res.data?.items || [];
      setItems(list);
      setPagination(res.data?.pagination || { page: 1, limit: 20, total: list.length, pages: 1 });
      const nextDrafts: Record<string, { profitPercent: string; discountPercent: string; billAmountPercent: string }> = {};
      list.forEach((it) => {
        nextDrafts[it._id] = {
          profitPercent: it.profitPercent != null ? String(it.profitPercent) : "",
          discountPercent: it.discountPercent != null ? String(it.discountPercent) : "",
          billAmountPercent: it.billAmountPercent != null ? String(it.billAmountPercent) : "10",
        };
      });
      setDrafts(nextDrafts);
    } catch {
      toast({ type: "error", title: "Error", message: "Failed to load items" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchItems(); }, [page, search]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const setDraft = (id: string, field: "profitPercent" | "discountPercent" | "billAmountPercent", value: string) => {
    setDrafts((d) => ({ ...d, [id]: { ...d[id], [field]: value } }));
  };

  const saveItem = async (item: PricingItem) => {
    const draft = drafts[item._id];
    setSavingId(item._id);
    try {
      const res = await axios.put(
        `${API_BASE}/pricing-value/items/${item._id}`,
        {
          profitPercent: draft.profitPercent === "" ? null : Number(draft.profitPercent),
          discountPercent: draft.discountPercent === "" ? null : Number(draft.discountPercent),
          billAmountPercent: draft.billAmountPercent === "" ? null : Number(draft.billAmountPercent),
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const updated: PricingItem = res.data?.item;
      setItems((prev) => prev.map((it) => (it._id === item._id ? updated : it)));
      setDrafts((d) => ({
        ...d,
        [item._id]: {
          profitPercent: updated.profitPercent != null ? String(updated.profitPercent) : "",
          discountPercent: updated.discountPercent != null ? String(updated.discountPercent) : "",
          billAmountPercent: updated.billAmountPercent != null ? String(updated.billAmountPercent) : "10",
        },
      }));
      toast({ type: "success", title: "Saved", message: `Pricing updated for ${item.code}` });
    } catch (err: any) {
      toast({ type: "error", title: "Save Failed", message: err?.response?.data?.message || "Could not save pricing" });
    } finally {
      setSavingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin w-8 h-8 border-4 border-orange-400 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* ── Page Header ─────────────────────────────────────────────────── */}
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Pricing Value</h1>
        <p className="text-sm text-gray-500 mt-0.5">Company Admin / Pricing Value</p>
      </div>

      {/* ── Explanation ──────────────────────────────────────────────────── */}
      <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-8 h-8 bg-amber-100 rounded-lg flex items-center justify-center">
            <Percent className="w-4 h-4 text-amber-600" />
          </div>
          <h3 className="font-semibold text-gray-700 text-sm">Pricing Rules — per Item</h3>
        </div>
        <p className="text-xs text-gray-500">
          Only items your company actually sells are shown here — the same list that appears in the
          "Product / Service Required" dropdown when Sales adds a new Lead.
          Once an item's real cost is known — from its Bill of Materials (once built) or an actual purchase
          price (once purchased) — MRP and Sale Price are calculated automatically using{" "}
          <span className="font-medium text-gray-700">that item's own</span> Profit%/Discount%:
          MRP = Cost + Profit%, Sale Price = Cost − Discount%. Items with no Profit%/Discount% set are treated
          as 0% — MRP and Sale Price simply show cost.{" "}
          <span className="font-medium text-gray-700">Bill Amount %</span> controls the Sales Order Form: for
          this item, the Bill Amt entered there must exceed its BOM material cost by more than this percent
          (default 10%).{" "}
          <span className="font-medium text-gray-700">Warranty</span> is set here by the Company Admin: months (0 = none),
          what it covers, and terms. Sales sees it at Deal Won, the deal keeps it, and the machine's warranty runs from delivery.
          "(default)" means it was never set: 12 months, Comprehensive.
        </p>
      </div>

      {/* ── Items Table — no separate scroll region here; this rides the
           page's own single scroll (the layout's <main overflow-auto>).
           Search bar + column headers stick together as one unit, using
           position:sticky against that same page scroll. ────────────── */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-x-auto relative">
        {/* ── Sticky Search Bar ───────────────────────────────────────── */}
        <div className="sticky top-0 z-20 bg-white border-b border-gray-100 px-4 h-16 flex items-center rounded-t-2xl">
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by item code or name..."
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent"
            />
          </div>
        </div>

        {items.length === 0 ? (
          <p className="text-sm text-gray-400 italic p-6 text-center">
            {pagination.total === 0 && !search
              ? "No sellable items found. Items appear here once added to Inventory as type \"Product\"."
              : "No items match your search."}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky top-16 z-10 bg-gray-50 text-xs text-gray-500 uppercase">
              <tr>
                <th className="px-2 py-3 text-left">Item Code</th>
                <th className="px-2 py-3 text-left">Item Name</th>
                <th className="px-2 py-3 text-right">Cost</th>
                <th className="px-2 py-3 text-center">Profit %</th>
                <th className="px-2 py-3 text-center">Discount %</th>
                <th className="px-2 py-3 text-center">Bill Amount %</th>
                <th className="px-2 py-3 text-right">MRP</th>
                <th className="px-2 py-3 text-right">Sale Price (MSP)</th>
                <th className="px-2 py-3 text-left">Warranty</th>
                <th className="px-2 py-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const cost = resolvedCost(item);
                const draft = drafts[item._id] || { profitPercent: "", discountPercent: "", billAmountPercent: "10" };
                return (
                  <tr key={item._id} className="border-t border-gray-100">
                    <td className="px-2 py-3 font-medium text-gray-800">{item.code}</td>
                    <td className="px-2 py-3 text-gray-600">
                      <ProductName item={item} nameClassName="text-gray-600" subClassName="text-xs text-gray-500" />
                      {!cost && (
                        <span className="block text-[11px] text-gray-400 italic mt-0.5">
                          Cost not resolved yet — MRP/Sale Price will update once known
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-3 text-right text-gray-600">{cost != null ? money(cost) : "—"}</td>
                    <td className="px-2 py-3">
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        placeholder="0"
                        value={draft.profitPercent}
                        onChange={(e) => setDraft(item._id, "profitPercent", e.target.value)}
                        disabled={!canEdit}
                        className="w-16 border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-orange-400 disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </td>
                    <td className="px-2 py-3">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        placeholder="0"
                        value={draft.discountPercent}
                        onChange={(e) => setDraft(item._id, "discountPercent", e.target.value)}
                        disabled={!canEdit}
                        className="w-16 border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-orange-400 disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </td>
                    <td className="px-2 py-3">
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        placeholder="10"
                        value={draft.billAmountPercent}
                        onChange={(e) => setDraft(item._id, "billAmountPercent", e.target.value)}
                        disabled={!canEdit}
                        className="w-16 border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-orange-400 disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </td>
                    <td className="px-2 py-3 text-right font-medium text-gray-800">{money(item.mrp)}</td>
                    <td className="px-2 py-3 text-right font-medium text-gray-800">{money(item.salePrice)}</td>
                    <td className="px-2 py-3">
                      <button type="button" disabled={!canSetWarranty} onClick={() => setWarrantyItem(item)}
                        title={canSetWarranty ? "Set this product's warranty" : "Set by the Company Admin"}
                        className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs ${canSetWarranty ? "hover:bg-orange-50" : "cursor-default"} ${item.warranty?.setAt ? "font-medium text-gray-800" : "text-gray-400"}`}>
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                        {warrantyText(item.warranty)}
                        {!item.warranty?.setAt && <span className="italic">(default)</span>}
                      </button>
                    </td>
                    <td className="px-2 py-3 text-center">
                      {canEdit && (
                        <button
                          onClick={() => saveItem(item)}
                          disabled={savingId === item._id}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-500 text-white rounded-lg text-xs font-medium hover:bg-orange-600 transition disabled:opacity-50 mx-auto"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingId === item._id ? "Saving…" : "Save"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {pagination.pages > 1 && (
          <div className="border-t border-gray-100 px-4 py-3 flex items-center justify-center gap-4">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={pagination.page <= 1}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-xs text-gray-500">
              Page {pagination.page} of {pagination.pages} ({pagination.total} items)
            </span>
            <button
              onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
              disabled={pagination.page >= pagination.pages}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        )}
      </div>
      {warrantyItem && (
        <WarrantyDialog item={warrantyItem} onClose={() => setWarrantyItem(null)}
          onSaved={(updated) => { setItems((prev) => prev.map((it) => (it._id === updated._id ? updated : it))); setWarrantyItem(null); }} />
      )}
    </div>
  );
}
