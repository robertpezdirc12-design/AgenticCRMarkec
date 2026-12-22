'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, TrendingUp, Receipt, RotateCcw, Check } from 'lucide-react';
import { LEAD_STATUS_LABELS, QUOTE_STATUS_LABELS, formatMinor } from '@/lib/utils';
import { cycle } from '@/lib/demo-cycle';

const LEAD_FLOW = ['NEW', 'CONTACTED', 'QUALIFIED', 'QUOTE_SENT', 'WON'] as const;
const QUOTE_FLOW = ['DRAFT', 'SENT', 'ACCEPTED'] as const;
const STORAGE_KEY = 'agentic-crm.demo-state.v1';

interface DemoLead { id: string; title: string; status: string; contact: string; time: string; estimated: number }
interface DemoQuote { number: string; title: string; status: string; total: number }

const DEFAULT_LEADS: DemoLead[] = [
  { id: 'demo-1', title: 'Zamenjava pipe za kopalnico', status: 'NEW', contact: 'Luka Novak', time: 'pred 5 min.', estimated: 29000 },
  { id: 'demo-2', title: 'Servis za toplovodni kotel', status: 'CONTACTED', contact: 'Marina Kovač', time: 'pred 1 h', estimated: 18000 },
  { id: 'demo-3', title: 'Prenova kuhinje', status: 'QUALIFIED', contact: 'Ana Petrović', time: 'pred 3 h', estimated: 450000 },
  { id: 'demo-4', title: 'Montaža dvigala', status: 'QUOTE_SENT', contact: 'Biro Ogrinc', time: 'včeraj', estimated: 120000 },
  { id: 'demo-5', title: 'Popravilo stroja', status: 'WON', contact: 'ETA-servis', time: 'pred 2 d.', estimated: 32000 },
];

const DEFAULT_QUOTES: DemoQuote[] = [
  { number: 'PON-2026-0142', title: 'Zamenjava pipe', status: 'SENT', total: 12900 },
  { number: 'PON-2026-0141', title: 'Servis kotla', status: 'ACCEPTED', total: 8900 },
  { number: 'PON-2026-0140', title: 'Prenova kuhinje', status: 'DRAFT', total: 48900 },
];

const STATUS_STYLE: Record<string, string> = {
  NEW: 'bg-sky-50 text-sky-700 ring-sky-200',
  CONTACTED: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  QUALIFIED: 'bg-amber-50 text-amber-700 ring-amber-200',
  QUOTE_SENT: 'bg-violet-50 text-violet-700 ring-violet-200',
  WON: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  LOST: 'bg-zinc-50 text-zinc-500 ring-zinc-200',
  DRAFT: 'bg-zinc-50 text-zinc-600 ring-zinc-200',
  SENT: 'bg-sky-50 text-sky-700 ring-sky-200',
  ACCEPTED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-700 ring-rose-200',
  EXPIRED: 'bg-zinc-50 text-zinc-500 ring-zinc-200',
  CANCELLED: 'bg-rose-50 text-rose-700 ring-rose-200',
};

export default function DemoPage() {
  const [leads, setLeads] = useState<DemoLead[]>(DEFAULT_LEADS);
  const [quotes, setQuotes] = useState<DemoQuote[]>(DEFAULT_QUOTES);
  const [hydrated, setHydrated] = useState(false);

  // Hydrate from localStorage (demo works without a database).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { leads?: DemoLead[]; quotes?: DemoQuote[] };
        if (Array.isArray(parsed.leads) && parsed.leads.length) setLeads(parsed.leads);
        if (Array.isArray(parsed.quotes) && parsed.quotes.length) setQuotes(parsed.quotes);
      }
    } catch { /* ignore */ }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ leads, quotes })); } catch { /* ignore */ }
  }, [leads, quotes, hydrated]);

  const advanceLead = (id: string) =>
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: cycle(LEAD_FLOW, l.status) } : l)));

  const advanceQuote = (number: string) =>
    setQuotes((prev) => prev.map((q) => (q.number === number ? { ...q, status: cycle(QUOTE_FLOW, q.status) } : q)));

  const reset = () => { setLeads(DEFAULT_LEADS); setQuotes(DEFAULT_QUOTES); };

  const kpi = useMemo(() => {
    const total = leads.length;
    const fresh = leads.filter((l) => l.status === 'NEW').length;
    const won = leads.filter((l) => l.status === 'WON').length;
    const revenue = quotes.filter((q) => q.status === 'ACCEPTED').reduce((a, q) => a + q.total, 0);
    return { total, fresh, won, revenue };
  }, [leads, quotes]);

  return (
    <main className="min-h-screen bg-[#fafafa]">
      <header className="border-b border-zinc-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-zinc-900 text-white grid place-items-center text-sm font-bold">A</div>
            <span className="font-semibold">AgenticCRM</span>
            <span className="text-[10px] uppercase tracking-wide font-semibold text-zinc-500 bg-zinc-100 rounded-md px-2 py-0.5 ml-1">Demo</span>
          </div>
          <button onClick={reset} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 hover:text-zinc-900">
            <RotateCcw className="w-3.5 h-3.5" /> Ponastavi demo
          </button>
        </div>
      </header>

      <section className="max-w-6xl mx-auto px-6 py-10">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight">Slovenski AI CRM za mala podjetja</h1>
          <p className="text-sm text-zinc-500 mt-3 leading-relaxed">
            Klepet → povpraševanje → statusi → osnutek odgovora/ponudbe. <strong>Nobena stvar se ne pošlje samodejno</strong> — človek potrdi.
          </p>
          <div className="mt-4 flex items-center gap-3">
            <Link href="/login" className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800">
              Prijava <ArrowRight className="w-4 h-4" />
            </Link>
            <span className="text-[11px] text-zinc-400">Demo brez registracije · shranjuje se lokalno (localStorage)</span>
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-6 pb-12">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="rounded-xl bg-zinc-900 text-white p-4"><div className="text-[11px] uppercase tracking-wide opacity-70">Povpraševanja</div><div className="text-2xl font-semibold mt-1 tabular-nums">{kpi.total}</div></div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4"><div className="text-[11px] uppercase tracking-wide text-zinc-500">Nova</div><div className="text-2xl font-semibold mt-1 tabular-nums">{kpi.fresh}</div></div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4"><div className="text-[11px] uppercase tracking-wide text-zinc-500">Pridobljena</div><div className="text-2xl font-semibold mt-1 tabular-nums">{kpi.won}</div></div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4"><div className="text-[11px] uppercase tracking-wide text-zinc-500">Vrednost sprejetih ponudb</div><div className="text-2xl font-semibold mt-1 tabular-nums">{formatMinor(kpi.revenue)}</div></div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-sm font-semibold mb-1 flex items-center gap-2"><TrendingUp className="w-4 h-4" /> Demo povpraševanja</h2>
            <p className="text-[11px] text-zinc-400 mb-3">Kliknite status, da ga napredujete: Nov → Obveščen → Kvalificiran → Poslano → Pridobljeno. Končni status ni reverzibilen — potrdite z reset.</p>
            <ul className="divide-y divide-zinc-100">
              {leads.map((l) => {
                const terminal = l.status === 'WON';
                return (
                <li key={l.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{l.title}</div>
                    <div className="text-[11px] text-zinc-400">{l.contact} · {l.time} · {formatMinor(l.estimated)}</div>
                  </div>
                  <button
                    onClick={() => !terminal && advanceLead(l.id)}
                    disabled={terminal}
                    className={`text-[10px] font-medium rounded-md px-2.5 py-1 ring-1 transition-colors ${terminal ? 'cursor-default opacity-90' : 'hover:brightness-95'} ${STATUS_STYLE[l.status] ?? 'bg-zinc-50 text-zinc-600 ring-zinc-200'}`}
                    title={terminal ? 'Končni status — nikoli se ne zavrti nazaj brez potrditve' : 'Kliknite za naslednji status'}
                  >
                    {LEAD_STATUS_LABELS[l.status] ?? l.status}
                  </button>
                </li>
                );
              })}
            </ul>
            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-emerald-600">
              <Check className="w-3.5 h-3.5" /> Nobena stvar se ne pošlje — potrdite jo sami.
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-sm font-semibold mb-1 flex items-center gap-2"><Receipt className="w-4 h-4" /> Demo ponudbe</h2>
            <p className="text-[11px] text-zinc-400 mb-3">Kliknite status, da ga napredujete: Osnutek → Poslana → Sprejeta. Končni status ni reverzibilen — potrdite z reset.</p>
            <ul className="divide-y divide-zinc-100">
              {quotes.map((q) => {
                const terminal = q.status === 'ACCEPTED';
                return (
                <li key={q.number} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{q.number} — {q.title}</div>
                    <div className="text-[11px] text-zinc-400">{q.number.replace('PON-', '')}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-sm font-semibold tabular-nums">{formatMinor(q.total)}</div>
                    <button
                      onClick={() => !terminal && advanceQuote(q.number)}
                      disabled={terminal}
                      className={`text-[10px] font-medium rounded-md px-2.5 py-1 ring-1 transition-colors ${terminal ? 'cursor-default opacity-90' : 'hover:brightness-95'} ${STATUS_STYLE[q.status] ?? 'bg-zinc-50 text-zinc-600 ring-zinc-200'}`}
                      title={terminal ? 'Končni status — nikoli se ne zavrti nazaj brez potrditve' : 'Kliknite za naslednji status'}
                    >
                      {QUOTE_STATUS_LABELS[q.status] ?? q.status}
                    </button>
                  </div>
                </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-6 flex items-center justify-between text-xs text-zinc-400">
          <span>AgenticCRM — slovenski AI CRM za mala podjetja (v razvoju)</span>
          <span>Demo brez baze · lokalno shranjeno</span>
        </div>
      </footer>
    </main>
  );
}
