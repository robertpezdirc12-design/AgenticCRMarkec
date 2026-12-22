'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  MessageSquare, TrendingUp, Receipt, BarChart3, Settings, LogOut,
  Home, ChevronRight, ChevronLeft,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';

const NAV = [
  { href: '/', label: 'Domov', icon: Home },
  { href: '/leads', label: 'Povpraševanja', icon: TrendingUp },
  { href: '/quotes', label: 'Ponudbe', icon: Receipt },
  { href: '/chat', label: 'Klepet', icon: MessageSquare },
  { href: '/analytics', label: 'Analitika', icon: BarChart3 },
  { href: '/settings', label: 'Nastavitve', icon: Settings },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, logout, user } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (mounted && !isAuthenticated()) {
      router.push('/login');
      return;
    }
  }, [mounted, isAuthenticated, router]);

  const active = useMemo(() => {
    if (pathname === '/') return '/';
    if (pathname.startsWith('/')) return '/' + pathname.split('/')[1];
    return '';
  }, [pathname]);

  if (!mounted || !isAuthenticated()) return null;

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return (
    <div className="flex h-screen bg-[#fafafa]">
      <aside
        className={cn('flex flex-col bg-[#0f0f10] transition-all duration-200 shrink-0 z-20', collapsed ? 'w-12' : 'w-56')}
      >
        <div className="h-12 flex items-center px-3 gap-2.5">
          <Image src="/logo.png" alt="AgenticCRM" width={24} height={24} className="shrink-0 invert rounded" unoptimized />
          {!collapsed && <span className="text-white text-sm font-semibold tracking-tight truncate">AgenticCRM</span>}
        </div>
        <nav className="flex-1 px-1.5 py-2 space-y-0.5 overflow-y-auto">
          {NAV.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.href || (item.href !== '/' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex items-center gap-2.5 px-2.5 h-9 rounded-md text-sm transition-colors',
                  isActive ? 'bg-white/10 text-white' : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-2">
          <div className={cn('flex items-center gap-2 px-2 py-1.5 text-xs text-zinc-400', collapsed && 'justify-center')}>
            <div className="shrink-0 w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white font-semibold text-[10px]">
              {(user?.firstName?.[0] ?? 'U')}{(user?.lastName?.[0] ?? '')}
            </div>
            {!collapsed && <span className="truncate">{user?.firstName} {user?.lastName}</span>}
          </div>
          <button
            onClick={handleLogout}
            className="mt-1 w-full flex items-center gap-2.5 px-2.5 h-9 rounded-md text-sm text-zinc-300 hover:bg-white/5 hover:text-white"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Odjava</span>}
          </button>
          <button
            onClick={() => setCollapsed((v) => !v)}
            className="mt-1 w-full flex items-center gap-2.5 px-2.5 h-7 rounded-md text-[11px] text-zinc-500 hover:bg-white/5 hover:text-zinc-300"
          >
            {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            {!collapsed && <span>Skrij meni</span>}
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
