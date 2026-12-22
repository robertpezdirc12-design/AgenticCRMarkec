'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ClipboardCopy, PartyPopper, Sparkles, SkipForward } from 'lucide-react';

export interface InquiryFields {
  kaj: string | null;
  kje: string | null;
  kdaj: string | null;
  ime: string | null;
  telefon: string | null;
}

interface Step {
  key: keyof InquiryFields;
  question: string;
  placeholder: string;
  required: boolean;
  hint?: string;
}

const STEPS: Step[] = [
  { key: 'kaj', question: 'Kaj potrebuje stranka?', placeholder: 'npr. zamenjava pipe, servis kotla', required: true },
  { key: 'ime', question: 'Ime stranke?', placeholder: 'npr. Luka Markovič', required: true },
  { key: 'telefon', question: 'Telefon stranke?', placeholder: 'npr. +386 41 234 567', required: false },
  { key: 'kje', question: 'Kje poteka storitev?', placeholder: 'npr. Ljubljana, Trnovec', required: false },
  { key: 'kdaj', question: 'Kdaj jo potrebujejo?', placeholder: 'npr. čez en teden', required: false },
];

/** Slovenian draft template built locally (no AI). */
export function buildDraft(fields: InquiryFields, companyName: string): string {
  const lines: string[] = [];
  lines.push(`Pozdravljeni${fields.ime ? ` ${fields.ime},` : ','}`);
  lines.push(`Hvala za vaše povpraševanje${fields.kaj ? ` o tem: ${fields.kaj}.` : '.'}`);
  if (fields.kje) lines.push(`Adresa storitve: ${fields.kje}.`);
  if (fields.kdaj) lines.push(`Termin: ${fields.kdaj}.`);
  if (fields.telefon) lines.push(`Telefon za posredovanje: ${fields.telefon}.`);
  lines.push('Hvala za zaupanje — odziv vas prosimo, da se nam javijo o vprašanjih.');
  lines.push('');
  lines.push('Najlepši pozdravi,');
  lines.push(companyName || 'Podjetje');
  return lines.join('\n');
}

interface GuidedDemoProps {
  fields: InquiryFields;
  setFields: (next: InquiryFields) => void;
  companyName: string;
}

export default function GuidedDemo({ fields, setFields, companyName }: GuidedDemoProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [draftValue, setDraftValue] = useState('');
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    setDraftValue(fields[STEPS[stepIndex].key] ?? '');
  }, [stepIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = STEPS[stepIndex];
  const isLast = stepIndex === STEPS.length - 1;
  const complete = Boolean(fields.kaj && fields.ime);
  const draft = buildDraft(fields, companyName);

  const saveAndNext = () => {
    const value = draftValue.trim();
    const next = { ...fields, [step.key]: value || null };
    setFields(next);
    if (isLast) return;
    setStepIndex((s) => s + 1);
  };

  const skip = () => {
    setFields({ ...fields, [step.key]: draftValue.trim() || null });
    if (isLast) return;
    setStepIndex((s) => s + 1);
  };

  const back = () => {
    if (stepIndex === 0) return;
    setStepIndex((s) => s - 1);
  };

  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6">
      <div className="mx-auto max-w-xl">
        {/* demo badge */}
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-amber-900">Demo brez AI</div>
            <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
              AI ni konfiguriran (ni AI_API_KEY). Klepet teče voden tok: vprašanja in gumbi,
              osnutek odgovora, brez samodejnega pošiljanja. AI ni bil uporabljen.
            </p>
          </div>
        </div>

        {/* progress dots */}
        <div className="flex items-center gap-1.5 mb-4">
          {STEPS.map((s, i) => (
            <button
              key={s.key}
              type="button"
              title={s.question}
              onClick={() => setStepIndex(i)}
              className={`h-2.5 w-2.5 rounded-full transition-colors ${
                i === stepIndex ? 'bg-zinc-900 scale-125' : fields[s.key] ? 'bg-emerald-500' : 'bg-zinc-300'
              }`}
            />
          ))}
          <span className="ml-2 text-[11px] text-zinc-400">
            {isLast ? 'Zadnja vprašan' : `Vprašanje ${stepIndex + 1} od ${STEPS.length}`}
          </span>
        </div>

        {/* current question */}
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <div className="text-[10px] uppercase tracking-wide font-semibold text-zinc-400 mb-1">
            {step.required ? 'Obvezno' : 'Neobvezno'}
          </div>
          <h3 className="text-base font-semibold text-zinc-900 mb-3">{step.question}</h3>
          <input
            ref={inputRef}
            value={draftValue}
            onChange={(e) => setDraftValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveAndNext(); } }}
            placeholder={step.placeholder}
            className="w-full h-11 rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:border-zinc-900"
          />
          <div className="flex items-center gap-2 mt-3">
            <button
              type="button"
              onClick={saveAndNext}
              disabled={!draftValue.trim() && !(step.required && fields[step.key])}
              className="h-10 px-4 rounded-lg bg-zinc-900 text-white text-sm font-medium flex items-center gap-1.5 hover:bg-zinc-800 disabled:opacity-40"
            >
              {isLast ? 'Končaj' : 'Naprej'} <ArrowRight className="w-4 h-4" />
            </button>
            {!step.required && (
              <button
                type="button"
                onClick={skip}
                className="h-10 px-3.5 rounded-lg border border-zinc-300 text-sm font-medium text-zinc-600 hover:bg-zinc-50 inline-flex items-center gap-1.5"
              >
                <SkipForward className="w-4 h-4" /> Preskoči
              </button>
            )}
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={back}
                className="h-10 px-3.5 rounded-lg border border-zinc-300 text-sm font-medium text-zinc-600 hover:bg-zinc-50 inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" /> Nazaj
              </button>
            )}
          </div>
        </div>

        {/* collected answers */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {STEPS.map((s) => {
            const v = fields[s.key];
            return (
              <div key={s.key} className={`rounded-lg border px-3 py-2 ${v ? 'border-emerald-200 bg-emerald-50/50' : 'border-zinc-200 bg-zinc-50'}`}>
                <div className="text-[10px] uppercase tracking-wide font-medium text-zinc-500">{s.question}</div>
                <div className={`text-sm mt-0.5 ${v ? 'text-zinc-900' : 'text-zinc-400'}`}>{v ?? '—'}</div>
              </div>
            );
          })}
        </div>

        {/* draft template */}
        <div className="mt-4 rounded-xl border border-zinc-200 bg-white p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[10px] uppercase tracking-wide font-semibold text-zinc-500">Osnutek odgovora (demo)</div>
            <button
              type="button"
              onClick={copyDraft}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 hover:text-zinc-900 border border-zinc-200 rounded-md px-2 py-1"
            >
              <ClipboardCopy className="w-3.5 h-3.5" /> {copied ? 'Kopirano!' : 'Kopiraj'}
            </button>
          </div>
          <pre className="whitespace-pre-wrap text-xs text-zinc-700 font-sans leading-relaxed">{draft}</pre>
          <p className="text-[10px] text-amber-700 mt-2">
            Demo brez AI — osnutek ni pošiljen in ni potrjen. Pošljite ga ročno v okviru človeške potrditve.
          </p>
        </div>

        {complete && (
          <div className="mt-4 flex items-center gap-2 text-sm text-emerald-800">
            <PartyPopper className="w-4 h-4" />
            <span><strong>Povpraševanje je sestavljeno</strong> — kliknite „Potrdi in shrani“ na desni strani.</span>
          </div>
        )}
      </div>
    </div>
  );
}
