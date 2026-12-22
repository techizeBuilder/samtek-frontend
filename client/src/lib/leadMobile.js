// F2 (21 Dec 2026): a lead with no number keeps its mobile empty. The same test as the server's
// services/leads/buyerKey.js isNoNumber: nothing, or a made-up number (the last 10 digits one digit repeated:
// 0000000000 … 9999999999), so an old lead not yet cleaned up also shows "No number".
// docs/client-features-2026-12/lead-no-number-logic-2026-12-21.md (backend)

/** True when the lead has no real number. */
export function isNoNumber(mobile) {
  const d = String(mobile ?? '').replace(/\D/g, '');
  if (!d) return true;
  return d.length >= 10 && /^(\d)\1{9}$/.test(d.slice(-10));
}

/** The mobile, or '' when it is no number. */
export const realMobile = (mobile) => (isNoNumber(mobile) ? '' : String(mobile).trim());

/** What a screen shows for the mobile. */
export const NO_NUMBER = 'No number';
