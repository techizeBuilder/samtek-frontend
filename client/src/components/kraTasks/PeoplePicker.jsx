import React, { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ChevronDown, Search, Check } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// The people a giver may give tasks to, as a dropdown list (30 Nov 2026, the user: "a dropdown of people,
// paged", like Process Execution's order picker). The server pages and searches (/api/kra-tasks/people:
// a head's own department, the top admins everyone). Opens in place, so it isn't cut off inside a dialog.
// picked: ids already chosen (shown ticked, not offered again); keepOpen: stay open to pick several.
const PER_PAGE = 8;
export default function PeoplePicker({ picked = [], onPick, keepOpen = false, label = '-- Pick a person --' }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  const list = useQuery({
    queryKey: ['kra-task-people', q, page],
    queryFn: () => apiRequest('GET', `/api/kra-tasks/people?search=${encodeURIComponent(q)}&page=${page}&limit=${PER_PAGE}`).then((r) => r?.data),
    enabled: open, placeholderData: keepPreviousData,
  });
  const people = list.data?.people || [];
  const total = list.data?.total || 0;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const chosen = new Set(picked.map(String));

  return (
    <div className="space-y-1">
      <button type="button" onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between gap-2 h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-left hover:border-slate-300">
        <span className="text-slate-500">{picked.length ? `${picked.length} picked · pick ${keepOpen ? 'more' : 'another'}` : label}</span>
        <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="p-2 border-b border-slate-100">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name..." className="pl-8 h-8 text-xs" />
            </div>
          </div>
          <div className="max-h-60 overflow-y-auto">
            {list.isLoading && <p className="text-center text-xs text-slate-400 py-5">Loading...</p>}
            {!list.isLoading && !people.length && <p className="text-center text-xs text-slate-400 py-5">{q ? 'Nobody matches.' : 'Nobody you can give a task to.'}</p>}
            {people.map((p) => {
              const on = chosen.has(String(p._id));
              return (
                <button key={p._id} type="button" disabled={on}
                  onClick={() => { onPick(p); if (!keepOpen) setOpen(false); }}
                  className={`w-full flex items-center gap-2 text-left px-3 py-2 text-xs transition-colors ${on ? 'bg-blue-50 cursor-default' : 'hover:bg-blue-50'}`}>
                  <span className="w-4">{on && <Check className="h-3.5 w-3.5 text-blue-600" />}</span>
                  <span className="font-medium text-slate-800">{p.name}</span>
                  <span className="text-slate-400">{p.role}{p.department ? ` · ${p.department}` : ''}</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-t border-slate-100 bg-slate-50">
            <span className="text-[11px] text-slate-500">{total} {total === 1 ? 'person' : 'people'}{pages > 1 ? ` · page ${page} of ${pages}` : ''}</span>
            <span className="flex items-center gap-1">
              {pages > 1 && <>
                <Button type="button" size="sm" variant="outline" className="h-6 text-xs px-2" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</Button>
                <Button type="button" size="sm" variant="outline" className="h-6 text-xs px-2" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
              </>}
              <Button type="button" size="sm" variant="ghost" className="h-6 text-xs px-2" onClick={() => setOpen(false)}>Close</Button>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
