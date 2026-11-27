// Super Admin → Customers (feature 26, 24 Nov 2026): per company, with each customer's orders and
// order value, paged on the server.
import React, { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Users, Search } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SaHeader, useSaCompany, rupees, dateText, StatusChip, Tile, Pager, VALUE_NOTE } from '@/components/superAdmin/saUi';

export default function SuperAdminCustomers() {
  const [company, setCompany] = useSaCompany();
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => { setPage(1); }, [company, status]);
  const params = new URLSearchParams({ page, limit: 20, ...(company && { company }), ...(status !== 'all' && { status }), ...(q && { search: q }) });
  const { data, isLoading, error } = useQuery({
    queryKey: ['sa-customers', params.toString()],
    queryFn: () => apiRequest('GET', `/api/super-admin/customers?${params}`).then((r) => r?.data),
    placeholderData: keepPreviousData,
  });
  const s = data?.summary || {};
  return (
    <div className="min-h-screen space-y-5 bg-slate-50 p-4 md:p-6">
      <SaHeader icon={Users} title="Customers" subtitle="Customers per company, with their orders and order value." company={company} setCompany={setCompany} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Tile label="Customers (this filter)" value={s.customers ?? 0} />
        <Tile label="Active" value={s.active ?? 0} />
        <Tile label="Inactive" value={(s.customers ?? 0) - (s.active ?? 0)} />
      </div>
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 text-sm">
            <option value="all">Active and inactive</option><option value="active">Active</option><option value="inactive">Inactive</option>
          </select>
          <div className="relative ml-auto"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, contact, mobile, city" className="h-9 w-64 rounded-md border border-slate-200 pl-8 pr-2 text-sm" /></div>
        </div>
        <p className="px-4 pt-2 text-[11px] text-slate-400">{VALUE_NOTE}</p>
        {error && <p className="px-4 py-3 text-sm text-red-600">{error.message}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase text-slate-500">
              <th className="px-4 py-2">Customer</th><th className="px-3 py-2">Company</th><th className="px-3 py-2">Contact</th><th className="px-3 py-2">City</th>
              <th className="px-3 py-2 text-right">Orders</th><th className="px-3 py-2 text-right">Order value</th><th className="px-3 py-2">Last order</th><th className="px-4 py-2">Status</th>
            </tr></thead>
            <tbody>
              {isLoading && <tr><td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-400">Loading…</td></tr>}
              {!isLoading && (data?.customers || []).length === 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-400">No customers match.</td></tr>}
              {(data?.customers || []).map((c) => (
                <tr key={c._id} className="cursor-pointer border-t border-slate-100 hover:bg-purple-50/40" onClick={() => setOpenId(c._id)}>
                  <td className="px-4 py-2.5 font-medium text-slate-800">{c.name}</td>
                  <td className="px-3 py-2.5 text-xs">{c.company?.name || '–'}</td>
                  <td className="px-3 py-2.5"><p className="text-xs">{c.contactPerson || '–'}</p><p className="text-xs text-slate-400">{c.mobile || c.email || ''}</p></td>
                  <td className="px-3 py-2.5 text-xs">{c.city || '–'}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{c.orders}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{rupees(c.orderValue)}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-xs text-slate-500">{dateText(c.lastOrder)}</td>
                  <td className="px-4 py-2.5"><span className={`text-[11px] font-semibold ${c.active === 'Yes' ? 'text-emerald-700' : 'text-slate-400'}`}>{c.active === 'Yes' ? 'Active' : 'Inactive'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={data?.page || page} total={data?.total} limit={data?.limit} onPage={setPage} />
      </div>
      {openId && <CustomerDialog id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function CustomerDialog({ id, onClose }) {
  const { data: d, isLoading } = useQuery({ queryKey: ['sa-customer', id], queryFn: () => apiRequest('GET', `/api/super-admin/customers/${id}`).then((r) => r?.data) });
  const c = d?.customer, n = d?.numbers || {};
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>{c?.name || 'Customer'}</DialogTitle></DialogHeader>
        {isLoading && <p className="text-sm text-slate-400">Loading…</p>}
        {c && (
          <div className="space-y-3 text-sm">
            <p className="text-xs text-slate-500">{[c.companyId?.name, c.contactPerson, c.mobile, c.email, [c.address, c.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</p>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <Tile label="Orders" value={n.orders} /><Tile label="Order value" value={rupees(n.orderValue)} />
              <Tile label="Open orders" value={n.openOrders} /><Tile label="Last order" value={dateText(n.lastOrder)} />
            </div>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs uppercase text-slate-500"><th className="py-1.5">Order</th><th className="py-1.5">Sales person</th><th className="py-1.5 text-right">Amount</th><th className="py-1.5">Status</th><th className="py-1.5">Date</th></tr></thead>
              <tbody>
                {(d.recentOrders || []).length === 0 && <tr><td colSpan={5} className="py-4 text-center text-xs text-slate-400">No orders yet.</td></tr>}
                {(d.recentOrders || []).map((o) => (
                  <tr key={o._id} className="border-t border-slate-100">
                    <td className="py-1.5 font-medium">{o.orderCode || `ORD-${String(o._id).slice(-6)}`}</td><td className="py-1.5 text-xs">{o.salesPerson?.fullName || o.salesPerson?.username || '–'}</td>
                    <td className="py-1.5 text-right tabular-nums">{rupees(o.totalAmount)}</td><td className="py-1.5"><StatusChip status={o.status} /></td><td className="py-1.5 text-xs text-slate-500">{dateText(o.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(d.recentOrders || []).length === 50 && <p className="text-[11px] text-slate-400">The latest 50 orders are shown.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
