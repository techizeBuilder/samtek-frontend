// Company Admin → Company Settings (feature 28, 24 Nov 2026): the packing checklist, the documents
// employees upload, and the company's custom roles. Moved from Super Admin → Settings, where one list
// served every company; each company now has its own (it started from a copy of the old shared list,
// with the same ids and keys). docs/client-features-2026-11/28-settings-split-logic.md
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Upload, Shield, Settings, Plus, Pencil, Trash2, Save, Lock, Mail, Plug } from 'lucide-react';
import { adminSettingsApi } from '@/api/adminSettingsApi';
import { CrudSection } from '@/components/settings/CrudSection';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import EmailSettings from '@/components/settings/EmailSettings'; // feature 37
import IntegrationsSettings from '@/components/settings/IntegrationsSettings'; // feature 37
import { CUSTOM_BASE_ROLES, PERMISSION_ACTIONS, isHeadBaseRole, modulesForRole } from '@/lib/roleModulesConfig';

const TABS = [
  ['checklist', 'Packing checklist', ClipboardList],
  ['documents', 'Employee documents', Upload],
  ['roles', 'Custom roles', Shield],
];
// Feature 37 (1 Dec 2026): the company's own mailboxes and integrations, moved from Super Admin → Settings.
// They hold passwords and keys, so only the Company Admin sees them (the server refuses everyone else).
const ADMIN_TABS = [
  ['email', 'Email', Mail],
  ['integrations', 'Integrations', Plug],
];
// A new document type's key (saved on each uploaded document, so it never changes afterwards).
const slugifyDocKey = (label) => (label || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || `DOC_${Date.now()}`;

export default function CompanySettings() {
  // Feature 50: a bell can open a tab directly (?tab=integrations).
  const [tab, setTab] = useState(() => { try { return new URLSearchParams(window.location.search).get('tab') || 'checklist'; } catch { return 'checklist'; } });
  const { user } = useAuth();
  const isCompanyAdmin = user?.role === 'Company Admin';
  const tabs = isCompanyAdmin ? [...TABS, ...ADMIN_TABS] : TABS;
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading } = useQuery({ queryKey: ['admin-settings'], queryFn: () => adminSettingsApi.getAll() });
  const s = data?.settings || {};
  const done = (title) => ({
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-settings'] }); if (title) toast({ title }); },
    onError: (e) => toast({ title: 'Not saved', description: e.message, variant: 'destructive' }),
  });
  const addChecklist = useMutation({ mutationFn: (b) => adminSettingsApi.addDispatchChecklistItem(b), ...done('Item added') });
  const updChecklist = useMutation({ mutationFn: ({ id, body }) => adminSettingsApi.updateDispatchChecklistItem(id, body), ...done('Item saved') });
  const delChecklist = useMutation({ mutationFn: (id) => adminSettingsApi.deleteDispatchChecklistItem(id), ...done('Item removed') });
  const addDoc = useMutation({ mutationFn: (b) => adminSettingsApi.addHrmsDocumentType(b), ...done('Document type added') });
  const updDoc = useMutation({ mutationFn: ({ id, body }) => adminSettingsApi.updateHrmsDocumentType(id, body), ...done('Document type saved') });
  const delDoc = useMutation({ mutationFn: (id) => adminSettingsApi.deleteHrmsDocumentType(id), ...done('Document type removed') });

  return (
    <div className="min-h-screen space-y-4 bg-slate-50 p-4 md:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><Settings className="h-6 w-6 text-blue-600" /> Company Settings</h1>
        <p className="mt-0.5 text-sm text-slate-500">Your company's own settings. Changes here affect only your company.</p>
      </div>
      <div className="flex flex-wrap gap-1">
        {tabs.map(([k, label, Icon]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`flex items-center gap-1.5 rounded-lg border px-4 py-1.5 text-sm font-semibold ${tab === k ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-600'}`}>
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>
      <div className="max-w-3xl rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        {isLoading && <p className="text-sm text-slate-400">Loading…</p>}
        {!isLoading && tab === 'checklist' && (
          <>
            <p className="mb-3 text-xs text-slate-500">The checklist the packing team ticks on Packaging Jobs before a job can be marked packed.</p>
            <CrudSection title="Packing checklist" icon={ClipboardList} items={s.dispatchChecklist || []}
              fields={[{ key: 'label', label: 'Checklist item', placeholder: 'e.g. All parts included', primary: true }]}
              addLabel="Add item" emptyText="No checklist items: packing can be completed without ticking anything."
              onAdd={(f) => addChecklist.mutate(f)} onUpdate={(id, f) => updChecklist.mutate({ id, body: f })} onDelete={(id) => delChecklist.mutate(id)} />
          </>
        )}
        {!isLoading && tab === 'documents' && (
          <>
            <p className="mb-3 text-xs text-slate-500">The documents employees upload on their profile's Documents tab, which HR then verifies.</p>
            <CrudSection title="Employee documents" icon={Upload} items={s.hrmsDocumentTypes || []}
              fields={[
                { key: 'label', label: 'Document name', placeholder: 'e.g. Aadhaar Card', primary: true },
                { key: 'description', label: 'Description', placeholder: 'e.g. Front and back scan' },
              ]}
              addLabel="Add document type" emptyText="No document types yet."
              onAdd={(f) => addDoc.mutate({ label: f.label, description: f.description, key: slugifyDocKey(f.label) })}
              onUpdate={(id, f) => updDoc.mutate({ id, body: { label: f.label, description: f.description } })}
              onDelete={(id) => delDoc.mutate(id)} />
          </>
        )}
        {isCompanyAdmin && tab === 'email' && <EmailSettings />}
        {isCompanyAdmin && tab === 'integrations' && <IntegrationsSettings />}
        {!isLoading && tab === 'roles' && <Roles roles={s.roles || []} onChanged={() => qc.invalidateQueries({ queryKey: ['admin-settings'] })} toast={toast} />}
      </div>
    </div>
  );
}

// Feature 34 (26 Nov 2026): a custom role is a cut-down version of one built-in role (its base role).
// The person's real role is the base role, so every page works; the Company Admin ticks which of the
// base role's pages and actions it gets, and whether HR's assignment waits for their approval.
// docs/client-features-2026-11/34-custom-roles-logic.md
const emptyForm = { id: null, name: '', baseRole: '', allowed: [], needsApproval: false, people: 0 };
const allowedHas = (allowed, mod, key, action) => !!(allowed || []).find((m) => m.name === mod)?.features?.find((f) => f.key === key)?.[action];
function setAllowed(allowed, mod, key, action, value) {
  const list = (allowed || []).map((m) => ({ ...m, features: [...(m.features || [])] }));
  let m = list.find((x) => x.name === mod);
  if (!m) { m = { name: mod, features: [] }; list.push(m); }
  const i = m.features.findIndex((f) => f.key === key);
  const f = { view: false, add: false, edit: false, delete: false, ...(i >= 0 ? m.features[i] : {}), key, [action]: value };
  if (action !== 'view' && value) f.view = true; // add / edit / delete need the page itself
  if (action === 'view' && !value) Object.assign(f, { add: false, edit: false, delete: false });
  if (i >= 0) m.features[i] = f; else m.features.push(f);
  return list;
}

function RoleForm({ form, setForm, onSave, onCancel, saving }) {
  const modules = form.baseRole ? modulesForRole(form.baseRole) : [];
  const locked = form.id && form.people > 0;
  return (
    <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Name</label>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Store Manager" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Based on</label>
          <select value={form.baseRole} disabled={locked} onChange={(e) => setForm({ ...form, baseRole: e.target.value, allowed: [] })}
            className="h-10 w-full rounded-md border bg-white px-3 text-sm disabled:opacity-60">
            <option value="">Pick a built-in role</option>
            {CUSTOM_BASE_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          {locked && <p className="mt-1 text-[11px] text-slate-500">{form.people} {form.people === 1 ? 'person has' : 'people have'} this role, so what it's based on can't change.</p>}
        </div>
      </div>
      {isHeadBaseRole(form.baseRole) && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Based on a Head: it also gives and reviews the department's tasks, counts as the department head, and waits for your approval when HR gives it.
          For less than a Head's power, base it on the Employee role.
        </p>
      )}
      {form.baseRole && (
        modules.length === 0
          ? <p className="text-xs italic text-slate-500">{form.baseRole} has no pages to pick: the person gets that role's own pages.</p>
          : (
            <div className="space-y-3">
              <p className="text-xs text-slate-600">Tick what this role may have. HR can give less, never more.</p>
              {modules.map((m) => (
                <div key={m.name} className="rounded-lg border bg-white p-3">
                  <p className="mb-2 text-sm font-semibold text-slate-700">{m.label}</p>
                  <div className="hidden grid-cols-5 gap-2 border-b pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 md:grid">
                    <span>Page</span>{PERMISSION_ACTIONS.map((a) => <span key={a} className="text-center">{a}</span>)}
                  </div>
                  {m.features.map((f) => (
                    <div key={f.key} className="grid grid-cols-2 items-center gap-2 border-b border-slate-50 py-1 text-sm last:border-0 md:grid-cols-5">
                      <span className="col-span-2 text-slate-700 md:col-span-1">{f.label}</span>
                      {PERMISSION_ACTIONS.map((a) => (
                        <label key={a} className="flex items-center gap-1.5 md:justify-center">
                          <input type="checkbox" className="h-4 w-4 disabled:opacity-30" checked={allowedHas(form.allowed, m.name, f.key, a)}
                            disabled={!!f.allow && !f.allow[a]} // the base role's own limit (Store: R&D views only)
                            onChange={(e) => setForm({ ...form, allowed: setAllowed(form.allowed, m.name, f.key, a, e.target.checked) })} />
                          <span className="text-xs capitalize text-slate-400 md:hidden">{a}</span>
                        </label>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )
      )}
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" className="h-4 w-4" checked={form.needsApproval} onChange={(e) => setForm({ ...form, needsApproval: e.target.checked })} />
        HR needs my approval to give this role
      </label>
      <div className="flex gap-2">
        <Button disabled={saving || !form.name.trim() || !form.baseRole} onClick={onSave}><Save className="mr-1 h-4 w-4" /> {form.id ? 'Save role' : 'Add role'}</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

function Roles({ roles, onChanged, toast }) {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const run = async (fn, ok) => {
    try { setSaving(true); await fn(); onChanged(); toast({ title: ok }); return true; }
    catch (e) { toast({ title: 'Not saved', description: e.message, variant: 'destructive' }); return false; }
    finally { setSaving(false); }
  };
  const builtIn = roles.filter((r) => r.isBuiltIn), custom = roles.filter((r) => !r.isBuiltIn);
  const save = async () => {
    const body = { name: form.name.trim(), baseRole: form.baseRole, allowed: form.allowed, needsApproval: form.needsApproval };
    if (await run(() => (form.id ? adminSettingsApi.updateRole(form.id, body) : adminSettingsApi.addRole(body)), form.id ? 'Role saved' : 'Role added')) setForm(null);
  };
  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        The roles in Add User and Give Login: the system's built-in roles (fixed) plus your company's own. A custom role is a
        named, cut-down version of one built-in role: the person works as that role, with only the pages you tick here.
      </p>
      {!form && <Button onClick={() => setForm({ ...emptyForm })}><Plus className="mr-1 h-4 w-4" /> Add role</Button>}
      {form && !form.id && <RoleForm form={form} setForm={setForm} onSave={save} onCancel={() => setForm(null)} saving={saving} />}
      <div className="space-y-1.5">
        <p className="text-sm font-semibold text-slate-700">Your company's roles <span className="text-xs font-normal text-slate-400">({custom.length})</span></p>
        {custom.length === 0 && <p className="text-sm italic text-slate-400">No custom roles yet.</p>}
        {custom.map((r) => (
          form?.id === r._id
            ? <RoleForm key={r._id} form={form} setForm={setForm} onSave={save} onCancel={() => setForm(null)} saving={saving} />
            : (
              <div key={r._id} className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-2">
                <span className="text-sm">
                  <span className="font-medium text-slate-800">{r.name}</span>
                  <span className="text-slate-500">
                    {r.baseRole ? ` · based on ${r.baseRole}` : ''} · {r.people || 0} {(r.people || 0) === 1 ? 'person' : 'people'}
                    {r.needsApproval ? ' · needs your approval' : ''}
                  </span>
                  {!r.baseRole && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-800">Pick what it's based on before it can be given</span>}
                </span>
                <span className="flex gap-1">
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setForm({ id: r._id, name: r.name, baseRole: r.baseRole || '', allowed: r.allowed || [], needsApproval: !!r.needsApproval, people: r.people || 0 })}><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-500" onClick={() => run(() => adminSettingsApi.deleteRole(r._id), 'Role removed')}><Trash2 className="h-3.5 w-3.5" /></Button>
                </span>
              </div>
            )
        ))}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold text-slate-700">Built-in roles ({builtIn.length})</summary>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {builtIn.map((r) => <span key={r._id} className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600"><Lock className="h-3 w-3" /> {r.name}</span>)}
        </div>
      </details>
    </div>
  );
}
