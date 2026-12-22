'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2, Save, Plus, X } from 'lucide-react';
import api from '@/lib/api-client';
import { formatMinor } from '@/lib/utils';
import { toast as sonnerToast } from 'sonner';

interface LineItem { id: string; description: string; quantity: number; unitPriceMinor: number }

export default function NewQuotePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const leadId = searchParams.get('leadId');

  const [title, setTitle] = useState('');
  const [contactId, setContactId] = useState('');
  const [description, setDescription] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [discount, setDiscount] = useState(0);
  const [taxBps, setTaxBps] = useState(0);
  const [lineItems, setLineItems] = useState<LineItem[]>([
    { id: '1', description: '', quantity: 1, unitPriceMinor: 0 },
  ]);
  const [saving, setSaving] = useState(false);

  const subtotal = useMemo(() => lineItems.reduce((a, i) => a + Math.round(i.quantity * i.unitPriceMinor), 0), [lineItems]);
  const tax = Math.round((subtotal - discount) * (taxBps / 10000));
  const total = Math.max(0, subtotal - discount + tax);

  useEffect(() => {
    if (!leadId) return;
    api.get(`/leads/${leadId}`).then((r) => {
      const l = r.data?.lead;
      if (!l) return;
      setTitle((t) => t || `Ponudba — ${l.inquiry?.kaj ?? l.title}`);
      if (l.contact?.id) setContactId(l.contact.id);
    }).catch(() => {});
  }, [leadId]);

  const updateItem = (id: string, patch: Partial<LineItem>) => {
    setLineItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  };

  const addItem = () => setLineItems((prev) => [...prev, { id: `${Date.now()}-${prev.length}`, description: '', quantity: 1, unitPriceMinor: 0 }]);
  const removeItem = (id: string) => setLineItems((prev) => (prev.length <= 1 ? prev : prev.filter((i) => i.id !== id)));

  const save = async () => {
    setSaving(true);
    try {
      const cleaned = lineItems
        .filter((i) => i.description.trim())
        .map((i) => ({ description: i.description.trim(), quantity: Number(i.quantity) || 1, unitPriceMinor: Math.round(Number(i.unitPriceMinor) || 0) }));
      if (!cleaned.length) {
        sonnerToast.error('Dodajte vsaj eno postavko.');
        setSaving(false);
        return;
      }
      const res = await api.post('/quotes', {
        title: title.trim() || 'Ponudba',
        leadId: leadId ?? undefined,
        contactId: contactId || undefined,
        description,
        validUntil: validUntil ? new Date(validUntil).toISOString() : null,
        discount,
        taxBps,
        lineItems: cleaned,
        currency: 'EUR',
      });
      const q = res.data?.quote;
      sonnerToast.success('Ponudba shranjena.');
      if (q?.id) router.push(`/quotes/${q.id}`);
    } catch (err: any) {
      sonnerToast.error(err?.response?.data?.error ?? 'Napaka shranjevanja ponudbe.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <Link href={leadId ? `/leads/${leadId}` : '/quotes'} className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-900 mb-4">
        <ArrowLeft className="w-3.5 h-3.5" /> {leadId ? 'Nazaj na povpraševanje' : 'Nazaj na ponudbe'}
      </Link>

      <div className="rounded-2xl border border-zinc-200 bg-white p-6">
        <h1 className="text-xl font-semibold tracking-tight mb-4">Nova ponudba</h1>

        <label className="block mb-3">
          <span className="text-xs font-medium text-zinc-700">Naslov</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full h-10 rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:border-zinc-900" placeholder="Npr. Zamenjava pipe" />
        </label>

        <label className="block mb-3">
          <span className="text-xs font-medium text-zinc-700">Opis</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:border-zinc-900" placeholder="Povzetek opravila..." />
        </label>

        <div className="flex gap-2 mb-3">
          <label className="block flex-1">
            <span className="text-xs font-medium text-zinc-700">Velja do</span>
            <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="mt-1 w-full h-10 rounded-lg border border-zinc-300 px-2 text-sm focus:outline-none focus:border-zinc-900" />
          </label>
          <label className="block flex-1">
            <span className="text-xs font-medium text-zinc-700">Popust (EUR)</span>
            <input type="number" step="0.01" min="0" value={(discount / 100).toFixed(2)} onChange={(e) => setDiscount(Math.round(Number(e.target.value || 0) * 100))} className="mt-1 w-full h-10 rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:border-zinc-900" />
          </label>
          <label className="block w-32">
            <span className="text-xs font-medium text-zinc-700">DDV (%)</span>
            <input type="number" step="0.5" min="0" value={(taxBps / 100).toFixed(2)} onChange={(e) => setTaxBps(Math.round(Number(e.target.value || 0) * 100))} className="mt-1 w-full h-10 rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:border-zinc-900" />
          </label>
        </div>

        <div className="mb-3">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Postavke</h2>
            <button onClick={addItem} className="text-xs font-medium text-zinc-700 inline-flex items-center gap-1 hover:text-zinc-900"><Plus className="w-3.5 h-3.5" /> Dodaj</button>
          </div>
          <div className="space-y-2">
            {lineItems.map((item) => (
              <div key={item.id} className="rounded-lg border border-zinc-200 p-3 grid grid-cols-12 gap-2 items-end">
                <label className="col-span-12 sm:col-span-5">
                  <span className="text-[10px] uppercase tracking-wide text-zinc-400">Opis</span>
                  <input value={item.description} onChange={(e) => updateItem(item.id, { description: e.target.value })} className="mt-0.5 w-full h-9 rounded-md border border-zinc-300 px-2 text-sm focus:outline-none focus:border-zinc-900" placeholder="Zamenjava pipe" />
                </label>
                <label className="col-span-4 sm:col-span-2">
                  <span className="text-[10px] uppercase tracking-wide text-zinc-400">Količina</span>
                  <input type="number" min="1" step="1" value={item.quantity} onChange={(e) => updateItem(item.id, { quantity: Number(e.target.value) || 1 })} className="mt-0.5 w-full h-9 rounded-md border border-zinc-300 px-2 text-sm focus:outline-none focus:border-zinc-900" />
                </label>
                <label className="col-span-7 sm:col-span-4">
                  <span className="text-[10px] uppercase tracking-wide text-zinc-400">Cena (EUR)</span>
                  <input type="number" min="0" step="0.01" value={(item.unitPriceMinor / 100).toFixed(2)} onChange={(e) => updateItem(item.id, { unitPriceMinor: Math.round(Number(e.target.value) * 100) || 0 })} className="mt-0.5 w-full h-9 rounded-md border border-zinc-300 px-2 text-sm focus:outline-none focus:border-zinc-900" />
                </label>
                <button onClick={() => removeItem(item.id)} className="col-span-1 sm:col-span-1 self-end h-9 w-9 rounded-md border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-200 grid place-items-center" title="Odstrani">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg bg-zinc-50 border border-zinc-200 p-4 text-sm space-y-1.5">
          <div className="flex justify-between text-zinc-600"><span>Podseštevek</span><span className="tabular-nums">{formatMinor(subtotal)}</span></div>
          {discount > 0 && <div className="flex justify-between text-zinc-600"><span>Popust</span><span className="tabular-nums">− {formatMinor(discount)}</span></div>}
          {tax > 0 && <div className="flex justify-between text-zinc-600"><span>DDV ({(taxBps / 100).toFixed(2)}%)</span><span className="tabular-nums">{formatMinor(tax)}</span></div>}
          <div className="flex justify-between pt-2 border-t border-zinc-200 font-semibold text-base"><span>Skupaj</span><span className="tabular-nums">{formatMinor(total)}</span></div>
        </div>

        <div className="flex items-center gap-3 mt-5">
          <button onClick={save} disabled={saving} className="h-11 px-5 rounded-lg bg-zinc-900 text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-zinc-800 disabled:opacity-50">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Shrani ponudbo
          </button>
          <p className="text-[11px] text-zinc-400">Status: <span className="font-medium">Osnutek</span> — ni samodejno poslana.</p>
        </div>
      </div>
    </div>
  );
}
