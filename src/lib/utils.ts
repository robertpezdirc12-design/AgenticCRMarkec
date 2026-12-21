import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const SLOVENIAN_EUR = (currency = 'EUR') =>
  new Intl.NumberFormat('sl-SI', {
    style: 'currency',
    currency,
    useGrouping: true,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export function formatCurrency(amount: number, currency = 'EUR'): string {
  const value = Math.abs(amount) < 1 ? amount : amount / 100;
  return SLOVENIAN_EUR(currency).format(value);
}

/** Format a minor-units (cents) amount. Use this for quote subtotals/totals. */
export function formatMinor(amountMinor: number, currency = 'EUR'): string {
  return SLOVENIAN_EUR(currency).format(amountMinor / 100);
}

export function formatRelativeTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '';
  const diff = Date.now() - d.getTime();
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return 'pravkar';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `pred ${minutes} min.`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `pred ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `pred ${days} d.`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `pred ${weeks} tedni`;
  const months = Math.floor(days / 30);
  return `pred ${months} meseci`;
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('sl-SI', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function truncate(text: string, maxLength: number): string {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}…`;
}

export const LEAD_STATUSES = ['NEW', 'CONTACTED', 'QUALIFIED', 'QUOTE_SENT', 'WON', 'LOST', 'DISQUALIFIED'] as const;

export const LEAD_STATUS_LABELS: Record<string, string> = {
  NEW: 'Nov',
  CONTACTED: 'Obveščen',
  QUALIFIED: 'Kvalificiran',
  QUOTE_SENT: 'Ponudba poslana',
  WON: 'Pridobljen',
  LOST: 'Izgubljen',
  DISQUALIFIED: 'Neprimeren',
};

export const LEAD_PRIORITY_LABELS: Record<string, string> = {
  LOW: 'Nizka',
  MEDIUM: 'Srednja',
  HIGH: 'Visoka',
  URGENT: 'Urgentna',
};

export const QUOTE_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Osnutek',
  SENT: 'Poslana',
  ACCEPTED: 'Sprejeta',
  REJECTED: 'Zavrnjena',
  EXPIRED: 'Potekla',
  CANCELLED: 'Prekinjena',
};

export const ACTIVITY_OPTIONS = [
  { value: 'generale', label: 'Splošno' },
  { value: 'serviser', label: 'Servis' },
  { value: 'monter', label: 'Monter/Inženir' },
  { value: 'stavbarn', label: 'Gradbeništvo' },
  { value: 'zdravnik', label: 'Zdravstvena storitev' },
  { value: 'trgovina', label: 'Trgovina' },
  { value: 'gostinstvo', label: 'Gostinstvo' },
  { value: 'storitve-domac', label: 'Domače storitve' },
  { value: 'drugo', label: 'Drugo' },
];
