// Feature 26 (24 Nov 2026): Super Admin pages per company — shared hook, picker, header, formats.
// Server: /api/super-admin (docs/client-features-2026-11/26-super-admin-logic.md).
import React, { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useSearch } from 'wouter';
import { Building2 } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';

const KEY = 'samtek.superAdminCompany';
const readSaved = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
const save = (v) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* private window */ } };

/** The company picked ('' = all), from ?company= in the address, else the last one picked. */
export function useSaCompany() {
  const search = useSearch();
  const [location, setLocation] = useLocation();
  const fromUrl = new URLSearchParams(search).get('company');
  const company = fromUrl ?? readSaved();
  // Carry the remembered company into the address, so links and refreshes keep it.
  useEffect(() => { if (fromUrl === null && company) setLocation(`${location}?company=${company}`, { replace: true }); }, [fromUrl, company, location]);
  const setCompany = (id) => { save(id); setLocation(id ? `${location}?company=${id}` : location, { replace: true }); };
  return [company, setCompany];
}
/** A Super Admin page path with the company kept. */
export const withCompany = (path, company) => (company ? `${path}${path.includes('?') ? '&' : '?'}company=${company}` : path);

export function useSaCompanies() {
  return useQuery({ queryKey: ['sa-picker-companies'], queryFn: () => apiRequest('GET', '/api/super-admin/picker-companies').then((r) => r?.data || []), staleTime: 5 * 60 * 1000 });
}

export function CompanyPicker({ value, onChange }) {
  const { data: companies = [] } = useSaCompanies();
  return (
    <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-sm">
      <Building2 className="h-4 w-4 text-purple-600" />
      <span className="text-xs font-medium text-slate-500">Company</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-8 min-w-[12rem] bg-transparent text-sm font-semibold text-slate-800 outline-none">
        <option value="">All companies</option>
        {companies.map((c) => <option key={c._id} value={c._id}>{c.name}{c.city ? ` · ${c.city}` : ''}{c.isActive ? '' : ' (inactive)'}</option>)}
      </select>
    </label>
  );
}

/** Title + the company picker + what's being shown. */
export function SaHeader({ icon: Icon, title, subtitle, company, setCompany }) {
  const { data: companies = [] } = useSaCompanies();
  const picked = companies.find((c) => String(c._id) === String(company));
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">{Icon && <Icon className="h-6 w-6 text-purple-600" />} {title}</h1>
        <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
        <p className="mt-1 text-xs font-semibold text-purple-700">Showing: {picked ? `${picked.name}${picked.city ? `, ${picked.city}` : ''}` : 'All companies'}</p>
      </div>
      <CompanyPicker value={company} onChange={setCompany} />
    </div>
  );
}

export const rupees = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n) || 0);
export const dateText = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '–');
export const VALUE_NOTE = 'Order value counts approved, in production and completed orders (not pending, rejected or cancelled).';
export const STATUS = {
  pending: ['Pending', 'bg-amber-50 text-amber-700'],
  pending_service_approval: ['Waiting for service', 'bg-amber-50 text-amber-700'],
  rejected_by_service: ['Rejected by service', 'bg-red-50 text-red-700'],
  approved: ['Approved', 'bg-blue-50 text-blue-700'],
  rejected: ['Rejected', 'bg-red-50 text-red-700'],
  in_production: ['In production', 'bg-indigo-50 text-indigo-700'],
  completed: ['Completed', 'bg-emerald-50 text-emerald-700'],
  cancelled: ['Cancelled', 'bg-slate-100 text-slate-500'],
};
export function StatusChip({ status }) {
  const [label, cls] = STATUS[status] || [status || '–', 'bg-slate-100 text-slate-600'];
  return <span className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold ${cls}`}>{label}</span>;
}
export function Tile({ label, value, note }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value}</p>
      {note && <p className="mt-0.5 text-[11px] text-slate-400">{note}</p>}
    </div>
  );
}
export function Pager({ page, total, limit, onPage }) {
  const pages = Math.max(1, Math.ceil((total || 0) / (limit || 20)));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 px-3 py-2 text-xs text-slate-600">
      <button type="button" className="rounded border border-slate-200 px-2 py-1 disabled:opacity-40" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span>Page {page} of {pages} · {total} in all</span>
      <button type="button" className="rounded border border-slate-200 px-2 py-1 disabled:opacity-40" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}
