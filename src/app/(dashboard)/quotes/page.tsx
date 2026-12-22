'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Receipt, Plus, Eye } from 'lucide-react';
import api from '@/lib/api-client';
import { QUOTE_STATUS_LABELS, formatMinor, formatRelativeTime, cn } from '@/lib/utils';

const QUOTE_STATUS_COLORS: Record<string, string> = {
  DRAFT: 'bg-zinc-100 text-zinc-600 ring-zinc-200',
  SENT: 'bg-blue-50 text-blue-700 ring-blue-200',
  ACCEPTED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  REJECTED: 'bg-red-50 text-red-700 ring-red-200',
  EXPIRED: 'bg-amber-50 text-amber-700 ring-amber-200',
  CANCELLED: 'bg-zinc-100 text-zinc-500 ring-zinc-200',
};

export default function QuotesPage() {
  const [status, setStatus] = useState('ALL');

  const { data, isLoading } = useQuery({
    queryKey: ['quotes', status],
    queryFn: () => api.get('/quotes', { params: { status } }).then((r) => r.data as any),
  });

  const quotes = data?.quotes ?? [];

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Ponudbe</h1>
          <p className="text-xs text-zinc-500 mt-0.5">{quotes.length} ponudb. Nobena samodejno ni poslana.</p>
        </div>
        <Link href="/quotes/new" className="flex items-center gap-2 h-10 px-4 rounded-lg bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800">
          <Plus className="w-4 h-4" /> Nova ponudba
        </Link>
      </div>

      <select
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className="mb-4 h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm"
      >
        <option value="ALL">Vsi statusi</option>
        {Object.entries(QUOTE_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>

      <div className="rounded-xl border border-zinc-200 bg-white overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead className="bg-zinc-50 text-[11px] uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Številka</th>
              <th className="text-left px-4 py-3 font-medium">Naslov</th>
              <th className="text-left px-4 py-3 font-medium hidden lg:table-cell">Stranka</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              <th className="text-right px-4 py-3 font-medium">Čisti znesek</th>
              <th className="text-right px-4 py-3 font-medium">Akcije</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {isLoading && <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-400">Nalaganje…</td></tr>}
            {!isLoading && quotes.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-400"><Receipt className="w-8 h-8 mx-auto mb-2 text-zinc-300" /><p className="text-sm">Ni ponudb.</p></td></tr>}
            {quotes.map((q: any) => (
              <tr key={q.id} className="hover:bg-zinc-50">
                <td className="px-4 py-3 font-mono text-xs text-zinc-700">{q.quoteNumber}</td>
                <td className="px-4 py-3">
                  <div className="font-medium">{q.title ?? 'Ponudba'}</div>
                  <div className="text-[11px] text-zinc-400">{formatRelativeTime(q.createdAt)}</div>
                </td>
                <td className="px-4 py-3 text-zinc-600 hidden lg:table-cell">{q.customer?.displayName ?? q.lead?.title ?? '—'}</td>
                <td className="px-4 py-3">
                  <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ring-1', QUOTE_STATUS_COLORS[q.status] ?? 'bg-zinc-100 text-zinc-600 ring-zinc-200')}>
                    {QUOTE_STATUS_LABELS[q.status] ?? q.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatMinor(q.total ?? 0)}</td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/quotes/${q.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-900">
                    <Eye className="w-3.5 h-3.5" /> Odpri
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
