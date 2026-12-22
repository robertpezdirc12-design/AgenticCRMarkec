'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { TrendingUp, MessageSquare, Receipt, BarChart3, ArrowRight, AlertCircle } from 'lucide-react';
import api from '@/lib/api-client';
import { formatMinor } from '@/lib/utils';

export default function HomePage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['analytics'],
    queryFn: () => api.get('/analytics').then((r) => r.data as any),
    retry: false,
  });

  // if the API is not reachable (e.g., demo without server), fall back to zeros but
  // still render the page with a clean error note.
  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-semibold tracking-tight mb-1">Dobrodošli v AgenticCRM</h1>
      <p className="text-sm text-zinc-500 mb-6">
        Povpraševanja, ponudbe in klepet — vse v slovenščini, brez samodejnega pošiljanja.
      </p>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>Analitika ni na voljo — preverite, da API teče in ste prijavljeni ({(error as Error).message}).</span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard title="Povpraševanja" value={isLoading ? '…' : String(data?.kpi?.totalLeads ?? 0)} accent />
        <KpiCard title="Pridobljena" value={isLoading ? '…' : String(data?.kpi?.wonLeads ?? 0)} />
        <KpiCard title="Ponudbe poslane" value={isLoading ? '…' : String(data?.kpi?.quotesSent ?? 0)} />
        <KpiCard title="Vrednost sprejetih ponudb" value={isLoading ? '…' : formatMinor(data?.kpi?.revenueMinor ?? 0)} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <QuickLink href="/chat" icon={MessageSquare} title="Klepet" desc="AI voden klepet za zbiranje povpraševanj" />
        <QuickLink href="/leads" icon={TrendingUp} title="Povpraševanja" desc="Pregled in statusi povpraševanj" />
        <QuickLink href="/quotes" icon={Receipt} title="Ponudbe" desc="Osnutki in potrjene ponudbe" />
        <QuickLink href="/analytics" icon={BarChart3} title="Analitika" desc="Statistična pregled zgodovine" />
      </div>
    </div>
  );
}

function KpiCard({ title, value, accent }: { title: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-xl p-4 ring-1 ${accent ? 'bg-zinc-900 text-white ring-zinc-900' : 'bg-white ring-zinc-200'}`}>
      <div className="text-xs font-medium uppercase tracking-wide opacity-70">{title}</div>
      <div className="text-2xl font-semibold mt-1 tabular-nums">{value}</div>
    </div>
  );
}

function QuickLink({ href, icon: Icon, title, desc }: { href: string; icon: any; title: string; desc: string }) {
  return (
    <Link href={href} className="group block rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-900 transition-colors">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-zinc-100 grid place-items-center">
          <Icon className="w-4.5 h-4.5 text-zinc-700" />
        </div>
        <div>
          <div className="text-sm font-medium">{title}</div>
          <div className="text-xs text-zinc-500">{desc}</div>
        </div>
        <ArrowRight className="ml-auto w-4 h-4 text-zinc-300 group-hover:text-zinc-900 transition-colors" />
      </div>
    </Link>
  );
}
