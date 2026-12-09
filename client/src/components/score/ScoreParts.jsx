// The employee scorecard's shared pieces (feature 13, 2026-11-17; replaced
// feature 10's 40/60 score), used by Production's Manpower page and HR's
// Employee Performance page. Server: services/score/scoreCalc.js; rules:
// server/docs/client-features-2026-11/13-employee-scorecard-logic.md
import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export const MIN_STEPS = 3;
export const MIN_DAYS = 5;

// The client's grades: A+ 90+, A 80+, B 70+, C 60+, D 50+, E below 50.
export const GRADES = [
  { grade: 'A+', min: 90, meaning: 'Outstanding' },
  { grade: 'A', min: 80, meaning: 'Excellent' },
  { grade: 'B', min: 70, meaning: 'Good' },
  { grade: 'C', min: 60, meaning: 'Average' },
  { grade: 'D', min: 50, meaning: 'Needs improvement' },
  { grade: 'E', min: -Infinity, meaning: 'Poor' },
];
const TONE = {
  'A+': { text: 'text-emerald-700', bg: 'bg-emerald-600', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  A: { text: 'text-emerald-600', bg: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  B: { text: 'text-blue-600', bg: 'bg-blue-500', chip: 'bg-blue-50 text-blue-700 border-blue-200' },
  C: { text: 'text-amber-600', bg: 'bg-amber-500', chip: 'bg-amber-50 text-amber-700 border-amber-200' },
  D: { text: 'text-orange-600', bg: 'bg-orange-500', chip: 'bg-orange-50 text-orange-700 border-orange-200' },
  E: { text: 'text-red-600', bg: 'bg-red-500', chip: 'bg-red-50 text-red-700 border-red-200' },
};
const NONE = { text: 'text-slate-500', bg: 'bg-slate-300', chip: 'bg-slate-50 text-slate-500 border-slate-200' };
export const gradeTone = (g) => TONE[g] || NONE;
export const gradeMeaning = (g) => GRADES.find((x) => x.grade === g)?.meaning || '';
// Kept for older callers: a "band" is now the grade.
export const bandTone = gradeTone;

export const num = (v, d = 1) => (v == null ? '–' : (Math.round(v * 10 ** d) / 10 ** d).toString());
export const hoursText = (h) => (h == null ? '–' : `${Math.round(h * 10) / 10} h`);
export const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const lastMonth = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const monthName = (m) => {
  if (!/^\d{4}-\d{2}$/.test(m || '')) return m || '';
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
};
export const shortMonth = (m) => {
  if (!/^\d{4}-\d{2}$/.test(m || '')) return m || '';
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo - 1, 1).toLocaleString('en-IN', { month: 'short' });
};
export const dateText = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');

/** Why there's no score: too few days, or nothing measurable. */
export const noScoreText = (s) => (s?.reason === 'days' ? 'Not enough days yet' : 'Nothing measured yet');

/** A scorecard: { score, grade, reason, earned, possible }. */
export function ScoreValue({ s, size = 'md', showParts = true }) {
  if (!s || s.score == null) {
    return (
      <div>
        <p className={`${size === 'lg' ? 'text-sm' : 'text-xs'} font-semibold text-slate-500`}>{noScoreText(s)}</p>
        {s?.reason === 'days' && <p className="text-[11px] text-slate-400">A score shows from {MIN_DAYS} working days in the period.</p>}
      </div>
    );
  }
  const t = gradeTone(s.grade);
  return (
    <div>
      <p className={`${size === 'lg' ? 'text-2xl' : 'text-xl'} font-bold ${t.text}`}>{num(s.score)} <span className="text-base">{s.grade}</span></p>
      <p className={`text-[11px] font-semibold ${t.text}`}>{gradeMeaning(s.grade)}</p>
      {showParts && s.possible != null && s.possible < 100 && (
        <p className="text-[11px] text-slate-500">from {num(s.earned)} of {s.possible} measurable points</p>
      )}
    </div>
  );
}

export function GradeChip({ grade }) {
  if (!grade) return <span className="text-xs text-slate-400">–</span>;
  return <span className={`text-[11px] px-1.5 py-0.5 rounded border font-semibold ${gradeTone(grade).chip}`} title={gradeMeaning(grade)}>{grade}</span>;
}
// Kept for older callers.
export const BandChip = ({ band }) => <GradeChip grade={band} />;

const TIMING_TONE = { Early: 'text-emerald-700', 'On time': 'text-blue-700', Late: 'text-red-700' };
export const timingTone = (band) => TIMING_TONE[band] || 'text-slate-500';

/**
 * This month / last month / a month / dates (feature 10's decision E, kept).
 * value = { mode, month, from, to }; periodQuery gives what the server reads.
 * A date range is scored with the points in force in the month of its last day.
 */
export const defaultPeriod = () => ({ mode: 'this', month: thisMonth(), from: '', to: '' });
export const periodMonth = (p) => (p.mode === 'last' ? lastMonth() : p.mode === 'month' && p.month ? p.month : thisMonth());
export const periodReady = (p) => p.mode !== 'dates' || (!!p.from && !!p.to && p.from <= p.to);
export const periodQuery = (p) => (p.mode === 'dates' && periodReady(p) ? `from=${p.from}&to=${p.to}` : `month=${periodMonth(p)}`);
export const periodLabel = (p) => (p.mode === 'dates' && periodReady(p) ? `${dateText(p.from)} – ${dateText(p.to)}` : monthName(periodMonth(p)));
/** The server's period on a result: "November 2026" or "03 Nov 2026 – 20 Nov 2026". */
export const resultPeriod = (d) => (d?.dates ? `${dateText(d.fromDate)} – ${dateText(d.toDate)}` : monthName(d?.month));

export function PeriodPicker({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex text-xs rounded-md border border-slate-200 overflow-hidden">
        {[['this', 'This month'], ['last', 'Last month'], ['month', 'Month'], ['dates', 'Dates']].map(([k, label]) => (
          <button key={k} type="button" onClick={() => set({ mode: k })}
            className={`px-2.5 py-1 ${value.mode === k ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>{label}</button>
        ))}
      </div>
      {value.mode === 'month' && (
        <input type="month" value={value.month} onChange={(e) => set({ month: e.target.value })}
          className="h-8 rounded-md border border-slate-200 px-2 text-xs" />
      )}
      {value.mode === 'dates' && (
        <>
          <input type="date" value={value.from} onChange={(e) => set({ from: e.target.value })} className="h-8 rounded-md border border-slate-200 px-2 text-xs" />
          <span className="text-xs text-slate-400">to</span>
          <input type="date" value={value.to} min={value.from || undefined} onChange={(e) => set({ to: e.target.value })} className="h-8 rounded-md border border-slate-200 px-2 text-xs" />
        </>
      )}
    </div>
  );
}

// The 13 parameters, in the client's groups. Labels match the server's PARAMS.
export const GROUPS = [
  { key: 'A', label: 'Attendance & time', hi: 'Haazri aur samay' },
  { key: 'B', label: 'Work performance', hi: 'Kaam' },
  { key: 'C', label: 'Behaviour & discipline', hi: 'Vyavhaar aur anushasan' },
  { key: 'D', label: 'Responsibility', hi: 'Zimmedari' },
  { key: 'E', label: 'Safety & development', hi: 'Suraksha aur seekhna' },
];
export const PARAMS = [
  { key: 'attendance', group: 'A', label: 'Attendance', en: 'present days ÷ eligible days (approved leave, holidays and weekly offs left out; a half day = ½)', hi: 'haazir din ÷ kaam ke din (manzoor chhutti, holiday aur weekly off nahi gine jaate; half day = ½)' },
  { key: 'punctuality', group: 'A', label: 'Punctuality', en: 'on-time days ÷ days present, from the device (late up to the grace time is on time)', hi: 'samay pe aaye din ÷ haazir din, device se (grace time tak late = samay pe)' },
  { key: 'noDelay', group: 'A', label: 'No work delay', en: 'steps: hours on steps finished not Late (within 10% of the plan or quicker) ÷ hours on finished steps. KRA tasks: finished on time (first submitted by the due date + grace) ÷ finished', hi: 'steps: jo steps Late nahi hue (plan ke 10% ke andar ya jaldi) unke ghante ÷ poore hue steps ke ghante. KRA tasks: time pe poore (due date + grace tak pehli baar submit) ÷ poore' },
  { key: 'accuracy', group: 'B', label: 'Accuracy', en: 'how right the work was at the first QC check. A unit rejected = one mistake; a batch counts only the share of pieces sent back (2 of 12 = 1/6 of a mistake). A Minor reject counts half. KRA tasks: right at the first review (a Minor rework = half a mistake, a Major = one)', hi: 'pehli QC check me kaam kitna sahi tha. Unit reject = ek galti; batch me sirf wapas bheje pieces ka hissa (12 me se 2 = 1/6 galti). Minor reject aadha ginta hai. KRA tasks: pehle review me sahi (Minor rework = aadhi galti, Major = poori)' },
  { key: 'quality', group: 'B', label: 'Work quality', en: 'steps: the QC pass rate (a unit pass 100 / reject 0, a batch pieces passed ÷ checked). KRA tasks: the review rating, Excellent 100 · Good 80 · Average 60 · Poor 30', hi: 'steps: QC pass rate (unit pass 100 / reject 0, batch me pass pieces ÷ check hue pieces). KRA tasks: review rating, Excellent 100 · Good 80 · Average 60 · Poor 30' },
  { key: 'productivity', group: 'B', label: 'Productivity', en: 'planned hours ÷ hours taken (each step at most 110), averaged; full points at 100', hi: 'planned ghante ÷ lage ghante (har step max 110), average; 100 pe poore points' },
  { key: 'taskCompletion', group: 'B', label: 'Task completion', en: 'finished steps ÷ (finished + steps still open past their planned hours); work not started never counts against anyone. KRA tasks: finished ÷ (finished + still open past their due date; a missed routine item counts open)', hi: 'poore steps ÷ (poore + plan se zyada ghante lag chuke khule steps); shuru na hua kaam kabhi khilaaf nahi ginta. KRA tasks: poore ÷ (poore + due date ke baad bhi khule; chhoota routine item khula ginta hai)' },
  { key: 'behaviour', group: 'C', label: 'Behaviour', conduct: true },
  { key: 'discipline', group: 'C', label: 'Discipline', conduct: true },
  { key: 'teamwork', group: 'C', label: 'Teamwork', conduct: true },
  { key: 'ownership', group: 'D', label: 'Ownership', conduct: true },
  { key: 'safety', group: 'E', label: 'Safety & rules', conduct: true },
  { key: 'learning', group: 'E', label: 'Learning & improvement', en: 'half the points by default; full with a new skill or a training test passed in the last 3 months', hi: 'default aadhe points; pichhle 3 mahine me naya skill ya training test pass ho to poore' },
];

const KEY = 'samtek.scoreExplainLang';
const readLang = () => { try { return localStorage.getItem(KEY) === 'hi' ? 'hi' : 'en'; } catch { return 'en'; } };

const TEXT = {
  en: {
    title: 'How the score is worked out',
    intro: 'A score out of 100 for the month (or the dates picked), from 13 parts. Each part = its points × the share achieved. Conduct and learning keep their own points. When a part can\'t be measured for someone (e.g. Store has no production steps yet), the other measured parts fill its points, never the conduct points. With nothing measured, there\'s no score.',
    conduct: (d) => `Behaviour, Discipline, Teamwork, Ownership and Safety start full. Only a verified conduct note takes points off (verified by HR or the Company Admin, never by the person who wrote it): Minor ${d.minor}%, Major ${d.major}%, Serious ${d.serious}% of that part (never below 0). A manager can't give marks directly.`,
    steps: 'Each step counts by its planned size, split by each person\'s share of the crew. It never counts more just because it took longer. One QC check judges every in-house step since the previous check; a redo is judged by its own result, only for the people who did it. The step parts need 3 finished steps in the period.',
    kra: 'With a KRA (HR → KRA), No delay, Accuracy, Work quality and Task completion = the KRA weights × each item\x27s result: Step work from the steps, every other item from its tasks and routine items in the period (each counted by its planned hours; routine items 0.5 h). An item with nothing in the period is left out, not zero. Tasks count from 3 in the period; waiting for review and cancelled ones never count. A daily duty that needs review is the exception: it counts as done (and on time or late) from the moment it is marked done; whether it was right first time is judged only after the review, and one nobody reviews in 7 days is accepted. Productivity comes from steps only, and steps count only when Step work is in the KRA. Someone with no KRA is scored from steps alone, as before.',
    grades: 'Grades: A+ 90+, A 80+, B 70+, C 60+, D 50+, E below 50. A score shows from 5 working days in the period. Someone with no attendance record at all (not on the device yet, or never marked) has Attendance left out, marked "No attendance recorded".',
    points: 'Points this month',
    settings: (s) => (s?.defaults ? 'The client\'s defaults (the Company Admin can change them from a month on).' : `Set by the Company Admin, from ${monthName(s?.effectiveFrom)}.`),
  },
  hi: {
    title: 'Score kaise nikalta hai',
    intro: 'Mahine (ya chuni dates) ka score 100 me se, 13 hisson se. Har hissa = uske points × jitna hasil hua. Conduct aur learning ke apne points rehte hain. Jo hissa kisi ke liye naapa nahi ja sakta (jaise Store ke production steps nahi hote), uske points baaki naape gaye hisse bharte hain, conduct ke points nahi. Kuch bhi naapa na gaya ho to score nahi banta.',
    conduct: (d) => `Behaviour, Discipline, Teamwork, Ownership aur Safety poore points se shuru hote hain. Sirf verify hua conduct note points kaatta hai (HR ya Company Admin verify karta hai, likhne wala khud nahi): Minor ${d.minor}%, Major ${d.major}%, Serious ${d.serious}% us hisse ka (0 se neeche nahi). Manager seedhe number nahi de sakta.`,
    steps: 'Har step apne planned size se ginta hai, crew me har aadmi ke hisse ke hisaab se. Der lagne se step zyada nahi ginta. Ek QC check pichhle check ke baad ke saare in-house steps ko judge karta hai; redo apne result se, sirf redo karne walon ke liye. Step wale hisse period me 3 poore steps se ginte hain.',
    kra: 'KRA ho to (HR → KRA) No delay, Accuracy, Work quality aur Task completion = KRA weight × har item ka result: Step work steps se, baaki har item period ke apne tasks aur routine items se (har ek apne planned ghanton se; routine item 0.5 h). Jis item me period me kuch nahi, wo chhoda jaata hai, zero nahi. Period me 3 tasks se ginti shuru; review ka intezaar aur cancel hue kabhi nahi gine jaate. Sirf review wali daily duty alag hai: done mark karte hi wo poori (aur time par ya late) ginti hai; pehli baar sahi thi ya nahi, ye review ke baad hi dekha jaata hai, aur 7 din me review na ho to apne aap accept. Productivity sirf steps se, aur steps tabhi jab Step work KRA me ho. Jiska KRA nahi, uska pehle jaisa sirf steps se.',
    grades: 'Grade: A+ 90+, A 80+, B 70+, C 60+, D 50+, E 50 se kam. 5 kaam ke din se score dikhta hai. Jiska koi attendance record hi nahi (device se abhi nahi juda, ya kabhi mark nahi kiya) uska Attendance nahi gina jaata, "No attendance recorded" dikhta hai.',
    points: 'Is mahine ke points',
    settings: (s) => (s?.defaults ? 'Client ke default (Company Admin kisi mahine se badal sakta hai).' : `Company Admin ne set kiye, ${monthName(s?.effectiveFrom)} se.`),
  },
};

/** The collapsible "How the score is worked out" panel, English or Hinglish (remembered), with the settings in force. */
export function ScoreExplain({ settings = null }) {
  const [open, setOpen] = useState(false);
  const [lang, setLangState] = useState(readLang);
  const setLang = (l) => { setLangState(l); try { localStorage.setItem(KEY, l); } catch { /* private window */ } };
  const t = TEXT[lang];
  const pts = settings?.points;
  const ded = settings?.deductions || { minor: 25, major: 50, serious: 100 };
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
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
        <div className="px-3 pb-3 text-xs text-slate-600 space-y-2">
          <p>{t.intro}</p>
          <div className="grid md:grid-cols-2 gap-x-6 gap-y-1">
            {GROUPS.map((g) => (
              <div key={g.key}>
                <p className="font-semibold text-slate-700 mt-1">{g.key}. {lang === 'hi' ? g.hi : g.label}</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {PARAMS.filter((p) => p.group === g.key).map((p) => (
                    <li key={p.key}>
                      <span className="font-medium">{p.label}</span>{pts ? ` (${pts[p.key]})` : ''}
                      {!p.conduct && <span className="text-slate-500">: {lang === 'hi' ? p.hi : p.en}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p>{t.conduct(ded)}</p>
          <p>{t.steps}</p>
          <p>{t.kra}</p>
          <p>{t.grades}</p>
          {settings && <p className="text-slate-500">{t.points}: {t.settings(settings)}</p>}
        </div>
      )}
    </div>
  );
}

const STATUS_TONE = { Requested: 'bg-amber-50 text-amber-700', AwaitingAdmin: 'bg-orange-50 text-orange-700', Approved: 'bg-emerald-50 text-emerald-700', Rejected: 'bg-red-50 text-red-700' };
// AwaitingAdmin (feature 15): above the cap, the Company Admin decides; checked before
// "Given directly", so a waiting direct give doesn't look paid.
const incentiveLabel = (i) => (i.status === 'AwaitingAdmin' ? 'Waiting for Company Admin'
  : i.status === 'Approved' && i.direct ? 'Given directly' : i.status);
export function IncentiveStatus({ i }) {
  return <span className={`text-[11px] px-1.5 py-0.5 rounded font-semibold ${STATUS_TONE[i.status] || 'bg-slate-50 text-slate-600'}`}>{incentiveLabel(i)}</span>;
}
export const rupees = (n) => (n == null ? '' : `₹${Math.round(n).toLocaleString('en-IN')}`);

const NOTE_TONE = { Pending: 'bg-amber-50 text-amber-700', Verified: 'bg-emerald-50 text-emerald-700', Rejected: 'bg-slate-100 text-slate-600', Cancelled: 'bg-slate-100 text-slate-500 line-through' };
// "Waiting to verify" by default: a note HR writes waits for another HR person or the
// Company Admin. Production's own list passes "Waiting for HR" (its notes always go to HR).
// Feature 24: immediate action waits for the Company Admin; a warning HR's rule counts at once shows "Counted".
export function NoteStatus({ n, pending = 'Waiting to verify' }) {
  const label = n.status === 'Pending' ? (n.immediate ? 'Waiting for the Company Admin' : pending) : n.autoCounted && n.status === 'Verified' ? 'Counted' : n.status;
  return <span className={`text-[11px] px-1.5 py-0.5 rounded font-semibold ${NOTE_TONE[n.status] || 'bg-slate-50 text-slate-600'}`}>{label}</span>;
}
/** "Major discipline concern" / "Appreciation · Teamwork" / "Warning 1 of 2 · Discipline" / "Immediate action · Serious safety concern". */
export const noteTitle = (n) => (n.kind === 'Appreciation' ? `Appreciation · ${n.type}`
  : n.kind === 'Warning' ? `Warning${n.warningNumber ? ` ${n.warningNumber} of ${n.warningsAllowed}` : ''} · ${n.type}`
    : `${n.immediate ? 'Immediate action · ' : ''}${n.severity} ${n.type.toLowerCase()} concern`);
