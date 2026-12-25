// Lead rules that the client switches on and off.
// LEAD_TITLE_FREE_TEXT (25 Dec 2026, client request): R&D's product data isn't ready, so for now a salesperson can TYPE
// the lead title (product required) in Add Lead and Edit Lead Title, besides picking real products. A typed part is
// saved as text only (no product link), like an old lead's text. When R&D's data is ready, set this to false: the
// picker then offers real products / plants only again (typed titles already saved stay as they are).
export const LEAD_TITLE_FREE_TEXT = true;
