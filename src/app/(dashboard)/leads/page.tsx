'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Search, TrendingUp, Plus, Eye } from 'lucide-react';
import api from '@/lib/api-client';
import { LEAD_STATUS_LABELS, formatRelativeTime, cn } from '@/lib/utils';

const STATUS_COLORS: Record<string, string> = {
  NEW: 'bg-amber-50 text-amber-700 ring-amber-200',
  CONTACTED: 'bg-blue-50 text-blue-700 ring-blue-200',
  QUALIFIED: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  QUOTE_SENT: 'bg-purple-50 text-purple-700 ring-purple-200',
  WON: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  LOST: 'bg-zinc-100 text-zinc-600 ring-zinc-200',
  DISQUALIFIED: 'bg-red-50 text-red-700 ring-red-200',
};

export default function LeadsPage() {
  const [status, setStatus] = useState<string>('ALL');
  const [q, setQ] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['leads', status, q],
    queryFn: () => api.get('/leads', { params: { status, q } }).then((r) => r.data as any),
  });

  const leads = data?.leads ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Povpraševanja</h1>
          <p className="text-xs text-zinc-500 mt-0.5">{total} povpraševanj{status !== 'ALL' ? ` v statusu ${LEAD_STATUS_LABELS[status] ?? status}` : ''}.</p>
        </div>
        <Link href="/chat" className="flex items-center gap-2 h-10 px-4 rounded-lg bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800">
          <Plus className="w-4 h-4" /> Nov (poklepet)
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Iskanje po naslovu, imenu, telefonu..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-zinc-300 bg-white text-sm focus:outline-none focus:border-zinc-900"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm focus:outline-none focus:border-zinc-900"
        >
          <option value="ALL">Vsi statusi</option>
          {Object.entries(LEAD_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-[11px] uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Naslov</th>
              <th className="text-left px-4 py-3 font-medium hidden lg:table-cell">Stranka</th>
              <th className="text-left px-4 py-3 font-medium hidden md:table-cell">Kaj</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              <th className="text-left px-4 py-3 font-medium hidden lg:table-cell">Ustvarjeno</th>
              <th className="text-right px-4 py-3 font-medium">Akcije</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {isLoading && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-400">Nalaganje…</td></tr>
            )}
            {!isLoading && leads.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-400">
                <TrendingUp className="w-8 h-8 mx-auto mb-2 text-zinc-300" />
                <p className="text-sm">Ni povpraševanj.</p>
                <p className="text-xs mt-0.5">Započnite z AI klepetom in povpraševanje bo shranjeno tu.</p>
              </td></tr>
            )}
            {leads.map((lead: any) => (
              <tr key={lead.id} className="hover:bg-zinc-50">
                <td className="px-4 py-3">
                  <div className="font-medium text-zinc-900">{lead.title}</div>
                  {lead.notes && <div className="text-xs text-zinc-500 truncate max-w-xs">{lead.notes}</div>}
                </td>
                <td className="px-4 py-3 hidden lg:table-cell">
                  <div className="text-zinc-700">{lead.contact?.displayName || lead.inquiry?.ime || '—'}</div>
                  <div className="text-[11px] text-zinc-400">{lead.contact?.phoneNumber ?? lead.inquiry?.telefon ?? ''}</div>
                </td>
                <td className="px-4 py-3 hidden md:table-cell text-zinc-600 max-w-[200px] truncate">{lead.inquiry?.kaj ?? '—'}</td>
                <td className="px-4 py-3">
                  <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ring-1', STATUS_COLORS[lead.status] ?? 'bg-zinc-100 text-zinc-600 ring-zinc-200')}>
                    {LEAD_STATUS_LABELS[lead.status] ?? lead.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-zinc-500 hidden lg:table-cell">{formatRelativeTime(lead.createdAt)}</td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/leads/${lead.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-900">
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
