'use client';

import Link from 'next/link';
import { Building, Link as LinkIcon } from 'lucide-react';

export default function SettingsPage() {
  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold tracking-tight mb-1">Nastavitve</h1>
      <p className="text-sm text-zinc-500 mb-6">Podjetje, dejavnost in storitve/cenik.</p>

      <Link href="/settings/company" className="block rounded-xl border border-zinc-200 bg-white p-5 hover:border-zinc-900 transition-colors">
        <div className="flex items-center gap-4">
          <div className="w-11 h-11 rounded-lg bg-zinc-100 grid place-items-center shrink-0">
            <Building className="w-5 h-5 text-zinc-700" />
          </div>
          <div>
            <div className="text-sm font-semibold">Podjetje</div>
            <div className="text-xs text-zinc-500 mt-0.5">Ime, dejavnost, storitve/cenik, AI prompt.</div>
          </div>
          <LinkIcon className="ml-auto w-4 h-4 text-zinc-300" />
        </div>
      </Link>

      <div className="mt-4 rounded-xl border border-dashed border-zinc-300 p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2">Opomba</h2>
        <p className="text-xs text-zinc-600 leading-relaxed">
          Za AI in ključeve uporabljajte okoljske spremenljivke (<code className="text-[10px] bg-zinc-100 px-1 py-0.5 rounded">AI_PROVIDER</code>, <code className="text-[10px] bg-zinc-100 px-1 py-0.5 rounded">AI_API_KEY</code>, <code className="text-[10px] bg-zinc-100 px-1 py-0.5 rounded">AI_MODEL</code>) — nikoli jih shranjujte v kodo ali repozitorij.
        </p>
      </div>
    </div>
  );
}
