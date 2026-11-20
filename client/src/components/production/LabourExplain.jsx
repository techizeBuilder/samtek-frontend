// Stage 6 (2026-11-12): how the labour on a BOM is worked out, in English or
// Hinglish (the choice is remembered on this browser). Server: crewService
// priceRun / unitLabour; rules: server/docs/client-features-2026-11/02f-labour-cost-logic.md
import React, { useState } from 'react';
import { ChevronDown, ChevronRight, AlertTriangle } from 'lucide-react';

const KEY = 'samtek.labourExplainLang';
const readLang = () => { try { return localStorage.getItem(KEY) === 'hi' ? 'hi' : 'en'; } catch { return 'en'; } };

const TEXT = {
  en: {
    title: "How labour is worked out",
    lines: [
      "Labour = for every in-house step of the build, each person on its crew: their hours × their rate that day.",
      "Hours count only while the person was on the step, the step was running and they were present (device punches), minus lunch.",
      "Rate = monthly gross salary (basic + HRA + other allowance) ÷ that month's working days (weekly offs left out) ÷ that day's shift hours (shift length minus lunch; 8 when no shifts are set).",
      "Supervisors on the crew, and rework after a QC rejection, are counted. Outsourced steps have no labour: the vendor's price covers them.",
      "Each step is priced once, when it finishes, with the salary in force then. The latest finished build sets the BOM.",
      "Someone with no salary entered counts ₹0, and the price shows \"Price provisional\" until HR enters it.",
      "The expense is typed by Production at its last in-house step.",
    ],
    batch: "A Sub Child Part batch's labour and expense are divided by the pieces that finished.",
    example: "Example: ₹15,600 a month in November 2026 (25 working days) = ₹624 a day. On an 8-hour shift that's ₹78 an hour, so 3 hours = ₹234.",
  },
  hi: {
    title: "Labour kaise nikalta hai",
    lines: [
      "Labour = build ke har in-house step pe, crew ke har aadmi ke ghante × us din ka uska rate.",
      "Ghante sirf tab gine jaate hain jab aadmi step pe tha, step chal raha tha aur wo present tha (device punch), lunch nikaal ke.",
      "Rate = mahine ki gross salary (basic + HRA + other allowance) ÷ us mahine ke working days (weekly off chhod ke) ÷ us din ki shift ke ghante (shift minus lunch; shift set nahi to 8).",
      "Crew me supervisor aur QC rejection ke baad ka rework bhi gina jaata hai. Outsource steps ka labour nahi hota: unki price vendor ki hai.",
      "Har step ek baar price hota hai, jab wo khatam hota hai, us waqt ki salary se. BOM pe aakhri finished build ki cost lagti hai.",
      "Jiski salary nahi daali, uska ₹0 ginta hai aur price pe \"Price provisional\" dikhta hai jab tak HR salary na daale.",
      "Expense Production apne aakhri in-house step pe type karta hai.",
    ],
    batch: "Sub Child Part batch ka labour aur expense, finish hue pieces se divide hota hai.",
    example: "Example: ₹15,600 mahina, November 2026 (25 working days) = ₹624 din. 8 ghante ki shift pe ₹78 ghanta, to 3 ghante = ₹234.",
  },
};

/** The collapsible "How it's worked out" panel. batch: a Sub Child Part (÷ finished pieces). */
export default function LabourExplain({ batch = false }) {
  const [open, setOpen] = useState(false);
  const [lang, setLangState] = useState(readLang);
  const setLang = (l) => { setLangState(l); try { localStorage.setItem(KEY, l); } catch { /* private window */ } };
  const t = TEXT[lang];
  return (
    <div className="mt-3 rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between px-3 py-2">
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex items-center gap-1 text-xs font-semibold text-slate-700">
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />} {t.title}
        </button>
        {open && (
          <div className="flex text-[11px] rounded-md border border-slate-200 overflow-hidden">
            {[['en', 'English'], ['hi', 'Hinglish']].map(([k, label]) => (
              <button key={k} type="button" onClick={() => setLang(k)}
                className={`px-2 py-0.5 ${lang === k ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'}`}>{label}</button>
            ))}
          </div>
        )}
      </div>
      {open && (
        <div className="px-3 pb-3 text-xs text-slate-600 space-y-1.5">
          <ul className="list-disc pl-4 space-y-1">
            {t.lines.map((l) => <li key={l}>{l}</li>)}
            {batch && <li>{t.batch}</li>}
          </ul>
          <p className="text-slate-500">{t.example}</p>
        </div>
      )}
    </div>
  );
}

/** "Labour counted ₹0 for …: no salary entered" — names only, never anyone's cost. */
export function LabourMissingNote({ names }) {
  if (!names?.length) return null;
  return (
    <p className="text-[10px] text-amber-700 font-medium mt-0.5 flex items-start gap-1">
      <AlertTriangle className="h-3 w-3 mt-px flex-shrink-0" />
      <span>Labour counted ₹0 for {names.join(', ')}: no salary entered. Price provisional until HR enters it.</span>
    </p>
  );
}

/**
 * "Price provisional because of a part" (2026-11-14), for a Child Part or Machine
 * BOM page: what its PARTS carry — a part's build that counted labour ₹0
 * ("FB-01: Test Worker Two"), or a bought part with no purchase price yet. Its own
 * build's ₹0 is LabourMissingNote's job, so entries for the item itself are left out.
 */
export function PartsProvisionalNote({ item }) {
  if (!item?.priceProvisional) return null;
  const own = `${item.code}:`;
  const labour = (item.priceProvisional.labour || []).filter((l) => !String(l).startsWith(own));
  const parts = item.priceProvisional.parts || [];
  if (!labour.length && !parts.length) return null;
  return (
    <p className="text-[10px] text-amber-700 font-medium mt-1 flex items-start gap-1">
      <AlertTriangle className="h-3 w-3 mt-px flex-shrink-0" />
      <span>
        Price provisional because of a part:
        {labour.length > 0 && <> labour counted ₹0 for {labour.join('; ')} (no salary entered).</>}
        {parts.length > 0 && <> {parts.join(', ')}: purchase price not set yet.</>}
      </span>
    </p>
  );
}
