// Feature 41 (2 Dec 2026): the sidebar shrinks to its icons and opens on hover, but only where hover exists:
// a screen at least 768 px wide with a real mouse. Touch tablets keep the full sidebar; phones keep ☰ (decision F).
// docs/client-features-2026-12/41-bell-and-icon-sidebar-logic.md
import { useEffect, useState } from 'react';

const QUERY = '(min-width: 768px) and (hover: hover) and (pointer: fine)';
const matches = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(QUERY).matches;

export function useIconSidebar() {
  // Read at once, so the first paint already has the right width (no flash of the wide sidebar).
  const [on, setOn] = useState(matches);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mql = window.matchMedia(QUERY);
    const onChange = () => setOn(mql.matches);
    mql.addEventListener('change', onChange);
    setOn(mql.matches);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return on;
}
