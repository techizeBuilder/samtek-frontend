import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation } from 'wouter';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useProduction, useProductionOrdersList, computeOrderProgress } from '@/contexts/ProductionContext';
import { usePermissions } from '@/hooks/usePermissions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { HoverCard, HoverCardTrigger, HoverCardContent } from '@/components/ui/hover-card';
import {
  ClipboardList, Plus, CheckCircle, AlertTriangle, Clock,
  ChevronRight, ChevronDown, Check, Search, Layers, ShieldAlert, Link2
} from 'lucide-react';
import { useProduction as useProd } from '@/contexts/ProductionContext';

// The page's three tabs. The search covers all three (2026-11-14): each tab shows
// how many orders match, and the page opens the one that has the order.
const ORDER_TAB_LIST = [['Machine', 'Machine Orders'], ['ChildPart', 'Child Part Orders'], ['SubChildPart', 'Sub Child Part Orders']];
const tabLabel = (kind) => ORDER_TAB_LIST.find(([k]) => k === kind)?.[1] || kind;

const statusColor = {
  'Pending': 'bg-slate-100 text-slate-700 border-slate-200',
  'BOM Pending': 'bg-amber-100 text-amber-700 border-amber-200',
  'In Progress': 'bg-blue-100 text-blue-700 border-blue-200',
  'Pending QC': 'bg-purple-100 text-purple-700 border-purple-200',
  'Completed': 'bg-emerald-100 text-emerald-700 border-emerald-200',
  'On Hold': 'bg-red-100 text-red-700 border-red-200',
};

const priorityColor = {
  'Urgent': 'bg-red-100 text-red-700 border-red-200',
  'Normal': 'bg-slate-100 text-slate-600 border-slate-200',
};

const statusIcon = {
  'Pending': <Clock className="h-3.5 w-3.5" />,
  'BOM Pending': <AlertTriangle className="h-3.5 w-3.5" />,
  'In Progress': <ChevronRight className="h-3.5 w-3.5" />,
  'Pending QC': <ShieldAlert className="h-3.5 w-3.5" />,
  'Completed': <CheckCircle className="h-3.5 w-3.5" />,
};

const emptyStockOrder = { machineCode: '', orderQuantity: '1', priority: 'Normal', deliveryDate: '' };

// Overdue = the delivery day is before today, both as India dates (2026-11-13).
// new Date('2026-11-13') is midnight UTC, i.e. 05:30 in India, so comparing it
// with now flagged every order due TODAY as overdue from 05:30.
const indiaToday = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const isPastDue = (deliveryDate) => !!deliveryDate && String(deliveryDate).slice(0, 10) < indiaToday();

// The order tables (2026-11-14). Normally the page scrolls as usual and the box
// has no scrollbar. Only when the table is wider than the space (a narrow
// screen) does the box get its own height, about a screen, with thin scrollbars
// and a fixed header row, so the sideways scrollbar stays in view.
const tableBox = (wide) => `thin-scrollbar overflow-x-auto${wide ? ' overflow-y-auto max-h-[calc(100vh-12rem)]' : ''}`;
function useWiderThanBox() {
  const [wide, setWide] = useState(false);
  const observer = useRef(null);
  const ref = useCallback((el) => {
    observer.current?.disconnect();
    if (!el || typeof ResizeObserver === 'undefined') return;
    const check = () => setWide(el.scrollWidth > el.clientWidth + 1);
    observer.current = new ResizeObserver(check);
    observer.current.observe(el);
    if (el.firstElementChild) observer.current.observe(el.firstElementChild);
    check();
  }, []);
  return [ref, wide];
}
const TH = 'text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap bg-slate-50';
const TD = 'px-4 py-3';
const CHIP = 'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border w-fit whitespace-nowrap';

// What the server did about material, for the toast after creating.
function stockOrderSummary(summary) {
  if (summary?.emptyBom) return 'Its BOM lists no materials, so nothing was reserved.';
  if (!summary?.checked) return "The material check didn't run. Look at this order's Material List.";
  const lines = [];
  if (summary.partOrders?.length) lines.push(`Part orders: ${summary.partOrders.join(', ')}.`);
  if (summary.purchases?.length) lines.push(`Purchase requests: ${summary.purchases.join(', ')}.`);
  if (summary.noOrder?.length) lines.push(`No order raised for: ${summary.noOrder.join(', ')}.`);
  return lines.join(' ') || 'Everything it needs is reserved from stock.';
}

const STOCK_ORDER_KINDS = [['Machine', 'Machine'], ['ChildPart', 'Child Part'], ['SubChildPart', 'Sub Child Part']];

// New Stock Order (2026-11-05): a released Machine, Child Part or Sub Child Part,
// built for stock. A customer's machine comes through the Order Form, never here.
function NewStockOrderDialog({ open, onOpenChange, startKind }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState(emptyStockOrder);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [problem, setProblem] = useState('');
  const [orderKind, setOrderKind] = useState(startKind);
  useEffect(() => { if (open) setOrderKind(startKind); }, [open, startKind]);
  const noun = orderKind === 'Machine' ? 'Machine' : 'Part';
  const machines = useQuery({
    queryKey: ['stock-order-items', orderKind],
    queryFn: () => apiRequest('GET', `/api/production-mfg/stock-order-items?kind=${orderKind}`).then(r => r.data),
    enabled: open,
  });
  const list = machines.data || [];
  const picked = list.find(m => m.code === form.machineCode);
  const qty = Number(form.orderQuantity);
  const valid = !!picked && Number.isInteger(qty) && qty >= 1 && !!form.deliveryDate;
  const close = () => { setForm(emptyStockOrder); setProblem(''); onOpenChange(false); };
  const create = useMutation({
    mutationFn: () => apiRequest('POST', '/api/production-mfg/orders', { ...form, orderKind, orderQuantity: qty }),
    onSuccess: (r) => {
      const where = r.jobWork ? 'Every step is outsourced, so this is a job-work order: it goes to Purchase, not this page. ' : '';
      toast({ title: `${r.data?.orderId} created`, description: where + stockOrderSummary(r.summary) });
      qc.invalidateQueries({ queryKey: ['production-mfg-orders'] });
      qc.invalidateQueries({ queryKey: ['stock-order-items'] });
      close();
    },
    onError: (e) => setProblem(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>New Stock Order</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <label className="text-xs font-semibold text-slate-600 mb-1 block">Type *</label>
            <select className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" value={orderKind} onChange={e => { setOrderKind(e.target.value); setForm(f => ({ ...f, machineCode: '' })); setProblem(''); }}>
              {STOCK_ORDER_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 mb-1 block">{noun} *</label>
            <Popover modal open={pickerOpen} onOpenChange={setPickerOpen}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" role="combobox" aria-expanded={pickerOpen} className="w-full justify-between font-normal">
                  {picked ? <span className="truncate"><span className="font-mono text-xs text-slate-500 mr-2">{picked.code}</span>{picked.name}</span> : <span className="text-slate-400">{machines.isLoading ? 'Loading…' : 'Search code or name…'}</span>}
                  <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[400px] p-0" align="start">
                <Command>
                  <CommandInput placeholder="Search code or name…" />
                  <CommandList>
                    <CommandEmpty>Nothing released and ready to build matches.</CommandEmpty>
                    <CommandGroup>
                      {list.map(m => (
                        <CommandItem key={m.code} value={`${m.code} ${m.name}`} onSelect={() => { setForm(f => ({ ...f, machineCode: m.code })); setProblem(''); setPickerOpen(false); }}>
                          <Check className={`mr-2 h-4 w-4 ${form.machineCode === m.code ? 'opacity-100' : 'opacity-0'}`} />
                          <span className="font-mono text-xs text-slate-500 mr-2">{m.code}</span>{m.name}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {picked && !picked.bomLocked && <p className="text-xs text-amber-700 mt-1">This machine's BOM isn't locked yet. Production can't start until R&D locks it.</p>}
            {picked?.openOrders?.length > 0 && <p className="text-xs text-amber-700 mt-1">Already open for stock: {picked.openOrders.map(o => `${o.orderId} (${o.qty})`).join(', ')}. This order is on top of that.</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1 block">Quantity *</label>
              <Input type="number" min="1" step="1" value={form.orderQuantity} onChange={e => setForm(f => ({ ...f, orderQuantity: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1 block">Priority</label>
              <select className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" value={form.priority} onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}>
                <option value="Normal">Normal</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 mb-1 block">Delivery Date *</label>
            <Input type="date" value={form.deliveryDate} onChange={e => setForm(f => ({ ...f, deliveryDate: e.target.value }))} />
          </div>
          <p className="text-xs text-slate-500">This builds for stock. Once finished it goes into stock, and anything holding tracked serials waits on Label carriers. A customer's machine comes through the Order Form.</p>
          {problem && <p className="rounded-md border border-rose-300 bg-rose-50 p-2 text-xs text-rose-700">{problem}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button onClick={() => create.mutate()} disabled={!valid || create.isPending} className="bg-gradient-to-r from-blue-600 to-purple-600 text-white">{create.isPending ? 'Creating…' : 'Create Stock Order'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function OrderManagement() {
  // Does each order table overflow sideways? (then its box scrolls itself — see tableBox)
  const [orderBoxRef, orderBoxWide] = useWiderThanBox();
  const [scpBoxRef, scpBoxWide] = useWiderThanBox();
  const { hasFeatureAccess } = usePermissions();
  const canAdd = hasFeatureAccess('production', 'orders', 'add');
  // Production routes are mirrored 3 ways (/production/..., /super-admin/
  // production/..., /unit-head/production/...) — see ProductionModule.jsx —
  // so the Plan modal's "open Process Execution" link is built off the
  // current prefix rather than a single hardcoded path.
  const [location, setLocation] = useLocation();
  const goToProcessExecution = (orderId) => setLocation(`${location.replace(/\/orders$/, '')}/process-execution?order=${orderId}`);

  // Machine Orders vs Sub Child Part Orders — a Sub Child Part order is
  // always Stock-sourced (auto-raised when its stock hits Min Stock, see
  // subChildPartReorderService.js) and never tied to a real sales order, so
  // it's a genuinely separate list to browse rather than something to filter
  // Machine Orders down to.
  const [orderTab, setOrderTab] = useState('Machine'); // 'Machine' | 'ChildPart'
  const [search, setSearch] = useState('');
  // What the list searches: the typed text, once typing pauses (not every key).
  const [searchFor, setSearchFor] = useState('');
  useEffect(() => { const t = setTimeout(() => setSearchFor(search.trim()), 300); return () => clearTimeout(t); }, [search]);
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterSource, setFilterSource] = useState('All');
  const [page, setPage] = useState(1);
  // The search a jump to another tab was already decided for (so picking a tab
  // yourself is never undone), and the note shown after a jump.
  const jumpDecidedFor = useRef(null);
  const [jumpNote, setJumpNote] = useState(null);

  // Any filter change jumps back to page 1, same as SuperAdminOrders.jsx.
  const changeSearch = (value) => { setSearch(value); setPage(1); setJumpNote(null); };
  const changeStatus = (value) => { setFilterStatus(value); setPage(1); };
  const changeSource = (value) => { setFilterSource(value); setPage(1); };
  // Switching tabs keeps the search (2026-11-14: it used to clear it, so finding
  // an order meant typing it again on every tab).
  const changeOrderTab = (value) => {
    jumpDecidedFor.current = searchFor; setJumpNote(null);
    setOrderTab(value); setPage(1); setFilterStatus('All'); setFilterSource('All');
  };

  const { data: ordersListData, isLoading: ordersLoading } = useProductionOrdersList({
    page,
    limit: 20,
    search: searchFor,
    status: filterStatus === 'All' ? 'all' : filterStatus,
    source: filterSource === 'Store Orders' ? 'Store' : filterSource === 'Rejected Items' ? 'QC_Rejected' : 'all',
    orderKind: orderTab,
    // One row per real order instead of one per machine — see
    // productionMfgController.js's getOrders. Only this page's own list
    // query passes this; Job Cards/Process & QC's own useProductionOrdersList
    // calls omit it and keep getting the flat per-machine shape unchanged.
    grouped: 'true',
  });

  // Each entry is now { groupKey, machines: [...] } — one real order (or one
  // standalone Stock/legacy entry), not one machine. `machines` is already
  // sorted oldest-first by the server (mirrors the order machines were added
  // on the Order Form).
  const orders = ordersListData?.data?.orders || [];
  const pagination = ordersListData?.data?.pagination || {};
  const summary = ordersListData?.data?.summary || {};
  // Matches per tab for the current search (server: getOrders' searchCounts).
  const rawCounts = ordersListData?.data?.searchCounts;
  const searchCounts = searchFor && rawCounts?.search === searchFor ? rawCounts : null;
  const otherTabsWithHits = searchCounts ? ORDER_TAB_LIST.filter(([k]) => k !== orderTab && searchCounts[k] > 0) : [];

  // Nothing in this tab, and exactly one other tab has it: open that tab. Decided
  // once per search, and not while a status / source filter is on (the filter,
  // not the tab, may be why nothing shows).
  useEffect(() => {
    if (!searchCounts || jumpDecidedFor.current === searchFor) return;
    jumpDecidedFor.current = searchFor;
    if ((searchCounts[orderTab] || 0) > 0 || filterStatus !== 'All' || filterSource !== 'All') return;
    const others = ORDER_TAB_LIST.filter(([k]) => k !== orderTab && searchCounts[k] > 0);
    if (others.length === 1) {
      setJumpNote({ from: orderTab, search: searchFor });
      setOrderTab(others[0][0]); setPage(1);
    }
  }, [searchCounts, searchFor, orderTab, filterStatus, filterSource]);

  const [addOpen, setAddOpen] = useState(false);

  const statuses = ['All', 'Pending', 'BOM Pending', 'In Progress', 'On Hold', 'Completed'];
  const sources = ['All', 'Store Orders', 'Rejected Items'];

  // Real sales-order id (ORD-xxx) that this production belongs to:
  //  - orderCode        → set server-side from the linked Order at creation
  //                       (Store-triggered and QC_Rejected rebuilds both resolve it)
  //  - older records without orderCode fall back to the legacy fields so
  //    nothing already in the DB goes blank
  //  - Stock production → no sales order (company stock)
  const getRealOrderId = (o) => {
    if (o.orderCode) return o.orderCode;
    if (o.source === 'QC_Rejected') return o.rejectionDetails?.originalOrderId || o.machineCode || null;
    if (!o.source || o.source === 'Store') return o.machineCode || null;
    return null; // 'Stock'
  };

  // ── Group-level display helpers ──────────────────────────────────────────
  // A "group" is one row of the (now grouped-by-order) list: { groupKey,
  // machines }. Priority/Source/Delivery are stored per-machine in the
  // schema but are really order-level facts (every machine in one real order
  // is raised from the same Order at the same time) — shown from the first
  // machine. Status/BOM/Design/Progress are genuinely per-machine, so a
  // multi-machine group shows a breakdown instead of one collapsed value.
  const groupSources = (machines) => [...new Set(machines.map(m => m.source))];
  const groupStatusCounts = (machines) => {
    const counts = {};
    machines.forEach(m => { counts[m.status] = (counts[m.status] || 0) + 1; });
    return counts; // e.g. { Completed: 2, 'In Progress': 1 }
  };
  const groupBomDesignCounts = (machines) => ({
    bomDone: machines.filter(m => m.bomVerified).length,
    designDone: machines.filter(m => m.designVerified).length,
    total: machines.length,
  });
  // machines are already oldest-first (Sale.items order) from the server —
  // "currently active" = the first one not yet Completed, so the bar tracks
  // whichever machine the shop floor is actually working on right now. Once
  // every machine is Completed, it settles on the last one at 100%.
  const groupProgress = (machines) => {
    let idx = machines.findIndex(m => m.status !== 'Completed');
    if (idx === -1) idx = machines.length - 1;
    return { position: idx + 1, total: machines.length, pct: computeOrderProgress(machines[idx]) };
  };

  // Search/status/source filtering and the stat counts below now happen
  // server-side (see useProductionOrdersList) — `orders` is already the
  // current page of the filtered result set.
  const filtered = orders;
  const stats = summary;

  const [planGroup, setPlanGroup] = useState(null);
  // Kept in sync with live `orders` data (refetches on an interval), so the
  // modal reflects updates while it's open.
  const planGroupLive = planGroup ? orders.find(g => g.groupKey === planGroup.groupKey) : null;

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ClipboardList className="h-6 w-6 text-blue-600" /> Order Management
          </h1>
          <p className="text-slate-500 text-sm mt-0.5">Machine manufacturing orders — triggered by Store notification</p>
        </div>
        {canAdd && (
          <Button onClick={() => setAddOpen(true)} className="bg-gradient-to-r from-blue-600 to-purple-600 text-white">
            <Plus className="h-4 w-4 mr-1" /> New Stock Order
          </Button>
        )}
      </div>

      {/* Machine Orders vs Sub Child Part Orders — a Sub Child Part order is
          always Stock-sourced (auto-raised on low stock, never tied to a
          real sales order), so it's a genuinely separate list from actual
          machine builds. */}
      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 gap-1">
        {ORDER_TAB_LIST.map(([kind, label]) => {
          const hits = searchCounts ? (searchCounts[kind] || 0) : null;
          const active = orderTab === kind;
          return (
            <button
              key={kind}
              onClick={() => changeOrderTab(kind)}
              className={`px-3 py-1.5 rounded-md text-sm font-semibold transition-colors inline-flex items-center gap-1.5 ${active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
                }`}
              title={hits != null ? `${hits} matching "${searchFor}"` : undefined}
            >
              {label}
              {hits != null && (
                <span className={`min-w-[1.25rem] px-1.5 rounded-full text-[11px] leading-5 text-center ${active
                  ? 'bg-white/25 text-white'
                  : hits > 0 ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-400'}`}>{hits}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Stats — scoped to the active tab (Machine vs Sub Child Part), same
          as the list below (see getOrders' summaryMatch). Still global
          within that tab, ignoring search/status filters. */}
      <div className="grid grid-cols-2 md:grid-cols-8 gap-3">
        {[
          { label: 'Total Orders', value: stats.total, color: 'text-slate-800', bg: 'bg-white' },
          { label: 'Store Orders', value: stats.storeOrders, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Rejected Orders', value: stats.rejectedOrders, color: 'text-red-600', bg: 'bg-red-50' },
          { label: 'Pending', value: stats.pending, color: 'text-slate-600', bg: 'bg-white' },
          { label: 'BOM Pending', value: stats.bomPending, color: 'text-amber-600', bg: 'bg-amber-50' },
          { label: 'In Progress', value: stats.inProgress, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'On Hold', value: stats.onHold, color: 'text-red-600', bg: 'bg-red-50' },
          { label: 'Completed', value: stats.completed, color: 'text-emerald-600', bg: 'bg-emerald-50' },
        ].map(s => (
          <Card key={s.label} className={`border-none shadow-sm ${s.bg}`}>
            <CardContent className="p-4 text-center">
              <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
              <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card className="border-none shadow-sm">
        <CardContent className="p-4 space-y-3">
          {/* Search */}
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input placeholder="Search order ID, code or name (all tabs)…" className="pl-9" value={search} onChange={e => changeSearch(e.target.value)} />
          </div>

          {/* Where the search found orders, when it isn't (only) this tab. */}
          {searchCounts && jumpNote?.search === searchFor && (
            <p className="text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded-md px-3 py-2">
              No {tabLabel(jumpNote.from)} match “{searchFor}”, so this is <b>{tabLabel(orderTab)}</b>, where it was found.
            </p>
          )}
          {searchCounts && jumpNote?.search !== searchFor && (searchCounts[orderTab] || 0) === 0 && otherTabsWithHits.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 bg-amber-50 border border-amber-100 rounded-md px-3 py-2">
              <span>No {tabLabel(orderTab)} match “{searchFor}”{filterStatus !== 'All' || filterSource !== 'All' ? ' with these filters' : ''}. Found in:</span>
              {otherTabsWithHits.map(([k, label]) => (
                <button key={k} onClick={() => changeOrderTab(k)} className="px-2 py-0.5 rounded-md border border-amber-200 bg-white font-semibold text-amber-800 hover:bg-amber-100">
                  {label} ({searchCounts[k]})
                </button>
              ))}
            </div>
          )}

          {/* Source Filter — meaningless for Sub Child Part Orders (always
              Stock-sourced), so hidden on that tab. */}
          <div className="flex flex-col sm:flex-row gap-3">
            {orderTab === 'Machine' && (
              <div className="flex gap-2 flex-wrap">
                <span className="text-xs font-semibold text-slate-500 flex items-center">Source:</span>
                {sources.map(s => (
                  <button
                    key={s}
                    onClick={() => changeSource(s)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${filterSource === s ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-slate-600 border-slate-200 hover:border-purple-300'}`}
                  >{s}</button>
                ))}
              </div>
            )}

            {/* Status Filter */}
            <div className="flex gap-2 flex-wrap">
              <span className="text-xs font-semibold text-slate-500 flex items-center">Status:</span>
              {statuses.map(s => (
                <button
                  key={s}
                  onClick={() => changeStatus(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${filterStatus === s ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'}`}
                >{s}</button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Orders Table — Machine/Child Part shape only; Sub Child Part gets
          its own static shell below, since its real columns (Sub Child Part,
          Job Work) don't fit this one's Machine/BOM-Design/Progress shape. */}
      {orderTab !== 'SubChildPart' && (
      <Card className="border-none shadow-sm">
        <CardContent className="p-0">
          {/* 2026-11-14: five columns (was nine) so the table fits the screen. Only
              if it's still wider than the space does this box scroll itself (see
              tableBox), so the sideways scrollbar is in view. */}
          <div ref={orderBoxRef} className={tableBox(orderBoxWide)}>
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className={TH}>Order</th>
                  <th className={TH}>{orderTab === 'ChildPart' ? 'Child Part' : 'Machine'}</th>
                  <th className={TH}>Progress</th>
                  <th className={TH}>Delivery</th>
                  <th className={`${TH} text-right`}>Action</th>
                </tr>
              </thead>
              <tbody>
                {ordersLoading ? (
                  <tr><td colSpan={5} className="text-center py-12 text-slate-400">Loading orders...</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={5} className="text-center py-12 text-slate-400">No orders found.</td></tr>
                ) : filtered.map(group => {
                  const machines = group.machines || [];
                  const primary = machines[0] || {};
                  const oid = group.groupKey;
                  const isMulti = machines.length > 1;
                  const hasRejected = machines.some(m => m.source === 'QC_Rejected');
                  const allCompleted = machines.every(m => m.status === 'Completed');
                  const isOverdue = !allCompleted && isPastDue(primary.deliveryDate);
                  const { position, total, pct } = groupProgress(machines);
                  const { bomDone, designDone, total: bdTotal } = groupBomDesignCounts(machines);

                  return (
                    <tr key={oid} className={`border-b border-slate-50 hover:bg-slate-50 transition-colors align-top ${hasRejected ? 'bg-red-50/30' : ''}`}>
                      {/* Order: the id, its reference line, and where it came from as chips. */}
                      <td className={TD}>
                        {(() => {
                          const realOrderId = getRealOrderId(primary);
                          return (
                            <div className="font-mono text-xs whitespace-nowrap">
                              {/* Real sales order id when there is one — batata hai kis order ka item ban raha hai */}
                              <span className="font-bold text-blue-700">{realOrderId || primary.orderId || primary.id}</span>
                              <span className="block text-[10px] text-slate-400 mt-0.5">
                                {realOrderId
                                  ? (isMulti ? `${machines.length} machines` : (primary.orderId || primary.id))
                                  : (primary.deliverToParent && primary.parentOrderNo ? 'Built for an order' : 'Stock production')}
                              </span>
                            </div>
                          );
                        })()}
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {groupSources(machines).map(src => (
                            <span key={src} className={`${CHIP} ${src === 'QC_Rejected' ? 'bg-red-100 text-red-700 border-red-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>
                              {src === 'QC_Rejected' ? 'QC Rejected' : 'Store Order'}
                            </span>
                          ))}
                          {/* Purpose — Stock groups are always solo, so reading it off `primary` is safe. */}
                          {primary.deliverToParent && primary.parentOrderNo ? (
                            <span className={`${CHIP} bg-indigo-50 text-indigo-700 border-indigo-200`}
                              title={`Built for ${primary.parentOrderNo} — delivers straight to it${primary.deliveredToParentQty > 0 ? ` (${primary.deliveredToParentQty} delivered)` : ''}`}>
                              <Link2 className="h-3 w-3 mr-0.5" />For {primary.parentOrderNo}{primary.deliveredToParentQty > 0 ? ` · ${primary.deliveredToParentQty} delivered` : ''}
                            </span>
                          ) : (
                            <span className={`${CHIP} ${primary.source === 'Stock' ? 'bg-violet-50 text-violet-700 border-violet-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                              {primary.source === 'Stock' ? 'Stock' : 'Customer order'}
                            </span>
                          )}
                        </div>
                        {hasRejected && <span className="block text-red-600 text-xs font-semibold mt-1">{isMulti ? 'Rejected (partial)' : 'Rejected'}</span>}
                      </td>
                      <td className={TD}>
                        {/* Hover reveals every machine's own name+code in this
                            order — the compact row only shows the first plus
                            a "+N more" badge when there's more than one. */}
                        <HoverCard openDelay={150}>
                          <HoverCardTrigger asChild>
                            <div className={isMulti ? 'cursor-help' : ''}>
                              <div className="font-medium text-slate-900 flex items-center gap-1.5">
                                {primary.machineName}
                                {(primary.orderQuantity || 1) > 1 && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700">×{primary.orderQuantity}</span>
                                )}
                                {isMulti && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700">+{machines.length - 1} more</span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-xs text-slate-400 font-mono">{primary.machineCode}</span>
                                {/* Priority is an order-level fact — shown once, beside the part. */}
                                <span className={`${CHIP} ${priorityColor[primary.priority]}`}>
                                  {primary.priority === 'Urgent' && <AlertTriangle className="h-3 w-3 mr-0.5" />}
                                  {primary.priority}
                                </span>
                              </div>
                            </div>
                          </HoverCardTrigger>
                          {isMulti && (
                            <HoverCardContent className="w-72">
                              <p className="text-xs font-semibold text-slate-500 mb-2">{machines.length} machines in this order</p>
                              <div className="space-y-1.5">
                                {machines.map(m => (
                                  <div key={m._id} className="flex items-center justify-between gap-2 text-sm">
                                    <span className="text-slate-800">{m.machineName}{(m.orderQuantity || 1) > 1 ? ` ×${m.orderQuantity}` : ''}</span>
                                    <span className="text-slate-400 font-mono text-xs">{m.machineCode}</span>
                                  </div>
                                ))}
                              </div>
                            </HoverCardContent>
                          )}
                        </HoverCard>
                        {!isMulti && hasRejected && primary.rejectionDetails?.rejectionReason && (
                          <div className="text-xs text-red-600 mt-1">Reason: {primary.rejectionDetails.rejectionReason}</div>
                        )}
                      </td>
                      {/* Progress: status, the bar, and BOM / Design ticks in one cell. */}
                      <td className={TD}>
                        <div className="flex flex-wrap gap-1">
                          {Object.entries(groupStatusCounts(machines)).map(([st, count]) => (
                            <span key={st} className={`${CHIP} gap-1 ${statusColor[st]}`}>
                              {statusIcon[st]} {isMulti ? `${count} ` : ''}{st}
                            </span>
                          ))}
                        </div>
                        {/* Multi-machine: "position/total" is which machine is being
                            worked on (the first not yet Completed), pct is its own
                            progress — e.g. "1/3 · 80%". */}
                        <div className="flex items-center gap-2 mt-1.5">
                          <div className="w-20 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs text-slate-600 font-semibold whitespace-nowrap">{isMulti ? `${position}/${total} · ` : ''}{pct}%</span>
                        </div>
                        <div className="flex gap-1 mt-1.5">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${bomDone === bdTotal ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}`}
                            title="BOM locked by R&D (ticked when the order is first opened in Process Execution)">
                            BOM {isMulti ? `${bomDone}/${bdTotal}` : (bomDone ? '✓' : '✗')}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${designDone === bdTotal ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}`}
                            title="Design approved by R&D (ticked when the order is first opened in Process Execution)">
                            Design {isMulti ? `${designDone}/${bdTotal}` : (designDone ? '✓' : '✗')}
                          </span>
                        </div>
                      </td>
                      <td className={`${TD} text-xs font-semibold whitespace-nowrap ${isOverdue ? 'text-red-600' : 'text-slate-600'}`}>
                        {primary.deliveryDate}
                        {isOverdue && <span className="block text-red-500">Overdue</span>}
                      </td>
                      <td className={`${TD} text-right`}>
                        {/* Child Part orders are always raised individually
                            (the low-stock cron, never a batched Sales
                            Order) — machines[] is always exactly one entry,
                            so the group-picker Machine Orders needs (a real
                            Sales Order can batch several machines) is just
                            overhead here. Navigate straight to Process
                            Execution instead. */}
                        <Button
                          size="sm" variant="outline" className="text-xs h-7"
                          onClick={() => orderTab === 'ChildPart' ? goToProcessExecution(primary._id || primary.id) : setPlanGroup(group)}
                        >
                          Plan
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination.pages > 1 && (
            <div className="flex items-center justify-center gap-2 py-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={pagination.page <= 1}
              >
                Previous
              </Button>
              <span className="text-xs text-slate-500">
                Page {pagination.page} of {pagination.pages} ({pagination.total} orders)
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(p => p + 1)}
                disabled={pagination.page >= pagination.pages}
              >
                Next
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      )}

      {/* Sub Child Part Orders — In-House route only (Out-Source/Purchase
          orders for the same level live at /accounts/purchases/sub-child-
          job-work instead — see SubChildJobWork.jsx). Cron-raised only, no
          manual creation. "Plan" navigates straight to Process Execution
          (ProcessExecution.jsx's orderKind:'SubChildPart' support) — the
          standalone detail dialog this tab used to open here was retired in
          favor of that, same as Child Part's own Plan button above. */}
      {orderTab === 'SubChildPart' && (
      <Card className="border-none shadow-sm">
        <CardContent className="p-0">
          {/* Same shape as the Machine / Child Part table (2026-11-14). */}
          <div ref={scpBoxRef} className={tableBox(scpBoxWide)}>
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className={TH}>Order</th>
                  <th className={TH}>Sub Child Part</th>
                  <th className={TH}>Qty</th>
                  <th className={TH}>Status</th>
                  <th className={TH}>Delivery</th>
                  <th className={`${TH} text-right`}>Action</th>
                </tr>
              </thead>
              <tbody>
                {ordersLoading ? (
                  <tr><td colSpan={6} className="text-center py-12 text-slate-400">Loading orders...</td></tr>
                ) : orders.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-12 text-slate-400">In-house Sub Child Part orders will appear here.</td></tr>
                ) : orders.map(group => {
                  const o = group.machines?.[0];
                  if (!o) return null;
                  const overdue = o.status !== 'Completed' && isPastDue(o.deliveryDate);
                  return (
                    <tr key={o._id || o.id} className="border-b border-slate-50 hover:bg-slate-50/60 align-top">
                      <td className={TD}>
                        <div className="font-mono text-xs font-bold text-slate-700 whitespace-nowrap">{o.orderId}</div>
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {o.deliverToParent && o.parentOrderNo ? (
                            <span className={`${CHIP} bg-indigo-50 text-indigo-700 border-indigo-200`} title={`Built for ${o.parentOrderNo} — delivers straight to it`}>
                              <Link2 className="h-3 w-3 mr-0.5" />For {o.parentOrderNo}
                            </span>
                          ) : (
                            <span className={`${CHIP} bg-violet-50 text-violet-700 border-violet-200`}>Stock</span>
                          )}
                        </div>
                        {o.replacesLostOf?.orderCode && <span className="block text-[11px] text-slate-500 mt-1">replaces {o.replacesLostOf.why?.startsWith('Scrap') || o.replacesLostOf.why?.startsWith('Reject') ? 'scrap' : 'lost'} on {o.replacesLostOf.orderCode}</span>}
                      </td>
                      <td className={TD}>
                        <div className="font-medium text-slate-800">{o.machineName}</div>
                        <div className="text-[11px] text-slate-400 font-mono">{o.machineCode}</div>
                        {(o.subChildPartJobWorkTypes || []).length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 mt-1.5" title="Outsourced (job work) steps">
                            <span className="text-[10px] text-slate-400">Job work:</span>
                            {o.subChildPartJobWorkTypes.map(t => (
                              <span key={t} className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">{t}</span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className={`${TD} text-slate-700`}>
                        <span className="font-semibold">{o.orderQuantity}</span>
                        {o.closedAllLost
                          ? <span className="block text-[11px] font-semibold text-red-700">All lost at the vendor: 0 made</span>
                          : (o.lostAtVendor || []).length > 0 && <span className="block text-[11px] text-amber-700">{o.lostAtVendor.reduce((s, l) => s + l.qty, 0)} lost at vendor</span>}
                        {(o.replacements || []).length > 0 && <span className="block text-[11px] text-amber-700">{o.replacements.reduce((s, x) => s + x.qty, 0)} scrapped → {o.replacements.map(x => x.orderCode).join(', ')}</span>}
                      </td>
                      <td className={TD}>
                        <div className="flex flex-wrap gap-1">
                          <span className={`${CHIP} gap-1 ${statusColor[o.status]}`}>{statusIcon[o.status]}{o.status}</span>
                          <span className={`${CHIP} ${priorityColor[o.priority]}`}>{o.priority}</span>
                        </div>
                      </td>
                      <td className={`${TD} text-xs font-semibold whitespace-nowrap ${overdue ? 'text-red-600' : 'text-slate-600'}`}>
                        {o.deliveryDate}
                        {overdue && <span className="block text-red-500">Overdue</span>}
                      </td>
                      <td className={`${TD} text-right`}>
                        {/* Same reasoning as Child Part's own Plan button —
                            always exactly one order per group here too. The
                            whole build/QC flow now lives on Process
                            Execution (see ProcessExecution.jsx's
                            orderKind:'SubChildPart' support) — this button
                            used to open a standalone modal instead. */}
                        {!o.closedAllLost && <Button size="sm" variant="outline" onClick={() => goToProcessExecution(o._id || o.id)}>
                          Plan
                        </Button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
      )}

      {/* Plan Modal — order-level summary + a clickable list of the order's
          machines. Clicking a machine opens its own existing detail dialog
          below, completely unchanged — this is purely a new grouping layer
          on top of what was already there. */}
      <Dialog open={!!planGroupLive} onOpenChange={() => setPlanGroup(null)}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          {planGroupLive && (() => {
            const machines = planGroupLive.machines || [];
            const primary = machines[0] || {};
            const isMulti = machines.length > 1;
            const realOrderId = getRealOrderId(primary);
            const hasRejected = machines.some(m => m.source === 'QC_Rejected');
            const { position, total, pct } = groupProgress(machines);
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-slate-900">
                    <ClipboardList className="h-5 w-5 text-blue-600" />
                    {realOrderId || primary.orderId || primary.id}
                    {hasRejected && (
                      <span className="ml-2 px-2 py-0.5 bg-red-100 text-red-700 text-xs font-semibold rounded-full border border-red-200">
                        {isMulti ? 'HAS REJECTED MACHINE' : 'QC REJECTED'}
                      </span>
                    )}
                  </DialogTitle>
                </DialogHeader>

                <div className="space-y-5 py-2">
                  {/* Order Info */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                    <div className="bg-blue-50 rounded-lg p-3 border border-blue-100">
                      <p className="text-xs text-blue-500 mb-1">Machines</p>
                      <p className="font-bold text-blue-800 text-base">{machines.length}</p>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-3">
                      <p className="text-xs text-slate-400 mb-1">Priority</p>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${priorityColor[primary.priority]}`}>{primary.priority}</span>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-3">
                      <p className="text-xs text-slate-400 mb-1">Delivery</p>
                      <p className="font-semibold text-slate-800">{primary.deliveryDate}</p>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-3">
                      <p className="text-xs text-slate-400 mb-1">Progress</p>
                      <p className="font-semibold text-slate-800">{isMulti ? `${position}/${total} · ` : ''}{pct}%</p>
                    </div>
                  </div>

                  {/* Status breakdown */}
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(groupStatusCounts(machines)).map(([st, count]) => (
                      <span key={st} className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusColor[st]}`}>
                        {statusIcon[st]} {isMulti ? `${count} ` : ''}{st}
                      </span>
                    ))}
                  </div>

                  {/* Machines list — click one to open its full detail (BOM,
                      process steps, QC, material demands — unchanged). */}
                  <div>
                    <h3 className="text-sm font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                      <Layers className="h-4 w-4" /> Machines in this order
                    </h3>
                    <div className="space-y-2">
                      {machines.map(m => {
                        const mProgress = computeOrderProgress(m);
                        return (
                          <button
                            key={m._id}
                            type="button"
                            onClick={() => goToProcessExecution(m._id || m.id)}
                            className="w-full text-left border border-slate-200 rounded-lg p-3 hover:border-blue-300 hover:bg-blue-50/50 transition-colors flex items-center justify-between gap-3"
                          >
                            <div>
                              <p className="font-medium text-slate-900 flex items-center gap-1.5">
                                {m.machineName}
                                {(m.orderQuantity || 1) > 1 && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700">×{m.orderQuantity}</span>
                                )}
                              </p>
                              <p className="text-xs text-slate-400">{m.machineCode}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${statusColor[m.status]}`}>
                                {statusIcon[m.status]} {m.status}
                              </span>
                              <span className="text-xs text-slate-500 font-semibold w-9 text-right">{mProgress}%</span>
                              <ChevronRight className="h-4 w-4 text-slate-400" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <NewStockOrderDialog open={addOpen} onOpenChange={setAddOpen} startKind={orderTab} />

    </div>
  );
}
