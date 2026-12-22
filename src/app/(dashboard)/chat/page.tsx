'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MessageSquare, Send, User, Bot, CheckCircle2, Circle, Plus, Loader2, Sparkles } from 'lucide-react';
import api from '@/lib/api-client';
import { toast } from 'sonner';
import GuidedDemo from './guided-demo';

interface Message { id: string; role: 'user' | 'assistant'; body: string; isAiGenerated?: boolean; createdAt: string }

interface InquiryFields { kaj: string | null; kje: string | null; kdaj: string | null; ime: string | null; telefon: string | null }

const FIELD_LABELS: Record<keyof InquiryFields, string> = {
  kaj: 'Kaj potrebuje',
  kje: 'Kje',
  kdaj: 'Kdaj',
  ime: 'Ime',
  telefon: 'Telefon',
};

export default function ChatPage() {
  const router = useRouter();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [summary, setSummary] = useState<InquiryFields>({ kaj: null, kje: null, kdaj: null, ime: null, telefon: null });
  const [aiUnavailable, setAiUnavailable] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmedLead, setConfirmedLead] = useState<{ id: string; title: string; status: string } | null>(null);
  const [savedQuote, setSavedQuote] = useState<{ id: string; quoteNumber: string } | null>(null);
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const [companyName, setCompanyName] = useState('Podjetje');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = () => bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });

  // detect AI availability once on mount
  useEffect(() => {
    let cancelled = false;
    api.get('/chat/status').then((r) => {
      if (cancelled) return;
      setAiAvailable(!!r.data?.aiAvailable);
    }).catch(() => {
      if (cancelled) return;
      setAiAvailable(false);
    });
    api.get('/settings/company').then((r) => {
      if (cancelled) return;
      setCompanyName(r.data?.company?.name ?? 'Podjetje');
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // fetch summary after each assistant message (AI mode only)
  useEffect(() => {
    if (aiAvailable === false) return;
    if (!conversationId || !messages.length) return;
    let cancelled = false;
    const last = messages[messages.length - 1];
    if (last?.role !== 'assistant') return;
    setSummarizing(true);
    const t = setTimeout(async () => {
      try {
        const res = await api.get('/chat/extract', { params: { conversationId } });
        if (cancelled) return;
        const d = res.data ?? {};
        setSummary({
          kaj: d.kaj ?? null,
          kje: d.kje ?? null,
          kdaj: d.kdaj ?? null,
          ime: d.ime ?? null,
          telefon: d.telefon ?? null,
        });
        if (d.unavailable) setAiUnavailable(true);
      } finally {
        if (!cancelled) setSummarizing(false);
      }
    }, 1200);
    return () => { cancelled = true; clearTimeout(t); };
  }, [messages, conversationId, aiAvailable]);

  useEffect(() => { scrollToBottom(); }, [messages]);

  const wizardMode = aiAvailable === false;

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setInput('');
    const userMsg: Message = { id: `u-${Date.now()}`, role: 'user', body: text, createdAt: new Date().toISOString() };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);
    setConfirmedLead(null);
    setSavedQuote(null);
    try {
      const res = await api.post('/chat', { conversationId: conversationId ?? undefined, message: text });
      const data = res.data ?? {};
      setConversationId(data.conversationId ?? conversationId);
      const reply = data.reply ?? 'AI ni odgovoril.';
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', body: reply, isAiGenerated: true, createdAt: new Date().toISOString() }]);
      if (data.aiUnavailable) setAiUnavailable(true);
      else setAiUnavailable(false);
      if (data.lead && !data.lead.alreadyExisted) {
        const quoteStr = data.quote ? ` · osnutek ponudbe ${data.quote.quoteNumber}` : '';
        toast.success(`Povpraševanje shranjeno: ${data.lead.title}${quoteStr}`);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error ?? 'Napaka pri pošiljanju.';
      toast.error(msg);
      setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
      setInput(text);
    } finally {
      setSending(false);
    }
  };

  const resetChat = () => {
    setConversationId(null);
    setMessages([]);
    setSummary({ kaj: null, kje: null, kdaj: null, ime: null, telefon: null });
    setConfirmedLead(null);
    setSavedQuote(null);
    setAiUnavailable(false);
  };

  const confirmLead = async () => {
    if (wizardMode) {
      // guided wizard: save directly as a lead — no AI, nothing auto-sends
      if (confirming) return;
      const missing: string[] = [];
      if (!summary.kaj) missing.push('kaj');
      if (!summary.ime) missing.push('ime');
      if (missing.length && !confirm(`Podatki manjkajo: ${missing.join(', ')}. Shraniti kljub temu?`)) return;
      setConfirming(true);
      try {
        const res = await api.post('/leads', {
          title: summary.kaj ?? 'Povpraševanje',
          source: 'MANUAL',
          inquiry: summary,
        });
        const lead = res.data?.lead;
        setConfirmedLead({ id: lead?.id ?? '', title: lead?.title ?? summary.kaj ?? 'Povpraševanje', status: lead?.status ?? 'NEW' });
        toast.success('Povpraševanje shranjeno.');
      } catch (err: any) {
        toast.error(err?.response?.data?.error ?? 'Napaka pri shranjevanju.');
      } finally {
        setConfirming(false);
      }
      return;
    }
    if (!conversationId || confirming) return;
    const missing: string[] = [];
    if (!summary.kaj) missing.push('kaj');
    if (!summary.ime) missing.push('ime');
    if (missing.length && !confirm(`Podatki manjkajo: ${missing.join(', ')}. Shraniti kljub temu?`)) return;
    setConfirming(true);
    try {
      const res = await api.post('/chat/confirm', { conversationId, inquiry: summary });
      const d = res.data ?? {};
      setConfirmedLead({ id: d.lead?.id ?? '', title: d.lead?.title ?? '', status: d.lead?.status ?? 'NEW' });
      if (d.quote) setSavedQuote({ id: d.quote.id, quoteNumber: d.quote.quoteNumber });
      toast.success('Povpraševanje shranjeno.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Napaka pri shranjevanju.');
    } finally {
      setConfirming(false);
    }
  };

  const summaryComplete = !!(summary.kaj && summary.ime);

  return (
    <div className="h-full grid lg:grid-cols-[1fr_320px]">
      {/* Chat column */}
      <div className="flex flex-col min-h-0 border-r border-zinc-200">
        <header className="h-14 border-b border-zinc-200 px-4 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-zinc-600" />
            <span className="text-sm font-semibold">Klepet</span>
            {wizardMode && (
              <span className="text-[10px] uppercase font-medium text-amber-700 bg-amber-50 ring-1 ring-amber-200 rounded px-1.5 py-0.5">Demo brez AI</span>
            )}
            {!wizardMode && aiUnavailable && (
              <span className="text-[10px] uppercase font-medium text-amber-700 bg-amber-50 ring-1 ring-amber-200 rounded px-1.5 py-0.5">AI nedosegljiv</span>
            )}
          </div>
          <button
            onClick={resetChat}
            className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-md border border-zinc-300 hover:bg-zinc-50"
          >
            <Plus className="w-3.5 h-3.5" /> Nov pogovor
          </button>
        </header>

        {aiAvailable === null ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-zinc-300" />
          </div>
        ) : wizardMode ? (
          <GuidedDemo fields={summary} setFields={setSummary} companyName={companyName} />
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {!messages.length && (
                <div className="text-center mt-10 text-zinc-400">
                  <Sparkles className="w-10 h-10 mx-auto mb-3 text-zinc-300" />
                  <p className="text-sm font-medium text-zinc-500">Začnite pogovor</p>
                  <p className="text-xs mt-1 max-w-xs mx-auto">AI voden zametok povpraševanja: kaj, kje, kdaj, ime, telefon — brez samodejnih pošiljanj.</p>
                </div>
              )}
              {messages.map((m) => (
                <div key={m.id} className={`flex gap-2 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${m.role === 'user' ? 'bg-zinc-900 text-white' : 'bg-white ring-1 ring-zinc-200'}`}>
                    <div className="flex items-center gap-1.5 mb-1 text-[10px] uppercase tracking-wide opacity-60">
                      {m.role === 'user' ? <User className="w-3 h-3" /> : <Bot className="w-3 h-3" />}
                      {m.role === 'user' ? 'Vi' : 'AI'}
                      {m.isAiGenerated ? ' (osnutek)' : ''}
                    </div>
                    <div className="whitespace-pre-wrap break-words">{m.body}</div>
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-2xl bg-white ring-1 ring-zinc-200 px-3.5 py-2.5"><Loader2 className="w-4 h-4 animate-spin text-zinc-400" /></div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            <div className="border-t border-zinc-200 p-3 bg-white">
              <div className="flex items-center gap-2">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                  placeholder="Na primer: želim zamenjati pipe pri svoji hiši..."
                  className="flex-1 h-11 rounded-lg border border-zinc-300 px-3 text-sm focus:outline-none focus:border-zinc-900"
                />
                <button onClick={send} disabled={sending || !input.trim()} className="h-11 px-4 rounded-lg bg-zinc-900 text-white text-sm font-medium flex items-center gap-2 hover:bg-zinc-800 disabled:opacity-40">
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Pošlji
                </button>
              </div>
              <p className="text-[10px] text-zinc-400 mt-2">AI samo osnuje — človek potrdi. Ni nič samodejno pošiljeno.</p>
            </div>
          </>
        )}
      </div>

      {/* Summary column */}
      <aside className="overflow-y-auto bg-white">
        <div className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Podatki o povpraševanju</h2>
            {wizardMode && <span className="text-[10px] font-medium uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">demo brez AI</span>}
          </div>

          {summarizing && <p className="text-[11px] text-zinc-400 mb-2">Uvajanje podatkov…</p>}

          <div className="space-y-2">
            {(Object.keys(FIELD_LABELS) as (keyof InquiryFields)[]).map((key) => {
              const value = summary[key];
              return (
                <div key={key} className={`rounded-lg border px-3 py-2.5 ${value ? 'border-emerald-200 bg-emerald-50/50' : 'border-zinc-200 bg-zinc-50'}`}>
                  <div className="text-[10px] uppercase tracking-wide font-medium text-zinc-500">{FIELD_LABELS[key]}</div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {value ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <Circle className="w-3.5 h-3.5 text-zinc-300 shrink-0" />}
                    <span className={`text-sm ${value ? 'text-zinc-900' : 'text-zinc-400'}`}>{value ?? '—'}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {confirmedLead ? (
            <div className="mt-4 rounded-lg bg-emerald-50 border border-emerald-200 p-3">
              <div className="flex items-center gap-2 text-emerald-800 text-sm font-medium">
                <CheckCircle2 className="w-4 h-4" /> Povpraševanje shranjeno
              </div>
              <div className="text-xs text-emerald-700 mt-1">
                <span className="font-medium">{confirmedLead.title}</span> — status: {confirmedLead.status}
              </div>
              {savedQuote && <div className="text-xs text-emerald-700 mt-0.5">Ponudba: {savedQuote.quoteNumber}</div>}
              <button
                onClick={() => router.push(`/leads/${confirmedLead.id}`)}
                className="mt-2 text-xs font-medium text-emerald-900 underline underline-offset-2"
              >
                Poglej povpraševanje →
              </button>
            </div>
          ) : (
            <button
              onClick={confirmLead}
              disabled={(wizardMode ? !summaryComplete : !conversationId || !summaryComplete) || confirming}
              className="mt-4 w-full h-10 rounded-lg bg-zinc-900 text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {confirming ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Potrdi in shrani
            </button>
          )}

          {!summaryComplete && (wizardMode || conversationId) && (
            <p className="text-[11px] text-amber-600 mt-2">Za potrditev manjka: {[!summary.kaj && 'kaj', !summary.ime && 'ime'].filter(Boolean).join(', ')}</p>
          )}

          <p className="text-[11px] text-zinc-400 mt-4 leading-relaxed">
            {wizardMode ? (
              <>Osnutek prikazuje pričujoč podatek. Uporabite „Potrdi in shrani“ za shranitev povpraševanja brez samodejnega pošiljanja.</>
            ) : (
              <>Po potrditvi se povpraševanje shrani s statusom <span className="font-medium">Nov</span> in se prikaže v seznamu.</>
            )}
          </p>
        </div>
      </aside>
    </div>
  );
}
