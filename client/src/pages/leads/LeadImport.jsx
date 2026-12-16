// Feature 65 (15 Dec 2026): Import leads from Excel / CSV — the Sales Head (/sales/lead-import), the Marketing Head
// (/marketing/lead-import) and the Company Admin (/hrms/CompanyAdmin/lead-import). Template → Check (nothing saved) →
// Import (the good rows only, in the background) → the report and its leads. No undo (decision N).
// Server: /api/lead-imports (services/leads/leadImport.js). server/docs/client-features-2026-12/65-lead-import-plan.md
import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { apiRequest } from '@/lib/queryClient';
import { config } from '@/config/environment';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Download, Upload, CheckCircle2, AlertTriangle, FileSpreadsheet, ArrowLeft } from 'lucide-react';

const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '–');
const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : '–');
const sel = 'h-9 rounded-md border border-gray-200 bg-white px-2 text-sm';
const th = 'px-3 py-2 font-medium';
const STATUS = { Running: 'bg-blue-50 text-blue-700', Done: 'bg-emerald-50 text-emerald-700', Stopped: 'bg-amber-50 text-amber-800' };

function Pager({ d, page, setPage }) {
  if (!d || d.pages <= 1) return null;
  return <div className="flex items-center justify-center gap-2 py-2 text-sm"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span className="text-gray-500">Page {d.page} of {d.pages}</span><Button size="sm" variant="outline" disabled={page >= d.pages} onClick={() => setPage(page + 1)}>Next</Button></div>;
}

async function downloadTemplate() {
  const token = localStorage.getItem('token');
  const res = await fetch(`${config.baseURL}/api/lead-imports/template`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' });
  if (!res.ok) {
    let message = res.statusText;
    try { message = (await res.json())?.message || message; } catch { /* not JSON */ }
    throw new Error(message);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = 'lead-import-template.xlsx';
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function Skipped({ rows }) {
  if (!rows?.length) return null;
  return (
    <div className="rounded-xl border border-amber-200 bg-white">
      <div className="border-b border-amber-100 px-3 py-2 text-sm font-medium text-amber-800">{rows.length} row{rows.length === 1 ? '' : 's'} skipped</div>
      <div className="max-h-72 overflow-auto">
        <table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-gray-500"><th className={`${th} w-20`}>Row</th><th className={th}>Why</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.row} className="border-b border-gray-50"><td className="px-3 py-1.5 text-gray-600">{r.row}</td><td className="px-3 py-1.5 text-gray-700">{r.reason}</td></tr>)}</tbody></table>
      </div>
    </div>
  );
}

/** One import: its progress while it runs, then the report and its leads. */
function ImportReport({ id, onBack, salesHead }) {
  const [page, setPage] = useState(1);
  const v = useQuery({
    queryKey: ['lead-import', id], queryFn: () => apiRequest('GET', `/api/lead-imports/${id}`),
    refetchInterval: (q) => (q.state.data?.import?.status === 'Running' ? 2000 : false),
  });
  const r = v.data?.import;
  const running = r?.status === 'Running';
  const leads = useQuery({ queryKey: ['lead-import-leads', id, page], queryFn: () => apiRequest('GET', `/api/lead-imports/${id}/leads?page=${page}`), enabled: !!r && !running, placeholderData: (p) => p });
  const d = leads.data;
  if (v.isError) return <p className="text-sm text-red-600">{v.error.message}</p>;
  if (!r) return <div className="h-40 animate-pulse rounded-xl bg-gray-100" />;
  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"><ArrowLeft className="h-4 w-4" /> All imports</button>
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <FileSpreadsheet className="h-5 w-5 text-gray-400" /><span className="font-semibold text-gray-900">{r.fileName || 'File'}</span>
          <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${STATUS[r.status]}`}>{r.status}</span>
          <span className="text-sm text-gray-500">source {r.source}{r.note ? ` · ${r.note}` : ''} · by {r.byName} · {when(r.at)}</span>
        </div>
        {running ? (
          <div className="mt-3">
            <p className="text-sm text-gray-700">Importing {r.done} of {r.toMake}…</p>
            <div className="mt-1 h-2 w-full overflow-hidden rounded bg-gray-100"><div className="h-2 bg-blue-500 transition-all" style={{ width: `${r.toMake ? Math.round((r.done / r.toMake) * 100) : 0}%` }} /></div>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <span><b className="text-emerald-700">{r.made}</b> leads made</span>
            <span><b>{r.skipped.length}</b> skipped</span>
            <span><b>{r.repeat}</b> repeat buyers (linked to their earlier lead)</span>
            <span className={r.unassigned ? 'text-amber-800' : ''}><b>{r.unassigned}</b> without an owner</span>
            {salesHead && r.made > 0 && <Link href={`/sales/leads?import=${r.id}`} className="text-blue-600 hover:underline">See in Leads</Link>}
          </div>
        )}
        {r.status === 'Stopped' && <p className="mt-2 text-sm text-amber-800">The server restarted during this import. Rows up to row {r.lastRow} were handled; import the rows after it from a new file.</p>}
      </div>
      <Skipped rows={r.skipped} />
      {!running && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full min-w-[760px] text-sm">
            <thead><tr className="border-b text-left text-xs text-gray-500"><th className={th}>Lead</th><th className={th}>Contact</th><th className={th}>Company</th><th className={th}>Mobile / email</th><th className={th}>Product</th><th className={th}>Owner</th></tr></thead>
            <tbody>{!d ? <tr><td colSpan={6} className="px-3 py-6 text-center text-gray-400">Loading…</td></tr> : !d.leads.length ? <tr><td colSpan={6} className="px-3 py-6 text-center text-gray-400">No leads made.</td></tr> : d.leads.map((l) => (
              <tr key={l.id} className="border-b border-gray-50">
                <td className="whitespace-nowrap px-3 py-2 font-medium text-gray-800">{l.leadCode}{l.repeatOf && <span className="ml-1 rounded bg-violet-50 px-1 text-xs text-violet-700">again · {l.repeatOf}</span>}</td>
                <td className="px-3 py-2">{l.contact}</td><td className="px-3 py-2 text-gray-600">{l.company}</td><td className="px-3 py-2 text-gray-600">{l.mobile || l.email}</td>
                <td className="px-3 py-2 text-gray-600">{l.product}</td><td className={`px-3 py-2 ${l.owner ? 'text-gray-700' : 'text-amber-700'}`}>{l.owner || 'No owner'}</td>
              </tr>
            ))}</tbody>
          </table>
          <Pager d={d} page={page} setPage={setPage} />
        </div>
      )}
    </div>
  );
}

export default function LeadImport() {
  const { user } = useAuth();
  const salesHead = user?.role === 'Sales Head';
  const qc = useQueryClient();
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [source, setSource] = useState('');
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [openId, setOpenId] = useState(null);
  const [listPage, setListPage] = useState(1);
  useEffect(() => { setChecked(null); }, [file, source]);

  const sources = useQuery({ queryKey: ['lead-sources'], queryFn: () => apiRequest('GET', '/api/admin-settings/lead-sources'), staleTime: 5 * 60 * 1000 }).data?.data || [];
  const list = useQuery({ queryKey: ['lead-imports', listPage], queryFn: () => apiRequest('GET', `/api/lead-imports?page=${listPage}`), placeholderData: (p) => p, refetchInterval: (q) => (q.state.data?.imports?.some((i) => i.status === 'Running') ? 3000 : false) });

  const send = (url) => {
    const fd = new FormData();
    fd.append('file', file); fd.append('source', source); fd.append('note', note);
    return apiRequest('POST', url, fd);
  };
  const run = async (step) => {
    setErr(''); setBusy(step);
    try {
      if (step === 'template') await downloadTemplate();
      else if (step === 'check') setChecked(await send('/api/lead-imports/check'));
      else {
        const r = await send('/api/lead-imports');
        setChecked(null); setFile(null); setNote(''); if (fileRef.current) fileRef.current.value = '';
        qc.invalidateQueries({ queryKey: ['lead-imports'] });
        setOpenId(r.id);
      }
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  };

  if (openId) {
    return <div className="space-y-4 p-4 md:p-6"><h1 className="text-2xl font-bold text-gray-900">Import leads</h1><ImportReport id={openId} salesHead={salesHead} onBack={() => { setOpenId(null); qc.invalidateQueries({ queryKey: ['lead-imports'] }); }} /></div>;
  }
  const c = checked?.counts;
  const L = list.data;
  return (
    <div className="space-y-4 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Import leads</h1>
        <p className="text-sm text-gray-500">An exhibition list, a dealer's enquiries…: fill the template (or a .csv with the same headers), check it, then import. Each lead is saved as if typed in: repeat buyers are linked, owners from the file or auto-assign.</p>
      </div>

      <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-wrap items-end gap-3">
          <Button variant="outline" onClick={() => run('template')} disabled={!!busy}><Download className="mr-1 h-4 w-4" />{busy === 'template' ? 'Downloading…' : 'Download the template'}</Button>
          <label className="text-xs text-gray-500">File (.xlsx or .csv, up to 1,000 rows)
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="mt-1 block text-sm" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
          <label className="text-xs text-gray-500">Source (for the whole file)
            <select className={`${sel} mt-1 block`} value={source} onChange={(e) => setSource(e.target.value)}><option value="">Pick…</option>{sources.map((s) => <option key={s._id || s.name} value={s.name}>{s.name}</option>)}</select>
          </label>
          <label className="text-xs text-gray-500">Note (optional)
            <Input className="mt-1 h-9 w-64" maxLength={200} placeholder="e.g. Pune Agri Expo Dec 2026" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <Button onClick={() => run('check')} disabled={!file || !source || !!busy}><Upload className="mr-1 h-4 w-4" />{busy === 'check' ? 'Checking…' : 'Check'}</Button>
        </div>
        {err && <p className="flex items-center gap-1 text-sm text-red-600"><AlertTriangle className="h-4 w-4" />{err}</p>}
        {checked && (
          <div className="space-y-3 border-t border-gray-100 pt-3">
            {checked.sameName && <p className="flex items-center gap-1 text-sm text-amber-800"><AlertTriangle className="h-4 w-4" />A file with this name was imported on {day(checked.sameName.at)} by {checked.sameName.byName} ({checked.sameName.made} leads). Importing it again makes those leads again, as repeat buyers.</p>}
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <span>{checked.total} rows</span>
              <span className="text-emerald-700"><CheckCircle2 className="mr-1 inline h-4 w-4" /><b>{c.make}</b> leads will be made</span>
              <span><b>{c.skipped}</b> skipped</span>
              <span><b>{c.repeat}</b> repeat buyers</span>
              <span>owner: <b>{c.fromFile}</b> from the file{checked.autoAssign !== 'off' ? <>, <b>{c.auto}</b> by auto-assign</> : <>, <b className={c.unassigned ? 'text-amber-800' : ''}>{c.unassigned}</b> with no owner (auto-assign is off)</>}</span>
            </div>
            <Skipped rows={checked.skipped} />
            {!!checked.preview.length && (
              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <div className="border-b px-3 py-2 text-xs text-gray-500">As they will be saved{checked.toMake > checked.preview.length ? ` (the first ${checked.preview.length})` : ''}</div>
                <table className="w-full min-w-[820px] text-sm">
                  <thead><tr className="border-b text-left text-xs text-gray-500"><th className={th}>Row</th><th className={th}>Contact</th><th className={th}>Company</th><th className={th}>Mobile / email</th><th className={th}>Product</th><th className={th}>City</th><th className={th}>Lead date</th><th className={th}>Owner</th></tr></thead>
                  <tbody>{checked.preview.map((p) => (
                    <tr key={p.row} className="border-b border-gray-50">
                      <td className="px-3 py-1.5 text-gray-500">{p.row}</td><td className="px-3 py-1.5">{p.name}{p.repeat && <span className="ml-1 rounded bg-violet-50 px-1 text-xs text-violet-700">again</span>}</td>
                      <td className="px-3 py-1.5 text-gray-600">{p.company}</td><td className="px-3 py-1.5 text-gray-600">{p.mobile || p.email}</td><td className="px-3 py-1.5 text-gray-600">{p.product}</td>
                      <td className="px-3 py-1.5 text-gray-600">{[p.city, p.state].filter(Boolean).join(', ')}</td><td className="whitespace-nowrap px-3 py-1.5 text-gray-600">{day(p.leadDate)}</td><td className="px-3 py-1.5 text-gray-600">{p.owner}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
            {c.make > 0 && <div className="flex items-center gap-3"><Button onClick={() => run('import')} disabled={!!busy}>{busy === 'import' ? 'Starting…' : `Import ${c.make} lead${c.make === 1 ? '' : 's'}`}</Button><span className="text-xs text-gray-500">There is no undo: a wrong lead is marked Lost, as any lead.</span></div>}
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <div className="border-b px-3 py-2 text-sm font-medium text-gray-700">Past imports</div>
        <table className="w-full min-w-[760px] text-sm">
          <thead><tr className="border-b text-left text-xs text-gray-500"><th className={th}>When</th><th className={th}>By</th><th className={th}>File</th><th className={th}>Source</th><th className={th}>Made</th><th className={th}>Skipped</th><th className={th}>Status</th></tr></thead>
          <tbody>{!L ? <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-400">Loading…</td></tr> : !L.imports.length ? <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-400">No imports yet.</td></tr> : L.imports.map((i) => (
            <tr key={i.id} className="cursor-pointer border-b border-gray-50 hover:bg-gray-50" onClick={() => setOpenId(i.id)}>
              <td className="whitespace-nowrap px-3 py-2 text-gray-600">{when(i.at)}</td><td className="px-3 py-2">{i.byName}</td>
              <td className="px-3 py-2 text-blue-700">{i.fileName}{i.note ? <span className="ml-1 text-gray-400">· {i.note}</span> : null}</td><td className="px-3 py-2 text-gray-600">{i.source}</td>
              <td className="px-3 py-2">{i.status === 'Running' ? `${i.done} of ${i.toMake}` : i.made}</td><td className="px-3 py-2">{i.skippedCount}</td>
              <td className="px-3 py-2"><span className={`rounded px-1.5 py-0.5 text-xs font-medium ${STATUS[i.status]}`}>{i.status}</span></td>
            </tr>
          ))}</tbody>
        </table>
        <Pager d={L} page={listPage} setPage={setListPage} />
      </div>
    </div>
  );
}
