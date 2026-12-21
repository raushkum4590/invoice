import { Pipe, PipeTransform } from '@angular/core';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
const inrPlain = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inrCompact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });

/** Display-only formatting. Never use the resulting number for arithmetic. */
@Pipe({ name: 'inr' })
export class InrPipe implements PipeTransform {
  transform(value: string | number | null | undefined, mode: 'symbol' | 'plain' | 'compact' = 'symbol'): string {
    const n = Number(value ?? 0);
    if (!Number.isFinite(n)) return '—';
    return mode === 'plain' ? inrPlain.format(n) : mode === 'compact' ? inrCompact.format(n) : inr.format(n);
  }
}

@Pipe({ name: 'dmy' })
export class DmyPipe implements PipeTransform {
  transform(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(`${iso}T00:00:00Z`);
    return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
  }
}

export function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function monthLabel(ym: string): string {
  const d = new Date(`${ym}-01T00:00:00Z`);
  return new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(d);
}

/** Extract a readable message from an API error response. */
export function apiError(err: unknown): string {
  const e = err as { error?: unknown; message?: string; status?: number };
  if (e?.status === 0) return 'Cannot reach the server. Is the API running?';
  const body = e?.error as { error?: unknown; details?: { path: string; message: string }[] } | string | null | undefined;
  if (body && typeof body === 'object') {
    // Our API: { error: string, details?: [...] }
    if (typeof body.error === 'string') {
      if (body.details?.length) return `${body.error}: ${body.details.map((d) => `${d.path} – ${d.message}`).join('; ')}`;
      return body.error;
    }
    // Platform errors (e.g. Vercel when the function crashes): { error: { code, message } }
    if (body.error && typeof body.error === 'object') {
      const { code, message } = body.error as { code?: unknown; message?: unknown };
      const text = [typeof message === 'string' ? message : null, typeof code === 'string' ? `(${code})` : null].filter(Boolean).join(' ');
      if (text) return `Server error: ${text}`;
    }
  }
  if (e?.status && e.status >= 500) return `Server error (${e.status}). Check the API logs.`;
  return e?.message ?? 'Something went wrong';
}

/** Convert '' to null for optional text fields before sending. */
export function nullify<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) out[k] = typeof v === 'string' && v.trim() === '' ? null : v;
  return out as T;
}
