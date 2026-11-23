// "How this date is worked out" for Sales' delivery estimate (2026-11-18), with an
// English / Hinglish switch like the scorecard's. Design: docs/delivery-estimate/01-logic.md.
import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

const KEY = 'samtek.deliveryExplainLang';
const TEXT = {
  en: {
    title: 'How this date is worked out',
    points: [
      ['Two routes', 'A bought machine or motor: free stock first, then a PO already placed, then how long buying it usually takes. An in-house machine: the same check for the machine, then its Child Parts, then their Sub Child Parts — only what free stock doesn\'t cover is built.'],
      ['Free stock', 'Stock minus what confirmed orders still need. Open POs fill those orders first; this order gets what\'s left.'],
      ['Step by step, unit by unit', 'Like Process Execution: every machine and Child Part unit goes step by step, and a step starts only when that unit\'s previous step is done and the material and parts that step picks are in. So machine unit 1 can start when Body unit 1 is ready, without waiting for Body unit 2. Material no step picks is needed at the first step. A Sub Child Part is one batch. All purchases start the day the order comes in.'],
      ['Time by number of people', 'A step\'s time comes from its approved standard hours, the same numbers Production is scored on: setup once, plus the pieces × the time per piece, and more people make it faster only as far as R&D said the step splits. If 2 people start and 2 more join later, the rest of the step goes at the faster speed. Job work in a row is one trip; a QC check waits for its decision.'],
      ['Who is free', 'Work already in hand goes first: Urgent orders, then the earliest delivery date. People Production has already planned on a step are counted there. People stay with the order they\'ve worked on in the last 3 working days. A step never gets more than its standard\'s people count, and an order never more than its largest step count at once, however many are free.'],
      ['Usual numbers', 'Step hours: the standard the Company Admin approved, else R&D\'s figures not approved yet. Job-work trips and purchases: history first (the last 10, the middle one), else what Purchase typed. If nothing is known, it says "can\'t estimate yet" and names what\'s missing — it never makes a number up.'],
      ['The dates', 'Likely date = the plan\'s dispatch day (packing and dispatch days added). Date to commit = likely + the buffer the Company Admin set (a % of the working days, never below a minimum). Delivered by = + the travel days you enter.'],
      ['How sure', 'Good: mostly approved standards and history. Rough: mostly typed numbers (R&D\'s step hours not approved yet, Purchase\'s days), or open orders with no time known (counted 1 day per step). If R&D hasn\'t approved a machine\'s BOM yet, it warns you; the date still counts. It doesn\'t hold people or stock for a quote.'],
    ],
  },
  hi: {
    title: 'Yeh date kaise nikalti hai',
    points: [
      ['Do raaste', 'Bought machine ya motor: pehle free stock, phir pehle se diya hua PO, phir khareedne mein usually kitne din lagte hain. In-house machine: wahi check machine ke liye, phir uske Child Parts, phir unke Sub Child Parts — jo free stock se poora na ho, sirf wahi banta hai.'],
      ['Free stock', 'Stock minus jo confirmed orders ko abhi chahiye. Khule PO pehle un orders ko jaate hain; is order ko jo bacha wahi milta hai.'],
      ['Step by step, unit by unit', 'Process Execution jaisa: har machine aur Child Part ka har unit step by step chalta hai, aur step tabhi shuru hota hai jab us unit ka pichhla step ho gaya ho aur us step ka chuna hua material aur parts aa gaye hon. Matlab Body unit 1 ready hote hi machine unit 1 shuru ho sakta hai, Body unit 2 ka intezaar nahi. Jo material kisi step ne nahi chuna, woh pehle step par chahiye. Sub Child Part ek batch hai. Order aane ke din saari kharid shuru.'],
      ['Logon ki ginti se time', 'Step ka time uske approved standard hours se aata hai — wahi numbers jin par Production ka score banta hai: setup ek baar, plus pieces × ek piece ka time, aur zyada log utna hi tez karte hain jitna R&D ne bataya ki step bat sakta hai. Agar 2 log shuru karein aur baad mein 2 aur judein, to baaki step tez speed se chalta hai. Lagatar job work ek hi trip hai; QC check apne decision ka intezaar karta hai.'],
      ['Kaun free hai', 'Haath ka kaam pehle: Urgent orders, phir sabse pehli delivery date. Jin logon ko Production ne kisi step par plan kar diya hai, woh wahin gine jaate hain. Pichhle 3 working days mein jo jis order par tha, wahi us par laga rehta hai. Ek step par uske standard ke logon se zyada nahi, aur ek order par ek saath uske sabse bade step ki ginti se zyada nahi, chahe kitne bhi free hon.'],
      ['Usual numbers', 'Step ke hours: Company Admin ka approve kiya standard, warna R&D ke abhi approve na hue numbers. Job-work trips aur kharid: pehle history se (pichhle 10, beech wala), warna jo Purchase ne likha. Kuch pata na ho to "abhi estimate nahi ho sakta" bolta hai aur kya missing hai batata hai — kabhi number banata nahi.'],
      ['Dates', 'Likely date = plan ka dispatch din (packing aur dispatch ke din jod kar). Commit karne ki date = likely + Company Admin ka buffer (working days ka %, ek minimum se kam nahi). Delivered by = + aapke daale travel days.'],
      ['Kitna pakka', 'Good: zyada approved standards aur history se. Rough: zyada likhe hue numbers (R&D ke step hours jo abhi approve nahi hue, Purchase ke din), ya khule orders jinka time pata nahi (har step 1 din gina). Agar R&D ne machine ka BOM approve nahi kiya, to warning aati hai; date phir bhi milti hai. Quote ke liye log ya stock rok kar nahi rakhta.'],
    ],
  },
};

export default function DeliveryEstimateExplain() {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState(() => { try { return localStorage.getItem(KEY) === 'hi' ? 'hi' : 'en'; } catch { return 'en'; } });
  const pick = (l) => { setLang(l); try { localStorage.setItem(KEY, l); } catch { /* private window */ } };
  const t = TEXT[lang];
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium text-slate-700">
        <span className="flex items-center gap-1.5">{open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}{t.title}</span>
        {open && (
          <span className="flex text-xs rounded-md border border-slate-200 overflow-hidden" onClick={(e) => e.stopPropagation()}>
            {[['en', 'English'], ['hi', 'Hinglish']].map(([k, l]) => (
              <span key={k} role="button" tabIndex={0} onClick={() => pick(k)} className={`px-2 py-0.5 cursor-pointer ${lang === k ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'}`}>{l}</span>
            ))}
          </span>
        )}
      </button>
      {open && (
        <ul className="px-4 pb-3 space-y-1.5 text-xs text-slate-600">
          {t.points.map(([h, b]) => <li key={h}><span className="font-semibold text-slate-700">{h}:</span> {b}</li>)}
        </ul>
      )}
    </div>
  );
}
