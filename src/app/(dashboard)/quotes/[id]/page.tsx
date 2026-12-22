'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import api from '@/lib/api-client';
import { QUOTE_STATUS_LABELS, formatMinor, formatDate, formatRelativeTime, cn } from '@/lib/utils';
import { toast } from 'sonner';

const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'bg-zinc-100 text-zinc-600 ring-zinc-200',
  SENT: 'bg-blue-50 text-blue-700 ring-blue-200',
  ACCEPTED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  REJECTED: 'bg-red-50 text-red-700 ring-red-200',
  EXPIRED: 'bg-amber-50 text-amber-700 ring-amber-200',
  CANCELLED: 'bg-zinc-100 text-zinc-500 ring-zinc-200',
};

export default function QuoteDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [saving, setSaving] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['quote', id],
    queryFn: () => api.get(`/quotes/${id}`).then((r) => r.data as any),
    enabled: !!id,
  });

  const quote = data?.quote;

  const setStatus = async (status: string) => {
    setSaving(true);
    try {
      await api.patch(`/quotes/${id}`, { status });
      toast.success('Status ponudbe spremenjen.');
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Napaka pri posodobitvi.');
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <div className="p-6 text-zinc-400 text-sm">Nalaganje…</div>;
  if (error || !quote) return (
    <div className="p-6 max-w-lg mx-auto">
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">Ponudba ni bila najdena.</div>
      <Link href="/quotes" className="inline-flex items-center gap-1.5 mt-4 text-sm text-zinc-600 underline underline-offset-2">← Nazaj na ponudbe</Link>
    </div>
  );

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <Link href="/quotes" className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 mb-4"><ArrowLeft className="w-3.5 h-3.5" /> Nazaj na ponudbe</Link>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{quote.title ?? 'Ponudba'}</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            <span className="font-mono">{quote.quoteNumber}</span> · Ustvarjeno {formatRelativeTime(quote.createdAt)}
          </p>
        </div>
        <span className={cn('inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium ring-1', STATUS_COLORS[quote.status] ?? 'bg-zinc-100 text-zinc-600 ring-zinc-200')}>
          {QUOTE_STATUS_LABELS[quote.status] ?? quote.status}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2 rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex justify-between text-sm mb-1">
            <span className="text-zinc-500">Stranka</span>
            <span className="font-medium text-zinc-900">{quote.customer?.displayName ?? (quote.lead ? quote.lead.title : '—')}</span>
          </div>
          {quote.description && <p className="text-sm text-zinc-600 mt-2 leading-relaxed">{quote.description}</p>}
          {quote.validUntil && <p className="text-xs text-zinc-500 mt-2">Velja do: {formatDate(quote.validUntil)}</p>}

          <div className="mt-5">
            <h2 className="text-[11px] uppercase tracking-wide font-semibold text-zinc-500 mb-2">Postavke</h2>
            <table className="w-full text-sm">
              <thead className="text-[11px] uppercase text-zinc-400"><tr><th className="text-left py-1.5">Opis</th><th className="text-right py-1.5">Količina</th><th className="text-right py-1.5">Cena</th><th className="text-right py-1.5">Skupaj</th></tr></thead>
              <tbody className="divide-y divide-zinc-100">
                {quote.lineItems?.map((i: any) => (
                  <tr key={i.id}>
                    <td className="py-2 text-zinc-800">{i.description}</td>
                    <td className="py-2 text-right tabular-nums text-zinc-600">{i.quantity}</td>
                    <td className="py-2 text-right tabular-nums text-zinc-600">{formatMinor(i.unitPriceMinor)}</td>
                    <td className="py-2 text-right tabular-nums font-medium">{formatMinor(i.lineTotalMinor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-zinc-200 mt-4 pt-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-zinc-600"><span>Podseštevek</span><span className="tabular-nums">{formatMinor(quote.subtotal)}</span></div>
            {quote.discount > 0 && <div className="flex justify-between text-zinc-600"><span>Popust</span><span className="tabular-nums">− {formatMinor(quote.discount)}</span></div>}
            {quote.tax > 0 && <div className="flex justify-between text-zinc-600"><span>DDV</span><span className="tabular-nums">{formatMinor(quote.tax)}</span></div>}
            <div className="flex justify-between font-semibold text-base pt-2 border-t border-zinc-200"><span>Skupaj</span><span className="tabular-nums">{formatMinor(quote.total)}</span></div>
          </div>
        </div>

        <aside className="space-y-3">
          <div className="rounded-xl border border-zinc-200 bg-white p-4">
            <h2 className="text-sm font-semibold mb-2">Status</h2>
            <p className="text-[11px] text-zinc-500 mb-3">Vsi statusi so samo zaradi vaše odločitve — ni nič poslano samodejno.</p>
            <div className="flex flex-col gap-2">
              {['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'].map((s) => (
                <button
                  key={s}
                  onClick={() => setStatus(s)}
                  disabled={saving || quote.status === s}
                  className={cn('h-9 px-3 rounded-md text-xs font-medium border text-left transition-colors', quote.status === s ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-300 hover:border-zinc-500')}
                >
                  {QUOTE_STATUS_LABELS[s] ?? s}
                </button>
              ))}
            </div>
          </div>
          {quote.leadId && (
            <div className="rounded-xl border border-zinc-200 bg-white p-4">
              <h2 className="text-sm font-semibold mb-1">Povpraševanje</h2>
              <Link href={`/leads/${quote.leadId}`} className="text-xs text-zinc-600 underline underline-offset-2">Ogledi pravilo: {quote.lead?.title ?? '—'}</Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
