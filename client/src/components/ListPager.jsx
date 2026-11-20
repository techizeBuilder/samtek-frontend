// A plain "Previous · Page x of y · Next" bar for lists paged on the server
// (2026-11-13). Shows "n in all" and hides itself when everything fits on one page.
import React from 'react';
import { Button } from '@/components/ui/button';

export default function ListPager({ page, total, limit, onPage, className = '' }) {
  const pages = Math.max(1, Math.ceil((total || 0) / (limit || 1)));
  if (pages <= 1) return null;
  return (
    <div className={`flex items-center justify-end gap-2 text-xs text-slate-600 ${className}`}>
      <span className="text-slate-400 mr-1">{total} in all</span>
      <Button size="sm" variant="outline" className="h-7" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
      <span>Page {page} of {pages}</span>
      <Button size="sm" variant="outline" className="h-7" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
    </div>
  );
}
