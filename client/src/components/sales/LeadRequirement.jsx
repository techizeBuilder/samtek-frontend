// The lead card's requirement line + the website-form details (5 Dec 2026).
// - The requirement stays one line on the card; hover shows it all, a click (or "View full") opens it in a window.
// - The website form's own fields (capacity, budget, purchase timeline, industry; server: receiveWebsiteWebhook) show
//   as small labels under it when the lead has them, and in the window. They were saved but never shown.
import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const DEFAULT_TEXT = "I'm interested in buying this product. Kindly send us the details.";
const LONG = 110; // about one card line: past this the text is cut, so "View full" shows

export const ENQUIRY_FIELDS = [
  { key: "capacity", label: "Capacity" },
  { key: "budget", label: "Budget" },
  { key: "purchaseTimeline", label: "Purchase timeline" },
  { key: "industry", label: "Industry" },
];

export default function LeadRequirement({ lead }) {
  const [open, setOpen] = useState(false);
  const text = (lead.describeRequirements || "").trim() || DEFAULT_TEXT;
  const details = ENQUIRY_FIELDS.filter((f) => String(lead[f.key] || "").trim());
  const long = text.length > LONG;

  return (
    <>
      <div className="mt-1 flex items-baseline gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          title={text}
          className="min-w-0 flex-1 text-left text-xs text-gray-500 line-clamp-1 hover:text-gray-700"
        >
          {text}
        </button>
        {long && (
          <button type="button" onClick={() => setOpen(true)} className="shrink-0 text-xs font-medium text-blue-600 hover:underline">
            View full
          </button>
        )}
      </div>
      {details.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {details.map((f) => (
            <span key={f.key} className="inline-flex max-w-full items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] text-gray-600">
              <span className="text-gray-400">{f.label}:</span>
              <span className="truncate font-medium text-gray-700">{lead[f.key]}</span>
            </span>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{lead.productRequired || "Requirement"}</DialogTitle>
            <DialogDescription>
              {lead.leadCode ? `${lead.leadCode} · ` : ""}{lead.contactPerson || lead.companyName || ""}{lead.source ? ` · ${lead.source}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Requirement</p>
              <p className="mt-1 max-h-72 overflow-y-auto whitespace-pre-wrap break-words text-sm text-gray-800">{text}</p>
            </div>
            {details.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">From the enquiry form</p>
                <dl className="mt-1 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
                  {details.map((f) => (
                    <React.Fragment key={f.key}>
                      <dt className="text-gray-500">{f.label}</dt>
                      <dd className="break-words text-gray-800">{lead[f.key]}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
