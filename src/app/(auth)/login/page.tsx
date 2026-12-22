'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Mail, Lock, LogIn, Loader2, AlertCircle } from 'lucide-react';
import { useAuthStore } from '@/stores/auth.store';

export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Prijava ni uspela.');

      setAuth(
        {
          id: data.user.id,
          email: data.user.email,
          firstName: data.user.firstName,
          lastName: data.user.lastName,
          role: data.user.role,
          permissions: [],
          companyId: data.user.companyId,
          companyName: data.user.companyName,
        },
        data.accessToken,
        data.refreshToken
      );
      router.push('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Napaka pri prijavi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen grid place-items-center bg-[#fafafa] px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-center gap-2.5 mb-6">
          <div className="w-9 h-9 rounded-lg bg-zinc-900 text-white grid place-items-center font-bold">A</div>
          <div className="text-sm font-semibold tracking-tight">AgenticCRM</div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm ring-1 ring-zinc-200 p-6">
          <h1 className="text-lg font-semibold mb-1">Prijava</h1>
          <p className="text-xs text-zinc-500 mb-5">Vnesite svoje podatke za dostop do podjetja.</p>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-4">
            <label className="block">
              <span className="text-xs font-medium text-zinc-700">E-pošta</span>
              <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-zinc-300 focus-within:border-zinc-900 px-3 h-10">
                <Mail className="w-4 h-4 text-zinc-400" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="flex-1 bg-transparent outline-none text-sm"
                  placeholder="admin@podjetje.si"
                />
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-zinc-700">Geslo</span>
              <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-zinc-300 focus-within:border-zinc-900 px-3 h-10">
                <Lock className="w-4 h-4 text-zinc-400" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="flex-1 bg-transparent outline-none text-sm"
                  placeholder="••••••••"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-zinc-900 text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-zinc-800 disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              {loading ? 'Prijava...' : 'Prijava'}
            </button>
          </form>

          <p className="text-[11px] text-zinc-400 text-center mt-5">
            Nobeno plačilo ali storitev brez potrditve človeka.
          </p>
        </div>

        <p className="text-center mt-4 text-xs">
          <Link href="/demo" className="text-zinc-500 hover:text-zinc-900 underline underline-offset-2">
            Poglej demo brez prijave
          </Link>
        </p>
      </div>
    </main>
  );
}
