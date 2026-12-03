// Item Process Type: the saved value vs the name users see (3 Dec 2026, the client's ask).
// "Fabrication Item" is the fixed value that links an Inventory item to Fabrication Master; Purchase,
// Production and the reorder material lists read it, so it stays as it is in the database.
// Users see it as "Fabrication Process". Any other value shows as it is.
export const FABRICATION_PROCESS_TYPE = 'Fabrication Item'; // saved
export const FABRICATION_PROCESS_LABEL = 'Fabrication Process'; // shown

export const processTypeLabel = (v) => (v === FABRICATION_PROCESS_TYPE ? FABRICATION_PROCESS_LABEL : v);

/** True for either word, any letter case: a plain option with this name would look the same but not link. */
export const isFabricationWord = (v) => ['fabrication item', 'fabrication process'].includes(String(v || '').trim().toLowerCase());
