// The dashboards' shared parts (feature 44, 5 Dec 2026): moved out of the Company Admin's dashboard (feature 42) so
// the Production Dashboard looks and explains itself the same way.
//   InfoTip   — the ⓘ: "how it's worked out", English / Hinglish, the language remembered
//   ActionCard — one "needs you" queue: count, oldest age (red after 3 days), a link when the person may open it
//   Tile, Change — a figure with its ▲ / ▼ against the period before
//   Banner, PeriodSelect, PERIOD_LABEL, daysSince, ageText
import React, { useState } from "react";
import { Link } from "wouter";
import { Info, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const LANG_KEY = "samtek.dashboardLang";
const OLD_LANG_KEY = "samtek.caDashboardLang"; // the Company Admin's choice before the kit (2 Dec)

export const daysSince = (d) => (d ? Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86400000)) : null);
export const ageText = (d) => { const a = daysSince(d); return a == null ? "" : a === 0 ? "today" : `${a} day${a === 1 ? "" : "s"}`; };
export const PERIOD_LABEL = { month: "This month", lastMonth: "Last month", "3m": "Last 3 months", year: "This year" };

function readLang() {
  try { return (localStorage.getItem(LANG_KEY) || localStorage.getItem(OLD_LANG_KEY)) === "hi" ? 1 : 0; } catch { return 0; }
}

/** The ⓘ. `text` = [English, Hinglish]. */
export function InfoTip({ text }) {
  const [lang, setLang] = useState(readLang);
  const pick = (l) => { setLang(l); try { localStorage.setItem(LANG_KEY, l ? "hi" : "en"); } catch { /* private window */ } };
  if (!text) return null;
  // Many cards are links. The wrapper stops a click on the ⓘ (or inside its box, which React bubbles through the
  // portal) from following the card's link, after the trigger has opened the box. preventDefault on the button
  // itself would stop Radix from opening it, so it sits on the wrapper.
  const stay = (e) => { e.preventDefault(); e.stopPropagation(); };
  return (
    <span className="inline-flex" onClick={stay} onDoubleClick={(e) => e.stopPropagation()}>
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" aria-label="How it's worked out" className="rounded-full text-gray-500 hover:text-gray-800">
            <Info className="h-4 w-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-72 text-xs leading-relaxed">
          <div className="mb-2 flex gap-1">
            {["English", "Hinglish"].map((l, i) => (
              <button key={l} type="button" onClick={() => pick(i)} className={`rounded px-2 py-0.5 ${lang === i ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"}`}>{l}</button>
            ))}
          </div>
          <p className="text-gray-700">{text[lang]}</p>
        </PopoverContent>
      </Popover>
    </span>
  );
}

/** One queue that needs the person. No `href` (they can't open its page): the card shows the count, no link. */
export function ActionCard({ label, icon: Icon, href, count, oldestAt, sub, text }) {
  const age = daysSince(oldestAt);
  const zero = !count;
  const body = (
    <>
      <div className={`rounded-lg p-2 ${zero ? "bg-gray-100 text-gray-400" : "bg-amber-50 text-amber-600"}`}><Icon className="h-5 w-5" /></div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className={`truncate text-sm font-medium ${zero ? "text-gray-400" : "text-gray-800"}`}>{label}</p>
          <InfoTip text={text} />
        </div>
        <p className={`text-2xl font-bold ${zero ? "text-gray-300" : "text-gray-900"}`}>{count}</p>
        {!zero && sub && <p className="text-xs text-gray-500">{sub}</p>}
        {!zero && age != null && (
          <p className={`text-xs ${age > 3 ? "font-medium text-red-600" : "text-gray-500"}`}>oldest {ageText(oldestAt)}</p>
        )}
      </div>
    </>
  );
  const cls = `flex items-start gap-3 rounded-xl border p-4 ${zero ? "border-gray-100 bg-gray-50/60" : "border-amber-200 bg-white"}`;
  return href
    ? <Link href={href} className={`group ${cls} transition-shadow hover:shadow-md`}>{body}</Link>
    : <div className={cls}>{body}</div>;
}

/** "N things need you" / "All clear". */
export function Banner({ total, loading, waitingText, clearText }) {
  if (loading) return <div className="h-12 animate-pulse rounded-xl bg-gray-100" />;
  return total ? (
    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
      <AlertTriangle className="h-5 w-5" /><p className="font-semibold">{waitingText(total)}</p>
    </div>
  ) : (
    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-800">
      <CheckCircle2 className="h-5 w-5" /><p className="font-semibold">{clearText}</p>
    </div>
  );
}

const TONES = { blue: "bg-blue-50 text-blue-600", green: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600", purple: "bg-purple-50 text-purple-600", red: "bg-red-50 text-red-600", slate: "bg-slate-100 text-slate-600" };

// F23 (24 Dec 2026): good = "up" (default: a rise is green), "down" (a cost: a rise is red) or "none" (grey either way).
export function Tile({ text, icon: Icon, title, value, sub, tone = "blue", change = undefined, points = false, good = "up", onDoubleClick = undefined, href = undefined }) {
  const body = (
    <div className="flex h-full items-start gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm" onDoubleClick={onDoubleClick}>
      <div className={`rounded-lg p-2 ${TONES[tone]}`}><Icon className="h-5 w-5" /></div>
      <div className="min-w-0 select-none">
        <div className="flex items-center gap-1.5"><p className="text-sm text-gray-500">{title}</p><InfoTip text={text} /></div>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        {change !== undefined && <Change value={change} points={points} good={good} />}
        {sub && <p className="text-xs text-gray-500">{sub}</p>}
      </div>
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

/** ▲ / ▼ against the same stretch of the period before; "—" when there's nothing to compare with. */
export function Change({ value, points = false, good = "up" }) {
  if (value == null) return <p className="text-xs text-gray-400">— vs before</p>;
  const up = value > 0, flat = value === 0;
  const better = good === "down" ? !up : up; // F23: for a cost, going down is the good news
  return (
    <p className={`text-xs font-medium ${flat || good === "none" ? "text-gray-500" : better ? "text-emerald-600" : "text-red-600"}`}>
      {flat ? "=" : up ? "▲" : "▼"} {Math.abs(value)}{points ? " pts" : "%"} <span className="font-normal text-gray-400">vs before</span>
    </p>
  );
}

export function PeriodSelect({ value, onChange }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Period" className="h-8 rounded-md border border-gray-300 bg-white px-2 text-sm">
      {Object.entries(PERIOD_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
}
