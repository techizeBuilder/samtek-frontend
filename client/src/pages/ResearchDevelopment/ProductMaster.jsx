import ProductName from '@/components/products/ProductName'; // feature 68: name, variant under it
import { addEntries, pasteLines } from '@/lib/splitList'; // 16 Dec: several entries at once
import React, { useState, useEffect } from 'react';
import { provisionalNote } from '@/utils/priceProvisional';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import WarrantyCell from '@/components/warranty/WarrantyCell'; // feature 43
import { useRD } from '@/contexts/RDContext';
import { usePermissions } from '@/hooks/usePermissions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Package, Plus, Search, Filter, Eye, Edit2, Ban, RefreshCw, Trash2,
  CheckCircle2, Clock, XCircle, FileText, Layers, Settings2, Upload
} from 'lucide-react';
import BulkImportDialog from '@/components/inventory/BulkImportDialog'; // feature 21
import { showSuccessToast, showSmartToast } from '@/lib/toast-utils';
import { UNIT_TYPES, getUnitsForType } from '@/utils/unitTypes';
import { childOptions, resolvePath } from '@/lib/classificationTree';

// Predefined fallback options for the smart suggestions in the + modal
const DEFAULT_OPTIONS = {
  // 'P-Type' = the top-level "Category" dropdown in the UI; 'Category' = the
  // second-level "Sub Category" dropdown. Internal field/state keys are kept
  // as pType/category for API + backward-compat reasons — only display labels
  // changed to Category/Sub Category (they're now shared terminology with
  // Inventory/Motor Master's own Category/SubCategory fields).
  'P-Type': ['Cleaning Machine', 'Drying Machine', 'Pulverizer', 'Atta Chakki', 'Blending Machine', 'Conveying Machine', 'Packaging Machine'],
  'Category': ['Winnower Machine', 'Destoner', 'Emery Roller', 'Blower Pulverizer', 'Tray Dryer'],
  'P-SourceType': ['In House Manufacturing', 'Purchase Machine', 'Job Work Seat Metal', 'Job Work Machining', 'Out Source Manufactured'],
  'Metrology': ['MS', 'SS'],
  'MaterialGrade': ['SS304', 'SS316', 'MS202'],
  'PowerSource': ['Motor', 'Gas', 'Engine'],
};

// Cascade: P-Type -> Category -> P-Source Type. Strict linking — a Category only shows
// under the exact P-Type it was created under, and a P-Source Type only under the exact
// Category it was created under (which is itself already scoped to one P-Type).
// Each list is the children of the chosen parent OPTION, found down the chosen
// path (2026-10-19, client bug): a Sub Category "Chakki" under one Category
// no longer shows the Product Names / Variants / Source Types of a "Chakki"
// under another (lib/classificationTree.js).
const categoryOptionsFor = (pTypeVal, masterOptions) =>
  childOptions(masterOptions, 'Category', [['PType', pTypeVal]]);
const pSourceOptionsFor = (pTypeVal, categoryVal, masterOptions) =>
  childOptions(masterOptions, 'PSourceType', [['PType', pTypeVal], ['Category', categoryVal]]);
// Full linear chain: Category -> Sub Category -> Product Name -> Variant ->
// Product Source Type. Product Name is scoped to Sub Category (categoryVal
// here — transitively linked to Category too, since Sub Category is itself
// scoped to Category); Product Source Type keeps its own existing Sub
// Category scope unchanged, just moved later in display order (confirmed
// 2026-09-02).
const productNameOptionsFor = (pTypeVal, categoryVal, masterOptions) =>
  childOptions(masterOptions, 'ProductName', [['PType', pTypeVal], ['Category', categoryVal]]);
const productVariantOptionsFor = (pTypeVal, categoryVal, nameVal, masterOptions) =>
  childOptions(masterOptions, 'ProductVariant', [['PType', pTypeVal], ['Category', categoryVal], ['ProductName', nameVal]]);

const FIELD_KEY_MAP = {
  'P-Type': 'pType', 'Category': 'category', 'P-SourceType': 'pSourceType', 'Metrology': 'metrology',
  'MaterialGrade': 'materialGrade', 'PowerSource': 'powerSource',
  'ProductName': 'productName', 'ProductVariant': 'productVariant',
};

const machineTypeBadge = (type) => {
  if (type === 'Custom') return 'bg-purple-100 text-purple-700 border-purple-200';
  if (type === 'Special Purpose Machine (SPM)') return 'bg-orange-100 text-orange-700 border-orange-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
};

const designStatusBadge = (status) => {
  const map = {
    Approved: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    Testing: 'bg-amber-100 text-amber-700 border-amber-200',
    Draft: 'bg-slate-100 text-slate-600 border-slate-200',
    Rejected: 'bg-red-100 text-red-700 border-red-200',
  };
  return map[status] || 'bg-slate-100 text-slate-600 border-slate-200';
};

const releaseStatusBadge = (status) => status === 'Released'
  ? 'bg-blue-100 text-blue-700 border-blue-200'
  : 'bg-slate-100 text-slate-500 border-slate-200';

const emptyForm = {
  code: '', name: '', description: '', category: '', pType: '', pSourceType: '',
  specifications: [], brand: '', machineType: 'Standard',
  metrology: '', customFields: [], forwardToNextPhase: false,
  size: '', unitWeightValue: '', unitWeightUnitType: '', unitWeightUnit: '',
  // Purchase Unit (Pieces) — not shown on the form; every machine is counted
  // in Pieces regardless of Purchasable vs Internal Manufacturing, so this is
  // always defaulted rather than gated behind the sourcing radio. Output Unit
  // defaults to Pieces too (still shown/editable on the form, unlike Purchase Unit).
  inputUnitType: 'Count Unit', inputUnit: 'Pieces', outputUnitType: 'Count Unit', outputUnit: 'Pieces',
  variant: '', productionRate: '', materialGrade: '',
  // A machine can run on several motors (e.g. one 5 HP + one 10 HP) — see
  // addPowerRow/renderPowerBuilder below.
  powerRequirements: [],
  accessories: [], modelNumber: '', applications: [],
  // Neither pre-selected — the user must pick one explicitly (a default
  // Purchasable choice was silently mis-sourcing In-House machines; see
  // rdController.js's createMachine).
  purchase: false, internalManufacturing: false, isDiscontinued: false,
  stdCost: '', purchaseCost: '', salePrice: '', mrp: '', gst: '', hsn: '', qty: '', minStock: '',
};

const emptyTemplateForm = { pType: '', category: '', pSourceType: '', productName: '', productVariant: '', groups: [] };

export default function ProductMaster() {
  const {
    machines, stats, addMachine, updateMachine, discontinueMachine, reactivateMachine,
    masterOptions, addMasterOption, updateMasterOption, deleteMasterOption,
    customFieldTemplates, getCustomFieldTemplate, saveCustomFieldTemplate, deleteCustomFieldTemplate,
  } = useRD();
  const { hasFeatureAccess } = usePermissions();
  const canAdd = hasFeatureAccess('rnd', 'productMaster', 'add');
  const canEdit = hasFeatureAccess('rnd', 'productMaster', 'edit');
  const canDelete = hasFeatureAccess('rnd', 'productMaster', 'delete');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterRelease, setFilterRelease] = useState('All');
  const [showDiscontinued, setShowDiscontinued] = useState(false);
  // Classification filters — find every product under a given P-Type/Category/P-Source Type
  // (e.g. before renaming or deleting that option, to reassign items instead of hunting for them).
  const [filterPType, setFilterPType] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterPSourceType, setFilterPSourceType] = useState('');
  // Material Grade (client request, 2026-10-17): its own filter, not part of the
  // Category chain — any grade with any classification.
  const [filterMaterialGrade, setFilterMaterialGrade] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [addOpen, setAddOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [editForm, setEditForm] = useState(emptyForm);
  const [confirmDiscontinue, setConfirmDiscontinue] = useState(null);
  const [newOptionModal, setNewOptionModal] = useState({ open: false, field: '', value: '', parentValue: '' });
  const [templateManagerOpen, setTemplateManagerOpen] = useState(false);
  const [templateForm, setTemplateForm] = useState(emptyTemplateForm);
  const [hierarchyInputs, setHierarchyInputs] = useState({ pType: '', category: '', pSourceType: '', productName: '', productVariant: '' });
  const [editOptionModal, setEditOptionModal] = useState({ open: false, option: null, value: '' });
  const [deleteOptionConfirm, setDeleteOptionConfirm] = useState(null);
  // Feature 21 (22 Nov 2026): bulk import — the tree, templates and products from one file.
  const [bulkOpen, setBulkOpen] = useState(false);
  const queryClient = useQueryClient();

  // Dynamic Unit Types (same source BOM Management uses) for Unit Weight / Input Unit / Output Unit
  const { data: unitTypesData } = useQuery({
    queryKey: ['/api/inventory/unit-types'],
    queryFn: () => apiRequest('GET', '/api/inventory/unit-types'),
  });
  const unitTypesList = React.useMemo(() => {
    if (unitTypesData?.unitTypes) return unitTypesData.unitTypes.map(ut => ut.name);
    return UNIT_TYPES;
  }, [unitTypesData]);
  const getUnitsForTypeDynamic = (unitTypeName, currentUnit) => {
    if (!unitTypeName) return [];
    if (unitTypesData?.unitTypes) {
      const found = unitTypesData.unitTypes.find(ut => ut.name === unitTypeName);
      if (found) {
        const units = found.units || [];
        return currentUnit && !units.includes(currentUnit) ? [currentUnit, ...units] : units;
      }
    }
    return getUnitsForType(unitTypeName, currentUnit);
  };

  const handleAddOption = async () => {
    if (!newOptionModal.value) return;
    try {
      await addMasterOption({ field: newOptionModal.field, value: newOptionModal.value, parentValue: newOptionModal.parentValue || null });
      const fieldKey = FIELD_KEY_MAP[newOptionModal.field];
      if (newOptionModal.field === 'PowerSource') {
        // Power Source lives inside powerRequirements[] rows, not a top-level form key
        updatePowerRow(editOpen ? setEditForm : setForm, newOptionModal.powerRowIdx, { powerSource: newOptionModal.value });
      } else if (editOpen) {
        setEditForm(f => ({ ...f, [fieldKey]: newOptionModal.value }));
      } else {
        setForm(f => ({ ...f, [fieldKey]: newOptionModal.value }));
      }
      setNewOptionModal({ open: false, field: '', value: '', parentValue: '' });
      showSuccessToast('Option Added', 'New option added successfully');
    } catch (e) {
      showSmartToast(e, 'Failed to add option');
    }
  };

  // ── Seed / clear custom fields whenever the P-Type/Category/P-Source Type combo changes ──
  const seedCustomFields = (state, setState) => {
    const template = getCustomFieldTemplate(state.pType, state.category, state.pSourceType);
    setState(f => {
      if (!template) {
        return f.customFields.length === 0 ? f : { ...f, customFields: [] };
      }
      const seeded = [];
      template.groups.forEach(g => {
        g.fields.forEach(fld => {
          const existing = f.customFields.find(cf => cf.groupLabel === g.label && cf.fieldName === fld.name);
          seeded.push({ groupLabel: g.label, fieldName: fld.name, value: existing?.value || '' });
        });
      });
      return { ...f, customFields: seeded };
    });
  };

  useEffect(() => {
    if (!addOpen) return;
    seedCustomFields(form, setForm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.pType, form.category, form.pSourceType, addOpen]);

  useEffect(() => {
    if (!editOpen) return;
    seedCustomFields(editForm, setEditForm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editForm.pType, editForm.category, editForm.pSourceType, editOpen]);

  // Debounce search so it doesn't refetch on every keystroke — same 500ms
  // pattern already used on Inventory's list page.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset to page 1 whenever a filter/search/page-size changes so the user
  // doesn't land on a now-out-of-range page.
  useEffect(() => { setPage(1); }, [debouncedSearch, filterStatus, filterRelease, showDiscontinued, filterPType, filterCategory, filterPSourceType, filterMaterialGrade, limit]);

  // Material Grade filter list (client, 2026-10-19): with a Category / Sub
  // Category chosen, only the grades its products actually use; with none,
  // every grade.
  const { data: usedGradesRes } = useQuery({
    queryKey: ['rd-machines', 'material-grades', { filterPType, filterCategory, filterPSourceType, showDiscontinued }],
    queryFn: () => {
      const params = new URLSearchParams({ discontinued: showDiscontinued ? 'true' : 'false' });
      if (filterPType) params.set('pType', filterPType);
      if (filterCategory) params.set('category', filterCategory);
      if (filterPSourceType) params.set('pSourceType', filterPSourceType);
      return apiRequest('GET', `/api/rd/machines/material-grades?${params.toString()}`);
    },
    enabled: !!filterPType,
  });
  const materialGradeFilterOptions = filterPType
    ? (usedGradesRes?.data || []).map(value => ({ value }))
    : (masterOptions.MaterialGrade || []);
  // A grade picked earlier that this Category / Sub Category doesn't use is cleared.
  useEffect(() => {
    if (filterPType && usedGradesRes?.data && filterMaterialGrade && !usedGradesRes.data.includes(filterMaterialGrade)) setFilterMaterialGrade('');
  }, [filterPType, usedGradesRes, filterMaterialGrade]);

  const { data: machinesListResponse, isLoading: machinesListLoading } = useQuery({
    queryKey: ['rd-machines', 'list', { page, limit, search: debouncedSearch, filterStatus, filterRelease, showDiscontinued, filterPType, filterCategory, filterPSourceType, filterMaterialGrade }],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        designStatus: filterStatus,
        releaseStatus: filterRelease,
        discontinued: showDiscontinued ? 'true' : 'false',
      });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (filterPType) params.set('pType', filterPType);
      if (filterCategory) params.set('category', filterCategory);
      if (filterPSourceType) params.set('pSourceType', filterPSourceType);
      if (filterMaterialGrade) params.set('materialGrade', filterMaterialGrade);
      return apiRequest('GET', `/api/rd/machines?${params.toString()}`);
    },
    keepPreviousData: true,
  });
  const filtered = machinesListResponse?.data || [];
  const pagination = machinesListResponse?.pagination || { page: 1, pages: 1, total: 0, limit: 20 };

  // The dialog closes only once the server has saved (2026-11-16). It used to close
  // and clear the form at once, so a refused save (a duplicate Product Code) lost
  // everything typed and showed no message.
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const handleAdd = async () => {
    if (saving || !form.code || !form.name || !form.category || !form.pType || !form.pSourceType || !(form.purchase || form.internalManufacturing)) return;
    setSaving(true); setSaveError('');
    try {
      await addMachine({ ...form, code: form.code.trim() });
      setForm(emptyForm);
      setAddOpen(false);
    } catch (e) { setSaveError(e.message || 'Could not save the product.'); }
    finally { setSaving(false); }
  };

  const handleEdit = async () => {
    if (saving || !editForm.code || !editForm.name || !editForm.category || !editForm.pType || !editForm.pSourceType || !(editForm.purchase || editForm.internalManufacturing)) return;
    setSaving(true); setSaveError('');
    try {
      await updateMachine(selected._id, { ...editForm, code: editForm.code.trim() });
      setEditOpen(false);
    } catch (e) { setSaveError(e.message || 'Could not save the changes.'); }
    finally { setSaving(false); }
  };

  const openEdit = (m) => {
    setSelected(m);
    setEditForm({
      code: m.code || '', name: m.name || '', description: m.description || '',
      category: m.category || '', pType: m.pType || '', pSourceType: m.pSourceType || '',
      specifications: Array.isArray(m.specifications) ? m.specifications : [],
      brand: m.brand || '',
      machineType: m.machineType || 'Standard',
      metrology: m.metrology || '',
      customFields: Array.isArray(m.customFields) ? m.customFields : [],
      forwardToNextPhase: !!m.forwardToNextPhase,
      size: m.size || '',
      unitWeightValue: m.unitWeightValue !== null && m.unitWeightValue !== undefined ? String(m.unitWeightValue) : '',
      unitWeightUnitType: m.unitWeightUnitType || '',
      unitWeightUnit: m.unitWeightUnit || '',
      // Backfill legacy machines saved before Purchase/Output Unit were ever set.
      inputUnitType: m.inputUnitType || 'Count Unit',
      inputUnit: m.inputUnit || 'Pieces',
      outputUnitType: m.outputUnitType || 'Count Unit',
      outputUnit: m.outputUnit || 'Pieces',
      variant: m.variant || '',
      productionRate: m.productionRate || '',
      materialGrade: m.materialGrade || '',
      // Machines saved before multiple power requirements existed only have
      // the 4 legacy scalar fields — normalize those into a one-row array so
      // editing an old machine doesn't just show it empty; new machines (or
      // ones already re-saved) already have the real powerRequirements array.
      powerRequirements: Array.isArray(m.powerRequirements) && m.powerRequirements.length > 0
        ? m.powerRequirements.map(pr => ({
            powerSource: pr.powerSource || '',
            phase: pr.phase || '',
            hp: pr.hp !== null && pr.hp !== undefined ? String(pr.hp) : '',
            kwh: pr.kwh !== null && pr.kwh !== undefined ? String(pr.kwh) : '',
            rpm: pr.rpm !== null && pr.rpm !== undefined ? String(pr.rpm) : '',
          }))
        : (m.powerSource || m.powerRequiredHP != null || m.powerRequiredKWH != null || m.powerRequiredRPM != null)
          ? [{
              powerSource: m.powerSource || '',
              hp: m.powerRequiredHP != null ? String(m.powerRequiredHP) : '',
              kwh: m.powerRequiredKWH != null ? String(m.powerRequiredKWH) : '',
              rpm: m.powerRequiredRPM != null ? String(m.powerRequiredRPM) : '',
            }]
          : [],
      accessories: Array.isArray(m.accessories) ? m.accessories : [],
      modelNumber: m.modelNumber || '',
      applications: Array.isArray(m.applications) ? m.applications : [],
      purchase: m.purchase !== false,
      internalManufacturing: !!m.internalManufacturing,
      isDiscontinued: !!m.isDiscontinued,
      stdCost: m.stdCost ?? '', purchaseCost: m.purchaseCost ?? '', salePrice: m.salePrice ?? '',
      mrp: m.mrp ?? '', gst: m.gst ?? '', hsn: m.hsn ?? '', qty: m.qty ?? '', minStock: m.minStock ?? '',
    });
    setSaveError(''); setCodeNote('');
    setEditOpen(true);
  };

  // ── Generic chip list bound to a String[] field, for both Accessories and Applications.
  // 16 Dec 2026 (client): several entries at once — "A, B , C" (or a pasted list, one per line) adds A, B and C;
  // trimmed, empty pieces and repeats skipped (lib/splitList.js). ──
  const [accessoryInput, setAccessoryInput] = useState('');
  const [applicationInput, setApplicationInput] = useState('');

  const renderTagListInput = (label, listKey, inputValue, setInputValue, state, setState, placeholder) => {
    const addTag = (val) => {
      if (!String(val || '').trim()) return;
      setState(f => ({ ...f, [listKey]: addEntries(f[listKey], val) }));
      setInputValue('');
    };
    // A one-line box drops line breaks: a pasted list keeps one entry per line as commas.
    const onPaste = (e) => {
      const text = e.clipboardData?.getData('text') || '';
      if (!/[\r\n]/.test(text)) return;
      e.preventDefault();
      setInputValue(v => pasteLines(v, text));
    };
    const removeTag = (val) => setState(f => ({ ...f, [listKey]: f[listKey].filter(a => a !== val) }));

    return (
      <div>
        <label className="text-xs font-semibold text-slate-600 mb-1 block">{label}</label>
        <div className="flex gap-2">
          <Input
            className="bg-white flex-1"
            placeholder={placeholder}
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(inputValue); } }}
            onPaste={onPaste}
          />
          <Button type="button" variant="outline" onClick={() => addTag(inputValue)}>Add</Button>
        </div>
        {state[listKey].length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {state[listKey].map(a => (
              <span key={a} className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 text-xs font-medium px-2 py-1 rounded-full">
                {a}
                <button type="button" onClick={() => removeTag(a)} className="text-slate-400 hover:text-red-500">
                  <XCircle className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  // ── Product Code suggestion: initials of Name words + Metrology + digits from
  // Variant (e.g. "Impact Pulverizer" + "MS" + "6x12" -> "IPMS612"). Only fills
  // the field, never overwrites it — R&D can always edit the suggested code
  // before saving, since this is a heuristic, not a guaranteed-unique generator. ──
  // 2026-11-16: a Name word with a digit in it (a size like "6x12") is kept whole, so
  // "Aata machine 6x12" -> "AM6X12" (it was "AM6", the same as "6x10"). Then the
  // server makes the code free: if another product has it, it adds -2, -3 …
  // (GET /machines/free-code). A taken code used to be saved to nowhere, with no message.
  const [codeNote, setCodeNote] = useState('');
  const suggestProductCode = async (state, setState, excludeId = '') => {
    const words = (state.name || '').trim().split(/\s+/).filter(Boolean);
    const initials = words.map(w => (/\d/.test(w) ? w.replace(/[^A-Za-z0-9]/g, '').toUpperCase() : w[0].toUpperCase())).join('');
    // The Variant's digits are left out when the Name already carries them
    // ("Aata machine 6x12" + variant 6x12 gave AM6X12612).
    const nameDigits = words.filter(w => /\d/.test(w)).join('').replace(/\D/g, '');
    const variantDigits = (state.variant || '').replace(/[^0-9]/g, '');
    const digits = variantDigits && nameDigits.includes(variantDigits) ? '' : variantDigits;
    const base = `${initials}${(state.metrology || '').toUpperCase()}${digits}`;
    if (!base) return;
    setCodeNote('');
    try {
      // The four choices at the top also say whether this product already exists
      // (a clashing code no longer stops the same product being saved twice).
      const q = new URLSearchParams({ base, name: state.name || '', pType: state.pType || '', category: state.category || '', variant: state.variant || '' });
      if (excludeId) q.set('excludeId', excludeId);
      const r = await apiRequest('GET', `/api/rd/machines/free-code?${q.toString()}`);
      if (r.exists) { setCodeNote(r.message); return; }
      setState(f => ({ ...f, code: r.code }));
      if (r.taken) setCodeNote(`${base} is already used, so ${r.code} was suggested.`);
    } catch (e) {
      setState(f => ({ ...f, code: base }));
      setCodeNote('Could not check the existing codes. Make sure this one is not already used.');
    }
  };

  // ── Power Required: KWH auto-calculated from HP (1 HP = 0.746 KW), same formula
  // Motor Master uses — still editable afterward in case a machine doesn't follow it. ──
  const hpToKwh = (hp) => Math.round(hp * 0.746 * 100) / 100;

  // ── Power Requirements — a machine can run on more than one motor (e.g. one
  // 5 HP + one 10 HP), so this is a repeatable row builder, same shape as the
  // Specification builder below. ───────────────────────────────────────────────
  const addPowerRow = (setState) => setState(f => ({ ...f, powerRequirements: [...f.powerRequirements, { powerSource: '', phase: '', hp: '', kwh: '', rpm: '' }] }));
  const removePowerRow = (setState, idx) => setState(f => ({ ...f, powerRequirements: f.powerRequirements.filter((_, i) => i !== idx) }));
  const updatePowerRow = (setState, idx, patch) =>
    setState(f => ({
      ...f,
      powerRequirements: f.powerRequirements.map((p, i) => i === idx ? { ...p, ...patch } : p)
    }));

  const renderPowerBuilder = (state, setState) => (
    <div className="p-4 bg-slate-50 rounded-lg border border-slate-100 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-700">Power Requirements</p>
        <button
          type="button"
          onClick={() => addPowerRow(setState)}
          className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-semibold px-2 py-1 rounded-md hover:bg-blue-50 transition-colors"
        >
          <Plus className="h-3 w-3" /> Add Power Requirements
        </button>
      </div>
      {state.powerRequirements.length === 0 ? (
        <p className="text-xs text-slate-400 italic py-2 text-center border border-dashed border-slate-200 rounded-lg">
          No power requirements yet — e.g. one 5 HP motor, another 10 HP motor.
        </p>
      ) : (
        <div className="space-y-2">
          {state.powerRequirements.map((pr, idx) => (
            <div key={idx} className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end bg-white border border-slate-200 rounded-lg p-3">
              <div className="col-span-2 md:col-span-1">
                <label className="text-[10px] font-semibold text-slate-500 uppercase">Power Source</label>
                <div className="flex gap-2 mt-1">
                  {/* Deletable from the list (2026-10-19, client) — same as Metrology /
                      Material Grade; the server refuses one a product still uses. */}
                  <Select value={pr.powerSource} onValueChange={(v) => updatePowerRow(setState, idx, { powerSource: v })}>
                    <SelectTrigger className="h-9 bg-white"><SelectValue placeholder="Select...">{pr.powerSource}</SelectValue></SelectTrigger>
                    <SelectContent>
                      {(masterOptions.PowerSource || []).map(o => (
                        <SelectItem key={o.value} value={o.value}>
                          <span className="flex items-center justify-between w-full gap-2">
                            <span className="truncate">{o.value}</span>
                            <span
                              role="button"
                              tabIndex={-1}
                              title={`Delete "${o.value}"`}
                              onPointerDown={(e) => e.stopPropagation()}
                              onPointerUp={(e) => e.stopPropagation()}
                              onClick={async (e) => {
                                e.stopPropagation(); e.preventDefault();
                                if (!window.confirm(`Delete "${o.value}"? This removes it from the list for everyone.`)) return;
                                try {
                                  await deleteMasterOption(o._id);
                                  if (pr.powerSource === o.value) updatePowerRow(setState, idx, { powerSource: '' });
                                  showSuccessToast('Option Deleted', `"${o.value}" removed`);
                                } catch (err) {
                                  showSmartToast(err, 'Failed to delete option');
                                }
                              }}
                              className="flex-shrink-0 p-0.5 rounded text-slate-300 hover:text-red-600 hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="h-3 w-3" />
                            </span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button" size="icon" variant="outline"
                    title="Add new Power Source option"
                    onClick={() => setNewOptionModal({ open: true, field: 'PowerSource', value: '', parentValue: '', powerRowIdx: idx })}
                    className="flex-shrink-0 h-9 w-9 bg-white hover:bg-slate-50 text-slate-600"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div>
                {/* 15 Dec 2026 (client): the phase, optional. */}
                <label className="text-[10px] font-semibold text-slate-500 uppercase">Phase</label>
                <select
                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm"
                  value={pr.phase || ''}
                  onChange={(e) => updatePowerRow(setState, idx, { phase: e.target.value })}
                >
                  <option value="">—</option>
                  <option value="Single phase">Single phase</option>
                  <option value="Three phase">Three phase</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-500 uppercase">HP</label>
                <Input
                  type="number" min="0" className="mt-1 bg-white" placeholder="e.g. 5"
                  value={pr.hp}
                  onChange={(e) => {
                    const hp = e.target.value;
                    updatePowerRow(setState, idx, { hp, kwh: hp !== '' ? String(hpToKwh(Number(hp))) : pr.kwh });
                  }}
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-500 uppercase">KWH</label>
                <Input type="number" min="0" className="mt-1 bg-white" placeholder="e.g. 3.75" value={pr.kwh} onChange={(e) => updatePowerRow(setState, idx, { kwh: e.target.value })} />
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="text-[10px] font-semibold text-slate-500 uppercase">RPM</label>
                  <Input type="number" min="0" className="mt-1 bg-white" placeholder="e.g. 1440" value={pr.rpm} onChange={(e) => updatePowerRow(setState, idx, { rpm: e.target.value })} />
                </div>
                <button
                  type="button"
                  onClick={() => removePowerRow(setState, idx)}
                  className="text-slate-400 hover:text-red-500 transition-colors p-2 rounded mb-0.5"
                  title="Remove this power requirement"
                >
                  <XCircle className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  // ── Specification key-value helpers ──────────────────────────────────────────
  const addSpecRow = (setState) => setState(f => ({ ...f, specifications: [...f.specifications, { key: '', value: '' }] }));
  const removeSpecRow = (setState, idx) => setState(f => ({ ...f, specifications: f.specifications.filter((_, i) => i !== idx) }));
  const updateSpecRow = (setState, idx, field, val) =>
    setState(f => ({
      ...f,
      specifications: f.specifications.map((s, i) => i === idx ? { ...s, [field]: val } : s)
    }));

  const renderSpecBuilder = (state, setState) => (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="text-xs font-semibold text-slate-600">Specification</label>
        <button
          type="button"
          onClick={() => addSpecRow(setState)}
          className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-semibold px-2 py-1 rounded-md hover:bg-blue-50 transition-colors"
        >
          <Plus className="h-3 w-3" /> Add Row
        </button>
      </div>
      {state.specifications.length === 0 ? (
        <p className="text-xs text-slate-400 italic py-2 text-center border border-dashed border-slate-200 rounded-lg">
          No specifications yet — click "Add Row" to add key-value pairs.
        </p>
      ) : (
        <div className="space-y-2">
          {state.specifications.map((spec, idx) => (
            <div key={idx} className="flex gap-2 items-center">
              <Input
                className="bg-white flex-1"
                placeholder="Key (e.g. Power)"
                value={spec.key}
                onChange={e => updateSpecRow(setState, idx, 'key', e.target.value)}
              />
              <Input
                className="bg-white flex-1"
                placeholder="Value (e.g. 5 kW)"
                value={spec.value}
                onChange={e => updateSpecRow(setState, idx, 'value', e.target.value)}
              />
              <button
                type="button"
                onClick={() => removeSpecRow(setState, idx)}
                className="text-slate-400 hover:text-red-500 transition-colors p-1 rounded"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  // ── Cascading dropdown, optionally with a "+" add-new button. `opts.resetKeys` clears
  // dependent fields on change. `opts.showAddButton = false` renders a plain select — used
  // for P-Type/Category/P-Source Type on the machine form, since that 3-level hierarchy is
  // now only built via "Manage Custom Fields", not created ad-hoc while adding a product. ──
  const renderDropdownWithAdd = (label, field, fieldKey, options, state, setState, opts = {}) => {
    const { disabled = false, disabledHint = '', parentValueForAdd = '', resetKeys = [], required = true, showAddButton = true } = opts;
    // A saved value that's no longer in the list (renamed / removed in Manage
    // Classifications) is shown as it is. A native <select> whose value matches
    // no option silently SHOWS the first option instead, so the form looked
    // updated while saving the old value back (2026-10-17, PRO-0014).
    const current = state[fieldKey];
    const stale = !!current && !(options || []).some(o => o.value === current);
    return (
      <div className="min-w-0">
        <label className="text-xs font-semibold text-slate-600 mb-1 block">{label}{required && ' *'}</label>
        <div className="flex gap-2 min-w-0">
          <select
            className="flex-1 min-w-0 truncate border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
            value={state[fieldKey]}
            disabled={disabled}
            onChange={e => {
              const val = e.target.value;
              setState(f => {
                const next = { ...f, [fieldKey]: val };
                resetKeys.forEach(k => { next[k] = Array.isArray(f[k]) ? [] : ''; });
                return next;
              });
            }}
          >
            <option value="" disabled>{disabled ? disabledHint : 'Select...'}</option>
            {stale && <option value={current} disabled>{current} (no longer in the list)</option>}
            {options?.map(o => <option key={o.value} value={o.value}>{o.value}</option>)}
          </select>
          {showAddButton && (
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={disabled}
              onClick={() => setNewOptionModal({ open: true, field, value: '', parentValue: parentValueForAdd })}
              className="flex-shrink-0 h-9 w-9 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    );
  };

  // Metrology/Material Grade: same "+"-addable options as renderDropdownWithAdd,
  // but also deletable right from the dropdown (Radix Select instead of a plain
  // <select> so a trash icon can sit inside each option row — native <option>
  // elements can't hold nested interactive controls).
  const renderDeletableDropdown = (label, field, fieldKey, options, state, setState, opts = {}) => {
    const { required = true } = opts;
    const handleDeleteOption = async (option) => {
      if (!window.confirm(`Delete "${option.value}"? This removes it from the list for everyone.`)) return;
      try {
        await deleteMasterOption(option._id);
        if (state[fieldKey] === option.value) setState(f => ({ ...f, [fieldKey]: '' }));
        showSuccessToast('Option Deleted', `"${option.value}" removed`);
      } catch (e) {
        showSmartToast(e, 'Failed to delete option');
      }
    };
    return (
      <div className="min-w-0">
        <label className="text-xs font-semibold text-slate-600 mb-1 block">{label}{required && ' *'}</label>
        <div className="flex gap-2 min-w-0">
          <Select value={state[fieldKey]} onValueChange={(v) => setState(f => ({ ...f, [fieldKey]: v }))}>
            <SelectTrigger className="flex-1 min-w-0 h-9 text-sm bg-white">
              {/* Explicit children so Radix shows plain text in the closed trigger
                  instead of portaling the option row's delete icon into it. */}
              <SelectValue placeholder="Select...">{state[fieldKey]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {options?.map(o => (
                <SelectItem key={o.value} value={o.value}>
                  <span className="flex items-center justify-between w-full gap-2">
                    <span className="truncate">{o.value}</span>
                    <span
                      role="button"
                      tabIndex={-1}
                      title={`Delete "${o.value}"`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onPointerUp={(e) => e.stopPropagation()}
                      onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleDeleteOption(o); }}
                      className="flex-shrink-0 p-0.5 rounded text-slate-300 hover:text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="h-3 w-3" />
                    </span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button" size="icon" variant="outline"
            onClick={() => setNewOptionModal({ open: true, field, value: '', parentValue: '' })}
            className="flex-shrink-0 h-9 w-9 bg-white hover:bg-slate-50 text-slate-600"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  };

  // ── Unit Type -> Unit cascading pair (dynamic, same system as BOM Management) ──
  const renderUnitTypeUnitPair = (label, typeKey, unitKey, state, setState) => (
    <>
      <div>
        <label className="text-xs font-semibold text-slate-600 mb-1 block">{label} Type</label>
        <select
          className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          value={state[typeKey]}
          onChange={e => setState(f => ({ ...f, [typeKey]: e.target.value, [unitKey]: '' }))}
        >
          <option value="">Select</option>
          {unitTypesList.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <div>
        <label className="text-xs font-semibold text-slate-600 mb-1 block">{label}</label>
        <select
          className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-50 disabled:text-slate-400"
          value={state[unitKey]}
          disabled={!state[typeKey]}
          onChange={e => setState(f => ({ ...f, [unitKey]: e.target.value }))}
        >
          <option value="">{state[typeKey] ? 'Select' : 'Select Type first'}</option>
          {getUnitsForTypeDynamic(state[typeKey], state[unitKey]).map(u => <option key={u} value={u}>{u}</option>)}
        </select>
      </div>
    </>
  );

  // ── Product Weight unit (22 Nov 2026, client): a weight is always a mass, so the
  // type is fixed to Mass Unit and only the unit (Gram, Kilogram …) is picked. ──
  const renderMassUnitPick = (label, unitKey, state, setState) => {
    const massUnits = getUnitsForTypeDynamic('Mass Unit');
    // An older product saved with a non-mass unit (e.g. "NOS") shows it, but it can't be kept.
    const current = state[unitKey];
    const wrong = !!current && !massUnits.includes(current);
    return (
      <>
        <div>
          <label className="text-xs font-semibold text-slate-600 mb-1 block">{label} Type</label>
          <Input value="Mass Unit" disabled className="bg-slate-50 text-slate-500" />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-600 mb-1 block">{label}</label>
          <select
            className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white ${wrong ? 'border-amber-400' : 'border-slate-200'}`}
            value={current}
            onChange={e => setState(f => ({ ...f, unitWeightUnitType: e.target.value ? 'Mass Unit' : '', [unitKey]: e.target.value }))}
          >
            <option value="">Select</option>
            {wrong && <option value={current} disabled>{current} (not a mass unit: pick one)</option>}
            {massUnits.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
      </>
    );
  };

  // ── Custom fields block: renders parent label -> sub-field name -> value input ──
  const renderCustomFieldsBlock = (state, setState) => {
    if (!state.pType || !state.category || !state.pSourceType) return null;
    const template = getCustomFieldTemplate(state.pType, state.category, state.pSourceType);

    if (!template || template.groups.length === 0) {
      return (
        <div>
          <label className="text-xs font-semibold text-slate-600 mb-1 block">Custom Fields</label>
          <div className="bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3 text-xs text-slate-400 italic text-center">
            No custom fields configured for this Category / Sub Category / Product Source Type combination. Use "Manage Custom Fields" to add some.
          </div>
        </div>
      );
    }

    const updateFieldValue = (groupLabel, fieldName, value) => {
      setState(f => ({
        ...f,
        customFields: f.customFields.map(cf =>
          (cf.groupLabel === groupLabel && cf.fieldName === fieldName) ? { ...cf, value } : cf
        )
      }));
    };

    return (
      <div className="space-y-3">
        <label className="text-xs font-semibold text-slate-600 block">Custom Fields</label>
        {template.groups.map(g => (
          <div key={g.label} className="bg-slate-50 rounded-lg border border-slate-100 p-3">
            <p className="text-xs font-bold text-slate-700 mb-2">{g.label}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {g.fields.map(fld => {
                const cf = state.customFields.find(c => c.groupLabel === g.label && c.fieldName === fld.name);
                return (
                  <div key={fld.name}>
                    <label className="text-[11px] text-slate-500 mb-1 block">{fld.name}</label>
                    <Input className="bg-white" value={cf?.value || ''} onChange={e => updateFieldValue(g.label, fld.name, e.target.value)} />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderForwardCheckbox = (state, setState, idPrefix) => (
    <div className="flex items-start gap-2 bg-blue-50 border border-blue-200 rounded-lg p-3">
      <input
        type="checkbox"
        id={`${idPrefix}-forward`}
        className="mt-0.5"
        checked={state.forwardToNextPhase}
        onChange={e => setState(f => ({ ...f, forwardToNextPhase: e.target.checked }))}
      />
      <label htmlFor={`${idPrefix}-forward`} className="text-xs text-blue-800 leading-relaxed cursor-pointer">
        <span className="font-semibold">Forward to Design &amp; Prototype.</span> When checked, this product will appear in the Design Approval and Prototype Testing queues.
      </label>
    </div>
  );

  const renderStatusDropdown = (state, setState) => (
    <div>
      <label className="text-xs font-semibold text-slate-600 mb-1 block">Product Status</label>
      <select
        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        value={state.isDiscontinued ? 'Discontinue' : 'Continue'}
        onChange={e => setState(f => ({ ...f, isDiscontinued: e.target.value === 'Discontinue' }))}
      >
        <option value="Continue">Continue</option>
        <option value="Discontinue">Discontinue</option>
      </select>
    </div>
  );

  // ── Custom Field Template Manager helpers ────────────────────────────────────
  useEffect(() => {
    if (!templateManagerOpen) return;
    if (!templateForm.pType || !templateForm.category || !templateForm.pSourceType) {
      setTemplateForm(f => (f.groups.length === 0 ? f : { ...f, groups: [] }));
      return;
    }
    const existing = getCustomFieldTemplate(templateForm.pType, templateForm.category, templateForm.pSourceType);
    setTemplateForm(f => ({
      ...f,
      // _id kept so the server can tell a renamed group / field from a new one
      // and carry the rename onto existing products (2026-10-17).
      groups: existing ? existing.groups.map(g => ({ _id: g._id, label: g.label, fields: g.fields.map(fl => ({ _id: fl._id, name: fl.name })) })) : []
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateForm.pType, templateForm.category, templateForm.pSourceType, templateManagerOpen]);

  const addTemplateGroup = () => setTemplateForm(f => ({ ...f, groups: [...f.groups, { label: '', fields: [] }] }));
  const removeTemplateGroup = (idx) => setTemplateForm(f => ({ ...f, groups: f.groups.filter((_, i) => i !== idx) }));
  const updateTemplateGroupLabel = (idx, label) => setTemplateForm(f => ({ ...f, groups: f.groups.map((g, i) => i === idx ? { ...g, label } : g) }));
  const addTemplateField = (gIdx) => setTemplateForm(f => ({ ...f, groups: f.groups.map((g, i) => i === gIdx ? { ...g, fields: [...g.fields, { name: '' }] } : g) }));
  const removeTemplateField = (gIdx, fIdx) => setTemplateForm(f => ({ ...f, groups: f.groups.map((g, i) => i === gIdx ? { ...g, fields: g.fields.filter((_, j) => j !== fIdx) } : g) }));
  const updateTemplateFieldName = (gIdx, fIdx, name) => setTemplateForm(f => ({ ...f, groups: f.groups.map((g, i) => i === gIdx ? { ...g, fields: g.fields.map((fl, j) => j === fIdx ? { ...fl, name } : fl) } : g) }));

  // ── Classification Hierarchy panel: the only place P-Type/Category/P-Source Type get
  // created. Clicking an item in a column selects it (and clears the deeper levels); the
  // input+button under each column adds a new value scoped to the currently selected parent. ──
  const selectHierarchyValue = (fieldKey, value) => {
    setTemplateForm(f => {
      const next = { ...f, [fieldKey]: value };
      // Full linear chain: pType -> category -> productName -> productVariant
      // -> pSourceType. productName/pSourceType are BOTH scoped to category
      // (siblings), so a category change resets everything downstream of it,
      // including pSourceType — even though pSourceType displays after
      // productName/productVariant now, its scope was never changed
      // (confirmed 2026-09-02).
      if (fieldKey === 'pType') { next.category = ''; next.pSourceType = ''; next.productName = ''; next.productVariant = ''; }
      if (fieldKey === 'category') { next.pSourceType = ''; next.productName = ''; next.productVariant = ''; }
      if (fieldKey === 'productName') { next.productVariant = ''; }
      return next;
    });
  };

  // The parent OPTION of a new value, from what's selected in the dialog —
  // sent as parentId so it's linked to this exact parent, not any same-named
  // one (2026-10-19, client bug).
  const hierarchyParentOf = (field) => {
    const f = templateForm;
    const path = field === 'Category' ? [['PType', f.pType]]
      : (field === 'ProductName' || field === 'P-SourceType') ? [['PType', f.pType], ['Category', f.category]]
        : field === 'ProductVariant' ? [['PType', f.pType], ['Category', f.category], ['ProductName', f.productName]]
          : null;
    return path ? resolvePath(masterOptions, path) : null;
  };

  const handleAddHierarchyValue = async (field, fieldKey, parentValue) => {
    const value = hierarchyInputs[fieldKey]?.trim();
    if (!value) return;
    try {
      const parent = hierarchyParentOf(field);
      await addMasterOption({ field, value, parentValue: parent?.value ?? (parentValue || null), parentId: parent?._id || null });
      setHierarchyInputs(v => ({ ...v, [fieldKey]: '' }));
      selectHierarchyValue(fieldKey, value);
      showSuccessToast(`${label(field)} Added`, `"${value}" added successfully`);
    } catch (e) {
      showSmartToast(e, `Failed to add ${label(field)}`);
    }
  };

  const label = (field) => {
    const map = { 'P-Type': 'Category', 'Category': 'Sub Category', 'P-SourceType': 'P-Source Type', MaterialGrade: 'Material Grade', PowerSource: 'Power Source' };
    return map[field] || field;
  };

  const handleRenameOption = async () => {
    if (!editOptionModal.option || !editOptionModal.value.trim()) return;
    const { option } = editOptionModal;
    const newValue = editOptionModal.value.trim();
    const oldValue = option.value;
    try {
      await updateMasterOption(option._id, newValue);
      const fieldKey = FIELD_KEY_MAP[option.field];
      if (fieldKey && templateForm[fieldKey] === oldValue) {
        setTemplateForm(f => ({ ...f, [fieldKey]: newValue }));
      }
      showSuccessToast('Option Renamed', `"${oldValue}" renamed to "${newValue}"`);
      setEditOptionModal({ open: false, option: null, value: '' });
    } catch (e) {
      showSmartToast(e, 'Failed to rename option');
    }
  };

  const handleDeleteOption = async () => {
    if (!deleteOptionConfirm) return;
    const option = deleteOptionConfirm;
    try {
      await deleteMasterOption(option._id);
      const fieldKey = FIELD_KEY_MAP[option.field];
      if (fieldKey && templateForm[fieldKey] === option.value) {
        setTemplateForm(f => {
          if (fieldKey === 'pType') return { ...f, pType: '', category: '', pSourceType: '', productName: '', productVariant: '' };
          if (fieldKey === 'category') return { ...f, category: '', pSourceType: '', productName: '', productVariant: '' };
          if (fieldKey === 'productName') return { ...f, productName: '', productVariant: '' };
          return { ...f, [fieldKey]: '' };
        });
      }
      showSuccessToast('Option Deleted', `"${option.value}" removed`);
      setDeleteOptionConfirm(null);
    } catch (e) {
      showSmartToast(e, 'Failed to delete option');
      setDeleteOptionConfirm(null);
    }
  };

  const renderHierarchyColumn = ({ fieldLabel, field, fieldKey, options, disabled, disabledHint, parentValue }) => (
    <div className={`rounded-lg border p-3 ${disabled ? 'bg-slate-50 border-slate-100' : 'bg-white border-slate-200'}`}>
      <p className="text-xs font-bold text-slate-700 mb-2">{fieldLabel}</p>
      {disabled ? (
        <p className="text-xs text-slate-400 italic text-center py-6">{disabledHint}</p>
      ) : (
        <>
          <div className="flex gap-1.5 mb-2">
            <input
              type="text"
              list={`hierarchy-${fieldKey}-suggestions`}
              className="flex-1 h-8 text-xs rounded-md border border-slate-200 bg-white px-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder={`New ${fieldLabel}...`}
              value={hierarchyInputs[fieldKey]}
              onChange={e => setHierarchyInputs(v => ({ ...v, [fieldKey]: e.target.value }))}
              onKeyDown={e => e.key === 'Enter' && handleAddHierarchyValue(field, fieldKey, parentValue)}
            />
            <datalist id={`hierarchy-${fieldKey}-suggestions`}>
              {DEFAULT_OPTIONS[field]?.map(opt => <option key={opt} value={opt} />)}
            </datalist>
            <Button type="button" size="icon" variant="outline" className="h-8 w-8 flex-shrink-0 bg-white" onClick={() => handleAddHierarchyValue(field, fieldKey, parentValue)}>
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {options.length === 0 ? (
              <p className="text-xs text-slate-400 italic text-center py-2">None yet</p>
            ) : options.map(o => {
              const isSelected = templateForm[fieldKey] === o.value;
              return (
                <div key={o.value} className="flex items-center gap-1 group">
                  <button
                    type="button"
                    onClick={() => selectHierarchyValue(fieldKey, o.value)}
                    className={`flex-1 min-w-0 text-left px-2 py-1.5 rounded-md text-xs font-medium transition-colors truncate ${isSelected ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
                  >
                    {o.value}
                  </button>
                  <button
                    type="button"
                    title={`Rename ${label(field)}`}
                    onClick={() => setEditOptionModal({ open: true, option: { ...o, field }, value: o.value })}
                    className={`flex-shrink-0 p-1 rounded transition-colors ${isSelected ? 'text-blue-100 hover:text-white' : 'text-slate-300 hover:text-blue-600'}`}
                  >
                    <Edit2 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title={`Delete ${label(field)}`}
                    onClick={() => setDeleteOptionConfirm({ ...o, field })}
                    className={`flex-shrink-0 p-1 rounded transition-colors ${isSelected ? 'text-blue-100 hover:text-white' : 'text-slate-300 hover:text-red-600'}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );

  const templateExists = templateForm.pType && templateForm.category && templateForm.pSourceType
    ? !!getCustomFieldTemplate(templateForm.pType, templateForm.category, templateForm.pSourceType)
    : false;

  const handleSaveTemplate = async () => {
    try {
      await saveCustomFieldTemplate({
        pType: templateForm.pType, category: templateForm.category, pSourceType: templateForm.pSourceType,
        groups: templateForm.groups
      });
      showSuccessToast('Template Saved', 'Custom field template saved successfully');
      setTemplateManagerOpen(false);
      setTemplateForm(emptyTemplateForm);
    } catch (e) {
      showSmartToast(e, 'Failed to save template');
    }
  };

  const handleDeleteTemplate = async () => {
    const existing = getCustomFieldTemplate(templateForm.pType, templateForm.category, templateForm.pSourceType);
    if (!existing) return;
    try {
      await deleteCustomFieldTemplate(existing._id);
      showSuccessToast('Template Deleted', 'Custom field template removed');
      setTemplateForm(f => ({ ...f, groups: [] }));
    } catch (e) {
      showSmartToast(e, 'Failed to delete template');
    }
  };

  const groupedCustomFields = (customFields) =>
    (customFields || []).reduce((acc, cf) => {
      (acc[cf.groupLabel] = acc[cf.groupLabel] || []).push(cf);
      return acc;
    }, {});

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Package className="h-6 w-6 text-blue-600" /> Product Master
          </h1>
          <p className="text-slate-500 text-sm mt-0.5">Central register of all machines — no machine exists in ERP without R&D entry</p>
        </div>
        <div className="flex gap-2">
          {canEdit && (
            <Button variant="outline" onClick={() => setTemplateManagerOpen(true)} className="bg-white">
              <Settings2 className="h-4 w-4 mr-2" /> Manage Classifications &amp; Fields
            </Button>
          )}
          {canAdd && (
            <Button variant="outline" onClick={() => setBulkOpen(true)} className="bg-white border-blue-300 text-blue-700 hover:bg-blue-50">
              <Upload className="h-4 w-4 mr-2" /> Bulk Import
            </Button>
          )}
          {canAdd && (
            <Button onClick={() => { setSaveError(''); setCodeNote(''); setAddOpen(true); }} className="bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow">
              <Plus className="h-4 w-4 mr-2" /> Add Item
            </Button>
          )}
        </div>
      </div>
      {bulkOpen && (
        <BulkImportDialog kind="productMaster" onClose={() => setBulkOpen(false)}
          onImported={() => ['rd-machines', 'rd-master-options', 'rd-custom-field-templates'].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }))} />
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Active', value: stats.totalMachines, icon: Package, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Approved Designs', value: stats.approved, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50' },
          { label: 'Released for Production', value: stats.released, icon: Layers, color: 'text-purple-600', bg: 'bg-purple-50' },
          { label: 'Discontinued', value: stats.discontinued, icon: Ban, color: 'text-red-500', bg: 'bg-red-50' },
        ].map((s, i) => (
          <Card key={i} className="border-none shadow-sm">
            <CardContent className="p-4 flex items-center gap-3">
              <div className={`${s.bg} p-2.5 rounded-lg`}><s.icon className={`h-5 w-5 ${s.color}`} /></div>
              <div>
                <p className="text-xs text-slate-500 font-medium">{s.label}</p>
                <p className="text-xl font-bold text-slate-900">{s.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card className="border-none shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input placeholder="Search by name, code or category..." className="pl-9 bg-white" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <div className="flex gap-2 flex-wrap">
              {['All', 'Draft', 'Testing', 'Approved', 'Rejected'].map(s => (
                <button key={s} onClick={() => setFilterStatus(s)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${filterStatus === s ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'}`}>{s}</button>
              ))}
            </div>
            <div className="flex gap-2">
              {['All', 'Released', 'Not Released'].map(s => (
                <button key={s} onClick={() => setFilterRelease(s)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${filterRelease === s ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-slate-600 border-slate-200 hover:border-purple-300'}`}>{s}</button>
              ))}
            </div>
            <button onClick={() => setShowDiscontinued(v => !v)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${showDiscontinued ? 'bg-red-100 text-red-700 border-red-300' : 'bg-white text-slate-600 border-slate-200 hover:border-red-300'}`}>
              {showDiscontinued ? 'Show Active' : 'Show Discontinued'}
            </button>
            <select
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={limit}
              onChange={e => setLimit(Number(e.target.value))}
            >
              <option value={20}>20 per page</option>
              <option value={50}>50 per page</option>
              <option value={100}>100 per page</option>
              <option value={150}>150 per page</option>
            </select>
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-2 mt-3 pt-3 border-t border-slate-100">
            <span className="text-xs font-semibold text-slate-500 flex-shrink-0">Classification:</span>
            <select
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={filterPType}
              onChange={e => { setFilterPType(e.target.value); setFilterCategory(''); setFilterPSourceType(''); }}
            >
              <option value="">All Industries</option>
              {(masterOptions.PType || []).map(o => <option key={o.value} value={o.value}>{o.value}</option>)}
            </select>
            <select
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-400"
              value={filterCategory}
              disabled={!filterPType}
              onChange={e => { setFilterCategory(e.target.value); setFilterPSourceType(''); }}
            >
              <option value="">{filterPType ? 'All Sub Categories' : 'Select Industry first'}</option>
              {categoryOptionsFor(filterPType, masterOptions).map(o => <option key={o.value} value={o.value}>{o.value}</option>)}
            </select>
            <select
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-400"
              value={filterPSourceType}
              disabled={!filterCategory}
              onChange={e => setFilterPSourceType(e.target.value)}
            >
              <option value="">{filterCategory ? 'All Product Source Types' : 'Select Sub Category first'}</option>
              {pSourceOptionsFor(filterPType, filterCategory, masterOptions).map(o => <option key={o.value} value={o.value}>{o.value}</option>)}
            </select>
            <span className="text-xs font-semibold text-slate-500 flex-shrink-0 md:ml-3">Material Grade:</span>
            <select
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={filterMaterialGrade}
              onChange={e => setFilterMaterialGrade(e.target.value)}
            >
              <option value="">All Material Grades</option>
              {materialGradeFilterOptions.map(o => <option key={o.value} value={o.value}>{o.value}</option>)}
            </select>
            {(filterPType || filterCategory || filterPSourceType || filterMaterialGrade) && (
              <button
                onClick={() => { setFilterPType(''); setFilterCategory(''); setFilterPSourceType(''); setFilterMaterialGrade(''); }}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 px-2 py-1"
              >
                Clear
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="border-none shadow-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Product Code</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Product Name</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Industry</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Type</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Design Status</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Release</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider" title="Set by the Company Admin on Pricing Value">Warranty</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Last Updated</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {machinesListLoading ? (
                  <tr><td colSpan={9} className="text-center py-12 text-slate-400">Loading...</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={9} className="text-center py-12 text-slate-400">No machines found matching the filters.</td></tr>
                ) : filtered.map(m => (
                  <tr key={m._id} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-blue-700 bg-blue-50/30">{m.code}</td>
                    <td className="px-5 py-3.5">
                      <ProductName item={m} className="max-w-[260px]" nameClassName="font-medium text-slate-900" subClassName="text-xs text-slate-500" />{/* feature 68: the variant under the name */}
                      {m.isDiscontinued && <span className="text-[10px] text-red-500 font-semibold">DISCONTINUED</span>}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 text-xs">{[m.pType, m.category].filter(Boolean).join(' / ') || '—'}</td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${machineTypeBadge(m.machineType || 'Standard')}`}>{m.machineType || 'Standard'}</span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${designStatusBadge(m.designStatus)}`}>{m.designStatus}</span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${releaseStatusBadge(m.releaseStatus)}`}>{m.releaseStatus}</span>
                    </td>
                    {/* Feature 43 (2 Dec 2026): read-only here; the Company Admin sets it on Pricing Value. */}
                    <td className="px-5 py-3.5 text-xs whitespace-nowrap" title="Set by the Company Admin on Pricing Value">
                      <WarrantyCell w={m.warranty} />
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-xs">{m.updatedAt}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1">
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-slate-500 hover:text-blue-600" onClick={() => { setSelected(m); setViewOpen(true); }}><Eye className="h-3.5 w-3.5" /></Button>
                        {canEdit && (
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-slate-500 hover:text-purple-600" onClick={() => openEdit(m)}><Edit2 className="h-3.5 w-3.5" /></Button>
                        )}
                        {canEdit && (!m.isDiscontinued ? (
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-slate-500 hover:text-red-600" onClick={() => setConfirmDiscontinue(m)}><Ban className="h-3.5 w-3.5" /></Button>
                        ) : (
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-slate-500 hover:text-emerald-600" onClick={() => reactivateMachine(m._id)}><RefreshCw className="h-3.5 w-3.5" /></Button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pagination.pages > 1 && (
            <div className="flex items-center justify-center gap-2 py-4">
              <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={pagination.page <= 1}>Previous</Button>
              <span className="text-sm text-muted-foreground">Page {pagination.page} of {pagination.pages} ({pagination.total} machines)</span>
              <Button variant="outline" size="sm" onClick={() => setPage(p => p + 1)} disabled={pagination.page >= pagination.pages}>Next</Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Machine Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="text-xl">Add New</DialogTitle></DialogHeader>

          <div className="space-y-5 py-2">
            <div className="p-4 bg-slate-50 rounded-lg border border-slate-100 space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {renderDropdownWithAdd('Industry', 'P-Type', 'pType', masterOptions.PType, form, setForm, {
                  resetKeys: ['category', 'pSourceType', 'name', 'variant'], showAddButton: false
                })}
                {renderDropdownWithAdd('Sub Category', 'Category', 'category', categoryOptionsFor(form.pType, masterOptions), form, setForm, {
                  disabled: !form.pType, disabledHint: 'Select Industry first', resetKeys: ['pSourceType', 'name', 'variant'], showAddButton: false
                })}
                {renderDropdownWithAdd('Product Name', 'ProductName', 'name', productNameOptionsFor(form.pType, form.category, masterOptions), form, setForm, {
                  disabled: !form.category, disabledHint: 'Select Sub Category first', resetKeys: ['variant'], showAddButton: false
                })}
                {renderDropdownWithAdd('Product Variant', 'ProductVariant', 'variant', productVariantOptionsFor(form.pType, form.category, form.name, masterOptions), form, setForm, {
                  disabled: !form.name, disabledHint: 'Select Product Name first', required: false, showAddButton: false
                })}
                {renderDropdownWithAdd('Product Source Type', 'P-SourceType', 'pSourceType', pSourceOptionsFor(form.pType, form.category, masterOptions), form, setForm, {
                  disabled: !form.category, disabledHint: 'Select Sub Category first', showAddButton: false
                })}
              </div>
              <p className="text-xs text-slate-400">
                Don't see the Category / Sub Category / Product Name / Variant / Product Source Type you need? Add it via <strong>Manage Custom Fields</strong> above.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">Product Code *</label>
                <div className="flex gap-2">
                  <Input className="bg-white flex-1" placeholder="e.g. CM-009" value={form.code} onChange={e => setForm(f => ({ ...f, code: e.target.value }))} />
                  <Button type="button" variant="outline" size="sm" onClick={() => suggestProductCode(form, setForm)} title="Suggest a free code from Name + Metallurgy + Variant">Generate</Button>
                </div>
                {codeNote && <p className={`text-xs mt-1 ${/already exists/.test(codeNote) ? "text-red-600 font-medium" : "text-amber-700"}`}>{codeNote}</p>}
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">Production</label>
                <Input className="bg-white" placeholder="e.g. 200 Kg/hr" value={form.productionRate} onChange={e => setForm(f => ({ ...f, productionRate: e.target.value }))} />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">Product Size</label>
                <Input className="bg-white" placeholder="e.g. 500x300x200mm" value={form.size} onChange={e => setForm(f => ({ ...f, size: e.target.value }))} />
              </div>
              {renderDeletableDropdown('Metallurgy', 'Metrology', 'metrology', masterOptions.Metrology, form, setForm, { required: false })}
              {renderDeletableDropdown('Material Grade', 'MaterialGrade', 'materialGrade', masterOptions.MaterialGrade, form, setForm, { required: false })}
            </div>

            <RadioGroup
              value={form.purchase ? 'purchase' : form.internalManufacturing ? 'internalManufacturing' : ''}
              onValueChange={(v) => setForm(f => ({ ...f, purchase: v === 'purchase', internalManufacturing: v === 'internalManufacturing' }))}
              className="flex items-center gap-4 p-3 bg-slate-50 border border-slate-100 rounded-md"
            >
              <span className="text-xs font-semibold text-slate-600">Sourcing <span className="text-red-500">*</span></span>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="purchase" id="add-purchase" />
                <Label htmlFor="add-purchase" className="text-sm font-medium text-slate-700">Purchasable (Vendor)</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="internalManufacturing" id="add-mfg" />
                <Label htmlFor="add-mfg" className="text-sm font-medium text-slate-700">Internal Manufacturing</Label>
              </div>
            </RadioGroup>

            {/* Only once Purchasable is actually chosen — not while the
                sourcing choice is still unmade. */}
            {form.purchase && (
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-100 space-y-4">
                <p className="text-xs font-semibold text-slate-700">Product Weight</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-600 mb-1 block">Product Weight</label>
                    <Input type="number" min="0" className="bg-white" placeholder="0" value={form.unitWeightValue} onChange={e => setForm(f => ({ ...f, unitWeightValue: e.target.value }))} />
                  </div>
                  {renderMassUnitPick('Product Weight Unit', 'unitWeightUnit', form, setForm)}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">Model Number</label>
                <Input className="bg-white" placeholder="e.g. 8100" value={form.modelNumber} onChange={e => setForm(f => ({ ...f, modelNumber: e.target.value }))} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">Brand</label>
                <Input className="bg-white" placeholder="Enter brand" value={form.brand} onChange={e => setForm(f => ({ ...f, brand: e.target.value }))} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">HSN Code</label>
                <Input className="bg-white" placeholder="e.g. 8437" value={form.hsn} onChange={e => setForm(f => ({ ...f, hsn: e.target.value }))} />
              </div>
            </div>

            {renderPowerBuilder(form, setForm)}

            {renderSpecBuilder(form, setForm)}

            {renderTagListInput('Applications', 'applications', applicationInput, setApplicationInput, form, setForm, 'e.g. Red Chilli, Coriander — separate with commas, press Enter to add')}

            {renderTagListInput('Accessories', 'accessories', accessoryInput, setAccessoryInput, form, setForm, 'e.g. Cloth, Key, 2 Nut — separate with commas, press Enter to add')}

            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1 block">Description</label>
              <textarea className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none bg-white" rows={2} placeholder="Brief description..." value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>

            {renderStatusDropdown(form, setForm)}

            {renderCustomFieldsBlock(form, setForm)}

            {renderForwardCheckbox(form, setForm, 'add')}

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-700 leading-relaxed">
              New machine will be created with <strong>Draft</strong> design status and <strong>Not Released</strong>. It must go through design approval and prototype testing before production release.
            </div>
          </div>

          {saveError && addOpen && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-md px-3 py-2" role="alert">{saveError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button onClick={handleAdd} disabled={saving || !form.code || !form.name || !form.category || !form.pType || !form.pSourceType || !(form.purchase || form.internalManufacturing)} className="bg-gradient-to-r from-blue-600 to-purple-600 text-white">{saving ? 'Saving…' : 'Create Machine'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="text-xl">Edit Machine — {selected?.code}</DialogTitle></DialogHeader>

          <div className="space-y-5 py-2">
            <div className="p-4 bg-slate-50 rounded-lg border border-slate-100 space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {renderDropdownWithAdd('Industry', 'P-Type', 'pType', masterOptions.PType, editForm, setEditForm, {
                  resetKeys: ['category', 'pSourceType', 'name', 'variant'], showAddButton: false
                })}
                {renderDropdownWithAdd('Sub Category', 'Category', 'category', categoryOptionsFor(editForm.pType, masterOptions), editForm, setEditForm, {
                  disabled: !editForm.pType, disabledHint: 'Select Industry first', resetKeys: ['pSourceType', 'name', 'variant'], showAddButton: false
                })}
                {renderDropdownWithAdd('Product Name', 'ProductName', 'name', productNameOptionsFor(editForm.pType, editForm.category, masterOptions), editForm, setEditForm, {
                  disabled: !editForm.category, disabledHint: 'Select Sub Category first', resetKeys: ['variant'], showAddButton: false
                })}
                {renderDropdownWithAdd('Product Variant', 'ProductVariant', 'variant', productVariantOptionsFor(editForm.pType, editForm.category, editForm.name, masterOptions), editForm, setEditForm, {
                  disabled: !editForm.name, disabledHint: 'Select Product Name first', required: false, showAddButton: false
                })}
                {renderDropdownWithAdd('Product Source Type', 'P-SourceType', 'pSourceType', pSourceOptionsFor(editForm.pType, editForm.category, masterOptions), editForm, setEditForm, {
                  disabled: !editForm.category, disabledHint: 'Select Sub Category first', showAddButton: false
                })}
              </div>
              <p className="text-xs text-slate-400">
                Don't see the Category / Sub Category / Product Name / Variant / Product Source Type you need? Add it via <strong>Manage Custom Fields</strong> above.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">Product Code *</label>
                <div className="flex gap-2">
                  <Input className="bg-white flex-1" value={editForm.code} onChange={e => setEditForm(f => ({ ...f, code: e.target.value }))} />
                  <Button type="button" variant="outline" size="sm" onClick={() => suggestProductCode(editForm, setEditForm, selected?._id)} title="Suggest a free code from Name + Metallurgy + Variant">Generate</Button>
                </div>
                {codeNote && <p className={`text-xs mt-1 ${/already exists/.test(codeNote) ? "text-red-600 font-medium" : "text-amber-700"}`}>{codeNote}</p>}
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">Production</label>
                <Input className="bg-white" placeholder="e.g. 200 Kg/hr" value={editForm.productionRate} onChange={e => setEditForm(f => ({ ...f, productionRate: e.target.value }))} />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">Product Size</label>
                <Input className="bg-white" placeholder="e.g. 500x300x200mm" value={editForm.size} onChange={e => setEditForm(f => ({ ...f, size: e.target.value }))} />
              </div>
              {renderDeletableDropdown('Metallurgy', 'Metrology', 'metrology', masterOptions.Metrology, editForm, setEditForm, { required: false })}
              {renderDeletableDropdown('Material Grade', 'MaterialGrade', 'materialGrade', masterOptions.MaterialGrade, editForm, setEditForm, { required: false })}
            </div>

            <RadioGroup
              value={editForm.purchase ? 'purchase' : editForm.internalManufacturing ? 'internalManufacturing' : ''}
              onValueChange={(v) => setEditForm(f => ({ ...f, purchase: v === 'purchase', internalManufacturing: v === 'internalManufacturing' }))}
              className="flex items-center gap-4 p-3 bg-slate-50 border border-slate-100 rounded-md"
            >
              <span className="text-xs font-semibold text-slate-600">Sourcing <span className="text-red-500">*</span></span>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="purchase" id="edit-purchase" />
                <Label htmlFor="edit-purchase" className="text-sm font-medium text-slate-700">Purchasable (Vendor)</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="internalManufacturing" id="edit-mfg" />
                <Label htmlFor="edit-mfg" className="text-sm font-medium text-slate-700">Internal Manufacturing</Label>
              </div>
            </RadioGroup>

            {!editForm.internalManufacturing && (
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-100 space-y-4">
                <p className="text-xs font-semibold text-slate-700">Product Weight</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-600 mb-1 block">Product Weight</label>
                    <Input type="number" min="0" className="bg-white" placeholder="0" value={editForm.unitWeightValue} onChange={e => setEditForm(f => ({ ...f, unitWeightValue: e.target.value }))} />
                  </div>
                  {renderMassUnitPick('Product Weight Unit', 'unitWeightUnit', editForm, setEditForm)}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">Model Number</label>
                <Input className="bg-white" placeholder="e.g. 8100" value={editForm.modelNumber} onChange={e => setEditForm(f => ({ ...f, modelNumber: e.target.value }))} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">Brand</label>
                <Input className="bg-white" value={editForm.brand} onChange={e => setEditForm(f => ({ ...f, brand: e.target.value }))} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 mb-1 block">HSN Code</label>
                <Input className="bg-white" placeholder="e.g. 8437" value={editForm.hsn} onChange={e => setEditForm(f => ({ ...f, hsn: e.target.value }))} />
              </div>
            </div>

            {renderPowerBuilder(editForm, setEditForm)}

            {renderSpecBuilder(editForm, setEditForm)}

            {renderTagListInput('Applications', 'applications', applicationInput, setApplicationInput, editForm, setEditForm, 'e.g. Red Chilli, Coriander — separate with commas, press Enter to add')}

            {renderTagListInput('Accessories', 'accessories', accessoryInput, setAccessoryInput, editForm, setEditForm, 'e.g. Cloth, Key, 2 Nut — separate with commas, press Enter to add')}

            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1 block">Description</label>
              <textarea className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none bg-white" rows={2} value={editForm.description} onChange={e => setEditForm(f => ({ ...f, description: e.target.value }))} />
            </div>

            {renderStatusDropdown(editForm, setEditForm)}

            {renderCustomFieldsBlock(editForm, setEditForm)}

            {renderForwardCheckbox(editForm, setEditForm, 'edit')}
          </div>

          {saveError && editOpen && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-md px-3 py-2" role="alert">{saveError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button onClick={handleEdit} disabled={saving || !editForm.code || !editForm.name || !editForm.category || !editForm.pType || !editForm.pSourceType || !(editForm.purchase || editForm.internalManufacturing)} className="bg-gradient-to-r from-blue-600 to-purple-600 text-white">{saving ? 'Saving…' : 'Save Changes'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Dialog */}
      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="font-mono text-blue-600 text-base">{selected?.code}</span>
              <span>{selected?.name}</span>
            </DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {/* Statuses & Types */}
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Design Status</p>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${designStatusBadge(selected.designStatus)}`}>{selected.designStatus}</span>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Release Status</p>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${releaseStatusBadge(selected.releaseStatus)}`}>{selected.releaseStatus}</span>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Machine Type</p>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${machineTypeBadge(selected.machineType || 'Standard')}`}>{selected.machineType || 'Standard'}</span>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Product Status</p>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${selected.isDiscontinued ? 'bg-red-100 text-red-700 border-red-200' : 'bg-emerald-100 text-emerald-700 border-emerald-200'}`}>{selected.isDiscontinued ? 'Discontinue' : 'Continue'}</span>
                </div>

                {/* Dynamic Classifications */}
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Industry</p>
                  <p className="text-sm font-medium text-slate-800">{selected.pType || 'N/A'}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Sub Category</p>
                  <p className="text-sm font-medium text-slate-800">{selected.category}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Product Source Type</p>
                  <p className="text-sm font-medium text-slate-800">{selected.pSourceType || 'N/A'}</p>
                </div>

                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Product Variant</p>
                  <p className="text-sm font-medium text-slate-800">{selected.variant || 'N/A'}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Model Number</p>
                  <p className="text-sm font-medium text-slate-800">{selected.modelNumber || 'N/A'}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Production</p>
                  <p className="text-sm font-medium text-slate-800">{selected.productionRate || 'N/A'}</p>
                </div>

                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Metallurgy</p>
                  <p className="text-sm font-medium text-slate-800">{selected.metrology || 'N/A'}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Material Grade</p>
                  <p className="text-sm font-medium text-slate-800">{selected.materialGrade || 'N/A'}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Product Size</p>
                  <p className="text-sm font-medium text-slate-800">{selected.size || 'N/A'}</p>
                </div>

                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Product Weight</p>
                  <p className="text-sm font-medium text-slate-800">
                    {selected.unitWeightValue !== null && selected.unitWeightValue !== undefined
                      ? `${selected.unitWeightValue} ${selected.unitWeightUnit || ''}`.trim()
                      : 'N/A'}
                  </p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Input Unit (Purchase)</p>
                  <p className="text-sm font-medium text-slate-800">{selected.inputUnit || 'N/A'}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Output Unit</p>
                  <p className="text-sm font-medium text-slate-800">{selected.outputUnit || 'N/A'}</p>
                </div>

                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Design &amp; Prototype</p>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${selected.forwardToNextPhase ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                    {selected.forwardToNextPhase ? 'Forwarded' : 'Not Forwarded'}
                  </span>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Product Status</p>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${selected.isDiscontinued ? 'bg-red-100 text-red-700 border-red-200' : 'bg-emerald-100 text-emerald-700 border-emerald-200'}`}>
                    {selected.isDiscontinued ? 'Discontinue' : 'Continue'}
                  </span>
                </div>

                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Source</p>
                  <p className="text-sm font-medium text-slate-800">{selected.purchase ? 'Purchase' : selected.internalManufacturing ? 'Internal Manufacturing' : 'N/A'}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Available Stock</p>
                  <p className="text-sm font-medium text-slate-800">{selected.qty ?? 0} {selected.outputUnit || ''}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Sale Price</p>
                  <p className="text-sm font-medium text-slate-800">₹{Number(selected.salePrice || 0).toLocaleString()}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">MRP</p>
                  <p className="text-sm font-medium text-slate-800">₹{Number(selected.mrp || 0).toLocaleString()}</p>
                </div>
                {provisionalNote(selected) && (
                  <div className="col-span-full rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">{provisionalNote(selected)}</div>
                )}
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Std / Purchase Cost</p>
                  <p className="text-sm font-medium text-slate-800">₹{Number(selected.stdCost || 0).toLocaleString()} / ₹{Number(selected.purchaseCost || 0).toLocaleString()}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">GST / Min Stock</p>
                  <p className="text-sm font-medium text-slate-800">{selected.gst ?? 0}% / {selected.minStock ?? 0}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">HSN Code</p>
                  <p className="text-sm font-medium text-slate-800">{selected.hsn || '-'}</p>
                </div>

                {/* Specifications & Dates */}
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Brand</p>
                  <p className="text-sm font-medium text-slate-800">{selected.brand || 'N/A'}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Created</p>
                  <p className="text-sm font-medium text-slate-800">{selected.createdAt ? new Date(selected.createdAt).toLocaleDateString() : 'N/A'}</p>
                </div>
              </div>

              {(() => {
                // Machines saved before multiple power requirements existed
                // only have the 4 legacy scalar fields — fall back to those
                // as a single-row list so an old machine's detail view still
                // shows its power spec.
                const powerRows = Array.isArray(selected.powerRequirements) && selected.powerRequirements.length > 0
                  ? selected.powerRequirements
                  : (selected.powerSource || selected.powerRequiredHP != null || selected.powerRequiredKWH != null || selected.powerRequiredRPM != null)
                    ? [{ powerSource: selected.powerSource, hp: selected.powerRequiredHP, kwh: selected.powerRequiredKWH, rpm: selected.powerRequiredRPM }]
                    : [];
                if (powerRows.length === 0) return null;
                return (
                  <div className="bg-slate-50 rounded-lg p-3">
                    <p className="text-xs text-slate-500 mb-2 font-semibold">Power Requirements</p>
                    <div className="space-y-1">
                      {powerRows.map((pr, i) => (
                        <p key={i} className="text-sm font-medium text-slate-800">
                          {[pr.powerSource, pr.phase || null, pr.hp != null && pr.hp !== '' ? `${pr.hp} HP` : null, pr.kwh != null && pr.kwh !== '' ? `${pr.kwh} KW` : null, pr.rpm != null && pr.rpm !== '' ? `${pr.rpm} RPM` : null].filter(Boolean).join(' / ') || 'N/A'}
                        </p>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {Array.isArray(selected.applications) && selected.applications.length > 0 && (
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-2 font-semibold">Applications</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.applications.map(a => (
                      <span key={a} className="inline-flex items-center bg-white border border-slate-200 text-slate-700 text-xs font-medium px-2 py-1 rounded-full">{a}</span>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(selected.accessories) && selected.accessories.length > 0 && (
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-2 font-semibold">Accessories</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.accessories.map(a => (
                      <span key={a} className="inline-flex items-center bg-white border border-slate-200 text-slate-700 text-xs font-medium px-2 py-1 rounded-full">{a}</span>
                    ))}
                  </div>
                </div>
              )}

              {selected.description && (
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-1">Description</p>
                  <p className="text-sm text-slate-700">{selected.description}</p>
                </div>
              )}

              {Array.isArray(selected.specifications) && selected.specifications.filter(s => s.key).length > 0 && (
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-2 font-semibold">Specification</p>
                  <div className="divide-y divide-slate-100">
                    {selected.specifications.filter(s => s.key).map((spec, i) => (
                      <div key={i} className="flex items-center justify-between py-1.5">
                        <span className="text-xs font-semibold text-slate-500 w-2/5">{spec.key}</span>
                        <span className="text-sm text-slate-800 font-medium">{spec.value || '—'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(selected.customFields) && selected.customFields.length > 0 && (
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-500 mb-2 font-semibold">Custom Fields</p>
                  <div className="space-y-3">
                    {Object.entries(groupedCustomFields(selected.customFields)).map(([groupLabel, fields]) => (
                      <div key={groupLabel}>
                        <p className="text-xs font-bold text-slate-600 mb-1">{groupLabel}</p>
                        <div className="divide-y divide-slate-100">
                          {fields.map((cf, i) => (
                            <div key={i} className="flex items-center justify-between py-1.5">
                              <span className="text-xs font-semibold text-slate-500 w-2/5">{cf.fieldName}</span>
                              <span className="text-sm text-slate-800 font-medium">{cf.value || '—'}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {selected.rejectionNote && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                  <p className="text-xs text-red-500 font-semibold mb-1">Rejection Note</p>
                  <p className="text-sm text-red-800">{selected.rejectionNote}</p>
                </div>
              )}
              {selected.isDiscontinued && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700 font-semibold">This machine has been discontinued and marked inactive in ERP.</div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Discontinue Dialog */}
      <Dialog open={!!confirmDiscontinue} onOpenChange={() => setConfirmDiscontinue(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle className="text-red-600">Discontinue Machine</DialogTitle></DialogHeader>
          <p className="text-sm text-slate-600 py-2">
            Are you sure you want to discontinue <strong>{confirmDiscontinue?.name}</strong>? The machine will be marked <strong>Inactive</strong> in ERP and unavailable for new production orders.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDiscontinue(null)}>Cancel</Button>
            <Button className="bg-red-600 hover:bg-red-700 text-white" onClick={() => { discontinueMachine(confirmDiscontinue._id); setConfirmDiscontinue(null); }}>Discontinue</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add New Master Option Dialog (With Smart Suggestions via Datalist) */}
      <Dialog open={newOptionModal.open} onOpenChange={(open) => !open && setNewOptionModal({ open: false, field: '', value: '', parentValue: '' })}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Add New {label(newOptionModal.field)}</DialogTitle></DialogHeader>
          <div className="py-4">
            {newOptionModal.parentValue && (
              <p className="text-xs text-slate-500 mb-3">Linked under: <span className="font-semibold text-slate-700">{newOptionModal.parentValue}</span></p>
            )}
            <label className="text-xs font-semibold text-slate-600 mb-1 block">Value to Save *</label>

            {/* Input linked to the datalist below */}
            <input
              type="text"
              list="modal-suggestions"
              autoFocus
              className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              placeholder={`Type to search or add new...`}
              value={newOptionModal.value}
              onChange={e => setNewOptionModal(prev => ({ ...prev, value: e.target.value }))}
              onKeyDown={e => e.key === 'Enter' && handleAddOption()}
            />

            {/* The Smart Suggestions Dropdown */}
            <datalist id="modal-suggestions">
              {DEFAULT_OPTIONS[newOptionModal.field]?.map(opt => (
                <option key={opt} value={opt} />
              ))}
            </datalist>

            <p className="text-xs text-slate-500 mt-2">
              Pick a suggested requirement or type a custom one to save it to the master list.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewOptionModal({ open: false, field: '', value: '', parentValue: '' })}>Cancel</Button>
            <Button onClick={handleAddOption} disabled={!newOptionModal.value} className="bg-blue-600 hover:bg-blue-700 text-white">Save Option</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename Master Option Dialog */}
      <Dialog open={editOptionModal.open} onOpenChange={(open) => !open && setEditOptionModal({ open: false, option: null, value: '' })}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Rename {editOptionModal.option ? label(editOptionModal.option.field) : ''}</DialogTitle></DialogHeader>
          <div className="py-4">
            <label className="text-xs font-semibold text-slate-600 mb-1 block">Value *</label>
            <input
              type="text"
              autoFocus
              className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              value={editOptionModal.value}
              onChange={e => setEditOptionModal(prev => ({ ...prev, value: e.target.value }))}
              onKeyDown={e => e.key === 'Enter' && handleRenameOption()}
            />
            <p className="text-xs text-slate-500 mt-2">
              Renaming updates every existing product, BOM material snapshot and custom field template that currently uses this value.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOptionModal({ open: false, option: null, value: '' })}>Cancel</Button>
            <Button onClick={handleRenameOption} disabled={!editOptionModal.value.trim()} className="bg-blue-600 hover:bg-blue-700 text-white">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Master Option Confirm */}
      <Dialog open={!!deleteOptionConfirm} onOpenChange={(open) => !open && setDeleteOptionConfirm(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle className="text-red-600">Delete {deleteOptionConfirm ? label(deleteOptionConfirm.field) : ''}</DialogTitle></DialogHeader>
          <p className="text-sm text-slate-600 py-2">
            Remove <strong>{deleteOptionConfirm?.value}</strong> from the list? This is blocked if any product or linked sub-classification still uses it.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOptionConfirm(null)}>Cancel</Button>
            <Button className="bg-red-600 hover:bg-red-700 text-white" onClick={handleDeleteOption}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manage Custom Fields (Template Editor) Dialog */}
      <Dialog open={templateManagerOpen} onOpenChange={(open) => { setTemplateManagerOpen(open); if (!open) setTemplateForm(emptyTemplateForm); }}>
        <DialogContent className="max-w-6xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Manage Classifications &amp; Custom Fields</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-xs text-slate-500">
              This is the only place Industry, Sub Category, Product Name, Variant and Product Source Type values are created (Sales picks a lead's industry from the same Industry list). Click an Industry to
              select it, which unlocks its Sub Categories; click a Sub Category to unlock its Product Names and Product Source Types; click a Product
              Name to unlock its Variants. Use the input under each column to add a new value scoped to whatever is selected in the column(s) it
              depends on. Once a full Industry / Sub Category / Product Source Type combination is selected below, you can also define extra fields
              that appear when creating a product with that exact combination.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {renderHierarchyColumn({
                fieldLabel: 'Industry', field: 'P-Type', fieldKey: 'pType',
                options: masterOptions.PType || [], disabled: false, parentValue: null
              })}
              {renderHierarchyColumn({
                fieldLabel: 'Sub Category', field: 'Category', fieldKey: 'category',
                options: categoryOptionsFor(templateForm.pType, masterOptions),
                disabled: !templateForm.pType, disabledHint: 'Select an Industry first', parentValue: templateForm.pType
              })}
              {renderHierarchyColumn({
                fieldLabel: 'Product Name', field: 'ProductName', fieldKey: 'productName',
                options: productNameOptionsFor(templateForm.pType, templateForm.category, masterOptions),
                disabled: !templateForm.category, disabledHint: 'Select a Sub Category first', parentValue: templateForm.category
              })}
              {renderHierarchyColumn({
                fieldLabel: 'Variant', field: 'ProductVariant', fieldKey: 'productVariant',
                options: productVariantOptionsFor(templateForm.pType, templateForm.category, templateForm.productName, masterOptions),
                disabled: !templateForm.productName, disabledHint: 'Select a Product Name first', parentValue: templateForm.productName
              })}
              {renderHierarchyColumn({
                fieldLabel: 'Product Source Type', field: 'P-SourceType', fieldKey: 'pSourceType',
                options: pSourceOptionsFor(templateForm.pType, templateForm.category, masterOptions),
                disabled: !templateForm.category, disabledHint: 'Select a Sub Category first', parentValue: templateForm.category
              })}
            </div>

            {(templateForm.pType || templateForm.category || templateForm.productName || templateForm.productVariant || templateForm.pSourceType) && (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                Selected: <strong>{templateForm.pType || '—'}</strong> / <strong>{templateForm.category || '—'}</strong> / <strong>{templateForm.productName || '—'}</strong> / <strong>{templateForm.productVariant || '—'}</strong> / <strong>{templateForm.pSourceType || '—'}</strong>
              </p>
            )}

            {templateForm.pType && templateForm.category && templateForm.pSourceType ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-600">Field Groups</label>
                  <button
                    type="button"
                    onClick={addTemplateGroup}
                    className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-semibold px-2 py-1 rounded-md hover:bg-blue-50 transition-colors"
                  >
                    <Plus className="h-3 w-3" /> Add Group
                  </button>
                </div>

                {templateForm.groups.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2 text-center border border-dashed border-slate-200 rounded-lg">
                    No groups yet — click "Add Group" to start.
                  </p>
                ) : (
                  templateForm.groups.map((g, gIdx) => (
                    <div key={gIdx} className="bg-slate-50 rounded-lg border border-slate-100 p-3 space-y-2">
                      <div className="flex items-center gap-2">
                        <Input
                          className="bg-white flex-1"
                          placeholder="Parent label (e.g. Motor Specifications)"
                          value={g.label}
                          onChange={e => updateTemplateGroupLabel(gIdx, e.target.value)}
                        />
                        <button type="button" onClick={() => removeTemplateGroup(gIdx)} className="text-slate-400 hover:text-red-500 transition-colors p-1 rounded">
                          <XCircle className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="space-y-1.5 pl-2">
                        {g.fields.map((fld, fIdx) => (
                          <div key={fIdx} className="flex items-center gap-2">
                            <Input
                              className="bg-white flex-1"
                              placeholder="Sub-field name (e.g. Voltage)"
                              value={fld.name}
                              onChange={e => updateTemplateFieldName(gIdx, fIdx, e.target.value)}
                            />
                            <button type="button" onClick={() => removeTemplateField(gIdx, fIdx)} className="text-slate-400 hover:text-red-500 transition-colors p-1 rounded">
                              <XCircle className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => addTemplateField(gIdx)}
                          className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-semibold px-2 py-1 rounded-md hover:bg-blue-50 transition-colors"
                        >
                          <Plus className="h-3 w-3" /> Add Field
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic text-center py-4">Select Category, Sub Category and Product Source Type to manage fields for that combination.</p>
            )}
          </div>
          <DialogFooter className="flex items-center justify-between sm:justify-between">
            <div>
              {templateExists && (
                <Button variant="outline" className="text-red-600 border-red-200 hover:bg-red-50" onClick={handleDeleteTemplate}>Delete Template</Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setTemplateManagerOpen(false)}>Cancel</Button>
              <Button onClick={handleSaveTemplate} disabled={!templateForm.pType || !templateForm.category || !templateForm.pSourceType} className="bg-gradient-to-r from-blue-600 to-purple-600 text-white">Save Template</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
