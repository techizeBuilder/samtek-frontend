// Feature 25 (client, 23 Nov 2026): KRA helpers shared by HR's KRA page and My KRA.
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const STEP_WORK_NAME = 'Step work (from Process Execution)';
const IST = 5.5 * 3600 * 1000;
export const todayIndia = () => new Date(Date.now() + IST).toISOString().slice(0, 10);

/** "Working days by 18:00" / "Every Monday by 11:00" / "Monthly on the 5th by 17:00". */
export function dutyWhen(d) {
  const by = ` by ${d.dueTime || '18:00'}`;
  if (d.frequency === 'weekly') return `Every ${WEEKDAYS[d.weekday] || 'week'}${by}`;
  if (d.frequency === 'monthly') return `Monthly on the ${ordinal(d.monthDay)}${by}`;
  return `Working days${by}`;
}
const ordinal = (n) => { const v = Number(n) || 1; const s = ['th', 'st', 'nd', 'rd']; const m = v % 100; return `${v}${s[(m - 20) % 10] || s[m] || s[0]}`; };

/** "1 Dec 2026" from 'YYYY-MM-DD'. */
export const dayText = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');

/** A blank item / duty for the editor. */
export const blankItem = () => ({ name: '', description: '', kpi: '', weight: 0, builtIn: null, endsOn: '', routine: [] });
export const blankDuty = () => ({ title: '', frequency: 'daily', weekday: 1, monthDay: 1, dueTime: '18:00', track: true, needsFile: false, needsReview: false });
export const stepWorkItem = () => ({ ...blankItem(), name: STEP_WORK_NAME, builtIn: 'stepWork', kpi: 'Steps finished on time and right first time (measured from Process Execution)' });

/** Items from the server, ready to edit (ids kept so tasks stay linked). */
export const editableItems = (items = []) => items.map((i) => ({
  itemId: i.itemId, name: i.name, description: i.description || '', kpi: i.kpi || '', weight: i.weight, builtIn: i.builtIn || null, endsOn: i.endsOn || '',
  routine: (i.routine || []).map((d) => ({ dutyId: d.dutyId, title: d.title, frequency: d.frequency, weekday: d.weekday ?? 1, monthDay: d.monthDay ?? 1, dueTime: d.dueTime || '18:00', track: !!d.track, needsFile: !!d.needsFile, needsReview: !!d.needsReview })),
}));
/** Items to send: blank end dates out, numbers as numbers. */
export const itemsToSend = (items) => items.map((i) => ({ ...i, weight: Number(i.weight) || 0, endsOn: i.endsOn || null }));
export const weightTotal = (items) => items.reduce((s, i) => s + (Number(i.weight) || 0), 0);
