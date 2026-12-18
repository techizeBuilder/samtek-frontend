// Feature 20 (client, 21 Nov 2026): R&D's bulk import — download the template, fill it,
// upload: every row is checked first; one bad row and nothing is imported (decision 3).
// Server: routes/bulkImport.routes.js, services/bulkImport/*. Rules:
// server/docs/client-features-2026-11/20-bulk-import-logic.md
import React, { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/queryClient';
import { config } from '@/config/environment';
import { Download, Upload, CheckCircle2, AlertTriangle, FileSpreadsheet } from 'lucide-react';
// Feature 32: HR's people import sends each role's default permissions (the same ticks the form picks).
import { getDefaultModulesForRole } from '@/lib/roleModulesConfig';
import { HRMS_ROLES, DEPARTMENT_HEAD_ROLES, roleValue, usesModulePermissionsGrid } from '@/pages/hrms/loginRoles';

const roleDefaults = () => Object.fromEntries([...HRMS_ROLES, ...DEPARTMENT_HEAD_ROLES].map(roleValue)
  .filter((r) => usesModulePermissionsGrid(r)).map((r) => [r, getDefaultModulesForRole(r)]));

// Feature 35 (27 Nov 2026): after an import, every code it saved (made or typed), with Copy as a table
// that pastes into Excel (Row, Name, Code, Made). The clipboard can be refused in some app views: then
// the text is selected for the person to copy.
function ImportedCodes({ codes }) {
  const [note, setNote] = useState('');
  const madeCount = codes.filter((c) => c.made).length;
  const how = (c) => (c.made ? 'made' : c.fromMaster ? 'from master' : 'typed'); // 1 Dec: a fabrication item's code comes from its master
  const table = ['Row\tName\tCode\tMade', ...codes.map((c) => [c.row, c.name, c.code, how(c)].join('\t'))].join('\n');
  const copy = async (e) => {
    const box = e.currentTarget.closest('[data-codes]')?.querySelector('textarea');
    try { await navigator.clipboard.writeText(table); setNote('Copied: paste it into Excel.'); }
    catch { if (box) { box.hidden = false; box.select(); } setNote('Copying isn\'t allowed here: the table is selected, press Ctrl+C.'); }
  };
  return (
    <div data-codes className="rounded-md border border-slate-200 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-700">Codes ({codes.length}{madeCount ? `, ${madeCount} made` : ''})</p>
        <Button type="button" variant="outline" size="sm" onClick={copy}>Copy</Button>
      </div>
      {note && <p className="text-xs text-slate-500">{note}</p>}
      <div className="max-h-56 overflow-auto rounded border border-slate-100">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-500 sticky top-0"><tr><th className="text-left px-2 py-1.5">Row</th><th className="text-left px-2 py-1.5">Name</th><th className="text-left px-2 py-1.5">Code</th><th className="text-left px-2 py-1.5"></th></tr></thead>
          <tbody>{codes.map((c) => (
            <tr key={`${c.row}-${c.code}`} className="border-t border-slate-100">
              <td className="px-2 py-1 tabular-nums">{c.row}</td>
              <td className="px-2 py-1">{c.name}</td>
              <td className="px-2 py-1 font-mono">{c.code}</td>
              <td className="px-2 py-1 text-slate-400">{how(c)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <textarea readOnly hidden value={table} className="w-full h-24 text-xs font-mono border rounded p-1" aria-label="Codes to copy" />
    </div>
  );
}

const KINDS = {
  inventory: {
    path: 'inventory',
    title: 'Bulk import: Inventory items',
    what: 'items',
    file: 'rd-inventory-import-template.xlsx',
    steps: [
      'Download the template. Its "Lists" sheet has your company\'s own dropdown values. A value not in a list yet is added to it on import (the check shows it first); units must already exist.',
      'Fill one row per item on the "Items" sheet. A normal item\'s code left blank is made on import (from its name: Bearing 6205 → BEA-001).',
      'For a fabrication item, add (or import) its Fabrication Master entry first, then give its code. The columns marked "(not for fabrication)" come from the master: leave them blank.',
    ],
  },
  fabrication: {
    path: 'fabrication',
    title: 'Bulk import: Fabrication Master',
    what: 'entries',
    file: 'fabrication-master-import-template.xlsx',
    steps: [
      'Download the template ("Categories" shows which size fields each shape needs).',
      'Fill one row per size on the "Sizes" sheet; the rows of one entry share its code (or its name). A code left blank is made on import (Angle → ANG-013).',
      'Weights are worked out on upload, the same as on the page.',
    ],
  },
  // Feature 21 (22 Nov 2026): one file builds the classification tree, the custom field templates and the products.
  productMaster: {
    path: 'product-master',
    title: 'Bulk import: Product Master',
    what: 'products',
    file: 'product-master-import-template.xlsx',
    steps: [
      'Download the template. "Tree" and "Templates" show what Manage Classifications has today.',
      'Fill one row per product on "Products": its Category, Sub Category, Product Name, Variant and Source Type are its place in the tree. A value the tree doesn\'t have yet is added under that path (the check shows it first).',
      'A Product Code left blank is made on import, like the Generate button (Name initials + Metallurgy + Variant digits).',
      'Specifications and custom field values go on their own sheets, one row each, with the product\'s Product Ref or code. A product whose code is left blank needs a Product Ref (P1, P2 …; not saved). A group or field the template doesn\'t have yet is added to it.',
    ],
  },
  // Feature 22 (22 Nov 2026): Motor Master and Plant Master.
  motorMaster: {
    path: 'motor-master',
    title: 'Bulk import: Motor Master',
    what: 'motors',
    file: 'motor-master-import-template.xlsx',
    steps: [
      'Download the template. Its "Lists" sheet has your Motor Types; a new one is added on import (the check shows it first).',
      'Fill one row per motor on the "Motors" sheet. A Motor Code left blank is made on import (the next MTR number). KWH left blank is worked out from HP; Sourcing left blank means Purchasable.',
      'The image is uploaded on each motor afterwards.',
    ],
  },
  // Feature 32 (25 Nov 2026): HR's people import, with a login and without.
  people: {
    path: 'people',
    title: 'Bulk import: People',
    what: 'people',
    file: 'people-import-template.xlsx',
    steps: [
      'Download the template. Its "Lists" sheet has your login roles, departments, designations and Managers.',
      'Fill one row per person on the "People" sheet. "Gets a login": Yes (email and role needed) or No (device code needed; their role is Manpower).',
      'Type one starting password below: every person with a login gets it. Each role gets its usual permissions; change them per person afterwards.',
      "A Department Head waits for the Company Admin's approval. People without a login come in without their Aadhaar: upload it afterwards on Document Verification.",
    ],
  },
  // Feature 71 (17 Dec 2026): fill the people already in the ERP from HR's Google Form responses.
  peopleDetails: {
    path: 'people-details',
    title: "Fill details from the employee form's responses",
    what: 'people',
    file: 'employee-form-template.xlsx',
    steps: [
      "In the Google Form's response sheet: File → Download → Microsoft Excel (.xlsx). Upload that file as it is (or fill the template).",
      'Each answer is matched to a person already here by "Mobile Number". Someone not here yet: add them with Add User first. A person who answered twice: the latest answer counts.',
      'A filled cell is saved, a blank one leaves what is here. Name, date of birth, gender and joining date only fill blanks.',
      'Department, designation, managers, official email, salary and the uploaded files are not imported: set them on the profile.',
    ],
  },
  plantMaster: {
    path: 'plant-master',
    title: 'Bulk import: Plant Master',
    what: 'plants',
    file: 'plant-master-import-template.xlsx',
    steps: [
      'Import the machines and motors first (Product Master, Motor Master): a plant can only list ones that already exist. The template\'s "Items" sheet lists them, and those imports list the codes they made, with a Copy button.',
      'Fill one row per plant on "Plants", with your own Plant Ref (P1, P2 …). A Category / Sub Category / Plant Name / Production the tree doesn\'t have yet is added under that path (shown first).',
      'Fill "Machines & Motors": one row per part, with its Plant Ref, the item\'s code and the quantity.',
    ],
  },
};
const PAGE = 25;

async function downloadTemplate(kind) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${config.baseURL}/api/bulk-import/${KINDS[kind].path}/template`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
  });
  if (!res.ok) {
    let message = res.statusText;
    try { message = (await res.json())?.message || message; } catch { /* not JSON */ }
    throw new Error(message);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = KINDS[kind].file;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// 1 Dec: size fields in words (legLength → leg length, thicknessT → thickness T, od → OD)
const sizeLabel = (k) => ({ od: 'OD', af: 'AF' }[k] || k
  .replace(/([a-z])([A-Z])(?=[a-z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`)
  .replace(/([a-z])([A-Z])$/, '$1 $2'));

const fmtSize = (s) => s.designation
  ? `${s.designation} × ${s.values?.length} mm`
  : Object.entries(s.values || {}).map(([k, v]) => `${sizeLabel(k)} ${v}`).join(' · ');

export default function BulkImportDialog({ kind = 'inventory', onClose, onImported }) {
  const K = KINDS[kind];
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [result, setResult] = useState(null); // the check's answer
  const [done, setDone] = useState(null); // the import's answer
  const [page, setPage] = useState(1);
  const [password, setPassword] = useState(''); // feature 32: the people import's starting password

  const send = async (step) => {
    const fd = new FormData();
    fd.append('file', file);
    if (kind === 'people') {
      fd.append('password', password);
      fd.append('defaults', JSON.stringify(roleDefaults()));
    }
    return apiRequest('POST', `/api/bulk-import/${K.path}/${step}`, fd);
  };
  const runCheck = async () => {
    setErr(''); setResult(null); setDone(null); setPage(1); setBusy('check');
    try { setResult(await send('check')); } catch (e) { setErr(e.message); } finally { setBusy(''); }
  };
  const runImport = async () => {
    setErr(''); setBusy('import');
    try {
      const r = await send('import');
      setDone(r);
      onImported?.(r);
    } catch (e) {
      // The file changed underneath (a code taken meanwhile …): show the new problem list.
      const problems = e?.responseData?.problems;
      if (problems?.length) setResult({ ok: false, problems, total: result?.total });
      setErr(e.message);
    } finally { setBusy(''); }
  };
  const download = async () => {
    setErr(''); setBusy('template');
    try { await downloadTemplate(kind); } catch (e) { setErr(e.message); } finally { setBusy(''); }
  };

  const problems = result?.problems || [];
  const pages = Math.max(1, Math.ceil(problems.length / PAGE));
  const shown = useMemo(() => problems.slice((page - 1) * PAGE, page * PAGE), [problems, page]);
  const ready = result?.ok;
  const n = { inventory: result?.counts?.items, productMaster: result?.counts?.products, motorMaster: result?.counts?.motors, plantMaster: result?.counts?.plants, people: result?.counts?.people, peopleDetails: result?.counts?.people }[kind] ?? result?.counts?.entries;
  const sheets = problems.some((p) => p.sheet); // Product Master: problems from three sheets

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-blue-600" />{K.title}</DialogTitle>
          <DialogDescription>
            Every row is checked first. If any row has a problem, nothing is imported: fix the file and upload it again. {kind === 'peopleDetails' ? 'Only people already here are filled in.' : `New ${K.what} only.`}
          </DialogDescription>
        </DialogHeader>

        <ol className="text-sm text-slate-600 list-decimal pl-5 space-y-0.5">
          {K.steps.map((s) => <li key={s}>{s}</li>)}
          <li>Upload the file, check it, then import.</li>
        </ol>

        <div className="flex flex-wrap items-center gap-3 rounded-md border border-slate-200 bg-slate-50 p-3">
          <Button variant="outline" onClick={download} disabled={!!busy}>
            <Download className="h-4 w-4 mr-2" />{busy === 'template' ? 'Preparing…' : 'Download template'}
          </Button>
          <label className="flex items-center gap-2 text-sm">
            <input type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => { setFile(e.target.files?.[0] || null); setResult(null); setDone(null); setErr(''); }}
              className="text-sm file:mr-2 file:rounded file:border file:border-slate-300 file:bg-white file:px-2 file:py-1" />
          </label>
          <Button onClick={runCheck} disabled={!file || !!busy}>
            <Upload className="h-4 w-4 mr-2" />{busy === 'check' ? 'Checking…' : 'Check file'}
          </Button>
        </div>

        {kind === 'people' && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor="people-import-password" className="text-slate-700">Starting password for the logins</label>
            <input id="people-import-password" type="password" autoComplete="new-password" value={password}
              onChange={(e) => { setPassword(e.target.value); setResult(null); setDone(null); }}
              placeholder="At least 6 characters"
              className="h-8 rounded border border-slate-300 px-2 text-sm w-56" />
            <span className="text-xs text-slate-500">Every person with a login gets it. Tell them to change it.</span>
          </div>
        )}

        {err && <p className="text-sm text-red-600">{err}</p>}

        {done && (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 mt-0.5" />
            <span>
              Imported {done.imported} {K.what}
              {kind === 'inventory' && done.fabrication ? ` (${done.fabrication} fabrication)` : ''}
              {kind === 'fabrication' && done.sizes ? `, ${done.sizes} sizes` : ''}.
              {kind === 'inventory' && done.held > 0 && ` ${done.held} wait for Store's first stock count before they reorder.`}
              {kind === 'inventory' && done.listsAdded > 0 && ` ${done.listsAdded} new value${done.listsAdded === 1 ? '' : 's'} added to the dropdown lists.`}
              {kind === 'motorMaster' && done.added?.types > 0 && ` Added ${done.added.types} Motor Type${done.added.types === 1 ? '' : 's'}.`}
              {kind === 'people' && ` (${done.login} with a login, ${done.noLogin} without)`}
              {kind === 'peopleDetails' && done.batch && <span className="block text-xs text-emerald-700 mt-1">Batch {done.batch} (to undo, ask the developer with this name).</span>}
              {kind === 'people' && done.waiting > 0 && ` ${done.waiting} Department Head${done.waiting === 1 ? '' : 's'} wait${done.waiting === 1 ? 's' : ''} for the Company Admin's approval.`}
              {kind === 'plantMaster' && done.added?.tree > 0 && ` Added ${done.added.tree} tree value${done.added.tree === 1 ? '' : 's'}.`}
              {kind === 'productMaster' && done.added && (done.added.tree + done.added.templateFields + done.added.lists) > 0
                && ` Added ${[done.added.tree && `${done.added.tree} tree value${done.added.tree === 1 ? '' : 's'}`, done.added.templateFields && `${done.added.templateFields} template field${done.added.templateFields === 1 ? '' : 's'}`, done.added.lists && `${done.added.lists} list value${done.added.lists === 1 ? '' : 's'}`].filter(Boolean).join(', ')}.`}
            </span>
          </div>
        )}

        {Array.isArray(done?.codes) && done.codes.length > 0 && done.codes[0]?.code && <ImportedCodes codes={done.codes} />}

        {kind === 'people' && done?.aadhaarMissing?.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm space-y-1">
            <p className="font-semibold text-amber-800">Aadhaar still to upload ({done.aadhaarMissing.length}), on Document Verification</p>
            <ul className="text-xs text-slate-700 grid sm:grid-cols-2 gap-x-4 max-h-40 overflow-y-auto">
              {done.aadhaarMissing.map((a) => <li key={a.employeeId}>{a.name} <span className="text-slate-500">· {a.employeeId}</span></li>)}
            </ul>
          </div>
        )}

        {kind === 'peopleDetails' && done?.warnings?.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm space-y-1">
            <p className="font-semibold text-amber-800">Please check</p>
            <ul className="text-xs text-slate-700 list-disc pl-4">{done.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
        )}

        {kind === 'peopleDetails' && result && ((result.skipped || []).length > 0 || (result.ignored || []).length > 0) && (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm space-y-1">
            {(result.skipped || []).length > 0 && (<>
              <p className="font-semibold text-slate-700">Not filled in ({result.skipped.length} row{result.skipped.length === 1 ? '' : 's'})</p>
              <ul className="text-xs text-slate-600 max-h-40 overflow-y-auto">
                {result.skipped.map((s) => <li key={s.row}>Row {s.row}{s.name ? ` · ${s.name}` : ''}{s.mobile ? ` · ${s.mobile}` : ''}: {s.why}</li>)}
              </ul>
            </>)}
            {(result.ignored || []).length > 0 && <p className="text-xs text-slate-500">Not imported from the form: {result.ignored.join(', ')}, and the uploaded files.</p>}
          </div>
        )}

        {result && !done && !ready && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-red-700 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" />
              {problems.length} problem{problems.length === 1 ? '' : 's'}{result.total ? ` (${result.total} rows checked)` : ''}. Nothing was imported.
            </p>
            <div className="overflow-x-auto border border-slate-200 rounded">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500"><tr>{sheets && <th className="text-left px-2 py-1.5 w-28">Sheet</th>}<th className="text-left px-2 py-1.5 w-16">Row</th><th className="text-left px-2 py-1.5 w-44">Column</th><th className="text-left px-2 py-1.5">Problem</th></tr></thead>
                <tbody>{shown.map((p, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    {sheets && <td className="px-2 py-1.5">{p.sheet || 'File'}</td>}
                    <td className="px-2 py-1.5 tabular-nums">{p.row ?? 'File'}</td>
                    <td className="px-2 py-1.5">{p.column}</td>
                    <td className="px-2 py-1.5 text-slate-700">{p.message}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {pages > 1 && (
              <div className="flex items-center justify-end gap-2 text-xs">
                <Button size="sm" variant="outline" className="h-7" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                <span>Page {page} of {pages}</span>
                <Button size="sm" variant="outline" className="h-7" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            )}
          </div>
        )}

        {/* 22 Nov: values not in a dropdown list yet are added to it on import; shown first so a typo is caught. */}
        {result && !done && (result.newValues || []).length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm space-y-1.5">
            <p className="font-semibold text-amber-800">
              New list values to add ({result.newValues.length}){ready ? ': added to the dropdown lists when you import' : ''}
            </p>
            <p className="text-xs text-amber-700">Check the spelling. A typo here would become a new dropdown value for everyone: fix it in the file and check again.</p>
            <ul className="text-xs text-slate-700 space-y-0.5">
              {result.newValues.map((nv) => (
                <li key={`${nv.list}|${nv.under || ''}|${nv.value}`}>
                  <span className="text-slate-500">{nv.list}:</span> <b>"{nv.value}"</b>
                  {nv.under && <span className="text-slate-500"> under {nv.under}</span>}
                  <span className="text-slate-500"> (row{nv.rows.length === 1 ? '' : 's'} {nv.rows.slice(0, 8).join(', ')}{nv.rows.length > 8 ? ', …' : ''})</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 22 Nov: a fabrication row takes these columns from its Fabrication Master; values typed anyway aren't used. */}
        {result && !done && (result.fromMaster || []).length > 0 && (
          <div className="rounded-md border border-sky-200 bg-sky-50 p-3 text-sm space-y-1.5">
            <p className="font-semibold text-sky-800">
              Taken from the Fabrication Master instead ({result.fromMaster.length} row{result.fromMaster.length === 1 ? '' : 's'})
            </p>
            <p className="text-xs text-sky-700">On a fabrication row these columns come from its Fabrication Master, so what the file says is not used. If the master itself is wrong, fix it on the Fabrication Master page.</p>
            <ul className="text-xs text-slate-700 space-y-0.5 max-h-48 overflow-y-auto">
              {result.fromMaster.slice(0, 100).map((f) => (
                <li key={f.row}>
                  <span className="text-slate-500">Row {f.row} ({f.code}):</span>{' '}
                  {f.columns.map((c, i) => (
                    <span key={c.column}>{i > 0 ? '; ' : ''}{c.column} "{c.typed}" → <b>{c.master ?? "the master's sizes"}</b></span>
                  ))}
                </li>
              ))}
              {result.fromMaster.length > 100 && <li className="text-slate-500">…and {result.fromMaster.length - 100} more rows</li>}
            </ul>
          </div>
        )}

        {ready && !done && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              Ready: {n} {K.what}
              {kind === 'inventory' && ` (${result.counts.fabrication} fabrication; ${result.counts.held} will wait for Store's first stock count)`}
              {kind === 'fabrication' && `, ${result.counts.sizes} sizes`}
              {kind === 'productMaster' && ` (${result.counts.tree} new tree value${result.counts.tree === 1 ? '' : 's'}, ${result.counts.templateFields} new template field${result.counts.templateFields === 1 ? '' : 's'})`}
              {kind === 'motorMaster' && result.counts.types > 0 && ` (${result.counts.types} new Motor Type${result.counts.types === 1 ? '' : 's'})`}
              {kind === 'plantMaster' && result.counts.tree > 0 && ` (${result.counts.tree} new tree value${result.counts.tree === 1 ? '' : 's'})`}
              {kind === 'people' && ` (${result.counts.login} with a login, ${result.counts.noLogin} without${result.counts.waiting ? `; ${result.counts.waiting} Head${result.counts.waiting === 1 ? '' : 's'} will wait for the Company Admin` : ''})`}.
            </p>
            <div className="overflow-x-auto border border-slate-200 rounded max-h-72">
              {kind === 'peopleDetails' ? (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-2 py-1.5">Row</th><th className="text-left px-2 py-1.5">Person</th><th className="text-left px-2 py-1.5">Details to save</th><th className="text-left px-2 py-1.5">Weekly off</th><th className="text-left px-2 py-1.5">Notes</th></tr></thead>
                  <tbody>{(result.preview || []).map((p) => (
                    <tr key={p.row} className="border-t border-slate-100 align-top">
                      <td className="px-2 py-1.5 tabular-nums">{p.row}</td>
                      <td className="px-2 py-1.5">{p.name}{p.employeeId && <span className="block text-[10px] text-slate-400">{p.employeeId}</span>}</td>
                      <td className="px-2 py-1.5 tabular-nums">{p.fields}</td>
                      <td className="px-2 py-1.5">{p.weekly || '—'}</td>
                      <td className="px-2 py-1.5 text-slate-500">{(p.notes || []).join('; ') || '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              ) : kind === 'people' ? (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-2 py-1.5">Row</th><th className="text-left px-2 py-1.5">Name</th><th className="text-left px-2 py-1.5">Login</th><th className="text-left px-2 py-1.5">Department / Designation</th><th className="text-left px-2 py-1.5">Manager</th><th className="text-left px-2 py-1.5">Device code</th></tr></thead>
                  <tbody>{(result.preview || []).map((p) => (
                    <tr key={p.row} className="border-t border-slate-100">
                      <td className="px-2 py-1.5 tabular-nums">{p.row}</td>
                      <td className="px-2 py-1.5">{p.name}</td>
                      <td className="px-2 py-1.5">{p.login ? p.role : <span className="text-slate-500">No login</span>}{p.trainee && <span className="ml-1 text-[10px] text-sky-700">trainee</span>}{p.waits &&<span className="ml-1 text-[10px] text-amber-700">waits for approval</span>}</td>
                      <td className="px-2 py-1.5">{p.department} <span className="text-slate-500">· {p.designation}</span></td>
                      <td className="px-2 py-1.5">{p.manager || '—'}</td>
                      <td className="px-2 py-1.5 font-mono">{p.deviceCode || '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              ) : kind === 'motorMaster' ? (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-2 py-1.5">Row</th><th className="text-left px-2 py-1.5">Code</th><th className="text-left px-2 py-1.5">Name</th><th className="text-left px-2 py-1.5">Motor Type</th><th className="text-left px-2 py-1.5">HP / KWH / RPM</th><th className="text-left px-2 py-1.5">Sourcing</th></tr></thead>
                  <tbody>{(result.preview || []).map((p) => (
                    <tr key={p.row} className="border-t border-slate-100">
                      <td className="px-2 py-1.5 tabular-nums">{p.row}</td>
                      <td className="px-2 py-1.5 font-mono">{p.code}{p.made && <span className="block text-[10px] text-slate-400">made</span>}</td>
                      <td className="px-2 py-1.5">{p.name}{p.discontinued && <span className="ml-1 text-[10px] text-red-600">discontinued</span>}</td>
                      <td className="px-2 py-1.5">{p.motorType || '—'}</td>
                      <td className="px-2 py-1.5 tabular-nums">{[p.hp, p.kwh, p.rpm].map((x) => (x ?? '—')).join(' / ')}</td>
                      <td className="px-2 py-1.5">{p.purchase ? 'Purchasable' : 'Internal'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              ) : kind === 'plantMaster' ? (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-2 py-1.5">Row</th><th className="text-left px-2 py-1.5">Ref</th><th className="text-left px-2 py-1.5">Category › Sub Category › Plant Name</th><th className="text-left px-2 py-1.5">Production</th><th className="text-left px-2 py-1.5">Machines</th><th className="text-left px-2 py-1.5">Motors</th></tr></thead>
                  <tbody>{(result.preview || []).map((p) => (
                    <tr key={p.row} className="border-t border-slate-100">
                      <td className="px-2 py-1.5 tabular-nums">{p.row}</td>
                      <td className="px-2 py-1.5 font-mono">{p.ref}</td>
                      <td className="px-2 py-1.5">{p.path}</td>
                      <td className="px-2 py-1.5">{p.production || '—'}</td>
                      <td className="px-2 py-1.5 tabular-nums">{p.machines}</td>
                      <td className="px-2 py-1.5 tabular-nums">{p.motors}</td>
                    </tr>
                  ))}</tbody>
                </table>
              ) : kind === 'productMaster' ? (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-2 py-1.5">Row</th><th className="text-left px-2 py-1.5">Code</th><th className="text-left px-2 py-1.5">Category › Sub Category › Name</th><th className="text-left px-2 py-1.5">Source Type</th><th className="text-left px-2 py-1.5">Sourcing</th><th className="text-left px-2 py-1.5">Specs</th><th className="text-left px-2 py-1.5">Custom fields</th></tr></thead>
                  <tbody>{(result.preview || []).map((p) => (
                    <tr key={p.row} className="border-t border-slate-100">
                      <td className="px-2 py-1.5 tabular-nums">{p.row}</td>
                      <td className="px-2 py-1.5 font-mono">{p.code}{p.made && <span className="block text-[10px] text-slate-400">made</span>}</td>
                      <td className="px-2 py-1.5">{p.path}{p.variant && <span className="text-slate-500"> ({p.variant})</span>}</td>
                      <td className="px-2 py-1.5">{p.source}</td>
                      <td className="px-2 py-1.5">{p.purchase ? 'Purchasable' : 'Internal'}</td>
                      <td className="px-2 py-1.5 tabular-nums">{p.specs}</td>
                      <td className="px-2 py-1.5 tabular-nums">{p.customFields}</td>
                    </tr>
                  ))}</tbody>
                </table>
              ) : kind === 'inventory' ? (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-2 py-1.5">Row</th><th className="text-left px-2 py-1.5">Code</th><th className="text-left px-2 py-1.5">Name</th><th className="text-left px-2 py-1.5">Kind</th><th className="text-left px-2 py-1.5">Used Unit</th><th className="text-left px-2 py-1.5">Reorder</th></tr></thead>
                  <tbody>{(result.preview || []).map((p) => (
                    <tr key={p.row} className="border-t border-slate-100">
                      <td className="px-2 py-1.5 tabular-nums">{p.row}</td>
                      <td className="px-2 py-1.5 font-mono">{p.code}{p.made && <span className="block text-[10px] text-slate-400">made</span>}</td>
                      <td className="px-2 py-1.5">{p.name}</td>
                      <td className="px-2 py-1.5">{p.fabrication ? `Fabrication, ${p.sizes} size${p.sizes === 1 ? '' : 's'}` : p.purchase ? 'Purchase' : 'Make'}</td>
                      <td className="px-2 py-1.5">{p.unit}</td>
                      <td className="px-2 py-1.5">{p.materialFlow ? `${p.materialFlow}, min ${p.minStock}${p.held ? ' · waits for a first count' : ''}` : '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              ) : (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-2 py-1.5">Row</th><th className="text-left px-2 py-1.5">Code</th><th className="text-left px-2 py-1.5">Name</th><th className="text-left px-2 py-1.5">Category</th><th className="text-left px-2 py-1.5">Sizes (kg a piece)</th></tr></thead>
                  <tbody>{(result.preview || []).map((p) => (
                    <tr key={p.row} className="border-t border-slate-100 align-top">
                      <td className="px-2 py-1.5 tabular-nums">{p.row}</td>
                      <td className="px-2 py-1.5 font-mono">{p.code}{(p.made || p.generated) && <span className="block text-[10px] text-slate-400">made</span>}</td>
                      <td className="px-2 py-1.5">{p.name}</td>
                      <td className="px-2 py-1.5">{p.category}{p.material && <span className="block text-[10px] text-slate-400">{p.material}</span>}</td>
                      <td className="px-2 py-1.5">{p.sizes.map((s) => <span key={s.row} className="block">{fmtSize(s)}: {s.kg} kg</span>)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
            </div>
            {(n || 0) > (result.preview || []).length && <p className="text-[11px] text-slate-400">Showing the first {(result.preview || []).length} of {n}.</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={!!busy}>{done ? 'Close' : 'Cancel'}</Button>
          {ready && !done && (
            <Button onClick={runImport} disabled={!!busy} className="bg-blue-600 hover:bg-blue-700 text-white">
              {busy === 'import' ? 'Importing…' : `Import ${n} ${K.what}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
