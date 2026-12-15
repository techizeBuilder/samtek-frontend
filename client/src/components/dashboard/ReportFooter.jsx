// Feature 56 (14 Dec 2026): the line under a report and at the end of its CSV: when it was made, for which dates, with
// which filters, from what data. Used by the Sales Funnel (report tab) and Campaigns.
// docs: server/docs/client-features-2026-12/56-valid-leads-report-footer-logic.md (decision E)
import React from "react";

const TZ = { timeZone: "Asia/Kolkata" };
const day = (d) => new Date(d).toLocaleDateString("en-IN", { ...TZ, day: "numeric", month: "short", year: "numeric" });
const time = (d) => new Date(d).toLocaleTimeString("en-IN", { ...TZ, hour: "numeric", minute: "2-digit", hour12: true });

/**
 * The line. at: when the figures were loaded; period: { start, end } the server used; filters: [[name, value]], the
 * empty ones are left out.
 */
export function reportFooterText({ at, period, filters = [] }) {
  const from = period?.start ? day(period.start) : "", to = period?.end ? day(period.end) : "";
  const on = filters.filter(([, v]) => v).map(([k, v]) => (v === true ? k : `${k} ${v}`));
  return [
    `Generated ${day(at || Date.now())}, ${time(at || Date.now())} IST`,
    from ? `Period: ${from === to ? from : `${from} – ${to}`}` : "",
    `Filters: ${on.length ? on.join(", ") : "none"}`,
    "Source of data: ERP leads",
  ].filter(Boolean).join(" · ");
}

export default function ReportFooter(props) {
  return <p className="border-t border-gray-100 pt-2 text-[11px] text-gray-500">{reportFooterText(props)}</p>;
}
