// Super Admin → Settings → Platform Backup (feature 40, 2 Dec 2026). The whole database (every company), made and
// restored on the server; uploaded files as a separate zip. A restore is checked first (changes nothing), then needs
// RESTORE + the Super Admin's password, makes a "before restore" backup, and pauses the app for about a minute.
// docs/client-features-2026-12/40-platform-backup-logic.md (decisions A–K)
import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Upload, RotateCcw, ShieldAlert, Clock, FileSearch, Archive, History, Loader2, CheckCircle2, XCircle, Trash2 } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { config } from '@/config/environment';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';

const BASE = '/api/super-admin/backup';
const KIND = { nightly: 'Nightly', manual: 'Manual', 'before-restore': 'Before restore' };
const JOB = { backup: 'Backing up', check: 'Checking the file', restore: 'Restoring', 'check-files': 'Checking files' };
// Sizes in words people read: 0 → "0 MB", big disks in GB (2 Dec browser check: "1 KB" for nothing, "265577.9 MB" free).
const mb = (b) => {
  if (b == null) return '—';
  if (b === 0) return '0 MB';
  if (b >= 1e9) return `${(b / 1e9).toFixed(1)} GB`;
  if (b >= 1e6) return `${(b / 1e6).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(b / 1e3))} KB`;
};
const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const num = (n) => (n == null ? '—' : Number(n).toLocaleString('en-IN'));

function Box({ title, icon: Icon, children, note }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-5 space-y-3">
      <div>
        <p className="flex items-center gap-2 text-sm font-medium text-gray-800">{Icon && <Icon className="h-4 w-4 text-gray-500" />}{title}</p>
        {note && <p className="text-xs text-gray-500 mt-0.5">{note}</p>}
      </div>
      {children}
    </div>
  );
}

// ─── The check and the confirm ───────────────────────────────────────────────
function RestoreDialog({ check, file, originalName, onClose, onRestore, busy }) {
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
  const [otherOk, setOtherOk] = useState(false);
  const ready = typed === 'RESTORE' && password && (check.sameDatabase || otherOk) && !busy;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-auto rounded-lg bg-white p-5 shadow-xl space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Restore this backup?</h2>
          <p className="text-sm text-gray-500">The check below changed nothing. A restore replaces every company's data with the backup's.</p>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <span className="text-gray-500">File</span>
          <span className="font-mono text-xs break-all">{originalName ? <>{originalName} <span className="font-sans text-gray-400">(your upload)</span></> : check.file}</span>
          <span className="text-gray-500">Made</span><span>{when(check.createdAt)}{check.createdBy ? ` by ${check.createdBy}` : ''}{check.kind ? ` · ${KIND[check.kind] || check.kind}` : ''}</span>
          <span className="text-gray-500">From the database</span><span className={check.sameDatabase ? '' : 'font-semibold text-red-600'}>{check.database}</span>
          <span className="text-gray-500">Records in the file</span><span>{num(check.total)} in {check.collections.length} collections</span>
        </div>
        {!check.sameDatabase && (
          <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800 space-y-2">
            <p className="flex items-center gap-2 font-medium"><ShieldAlert className="h-4 w-4" />This backup is from another database.</p>
            <p>It was made from <b>{check.database}</b>; this server uses <b>{check.currentDatabase}</b>. Restoring it puts that database's data here.</p>
            <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={otherOk} onChange={(e) => setOtherOk(e.target.checked)} />
              <span>I understand this backup is from <b>{check.database}</b> and will replace this database.</span></label>
          </div>
        )}
        <div className="max-h-56 overflow-auto rounded border border-gray-200">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-gray-50 text-gray-500"><tr><th className="px-2 py-1 text-left">Collection</th><th className="px-2 py-1 text-right">In the file</th><th className="px-2 py-1 text-right">Now</th></tr></thead>
            <tbody>
              {check.collections.map((c) => (
                <tr key={c.name} className={`border-t border-gray-100 ${c.skipped ? 'text-gray-400' : c.now !== c.inFile ? 'bg-amber-50' : ''}`}>
                  <td className="px-2 py-0.5 font-mono">{c.name}{c.skipped ? ' (backup history: kept as it is)' : ''}</td>
                  <td className="px-2 py-0.5 text-right">{num(c.inFile)}</td>
                  <td className="px-2 py-0.5 text-right">{c.now == null ? 'none' : num(c.now)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {check.notInFile.length > 0 && (
          <p className="text-xs text-gray-600"><b>Not in the backup, left as they are:</b> {check.notInFile.map((c) => `${c.name} (${num(c.now)})`).join(', ')}</p>
        )}
        <ul className="list-disc pl-5 text-xs text-gray-600 space-y-0.5">
          <li>A <b>"before restore" backup</b> of the data as it is now is made first, so this can be undone.</li>
          <li>The app is <b>paused for about a minute</b>: everyone else sees "please try again in a minute".</li>
          <li>People's passwords go back to what they were when the backup was made (yours too).</li>
        </ul>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1"><p className="text-xs font-medium text-gray-600">Type RESTORE</p><Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="RESTORE" autoComplete="off" /></div>
          <div className="space-y-1"><p className="text-xs font-medium text-gray-600">Your password</p><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="destructive" disabled={!ready} onClick={() => onRestore({ file, confirm: typed, password, acceptOtherDatabase: otherOk })}>
            <RotateCcw className="h-4 w-4 mr-1.5" />{busy ? 'Starting…' : 'Restore'}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function PlatformBackup() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [job, setJob] = useState(null);           // the job being followed
  const [dialog, setDialog] = useState(null);     // {check, file}
  const [restoreResult, setRestoreResult] = useState(null);
  // An uploaded file is saved on the server under its own name (upload-…); show the person's file name instead (2 Dec browser test).
  const [uploadNames, setUploadNames] = useState({});
  const [filesResult, setFilesResult] = useState(null);
  const [nightly, setNightly] = useState(null);
  const [upFile, setUpFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null); // the file whose row asks "Delete?"
  const fileInput = useRef(null);

  const { data, isLoading, error } = useQuery({ queryKey: ['platform-backup'], queryFn: () => apiRequest('GET', BASE), refetchOnMount: 'always' });
  useEffect(() => { if (data?.nightly && !nightly) setNightly(data.nightly); }, [data, nightly]);
  useEffect(() => { if (data?.job && !data.job.finishedAt && !job) setJob(data.job); }, [data, job]);

  const running = !!(job && !job.finishedAt);
  // Follow a running job (the restore pauses everything else, but this address stays open).
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(async () => {
      try {
        const r = await apiRequest('GET', `${BASE}/status`);
        if (!r.job || r.job.id !== job.id) return;
        setJob(r.job);
        if (r.job.finishedAt) finished(r.job);
      } catch { /* try again in 2 s */ }
    }, 2000);
    return () => clearInterval(t);
  }, [running, job?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function finished(j) {
    qc.invalidateQueries({ queryKey: ['platform-backup'] });
    if (j.error) { toast({ title: `${JOB[j.type] || j.type}: stopped`, description: j.error, variant: 'destructive' }); return; }
    if (j.type === 'backup') toast({ title: 'Backup made', description: `${j.result.file} · ${num(j.result.records)} records · ${mb(j.result.size)}` });
    if (j.type === 'check') {
      if (j.originalName) setUploadNames((m) => ({ ...m, [j.file]: j.originalName }));
      setDialog({ check: j.result, file: j.file, originalName: j.originalName || null });
    }
    if (j.type === 'restore') { setDialog(null); setRestoreResult({ ...j.result, shownName: uploadNames[j.file] || j.result.file }); toast({ title: 'Restore finished' }); }
    if (j.type === 'check-files') setFilesResult(j.result);
  }

  async function start(method, url, body, label) {
    setBusy(true);
    try {
      const r = await apiRequest(method, url, body);
      if (r.job) setJob(r.job);
      return r;
    } catch (e) {
      toast({ title: label, description: e.message, variant: 'destructive' });
      return null;
    } finally { setBusy(false); }
  }

  async function download(body) {
    try {
      const r = await apiRequest('POST', `${BASE}/ticket`, body);
      window.location.href = `${config.baseURL}${r.url}`;
    } catch (e) { toast({ title: 'Download', description: e.message, variant: 'destructive' }); }
  }

  // Added 2 Dec (the user): delete a backup from the server; live backups are much bigger than dev's.
  async function removeBackup(file) {
    try {
      const r = await apiRequest('POST', `${BASE}/delete`, { file });
      toast({ title: 'Backup deleted', description: `${r.deleted.file} · ${mb(r.deleted.size)} freed` });
      qc.invalidateQueries({ queryKey: ['platform-backup'] });
    } catch (e) { toast({ title: 'Not deleted', description: e.message, variant: 'destructive' }); }
    setConfirmDelete(null);
  }

  async function saveNightly() {
    try {
      const r = await apiRequest('PUT', `${BASE}/settings`, nightly);
      setNightly(r.nightly);
      toast({ title: r.nightly.enabled ? `Nightly backup on, at ${r.nightly.time}` : 'Nightly backup off' });
    } catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); }
  }

  async function uploadAndCheck() {
    if (!upFile) return;
    const fd = new FormData(); fd.append('file', upFile);
    const r = await start('POST', `${BASE}/upload`, fd, 'Upload');
    if (r) { setUpFile(null); if (fileInput.current) fileInput.current.value = ''; }
  }

  const backups = data?.backups || [];
  const hist = data?.history || [];
  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Platform Backup</h1>
        <p className="text-sm text-gray-500">The whole database: every company's data{data?.database ? ` (database ${data.database})` : ''}. Backups are kept on the server, outside the public files.</p>
      </div>
      <div className="flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
        <p>A backup file holds <b>every company's data</b>, including login password codes and mailbox passwords. Keep downloaded files somewhere safe and don't share them.</p>
      </div>

      {running && (
        <div className="flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span><b>{JOB[job.type] || job.type}…</b> {job.phase}{job.type === 'restore' && ['loading', 'swapping', 'updating'].includes(job.phase) ? ' · the app is paused for everyone else until it finishes' : ''}</span>
        </div>
      )}
      {restoreResult && (
        <div className="flex gap-2 rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900">
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <div>
            <p><b>Restored</b> {restoreResult.shownName || restoreResult.file}: {num(restoreResult.collections)} collections, {num(restoreResult.records)} records.</p>
            <p className="text-xs">To undo it, restore the "before restore" backup <span className="font-mono">{restoreResult.beforeRestore}</span>.{restoreResult.leftAlone?.length ? ` Left as they were: ${restoreResult.leftAlone.join(', ')}.` : ''}</p>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error.message}</p>}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Box title="Back up now" icon={Archive} note="Makes a backup of the whole database on the server. It then appears in the list below, ready to download.">
          <Button className="w-full" disabled={running || busy} onClick={() => start('POST', `${BASE}/run`, {}, 'Backup')}>
            <Archive className="h-4 w-4 mr-1.5" />Back up now
          </Button>
        </Box>
        <Box title="Nightly backup" icon={Clock} note="Off unless you switch it on. When on: a backup every night at this time (India time); the newest 7 are kept, older ones deleted.">
          {nightly ? (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm"><Switch checked={nightly.enabled} onCheckedChange={(v) => setNightly((n) => ({ ...n, enabled: v }))} />{nightly.enabled ? 'On' : 'Off'}</label>
              <Input type="time" className="w-32" value={nightly.time} disabled={!nightly.enabled} onChange={(e) => setNightly((n) => ({ ...n, time: e.target.value }))} />
              <Button size="sm" variant="outline" onClick={saveNightly}>Save</Button>
            </div>
          ) : <p className="text-sm text-gray-400">Loading…</p>}
        </Box>
      </div>

      <Box title="Backups on the server" icon={Archive} note="Download keeps a copy off the server. Restore from this checks the file first and changes nothing until you confirm. Delete frees the space on the server.">
        {data?.disk && (
          <p className="text-xs text-gray-600">
            <b>{num(data.disk.count)}</b> backup{data.disk.count === 1 ? '' : 's'} using <b>{mb(data.disk.used)}</b>
            {data.disk.free != null && <> · <span className={data.disk.total && data.disk.free / data.disk.total < 0.1 ? 'font-semibold text-red-600' : ''}>{mb(data.disk.free)} free on the server's disk</span></>}
          </p>
        )}
        {isLoading ? <p className="text-sm text-gray-400">Loading…</p> : backups.length === 0 ? <p className="text-sm text-gray-400 italic">No backups yet. Press Back up now.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-gray-500"><tr className="border-b border-gray-100"><th className="py-1.5 text-left">Made</th><th className="text-left">Kind</th><th className="text-right">Records</th><th className="text-right">Size</th><th /></tr></thead>
              <tbody>
                {backups.map((b) => (
                  <tr key={b.file} className="border-b border-gray-50">
                    <td className="py-1.5">{when(b.createdAt)}{b.createdBy ? <span className="block text-xs text-gray-400">by {b.createdBy}</span> : null}</td>
                    <td>{b.readable ? (KIND[b.kind] || b.kind) : <span className="text-red-600">Can't be read</span>}</td>
                    <td className="text-right">{num(b.records)}</td>
                    <td className="text-right">{mb(b.size)}</td>
                    <td className="py-1.5 text-right whitespace-nowrap">
                      {confirmDelete === b.file ? (
                        <span className="inline-flex flex-wrap items-center justify-end gap-2 text-xs">
                          <span className="whitespace-normal text-left text-red-700">
                            Delete this backup from the server? It can't be undone.
                            {b.kind === 'before-restore' && ' It is the undo of a restore.'}
                          </span>
                          <Button size="sm" variant="destructive" onClick={() => removeBackup(b.file)}>Yes, delete</Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button>
                        </span>
                      ) : (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => download({ file: b.file })}><Download className="h-3.5 w-3.5 mr-1" />Download</Button>
                          <Button size="sm" variant="ghost" className="text-red-600 hover:text-red-700" disabled={running || busy || !b.readable} onClick={() => start('POST', `${BASE}/check`, { file: b.file }, 'Check')}><RotateCcw className="h-3.5 w-3.5 mr-1" />Restore from this</Button>
                          <Button size="sm" variant="ghost" className="text-gray-500 hover:text-red-600" title="Delete this backup from the server" disabled={running && job?.file === b.file} onClick={() => setConfirmDelete(b.file)}><Trash2 className="h-3.5 w-3.5 mr-1" />Delete</Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Box>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Box title="Restore from a file" icon={Upload} note="A Samtek backup file (.json.gz) you downloaded earlier. It is checked first; nothing changes until you confirm.">
          <input ref={fileInput} type="file" accept=".gz" className="text-sm text-gray-600 w-full" onChange={(e) => setUpFile(e.target.files?.[0] || null)} />
          <Button variant="outline" className="w-full" disabled={!upFile || running || busy} onClick={uploadAndCheck}><Upload className="h-4 w-4 mr-1.5" />Upload and check</Button>
        </Box>
        <Box title="Uploaded files" icon={FileSearch} note="Photos, PDFs and videos are kept on the server's disk, not in the database. The zip has one folder, uploads/; to put it back, unzip it in the server folder (the note inside explains).">
          {/* One under the other: side by side, "Check files" ran out of the box (2 Dec browser check). */}
          <div className="grid grid-cols-1 gap-2">
            <Button variant="outline" className="w-full" onClick={() => download({ uploads: true })}><Download className="h-4 w-4 mr-1.5" />Download uploaded files (.zip)</Button>
            <Button variant="outline" className="w-full" disabled={running || busy} onClick={() => start('POST', `${BASE}/check-files`, {}, 'Check files')}><FileSearch className="h-4 w-4 mr-1.5" />Check files</Button>
          </div>
          {filesResult && (
            <div className="rounded-md bg-gray-50 p-3 text-sm space-y-1">
              <p className="flex items-center gap-1.5">{filesResult.missing === 0 ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <XCircle className="h-4 w-4 text-red-500" />}
                <b>{num(filesResult.links)}</b> file links · <b>{num(filesResult.onDisk)}</b> on disk · <b className={filesResult.missing ? 'text-red-600' : ''}>{num(filesResult.missing)}</b> missing</p>
              {filesResult.missing > 0 && (
                <details className="text-xs">
                  <summary className="cursor-pointer text-gray-600">Which are missing{filesResult.missingListCut ? ` (first ${filesResult.missingList.length})` : ''}</summary>
                  <p className="mt-1 text-gray-500">By collection: {filesResult.byCollection.filter((c) => c.missing).map((c) => `${c.name} ${c.missing}`).join(', ')}</p>
                  <ul className="mt-1 max-h-48 overflow-auto font-mono">{filesResult.missingList.map((m, i) => <li key={i}>{m.collection} · {m.file}</li>)}</ul>
                </details>
              )}
            </div>
          )}
        </Box>
      </div>

      <Box title="History" icon={History} note="The last 20 backups, restores and deletes. A restore never wipes this list.">
        {hist.length === 0 ? <p className="text-sm text-gray-400 italic">Nothing yet.</p> : (
          <ul className="divide-y divide-gray-50 text-sm">
            {hist.map((h) => (
              <li key={h._id} className="flex flex-wrap items-baseline gap-x-2 py-1.5">
                {h.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-green-600 self-center" /> : <XCircle className="h-3.5 w-3.5 text-red-500 self-center" />}
                <span className="font-medium">{h.action === 'backup' ? `Backup (${KIND[h.kind] || h.kind})` : h.action === 'restore' ? 'Restore' : h.action === 'delete' ? `Backup deleted${h.kind ? ` (${KIND[h.kind] || h.kind})` : ''}` : 'Uploaded files downloaded'}</span>
                <span className="text-gray-500">{when(h.startedAt)}{h.by?.name ? ` · ${h.by.name}` : h.action === 'backup' && h.kind === 'nightly' ? ' · automatic' : ''}</span>
                {h.records != null && <span className="text-gray-500">· {num(h.records)} {h.action === 'files' ? 'files' : 'records'}</span>}
                {h.action === 'delete' && h.size != null && <span className="text-gray-500">· {mb(h.size)} freed</span>}
                {h.file && <span className="font-mono text-xs text-gray-400 break-all">{h.file}</span>}
                {h.error && <span className="basis-full text-xs text-red-600">{h.error}</span>}
              </li>
            ))}
          </ul>
        )}
      </Box>

      {dialog && (
        <RestoreDialog check={dialog.check} file={dialog.file} originalName={dialog.originalName} busy={busy || running} onClose={() => setDialog(null)}
          onRestore={async (body) => { const r = await start('POST', `${BASE}/restore`, body, 'Restore'); if (r) setDialog(null); }} />
      )}
    </div>
  );
}
