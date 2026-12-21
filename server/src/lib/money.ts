/**
 * Exact decimal money helpers. Every amount is handled as an integer number of
 * paise (1/100 rupee) and quantities/rates as integer hundredths, so no float
 * rounding error can creep into invoice totals.
 */

const DECIMAL_RE = /^-?\d+(\.\d{1,2})?$/;

/** Parse a decimal string/number with at most 2 fraction digits into hundredths. */
export function toCents(value: string | number): number {
  const s = typeof value === 'number' ? value.toFixed(2) : value.trim();
  if (!DECIMAL_RE.test(s)) throw new Error(`Invalid decimal value: "${value}"`);
  const negative = s.startsWith('-');
  const [whole = '0', frac = ''] = s.replace('-', '').split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) throw new Error(`Value out of range: "${value}"`);
  return negative ? -cents : cents;
}

/** Format hundredths back to a fixed 2-decimal string, e.g. 12345 -> "123.45". */
export function fromCents(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const str = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
  return negative ? `-${str}` : str;
}

/** Round half away from zero for a/b where both are integers and b > 0. */
function divRound(a: number, b: number): number {
  const q = Math.floor(Math.abs(a) / b);
  const r = Math.abs(a) % b;
  const rounded = r * 2 >= b ? q + 1 : q;
  return a < 0 ? -rounded : rounded;
}

/** amount (paise) × rate% (hundredths of a percent) → paise. */
export function percentOfCents(amountCents: number, rateHundredths: number): number {
  // amount * (rate/100) / 100
  return divRound(amountCents * rateHundredths, 10_000);
}

export type TaxMode = 'none' | 'igst' | 'cgst_sgst';

/** Each invoice line carries its own total amount (no quantity × rate). */
export interface LineInput {
  amount: string;
}

export interface InvoiceTotals {
  lines: { amount: string }[];
  subtotal: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  taxTotal: string;
  total: string;
}

/**
 * Authoritative invoice calculation. The client may preview totals, but only
 * these values are ever persisted.
 *
 * - igst:      IGST = subtotal × rate
 * - cgst_sgst: CGST = SGST = subtotal × (rate / 2); rate is the combined rate
 * - none:      no tax
 */
export function calculateInvoice(lines: LineInput[], taxMode: TaxMode, taxRate: string): InvoiceTotals {
  const rate = taxMode === 'none' ? 0 : toCents(taxRate);
  const lineCents = lines.map((l) => toCents(l.amount));
  const subtotal = lineCents.reduce((a, b) => a + b, 0);

  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  if (taxMode === 'igst') {
    igst = percentOfCents(subtotal, rate);
  } else if (taxMode === 'cgst_sgst') {
    // Split the combined rate evenly; compute each half from the subtotal.
    cgst = divRound(subtotal * rate, 20_000);
    sgst = cgst;
  }
  const taxTotal = cgst + sgst + igst;

  return {
    lines: lineCents.map((c) => ({ amount: fromCents(c) })),
    subtotal: fromCents(subtotal),
    cgstAmount: fromCents(cgst),
    sgstAmount: fromCents(sgst),
    igstAmount: fromCents(igst),
    taxTotal: fromCents(taxTotal),
    total: fromCents(subtotal + taxTotal),
  };
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n]!;
  const t = TENS[Math.floor(n / 10)]!;
  const o = ONES[n % 10]!;
  return o ? `${t} ${o}` : t;
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} Hundred`);
  if (rest) parts.push(twoDigits(rest));
  return parts.join(' ');
}

/** Integer to words using the Indian numbering system (thousand, lakh, crore). */
export function integerToIndianWords(n: number): string {
  if (n === 0) return 'Zero';
  if (n >= 1e7) {
    const crore = Math.floor(n / 1e7);
    const rest = n % 1e7;
    return [`${integerToIndianWords(crore)} Crore`, rest ? integerToIndianWords(rest) : '']
      .filter(Boolean)
      .join(' ');
  }
  const lakh = Math.floor(n / 1e5);
  const thousand = Math.floor((n % 1e5) / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return parts.join(' ');
}

/** "1234.50" -> "Indian Rupees One Thousand Two Hundred Thirty Four and Fifty Paise Only" */
export function amountInWords(amount: string): string {
  const cents = toCents(amount);
  if (cents < 0) return `Minus ${amountInWords(fromCents(-cents))}`;
  const rupees = Math.floor(cents / 100);
  const paise = cents % 100;
  let words = `Indian Rupees ${integerToIndianWords(rupees)}`;
  if (paise) words += ` and ${twoDigits(paise)} Paise`;
  return `${words} Only`;
}

export function addMoney(...values: string[]): string {
  return fromCents(values.reduce((sum, v) => sum + toCents(v), 0));
}

export function subtractMoney(a: string, b: string): string {
  return fromCents(toCents(a) - toCents(b));
}

export function compareMoney(a: string, b: string): number {
  return Math.sign(toCents(a) - toCents(b));
}
