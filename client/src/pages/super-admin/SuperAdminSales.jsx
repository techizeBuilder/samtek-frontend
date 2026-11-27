// Super Admin → Sales (feature 26, 24 Nov 2026): the real sales roles (Sales Head, Sales Employee,
// and the older "Sales"), per company, with orders, order value, leads and Deal Won.
import React, { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { TrendingUp, Search } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SaHeader, useSaCompany, rupees, dateText, StatusChip, Tile, Pager, VALUE_NOTE } from '@/components/superAdmin/saUi';

export default function SuperAdminSales() {
  const [company, setCompany] = useSaCompany();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('orderValue');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => { setPage(1); }, [company, sort]);
  const params = new URLSearchParams({ page, limit: 20, sort, ...(company && { company }), ...(q && { search: q }) });
  const { data, isLoading, error } = useQuery({
    queryKey: ['sa-sales', params.toString()],
    queryFn: () => apiRequest('GET', `/api/super-admin/sales?${params}`).then((r) => r?.data),
    placeholderData: keepPreviousData,
  });
  const s = data?.summary || {};
  return (
    <div className="min-h-screen space-y-5 bg-slate-50 p-4 md:p-6">
      <SaHeader icon={TrendingUp} title="Sales" subtitle="Sales Heads and Sales Employees: their orders, order value and leads." company={company} setCompany={setCompany} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Sales people" value={s.people ?? 0} />
        <Tile label="Orders" value={s.orders ?? 0} />
        <Tile label="Order value" value={rupees(s.orderValue)} note="approved and later" />
        <Tile label="Leads (Deal Won)" value={`${s.leads ?? 0} (${s.dealWon ?? 0})`} />
      </div>
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
          <label className="flex items-center gap-1 text-xs text-slate-500">Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 text-sm">
              <option value="orderValue">Order value</option><option value="orders">Orders</option><option value="leads">Leads</option><option value="name">Name</option>
            </select>
          </label>
          <div className="relative ml-auto"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or email" className="h-9 w-56 rounded-md border border-slate-200 pl-8 pr-2 text-sm" /></div>
        </div>
        <p className="px-4 pt-2 text-[11px] text-slate-400">{VALUE_NOTE}</p>
        {error && <p className="px-4 py-3 text-sm text-red-600">{error.message}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase text-slate-500">
              <th className="px-4 py-2">Sales person</th><th className="px-3 py-2">Company</th><th className="px-3 py-2 text-right">Orders</th><th className="px-3 py-2 text-right">Order value</th>
              <th className="px-3 py-2 text-right">Open</th><th className="px-3 py-2 text-right">Leads (won)</th><th className="px-4 py-2">Last order</th>
            </tr></thead>
            <tbody>
              {isLoading && <tr><td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">Loading…</td></tr>}
              {!isLoading && (data?.people || []).length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">No sales people found.</td></tr>}
              {(data?.people || []).map((p) => (
                <tr key={p._id} className="cursor-pointer border-t border-slate-100 hover:bg-purple-50/40" onClick={() => setOpen(p)}>
                  <td className="px-4 py-2.5"><p className="font-medium text-slate-800">{p.name}{!p.isActive && <span className="ml-1 text-[11px] text-slate-400">(inactive)</span>}</p><p className="text-xs text-slate-400">{p.role}</p></td>
                  <td className="px-3 py-2.5 text-xs">{p.company?.name || '–'}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{p.orders}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{rupees(p.orderValue)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{p.openOrders}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{p.leads} ({p.dealWon})</td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-xs text-slate-500">{dateText(p.lastOrder)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={data?.page || page} total={data?.total} limit={data?.limit} onPage={setPage} />
      </div>
      {open && <PersonDialog person={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function PersonDialog({ person, onClose }) {
  const [page, setPage] = useState(1);
  const { data: d, isLoading } = useQuery({
    queryKey: ['sa-sales-person', person._id, page],
    queryFn: () => apiRequest('GET', `/api/super-admin/sales-person/${person._id}?page=${page}`).then((r) => r?.data),
    placeholderData: keepPreviousData,
  });
  const n = d?.numbers || {};
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>{person.name}</DialogTitle></DialogHeader>
        <p className="text-xs text-slate-500">{person.role}{person.company ? ` · ${person.company.name}` : ''}{d?.person?.email ? ` · ${d.person.email}` : ''}</p>
        {isLoading && <p className="text-sm text-slate-400">Loading…</p>}
        {d && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <Tile label="Orders" value={n.orders} /><Tile label="Order value" value={rupees(n.orderValue)} />
              <Tile label="Open orders" value={n.openOrders} /><Tile label="Leads (won)" value={`${n.leads} (${n.dealWon})`} />
            </div>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs uppercase text-slate-500"><th className="py-1.5">Order</th><th className="py-1.5">Customer</th><th className="py-1.5 text-right">Amount</th><th className="py-1.5">Status</th><th className="py-1.5">Date</th></tr></thead>
              <tbody>
                {(d.orders || []).length === 0 && <tr><td colSpan={5} className="py-4 text-center text-xs text-slate-400">No orders yet.</td></tr>}
                {(d.orders || []).map((o) => (
                  <tr key={o._id} className="border-t border-slate-100">
                    <td className="py-1.5 font-medium">{o.orderCode || `ORD-${String(o._id).slice(-6)}`}</td><td className="py-1.5">{o.customer?.name || '–'}</td>
                    <td className="py-1.5 text-right tabular-nums">{rupees(o.totalAmount)}</td><td className="py-1.5"><StatusChip status={o.status} /></td><td className="py-1.5 text-xs text-slate-500">{dateText(o.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={d.page} total={d.total} limit={d.limit} onPage={setPage} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
