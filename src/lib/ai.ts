/**
 * AI provider abstraction — keys come exclusively from environment variables.
 * Supported providers: anthropic | openai | gemini
 * Never log or serialize the key anywhere.
 */
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { GoogleGenerativeAI } from '@google/generative-ai';

export type AiErrorReason =
  | 'no_key'
  | 'unknown_provider'
  | 'invalid_key'
  | 'model_not_found'
  | 'quota'
  | 'network';

export class AiUnavailableError extends Error {
  constructor(public reason: AiErrorReason) {
    super('AI je trenutno nedosegljiv.');
  }
}

/**
 * Classify a provider/network failure into a safe, secret-free reason code.
 * Only a small, fixed set of codes is ever propagated to the client response.
 */
export function classifyAiError(err: unknown): 'invalid_key' | 'model_not_found' | 'quota' | 'network' {
  const anyErr = err as { status?: unknown; code?: unknown; message?: unknown } | null | undefined;
  const status = Number(anyErr?.status ?? anyErr?.code);
  const message = String(anyErr?.message ?? err ?? '').toLowerCase();

  if (status === 401 || status === 403) return 'invalid_key';
  if (status === 404) return 'model_not_found';
  if (status === 429) return 'quota';

  if (message.includes('quota') || message.includes('resource exhausted') || message.includes('rate limit') || message.includes('rate_limit') || message.includes('too many requests') || message.includes('http 429')) return 'quota';
  if (message.includes('not found') && (message.includes('model') || message.includes('model_not_found') || message.includes('generative_model'))) return 'model_not_found';
  if (message.includes('api_key') || message.includes('api key') || message.includes('invalid key') || message.includes('incorrect api key') || message.includes('apikey')) return 'invalid_key';

  return 'network';
}

export const SUPPORTED_PROVIDERS = ['anthropic', 'openai', 'gemini'] as const;
export type AiProvider = typeof SUPPORTED_PROVIDERS[number];

export function getProvider(): AiProvider | null {
  const p = (process.env.AI_PROVIDER ?? '').toLowerCase().trim();
  if ((SUPPORTED_PROVIDERS as readonly string[]).includes(p)) return p as AiProvider;
  return null;
}

export function aiConfigured(): boolean {
  const provider = getProvider();
  return !!provider && !!(process.env.AI_API_KEY ?? '').trim();
}

export interface AiMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatResult {
  text: string;
  provider: AiProvider;
  model: string;
  tokensUsed?: number;
  latencyMs: number;
}

/** Build the Slovenian system prompt from a company's details. */
export function buildSystemPrompt(opts: {
  activity: string;
  services: Array<{ name?: string; priceMinor?: number; description?: string }>;
  aiPromptOverride?: string | null;
  companyName: string;
}): string {
  if (opts.aiPromptOverride && opts.aiPromptOverride.trim()) return opts.aiPromptOverride.trim();

  const activityLabel = opts.activity || 'splošno podjetje';
  const servicesBlock = opts.services.length
    ? opts.services
        .map((s, i) => {
          const price = typeof s.priceMinor === 'number' ? ` (${(s.priceMinor / 100).toFixed(2)} EUR)` : '';
          return `${i + 1}. ${s.name ?? '—'}${price}${s.description ? ` — ${s.description}` : ''}`;
        })
        .join('\n')
    : '- ni še določenih storitev';
  return [
    `Si AI asistent v slovenskem CRM-u za mala podjetja. Tvoje podjetje: ${opts.companyName}. Dejavnost: ${activityLabel}.`,
    'Naloga: voditi pogovorno povpraševanje za stranko, čim natančnejše zbrane podatke, in pomagati človeku pripraviti odziv/ponudbo.',
    '',
    'Pravila:',
    '- Vedno odgovarjaj v SLOVENIJI.',
    '- Zberi in drži te podatke o povpraševanju: KAJ potrebuje stranka, KJE (naslov), KDAJ (čas/termin), IME stranke, TELEFON stranke.',
    '- Ko miza vseh petih podatkov zbrani, kratek poudarek zaprime stranki z navojem povzetka in rečejo, da bodo podatki posredovani.',
    '- Nikoli sam ne pošiljaj odgovorov, računov ali ponudb. Samo osnuješ (osnutek) — človek odloči.',
    '- Ne izmišljuj podatkov. Če manjka kaj od petih, to vprašaj.',
    '- Piši kratko, prosto in naravno; vprašaj po eno vprašanje naenkrat.',
    '- Storitve in cene podjetja (cenik):',
    servicesBlock,
  ].join('\n');
}

/** Call the configured provider with the given conversation. */
export async function chat(params: {
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<ChatResult> {
  const provider = getProvider();
  if (!provider) throw new AiUnavailableError('unknown_provider');
  const apiKey = (process.env.AI_API_KEY ?? '').trim();
  if (!apiKey) throw new AiUnavailableError('no_key');
  const model = (process.env.AI_MODEL ?? '').trim() || defaultModelFor(provider);

  const started = Date.now();
  try {
    let text: string;
    let tokensUsed: number | undefined;
    if (provider === 'anthropic') {
      const client = new Anthropic({ apiKey });
      const res = await client.messages.create({
        model,
        max_tokens: 1024,
        system: params.system,
        messages: params.messages.map((m) => ({ role: m.role, content: m.content })),
      });
      const block = res.content[0];
      text = block && block.type === 'text' ? block.text : '';
      tokensUsed = res.usage?.output_tokens;
    } else if (provider === 'openai') {
      const client = new OpenAI({ apiKey });
      const res = await client.chat.completions.create({
        model,
        max_tokens: 1024,
        messages: [{ role: 'system', content: params.system }, ...params.messages],
      });
      text = res.choices[0]?.message?.content ?? '';
      tokensUsed = res.usage?.total_tokens;
    } else {
      // gemini
      const client = new GoogleGenerativeAI(apiKey);
      const model_ = client.getGenerativeModel({ model });
      const contents = [
        { role: 'user' as const, parts: [{ text: `${params.system}\n\nZdaj:` }] },
        ...params.messages.map((m) => ({ role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model', parts: [{ text: m.content }] })),
      ];
      const res = await model_.generateContent({ contents });
      text = res.response.text();
    }
    return { text: text.trim(), provider, model, tokensUsed, latencyMs: Date.now() - started };
  } catch (err) {
    throw new AiUnavailableError(classifyAiError(err));
  }
}

export function defaultModelFor(provider: AiProvider): string {
  switch (provider) {
    case 'anthropic': return 'claude-sonnet-4-20250514';
    case 'openai': return 'gpt-4o-mini';
    case 'gemini': return 'gemini-3.1-flash-lite';
  }
}

/**
 * Extract the five inquiry fields from a conversation via a dedicated AI call.
 * Returns null fields that are missing; human ultimately confirms.
 */
export async function extractInquiry(params: {
  system: string;
  conversation: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<{ kaj: string | null; kje: string | null; kdaj: string | null; ime: string | null; telefon: string | null }> {
  const provider = getProvider();
  if (!provider) throw new AiUnavailableError('unknown_provider');
  const apiKey = (process.env.AI_API_KEY ?? '').trim();
  if (!apiKey) throw new AiUnavailableError('no_key');
  const model = (process.env.AI_MODEL ?? '').trim() || defaultModelFor(provider);

  const systemPrompt = [
    'Si pomočnik za izluščanje podatkov.',
    'Iz pogovora z ekstrahirajo podatke stranke o povpraševanju. Vrni SAMO JSON brez besedila.',
    'Format (JSON, brez dodatnih besed): {"kaj": string|null, "kje": string|null, "kdaj": string|null, "ime": string|null, "telefon": string|null}',
    '- kaj: kaj stranka potrebuje (npr. "menjavo pipe")',
    '- kje: naslov ali kraj opravila',
    '- kdaj: termin ali čas',
    '- ime: polno ime stranke',
    '- telefon: telefonska številka',
  ].join('\n');

  const userMsg = [
    'Pogovor:',
    ...params.conversation.map((m) => `${m.role === 'assistant' ? 'AI' : 'Stranka'}: ${m.content}`),
    'Ekstrahiraj 5 podatkov. Vrni SAMO JSON.',
  ].join('\n');

  try {
    if (provider === 'anthropic') {
      const client = new Anthropic({ apiKey });
      const res = await client.messages.create({
        model,
        max_tokens: 300,
        system: systemPrompt,
        messages: [{ role: 'user', content: userMsg }],
      });
      const block = res.content[0];
      return parseInquiryJson(block && block.type === 'text' ? block.text : '{}');
    } else if (provider === 'openai') {
      const client = new OpenAI({ apiKey });
      const res = await client.chat.completions.create({
        model,
        max_tokens: 300,
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userMsg }],
      });
      return parseInquiryJson(res.choices[0]?.message?.content ?? '{}');
    } else {
      const client = new GoogleGenerativeAI(apiKey);
      const model_ = client.getGenerativeModel({ model });
      const res = await model_.generateContent({ contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userMsg}` }] }] });
      return parseInquiryJson(res.response.text());
    }
  } catch {
    return { kaj: null, kje: null, kdaj: null, ime: null, telefon: null };
  }
}

function parseInquiryJson(raw: string) {
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return { kaj: null, kje: null, kdaj: null, ime: null, telefon: null };
  try {
    const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    return {
      kaj: str(parsed.kaj),
      kje: str(parsed.kje),
      kdaj: str(parsed.kdaj),
      ime: str(parsed.ime),
      telefon: str(parsed.telefon),
    };
  } catch {
    return { kaj: null, kje: null, kdaj: null, ime: null, telefon: null };
  }
}
