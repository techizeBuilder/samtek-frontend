import ProductName from '@/components/products/ProductName'; // feature 68: name, variant under it
import { productLabel, variantOf } from '@/lib/productLabel'; // feature 68: one line in sentences
import React, { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiRequest, queryClient } from '@/lib/queryClient';
import { usePermissions } from '@/hooks/usePermissions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Hash, Calendar, RefreshCw, Send, CheckCircle2, ShoppingCart, ListChecks } from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { formatDims, LENGTH_UNITS, toMm, toMm2 } from '@/lib/fabricationDims';
import SerialPicker, { emptyPick } from '@/components/serials/SerialPicker';
import { useConfirmWarnings } from '@/components/serials/useConfirmWarnings';

const variantCapacityMm = (variant, isSheet) => variant
  ? (isSheet ? (Number(variant.values?.width) || 0) * (Number(variant.values?.length) || 0) : (Number(variant.values?.length) || 0))
  : 0;

// Fabrication Master materials only — Store picks which stock piece(s) to
// cut from (Item.dimensionVariants[]). stockPiecesConsumed (how many
// physical stock pieces) is kept separate from quantityFulfilled (how many
// of the demand's needed pieces this transfer covers) — one stock piece can
// cover several demanded pieces, or several stock pieces might be needed for
// one, and the two counts must never be conflated (see
// inventoryController.js's transferFabricationMaterialToProduction, which
// now validates the chosen pieces are actually big enough and rejects the
// transfer otherwise). Leftover is an explicit batch Store enters
// themselves (amount + unit + how many identical leftover pieces resulted)
// rather than assumed equal to the transfer quantity.
// Reservation-aware stock note (2026-10-09). Production orders reserve their
// material when they're created; stock still reserved for an order that
// claimed it EARLIER is shown here so Store knows before transferring. A
// warning only — Store can still transfer (user decision: physical stock can
// be wrong, so never block on it). `check` comes from getPendingRequests.
function StockCheckNote({ check, qty = null, compact = false }) {
  if (!check) return null;
  const takesEarlier = qty != null && Number(qty) > 0 && Number(qty) > check.freeForThisOrder && check.heldForEarlier > 0;
  const tight = check.heldForEarlier > 0 && check.freeForThisOrder <= 0;
  const cls = takesEarlier || tight ? 'text-amber-700' : 'text-slate-400';
  const taken = Math.round((Number(qty) - Math.max(0, check.freeForThisOrder)) * 1000) / 1000;
  return (
    <div className={`text-[11px] mt-0.5 ${cls}`}>
      In stock {check.stock} {check.unit}
      {check.heldForEarlier > 0 && (
        <> · {check.heldForEarlier} held for earlier order{check.earlier.length === 1 ? '' : 's'}
          {!compact && check.earlier.length > 0 && ` (${check.earlier.map(e => `${e.orderCode || 'order'} ${e.remaining}`).join(', ')})`}</>
      )}
      {' '}· free for this order {Math.max(0, check.freeForThisOrder)}
      {takesEarlier && (
        <div className="font-medium">Transferring {qty} takes {taken} reserved for an earlier order — allowed, but check they can still be supplied.</div>
      )}
    </div>
  );
}

// Shows the server's reservation warning after a transfer, if there is one.
function transferredToast(toast, res) {
  if (res?.warning) {
    toast({ title: 'Transferred — reserved stock used', description: res.warning });
  } else {
    toast({ title: 'Success', description: 'Material transferred to production successfully.' });
  }
}

function FabricationTransferDialog({ request, onClose, categories }) {
  const { toast } = useToast();
  const [sourceVariantId, setSourceVariantId] = useState('');
  const [piecesConsumed, setPiecesConsumed] = useState('');
  const [qtyFulfilled, setQtyFulfilled] = useState('');
  const [leftoverLengthValue, setLeftoverLengthValue] = useState('');
  const [leftoverLengthUnit, setLeftoverLengthUnit] = useState('');
  const [leftoverWidthValue, setLeftoverWidthValue] = useState('');
  const [leftoverWidthUnit, setLeftoverWidthUnit] = useState('');
  const [leftoverPieces, setLeftoverPieces] = useState('');
  const [issuedTo, setIssuedTo] = useState('');

  const sourceItemCode = request?.material?.sourceItemCode || request?.material?.materialCode;
  const { data: itemRes, isLoading } = useQuery({
    queryKey: ['item-by-code-for-transfer', sourceItemCode],
    queryFn: () => apiRequest('GET', `/api/items/by-code?code=${encodeURIComponent(sourceItemCode)}`),
    enabled: !!request,
  });
  const variants = itemRes?.data?.dimensionVariants || [];
  const chosenVariant = variants.find(v => v._id === sourceVariantId);
  const category = categories.find(c => c.key === request?.material?.fabricationCategory);
  const isSheet = category?.calcType === 'sheet';

  const remaining = (request?.material?.quantity || 0) - (request?.material?.transferredQuantity || 0);
  const demandAmountValue = request?.material?.amountValue;
  const demandAmountUnit = request?.material?.amountUnit;
  const demandAmountMm = demandAmountValue != null && demandAmountUnit
    ? (isSheet ? toMm2(demandAmountValue, demandAmountUnit) : toMm(demandAmountValue, demandAmountUnit))
    : null;

  // Auto-suggest how many stock pieces are needed to cover the full
  // remaining demand, so Store isn't starting from a blank field — still
  // fully editable, same "suggest a sensible default, override if needed"
  // pattern used elsewhere in this app.
  useEffect(() => {
    if (!chosenVariant) { setPiecesConsumed(''); return; }
    setQtyFulfilled(String(remaining));
    const capacity = variantCapacityMm(chosenVariant, isSheet);
    if (demandAmountMm != null && capacity > 0) {
      setPiecesConsumed(String(Math.ceil((demandAmountMm * remaining) / capacity)));
    } else {
      setPiecesConsumed('1');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceVariantId]);

  const totalNeededMm = demandAmountMm != null ? demandAmountMm * (Number(qtyFulfilled) || 0) : null;
  const totalCapacityMm = chosenVariant ? variantCapacityMm(chosenVariant, isSheet) * (Number(piecesConsumed) || 0) : 0;
  const insufficient = totalNeededMm != null && totalCapacityMm < totalNeededMm;

  const transferMutation = useMutation({
    mutationFn: () => apiRequest('POST', `/api/inventory/transfer-fabrication-material/${request.order._id}`, {
      materialCode: request.material.materialCode,
      sourceVariantId,
      stockPiecesConsumed: Number(piecesConsumed),
      quantityFulfilled: Number(qtyFulfilled),
      leftover: (Number(leftoverLengthValue) > 0 && leftoverLengthUnit && Number(leftoverPieces) > 0 && (!isSheet || (Number(leftoverWidthValue) > 0 && leftoverWidthUnit)))
        ? {
          lengthValue: Number(leftoverLengthValue), lengthUnit: leftoverLengthUnit,
          ...(isSheet ? { widthValue: Number(leftoverWidthValue), widthUnit: leftoverWidthUnit } : {}),
          pieceCount: Number(leftoverPieces),
        }
        : undefined,
      issuedTo: issuedTo || undefined,
    }),
    onSuccess: (res) => {
      transferredToast(toast, res);
      queryClient.invalidateQueries({ queryKey: ['/api/inventory/pending-requests'] });
      onClose();
    },
    onError: (error) => toast({ title: 'Transfer Failed', description: error.message || 'Something went wrong.', variant: 'destructive' }),
  });

  if (!request) return null;
  return (
    <Dialog open={!!request} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Transfer Fabrication Material</DialogTitle>
          <DialogDescription>
            <span className="font-semibold text-slate-800">{request.material.materialName}</span>
            {demandAmountValue != null && demandAmountUnit
              ? <> — needs {demandAmountValue} {demandAmountUnit} × {remaining} piece(s) remaining</>
              : <> — needed size: <span className="font-mono">{formatDims(request.material.bomDimensions)}</span></>}
          </DialogDescription>
        </DialogHeader>
        <div className="py-2 space-y-3">
          <div>
            <label className="text-sm font-medium text-slate-700 mb-1 block">Cut from which stock size?</label>
            {isLoading ? (
              <p className="text-xs text-slate-400 italic">Loading stock sizes…</p>
            ) : variants.length === 0 ? (
              <p className="text-xs text-amber-600">No stock sizes found for this item.</p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto border border-slate-200 rounded-lg p-2">
                {variants.map(v => (
                  <label key={v._id} className={`flex items-center justify-between gap-2 p-2 rounded-md border text-xs cursor-pointer ${sourceVariantId === v._id ? 'border-blue-400 bg-blue-50' : 'border-slate-200'}`}>
                    <span className="flex items-center gap-2">
                      <input type="radio" name="sourceVariant" checked={sourceVariantId === v._id} onChange={() => { setSourceVariantId(v._id); setLeftoverLengthValue(''); setLeftoverLengthUnit(''); setLeftoverWidthValue(''); setLeftoverWidthUnit(''); setLeftoverPieces(''); }} />
                      <span className="font-mono">{formatDims(v.values)}</span>
                      {v.isLeftover && <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-semibold">Leftover</span>}
                    </span>
                    <span className="text-slate-500">Stock: {v.subStock || 0}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {chosenVariant && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Stock Pieces Consumed</label>
                <Input type="number" min="1" max={chosenVariant?.subStock || undefined} value={piecesConsumed} onChange={(e) => setPiecesConsumed(e.target.value)} placeholder="e.g. 1" />
                {Number(piecesConsumed) > (chosenVariant.subStock || 0) && (
                  <p className="text-red-500 text-xs mt-1">Cannot exceed available stock ({chosenVariant.subStock || 0}).</p>
                )}
                {String(sourceVariantId) === String(request.material.dimensionVariantId) && (
                  <StockCheckNote check={request.material.stockCheck} qty={piecesConsumed} />
                )}
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1 block">Quantity Fulfilled</label>
                <Input type="number" min="1" max={remaining || undefined} value={qtyFulfilled} onChange={(e) => setQtyFulfilled(e.target.value)} placeholder="e.g. 2" />
                {Number(qtyFulfilled) > remaining && (
                  <p className="text-red-500 text-xs mt-1">Only {remaining} piece(s) still needed.</p>
                )}
              </div>
            </div>
          )}
          {insufficient && (
            <p className="text-red-500 text-xs">
              Not enough material — {piecesConsumed} stock piece(s) only cover {Math.round(totalCapacityMm)}{isSheet ? 'mm²' : 'mm'}, but {qtyFulfilled} piece(s) need {Math.round(totalNeededMm)}{isSheet ? 'mm²' : 'mm'}.
            </p>
          )}

          {chosenVariant && category && (
            <div className="p-3 border border-amber-200 rounded-lg bg-amber-50/50 space-y-2">
              <label className="text-xs font-semibold text-amber-800 block">
                Leftover After Cutting <span className="text-[10px] text-slate-500 font-normal">(optional — leave blank if nothing usable remains{isSheet ? '; a real offcut is a rectangle, so enter its actual Length and Width' : ''})</span>
              </label>
              <div className={isSheet ? 'grid grid-cols-2 gap-3' : ''}>
                <div>
                  <label className="text-[10px] text-slate-500 uppercase">Length</label>
                  <div className="flex gap-1.5 mt-1">
                    <Input type="number" min="0" className="bg-white h-9" placeholder="0" value={leftoverLengthValue} onChange={(e) => setLeftoverLengthValue(e.target.value)} />
                    <select className="w-28 h-9 border border-slate-200 rounded-md bg-white text-xs px-1.5" value={leftoverLengthUnit} onChange={(e) => setLeftoverLengthUnit(e.target.value)}>
                      <option value="">Select…</option>
                      {LENGTH_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                </div>
                {isSheet && (
                  <div>
                    <label className="text-[10px] text-slate-500 uppercase">Width</label>
                    <div className="flex gap-1.5 mt-1">
                      <Input type="number" min="0" className="bg-white h-9" placeholder="0" value={leftoverWidthValue} onChange={(e) => setLeftoverWidthValue(e.target.value)} />
                      <select className="w-28 h-9 border border-slate-200 rounded-md bg-white text-xs px-1.5" value={leftoverWidthUnit} onChange={(e) => setLeftoverWidthUnit(e.target.value)}>
                        <option value="">Select…</option>
                        {LENGTH_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </div>
                  </div>
                )}
              </div>
              <div className="w-1/3">
                <label className="text-[10px] text-slate-500 uppercase">Pieces</label>
                <Input type="number" min="0" className="mt-1 bg-white h-9" placeholder="0" value={leftoverPieces} onChange={(e) => setLeftoverPieces(e.target.value)} />
              </div>
            </div>
          )}

          <div>
            <label className="text-sm font-medium text-slate-700 mb-1 block">Issued To <span className="text-red-500">*</span> <span className="text-[10px] text-slate-400 font-normal">(who you're physically handing this to)</span></label>
            <Input placeholder="e.g. Ramesh Kumar" value={issuedTo} onChange={(e) => setIssuedTo(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            className="bg-blue-600 hover:bg-blue-700 text-white"
            onClick={() => transferMutation.mutate()}
            disabled={transferMutation.isPending || !sourceVariantId || !piecesConsumed || !qtyFulfilled || !issuedTo.trim() || Number(piecesConsumed) <= 0 || Number(qtyFulfilled) <= 0 || Number(piecesConsumed) > (chosenVariant?.subStock || 0) || Number(qtyFulfilled) > remaining || insufficient}
          >
            {transferMutation.isPending ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
            Confirm Transfer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Fabrication Master materials only — Purchase only ever reorders the
// item's original catalog sizes, never a leftover Store cut themselves (see
// Item.dimensionVariants[].isLeftover) — those aren't a real, repeatable
// vendor SKU.
// Store can check off several catalog sizes at once (e.g. two different
// sheet cuts of the same raw material) and raise ONE consolidated Purchase
// Request covering all of them — the vendor is ultimately paid by weight
// (or whatever Purchase Unit the item uses), not per distinct cut size, so
// this submits one call with a dimensionLines[] breakdown — and since
// 2026-10-09 the server raises ONE REQUEST PER SIZE from it (each size is
// ordered on its own on RFQ/PO, in pieces). Purchase can still add/remove/adjust
// lines later from the same "Send RFQ" form (RFQManagement.jsx) before it's
// actually sent — see server/controllers/purchaseRequestController.js's
// resolveFabricationLines, which both this dialog's preview and the final
// submit share.
function FabricationPurchaseDialog({ request, onClose }) {
  const { toast } = useToast();
  const [selectedVariants, setSelectedVariants] = useState({}); // { [variantId]: qtyString }

  const sourceItemCode = request?.material?.sourceItemCode || request?.material?.materialCode;
  const { data: itemRes, isLoading } = useQuery({
    queryKey: ['item-by-code-for-purchase', sourceItemCode],
    queryFn: () => apiRequest('GET', `/api/items/by-code?code=${encodeURIComponent(sourceItemCode)}`),
    enabled: !!request,
  });
  // A discontinued size is never bought anew (2026-10-28).
  const catalogVariants = (itemRes?.data?.dimensionVariants || []).filter(v => !v.isLeftover && !v.isDiscontinued);

  const toggleVariant = (variantId) => {
    setSelectedVariants(prev => {
      const next = { ...prev };
      if (variantId in next) delete next[variantId];
      else next[variantId] = '1';
      return next;
    });
  };

  const linesPayload = Object.entries(selectedVariants)
    .map(([variantId, qty]) => {
      const variant = catalogVariants.find(v => v._id === variantId);
      return variant ? { values: variant.values, quantity: Number(qty) } : null;
    })
    .filter(Boolean);
  const allQtyValid = linesPayload.length > 0 && linesPayload.every(l => l.quantity > 0);

  const { data: previewRes, isFetching: isPreviewing } = useQuery({
    queryKey: ['preview-fabrication-total', sourceItemCode, JSON.stringify(linesPayload)],
    queryFn: () => apiRequest('POST', '/api/purchase-requests/preview-fabrication-total', {
      materialCode: sourceItemCode,
      lines: linesPayload,
    }),
    enabled: allQtyValid,
  });
  const preview = previewRes?.data;

  const purchaseMutation = useMutation({
    mutationFn: () => apiRequest('POST', '/api/purchase-requests', {
      productName: request.material.materialName,
      materialCode: sourceItemCode,
      itemId: sourceItemCode,
      requestFromDepartment: 'Store',
      source: 'Store',
      priority: 'Medium',
      storeOrderId: request.order._id,
      fabricationDimensionLines: linesPayload,
    }),
    onSuccess: (res) => {
      // Several sizes → the server raises one request per size (2026-10-09).
      toast({ title: res?.requests?.length > 1 ? `${res.requests.length} Purchase Requests Raised` : 'Purchase Request Raised', description: res?.message || 'The purchase request has been submitted successfully.' });
      queryClient.invalidateQueries({ queryKey: ['/api/inventory/pending-requests'] });
      onClose();
    },
    onError: (error) => toast({ title: 'Purchase Request Failed', description: error.message || 'Something went wrong.', variant: 'destructive' }),
  });

  if (!request) return null;
  return (
    <Dialog open={!!request} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ShoppingCart className="h-5 w-5 text-emerald-600" /> Raise Purchase Request</DialogTitle>
          <DialogDescription>
            <span className="font-semibold text-slate-800">{request.material.materialName}</span> (<span className="font-mono">{sourceItemCode}</span>) — check every catalog size you need reordered, with a quantity each. Each size becomes its own purchase request (Purchase orders each size separately).
          </DialogDescription>
        </DialogHeader>
        <div className="py-2 space-y-3">
          <div>
            <label className="text-sm font-medium text-slate-700 mb-1 block">Sizes to Reorder</label>
            {isLoading ? (
              <p className="text-xs text-slate-400 italic">Loading catalog sizes…</p>
            ) : catalogVariants.length === 0 ? (
              <p className="text-xs text-amber-600">No catalog sizes found for this item.</p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto border border-slate-200 rounded-lg p-2">
                {catalogVariants.map(v => {
                  const checked = v._id in selectedVariants;
                  return (
                    <div key={v._id} className={`flex items-center gap-2 p-2 rounded-md border text-xs ${checked ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200'}`}>
                      <label className="flex items-center gap-2 flex-1 cursor-pointer">
                        <input type="checkbox" checked={checked} onChange={() => toggleVariant(v._id)} />
                        <span className="font-mono">{formatDims(v.values)}</span>
                      </label>
                      {checked && (
                        <Input
                          type="number" min="1" placeholder="Qty"
                          className="w-20 h-7 text-xs"
                          value={selectedVariants[v._id]}
                          onChange={(e) => setSelectedVariants(prev => ({ ...prev, [v._id]: e.target.value }))}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {Object.keys(selectedVariants).length > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
              {isPreviewing ? (
                <p className="text-slate-400 italic">Calculating total…</p>
              ) : !allQtyValid ? (
                <p className="text-amber-600">Enter a quantity for every checked size.</p>
              ) : preview ? (
                <>
                  {preview.lines.map((l, i) => (
                    <div key={i} className="flex justify-between text-slate-600">
                      <span className="font-mono">{formatDims(l.values)} × {l.quantity}</span>
                      <span>{l.lineWeightKg != null ? `${l.lineWeightKg} kg` : '—'}</span>
                    </div>
                  ))}
                  <div className="flex justify-between font-bold text-slate-800 border-t border-slate-200 pt-1 mt-1">
                    <span>{preview.isMassUnit ? 'Predicted Total' : 'Total (pieces, review with Purchase)'}</span>
                    <span>
                      {preview.isMassUnit
                        ? `${preview.resolvedQuantity} ${preview.resolvedUnit}`
                        : `${preview.lines.reduce((s, l) => s + l.quantity, 0)} pcs`}
                    </span>
                  </div>
                  {!preview.isMassUnit && (
                    <p className="text-slate-400 italic">
                      This item's Purchase Unit isn't weight-based — Purchase will set the final order amount when sending the RFQ.
                    </p>
                  )}
                </>
              ) : null}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
            onClick={() => purchaseMutation.mutate()}
            disabled={purchaseMutation.isPending || !allQtyValid}
          >
            {purchaseMutation.isPending ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <ShoppingCart className="w-4 h-4 mr-2" />}
            Submit Request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function PendingRequestsTab() {
  const { hasFeatureAccess } = usePermissions();
  const canTransfer = hasFeatureAccess('Store', 'materialTransfers', 'edit');
  const { toast } = useToast();
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [transferQty, setTransferQty] = useState('');
  // Serial number work step 2: the serials / stickers handed over, and whether the pick fits.
  const { runChecked, warningDialog } = useConfirmWarnings();
  const [transferSerials, setTransferSerials] = useState(emptyPick());
  const [serialsOk, setSerialsOk] = useState(true);
  const [transferIssuedTo, setTransferIssuedTo] = useState('');
  const [purchaseRequest, setPurchaseRequest] = useState(null); // { order, material }
  const [purchaseQty, setPurchaseQty] = useState('');
  const [isCartOpen, setIsCartOpen] = useState(false);
  // Fabrication Master materials only — separate dialogs (dimension-variant
  // picker instead of a flat quantity), see FabricationTransferDialog/
  // FabricationPurchaseDialog above.
  const [fabTransferRequest, setFabTransferRequest] = useState(null); // { order, material }
  const [fabPurchaseRequest, setFabPurchaseRequest] = useState(null); // { order, material }
  // Which of the 3 order-kind sub-tabs is active — see `orders` below.
  const [orderKindTab, setOrderKindTab] = useState('SubChildPart');

  const { data: fabricationCategoriesResponse } = useQuery({
    queryKey: ['fabrication-categories'],
    queryFn: () => apiRequest('GET', '/api/fabrication-master/categories'),
  });
  const fabricationCategories = fabricationCategoriesResponse?.data || [];

  // ── LIVE DATABASE-BACKED STAGING QUEUE QUERY ──
  const { data: stagedRes, refetch: refetchStaged } = useQuery({
    queryKey: ['/api/purchase-requests/staged'],
    queryFn: async () => {
      return await apiRequest('GET', '/api/purchase-requests/staged');
    }
  });

  const stagedDatabaseRows = stagedRes?.data || [];

  // Local work-state cloned when modal is opened so edits don't trigger thrashing refetches
  const [editableStagedItems, setEditableStagedItems] = useState([]);

  useEffect(() => {
    if (isCartOpen) {
      setEditableStagedItems(stagedDatabaseRows);
    }
  }, [isCartOpen, stagedDatabaseRows]);

  // ── LIVE REAL-TIME CALCULATION/CONSOLIDATION ENGINE ──
  const consolidatedMap = editableStagedItems.reduce((acc, currentItem) => {
    const code = currentItem.materialCode || 'UNKNOWN';
    if (!acc[code]) {
      acc[code] = {
        productName: currentItem.productName,
        materialCode: code,
        quantity: 0,
        unit: currentItem.unit,
        itemId: currentItem.itemId,
        priority: currentItem.priority || 'Medium',
        source: 'Store'
      };
    }
    acc[code].quantity += Number(currentItem.quantity || 0);
    return acc;
  }, {});

  const consolidatedListForAccounts = Object.values(consolidatedMap);
  const totalStagedIdsToPurge = editableStagedItems.map(item => item._id);

  const updateStagedItemQty = (id, val) => {
    setEditableStagedItems(prev =>
      prev.map(item => item._id === id ? { ...item, quantity: val } : item)
    );
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['/api/inventory/pending-requests'],
    queryFn: async () => {
      return await apiRequest('GET', '/api/inventory/pending-requests');
    }
  });

  // Individual item transfer mutation — plain non-fabrication AND Sheet
  // Metal plan-driven demands share this one dialog/mutation (both are a
  // flat "how many" transfer with no stock-cutting decision), just hitting
  // different endpoints since the stock they deduct lives in different
  // places on the Item (flat qty vs dimensionVariants[].subStock).
  const transferMutation = useMutation({
    mutationFn: async ({ orderId, materialCode, quantityToTransfer, fabricationCategory, issuedTo, serials }) => {
      // Any flat (no-specific-cut) fabrication demand — Sheet Metal
      // plan-driven OR a length-fabrication group from Production's "Issue
      // Material" — goes through the same flat-pieces endpoint (broadened
      // this session to cover both, see inventoryController.js's
      // transferSheetMetalPlanToProduction). A per-cut fabrication demand
      // never reaches this modal at all (handleTransferClick routes those
      // to FabricationTransferDialog instead).
      const endpoint = fabricationCategory
        ? `/api/inventory/transfer-sheet-metal/${orderId}`
        : `/api/inventory/transfer-material/${orderId}`;
      return runChecked((acknowledgeWarnings) => apiRequest('POST', endpoint, {
        materialCode,
        quantityToTransfer: Number(quantityToTransfer),
        issuedTo: issuedTo || undefined,
        acknowledgeWarnings,
        ...(serials ? { unitIds: serials.unitIds, labelIds: serials.labelIds } : {}),
      }));
    },
    onSuccess: (res) => {
      if (!res) return; // Store went back to pick
      transferredToast(toast, res);
      setSelectedRequest(null);
      setTransferQty('');
      setTransferIssuedTo('');
      setTransferSerials(emptyPick());
      queryClient.invalidateQueries({ queryKey: ['/api/inventory/pending-requests'] });
    },
    onError: (error) => {
      toast({
        title: "Transfer Failed",
        description: error.message || "Something went wrong.",
        variant: "destructive"
      });
    }
  });

  // ── UPDATED BULK TRANSFER MUTATION (SYNCED WITH DB STAGING) ──
  const bulkTransferMutation = useMutation({
    mutationFn: async (orderDbId) => {
      return await apiRequest('POST', `/api/inventory/bulk-transfer/${orderDbId}`);
    },
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['/api/inventory/pending-requests'] });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-requests/staged'] });

      if (response.shortfallsCount > 0) {
        toast({
          title: "Bulk Transfer Handled",
          description: `${response.shortfallsCount} item shortfalls sync'd to your global database queue.`,
        });
      } else {
        toast({
          title: "Bulk Transfer Success",
          description: "All requested materials for this order have been fully transferred.",
        });
      }

      if (response.skippedFabricationCount > 0) {
        toast({
          title: "Fabrication Materials Need Manual Transfer",
          description: `${response.skippedFabricationCount} fabrication material(s) need Store to pick a stock size — use the Transfer button on those rows individually.`,
        });
      }
      // Serial number work step 2: lines with tracked serial numbers in stock need the pick.
      if (response.skippedSerialLines?.length > 0) {
        toast({
          title: "Serial Numbers Needed",
          description: `${response.skippedSerialLines.join(', ')} — pick the serial numbers: use the Transfer button on ${response.skippedSerialLines.length === 1 ? 'that row' : 'those rows'}.`,
        });
      }
    },
    onError: (error) => {
      toast({
        title: "Bulk Transfer Failed",
        description: error.message || "Failed to process bulk transfer.",
        variant: "destructive"
      });
    }
  });

  // Individual purchase request mutation
  const purchaseMutation = useMutation({
    mutationFn: async ({ productName, materialCode, quantity, unit, storeOrderId, itemId }) => {
      return await apiRequest('POST', '/api/purchase-requests', {
        productName,
        materialCode,
        quantity: Number(quantity),
        unit,
        requestFromDepartment: 'Store',
        source: 'Store',
        priority: 'Medium',
        storeOrderId,
        itemId
      });
    },
    onSuccess: () => {
      toast({
        title: 'Purchase Request Raised',
        description: 'The purchase request has been submitted successfully.',
      });
      setPurchaseRequest(null);
      setPurchaseQty('');
      queryClient.invalidateQueries({ queryKey: ['/api/inventory/pending-requests'] });
    },
    onError: (error) => {
      toast({
        title: 'Purchase Request Failed',
        description: error.message || 'Something went wrong.',
        variant: 'destructive',
      });
    },
  });

  // ── UPDATED BULK PURCHASE MUTATION (CONSOLIDATED PAYLOAD DETACHMENT) ──
  const bulkPurchaseMutation = useMutation({
    mutationFn: async ({ finalItems, stagedIds }) => {
      return await apiRequest('POST', '/api/purchase-requests/bulk-purchase', {
        items: finalItems,
        stagedIds: stagedIds
      });
    },
    onSuccess: () => {
      toast({
        title: "Bulk Purchases Submitted",
        description: "All consolidated procurement requests have been successfully sent to Accounts.",
      });
      setIsCartOpen(false);
      queryClient.invalidateQueries({ queryKey: ['/api/inventory/pending-requests'] });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-requests/staged'] });
    },
    onError: (error) => {
      toast({
        title: "Bulk Purchase Failed",
        description: error.message || "Something went wrong submitting requests.",
        variant: "destructive"
      });
    }
  });

  const handleTransferClick = (order, material) => {
    // Two fabrication demand shapes skip the per-cut dimension-variant
    // dialog entirely and use the flat "how many" dialog instead (same as a
    // plain non-fabrication transfer, just a different endpoint — see
    // handleConfirmTransfer): Sheet Metal plan-driven demands
    // (material.sheetMetalPlanId set — R&D's plan already decided
    // everything), and length-fabrication group demands from Production's
    // "Issue Material" (bomMaterialGroupsService.js — already combined into
    // a flat whole-pieces count, bomDimensions left empty since there's no
    // specific per-cut size left to track). Both share the same tell: no
    // per-cut bomDimensions populated.
    const hasSpecificCut = material.bomDimensions && Object.keys(material.bomDimensions).length > 0;
    if (material.fabricationCategory && hasSpecificCut) {
      setFabTransferRequest({ order, material });
      return;
    }
    const remainingToTransfer = (material.quantity || 0) - (material.transferredQuantity || 0);
    setTransferQty(remainingToTransfer > 0 ? remainingToTransfer.toString() : '');
    setSelectedRequest({ order, material });
  };

  const handlePurchaseClick = (order, material) => {
    if (material.fabricationCategory) {
      setFabPurchaseRequest({ order, material });
      return;
    }
    const remaining = (material.quantity || 0) - (material.transferredQuantity || 0);
    setPurchaseQty(remaining > 0 ? remaining.toString() : '');
    setPurchaseRequest({ order, material });
  };

  const handleConfirmPurchase = () => {
    if (!purchaseRequest || !purchaseQty || isNaN(purchaseQty) || Number(purchaseQty) <= 0) return;
    purchaseMutation.mutate({
      productName: purchaseRequest.material.materialName,
      materialCode: purchaseRequest.material.materialCode,
      quantity: purchaseQty,
      unit: purchaseRequest.material.unit,
      storeOrderId: purchaseRequest.order._id,
      itemId: purchaseRequest.material.materialCode
    });
  };

  const handleConfirmTransfer = () => {
    if (!selectedRequest || !transferQty || isNaN(transferQty) || Number(transferQty) <= 0) return;

    const remainingToTransfer = (selectedRequest.material.quantity || 0) - (selectedRequest.material.transferredQuantity || 0);
    if (Number(transferQty) > remainingToTransfer) {
      toast({
        title: "Validation Error",
        description: "Cannot transfer more than the requested amount.",
        variant: "destructive"
      });
      return;
    }

    transferMutation.mutate({
      orderId: selectedRequest.order._id,
      materialCode: selectedRequest.material.materialCode,
      quantityToTransfer: transferQty,
      fabricationCategory: selectedRequest.material.fabricationCategory,
      issuedTo: transferIssuedTo,
      serials: selectedRequest.material.fabricationCategory ? null : transferSerials,
    });
  };

  const orders = data?.data || [];
  // Split into 3 sub-tabs by order kind — purely a client-side filter over
  // the same already-fetched list (the backend already returns every kind
  // unfiltered, and none of the transfer endpoints branch on orderKind
  // either — see getPendingRequests/transferMaterialToProduction and
  // siblings). Child Part and Machine sub-tabs show exactly today's
  // existing behavior, just scoped to their own kind; only Sub Child Part
  // is new here, and needs nothing different on the transfer mechanics.
  const ORDER_KIND_TABS = [
    ['SubChildPart', 'Sub Child Part'],
    ['ChildPart', 'Child Part'],
    ['Machine', 'Machine'],
  ];
  const ordersByKind = ORDER_KIND_TABS.reduce((acc, [kind]) => {
    acc[kind] = orders.filter(o => (o.orderKind || 'Machine') === kind);
    return acc;
  }, {});
  const visibleOrders = ordersByKind[orderKindTab] || [];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-semibold text-slate-800">Pending Material Transfers</h2>
          <p className="text-sm text-slate-500">Fulfill material requests from production orders.</p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => setIsCartOpen(true)}
            className="relative border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100/80 transition-all font-medium"
          >
            <ShoppingCart className="h-4 w-4 mr-2 text-amber-600" />
            Bulk Purchase Queue
            {stagedDatabaseRows.length > 0 && (
              <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center border-2 border-white shadow-sm animate-pulse">
                {stagedDatabaseRows.length}
              </span>
            )}
          </Button>

          <Button variant="outline" onClick={() => refetch()} className="bg-white">
            <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        {ORDER_KIND_TABS.map(([kind, label]) => (
          <Button
            key={kind}
            size="sm"
            variant={orderKindTab === kind ? 'default' : 'outline'}
            onClick={() => setOrderKindTab(kind)}
            className={orderKindTab === kind ? 'bg-blue-600 hover:bg-blue-700' : 'bg-white'}
          >
            {label} ({ordersByKind[kind]?.length || 0})
          </Button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12 text-slate-400">
          <RefreshCw className="h-8 w-8 animate-spin text-blue-500" />
        </div>
      ) : isError ? (
        <div className="bg-red-50 text-red-600 p-6 rounded-xl border border-red-100 text-center">
          Failed to load pending requests.
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 shadow-sm">
          <CheckCircle2 className="h-12 w-12 mx-auto text-emerald-400 mb-4" />
          <p className="text-lg font-medium text-slate-700">All Caught Up!</p>
          <p className="text-sm">There are no pending material requests at the moment.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {visibleOrders.map(order => (
            <Card key={order._id} className="border-slate-200 shadow-sm overflow-hidden">
              <CardHeader className="bg-blue-50/50 border-b border-slate-100 pb-4">
                <div className="flex justify-between items-start">
                  <div className="space-y-1">
                    <CardTitle className="text-lg text-slate-800 flex items-center gap-2">
                      <Hash className="h-5 w-5 text-blue-500" />
                      Production Order: {order.orderId || order._id}
                    </CardTitle>
                    <div className="flex items-center gap-2 text-sm text-slate-500 flex-wrap">
                      <span className="font-medium text-blue-700 bg-blue-100/50 px-2 rounded-md">
                        {order.machineCode} - {productLabel({ name: order.machineName, variant: order.machineVariant })}
                      </span>
                      {order.orderKind === 'ChildPart' && (
                        <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                          Child Part
                        </span>
                      )}
                      {order.orderKind === 'SubChildPart' && (
                        <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                          Sub Child Part
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {canTransfer && (
                      <Button
                        size="sm"
                        className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors"
                        disabled={bulkTransferMutation.isPending}
                        onClick={() => bulkTransferMutation.mutate(order._id)}
                      >
                        <ListChecks className="w-4 h-4 mr-1.5" />
                        Bulk Transfer Card
                      </Button>
                    )}

                    <div className="text-sm text-slate-500 flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm">
                      <Calendar className="h-4 w-4 text-slate-400" />
                      Requested: {format(new Date(order.createdAt), 'MMM dd, yyyy')}
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-sm text-left">
                  <thead className="bg-white border-b border-slate-100 text-slate-500">
                    <tr>
                      <th className="px-6 py-3 font-semibold">Material</th>
                      <th className="px-6 py-3 font-semibold">Requested Qty</th>
                      <th className="px-6 py-3 font-semibold">Transferred So Far</th>
                      <th className="px-6 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {order.pendingMaterials.map(mat => (
                      <tr key={mat._id} className="hover:bg-slate-50/50">
                        <td className="px-6 py-4">
                          <div className="font-medium text-slate-800 flex items-center gap-1.5">
                            {mat.materialName}
                            {mat.isSubChildPart && (
                              <span className="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-semibold">Sub Child Part</span>
                            )}
                            {mat.isChildPart && (
                              <span className="px-1.5 py-0.5 rounded-full bg-teal-100 text-teal-700 text-[10px] font-semibold">Child Part</span>
                            )}
                            {mat.sheetMetalPlanId ? (
                              <span className="px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 text-[10px] font-semibold">Sheet Metal — flat sheets</span>
                            ) : mat.fabricationCategory && !(mat.bomDimensions && Object.keys(mat.bomDimensions).length > 0) ? (
                              <span className="px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 text-[10px] font-semibold">Fabrication — flat pieces</span>
                            ) : mat.fabricationCategory && (
                              <span className="px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 text-[10px] font-semibold">Fabrication</span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 font-mono">{mat.sourceItemCode || mat.materialCode}</div>
                          <StockCheckNote check={mat.stockCheck} compact />
                          {mat.fabricationCategory && mat.bomDimensions && Object.keys(mat.bomDimensions).length > 0 && (
                            <div className="text-[10px] text-slate-400 mt-0.5">Cut: {formatDims(mat.bomDimensions)}</div>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <span className="font-semibold text-slate-700">{mat.quantity} {mat.fabricationCategory ? 'pcs' : mat.unit}</span>
                        </td>
                        <td className="px-6 py-4 text-slate-500">
                          {mat.transferredQuantity || 0} {mat.fabricationCategory ? 'pcs' : mat.unit}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {canTransfer && (
                              <Button
                                size="sm"
                                className="bg-blue-600 hover:bg-blue-700 text-white"
                                onClick={() => handleTransferClick(order, mat)}
                              >
                                <Send className="w-4 h-4 mr-2" />
                                Transfer
                              </Button>
                            )}
                            {canTransfer && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                                onClick={() => handlePurchaseClick(order, mat)}
                              >
                                <ShoppingCart className="w-4 h-4 mr-2" />
                                Purchase
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* ── MODAL BOX OVERLAY DIALOG FOR BULK PROCUREMENT CONFIRMATION ── */}
      <Dialog open={isCartOpen} onOpenChange={setIsCartOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col p-6">
          <DialogHeader>
            <DialogTitle className="text-xl text-slate-800 flex items-center gap-2">
              <ShoppingCart className="h-5 w-5 text-amber-600" />
              Review Bulk Procurement Staging List
            </DialogTitle>
            <DialogDescription>
              Review shortfalls generated from stock deficits. Adjust quantities in the granular queue below. They will automatically consolidate at the bottom before dispatch.
            </DialogDescription>
          </DialogHeader>

          {/* SECTION A: SCROLLABLE TOP LIST - INDIVIDUAL DEFICIT BREAKDOWNS */}
          <div className="flex-1 overflow-y-auto max-h-[35vh] border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/50 p-2 space-y-1 my-2 shadow-inner">
            <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase px-3 py-1">Originating Staging Queue Lines</div>
            {editableStagedItems.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-sm italic">
                No shortfalls currently staged in the bulk queue list.
              </div>
            ) : (
              editableStagedItems.map((item) => (
                <div key={item._id} className="p-3 bg-white rounded-lg border border-slate-100 flex items-center justify-between shadow-sm transition-all">
                  <div className="space-y-0.5 pr-4">
                    <p className="font-semibold text-xs text-slate-800">{item.productName}</p>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                      <span>Code: {item.materialCode}</span>
                      {item.productionOrderId && (
                        <span className="bg-blue-50 px-1 rounded text-[10px] text-blue-600">
                          Order: {item.productionOrderId}
                        </span>
                      )}
                      {item.storeOrderId && (
                        <span className="bg-slate-100 px-1 rounded text-[10px] text-slate-500">
                          Staged By: {item.stagedBy}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Input
                      type="number"
                      className="w-24 h-8 text-right text-xs bg-white border-slate-300"
                      value={item.quantity}
                      min="0"
                      onChange={(e) => updateStagedItemQty(item._id, e.target.value)}
                    />
                    <span className="text-xs font-medium text-slate-400 w-10 text-left">{item.unit}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* SECTION B: DYNAMIC LIVE AGGREGATED SUMMARY BAR AT BOTTOM */}
          <div className="bg-amber-50/40 p-4 rounded-xl border border-amber-100">
            <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <ListChecks className="h-4 w-4 text-amber-600" />
              Consolidated Accounts Dispatch Summary
            </div>
            <div className="max-h-[18vh] overflow-y-auto space-y-1.5 pr-1">
              {consolidatedListForAccounts.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-1">No combined rows to process.</p>
              ) : (
                consolidatedListForAccounts.map((combinedItem) => (
                  <div key={combinedItem.materialCode} className="flex justify-between items-center bg-white border border-amber-100/70 p-2.5 rounded-lg shadow-sm">
                    <div>
                      <span className="text-xs font-bold text-slate-700">{combinedItem.productName}</span>
                      <span className="text-[10px] font-mono text-slate-400 ml-2">({combinedItem.materialCode})</span>
                    </div>
                    <div className="text-xs font-semibold text-amber-700 bg-amber-100/60 px-2.5 py-1 rounded-md">
                      Combined Total: {combinedItem.quantity} {combinedItem.unit}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <DialogFooter className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => setIsCartOpen(false)}>Keep Staged</Button>
            {canTransfer && (
              <Button
                className="bg-amber-600 hover:bg-amber-700 text-white shadow-sm font-medium text-xs h-9"
                disabled={consolidatedListForAccounts.length === 0 || bulkPurchaseMutation.isPending}
                onClick={() => bulkPurchaseMutation.mutate({
                  finalItems: consolidatedListForAccounts,
                  stagedIds: totalStagedIdsToPurge
                })}
              >
                {bulkPurchaseMutation.isPending ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                Dispatch Clean Requests ({consolidatedListForAccounts.length})
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Standalone Transfer Modal View */}
      {warningDialog}
      <Dialog open={!!selectedRequest} onOpenChange={(open) => { if (!open) { setSelectedRequest(null); setTransferIssuedTo(''); setTransferSerials(emptyPick()); setSerialsOk(true); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transfer Material to Production</DialogTitle>
            <DialogDescription>
              Transferring <span className="font-semibold text-slate-800">{selectedRequest?.material.materialName}</span> for order <span className="font-mono text-slate-800">{selectedRequest?.order.orderId || selectedRequest?.order._id}</span>.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-700 mb-1 block">
                Quantity to Transfer ({selectedRequest?.material.unit})
              </label>
              <Input
                type="number"
                value={transferQty}
                onChange={(e) => setTransferQty(e.target.value)}
                placeholder="Enter quantity"
                autoFocus
                min="1"
                max={selectedRequest ? (selectedRequest.material.quantity || 0) - (selectedRequest.material.transferredQuantity || 0) : undefined}
              />
              {selectedRequest && Number(transferQty) > ((selectedRequest.material.quantity || 0) - (selectedRequest.material.transferredQuantity || 0)) && (
                <p className="text-red-500 text-xs mt-1">Cannot exceed remaining requested quantity.</p>
              )}
              <StockCheckNote check={selectedRequest?.material.stockCheck} qty={transferQty} />
            </div>
            {selectedRequest && !selectedRequest.material.fabricationCategory && (
              <SerialPicker
                mode="stock"
                itemCode={selectedRequest.material.sourceItemCode || selectedRequest.material.materialCode}
                qty={transferQty}
                value={transferSerials}
                onChange={setTransferSerials}
                onValidity={(ok) => setSerialsOk(ok)}
              />
            )}
            <div>
              <label className="text-sm font-medium text-slate-700 mb-1 block">Issued To <span className="text-red-500">*</span> <span className="text-[10px] text-slate-400 font-normal">(who you're physically handing this to)</span></label>
              <Input placeholder="e.g. Ramesh Kumar" value={transferIssuedTo} onChange={(e) => setTransferIssuedTo(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setSelectedRequest(null); setTransferIssuedTo(''); }}>Cancel</Button>
            <Button
              className="bg-blue-600 hover:bg-blue-700 text-white"
              onClick={handleConfirmTransfer}
              disabled={
                transferMutation.isPending ||
                !transferQty ||
                Number(transferQty) <= 0 ||
                !transferIssuedTo.trim() ||
                (!selectedRequest?.material.fabricationCategory && !serialsOk) ||
                (selectedRequest && Number(transferQty) > ((selectedRequest.material.quantity || 0) - (selectedRequest.material.transferredQuantity || 0)))
              }
            >
              {transferMutation.isPending ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
              Confirm Transfer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Standalone Purchase Modal View */}
      <Dialog open={!!purchaseRequest} onOpenChange={(open) => !open && setPurchaseRequest(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShoppingCart className="h-5 w-5 text-emerald-600" />
              Raise Purchase Request
            </DialogTitle>
            <DialogDescription>
              Requesting purchase of <span className="font-semibold text-slate-800">{purchaseRequest?.material.materialName}</span>{' '}
              (<span className="font-mono text-slate-700">{purchaseRequest?.material.materialCode}</span>).
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <label className="text-sm font-medium text-slate-700 mb-1 block">
              Quantity to Purchase ({purchaseRequest?.material.unit})
            </label>
            <Input
              type="number"
              value={purchaseQty}
              onChange={(e) => setPurchaseQty(e.target.value)}
              placeholder="Enter quantity"
              autoFocus
              min="1"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPurchaseRequest(null)}>Cancel</Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={handleConfirmPurchase}
              disabled={
                purchaseMutation.isPending ||
                !purchaseQty ||
                Number(purchaseQty) <= 0
              }
            >
              {purchaseMutation.isPending
                ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                : <ShoppingCart className="w-4 h-4 mr-2" />}
              Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <FabricationTransferDialog
        request={fabTransferRequest}
        categories={fabricationCategories}
        onClose={() => setFabTransferRequest(null)}
      />
      <FabricationPurchaseDialog
        request={fabPurchaseRequest}
        onClose={() => setFabPurchaseRequest(null)}
      />
    </div>
  );
}