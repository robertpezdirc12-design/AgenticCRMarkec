import Link from 'next/link';
import { TrendingUp, Receipt, ArrowRight } from 'lucide-react';
import { LEAD_STATUS_LABELS, formatMinor } from '@/lib/utils';

const DEMO_LEADS = [
  { id: 'demo-1', title: 'Zamenjava pipe za kopalnico', status: 'NEW', contact: 'Slovenia Adria', time: 'pred 5 min.' },
  { id: 'demo-2', title: 'Servis za toplovodni kotel', status: 'CONTACTED', contact: 'Marina Kovač', time: 'pred 1 h' },
  { id: 'demo-3', title: 'Prenova kuhinje', status: 'QUALIFIED', contact: 'Luka Novak', time: 'pred 3 h' },
  { id: 'demo-4', title: 'Montaža dvigala', status: 'QUOTE_SENT', contact: 'Biro Ogrinc', time: 'včeraj' },
  { id: 'demo-5', title: 'Popravilo stroja', status: 'WON', contact: 'ETA-servis', time: 'pred 2 d.' },
];

const DEMO_QUOTES = [
  { number: 'PON-2026-0142', title: 'Zamenjava pipe', status: 'SENT', total: 12900 },
  { number: 'PON-2026-0141', title: 'Servis kotla', status: 'ACCEPTED', total: 8900 },
  { number: 'PON-2026-0140', title: 'Prenova kuhinje', status: 'DRAFT', total: 48900 },
];

export default function DemoPage() {
  return (
    <main className="min-h-screen bg-[#fafafa]">
      <header className="border-b border-zinc-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-zinc-900 text-white grid place-items-center text-sm font-bold">A</div>
            <span className="font-semibold">AgenticCRM</span>
            <span className="text-[10px] uppercase tracking-wide font-semibold text-zinc-500 bg-zinc-100 rounded-md px-2 py-0.5 ml-1">Demo</span>
          </div>
          <Link href="/login" className="text-xs font-medium text-zinc-600 hover:text-zinc-900 underline underline-offset-2">Prijava →</Link>
        </div>
      </header>

      <section className="max-w-6xl mx-auto px-6 py-10">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight">Slovenian AI CRM za mala podjetja</h1>
          <p className="text-sm text-zinc-500 mt-3 leading-relaxed">
            Klepet → povpraševanje → statusi → osnutek odgovora/ponudbe. <strong>Nobena stvar se ne pošlje samodejno</strong> — človek potrdi.
            Demo brez prijava: vpogled v podatke, ne v edit.
          </p>
          <Link href="/login" className="mt-6 inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800">
            Prijava <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-6 pb-12">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="rounded-xl bg-zinc-900 text-white p-4"><div className="text-[11px] uppercase tracking-wide opacity-70">Povpraševanja</div><div className="text-2xl font-semibold mt-1 tabular-nums">5</div></div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4"><div className="text-[11px] uppercase tracking-wide text-zinc-500">Nov</div><div className="text-2xl font-semibold mt-1 tabular-nums">1</div></div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4"><div className="text-[11px] uppercase tracking-wide text-zinc-500">Sprejete ponudbe</div><div className="text-2xl font-semibold mt-1 tabular-nums">1</div></div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4"><div className="text-[11px] uppercase tracking-wide text-zinc-500">Prihodki</div><div className="text-2xl font-semibold mt-1 tabular-nums">{formatMinor(8900)}</div></div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><TrendingUp className="w-4 h-4" /> Demo povpraševanja</h2>
            <ul className="divide-y divide-zinc-100">
              {DEMO_LEADS.map((l) => (
                <li key={l.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium">{l.title}</div>
                    <div className="text-[11px] text-zinc-400">{l.contact} · {l.time}</div>
                  </div>
                  <span className="text-[10px] font-medium rounded-md px-2 py-0.5 ring-1 ring-zinc-200 bg-zinc-50 text-zinc-600">{LEAD_STATUS_LABELS[l.status] ?? l.status}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><Receipt className="w-4 h-4" /> Demo ponudbe</h2>
            <ul className="divide-y divide-zinc-100">
              {DEMO_QUOTES.map((q) => (
                <li key={q.number} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium">{q.number} — {q.title}</div>
                    <div className="text-[11px] text-zinc-400">{q.status}</div>
                  </div>
                  <div className="text-sm font-semibold tabular-nums">{formatMinor(q.total)}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-6 flex items-center justify-between text-xs text-zinc-400">
          <span>AgenticCRM — slovenski AI CRM za mala podjetja (v razvoju)</span>
          <span>MIT licenca</span>
        </div>
      </footer>
    </main>
  );
}
