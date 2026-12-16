// Feature 68 (16 Dec 2026): a product or plant in two rows — the Product Name, with the Variant under it (a plant: its
// Production). Each row is cut with "…" when long and shown whole on hover. No variant → one row.
//   <ProductName item={product} />                         a product (variant from item.variant / machineDetails.variant)
//   <ProductName plant={plant} />                          a plant (its Production under the name)
//   <ProductName name={o.machineName} variant={o.machineVariant} />   a record that copied the name (slice 2)
// The one-line text for dropdowns and messages is lib/productLabel.js.
import React from 'react';
import { variantOf } from '@/lib/productLabel';

export default function ProductName({ item, plant, name: nameProp, variant: variantProp, className = '', nameClassName = 'font-medium text-gray-900', subClassName = 'text-xs text-gray-500' }) {
  const name = String(nameProp ?? (plant || item)?.name ?? '').trim();
  const sub = plant ? String(plant.productionRate || '').trim() : String(variantProp ?? variantOf(item) ?? '').replace(/\s+/g, ' ').trim();
  return (
    <span className={`flex min-w-0 flex-col leading-tight ${className}`}>
      <span className={`truncate ${nameClassName}`} title={name}>{name || '—'}</span>
      {sub && <span className={`truncate ${subClassName}`} title={sub}>{sub}</span>}
    </span>
  );
}
