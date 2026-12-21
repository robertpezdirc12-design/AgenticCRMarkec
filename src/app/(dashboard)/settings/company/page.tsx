'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import api from '@/lib/api-client';
import { ACTIVITY_OPTIONS } from '@/lib/utils';
import { toast } from 'sonner';

interface Service { id: string; name: string; description: string; priceMinor: number; unit: string }

export default function CompanySettingsPage() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['company'],
    queryFn: () => api.get('/settings/company').then((r) => r.data as any),
  });

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [activity, setActivity] = useState('generale');
  const [description, setDescription] = useState('');
  const [services, setServices] = useState<Service[]>([]);
  const [aiPrompt, setAiPrompt] = useState('');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const c = data?.company;
    if (!c || loaded) return;
    setName(c.name ?? '');
    setEmail(c.email ?? '');
    setPhone(c.phone ?? '');
    setWebsite(c.website ?? '');
    setActivity(c.activity ?? 'generale');
    setDescription(c.description ?? '');
    setServices(Array.isArray(c.services) ? c.services : []);
    setAiPrompt(c.aiPrompt ?? '');
    setLoaded(true);
  }, [data, loaded]);

  const addService = () => setServices((prev) => [...prev, { id: `svc-${Date.now()}`, name: '', description: '', priceMinor: 0, unit: 'uro' }]);
  const updateService = (id: string, patch: Partial<Service>) => setServices((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const removeService = (id: string) => setServices((prev) => prev.filter((s) => s.id !== id));

  const save = async () => {
    setSaving(true);
    try {
      await api.put('/settings/company', {
        name: name.trim() || undefined,
        email: email.trim() || undefined,
        phone,
        website,
        activity,
        description,
        services: services.filter((s) => s.name.trim()),
        aiPrompt: aiPrompt.trim() || null,
      });
      toast.success('Podjetje shranjeno.');
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Napaka shranjevanja podjetja.');
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <div className="p-6 text-zinc-400 text-sm">Nalaganje…</div>;

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold tracking-tight mb-1">Podjetje</h1>
      <p className="text-sm text-zinc-500 mb-5">Tako podjetje (dejavnost + storitve) vliva na AI povpraševanja.</p>

      <div className="rounded-2xl border border-zinc-200 bg-white p-6">
        <label className="block mb-3">
          <span className="text-xs font-medium text-zinc-700">Ime podjetja</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full h-10 rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:border-zinc-900" />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <label className="block">
            <span className="text-xs font-medium text-zinc-700">E-pošta</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full h-10 rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:border-zinc-900" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-700">Telefon</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full h-10 rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:border-zinc-900" />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <label className="block">
            <span className="text-xs font-medium text-zinc-700">Spletna stran</span>
            <input value={website} onChange={(e) => setWebsite(e.target.value)} className="mt-1 w-full h-10 rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:border-zinc-900" placeholder="https://" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-700">Dejavnost</span>
            <select value={activity} onChange={(e) => setActivity(e.target.value)} className="mt-1 w-full h-10 rounded-lg border border-zinc-300 px-2 text-sm bg-white focus:outline-none focus:border-zinc-900">
              {ACTIVITY_OPTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          </label>
        </div>

        <label className="block mb-4">
          <span className="text-xs font-medium text-zinc-700">Opis</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:border-zinc-900" />
        </label>

        <div className="border-t border-zinc-200 pt-4 mb-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold">Storitve / cenik</h2>
            <button onClick={addService} className="text-xs font-medium text-zinc-700 inline-flex items-center gap-1 hover:text-zinc-900"><Plus className="w-3.5 h-3.5" /> Dodaj storitev</button>
          </div>
          {services.length === 0 ? (
            <p className="text-xs text-zinc-400 py-4 text-center">Ni storitev. Dodaj vsaj eno — AI jo uporablja pri vprašanjih.</p>
          ) : (
            <div className="space-y-2">
              {services.map((s) => (
                <div key={s.id} className="rounded-lg border border-zinc-200 p-3 grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-12 sm:col-span-5">
                    <input value={s.name} onChange={(e) => updateService(s.id, { name: e.target.value })} placeholder="Ime storitve" className="w-full h-9 rounded-md border border-zinc-300 px-2 text-sm focus:outline-none focus:border-zinc-900" />
                  </div>
                  <div className="col-span-12 sm:col-span-5">
                    <input value={s.description} onChange={(e) => updateService(s.id, { description: e.target.value })} placeholder="Kratka opis" className="w-full h-9 rounded-md border border-zinc-300 px-2 text-sm focus:outline-none focus:border-zinc-900" />
                  </div>
                  <div className="col-span-6 sm:col-span-2">
                    <input type="number" min="0" step="0.01" value={(s.priceMinor / 100).toFixed(2)} onChange={(e) => updateService(s.id, { priceMinor: Math.round(Number(e.target.value) * 100) || 0 })} className="w-full h-9 rounded-md border border-zinc-300 px-2 text-sm focus:outline-none focus:border-zinc-900" placeholder="Cena" />
                  </div>
                  <button onClick={() => removeService(s.id)} className="col-span-6 sm:col-span-1 h-9 w-9 rounded-md border border-zinc-200 grid place-items-center text-zinc-400 hover:text-red-600 hover:border-red-200" title="Odstrani"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-zinc-200 pt-4">
          <label className="block">
            <span className="text-xs font-medium text-zinc-700">AI prompt (neobvezna nadomestitev)</span>
            <textarea value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} rows={4} placeholder="Prazno = privzeti slovenski prompt. Napolnite le za posebne naloge." className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-zinc-900" />
          </label>
          <p className="text-[11px] text-zinc-400 mt-1.5">Nizka prioriteta: le za napredne. AI mora ostati v slovenščini.</p>
        </div>

        <div className="flex items-center gap-3 mt-5">
          <button onClick={save} disabled={saving} className="h-11 px-5 rounded-lg bg-zinc-900 text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-zinc-800 disabled:opacity-50">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Shrani nastavitve
          </button>
          <p className="text-[11px] text-zinc-400">Shranjevanje spreminja tudi AI navodila za klepet.</p>
        </div>
      </div>
    </div>
  );
}
