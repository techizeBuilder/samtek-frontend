import React, { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { usePermissions } from '@/hooks/usePermissions';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Wrench, Package, Cog, Search, Save, IndianRupee, Boxes, Layers, Puzzle, Timer, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react';
import ProductName from '@/components/products/ProductName';

// Purchase > Inventory — three read views over the same Item collection R&D
// uses (Inventory / Product Master / Motor Master), bucketed by productKind,
// restricted here to items flagged purchase:true. Purchase's only job on
// this screen is to set/update each item's purchaseCost.
const TABS = [
  {
    key: 'raw-material',
    label: 'Tools & Raw Material',
    productKind: 'none',
    icon: Wrench,
    accent: {
      trigger: 'data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 data-[state=active]:shadow-sm',
      chip: 'bg-blue-100 text-blue-700',
      ring: 'focus:ring-blue-400',
      button: 'bg-blue-600 hover:bg-blue-700',
    },
    emptyHint: 'Raw material & tool items appear here once added to Inventory with "Purchase" enabled.',
  },
  {
    key: 'product-master',
    label: 'Product Master',
    productKind: 'Machine',
    icon: Package,
    accent: {
      trigger: 'data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700 data-[state=active]:shadow-sm',
      chip: 'bg-purple-100 text-purple-700',
      ring: 'focus:ring-purple-400',
      button: 'bg-purple-600 hover:bg-purple-700',
    },
    emptyHint: 'Purchasable machines from Product Master will appear here.',
  },
  {
    key: 'motor-master',
    label: 'Motor Master',
    productKind: 'Motor',
    icon: Cog,
    accent: {
      trigger: 'data-[state=active]:bg-amber-50 data-[state=active]:text-amber-700 data-[state=active]:shadow-sm',
      chip: 'bg-amber-100 text-amber-700',
      ring: 'focus:ring-amber-400',
      button: 'bg-amber-600 hover:bg-amber-700',
    },
    emptyHint: 'Purchasable motors from Motor Master will appear here.',
  },
  // Make or buy (2026-10-28): Child Parts / Sub Child Parts R&D switched to
  // bought — Accounts enters an estimated vendor price here before the first
  // purchase ("price pending" until then).
  {
    key: 'child-part',
    label: 'Child Part',
    productKind: 'ChildPart',
    icon: Layers,
    accent: {
      trigger: 'data-[state=active]:bg-teal-50 data-[state=active]:text-teal-700 data-[state=active]:shadow-sm',
      chip: 'bg-teal-100 text-teal-700',
      ring: 'focus:ring-teal-400',
      button: 'bg-teal-600 hover:bg-teal-700',
    },
    emptyHint: 'Child Parts R&D marks as bought from a vendor appear here.',
  },
  {
    key: 'sub-child-part',
    label: 'Sub Child Part',
    productKind: 'SubChildPart',
    icon: Puzzle,
    accent: {
      trigger: 'data-[state=active]:bg-rose-50 data-[state=active]:text-rose-700 data-[state=active]:shadow-sm',
      chip: 'bg-rose-100 text-rose-700',
      ring: 'focus:ring-rose-400',
      button: 'bg-rose-600 hover:bg-rose-700',
    },
    emptyHint: 'Sub Child Parts R&D marks as bought from a vendor appear here.',
  },
];

const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

// Total kg currently in stock for a fabrication item, summed across every
// dimensionVariant (different sizes each carry their own subStock and
// weightPerPieceKg — see Inventory.js). Used instead of `qty` (a piece
// count that means nothing on its own for these items) wherever a
// fabrication item's stock value needs computing.
const stockWeightKg = (item) =>
  (item.dimensionVariants || []).reduce((sum, dv) => sum + (Number(dv.subStock) || 0) * (Number(dv.weightPerPieceKg) || 0), 0);

// Delivery estimate (19 Nov 2026, docs/delivery-estimate/01-logic.md §13): Purchase owns
// each item's usual days to buy (the item form lost its Lead Time box) and each Out
// Source process's usual days away (Job Work Time tab). Under each number: what Sales'
// delivery estimate will use — history from 3 receipts / trips first.
const PAGE_SIZE = 50;

// ── Feature 70 (16 Dec 2026): a fabrication item's price is per SIZE. docs/client-features-2026-12/70-*.md ──
const sizeText = (v) => [v.designation, Object.entries(v.values || {}).map(([k, x]) => `${k} ${x}`).join(' · ')].filter(Boolean).join(' — ') || 'Size';
const dateText = (d) => (d ? new Date(d).toLocaleDateString('en-IN') : '');
const priceSourceText = (v) => {
  if (!(Number(v.weightUnitPrice) > 0)) return { text: 'Price pending', cls: 'text-amber-700 font-semibold' };
  if (v.priceSource === 'Purchase') return { text: `Last purchase · ${dateText(v.priceAt)}${v.priceRef ? ` · ${v.priceRef}` : ''}`, cls: 'text-emerald-700' };
  if (v.priceSource === 'ItemCopy') return { text: "Manual (from the item's old price)", cls: 'text-slate-500' };
  return { text: `Manual · ${dateText(v.priceAt)}${v.priceByName ? ` · ${v.priceByName}` : ''}`, cls: 'text-slate-500' };
};
/** The item row's summary: "₹230–295/kg", "₹295/kg", plus "· 3 of 7 pending". */
const sizesSummary = (item) => {
  const sizes = (item.dimensionVariants || []);
  const priced = sizes.map((v) => Number(v.weightUnitPrice)).filter((p) => p > 0);
  const pending = sizes.length - priced.length;
  const range = priced.length ? (Math.min(...priced) === Math.max(...priced) ? `₹${Math.min(...priced).toLocaleString('en-IN')}/kg` : `₹${Math.min(...priced).toLocaleString('en-IN')}–${Math.max(...priced).toLocaleString('en-IN')}/kg`) : '';
  return { range, pending, total: sizes.length };
};

function SizePrices({ item, canEdit, onSaved, accent }) {
  const { toast } = useToast();
  const [drafts, setDrafts] = useState({});
  const [saving, setSaving] = useState(null);
  const sizes = item.dimensionVariants || [];
  const save = async (v) => {
    const val = drafts[v._id];
    if (!(Number(val) > 0)) { toast({ title: 'Invalid price', description: 'Enter a price per kg above 0.', variant: 'destructive' }); return; }
    setSaving(v._id);
    try {
      await apiRequest('PUT', `/api/accounts/purchases/inventory/${item._id}/sizes/${v._id}/weight-unit-price`, { weightUnitPrice: Number(val) });
      toast({ title: 'Saved', description: `${item.code} · ${sizeText(v)}: ₹${Number(val).toLocaleString('en-IN')}/kg` });
      setDrafts((d) => ({ ...d, [v._id]: undefined }));
      onSaved();
    } catch (err) {
      toast({ title: 'Save Failed', description: err.message || 'Could not save', variant: 'destructive' });
    } finally { setSaving(null); }
  };
  if (!sizes.length) return <p className="px-4 py-3 text-xs text-slate-400">No sizes on this item.</p>;
  return (
    <table className="w-full text-xs">
      <thead className="text-[11px] uppercase text-slate-400">
        <tr><th className="px-3 py-1.5 text-left">Size</th><th className="px-3 py-1.5 text-right">Stock</th><th className="px-3 py-1.5 text-right">Price per kg</th><th className="px-3 py-1.5 text-left">From</th><th /></tr>
      </thead>
      <tbody>{sizes.map((v) => {
        const src = priceSourceText(v);
        const draft = drafts[v._id] ?? (Number(v.weightUnitPrice) > 0 ? String(v.weightUnitPrice) : '');
        return (
          <tr key={v._id} className="border-t border-slate-100">
            <td className="px-3 py-1.5 text-slate-700">{sizeText(v)}{v.isLeftover && <span className="ml-1.5 rounded bg-slate-100 px-1 text-[10px] text-slate-500">leftover</span>}{v.isDiscontinued && <span className="ml-1.5 rounded bg-slate-100 px-1 text-[10px] text-slate-500">retired</span>}</td>
            <td className="px-3 py-1.5 text-right text-slate-600 tabular-nums">{Number(v.subStock || 0).toLocaleString('en-IN')} pcs · {(Number(v.subStock || 0) * Number(v.weightPerPieceKg || 0)).toLocaleString('en-IN', { maximumFractionDigits: 2 })} kg</td>
            <td className="px-3 py-1.5 text-right">
              <span className="text-slate-400">₹</span>
              <input type="number" min={0} step="0.01" placeholder="pending" value={draft} disabled={!canEdit}
                onChange={(e) => setDrafts((d) => ({ ...d, [v._id]: e.target.value }))}
                className={`ml-1 w-24 rounded-md border border-slate-300 px-2 py-1 text-right text-xs focus:outline-none focus:ring-2 ${accent.ring} disabled:opacity-50`} />
              <span className="ml-1 text-slate-400">/kg</span>
            </td>
            <td className={`px-3 py-1.5 ${src.cls}`}>{src.text}</td>
            <td className="px-3 py-1.5 text-right">{canEdit && <button type="button" disabled={saving === v._id || draft === (Number(v.weightUnitPrice) > 0 ? String(v.weightUnitPrice) : '')} onClick={() => save({ ...v, _id: v._id })}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-white disabled:opacity-40 ${accent.button}`}><Save className="h-3 w-3" />{saving === v._id ? 'Saving…' : 'Save'}</button>}</td>
          </tr>
        );
      })}</tbody>
    </table>
  );
}

function buyDaysLine(b) {
  if (!b) return null;
  const sofar = b.receipts ? ` · ${b.receipts} receipt${b.receipts === 1 ? '' : 's'} so far (history from 3)` : '';
  if (b.uses === 'history') return { text: `Estimate uses history: ${b.history.days} day${b.history.days === 1 ? '' : 's'} (${b.history.receipts} receipts)`, cls: 'text-emerald-700' };
  if (b.uses === 'quote') return { text: `Estimate uses a quote: ${b.quote.days} + ${b.quote.buyingDays} days to buy`, cls: 'text-blue-700' };
  if (b.uses === 'typed') return { text: `Estimate uses your number${sofar}`, cls: 'text-slate-500' };
  return { text: `Not set: the estimate can't date it${sofar}`, cls: 'text-amber-700' };
}

function InventoryCostPanel({ tab }) {
  const { toast } = useToast();
  const { hasFeatureAccess } = usePermissions();
  const canEdit = hasFeatureAccess('purchase', 'purchases', 'edit');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState({}); // itemId → { cost, days }
  const [savingId, setSavingId] = useState(null);

  // Search and pages run in the database (19 Nov 2026).
  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['purchase-inventory', tab.productKind, q, page],
    queryFn: () => apiRequest('GET', `/api/accounts/purchases/inventory?productKind=${tab.productKind}&search=${encodeURIComponent(q)}&page=${page}&limit=${PAGE_SIZE}`),
    placeholderData: keepPreviousData,
  });

  const items = data?.items || [];
  const total = data?.total ?? 0;
  const pages = data?.pages ?? 1;

  // Fabrication items (Item.fabricationRef set) are priced per kg
  // (weightUnitPrice), not per piece (purchaseCost) — see Inventory.js's
  // weightUnitPrice field comment for why the two can't be the same field.
  // Feature 70: a fabrication item is priced per size (its own rows below), never by the item's one ₹/kg.
  const costOf = (it) => (it.fabricationRef ? null : it.purchaseCost);
  const [openSizes, setOpenSizes] = useState({});
  const savedCost = (it) => (costOf(it) != null ? String(costOf(it)) : '');
  const savedDays = (it) => (Number(it.leadTime) > 0 ? String(it.leadTime) : '');
  useEffect(() => {
    const next = {};
    items.forEach((it) => { next[it._id] = { cost: savedCost(it), days: savedDays(it) }; });
    setDrafts(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const setDraft = (id, field, value) => setDrafts((d) => ({ ...d, [id]: { ...(d[id] || {}), [field]: value } }));

  // Saves only what changed: a days-only save never re-prices the item or turns
  // its "Last purchase" cost into an "Estimate".
  const saveItem = async (item) => {
    const d = drafts[item._id] || {};
    const isFabrication = !!item.fabricationRef;
    const cost = String(d.cost ?? '');
    const days = String(d.days ?? '').trim();
    const costChanged = !isFabrication && cost !== savedCost(item);
    const daysChanged = days !== savedDays(item);
    if (!costChanged && !daysChanged) {
      toast({ title: 'Nothing changed', description: `${item.code}: the cost and the usual days to buy are as saved.` });
      return;
    }
    if (costChanged && (cost === '' || isNaN(Number(cost)) || Number(cost) < 0)) {
      toast({ title: 'Invalid Cost', description: `Enter a valid, non-negative ${isFabrication ? 'price per kg' : 'purchase cost'}.`, variant: 'destructive' });
      return;
    }
    if (daysChanged && days !== '' && !(/^\d+$/.test(days) && Number(days) <= 365)) {
      toast({ title: 'Invalid days', description: 'Usual days to buy: a whole number from 0 to 365, or empty.', variant: 'destructive' });
      return;
    }
    setSavingId(item._id);
    try {
      const done = [];
      if (costChanged) {
        if (isFabrication) await apiRequest('PUT', `/api/accounts/purchases/inventory/${item._id}/weight-unit-price`, { weightUnitPrice: Number(cost) });
        else await apiRequest('PUT', `/api/accounts/purchases/inventory/${item._id}/purchase-cost`, { purchaseCost: Number(cost) });
        done.push(isFabrication ? 'price per kg' : 'purchase cost');
      }
      if (daysChanged) {
        await apiRequest('PUT', `/api/accounts/purchases/inventory/${item._id}/usual-days`, { days: days === '' ? null : Number(days) });
        done.push('usual days to buy');
      }
      toast({ title: 'Saved', description: `${item.code}: ${done.join(' and ')} updated.`, variant: 'default' });
    } catch (err) {
      toast({ title: 'Save Failed', description: err.message || 'Could not save', variant: 'destructive' });
    } finally {
      setSavingId(null);
      refetch();
    }
  };

  const Icon = tab.icon;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${tab.accent.chip}`}>
            <Boxes className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Items</p>
            <p className="text-lg font-bold text-slate-800">{total}</p>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${tab.accent.chip}`}>
            <IndianRupee className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Stock Value</p>
            <p className="text-lg font-bold text-slate-800">{money(data?.stockValue)}</p>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${tab.accent.chip}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Category</p>
            <p className="text-sm font-semibold text-slate-800">{tab.label}</p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 h-14 flex items-center border-b border-slate-100 gap-3">
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by item name or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`w-full border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 ${tab.accent.ring} focus:border-transparent`}
            />
          </div>
          {isFetching && !isLoading && <span className="text-xs text-slate-400">Refreshing…</span>}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 text-left">Item Code</th>
                <th className="px-4 py-3 text-left">Item Name</th>
                <th className="px-4 py-3 text-left">Item Type</th>
                <th className="px-4 py-3 text-right">Current Stock</th>
                <th className="px-4 py-3 text-right">Purchase Cost</th>
                <th className="px-4 py-3 text-left">Usual Days to Buy</th>
                <th className="px-4 py-3 text-right">MRP</th>
                <th className="px-4 py-3 text-right">Sale Price</th>
                <th className="px-4 py-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={9} className="text-center py-12 text-slate-400">Loading items...</td></tr>
              ) : isError ? (
                <tr><td colSpan={9} className="text-center py-12 text-red-400">Failed to load items.</td></tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-400">
                    {q ? 'No items match your search.' : tab.emptyHint}
                  </td>
                </tr>
              ) : items.map((item) => {
                const line = buyDaysLine(item.buyDays);
                const summ = item.fabricationRef ? sizesSummary(item) : null; // feature 70
                return (
                  <React.Fragment key={item._id}>
                  <tr className="border-t border-slate-50 hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">{item.code}</td>
                    <td className="px-4 py-3">
                      {/* 22 Dec 2026 (client): same-named machines told apart: the variant under the name (feature 68's two rows), then
                          sub category · production rate (a part: its specification) */}
                      <ProductName item={item} nameClassName="font-medium text-slate-900" subClassName="text-xs font-medium text-slate-600" />
                      {(() => { const bits = [item.subCategory, item.machineDetails?.productionRate, item.specification].map((x) => String(x || '').trim()).filter(Boolean); return bits.length ? <div className="text-[11px] text-slate-400" title={bits.join(' · ')}>{bits.join(' · ')}</div> : null; })()}
                      {item.pricePending ? (
                        <div className="text-[11px] font-semibold text-amber-700">Price pending — enter an estimated vendor price</div>
                      ) : item.purchaseCostKind && (
                        <div className="text-[11px] text-slate-400">
                          {item.purchaseCostKind === 'estimate' ? 'Estimate' : 'Last purchase'}{item.purchaseCostAt ? ` · ${new Date(item.purchaseCostAt).toLocaleDateString('en-IN')}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 text-xs">{item.itemType || '—'}</td>
                    <td className="px-4 py-3 text-right text-slate-600 text-xs">
                      {item.fabricationRef
                        ? <>{stockWeightKg(item).toLocaleString('en-IN', { maximumFractionDigits: 2 })} kg</>
                        : <>{item.qty ?? 0} {item.unit || ''}</>}
                    </td>
                    <td className="px-4 py-3">
                      {summ ? (
                        <div className="text-right">
                          <button type="button" onClick={() => setOpenSizes((o) => ({ ...o, [item._id]: !o[item._id] }))} className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900">
                            {summ.range || <span className="text-amber-700">Price pending</span>}<ChevronDown className={`h-3.5 w-3.5 transition-transform ${openSizes[item._id] ? 'rotate-180' : ''}`} />
                          </button>
                          <div className="text-[11px] text-slate-400">{summ.total} size{summ.total === 1 ? '' : 's'}{summ.pending ? <span className="text-amber-700"> · {summ.pending} pending</span> : ''}</div>
                        </div>
                      ) : (
                      <div className="flex items-center justify-end gap-1">
                        <span className="text-slate-400 text-xs">₹</span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          placeholder="0"
                          value={drafts[item._id]?.cost ?? ''}
                          onChange={(e) => setDraft(item._id, 'cost', e.target.value)}
                          disabled={!canEdit}
                          className={`w-28 border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-right focus:outline-none focus:ring-2 ${tab.accent.ring} disabled:opacity-50 disabled:cursor-not-allowed`}
                        />
                      </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={365}
                          step="1"
                          placeholder="days"
                          value={drafts[item._id]?.days ?? ''}
                          onChange={(e) => setDraft(item._id, 'days', e.target.value)}
                          disabled={!canEdit}
                          className={`w-20 border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-right focus:outline-none focus:ring-2 ${tab.accent.ring} disabled:opacity-50 disabled:cursor-not-allowed placeholder:text-slate-300`}
                        />
                        <span className="text-slate-400 text-xs">days</span>
                      </div>
                      {line && <div className={`text-[11px] mt-1 max-w-[220px] leading-tight ${line.cls}`}>{line.text}</div>}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600 text-xs">{money(item.mrp)}</td>
                    <td className="px-4 py-3 text-right text-slate-600 text-xs">{money(item.salePrice)}</td>
                    <td className="px-4 py-3 text-center">
                      {canEdit && (
                        <button
                          onClick={() => saveItem(item)}
                          disabled={savingId === item._id}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-white rounded-lg text-xs font-medium transition disabled:opacity-50 ${tab.accent.button}`}
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingId === item._id ? 'Saving…' : 'Save'}
                        </button>
                      )}
                    </td>
                  </tr>
                  {summ && openSizes[item._id] && (
                    <tr className="bg-slate-50/60"><td colSpan={9} className="px-4 pb-3"><SizePrices item={item} canEdit={canEdit} onSaved={refetch} accent={tab.accent} /></td></tr>
                  )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {total > 0 && (
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Page {page} of {pages} · {total} item{total === 1 ? '' : 's'}</span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button type="button" onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page >= pages}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Job Work Time (19 Nov 2026): the usual days a process spends at the vendor —
// moved here from R&D's process templates; Purchase deals with the vendors.
const JOB_WORK_TAB = {
  key: 'job-work-time',
  label: 'Job Work Time',
  icon: Timer,
  accent: {
    trigger: 'data-[state=active]:bg-indigo-50 data-[state=active]:text-indigo-700 data-[state=active]:shadow-sm',
    ring: 'focus:ring-indigo-400',
    button: 'bg-indigo-600 hover:bg-indigo-700',
  },
};

function JobWorkTimePanel() {
  const { toast } = useToast();
  const { hasFeatureAccess } = usePermissions();
  const canEdit = hasFeatureAccess('purchase', 'purchases', 'edit');
  const [drafts, setDrafts] = useState({});
  const [savingKey, setSavingKey] = useState(null);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['purchase-job-work-time'],
    queryFn: () => apiRequest('GET', '/api/accounts/purchases/job-work-time'),
  });
  const rows = data?.rows || [];
  useEffect(() => {
    const next = {};
    rows.forEach((r) => { next[r.process] = r.days != null ? String(r.days) : ''; });
    setDrafts(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const save = async (r) => {
    const v = String(drafts[r.process] ?? '').trim();
    if (v === (r.days != null ? String(r.days) : '')) {
      toast({ title: 'Nothing changed', description: `${r.process}: the usual days are as saved.` });
      return;
    }
    if (v !== '' && (isNaN(Number(v)) || Number(v) < 0 || Number(v) > 365)) {
      toast({ title: 'Invalid days', description: 'Usual days: a number from 0 to 365, or empty.', variant: 'destructive' });
      return;
    }
    setSavingKey(r.process);
    try {
      await apiRequest('PUT', '/api/accounts/purchases/job-work-time', { process: r.process, days: v === '' ? null : Number(v) });
      toast({ title: 'Saved', description: `${r.process}: usual days ${v === '' ? 'cleared' : `set to ${v}`}.` });
    } catch (err) {
      toast({ title: 'Save Failed', description: err.message || 'Could not save', variant: 'destructive' });
    } finally {
      setSavingKey(null);
      refetch();
    }
  };

  const usesLine = (r) => (r.uses === 'history'
    ? { text: `History: ${r.history.days} day${r.history.days === 1 ? '' : 's'}`, cls: 'text-emerald-700' }
    : r.uses === 'typed' ? { text: 'Your number', cls: 'text-slate-600' }
      : { text: "Not set: the estimate can't date it", cls: 'text-amber-700' });

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
        How many days each process usually spends at the vendor, from being ready to send to being back at Store.
        Sales' delivery estimate uses your number until 3 trips of the process are recorded, then the middle of the last 10 trips.
      </div>
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 text-left">Process</th>
                <th className="px-4 py-3 text-left">Usual Days Away</th>
                <th className="px-4 py-3 text-left">From History</th>
                <th className="px-4 py-3 text-left">Used By</th>
                <th className="px-4 py-3 text-left">Estimate Uses</th>
                <th className="px-4 py-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="text-center py-12 text-slate-400">Loading…</td></tr>
              ) : isError ? (
                <tr><td colSpan={6} className="text-center py-12 text-red-400">Failed to load job work time.</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-12 text-slate-400">No process is sent out for job work in any BOM yet.</td></tr>
              ) : rows.map((r) => {
                const uses = usesLine(r);
                const shown = r.usedBy.slice(0, 3);
                return (
                  <tr key={r.process} className="border-t border-slate-50 hover:bg-slate-50/70 transition-colors align-top">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{r.process}</div>
                      {r.categories.length > 0 && <div className="text-[11px] text-slate-400">{r.categories.join(' · ')}</div>}
                      {r.mixed && <div className="text-[11px] text-amber-700">Its categories had different days; saving sets them all.</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <input type="number" min={0} max={365} step="0.5" placeholder="days"
                          value={drafts[r.process] ?? ''}
                          onChange={(e) => setDrafts((d) => ({ ...d, [r.process]: e.target.value }))}
                          disabled={!canEdit}
                          className={`w-20 border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-right focus:outline-none focus:ring-2 ${JOB_WORK_TAB.accent.ring} disabled:opacity-50 disabled:cursor-not-allowed placeholder:text-slate-300`} />
                        <span className="text-slate-400 text-xs">days</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {r.history.days != null
                        ? <>{r.history.days} day{r.history.days === 1 ? '' : 's'} · {r.history.trips} trips</>
                        : r.history.trips ? <span className="text-slate-400">{r.history.trips} trip{r.history.trips === 1 ? '' : 's'} so far (history from 3)</span>
                          : <span className="text-slate-400">No trips yet</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600" title={r.usedBy.map((u) => `${u.name} (${u.level})`).join('\n')}>
                      {r.usedBy.length === 0 ? <span className="text-slate-400">Not in any BOM now</span> : (
                        <>
                          {shown.map((u) => <div key={`${u.level}|${u.code}`}>{u.name} <span className="text-slate-400">· {u.level}</span></div>)}
                          {r.usedBy.length > shown.length && <div className="text-slate-400">+{r.usedBy.length - shown.length} more</div>}
                        </>
                      )}
                    </td>
                    <td className={`px-4 py-3 text-xs ${uses.cls}`}>{uses.text}</td>
                    <td className="px-4 py-3 text-center">
                      {canEdit && (
                        <button onClick={() => save(r)} disabled={savingKey === r.process}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-white rounded-lg text-xs font-medium transition disabled:opacity-50 ${JOB_WORK_TAB.accent.button}`}>
                          <Save className="w-3.5 h-3.5" />
                          {savingKey === r.process ? 'Saving…' : 'Save'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function PurchaseInventory() {
  const JobIcon = JOB_WORK_TAB.icon;
  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Purchase Inventory</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Purchase cost and usual days to buy for purchasable items, and how long job work usually takes at the vendor
        </p>
      </div>

      <Tabs defaultValue="raw-material" className="w-full">
        <TabsList className="grid w-full grid-cols-1 sm:grid-cols-3 max-w-2xl bg-white border border-slate-200 h-auto sm:h-auto p-1 rounded-xl shadow-sm gap-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <TabsTrigger key={tab.key} value={tab.key} className={`rounded-lg ${tab.accent.trigger}`}>
                <Icon className="w-4 h-4 mr-2" />
                {tab.label}
              </TabsTrigger>
            );
          })}
          <TabsTrigger value={JOB_WORK_TAB.key} className={`rounded-lg ${JOB_WORK_TAB.accent.trigger}`}>
            <JobIcon className="w-4 h-4 mr-2" />
            {JOB_WORK_TAB.label}
          </TabsTrigger>
        </TabsList>

        <div className="mt-6">
          {TABS.map((tab) => (
            <TabsContent key={tab.key} value={tab.key} className="m-0 focus-visible:outline-none focus-visible:ring-0">
              <InventoryCostPanel tab={tab} />
            </TabsContent>
          ))}
          <TabsContent value={JOB_WORK_TAB.key} className="m-0 focus-visible:outline-none focus-visible:ring-0">
            <JobWorkTimePanel />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
