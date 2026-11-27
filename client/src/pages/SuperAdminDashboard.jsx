// Super Admin Dashboard (feature 26, 24 Nov 2026): all companies side by side, or one company's
// numbers and latest orders, customers and leads. docs/client-features-2026-11/26-super-admin-logic.md
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { Activity, FileText } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { SaHeader, useSaCompany, withCompany, rupees, dateText, StatusChip, Tile, VALUE_NOTE } from '@/components/superAdmin/saUi';

export default function SuperAdminDashboard() {
  const [company, setCompany] = useSaCompany();
  const { data, isLoading, error } = useQuery({
    queryKey: ['sa-dashboard', company],
    queryFn: () => apiRequest('GET', `/api/super-admin/dashboard${company ? `?company=${company}` : ''}`).then((r) => r?.data),
  });
  return (
    <div className="min-h-screen space-y-5 bg-slate-50 p-4 md:p-6">
      <SaHeader icon={Activity} title="Super Admin Dashboard" subtitle="Every company side by side; pick one to see its own numbers." company={company} setCompany={setCompany} />
      {isLoading && <p className="py-10 text-center text-sm text-slate-400">Loading…</p>}
      {error && <p className="text-sm text-red-600">{error.message}</p>}
      {data?.scope === 'all' && <AllCompanies data={data} onPick={setCompany} />}
      {data?.scope === 'company' && <OneCompany data={data} company={company} />}
    </div>
  );
}

function AllCompanies({ data, onPick }) {
  const t = data.total;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Tile label="Companies" value={t.companies} />
        <Tile label="Orders" value={t.orders} />
        <Tile label="Order value" value={rupees(t.orderValue)} note="approved and later" />
        <Tile label="Open orders" value={t.openOrders} />
        <Tile label="Customers" value={t.customers} />
        <Tile label="Leads (Deal Won)" value={`${t.leads} (${t.dealWon})`} />
      </div>
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-4 py-3">
          <p className="font-semibold text-slate-800">Companies</p>
          <p className="text-xs text-slate-500">Click a company to see its own dashboard. {VALUE_NOTE}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <th className="px-4 py-2">Company</th><th className="px-3 py-2 text-right">Orders</th><th className="px-3 py-2 text-right">Order value</th><th className="px-3 py-2 text-right">Open</th>
              <th className="px-3 py-2 text-right">Customers</th><th className="px-3 py-2 text-right">Leads (won)</th><th className="px-3 py-2 text-right">Users</th><th className="px-3 py-2">Last order</th><th className="px-4 py-2" />
            </tr></thead>
            <tbody>
              {data.companies.map((c) => (
                <tr key={c._id} className="cursor-pointer border-t border-slate-100 hover:bg-purple-50/40" onClick={() => onPick(String(c._id))}>
                  <td className="px-4 py-2.5"><p className="font-medium text-slate-800">{c.name}{!c.isActive && <span className="ml-1 text-[11px] text-slate-400">(inactive)</span>}</p><p className="text-xs text-slate-400">{c.city}</p></td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{c.orders}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{rupees(c.orderValue)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{c.openOrders}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{c.customers}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{c.leads} ({c.dealWon})</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{c.users}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{dateText(c.lastOrder)}</td>
                  <td className="px-4 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <Link href={`/super-admin/companies/${c._id}/report`} className="inline-flex items-center gap-1 text-xs font-medium text-purple-700 hover:underline"><FileText className="h-3.5 w-3.5" /> Full report</Link>
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
                <td className="px-4 py-2.5">Total</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{t.orders}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{rupees(t.orderValue)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{t.openOrders}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{t.customers}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{t.leads} ({t.dealWon})</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{t.users}</td>
                <td colSpan={2} />
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function Panel({ title, link, children, empty }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <p className="font-semibold text-slate-800">{title}</p>
        {link && <Link href={link} className="text-xs font-medium text-purple-700 hover:underline">See all</Link>}
      </div>
      <div className="divide-y divide-slate-100">{children}</div>
      {empty && <p className="px-4 py-6 text-center text-xs text-slate-400">{empty}</p>}
    </div>
  );
}

function OneCompany({ data, company }) {
  const n = data.numbers || {};
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{VALUE_NOTE}</p>
        <Link href={`/super-admin/companies/${company}/report`} className="inline-flex items-center gap-1 text-sm font-medium text-purple-700 hover:underline"><FileText className="h-4 w-4" /> Full company report</Link>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Tile label="Orders" value={n.orders ?? 0} />
        <Tile label="Order value" value={rupees(n.orderValue)} note="approved and later" />
        <Tile label="Open orders" value={n.openOrders ?? 0} />
        <Tile label="Customers" value={n.customers ?? 0} />
        <Tile label="Leads (Deal Won)" value={`${n.leads ?? 0} (${n.dealWon ?? 0})`} />
        <Tile label="Users" value={n.users ?? 0} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Latest orders" link={withCompany('/super-admin/orders', company)} empty={!data.recentOrders.length && 'No orders yet.'}>
          {data.recentOrders.map((o) => (
            <div key={o._id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
              <div className="min-w-0"><p className="font-medium text-slate-800">{o.orderCode || `ORD-${String(o._id).slice(-6)}`}</p><p className="truncate text-xs text-slate-500">{o.customer?.name || '–'} · {dateText(o.createdAt)}</p></div>
              <div className="text-right"><p className="font-semibold tabular-nums">{rupees(o.totalAmount)}</p><StatusChip status={o.status} /></div>
            </div>
          ))}
        </Panel>
        <Panel title="Latest customers" link={withCompany('/super-admin/customers', company)} empty={!data.recentCustomers.length && 'No customers yet.'}>
          {data.recentCustomers.map((c) => (
            <div key={c._id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
              <div className="min-w-0"><p className="font-medium text-slate-800">{c.name}</p><p className="truncate text-xs text-slate-500">{c.contactPerson || '–'}{c.city ? ` · ${c.city}` : ''}</p></div>
              <span className={`text-[11px] font-semibold ${c.active === 'Yes' ? 'text-emerald-700' : 'text-slate-400'}`}>{c.active === 'Yes' ? 'Active' : 'Inactive'}</span>
            </div>
          ))}
        </Panel>
        <Panel title="Latest leads" link={`/super-admin/companies/${company}/report`} empty={!data.recentLeads.length && 'No leads yet.'}>
          {data.recentLeads.map((l) => (
            <div key={l._id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
              <div className="min-w-0"><p className="font-medium text-slate-800">{l.leadCode} · {l.companyName}</p><p className="truncate text-xs text-slate-500">{l.assignedTo?.fullName || l.assignedTo?.username || 'Not assigned'} · {dateText(l.createdAt)}</p></div>
              <span className={`whitespace-nowrap text-[11px] font-semibold ${l.status === 'Won' || l.stage === 'Deal Won' ? 'text-emerald-700' : 'text-slate-500'}`}>{l.status === 'Won' || l.stage === 'Deal Won' ? 'Won' : l.status}</span>
            </div>
          ))}
        </Panel>
      </div>
    </>
  );
}
