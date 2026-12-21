'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import api from '@/lib/api-client';
import { formatMinor } from '@/lib/utils';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend } from 'recharts';

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#6366f1', '#94a3b8'];

export default function AnalyticsPage() {
  const { data, error } = useQuery({
    queryKey: ['analytics'],
    queryFn: () => api.get('/analytics').then((r) => r.data as any),
  });

  const kpi = data?.kpi ?? {};
  const byStatus = data?.byStatus ?? [];
  const monthly = data?.monthly ?? [];
  const recent = data?.recent ?? [];

  const statusData = byStatus.map((s: any) => ({ name: s.status, value: s.count }));

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-semibold tracking-tight mb-1">Analitika</h1>
      <p className="text-sm text-zinc-500 mb-5">Preprosto spremljanje povpraševanj, ponudb in prihodkov.</p>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> <span>Analitika ni na voljo — preverite API ({(error as Error).message}).</span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <KpiCard title="Povpraševanja" value={kpi.totalLeads ?? 0} />
        <KpiCard title="Nov/Active" value={kpi.newLeads ?? 0} />
        <KpiCard title="Pridobljena" value={kpi.wonLeads ?? 0} accent="emerald" />
        <KpiCard title="Izgubljena" value={kpi.lostLeads ?? 0} accent="red" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold mb-3">Statusi povpraševanj</h2>
          {statusData.length === 0 ? (
            <p className="text-xs text-zinc-400 py-8 text-center">Še ni podatkov.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} paddingAngle={3}>
                  {statusData.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold mb-3">Novi povpraševanji (6 mesecev)</h2>
          {monthly.length === 0 ? (
            <p className="text-xs text-zinc-400 py-8 text-center">Še ni podatkov.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} width={30} />
                <Tooltip />
                <Bar dataKey="count" fill="#0f0f10" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold mb-3">Recent povpraševanja</h2>
          <ul className="divide-y divide-zinc-100">
            {recent.length === 0 && <li className="py-6 text-center text-xs text-zinc-400">Še ni podatkov.</li>}
            {recent.map((r: any) => (
              <li key={r.id} className="py-2 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium">{r.title}</div>
                  <div className="text-[11px] text-zinc-400">{r.contactName ?? '—'} · {new Date(r.createdAt).toLocaleDateString('sl-SI')}</div>
                </div>
                <StatusPill status={r.status} />
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold mb-3">Prihodki</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-zinc-50 p-3">
              <div className="text-[11px] text-zinc-500">Prihodki (sprejete ponudbe)</div>
              <div className="text-lg font-semibold tabular-nums mt-1">{formatMinor(kpi.revenueMinor ?? 0)}</div>
            </div>
            <div className="rounded-lg bg-zinc-50 p-3">
              <div className="text-[11px] text-zinc-500">Skupno vse ponudbe</div>
              <div className="text-lg font-semibold tabular-nums mt-1">{formatMinor(kpi.quotesTotalMinor ?? 0)}</div>
            </div>
          </div>
          <p className="text-[11px] text-zinc-400 mt-3">Sprejete ponudbe in prihodki so prikazni, vendar brez samodejnih plačil.</p>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ title, value, accent }: { title: string; value: number; accent?: 'emerald' | 'red' | undefined }) {
  const cls = accent === 'emerald' ? 'bg-emerald-50 border-emerald-200' : accent === 'red' ? 'bg-red-50 border-red-200' : 'bg-white border-zinc-200';
  return (
    <div className={`rounded-xl border p-4 ${cls}`}>
      <div className="text-[11px] uppercase tracking-wide font-medium text-zinc-500">{title}</div>
      <div className="text-2xl font-semibold tabular-nums mt-1">{value}</div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = { NEW: 'bg-amber-50 text-amber-700 ring-amber-200', WON: 'bg-emerald-50 text-emerald-700 ring-emerald-200', LOST: 'bg-red-50 text-red-700 ring-red-200', default: 'bg-blue-50 text-blue-700 ring-blue-200' };
  return <span className={`text-[10px] font-medium rounded-md px-2 py-0.5 ring-1 ${map[status] ?? map.default}`}>{status}</span>;
}
