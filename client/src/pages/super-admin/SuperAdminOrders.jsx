// Super Admin → Orders (feature 26, 24 Nov 2026): per company, all 8 statuses, paged on the server.
import ProductName from '@/components/products/ProductName'; // feature 68: name, variant under it
import { productLabel, variantOf } from '@/lib/productLabel'; // feature 68: one line in sentences
import React, { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Receipt, Search } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SaHeader, useSaCompany, rupees, dateText, StatusChip, STATUS, Tile, Pager, VALUE_NOTE } from '@/components/superAdmin/saUi';

export default function SuperAdminOrders() {
  const [company, setCompany] = useSaCompany();
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => { setPage(1); }, [company, status, from, to]);
  const params = new URLSearchParams({ page, limit: 20, ...(company && { company }), ...(status !== 'all' && { status }), ...(q && { search: q }), ...(from && { from }), ...(to && { to }) });
  const { data, isLoading, error } = useQuery({
    queryKey: ['sa-orders', params.toString()],
    queryFn: () => apiRequest('GET', `/api/super-admin/orders?${params}`).then((r) => r?.data),
    placeholderData: keepPreviousData,
  });
  const s = data?.summary || {};
  return (
    <div className="min-h-screen space-y-5 bg-slate-50 p-4 md:p-6">
      <SaHeader icon={Receipt} title="Orders" subtitle="Customer orders, per company or all together." company={company} setCompany={setCompany} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Tile label="Orders (this filter)" value={s.orders ?? 0} />
        <Tile label="Order value" value={rupees(s.orderValue)} note="approved and later" />
        <Tile label="Open orders" value={s.openOrders ?? 0} note="pending to in production" />
      </div>
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 text-sm">
            <option value="all">All statuses</option>
            {(data?.statuses || Object.keys(STATUS)).map((k) => <option key={k} value={k}>{STATUS[k]?.[0] || k}</option>)}
          </select>
          <label className="flex items-center gap-1 text-xs text-slate-500">From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 text-sm" /></label>
          <label className="flex items-center gap-1 text-xs text-slate-500">To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 text-sm" /></label>
          <div className="relative ml-auto"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Order code or customer" className="h-9 w-60 rounded-md border border-slate-200 pl-8 pr-2 text-sm" /></div>
        </div>
        <p className="px-4 pt-2 text-[11px] text-slate-400">{VALUE_NOTE}</p>
        {error && <p className="px-4 py-3 text-sm text-red-600">{error.message}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase text-slate-500">
              <th className="px-4 py-2">Order</th><th className="px-3 py-2">Company</th><th className="px-3 py-2">Customer</th><th className="px-3 py-2">Sales person</th>
              <th className="px-3 py-2 text-right">Amount</th><th className="px-3 py-2">Status</th><th className="px-4 py-2">Date</th>
            </tr></thead>
            <tbody>
              {isLoading && <tr><td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">Loading…</td></tr>}
              {!isLoading && (data?.orders || []).length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">No orders match.</td></tr>}
              {(data?.orders || []).map((o) => (
                <tr key={o._id} className="cursor-pointer border-t border-slate-100 hover:bg-purple-50/40" onClick={() => setOpenId(o._id)}>
                  <td className="px-4 py-2.5 font-medium text-slate-800">{o.orderCode || o.orderNumber || `ORD-${String(o._id).slice(-6)}`}</td>
                  <td className="px-3 py-2.5 text-xs">{o.companyId?.name || o.companyId?.unitName || '–'}</td>
                  <td className="px-3 py-2.5"><p>{o.customer?.name || '–'}</p><p className="text-xs text-slate-400">{o.customer?.contactPerson || ''}</p></td>
                  <td className="px-3 py-2.5 text-xs">{o.salesPerson?.fullName || o.salesPerson?.username || '–'}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{rupees(o.totalAmount)}</td>
                  <td className="px-3 py-2.5"><StatusChip status={o.status} /></td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-xs text-slate-500">{dateText(o.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={data?.page || page} total={data?.total} limit={data?.limit} onPage={setPage} />
      </div>
      {openId && <OrderDialog id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function OrderDialog({ id, onClose }) {
  const { data: o, isLoading } = useQuery({ queryKey: ['sa-order', id], queryFn: () => apiRequest('GET', `/api/super-admin/orders/${id}`).then((r) => r?.data) });
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>{o ? (o.orderCode || o.orderNumber || 'Order') : 'Order'}</DialogTitle></DialogHeader>
        {isLoading && <p className="text-sm text-slate-400">Loading…</p>}
        {o && (
          <div className="space-y-4 text-sm">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <p className="font-semibold text-slate-700">Order</p>
                <p><span className="text-slate-500">Company:</span> {o.companyId?.name || o.companyId?.unitName || '–'}</p>
                <p><span className="text-slate-500">Date:</span> {dateText(o.createdAt)}</p>
                <p className="flex items-center gap-2"><span className="text-slate-500">Status:</span> <StatusChip status={o.status} /></p>
                <p><span className="text-slate-500">Sales person:</span> {o.salesPerson?.fullName || o.salesPerson?.username || '–'}</p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-slate-700">Customer</p>
                <p>{o.customer?.name || '–'}</p>
                <p className="text-slate-500">{[o.customer?.contactPerson, o.customer?.mobile, o.customer?.email].filter(Boolean).join(' · ')}</p>
                <p className="text-slate-500">{[o.customer?.address, o.customer?.city].filter(Boolean).join(', ')}</p>
              </div>
            </div>
            {(o.products || []).length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs uppercase text-slate-500"><th className="py-1.5">Product</th><th className="py-1.5">Code</th><th className="py-1.5 text-right">Qty</th><th className="py-1.5 text-right">Price</th><th className="py-1.5 text-right">Total</th></tr></thead>
                  <tbody>
                    {o.products.map((it, i) => (
                      <tr key={i} className="border-t border-slate-100">
                        <td className="py-1.5"><ProductName item={it.product} name={it.product?.name || it.name || '–'} nameClassName="" /></td><td className="py-1.5 text-xs">{it.product?.code || it.code || '–'}</td>
                        <td className="py-1.5 text-right tabular-nums">{it.quantity}</td><td className="py-1.5 text-right tabular-nums">{rupees(it.price)}</td>
                        <td className="py-1.5 text-right font-semibold tabular-nums">{rupees((it.quantity || 0) * (it.price || 0))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-right text-base font-bold">Total {rupees(o.totalAmount)}</p>
            {o.notes && <p className="rounded bg-slate-50 p-2 text-slate-600">{o.notes}</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
