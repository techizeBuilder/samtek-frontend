import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Target } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import KraItemsView from './KraItemsView';
import { dayText } from './kraUi';

// Feature 25 (client, 23 Nov 2026): the logged-in person's own KRA (My tasks → My KRA):
// what they're responsible for, how each part weighs, and the routine duties tracked daily.
export default function MyKraCard() {
  const { data, isLoading, error } = useQuery({ queryKey: ['kra-my'], queryFn: () => apiRequest('GET', '/api/kra/my').then((r) => r?.data) });
  if (isLoading) return <p className="text-sm text-slate-500">Loading your KRA…</p>;
  if (error) return <p className="text-sm text-red-600">{error.message}</p>;
  const now = data?.now, next = data?.upcoming;
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2"><Target className="h-5 w-5 text-blue-600" /> My KRA</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Your Key Result Areas: what you're responsible for and how much each counts. Every task you're given falls under one of them.
            </p>
          </div>
          {now && (
            <span className="text-[11px] px-2 py-1 rounded bg-slate-100 text-slate-600">
              {now.source === 'own' ? 'Set for you' : 'Your role\'s KRA'} · version {now.set.version} · from {dayText(now.set.effectiveFrom)}
            </span>
          )}
        </div>
        <div className="mt-3">
          {now ? <KraItemsView items={now.items} /> : <p className="text-sm text-slate-500">HR hasn't set a KRA for you yet.</p>}
        </div>
      </div>
      {next && (
        <div className="bg-amber-50 rounded-xl border border-amber-200 p-4">
          <p className="text-sm font-semibold text-amber-800">Changes from {dayText(next.effectiveFrom)}{next.note ? `: ${next.note}` : ''}</p>
          {next.followsRole
            ? <p className="text-xs text-amber-700 mt-1">You go back to your role's KRA.</p>
            : <div className="mt-2"><KraItemsView items={next.items} compact /></div>}
        </div>
      )}
    </div>
  );
}
