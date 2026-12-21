import { z } from 'zod';

const trimmed = (max: number) => z.string().trim().max(max);
/** Optional text: empty strings become null so the DB stores NULL, not "". */
export const optText = (max = 2000) =>
  z
    .union([trimmed(max), z.null()])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === null || v === '' ? null : v));

export const requiredText = (max = 200) => trimmed(max).min(1, 'Required');

/** Decimal with up to 2 places, accepted as string or number, normalised to string. */
const decimal = (opts: { min?: number; max?: number; positive?: boolean } = {}) =>
  z
    .union([z.string().trim(), z.number()])
    .transform((v) => (typeof v === 'number' ? String(v) : v))
    .refine((v) => v !== '', { message: 'Required', abort: true })
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), 'Must be a non-negative number with at most 2 decimals')
    .refine((v) => opts.max === undefined || Number(v) <= opts.max, `Must be at most ${opts.max}`)
    .refine((v) => !opts.positive || Number(v) > 0, 'Must be greater than zero');

export const moneyField = (opts: { positive?: boolean } = {}) => decimal({ max: 999_999_999_999, ...opts });
export const percentField = decimal({ max: 100 });

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date');

const gstinField = optText(15).refine(
  (v) => v == null || /^[0-9A-Z]{15}$/.test(v),
  'GSTIN must be 15 uppercase letters/digits',
);
const panField = optText(10).refine((v) => v == null || /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v), 'Invalid PAN format');
const emailField = optText(200).refine((v) => v == null || z.email().safeParse(v).success, 'Invalid email');

export const taxMode = z.enum(['none', 'igst', 'cgst_sgst']);
export const paymentMethod = z.enum(['bank_transfer', 'upi', 'cash', 'cheque', 'card', 'other']);

export const settingsSchema = z
  .object({
    freelancerName: requiredText(160),
    tagline: optText(200),
    email: emailField,
    phone: optText(40),
    address: optText(1000),
    pan: panField,
    gstRegistered: z.boolean(),
    gstin: gstinField,
    defaultTaxMode: taxMode,
    defaultTaxRate: percentField,
    defaultTaxLabel: requiredText(40),
    invoicePrefix: requiredText(20).regex(/^[A-Za-z0-9/_-]+$/, 'Letters, digits, / _ - only'),
    nextInvoiceSeq: z.number().int().min(1),
    defaultDueDays: z.number().int().min(0).max(365),
    bankAccountName: optText(160),
    bankName: optText(160),
    bankAccountNumber: optText(40),
    bankIfsc: optText(20),
    bankBranch: optText(160),
    upiId: optText(100),
    defaultTerms: optText(4000),
    defaultNotes: optText(4000),
    signatoryName: optText(160),
    signatoryTitle: optText(160),
    signatureImage: z
      .union([z.string().max(700_000).regex(/^data:image\/(png|jpeg);base64,/, 'Signature must be PNG or JPEG'), z.null()])
      .optional(),
  })
  .superRefine((s, ctx) => {
    if (s.gstRegistered && !s.gstin) {
      ctx.addIssue({ code: 'custom', path: ['gstin'], message: 'GSTIN is required when GST registered' });
    }
  });

export const clientSchema = z.object({
  name: requiredText(200),
  shortName: optText(40),
  contactPerson: optText(160),
  email: emailField,
  phone: optText(40),
  address: optText(1000),
  state: optText(80),
  gstin: gstinField,
  pan: panField,
  notes: optText(4000),
  isActive: z.boolean().optional(),
});

export const serviceSchema = z.object({
  name: requiredText(200),
  description: optText(4000),
  sacCode: optText(20),
  defaultUnitPrice: moneyField(),
  unitLabel: optText(40),
  isActive: z.boolean().optional(),
});

/** An invoice line: service name, optional short description, and its total amount. */
export const invoiceItemSchema = z.object({
  serviceId: z.number().int().positive().nullable().optional(),
  title: requiredText(200),
  description: optText(4000),
  sacCode: optText(20),
  amount: z.preprocess((v) => v ?? '', moneyField()),
});

export const invoiceSchema = z
  .object({
    /** Optional manual invoice number. Blank on create = next auto number; blank on update = keep current. */
    invoiceNumber: optText(60),
    clientId: z.number().int().positive(),
    issueDate: isoDate,
    dueDate: isoDate.nullable().optional(),
    taxMode,
    taxLabel: requiredText(40).default('GST'),
    taxRate: percentField,
    notes: optText(4000),
    terms: optText(4000),
    items: z.array(invoiceItemSchema).min(1, 'Add at least one line item').max(100),
  })
  .refine((v) => !v.dueDate || v.dueDate >= v.issueDate, {
    path: ['dueDate'],
    message: 'Due date cannot be before issue date',
  });

/** For previewing totals — the same item/tax rules, no client/date requirements. */
export const calculateSchema = z.object({
  taxMode,
  taxRate: percentField,
  items: z.array(invoiceItemSchema.pick({ amount: true })).max(100),
});

export const invoiceStatusUpdateSchema = z.object({
  status: z.enum(['draft', 'sent', 'cancelled']),
});

export const paymentSchema = z.object({
  paymentDate: isoDate,
  amount: moneyField({ positive: true }),
  method: paymentMethod,
  reference: optText(120),
  notes: optText(2000),
});

export const expenseSchema = z.object({
  expenseDate: isoDate,
  category: requiredText(80),
  description: requiredText(300),
  vendor: optText(160),
  amount: moneyField({ positive: true }),
  paymentMethod,
  reference: optText(120),
  notes: optText(2000),
});

export const dateRangeQuery = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
});
