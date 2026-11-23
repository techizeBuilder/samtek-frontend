// "How a standard is worked out" (feature 19, 21 Nov 2026), with an English / Hinglish
// switch like the scorecard's. Design: server/docs/client-features-2026-11/19-standard-hours-logic.md
import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

const KEY = 'samtek.standardExplainLang';
const TEXT = {
  en: {
    title: 'How a standard is worked out',
    points: [
      ['Who sets it', 'R&D types each In-House step\'s hours per piece with a people count, an optional setup time, and whether more people make it faster. The Company Admin approves it. Production is measured on it but never sets it.'],
      ['Quantity', 'Standard = setup + pieces × hours per piece. Setup counts once, so a batch of 10 isn\'t 10 setups.'],
      ['More or fewer people', 'Some work splits across people and some doesn\'t. "Partly" means 2 → 4 people is about 27% faster, not twice as fast. "No" means a machine sets the pace, so more people don\'t help.'],
      ['When people join or leave', 'Each stretch with a different crew does its share of the work at that crew\'s speed. The crew is read from who really worked, from crew entries and attendance.'],
      ['History', 'After 3 finished runs, the system proposes a new figure: the middle of the last 10 runs, blended with the current one (half weight at 3 runs, three quarters at 10). It changes only when the Company Admin approves, so working slowly can\'t loosen a target.'],
      ['Flags', 'For an unusual job, Production flags the step with the hours it needs and why. The work never waits; only that step\'s score waits for the Company Admin.'],
    ],
  },
  hi: {
    title: 'Standard kaise nikalta hai',
    points: [
      ['Kaun set karta hai', 'R&D har In-House step ke liye ek piece ke ghante kitne logon ke saath, setup time (optional), aur "zyada log hon to tez hoga?" likhta hai. Company Admin approve karta hai. Production isi par naapa jaata hai, par khud set nahi karta.'],
      ['Quantity', 'Standard = setup + pieces × ek piece ke ghante. Setup ek hi baar ginta hai; 10 ka batch 10 setup nahi.'],
      ['Zyada ya kam log', 'Kuch kaam logon mein bant jaata hai, kuch nahi. "Partly" matlab 2 se 4 log karib 27% tez, do guna nahi. "No" matlab machine speed tay karti hai, zyada log se fark nahi.'],
      ['Log beech mein jude ya hate', 'Har hisse mein jitne log the, utni speed se kaam ka hissa hua. Log asli crew entries aur attendance se gine jaate hain.'],
      ['History', '3 runs ke baad system naya figure suggest karta hai: pichhle 10 runs ka beech wala, purane figure ke saath milake (3 runs par aadha weight, 10 par teen-chauthai). Company Admin approve kare tabhi badalta hai, isliye dheere kaam karke target dheela nahi ho sakta.'],
      ['Flag', 'Kisi alag kaam ke liye Production step ko flag karta hai: kitne ghante chahiye aur kyun. Kaam nahi rukta; sirf us step ka score Company Admin ke faisle tak rukta hai.'],
    ],
  },
};

export default function StandardExplain({ defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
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
