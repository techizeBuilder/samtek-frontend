import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Loader2, Package, Plus, Layers, Trash2,
  Image as ImageIcon
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { UNIT_TYPES, getUnitTypeForUnit, getUnitsForType } from '@/utils/unitTypes';
import { apiRequest } from '@/lib/queryClient';
import { config } from '@/config/environment';
import { dimensionSignature } from '@/lib/fabricationDims';
import FabricationItemPicker from './FabricationItemPicker';
import { AMOUNT_UNIT_TYPES } from './UnitAmountField';

// Serial number work step 2 (2026-10-31): items counted in pieces must say how
// they're used in production — the same unit list as the server's
// purchasedUnitService.isCountableUnit.
const isPiecesUnit = (u) => /^(pieces?|pcs?\.?|pc\.?|nos?\.?|numbers?|units?|sets?|each|ea)$/i.test(String(u || '').trim());
const PRODUCTION_USE_OPTIONS = [
  { value: 'BuiltIn', label: 'Built into the product', help: 'It ends up inside what we deliver — the customer receives it. E.g. a motor, bearing, controller, switch. Its serial number is followed from Store\'s issue → the part / machine it\'s fitted in → the customer\'s order, so a warranty claim can be traced either way.' },
  { value: 'UsedToMake', label: 'Used to make the product', help: 'We use it while building, but it doesn\'t leave with the product. E.g. a grinding wheel, cutter, welding torch tip, jig. Its serial number is followed only to the production order that used it.' },
];

const DIMENSION_UNITS = ['Inch', 'MM', 'Feet', 'Meter'];
const DIMENSION_FIELDS = [
  ['length', 'Length'], ['height', 'Height'], ['width', 'Width'],
  ['diaOD', 'Dia (OD)'], ['diaID', 'Dia (ID)'], ['thickness', 'Thickness'],
];
// The one Item Process Type value with special behavior — opens the
// Fabrication Master picker and switches field 15 (Size/Dimension) to show
// the picked item's dimension variants instead of the fixed 6-field grid.
const FABRICATION_PROCESS_TYPE = 'Fabrication Item';

export default function SimpleInventoryForm({
  isOpen, onClose, item = null, categories = [], unitTypes = [], onSubmit, isLoading = false, onOpenCategoryManagement, onOpenUnitTypeManagement
}) {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [imagePreview, setImagePreview] = useState(null);
  const [imageUploading, setImageUploading] = useState(false);
  // Tracks a freshly-uploaded (this session) image URL that isn't attached to a
  // saved item yet — if the user replaces it or cancels the dialog, we discard it from disk
  // so it doesn't sit as an orphaned file. Cleared (without discarding) once the item saves.
  const [pendingImageUpload, setPendingImageUpload] = useState(null);

  const emptyForm = {
    name: '', code: '', description: '',
    // Record Type — not shown in this form (Product/Motor Master set it
    // themselves elsewhere); defaults silently to 'Material', the common case
    // for plain Inventory items created here.
    itemType: '', jobWorkType: '', type: 'Material',
    // Item Process Type + Fabrication Master link — see FABRICATION_PROCESS_TYPE above.
    itemProcessType: '', fabricationRef: null, dimensionVariants: [],
    importance: 'Normal', unitType: '', unit: '', isDiscontinued: false,
    qty: 0, minStock: 0, materialFlow: '', reorderQty: 0, batch: '', leadTime: 0,
    stdCost: 0, purchaseCost: 0, salePrice: 0, mrp: 0, gst: 0, hsn: '',
    // Auto-pricing bookkeeping (see itemPricingService.js) — 'Manual' until a
    // real BOM build or purchase invoice resolves a cost for this item
    costSource: 'Manual', costResolvedAt: null, costResolutionIssue: null,
    internalManufacturing: false, purchase: true, purchaseUnitType: '', purchaseUnit: '',
    receiveUnitType: '', receiveUnit: '', internalNotes: '', image: '',
    // Optional Product Master attributes — auto-filled when Item Code matches, editable after
    brand: '', metrology: '', materialGrade: '', isSheetMetal: false, modelNumber: '', size: '', unitWeightValue: '', unitWeightUnitType: '', unitWeightUnit: '',
    specifications: [], applications: [],
    // Inventory's own new classification fields — see InventoryMasterOption.js
    itemCategories: [], sourceType: '', itemSourceType: '',
    dimensions: {
      length: { value: '', unit: '' }, height: { value: '', unit: '' }, width: { value: '', unit: '' },
      diaOD: { value: '', unit: '' }, diaID: { value: '', unit: '' }, thickness: { value: '', unit: '' },
    },
    warranty: { period: 12, type: 'Comprehensive', terms: '' },
    productionUse: '',
  };

  const [formData, setFormData] = useState(emptyForm);
  // Not for a Machine / Child Part / Sub Child Part (the server skips those too).
  const showProductionUse = isPiecesUnit(formData.unit) && !item?.productKind;

  const availableUnits = React.useMemo(() => {
    if (!formData.unitType) return [];
    const selectedUnitType = unitTypes.find(ut => ut.name === formData.unitType);
    const units = selectedUnitType?.units || [];
    return formData.unit && !units.includes(formData.unit) ? [formData.unit, ...units] : units;
  }, [formData.unitType, formData.unit, unitTypes]);

  const availablePurchaseUnits = React.useMemo(() => {
    if (!formData.purchaseUnitType) return [];
    const selectedUnitType = unitTypes.find(ut => ut.name === formData.purchaseUnitType);
    const units = selectedUnitType?.units || [];
    return formData.purchaseUnit && !units.includes(formData.purchaseUnit) ? [formData.purchaseUnit, ...units] : units;
  }, [formData.purchaseUnitType, formData.purchaseUnit, unitTypes]);

  const availableReceiveUnits = React.useMemo(() => {
    if (!formData.receiveUnitType) return [];
    const selectedUnitType = unitTypes.find(ut => ut.name === formData.receiveUnitType);
    const units = selectedUnitType?.units || [];
    return formData.receiveUnit && !units.includes(formData.receiveUnit) ? [formData.receiveUnit, ...units] : units;
  }, [formData.receiveUnitType, formData.receiveUnit, unitTypes]);

  // ── Dynamic dropdown values ──────────────────────────────────────────────
  // ItemCategory/SourceType/ItemSourceType are Inventory's own
  // ("+"-addable) lists — see InventoryMasterOption.js. Metrology/Material
  // Grade reuse the SAME shared lists Product Master's dropdowns read from
  // (RDMasterOption, unscoped) since these are universal specs, not
  // per-module ones — kept in sync rather than duplicated.
  const qc = useQueryClient();
  const { data: invOptionsResponse } = useQuery({
    queryKey: ['inventory-master-options'],
    queryFn: () => apiRequest('GET', '/api/inventory/master-options'),
  });
  const invMasterOptions = invOptionsResponse?.data || {};
  const { data: rdOptionsResponse } = useQuery({
    queryKey: ['rd-master-options'],
    queryFn: () => apiRequest('GET', '/api/rd/master-options'),
  });
  const rdMasterOptions = rdOptionsResponse?.data || {};

  const [newOptionModal, setNewOptionModal] = useState({ open: false, scope: '', field: '', value: '' });

  const addInvOptionMutation = useMutation({
    mutationFn: (data) => apiRequest('POST', '/api/inventory/master-options', data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['inventory-master-options'] }),
  });
  const addRdOptionMutation = useMutation({
    mutationFn: (data) => apiRequest('POST', '/api/rd/master-options', data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rd-master-options'] }),
  });
  const deleteInvOptionMutation = useMutation({
    mutationFn: (id) => apiRequest('DELETE', `/api/inventory/master-options/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['inventory-master-options'] }),
  });
  const deleteRdOptionMutation = useMutation({
    mutationFn: (id) => apiRequest('DELETE', `/api/rd/master-options/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rd-master-options'] }),
  });

  const INV_FIELD_KEY_MAP = { SourceType: 'sourceType', ItemSourceType: 'itemSourceType', ItemType: 'itemType', ItemProcessType: 'itemProcessType', JobWorkType: 'jobWorkType' };
  const RD_FIELD_KEY_MAP = { Metrology: 'metrology', MaterialGrade: 'materialGrade' };

  // Deletes a dynamic ("+"-addable) dropdown option. Server-side rejects the
  // delete (400) if any item still uses it, so this is safe to fire straight
  // from the dropdown without a separate confirmation screen.
  const deleteOption = async (scope, option, formKey) => {
    if (!window.confirm(`Delete "${option.value}"? This removes it from the list for everyone.`)) return;
    try {
      if (scope === 'inventory') await deleteInvOptionMutation.mutateAsync(option._id);
      else await deleteRdOptionMutation.mutateAsync(option._id);
      if (formKey === 'itemCategories') {
        if (formData.itemCategories.includes(option.value)) {
          handleInputChange('itemCategories', formData.itemCategories.filter(c => c !== option.value));
        }
      } else if (formKey && formData[formKey] === option.value) {
        handleInputChange(formKey, '');
      }
      toast({ title: 'Option Deleted', description: `"${option.value}" removed` });
    } catch (e) {
      toast({ title: 'Failed to delete option', description: e?.message || 'It may still be in use.', variant: 'destructive' });
    }
  };

  // Renders a dropdown option's label with a delete icon that doesn't trigger
  // selection — Radix Select fires its own select on the Item's onClick AND
  // onPointerUp, so both need stopPropagation on this nested control.
  const optionRow = (value, onDelete) => (
    <span className="flex items-center justify-between w-full gap-2">
      <span className="truncate">{value}</span>
      <span
        role="button"
        tabIndex={-1}
        title={`Delete "${value}"`}
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); onDelete(); }}
        className="flex-shrink-0 p-0.5 rounded text-slate-300 hover:text-red-600 hover:bg-red-50 transition-colors"
      >
        <Trash2 className="h-3 w-3" />
      </span>
    </span>
  );

  const handleAddOption = async () => {
    if (!newOptionModal.value.trim()) return;
    try {
      if (newOptionModal.scope === 'inventory') {
        await addInvOptionMutation.mutateAsync({ field: newOptionModal.field, value: newOptionModal.value.trim() });
        if (newOptionModal.field === 'ItemCategory') {
          handleInputChange('itemCategories', [...formData.itemCategories, newOptionModal.value.trim()]);
        } else {
          handleInputChange(INV_FIELD_KEY_MAP[newOptionModal.field], newOptionModal.value.trim());
        }
      } else {
        await addRdOptionMutation.mutateAsync({ field: newOptionModal.field, value: newOptionModal.value.trim() });
        handleInputChange(RD_FIELD_KEY_MAP[newOptionModal.field], newOptionModal.value.trim());
      }
      setNewOptionModal({ open: false, scope: '', field: '', value: '' });
      toast({ title: 'Option Added', description: 'New option added successfully' });
    } catch (e) {
      toast({ title: 'Failed to add option', description: e?.message || '', variant: 'destructive' });
    }
  };

  // Item Code suggestion: initials of Name words + digits from Name (e.g.
  // "Sheet 8x16" -> "S816"). Only fills the field — never overwrites what's
  // already typed, and R&D can always edit it before saving.
  // 2026-11-16: a word with a digit in it (a size like "8x16") is kept whole, so
  // "Sheet 8x16" -> "S8X16" (it was "S816", and "BOLT" / "BEARING" were both "B").
  // Then the server makes it free: if any item already has it, -2, -3 … is added
  // (GET /api/items/free-code). Codes are unique across the whole database.
  const [codeNote, setCodeNote] = useState('');
  const suggestItemCode = async () => {
    const words = (formData.name || '').trim().split(/\s+/).filter(Boolean);
    const base = words.map(w => (/\d/.test(w) ? w.replace(/[^A-Za-z0-9]/g, '').toUpperCase() : (/^[a-zA-Z]/.test(w) ? w[0].toUpperCase() : ''))).join('');
    if (!base) { setCodeNote('Type the Item Name first.'); return; }
    setCodeNote('');
    try {
      const r = await apiRequest('GET', `/api/items/free-code?base=${encodeURIComponent(base)}`);
      handleInputChange('code', r.code);
      if (r.taken) setCodeNote(`${base} is already used, so ${r.code} was suggested.`);
    } catch (e) {
      handleInputChange('code', base);
      setCodeNote('Could not check the existing codes. Make sure this one is not already used.');
    }
  };

  const [fabricationPickerOpen, setFabricationPickerOpen] = useState(false);

  // Item Process Type change — "Fabrication Item" opens the picker; any
  // other value (or clearing it) drops a previously-picked Fabrication link
  // so field 15 reverts to the normal fixed dimension grid.
  const handleItemProcessTypeChange = (value) => {
    handleInputChange('itemProcessType', value);
    if (value === FABRICATION_PROCESS_TYPE) {
      setFabricationPickerOpen(true);
    } else {
      setFormData(prev => ({ ...prev, fabricationRef: null, dimensionVariants: [] }));
    }
  };

  // Autofills Item Name/Code, the dimension variants (with weight, each
  // starting at subStock: 0 — real stock only arrives later via Purchase),
  // and Purchase/Used/Receive Unit from the selected Fabrication Master
  // catalog entry — same auto-fill-but-still-editable behavior as the
  // dimensions. Falls back to whatever was already in the form when the
  // catalog entry doesn't have a given unit set.
  const handleFabricationSelect = (fabItem) => {
    // Re-sync (formData.fabricationRef already equals fabItem._id — the
    // "Change" button only ever re-offers the SAME entry, see
    // FabricationItemPicker.jsx) must never lose real data on any existing
    // dimension row. This is a MERGE against the fresh catalog dimensions,
    // matched by content (dimensionSignature, same matching this app uses
    // everywhere else for dimension identity — never by array index, which
    // would silently misattribute stock the moment R&D reorders dimensions
    // in Fabrication Master), never a rebuild filtered through only what the
    // catalog currently has:
    //  - An existing row WITH a fresh match gets its catalog-derived fields
    //    (values/designation/density/weight) refreshed, but keeps its own
    //    subStock/materialFlow/minStock/reorderQty/isLeftover untouched.
    //  - An existing row with NO fresh match is kept exactly as-is, never
    //    dropped — covers two real cases: a leftover cut Store made
    //    themselves (isLeftover:true, which by definition never matches a
    //    catalog signature) and a catalog size R&D has since removed/
    //    renamed in Fabrication Master (its stock is still real and on the
    //    shelf even though the catalog entry describing it is gone).
    //  - Only a genuinely NEW catalog dimension (no existing row at all)
    //    starts fresh at subStock 0.
    const freshBySignature = new Map(
      (fabItem.dimensions || []).map(d => [dimensionSignature(d.values || {}), d])
    );
    const existingSignatures = new Set(formData.dimensionVariants.map(dv => dimensionSignature(dv.values)));
    const refreshedExisting = formData.dimensionVariants.map(dv => {
      const fresh = freshBySignature.get(dimensionSignature(dv.values));
      if (!fresh) return dv; // no catalog match — keep exactly as-is
      return {
        ...dv,
        category: fabItem.category,
        values: fresh.values || {},
        designation: fresh.designation || '',
        densityValue: fabItem.density?.value ?? null,
        densityUnit: fabItem.density?.unit || 'kg/m3',
        weightPerMeterKg: fresh.weightPerMeterKg ?? null,
        weightPerPieceKg: fresh.weightPerPieceKg ?? null,
      };
    });
    const newDimensionRows = (fabItem.dimensions || [])
      .filter(d => !existingSignatures.has(dimensionSignature(d.values || {})))
      .map(d => ({
        category: fabItem.category,
        values: d.values || {},
        designation: d.designation || '',
        densityValue: fabItem.density?.value ?? null,
        densityUnit: fabItem.density?.unit || 'kg/m3',
        weightPerMeterKg: d.weightPerMeterKg ?? null,
        weightPerPieceKg: d.weightPerPieceKg ?? null,
        subStock: 0,
        materialFlow: '',
        minStock: 0,
        reorderQty: 0,
        isLeftover: false,
      }));
    setFormData(prev => ({
      ...prev,
      name: fabItem.itemName || prev.name,
      code: fabItem.itemCode || prev.code,
      fabricationRef: fabItem._id,
      dimensionVariants: [...refreshedExisting, ...newDimensionRows],
      purchaseUnitType: fabItem.purchaseUnitType || prev.purchaseUnitType,
      purchaseUnit: fabItem.purchaseUnit || prev.purchaseUnit,
      unitType: fabItem.usedUnitType || prev.unitType,
      unit: fabItem.usedUnit || prev.unit,
      receiveUnitType: fabItem.receiveUnitType || prev.receiveUnitType,
      receiveUnit: fabItem.receiveUnit || prev.receiveUnit,
      // Material Grade carries the catalog entry's own Material label (e.g.
      // "SS 304") as one combined value — see the field's own comment below.
      materialGrade: fabItem.material || prev.materialGrade,
      // Sheet Metal / Non Sheet Metal — always overwritten (not `||`-guarded
      // like the units above) since it's a locked boolean, not a "keep
      // whatever was there" fallback: this field only ever exists because a
      // fabrication item was selected, so it must always reflect that item.
      isSheetMetal: !!fabItem.isSheetMetal,
    }));
    setFabricationPickerOpen(false);
  };

  const getUnitTypeForUnitDynamic = (unitName) => {
    if (!unitName) return '';
    const found = unitTypes.find(ut => ut.units?.includes(unitName));
    return found ? found.name : '';
  };

  useEffect(() => {
    if (isOpen && item) {
      setFormData({
        ...emptyForm, ...item,
        unitType: item.unitType || getUnitTypeForUnitDynamic(item.unit),
        purchaseUnitType: item.purchaseUnitType || getUnitTypeForUnitDynamic(item.purchaseUnit),
        receiveUnitType: item.receiveUnitType || getUnitTypeForUnitDynamic(item.receiveUnit),
        receiveUnit: item.receiveUnit || '',
        qty: Number(item.qty) || 0,
        // For a fabrication item the real Material Flow/Min Stock/Order Qty
        // live per-dimension (dimensionVariants[]), not in these top-level
        // fields — but the unified control (field 17 below) now enters them
        // in ONE place regardless, so seed it from the first dimension's own
        // values instead of the item's (for a fabrication item, unused/stale)
        // top-level ones. Saving fans this one value back out to every
        // dimension — see handleSubmit's processedData.
        minStock: item.fabricationRef
          ? Number(item.dimensionVariants?.[0]?.minStock) || 0
          : Number(item.minStock) || 0,
        materialFlow: item.fabricationRef
          ? (item.dimensionVariants?.[0]?.materialFlow || '')
          : (item.materialFlow || ''),
        reorderQty: item.fabricationRef
          ? Number(item.dimensionVariants?.[0]?.reorderQty) || 0
          : Number(item.reorderQty) || 0,
        stdCost: Number(item.stdCost) || 0,
        purchaseCost: Number(item.purchaseCost) || 0,
        salePrice: Number(item.salePrice) || 0,
        mrp: Number(item.mrp) || 0,
        gst: Number(item.gst) || 0,
        leadTime: Number(item.leadTime) || 0,
        unitWeightValue: (item.unitWeightValue !== null && item.unitWeightValue !== undefined) ? item.unitWeightValue : '',
        // Only meaningful for a Length/Area/Volume Used Unit item — the
        // reference unit unitWeightValue (kg) is defined per (e.g. "Meter").
        // Ignored/overwritten at save for Mass/Count items — see handleSubmit.
        unitWeightUnit: item.unitWeightUnit || '',
        internalManufacturing: Boolean(item.internalManufacturing),
        purchase: Boolean(item.purchase !== false),
        isDiscontinued: Boolean(item.isDiscontinued),
        costSource: item.costSource || 'Manual',
        costResolvedAt: item.costResolvedAt || null,
        costResolutionIssue: item.costResolutionIssue || null,
        specifications: Array.isArray(item.specifications) ? item.specifications : [],
        applications: Array.isArray(item.applications) ? item.applications : [],
        itemCategories: Array.isArray(item.itemCategories) ? item.itemCategories : [],
        itemProcessType: item.itemProcessType || '',
        fabricationRef: item.fabricationRef || null,
        isSheetMetal: Boolean(item.isSheetMetal),
        dimensionVariants: Array.isArray(item.dimensionVariants)
          ? item.dimensionVariants.map(dv => ({ ...dv, materialFlow: dv.materialFlow || '', minStock: Number(dv.minStock) || 0, reorderQty: Number(dv.reorderQty) || 0 }))
          : [],
        dimensions: {
          length: { value: item.dimensions?.length?.value ?? '', unit: item.dimensions?.length?.unit || '' },
          height: { value: item.dimensions?.height?.value ?? '', unit: item.dimensions?.height?.unit || '' },
          width: { value: item.dimensions?.width?.value ?? '', unit: item.dimensions?.width?.unit || '' },
          diaOD: { value: item.dimensions?.diaOD?.value ?? '', unit: item.dimensions?.diaOD?.unit || '' },
          diaID: { value: item.dimensions?.diaID?.value ?? '', unit: item.dimensions?.diaID?.unit || '' },
          thickness: { value: item.dimensions?.thickness?.value ?? '', unit: item.dimensions?.thickness?.unit || '' },
        },
        warranty: item.warranty || { period: 12, type: 'Comprehensive', terms: '' },
        productionUse: item.productionUse || '',
      });
      setErrors({});
      setImagePreview(item.image || null);
      setPendingImageUpload(null);
    } else if (isOpen && !item) {
      resetForm();
    }
  }, [isOpen, item]);

  const resetForm = () => {
    setFormData(emptyForm);
    setErrors({});
    setImagePreview(null);
    setIsSubmitting(false);
    setImageUploading(false);
    setPendingImageUpload(null);
  };

  // Best-effort cleanup of this session's not-yet-saved uploads (dialog cancelled/closed).
  const discardPendingMedia = () => {
    if (pendingImageUpload) {
      apiRequest('POST', '/api/items/media/delete', { url: pendingImageUpload }).catch(() => {});
    }
  };

  const handleCancel = () => {
    discardPendingMedia();
    onClose();
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: null }));
  };

  // Material Flow — High/Medium/Low is a preset that auto-fills Min Stock
  // (20/10/5) but never locks it; Min Stock stays a plain, independently
  // editable number right next to the dropdown. This is what lets the same
  // label be reused across items while each item can still carry its own
  // custom trigger point.
  const FLOW_MIN_STOCK_DEFAULTS = { 'High Flow': 20, 'Medium Flow': 10, 'Low Flow': 5 };
  const handleMaterialFlowChange = (value) => {
    setFormData(prev => ({ ...prev, materialFlow: value, minStock: value ? FLOW_MIN_STOCK_DEFAULTS[value] : prev.minStock }));
    if (errors.reorderQty) setErrors(prev => ({ ...prev, reorderQty: null }));
    if (errors.materialFlow) setErrors(prev => ({ ...prev, materialFlow: null }));
  };

  const handleImageUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'File too large', description: 'Please select an image under 5MB', variant: 'destructive' });
      return;
    }
    // Instant local preview while the real upload is in flight
    setImagePreview(URL.createObjectURL(file));
    setImageUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiRequest('POST', '/api/items/upload-image', fd);
      if (res.success && res.url) {
        // Replacing an upload from this same session that was never saved — discard it
        if (pendingImageUpload) {
          apiRequest('POST', '/api/items/media/delete', { url: pendingImageUpload }).catch(() => {});
        }
        setPendingImageUpload(res.url);
        handleInputChange('image', res.url);
        setImagePreview(res.url);
      }
    } catch (error) {
      toast({ title: 'Image Upload Failed', description: error?.message || 'Failed to upload image', variant: 'destructive' });
      setImagePreview(formData.image || null);
    } finally {
      setImageUploading(false);
    }
  };

  const resolveMediaUrl = (url) => (!url ? '' : (url.startsWith('http') || url.startsWith('blob:') || url.startsWith('data:')) ? url : `${config.baseURL}${url}`);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setErrors({});

    try {
      const validationErrors = {};
      if (!formData.name.trim()) validationErrors.name = 'Item name is required';
      if (!formData.code || !formData.code.trim()) validationErrors.code = 'Item Code is mandatory (R&D defined).';
      if (!formData.unitType && !formData.unit) validationErrors.unitType = 'Unit Type is required';
      if (!formData.unit) validationErrors.unit = 'Unit is required';
      if (showProductionUse && !formData.productionUse) validationErrors.productionUse = 'Pick how this item is used in production.';
      if (formData.purchase) {
        if (!formData.purchaseUnitType && !formData.purchaseUnit) validationErrors.purchaseUnitType = 'Purchase Unit Type is required';
        if (!formData.purchaseUnit) validationErrors.purchaseUnit = 'Purchase Unit is required';
        if (!formData.materialFlow) validationErrors.materialFlow = 'Material Flow is required';
        // Order Qty is deliberately allowed to be lower than Min Stock — the
        // client explicitly asked for free input here (same removal on the
        // server side — see inventoryController.js's validateItemData).
        // For a fabrication item, Min Stock/Order Qty are entered ONCE
        // (field 17, above the Size/Dimension section) and fanned out to
        // every dimension at save time (see processedData below) — so
        // that's what needs validating, a piece count and therefore a whole
        // number, not each (about-to-be-overwritten) dimension row.
        if (formData.fabricationRef) {
          if (!Number.isInteger(Number(formData.minStock))) {
            validationErrors.minStock = 'Minimum Stock must be a whole number of pieces.';
          }
          if (!Number.isInteger(Number(formData.reorderQty))) {
            validationErrors.reorderQty = 'Order Quantity must be a whole number of pieces.';
          }
        }
      }

      if (Object.keys(validationErrors).length > 0) {
        setErrors(validationErrors);
        toast({ title: 'Validation Error', description: 'Please fill in all required fields', variant: 'destructive' });
        setIsSubmitting(false);
        return;
      }

      const processedData = {
        ...formData,
        code: formData.code.trim(),
        productionUse: showProductionUse ? formData.productionUse : null,
        // Only meaningful when Item Type is "Job Work" — cleared client-side
        // too (server enforces the same in sanitizeItemData) so it can't
        // linger stale if Item Type is changed away from Job Work without
        // this field ever being touched again.
        jobWorkType: formData.itemType?.trim().toLowerCase() === 'job work' ? (formData.jobWorkType || '') : '',
        purchaseUnitType: formData.purchase ? formData.purchaseUnitType : '',
        purchaseUnit: formData.purchase ? formData.purchaseUnit : '',
        qty: Number(formData.qty) || 0,
        minStock: Number(formData.minStock) || 0,
        materialFlow: formData.purchase ? formData.materialFlow : '',
        reorderQty: formData.purchase ? Number(formData.reorderQty) || 0 : 0,
        // Material Flow/Min Stock/Order Qty are entered ONCE, above, not per
        // dimension — the client doesn't want it tied to a specific size —
        // but every dimension still needs its own copy under the hood (the
        // low-stock cron reorders per catalog size, see
        // lowStockReorderCron.js), so the single entered value is fanned out
        // to every dimension row here at save time.
        dimensionVariants: formData.dimensionVariants.map(dv => ({
          ...dv,
          materialFlow: formData.purchase ? (formData.materialFlow || '') : '',
          minStock: Number(formData.minStock) || 0,
          reorderQty: formData.purchase ? Number(formData.reorderQty) || 0 : 0,
        })),
        stdCost: Number(formData.stdCost) || 0,
        purchaseCost: Number(formData.purchaseCost) || 0,
        salePrice: Number(formData.salePrice) || 0,
        mrp: Number(formData.mrp) || 0,
        gst: Number(formData.gst) || 0,
        // leadTime isn't sent (19 Nov 2026): Purchase owns it now, as "usual days to buy" on
        // Purchase → Inventory — this form has no box for it and mustn't overwrite it.
        unitWeightValue: (formData.unitWeightValue !== '' && formData.unitWeightValue !== null && formData.unitWeightValue !== undefined)
          ? Number(formData.unitWeightValue) : null,
        // For a Length/Area/Volume Used Unit item, unitWeightUnit is the
        // reference unit the (kg) weight above is defined per — chosen
        // independently of Used Unit so a thin/long item can use a natural
        // scale (e.g. "1 kg per Meter" instead of an awkward "0.001 kg per
        // Millimeter") — see the "per" selector on the Unit Weight field.
        // Every other Used Unit category keeps unitWeightUnit as the
        // weight's own unit, always kg — no reference scale is needed there.
        ...(AMOUNT_UNIT_TYPES.includes(formData.unitType) ? {
          unitWeightUnitType: formData.unitType,
          unitWeightUnit: formData.unitWeightUnit || formData.unit,
        } : {
          unitWeightUnitType: 'Mass Unit',
          unitWeightUnit: 'Kilogram',
        }),
        // Receive Unit always mirrors Used Unit outside fabrication items —
        // see the Receive Unit field above (also enforced server-side).
        ...(formData.itemProcessType !== FABRICATION_PROCESS_TYPE ? {
          receiveUnitType: formData.unitType,
          receiveUnit: formData.unit,
        } : {}),
        specifications: formData.specifications.filter(s => s.key?.trim() !== ''),
        applications: formData.applications.filter(s => s?.trim() !== ''),
        itemCategories: formData.itemCategories.filter(c => c?.trim() !== ''),
        dimensions: Object.fromEntries(DIMENSION_FIELDS.map(([key]) => [key, {
          value: formData.dimensions[key].value !== '' ? Number(formData.dimensions[key].value) : null,
          unit: formData.dimensions[key].unit || '',
        }])),
      };

      await onSubmit(processedData);
      resetForm();
      onClose();
      toast({ title: `Item ${item ? 'Updated' : 'Created'}`, description: `Item has been saved successfully` });
    } catch (error) {
      console.error('Form submission error:', error);
      // apiRequest puts the server's reason in error.message (2026-11-16: this read
      // an axios-style error.response.data.message, which is never set here, so every
      // refusal, a duplicate code or item included, showed only "Failed to save item").
      toast({ title: item ? 'Could not update the item' : 'Could not create the item', description: error?.message || error?.response?.data?.message || 'Failed to save item', variant: 'destructive', duration: 10000 });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleCancel(); }}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-5 w-5 text-blue-600" />
            {item ? 'Edit Master Item' : 'Add New Master Item'}
          </DialogTitle>
          <DialogDescription>Central R&D item registry. Location is automatically assigned to your company.</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">

          {/* ── 1-6: Item Identification ─────────────────────────────────── */}
          <div className="border border-gray-200 rounded-lg p-4 bg-slate-50">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <Label className="text-sm font-medium text-gray-700">1. Item Type</Label>
                <div className="flex gap-2 mt-1">
                  <Select value={formData.itemType} onValueChange={(v) => handleInputChange('itemType', v)}>
                    {/* Explicit children (not the default portaled-from-ItemText display) so the
                        delete icon inside each option's row doesn't get cloned into the trigger. */}
                    <SelectTrigger className="flex-1"><SelectValue placeholder="e.g. Raw Material, Tool, Readymade Material, Assets">{formData.itemType}</SelectValue></SelectTrigger>
                    <SelectContent>{(invMasterOptions.ItemType || []).map(o => <SelectItem key={o.value} value={o.value}>{optionRow(o.value, () => deleteOption('inventory', o, 'itemType'))}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button type="button" variant="outline" size="icon" onClick={() => setNewOptionModal({ open: true, scope: 'inventory', field: 'ItemType', value: '' })}><Plus className="h-4 w-4" /></Button>
                </div>
              </div>
              {/* Only meaningful when Item Type is "Job Work" (case-insensitive)
                  — which specific outsourced service this item represents.
                  Feeds the upcoming Job Work production stage; server also
                  clears this if Item Type is ever changed away from Job Work
                  (inventoryController.js's sanitizeItemData), so it can't
                  linger stale. */}
              {formData.itemType?.trim().toLowerCase() === 'job work' && (
                <div className="md:col-span-2">
                  <Label className="text-sm font-medium text-gray-700">Job Work Type</Label>
                  <div className="flex gap-2 mt-1">
                    <Select value={formData.jobWorkType} onValueChange={(v) => handleInputChange('jobWorkType', v)}>
                      <SelectTrigger className="flex-1"><SelectValue placeholder="e.g. Powder Coating, Anodizing, Heat Treatment">{formData.jobWorkType}</SelectValue></SelectTrigger>
                      <SelectContent>{(invMasterOptions.JobWorkType || []).map(o => <SelectItem key={o.value} value={o.value}>{optionRow(o.value, () => deleteOption('inventory', o, 'jobWorkType'))}</SelectItem>)}</SelectContent>
                    </Select>
                    <Button type="button" variant="outline" size="icon" onClick={() => setNewOptionModal({ open: true, scope: 'inventory', field: 'JobWorkType', value: '' })}><Plus className="h-4 w-4" /></Button>
                  </div>
                </div>
              )}
              <div className="md:col-span-2">
                <Label className="text-sm font-medium text-gray-700">2. Item Process Type</Label>
                <div className="flex gap-2 mt-1">
                  <Select value={formData.itemProcessType} onValueChange={handleItemProcessTypeChange}>
                    <SelectTrigger className="flex-1"><SelectValue placeholder="e.g. Fabrication Item">{formData.itemProcessType}</SelectValue></SelectTrigger>
                    <SelectContent>
                      {/* Fabrication Item is a fixed sentinel, not a master option — not deletable */}
                      <SelectItem key={FABRICATION_PROCESS_TYPE} value={FABRICATION_PROCESS_TYPE}>{FABRICATION_PROCESS_TYPE}</SelectItem>
                      {(invMasterOptions.ItemProcessType || []).filter(o => o.value !== FABRICATION_PROCESS_TYPE).map(o => (
                        <SelectItem key={o.value} value={o.value}>{optionRow(o.value, () => deleteOption('inventory', o, 'itemProcessType'))}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button type="button" variant="outline" size="icon" onClick={() => setNewOptionModal({ open: true, scope: 'inventory', field: 'ItemProcessType', value: '' })}><Plus className="h-4 w-4" /></Button>
                </div>
                {formData.itemProcessType === FABRICATION_PROCESS_TYPE && (
                  <div className="mt-2 flex items-center justify-between gap-2 bg-blue-50 border border-blue-100 rounded-md px-3 py-2">
                    <span className="text-xs text-blue-700 flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5" />
                      {formData.fabricationRef ? `Linked: ${formData.name || 'Fabrication item'}` : 'No fabrication item selected yet'}
                    </span>
                    {/* An item already saved with its link is kept in step by
                        Fabrication Master's own save (2026-10-28) — the old
                        "Change" re-copy made duplicate sizes, so it's gone. */}
                    {item?.fabricationRef ? (
                      <span className="text-[11px] text-blue-600">Sizes follow Fabrication Master</span>
                    ) : (
                      <Button type="button" variant="outline" size="sm" className="h-7 text-xs bg-white" onClick={() => setFabricationPickerOpen(true)}>
                        {formData.fabricationRef ? 'Change' : 'Select'}
                      </Button>
                    )}
                  </div>
                )}
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">3. Item Name *</Label>
                <Input value={formData.name} onChange={(e) => handleInputChange('name', e.target.value)} placeholder="Enter item name" className={`mt-1 bg-white ${errors.name ? 'border-red-500' : ''}`} />
                {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name}</p>}
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">4. Item Code (ERP) * <span className="text-xs font-normal text-amber-600">(R&D must define)</span></Label>
                <div className="flex gap-2 mt-1">
                  <Input
                    value={formData.code}
                    onChange={(e) => handleInputChange('code', e.target.value)}
                    placeholder="e.g. MAT-001"
                    className={`font-mono bg-white pr-8 flex-1 ${errors.code ? 'border-red-500' : ''}`}
                  />
                  <Button type="button" variant="outline" size="sm" onClick={suggestItemCode} title="Suggest a free code from Item Name">Generate</Button>
                </div>
                {errors.code && <p className="text-red-500 text-xs mt-1">{errors.code}</p>}
                {codeNote && !errors.code && <p className="text-amber-700 text-xs mt-1">{codeNote}</p>}
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">5. Model Number</Label>
                <Input value={formData.modelNumber} onChange={(e) => handleInputChange('modelNumber', e.target.value)} placeholder="e.g. 6600, 4320" className="mt-1 bg-white" />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">6. Brand Name</Label>
                <Input value={formData.brand} onChange={(e) => handleInputChange('brand', e.target.value)} placeholder="e.g. Bosch" className="mt-1 bg-white" />
              </div>
            </div>
          </div>

          {/* ── 6-8: Classification ───────────────────────────────────────── */}
          <div className="p-4 border border-gray-200 rounded-lg">
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <Label className="text-sm font-medium text-gray-700">7. Item Category</Label>
                <Button type="button" variant="outline" size="sm" onClick={() => setNewOptionModal({ open: true, scope: 'inventory', field: 'ItemCategory', value: '' })} className="h-7 px-2 text-xs border-blue-300 text-blue-700 hover:bg-blue-50">
                  <Plus className="h-3 w-3 mr-1" /> Add New
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {(invMasterOptions.ItemCategory || []).length === 0 ? (
                  <p className="text-xs text-gray-400 italic">No item categories yet — click "Add New" to create one.</p>
                ) : invMasterOptions.ItemCategory.map(o => {
                  const selected = formData.itemCategories.includes(o.value);
                  return (
                    <span
                      key={o.value}
                      className={`inline-flex items-center gap-1 pl-3 pr-1.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${selected ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'}`}
                    >
                      <button
                        type="button"
                        onClick={() => handleInputChange('itemCategories', selected
                          ? formData.itemCategories.filter(c => c !== o.value)
                          : [...formData.itemCategories, o.value])}
                      >
                        {o.value}
                      </button>
                      <button
                        type="button"
                        title={`Delete "${o.value}"`}
                        onClick={() => deleteOption('inventory', o, 'itemCategories')}
                        className={`flex-shrink-0 p-0.5 rounded transition-colors ${selected ? 'text-blue-100 hover:text-white' : 'text-slate-300 hover:text-red-600'}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label className="text-sm font-medium text-gray-700">8. Source Type</Label>
                <div className="flex gap-2 mt-1">
                  <Select value={formData.sourceType} onValueChange={(v) => handleInputChange('sourceType', v)}>
                    <SelectTrigger className="flex-1"><SelectValue placeholder="Select">{formData.sourceType}</SelectValue></SelectTrigger>
                    <SelectContent>{(invMasterOptions.SourceType || []).map(o => <SelectItem key={o.value} value={o.value}>{optionRow(o.value, () => deleteOption('inventory', o, 'sourceType'))}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button type="button" variant="outline" size="icon" onClick={() => setNewOptionModal({ open: true, scope: 'inventory', field: 'SourceType', value: '' })}><Plus className="h-4 w-4" /></Button>
                </div>
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">9. Item Source Type</Label>
                <div className="flex gap-2 mt-1">
                  <Select value={formData.itemSourceType} onValueChange={(v) => handleInputChange('itemSourceType', v)}>
                    <SelectTrigger className="flex-1"><SelectValue placeholder="Select">{formData.itemSourceType}</SelectValue></SelectTrigger>
                    <SelectContent>{(invMasterOptions.ItemSourceType || []).map(o => <SelectItem key={o.value} value={o.value}>{optionRow(o.value, () => deleteOption('inventory', o, 'itemSourceType'))}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button type="button" variant="outline" size="icon" onClick={() => setNewOptionModal({ open: true, scope: 'inventory', field: 'ItemSourceType', value: '' })}><Plus className="h-4 w-4" /></Button>
                </div>
              </div>
            </div>
          </div>

          {/* ── 9-11: Metrology / Material Grade / Unit Weight ──────────────── */}
          <div className="border border-gray-200 rounded-lg p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label className="text-sm font-medium text-gray-700">10. Metrology</Label>
                <div className="flex gap-2 mt-1">
                  <Select value={formData.metrology} onValueChange={(v) => handleInputChange('metrology', v)}>
                    <SelectTrigger className="flex-1"><SelectValue placeholder="Select">{formData.metrology}</SelectValue></SelectTrigger>
                    <SelectContent>{(rdMasterOptions.Metrology || []).map(o => <SelectItem key={o.value} value={o.value}>{optionRow(o.value, () => deleteOption('rd', o, 'metrology'))}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button type="button" variant="outline" size="icon" onClick={() => setNewOptionModal({ open: true, scope: 'rd', field: 'Metrology', value: '' })}><Plus className="h-4 w-4" /></Button>
                </div>
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">11. Material Grade</Label>
                {/* Auto-fetched from the picked Fabrication Master item's own
                    Material (e.g. "SS 304") and locked. Metrology stays
                    independently editable — a material label like this isn't
                    reliably splittable into Metrology + Material Grade (not
                    every material has a numeric grade part, e.g. "MS"), so
                    it's combined into this one field instead, per Metrology
                    being left free for whatever else it's used for. */}
                {formData.fabricationRef ? (
                  <Input value={formData.materialGrade} disabled className="mt-1 bg-gray-50 text-gray-500" />
                ) : (
                  <div className="flex gap-2 mt-1">
                    <Select value={formData.materialGrade} onValueChange={(v) => handleInputChange('materialGrade', v)}>
                      <SelectTrigger className="flex-1"><SelectValue placeholder="Select">{formData.materialGrade}</SelectValue></SelectTrigger>
                      <SelectContent>{(rdMasterOptions.MaterialGrade || []).map(o => <SelectItem key={o.value} value={o.value}>{optionRow(o.value, () => deleteOption('rd', o, 'materialGrade'))}</SelectItem>)}</SelectContent>
                    </Select>
                    <Button type="button" variant="outline" size="icon" onClick={() => setNewOptionModal({ open: true, scope: 'rd', field: 'MaterialGrade', value: '' })}><Plus className="h-4 w-4" /></Button>
                  </div>
                )}
              </div>
            </div>
            {/* Sheet Metal / Non Sheet Metal — born in Fabrication Master
                (FabricationMaster.isSheetMetal), auto-fetched and locked here
                the same way Material Grade above is. Only ever shown once a
                Fabrication Item is actually picked — a plain Inventory item
                has no such classification. Consumed by BOM later. */}
            {formData.fabricationRef && (
              <div className="mt-4">
                <Label className="text-sm font-medium text-gray-700">Material Type</Label>
                <label className="mt-1 flex items-center gap-2 h-10 px-3 border border-gray-200 rounded-md bg-gray-50 w-fit">
                  <input type="checkbox" checked={formData.isSheetMetal} disabled className="h-4 w-4 cursor-not-allowed" />
                  <span className="text-sm text-gray-500">{formData.isSheetMetal ? 'Sheet Metal' : 'Non Sheet Metal'}</span>
                </label>
              </div>
            )}
            {formData.itemProcessType !== FABRICATION_PROCESS_TYPE && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                <div>
                  {/* Always kilograms — the value itself has no separate unit
                      picker (a mixed-unit unitWeightValue can't be
                      compared/summed anywhere it's read). For a Length/Area/
                      Volume Used Unit item, the "per" dropdown alongside sets
                      what quantity this kg rate is defined against — BOM
                      Total Weight converts the line's own amount (in Used
                      Unit) into that scale before multiplying. */}
                  <Label className="text-sm font-medium text-gray-700">12. Unit Weight (kg)</Label>
                  <Input type="number" min="0" value={formData.unitWeightValue} onChange={(e) => handleInputChange('unitWeightValue', e.target.value)} placeholder="0" className="mt-1 bg-white" />
                </div>
                {AMOUNT_UNIT_TYPES.includes(formData.unitType) && (
                  <div>
                    <Label className="text-sm font-medium text-gray-700">per</Label>
                    <Select
                      value={formData.unitWeightUnit || formData.unit}
                      onValueChange={(v) => handleInputChange('unitWeightUnit', v)}
                    >
                      <SelectTrigger className="mt-1 bg-white"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>{availableUnits.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── 12: Purchase Unit (incl. the Purchasable/Internal Manufacturing choice) ── */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-medium text-gray-900 mb-4">13. Purchase Unit</h3>
            <RadioGroup
              value={formData.purchase ? 'purchase' : formData.internalManufacturing ? 'internalManufacturing' : ''}
              onValueChange={(v) => {
                handleInputChange('purchase', v === 'purchase');
                handleInputChange('internalManufacturing', v === 'internalManufacturing');
              }}
              className="flex gap-4 p-3 bg-slate-50 border border-slate-100 rounded-md mb-4"
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="purchase" id="purchase" />
                <Label htmlFor="purchase" className="text-sm font-medium text-gray-700">Purchasable (Vendor)</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="internalManufacturing" id="internalManufacturing" />
                <Label htmlFor="internalManufacturing" className="text-sm font-medium text-gray-700">Internal Manufacturing</Label>
              </div>
            </RadioGroup>

            {formData.purchase && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3 bg-blue-50/20 border border-blue-100 rounded-md">
                <div>
                  <Label className="text-sm font-medium text-gray-700">Purchase Unit Type *</Label>
                  {/* Auto-fetched from the picked Fabrication Master item and
                      locked — a fixed property of that catalog entry, not
                      something an individual Inventory item should override. */}
                  {formData.fabricationRef ? (
                    <Input value={formData.purchaseUnitType} disabled className="mt-1 bg-gray-50 text-gray-500" />
                  ) : (
                    <Select value={formData.purchaseUnitType} onValueChange={(v) => { handleInputChange('purchaseUnitType', v); handleInputChange('purchaseUnit', ''); }}>
                      <SelectTrigger className={`mt-1 bg-white ${errors.purchaseUnitType ? 'border-red-500' : ''}`}><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>{unitTypes.map((ut) => <SelectItem key={ut._id} value={ut.name}>{ut.name}</SelectItem>)}</SelectContent>
                    </Select>
                  )}
                  {errors.purchaseUnitType && <p className="text-red-500 text-xs mt-1">{errors.purchaseUnitType}</p>}
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700">Purchase Unit *</Label>
                  {formData.fabricationRef ? (
                    <Input value={formData.purchaseUnit} disabled className="mt-1 bg-gray-50 text-gray-500" />
                  ) : (
                    <Select value={formData.purchaseUnit} onValueChange={(v) => handleInputChange('purchaseUnit', v)} disabled={!formData.purchaseUnitType}>
                      <SelectTrigger className={`mt-1 bg-white ${errors.purchaseUnit ? 'border-red-500' : ''}`}><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>{availablePurchaseUnits.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                    </Select>
                  )}
                  {errors.purchaseUnit && <p className="text-red-500 text-xs mt-1">{errors.purchaseUnit}</p>}
                </div>
              </div>
            )}
          </div>

          {/* ── 13: Used Unit (Inventory's storage/entry unit — was labelled
              "Unit Type"/"Unit") ─────────────────────────────────────────── */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-medium text-gray-900 mb-4">14. Used Unit</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label className="text-sm font-medium text-gray-700">Used Unit Type *</Label>
                {/* Auto-fetched from the picked Fabrication Master item and
                    locked — a fixed property of that catalog entry's shape
                    (Length Unit vs Area Unit), not something an individual
                    Inventory item should override. */}
                {formData.fabricationRef ? (
                  <Input value={formData.unitType} disabled className="mt-1 bg-gray-50 text-gray-500" />
                ) : (
                  <div className="flex gap-2 mt-1">
                    <Select value={formData.unitType} onValueChange={(v) => { handleInputChange('unitType', v); handleInputChange('unit', ''); }}>
                      <SelectTrigger className={`flex-1 ${errors.unitType ? 'border-red-500' : ''}`}><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>{unitTypes.map((ut) => <SelectItem key={ut._id} value={ut.name}>{ut.name}</SelectItem>)}</SelectContent>
                    </Select>
                    {onOpenUnitTypeManagement && (
                      <Button type="button" variant="outline" size="icon" onClick={onOpenUnitTypeManagement}><Plus className="h-4 w-4" /></Button>
                    )}
                  </div>
                )}
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">Used Unit *</Label>
                {formData.fabricationRef ? (
                  <Input value={formData.unit} disabled className="mt-1 bg-gray-50 text-gray-500" />
                ) : (
                  <Select value={formData.unit} onValueChange={(v) => handleInputChange('unit', v)} disabled={!formData.unitType && !formData.unit}>
                    <SelectTrigger className={`mt-1 ${errors.unit ? 'border-red-500' : ''}`}><SelectValue placeholder={formData.unitType ? 'Select' : 'Select Used Unit Type first'} /></SelectTrigger>
                    <SelectContent>{availableUnits.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                  </Select>
                )}
              </div>
            </div>
          </div>

          {/* Serial number work step 2: how a piece item is used in production (required, no default). */}
          {showProductionUse && (
            <div className={`rounded-md border p-3 space-y-2 ${errors.productionUse ? 'border-red-400 bg-red-50/40' : 'border-slate-200 bg-slate-50/60'}`}>
              <Label className="text-sm font-medium text-gray-700">How is this item used in production? *</Label>
              <RadioGroup value={formData.productionUse || ''} onValueChange={(v) => { handleInputChange('productionUse', v); if (errors.productionUse) setErrors(prev => ({ ...prev, productionUse: null })); }} className="space-y-2">
                {PRODUCTION_USE_OPTIONS.map(o => (
                  <label key={o.value} className="flex items-start gap-2 cursor-pointer">
                    <RadioGroupItem value={o.value} className="mt-1" />
                    <span>
                      <span className="block text-sm font-medium text-slate-800">{o.label}</span>
                      <span className="block text-xs text-slate-500">{o.help}</span>
                    </span>
                  </label>
                ))}
              </RadioGroup>
              <p className="text-xs text-slate-500"><span className="font-medium">Not sure?</span> Ask: "When the machine is delivered, does the customer get this item inside it?" Yes → Built into the product.</p>
              {errors.productionUse && <p className="text-xs text-red-600">{errors.productionUse}</p>}
            </div>
          )}

          {/* ── 15: Receive Unit — unit Store actually receives/counts stock in.
              Only meaningfully independent of Used Unit for fabrication items
              (Pieces received vs. a Length/Area unit used, bridged by geometry
              × density) — auto-filled from Fabrication Master's own Receive
              Unit when a Fabrication Item is picked (handleFabricationSelect)
              and locked, a fixed property of that catalog entry, same as
              Purchase/Used Unit above. For every other item there's no
              conversion between two arbitrary unit types, so Receive Unit
              always mirrors Used Unit (enforced server-side too — see
              sanitizeItemData). ── */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-medium text-gray-900 mb-4">15. Receive Unit</h3>
            {formData.itemProcessType === FABRICATION_PROCESS_TYPE ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-medium text-gray-700">Receive Unit Type</Label>
                  {formData.fabricationRef ? (
                    <Input value={formData.receiveUnitType} disabled className="mt-1 bg-gray-50 text-gray-500" />
                  ) : (
                    <Select value={formData.receiveUnitType} onValueChange={(v) => { handleInputChange('receiveUnitType', v); handleInputChange('receiveUnit', ''); }}>
                      <SelectTrigger className="mt-1"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>{unitTypes.map((ut) => <SelectItem key={ut._id} value={ut.name}>{ut.name}</SelectItem>)}</SelectContent>
                    </Select>
                  )}
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700">Receive Unit</Label>
                  {formData.fabricationRef ? (
                    <Input value={formData.receiveUnit} disabled className="mt-1 bg-gray-50 text-gray-500" />
                  ) : (
                    <Select value={formData.receiveUnit} onValueChange={(v) => handleInputChange('receiveUnit', v)} disabled={!formData.receiveUnitType}>
                      <SelectTrigger className="mt-1"><SelectValue placeholder={formData.receiveUnitType ? 'Select' : 'Select Receive Unit Type first'} /></SelectTrigger>
                      <SelectContent>{availableReceiveUnits.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                    </Select>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 opacity-70">
                  <div>
                    <Label className="text-sm font-medium text-gray-700">Receive Unit Type</Label>
                    <Input value={formData.unitType} disabled className="mt-1 bg-gray-50" />
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700">Receive Unit</Label>
                    <Input value={formData.unit} disabled className="mt-1 bg-gray-50" />
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-2">Same as Used Unit — there's no conversion between unrelated units, so stock is always counted in the Used Unit for this item type.</p>
              </div>
            )}
          </div>

          {/* ── 16: Size / Dimension ─────────────────────────────────────────── */}
          <div className="border border-gray-200 rounded-lg p-4">
            <Label className="text-sm font-medium text-gray-700 mb-2 block">16. Size / Dimension</Label>
            {formData.dimensionVariants.length > 0 ? (
              <div>
                <p className="text-xs text-gray-500 mb-2">
                  From Fabrication Master
                  {(() => {
                    const dv = formData.dimensionVariants[0];
                    return dv?.densityValue != null ? ` · Density: ${dv.densityValue} ${dv.densityUnit === 'g/cm3' ? 'g/cm³' : 'kg/m³'}` : '';
                  })()}
                </p>
                <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 bg-white">
                  {formData.dimensionVariants.map((dv, i) => (
                    <div key={i} className="px-3 py-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-gray-700">
                          {dv.designation || Object.entries(dv.values || {}).map(([k, v]) => `${k}: ${v}`).join(', ')}
                          {dv.isDiscontinued && <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide text-orange-600">Discontinued</span>}
                          {dv.isLeftover && <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Leftover</span>}
                        </span>
                        <span className="flex items-center gap-3">
                          <span className="font-semibold text-gray-800">{dv.weightPerPieceKg != null ? `${Number(dv.weightPerPieceKg).toFixed(2)} kg` : '—'}</span>
                          <span className="text-gray-400">Sub Stock: {dv.subStock ?? 0}</span>
                        </span>
                      </div>
                      {/* Material Flow/Min Stock/Order Qty are no longer
                          entered per dimension here — the client doesn't want
                          it tied to a specific size — see field 17 (Material
                          Flow) below, which enters it once for every size on
                          this item. */}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {DIMENSION_FIELDS.map(([key, label]) => (
                  <div key={key} className="flex gap-2">
                    <div className="flex-1">
                      <Label className="text-[10px] text-gray-500 uppercase">{label}</Label>
                      <Input
                        type="number" min="0" className="mt-1 bg-white" placeholder="0"
                        value={formData.dimensions[key].value}
                        onChange={(e) => handleInputChange('dimensions', { ...formData.dimensions, [key]: { ...formData.dimensions[key], value: e.target.value } })}
                      />
                    </div>
                    <div className="w-24">
                      <Label className="text-[10px] text-gray-500 uppercase">Unit</Label>
                      <Select
                        value={formData.dimensions[key].unit}
                        onValueChange={(v) => handleInputChange('dimensions', { ...formData.dimensions, [key]: { ...formData.dimensions[key], unit: v } })}
                      >
                        <SelectTrigger className="mt-1"><SelectValue placeholder="—" /></SelectTrigger>
                        <SelectContent>{DIMENSION_UNITS.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── 17: Material Flow — R&D's High/Medium/Low reorder-point preset,
              drives the low-stock auto-purchase sweep (see
              server/jobs/lowStockReorderCron.js). An Internal-Manufacturing
              item has no purchase-based reorder concept, so this only shows
              for Purchasable items. One entry point regardless of whether
              this is a fabrication item — the client explicitly doesn't want
              Material Flow tied to a specific dimension/size — but a
              fabrication item still has one flow per catalog size under the
              hood, so this single value is fanned out to every dimension row
              at save time (see handleSubmit's processedData); the Size/
              Dimension section above no longer has its own copy. ────────── */}
          {formData.purchase && (
            <div className="border border-gray-200 rounded-lg p-4">
              <Label className="text-sm font-medium text-gray-700 mb-2 block">
                17. Material Flow *
                {formData.fabricationRef && <span className="text-xs font-normal text-gray-400 ml-1">(applies to every size of this item)</span>}
              </Label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label className="text-xs text-gray-500">Flow</Label>
                  <Select value={formData.materialFlow} onValueChange={handleMaterialFlowChange}>
                    <SelectTrigger className={`mt-1 ${errors.materialFlow ? 'border-red-500' : ''}`}><SelectValue placeholder="Select Flow" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="High Flow">High Flow</SelectItem>
                      <SelectItem value="Medium Flow">Medium Flow</SelectItem>
                      <SelectItem value="Low Flow">Low Flow</SelectItem>
                    </SelectContent>
                  </Select>
                  {errors.materialFlow && <p className="text-red-500 text-xs mt-1">{errors.materialFlow}</p>}
                </div>
                <div>
                  <Label className="text-xs text-gray-500">Min Stock (reorder trigger)</Label>
                  <div className="relative">
                    <Input type="number" min="0" step={formData.fabricationRef ? '1' : undefined} className={`mt-1 ${formData.fabricationRef ? 'pr-9' : ''} ${errors.minStock ? 'border-red-500' : ''}`} placeholder="0" value={formData.minStock}
                      onChange={(e) => handleInputChange('minStock', e.target.value)} />
                    {formData.fabricationRef && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none">pcs</span>}
                  </div>
                  {errors.minStock && <p className="text-red-500 text-xs mt-1">{errors.minStock}</p>}
                </div>
                <div>
                  <Label className="text-xs text-gray-500">Order Quantity</Label>
                  <div className="relative">
                    <Input type="number" min="0" step={formData.fabricationRef ? '1' : undefined} className={`mt-1 pr-20 ${errors.reorderQty ? 'border-red-500' : ''}`} placeholder="0" value={formData.reorderQty}
                      onChange={(e) => handleInputChange('reorderQty', e.target.value)} />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">{formData.fabricationRef ? 'pcs' : (formData.purchaseUnit || 'Purchase Unit')}</span>
                  </div>
                  {errors.reorderQty && <p className="text-red-500 text-xs mt-1">{errors.reorderQty}</p>}
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-2">Picking a Flow fills in a suggested Min Stock (High=20, Medium=10, Low=5) — both stay editable per item. Once stock falls to Min Stock, a Purchase Request for the Order Quantity is raised automatically.</p>
            </div>
          )}

          {/* ── 18-19: Item Status & Description ──────────────────────────── */}
          <div className="border border-gray-200 rounded-lg p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label className="text-sm font-medium text-gray-700">18. Item Status</Label>
                <Select value={formData.isDiscontinued ? 'Discontinue' : 'Continue'} onValueChange={(v) => handleInputChange('isDiscontinued', v === 'Discontinue')}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Continue">Continue</SelectItem>
                    <SelectItem value="Discontinue">Discontinue</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="mt-4">
              <Label className="text-sm font-medium text-gray-700">19. Description</Label>
              <Textarea value={formData.description} onChange={(e) => handleInputChange('description', e.target.value)} placeholder="Enter item description" rows={2} className="mt-1 bg-white" />
            </div>
          </div>

          {/* ── 20: Image Upload ─────────────────────────────────────────── */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-medium text-gray-900 mb-4">20. Image Upload</h3>
            <div>
              <Label className="text-sm font-medium text-gray-700 flex items-center gap-1.5 mb-2">
                <ImageIcon className="h-4 w-4 text-gray-500" /> Product Image
              </Label>
              <div className="flex items-center gap-3">
                {imagePreview ? (
                  <img src={resolveMediaUrl(imagePreview)} alt="Product" className="h-16 w-16 object-cover rounded-lg border border-gray-200 flex-shrink-0" />
                ) : (
                  <div className="h-16 w-16 rounded-lg border border-dashed border-gray-300 flex items-center justify-center text-gray-300 flex-shrink-0">
                    <ImageIcon className="h-6 w-6" />
                  </div>
                )}
                <div className="flex-1">
                  <input type="file" accept="image/*" onChange={handleImageUpload} disabled={imageUploading} className="text-xs text-gray-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" />
                  {imageUploading && <p className="text-xs text-blue-600 flex items-center gap-1 mt-1"><Loader2 className="h-3 w-3 animate-spin" /> Uploading...</p>}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4 mt-6">
          <Button variant="outline" onClick={handleCancel} disabled={isSubmitting}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-blue-600 hover:bg-blue-700 text-white">
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {item ? 'Update Master Item' : 'Create Master Item'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>

    {/* Add New Master Option (Item Category / Source Type / Item Source Type / Metrology / Material Grade) */}
    <Dialog open={newOptionModal.open} onOpenChange={(open) => !open && setNewOptionModal({ open: false, scope: '', field: '', value: '' })}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            Add New {({ ItemCategory: 'Item Category', SourceType: 'Source Type', ItemSourceType: 'Item Source Type', ItemType: 'Item Type', ItemProcessType: 'Item Process Type', JobWorkType: 'Job Work Type', Metrology: 'Metrology', MaterialGrade: 'Material Grade' })[newOptionModal.field] || newOptionModal.field}
          </DialogTitle>
        </DialogHeader>
        <div className="py-2">
          <Label className="text-xs font-semibold text-gray-600 mb-1 block">Value *</Label>
          <Input autoFocus value={newOptionModal.value} onChange={(e) => setNewOptionModal(prev => ({ ...prev, value: e.target.value }))} onKeyDown={(e) => e.key === 'Enter' && handleAddOption()} />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setNewOptionModal({ open: false, scope: '', field: '', value: '' })}>Cancel</Button>
          <Button onClick={handleAddOption} disabled={!newOptionModal.value.trim()} className="bg-blue-600 hover:bg-blue-700 text-white">Save</Button>
        </div>
      </DialogContent>
    </Dialog>

    <FabricationItemPicker
      open={fabricationPickerOpen}
      onClose={() => setFabricationPickerOpen(false)}
      onSelect={handleFabricationSelect}
      onlyId={formData.fabricationRef || null}
    />
    </>
  );
}