'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Clock, Phone, MapPin, Calendar, Wrench, User, Receipt, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '@/lib/api-client';
import { LEAD_STATUS_LABELS, formatDate, formatRelativeTime, cn } from '@/lib/utils';
import { toast } from 'sonner';

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [status, setStatus] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['lead', id],
    queryFn: () => api.get(`/leads/${id}`).then((r) => r.data as any),
    enabled: !!id,
  });

  useEffect(() => {
    if (data?.lead) {
      setStatus(data.lead.status);
      setTitle(data.lead.title);
      setNotes(data.lead.notes ?? '');
    }
  }, [data]);

  const save = async () => {
    setSaving(true);
    try {
      await api.patch(`/leads/${id}`, { status, title, notes });
      toast.success('Povpraševanje shranjeno.');
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Napaka shranjevanja.');
    } finally {
      setSaving(false);
    }
  };

  const lead = data?.lead;
  const quotes = data?.quotes ?? [];

  if (isLoading) return <div className="p-6 text-zinc-400 text-sm">Nalaganje…</div>;
  if (error || !lead) return (
    <div className="p-6 max-w-lg mx-auto">
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-start gap-2 text-sm text-red-700">
        <AlertCircle className="w-4 h-4 mt-0.5" />
        <span>Povpraševanje ni bilo najdeno ali je bilo brisano.</span>
      </div>
      <Link href="/leads" className="inline-flex items-center gap-1.5 mt-4 text-sm text-zinc-600 underline underline-offset-2">← Nazaj na povpraševanja</Link>
    </div>
  );

  const inquiry = lead.inquiry ?? {};

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <Link href="/leads" className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 mb-4"><ArrowLeft className="w-3.5 h-3.5" /> Nazaj na povpraševanja</Link>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{lead.title}</h1>
          <p className="text-xs text-zinc-500 mt-0.5">Ustvarjeno {formatRelativeTime(lead.createdAt)} · Status: <span className="font-medium text-zinc-700">{LEAD_STATUS_LABELS[lead.status] ?? lead.status}</span></p>
        </div>
        <Link href={`/quotes/new?leadId=${lead.id}`} className="h-10 px-4 rounded-lg bg-zinc-900 text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-zinc-800">
          <Receipt className="w-4 h-4" /> Ustvari ponudbo
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Inquiry summary */}
        <div className="lg:col-span-1 rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold mb-3">Podrobnosti</h2>
          <dl className="space-y-2.5 text-sm">
            <Row icon={Wrench} label="Kaj" value={inquiry.kaj} />
            <Row icon={MapPin} label="Kje" value={inquiry.kje} />
            <Row icon={Calendar} label="Kdaj" value={inquiry.kdaj} />
            <Row icon={User} label="Ime" value={inquiry.ime} />
            <Row icon={Phone} label="Telefon" value={inquiry.telefon} />
            <Row icon={Clock} label="Naslednja dejavnost" value={lead.nextActionAt ? formatDate(lead.nextActionAt) : null} />
          </dl>
        </div>

        {/* Form */}
        <div className="lg:col-span-2 rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold mb-3">Nastavitve</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-zinc-700">Naslov</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full h-10 rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:border-zinc-900" />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700">Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="mt-1 w-full h-10 rounded-lg border border-zinc-300 px-2 text-sm focus:outline-none focus:border-zinc-900 bg-white">
                {Object.entries(LEAD_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
          <label className="block mt-3">
            <span className="text-xs font-medium text-zinc-700">Opombe</span>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={5} className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:border-zinc-900" placeholder="Opombe o povpraševanju..." />
          </label>
          <div className="flex items-center gap-3 mt-4">
            <button onClick={save} disabled={saving} className="h-10 px-4 rounded-lg bg-zinc-900 text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-zinc-800 disabled:opacity-50">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Shrani
            </button>
            <span className="text-[11px] text-zinc-400">Status se spremeni samo po vaši odločitvi.</span>
          </div>
        </div>
      </div>

      {/* Related quotes */}
      <div className="mt-6">
        <h2 className="text-sm font-semibold mb-2">Povezane ponudbe ({quotes.length})</h2>
        {quotes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-xs text-zinc-500">Še ni ponudbe. Ustvari novo s klikom na gumb zgoraj.</div>
        ) : (
          <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white">
            {quotes.map((q: any) => (
              <li key={q.id}>
                <Link href={`/quotes/${q.id}`} className="flex items-center justify-between p-4 hover:bg-zinc-50">
                  <div>
                    <div className="text-sm font-medium">{q.quote_number} — {q.title ?? 'Ponudba'}</div>
                    <div className="text-[11px] text-zinc-500">Status: {q.status}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold tabular-nums">{((q.total ?? 0) / 100).toFixed(2)} EUR</div>
                    <div className="text-[10px] text-zinc-400">{q.sent_at ? `Posdeno ${formatDate(q.sent_at)}` : 'Osnutek'}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Row({ icon: Icon, label, value }: { icon: any; label: string; value: string | null | undefined }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="w-4 h-4 mt-0.5 text-zinc-400 shrink-0" />
      <div className="flex-1">
        <div className="text-[10px] uppercase tracking-wide font-medium text-zinc-500">{label}</div>
        <div className={cn('text-sm', value ? 'text-zinc-900' : 'text-zinc-400')}>{value ?? '—'}</div>
      </div>
    </div>
  );
}
