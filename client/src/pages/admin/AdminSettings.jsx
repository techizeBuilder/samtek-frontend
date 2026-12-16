import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminSettingsApi } from '@/api/adminSettingsApi';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import CompanySelector from '@/components/CompanySelector';
import {
  Building2, Settings, Globe, Mail, Zap, PhoneCall, Eye, EyeOff, Megaphone, Facebook, MessageCircle,
  Plus, Pencil, Trash2, Save, RefreshCw, Info, Key, Phone, CheckCircle2,
  Layers, Upload,
  ChevronRight, Truck, ClipboardList,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { apiRequest } from '@/lib/queryClient';

// The list editor lives in components/settings/CrudSection.jsx (feature 28: shared with Company Settings).
import { CrudSection } from '@/components/settings/CrudSection';
import BrandLogo, { brandLogoUrl, suggestShape } from '@/components/BrandLogo'; // feature 38
import PlatformBackup from '@/components/settings/PlatformBackup'; // feature 40
import AdsPlatformKey from '@/components/settings/AdsPlatformKey'; // feature 66

const selectClass = 'h-9 w-full rounded-md border border-gray-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300';

// ─── Sales Checklist Setting — bespoke because each point needs a Value Type
//     select (none/text/number) plus fields that only make sense for text/
//     number, which the generic CrudSection/ListItem above don't support ────
const VALUE_TYPE_OPTIONS = [
  { value: 'none', label: 'No value — just a checkbox' },
  { value: 'text', label: 'Text value (e.g. "1 Year / 6 months")' },
  { value: 'number', label: 'Number value (e.g. an amount)' },
];

function SalesChecklistSection({ items = [], onAdd, onUpdate, onDelete }) {
  const emptyForm = { label: '', valueType: 'text', valueLabel: '', valuePlaceholder: '' };
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const startEdit = (item) => {
    setEditingId(item._id);
    setForm({
      label: item.label || '',
      valueType: item.valueType || 'text',
      valueLabel: item.valueLabel || '',
      valuePlaceholder: item.valuePlaceholder || '',
    });
  };
  const cancelEdit = () => { setEditingId(null); setForm(emptyForm); };
  const handleSave = () => {
    if (!form.label.trim()) return;
    if (editingId) onUpdate(editingId, form);
    else onAdd(form);
    setForm(emptyForm);
    setEditingId(null);
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200">
      {/* Form */}
      <div className="p-5 border-b border-gray-100 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-sm">Checklist Point</Label>
            <Input value={form.label} onChange={e => set('label', e.target.value)} placeholder="e.g. Warranty Committed?" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm">Value Type</Label>
            <select className={selectClass} value={form.valueType} onChange={e => set('valueType', e.target.value)}>
              {VALUE_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>
        {form.valueType !== 'none' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-sm">Value Field Label</Label>
              <Input value={form.valueLabel} onChange={e => set('valueLabel', e.target.value)} placeholder="e.g. Warranty duration & details" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm">Value Placeholder</Label>
              <Input value={form.valuePlaceholder} onChange={e => set('valuePlaceholder', e.target.value)} placeholder="e.g. 1 Year / 6 months" />
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2">
          {editingId && <Button size="sm" variant="ghost" onClick={cancelEdit}>Cancel</Button>}
          <Button size="sm" onClick={handleSave} disabled={!form.label.trim()}>{editingId ? 'Update' : 'Add Point'}</Button>
        </div>
      </div>

      {/* Saved points list */}
      <div className="p-2">
        {items.length === 0 ? (
          <p className="text-sm text-gray-400 italic p-3">No checklist points yet — add one above.</p>
        ) : items.map(item => (
          <div key={item._id} className="flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-gray-50 transition-colors">
            <div className="min-w-0">
              <p className="font-medium text-gray-800 text-sm truncate">{item.label}</p>
              <p className="text-xs text-gray-400">
                {VALUE_TYPE_OPTIONS.find(o => o.value === item.valueType)?.label || item.valueType}
                {item.valueType !== 'none' && item.valueLabel ? ` — ${item.valueLabel}` : ''}
              </p>
            </div>
            <div className="flex gap-1 shrink-0 ml-3">
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-gray-500 hover:text-gray-800" onClick={() => startEdit(item)}><Pencil className="h-3.5 w-3.5" /></Button>
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-400 hover:text-red-600" onClick={() => onDelete(item._id)}><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function AdminSettings() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'Super Admin';

  const [category, setCategory] = useState('company');   // 'company' | 'backup'

  // Feature 37 (1 Dec 2026): SMTP and API moved to each company's Company Admin (Company Settings).

  // Fetch all admin settings — these sections are still per-company, so skip
  // the call for a Super Admin with no companyId (e.g. viewing just SMTP).
  const { data, isLoading } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => adminSettingsApi.getAll(),
    enabled: !!user?.companyId,
  });
  const settings      = data?.settings || {};
  const dispatchChecklist = settings.dispatchChecklist || [];
  const hrmsDocumentTypes = settings.hrmsDocumentTypes || [];
  const roles = settings.roles || [];

  const inv = () => qc.invalidateQueries({ queryKey: ['admin-settings'] });
  const m = (fn, msg) => ({ mutationFn: fn, onSuccess: () => { inv(); toast({ title: msg }); }, onError: e => toast({ title: 'Error', description: e.message, variant: 'destructive' }) });

  // Dispatch Checklist
  const addChecklistM = useMutation(m(b => adminSettingsApi.addDispatchChecklistItem(b), 'Checklist item added'));
  const updChecklistM = useMutation(m(({ id, body }) => adminSettingsApi.updateDispatchChecklistItem(id, body), 'Checklist item updated'));
  const delChecklistM = useMutation(m(id => adminSettingsApi.deleteDispatchChecklistItem(id), 'Checklist item deleted'));

  // HRMS: Upload Document Settings
  const addHrmsDocTypeM = useMutation(m(b => adminSettingsApi.addHrmsDocumentType(b), 'Document type added'));
  const updHrmsDocTypeM = useMutation(m(({ id, body }) => adminSettingsApi.updateHrmsDocumentType(id, body), 'Document type updated'));
  const delHrmsDocTypeM = useMutation(m(id => adminSettingsApi.deleteHrmsDocumentType(id), 'Document type deleted'));

  // Role Setting
  const addRoleM = useMutation(m(b => adminSettingsApi.addRole(b), 'Role added'));
  const updRoleM = useMutation(m(({ id, body }) => adminSettingsApi.updateRole(id, body), 'Role updated'));
  const delRoleM = useMutation(m(id => adminSettingsApi.deleteRole(id), 'Role deleted'));
  const [newRoleName, setNewRoleName] = useState('');
  const [editingRoleId, setEditingRoleId] = useState(null);
  const [editingRoleName, setEditingRoleName] = useState('');
  // Stable key derived from the label — stored permanently on each employee's
  // uploaded UserDocument, so it must not change when the label is edited later.
  const slugifyDocKey = (label) => (label || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || `DOC_${Date.now()}`;

  // ─── Company settings ─────────────────────────────────────────────────────
  const { data: csd } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiRequest('GET', '/api/settings'),
    enabled: category === 'company',
  });
  const cs = csd?.data || {};
  const [compForm, setCompForm]     = useState({});
  const [logoFile, setLogoFile]     = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);
  // Feature 38 (1 Dec 2026): how the login screen shows the logo. Pre-selected from the saved choice, else
  // from the picture's proportions (a tall picture is shown whole, like a rectangle).
  const [logoShape, setLogoShape] = useState(null);
  const suggestFrom = (src) => {
    const url = brandLogoUrl(src);
    if (!url) return;
    const img = new Image();
    img.onload = () => setLogoShape(suggestShape(img.naturalWidth, img.naturalHeight) === 'circle' ? 'circle' : 'rectangle');
    img.src = url;
  };
  useEffect(() => {
    if (!cs.company) return;
    setCompForm({ name: cs.company.name||'', email: cs.company.contact?.email||'', phone: cs.company.contact?.phone||'', website: cs.company.contact?.website||'', address: cs.company.address?.street||'', gstNumber: cs.company.gstNumber||'' });
    if (cs.company.logo) setLogoPreview(cs.company.logo);
    if (cs.company.logoShape) setLogoShape(cs.company.logoShape);
    else if (cs.company.logo) suggestFrom(cs.company.logo);
  }, [csd]);

  const saveCompM = useMutation({
    mutationFn: d => apiRequest('PUT', '/api/settings/company', d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['settings'] }); toast({ title: 'Company settings saved' }); },
    onError: e => toast({ title: 'Error', description: e.message, variant: 'destructive' }),
  });
  const logoUploadM = useMutation({
    mutationFn: async file => {
      const fd = new FormData(); fd.append('logo', file);
      const r = await fetch('/api/settings/company/logo', { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }, body: fd });
      return r.json();
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['settings'] }); setLogoFile(null); toast({ title: 'Logo updated' }); },
    onError: e => toast({ title: 'Error', description: e.message, variant: 'destructive' }),
  });


  // ─── Sidebar nav config ───────────────────────────────────────────────────
  const catNav = [
    // Feature 28 (24 Nov 2026): the Super Admin's own logo and name (top bar), not a company's.
    { id: 'company', label: 'Platform Branding', icon: Building2 },
    // Feature 37 (1 Dec 2026): General (SMTP) and API are each company's own now (Company Admin → Company
    // Settings → Email / Integrations). The backup is the whole database (every company), so it stays here.
    { id: 'backup',  label: 'Platform Backup', icon: Settings },
    // Feature 66 (15 Dec 2026): the ERP's own Google key for every company's Google Ads reporting.
    { id: 'ads',     label: 'Ads reporting', icon: Key },
  ];

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* ─── Left sidebar ─────────────────────────────────────────────── */}
      <div className="w-52 shrink-0 bg-white border-r border-gray-200 flex flex-col">
        <div className="px-4 py-4 border-b border-gray-200">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Settings</h2>
        </div>

        {/* Top-level categories */}
        <nav className="p-2 space-y-0.5">
          {catNav.map(c => {
            const Icon = c.icon;
            return (
              <button key={c.id} onClick={() => setCategory(c.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors ${
                  category === c.id
                    ? 'bg-gray-100 text-gray-900 font-medium'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`}>
                <Icon className="h-4 w-4 shrink-0" />{c.label}
              </button>
            );
          })}
        </nav>

      </div>

      {/* ─── Main content ─────────────────────────────────────────────── */}
      <div className="flex-1 p-6 overflow-auto">

        {/* ════════════════ COMPANY ════════════════ */}
        {category === 'company' && (
          <div className="max-w-2xl space-y-5">
            <h1 className="text-xl font-semibold text-gray-900">Platform Branding</h1>
            <p className="text-sm text-gray-500 -mt-3">The logo and name on the Super Admin's own screens (the top bar), and the logo on everyone's login screen. Each company's own details and logo are set by its Company Admin on My Company, or from Companies → Logo &amp; stamp.</p>
            <div className="bg-white rounded-lg border border-gray-200 p-6 space-y-5">
              {/* Logo */}
              <div className="space-y-2">
                <Label className="text-sm font-medium">Platform Logo</Label>
                <div className="flex items-center gap-4">
                  {logoPreview && (
                    <img
                      src={brandLogoUrl(logoPreview)}
                      alt="Logo" className="h-14 w-14 object-contain border rounded-lg"
                    />
                  )}
                  <div className="space-y-2">
                    <input type="file" accept="image/*" className="text-sm text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border file:border-gray-300 file:text-sm file:bg-white file:text-gray-700 hover:file:bg-gray-50"
                      onChange={e => { const f = e.target.files[0]; if (f) { setLogoFile(f); const r = new FileReader(); r.onload = ev => { setLogoPreview(ev.target.result); suggestFrom(ev.target.result); }; r.readAsDataURL(f); } }}
                    />
                    {logoFile && (
                      <Button size="sm" variant="outline" disabled={logoUploadM.isPending} onClick={() => logoUploadM.mutate(logoFile)}>
                        <Upload className="h-3.5 w-3.5 mr-1.5" />{logoUploadM.isPending ? 'Uploading...' : 'Upload Logo'}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
              {/* Feature 38: the login screen's shape, with a live preview */}
              {logoPreview && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Logo shape on the login screen</Label>
                    {[['rectangle', 'Rectangle', 'the whole logo, up to 260 × 72 px'], ['circle', 'Circle', 'a round frame, 112 px across (the corners are cut)']].map(([v, l, note]) => (
                      <label key={v} className="flex cursor-pointer items-start gap-2 text-sm">
                        <input type="radio" name="logoShape" className="mt-1" checked={logoShape === v} onChange={() => setLogoShape(v)} />
                        <span><span className="font-medium text-gray-800">{l}</span><span className="block text-xs text-gray-500">{note}</span></span>
                      </label>
                    ))}
                    <p className="text-xs text-gray-400">Pre-selected from the picture's proportions. Save to apply it.</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-gray-500">Login screen preview</p>
                    <div className="rounded-lg border border-gray-200 bg-gradient-to-br from-blue-50 to-indigo-100 p-3">
                      <div className="rounded-md bg-white p-3 text-center shadow-sm">
                        <BrandLogo key={`${logoPreview?.slice(0, 64)}|${logoShape}`} src={logoPreview} shape={logoShape} />
                        <p className="mt-1 text-sm font-bold text-gray-900">Welcome to Samtek ERP</p>
                        <p className="text-[11px] text-gray-500">Sign in to your manufacturing dashboard</p>
                      </div>
                    </div>
                    {logoFile && <p className="text-xs text-amber-600">Upload the new logo, then Save.</p>}
                  </div>
                </div>
              )}
              <div className="h-px bg-gray-100" />
              {/* Fields */}
              <div className="grid grid-cols-2 gap-4">
                {[
                  { key: 'name',       label: 'Platform Name' },
                ].map(f => (
                  <div key={f.key} className="space-y-1.5">
                    <Label className="text-sm">{f.label}</Label>
                    <Input value={compForm[f.key] || ''} onChange={e => setCompForm(p => ({ ...p, [f.key]: e.target.value }))} />
                  </div>
                ))}
              </div>
              <div className="flex justify-end pt-1">
                <Button disabled={saveCompM.isPending} onClick={() => saveCompM.mutate({ name: compForm.name, ...(logoShape ? { logoShape } : {}) })}>
                  <Save className="h-4 w-4 mr-2" />{saveCompM.isPending ? 'Saving...' : 'Save'}
                </Button>
              </div>
            </div>

          </div>
        )}

        {/* ════════════════ PLATFORM BACKUP (feature 40, 2 Dec 2026: it never worked before) ════════════════ */}
        {category === 'backup' && <PlatformBackup />}
        {category === 'ads' && <AdsPlatformKey />}

      </div>
    </div>
  );
}
