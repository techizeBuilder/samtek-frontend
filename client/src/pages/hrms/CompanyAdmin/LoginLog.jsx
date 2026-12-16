// Feature 64 (15 Dec 2026): the login log — every sign-in attempt (kept 180 days) and each person's last sign-in.
// The Company Admin sees their company; a Super Admin picks a company, or "Unknown logins" (names nobody has).
// Server: /api/login-log (services/access/loginLog.js). server/docs/client-features-2026-12/64-login-log-plan.md
import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search } from 'lucide-react';

const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : 'Never');
const CHIP = (r) => (r === 'Success' ? 'bg-emerald-50 text-emerald-700' : r === 'Unknown login' || r === 'Wrong password' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800');
const sel = 'h-9 rounded-md border border-gray-200 bg-white px-2 text-sm';

function useDebounced(v, ms = 350) { const [d, setD] = useState(v); useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]); return d; }

function Pager({ d, page, setPage }) {
  if (!d || d.pages <= 1) return null;
  return <div className="flex items-center justify-center gap-2 text-sm"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span className="text-gray-500">Page {d.page} of {d.pages}</span><Button size="sm" variant="outline" disabled={page >= d.pages} onClick={() => setPage(page + 1)}>Next</Button></div>;
}

export default function LoginLog() {
  const { user } = useAuth();
  const sa = ['Super Admin', 'Superadmin'].includes(user?.role);
  const [tab, setTab] = useState('log');
  const [company, setCompany] = useState('');
  const [person, setPerson] = useState(''); const dp = useDebounced(person);
  const [result, setResult] = useState('');
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [tab, company, dp, result, from, to]);
  const companies = useQuery({ queryKey: ['companies-public'], queryFn: () => apiRequest('GET', '/api/companies/public?limit=500'), enabled: sa, staleTime: 5 * 60 * 1000 }).data?.companies || [];
  const qs = new URLSearchParams({ page: String(page), ...(company ? { company } : {}), ...(tab === 'log' ? { ...(dp ? { person: dp } : {}), ...(result ? { result } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) } : {}) }).toString();
  const res = useQuery({
    queryKey: ['login-log', tab, qs], placeholderData: (p) => p,
    queryFn: () => apiRequest('GET', `/api/login-log${tab === 'people' ? '/people' : ''}?${qs}`), enabled: tab === 'log' || !sa || (!!company && company !== 'none'),
  });
  const d = res.data;
  return (
    <div className="space-y-4 p-4 md:p-6">
      <div><h1 className="text-2xl font-bold text-gray-900">Login log</h1><p className="text-sm text-gray-500">Every sign-in attempt, kept 180 days: who, when, from where, and whether it worked.</p></div>
      <div className="flex gap-1 border-b border-gray-200">{[['log', 'Sign-ins'], ['people', 'Last sign-in per person']].map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === k ? 'border-gray-900 font-semibold text-gray-900' : 'border-transparent text-gray-500'}`}>{l}</button>)}</div>
      <div className="flex flex-wrap items-end gap-2">
        {sa && <select aria-label="Company" className={sel} value={company} onChange={(e) => setCompany(e.target.value)}>
          <option value="">{tab === 'people' ? 'Pick a company' : 'All companies'}</option>
          {tab === 'log' && <option value="none">Unknown logins (no company)</option>}
          {companies.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>}
        {tab === 'log' && <>
          <div className="relative"><Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" /><Input className="h-9 w-56 pl-8" placeholder="Person or login name" value={person} onChange={(e) => setPerson(e.target.value)} /></div>
          <select aria-label="Result" className={sel} value={result} onChange={(e) => setResult(e.target.value)}><option value="">Any result</option><option value="failed">Failed only</option>{(d?.results || []).map((r) => <option key={r} value={r}>{r}</option>)}</select>
          <label className="text-xs text-gray-500">From <Input type="date" className="h-9 w-40" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="text-xs text-gray-500">To <Input type="date" className="h-9 w-40" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        </>}
        {d && <span className="text-sm text-gray-400">{d.total.toLocaleString('en-IN')} {tab === 'log' ? 'attempts' : 'people'}</span>}
      </div>
      {tab === 'people' && sa && (!company || company === 'none') ? <p className="text-sm text-gray-400">Pick a company.</p>
        : res.isError ? <p className="text-sm text-red-600">{res.error.message}</p> : !d ? <div className="h-48 animate-pulse rounded-xl bg-gray-100" /> : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          {tab === 'log' ? (
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b text-left text-xs text-gray-500"><th className="px-3 py-2 font-medium">When</th><th className="px-3 py-2 font-medium">Person</th><th className="px-3 py-2 font-medium">Login name typed</th><th className="px-3 py-2 font-medium">Result</th><th className="px-3 py-2 font-medium">IP</th><th className="px-3 py-2 font-medium">Device</th></tr></thead>
              <tbody>{!d.rows.length ? <tr><td colSpan={6} className="px-3 py-8 text-center text-gray-400">No sign-ins match.</td></tr> : d.rows.map((r) => (
                <tr key={r.id} className="border-b border-gray-50"><td className="whitespace-nowrap px-3 py-2 text-gray-600">{when(r.at)}</td><td className="px-3 py-2">{r.userName || <span className="text-gray-400">–</span>}</td><td className="px-3 py-2 text-gray-600">{r.loginName}</td>
                  <td className="px-3 py-2"><span className={`rounded px-1.5 py-0.5 text-xs font-medium ${CHIP(r.result)}`}>{r.result}</span></td><td className="px-3 py-2 font-mono text-xs text-gray-600">{r.ip || '–'}</td><td className="px-3 py-2 text-gray-600">{r.device}</td></tr>
              ))}</tbody>
            </table>
          ) : (
            <table className="w-full min-w-[480px] text-sm">
              <thead><tr className="border-b text-left text-xs text-gray-500"><th className="px-3 py-2 font-medium">Person</th><th className="px-3 py-2 font-medium">Role</th><th className="px-3 py-2 font-medium">Last signed in</th></tr></thead>
              <tbody>{d.people.map((p) => <tr key={p.id} className="border-b border-gray-50"><td className="px-3 py-2">{p.name}</td><td className="px-3 py-2 text-gray-600">{p.role}</td><td className={`px-3 py-2 ${p.lastLogin ? 'text-gray-700' : 'text-amber-700'}`}>{when(p.lastLogin)}</td></tr>)}</tbody>
            </table>
          )}
        </div>
      )}
      <Pager d={d} page={page} setPage={setPage} />
      {tab === 'people' && <p className="text-xs text-gray-500">Never-used logins first, then the longest unused. "Last signed in" is recorded from 15 Dec 2026 on.</p>}
    </div>
  );
}
