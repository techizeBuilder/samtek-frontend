// Feature 57 (14 Dec 2026): the Money strip on the lead card: quotation → order → billed → collected.
// The server sends lead.money only to those who may see it (services/leads/leadMoney.js), and only for a lead with a
// quotation, an order or a payment. No quotation amount and no order total: both hold the cash part.
// docs: server/docs/client-features-2026-12/57-lead-money-strip-logic.md
import React from 'react';
import { InfoTip } from '@/components/dashboard/DashboardKit';

const inr = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;
const day = (d) => new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
const TIP = [
  'Order = Bill + GST from the Sales Order Form. Billed = the Pakka bills of the order. Collected = payments verified by Accounts. To collect = Billed − Collected (never below 0). Cash is never included in the order and billed amounts, and the quotation amount is not shown.',
  'Order = Sales Order Form ka Bill + GST. Billed = order ke Pakka bill. Collected = Accounts ke verify kiye payment. To collect = Billed − Collected (0 se kam nahi). Order aur billed amount mein cash kabhi nahi juda, aur quotation ka amount nahi dikhaya jaata.',
];

function Step({ label, reached, children }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <span className="text-gray-400">{label}</span>
      <span className={reached ? 'font-semibold text-gray-800' : 'text-gray-400'}>{children}</span>
    </span>
  );
}
const Arrow = () => <span className="text-gray-300" aria-hidden="true">→</span>;

export default function LeadMoney({ lead }) {
  const m = lead?.money;
  if (!m) return null;
  const q = m.quotation, o = m.order;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-gray-50 px-4 py-2 text-xs">
      <Step label="Quotation" reached={!!q}>{q ? `sent${q.last ? ` ${day(q.last)}` : ''}${q.count > 1 ? ` (${q.count} sent)` : ''}` : 'Not sent'}</Step>
      <Arrow />
      <Step label="Order" reached={!!o}>{o ? `${o.code}${o.more ? ` +${o.more} more` : ''}${o.value != null ? ` · ${inr(o.value)}` : ''}` : 'No order'}</Step>
      <Arrow />
      <Step label="Billed" reached={m.billed != null}>{m.billed != null ? inr(m.billed) : 'Not billed'}</Step>
      <Arrow />
      <Step label="Collected" reached={m.collected > 0}>{inr(m.collected)}</Step>
      {m.toCollect > 0 && <span className="whitespace-nowrap text-amber-700">· {inr(m.toCollect)} to collect</span>}
      {m.waiting > 0 && <span className="whitespace-nowrap text-gray-500">+ {inr(m.waiting)} waiting for Accounts</span>}
      <InfoTip text={TIP} />
    </div>
  );
}
