import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

/**
 * Money columns are NUMERIC(14,2) and read back as strings by the driver.
 * All arithmetic happens in integer paise (see src/lib/money.ts) — never floats.
 */
const money = (name: string) => numeric(name, { precision: 14, scale: 2, mode: 'string' });

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const taxModeEnum = pgEnum('tax_mode', ['none', 'igst', 'cgst_sgst']);
export const invoiceStatusEnum = pgEnum('invoice_status', [
  'draft',
  'sent',
  'partially_paid',
  'paid',
  'cancelled',
]);
export const paymentMethodEnum = pgEnum('payment_method', [
  'bank_transfer',
  'upi',
  'cash',
  'cheque',
  'card',
  'other',
]);

/** Single-row table (id = 1) holding the freelancer's business profile and invoice defaults. */
export const businessSettings = pgTable(
  'business_settings',
  {
    id: integer('id').primaryKey().default(1),
    freelancerName: varchar('freelancer_name', { length: 160 }).notNull(),
    tagline: varchar('tagline', { length: 200 }),
    email: varchar('email', { length: 200 }),
    phone: varchar('phone', { length: 40 }),
    address: text('address'),
    pan: varchar('pan', { length: 20 }),
    // GST details are entered by the user. Nothing is pre-filled.
    gstRegistered: boolean('gst_registered').notNull().default(false),
    gstin: varchar('gstin', { length: 20 }),
    defaultTaxMode: taxModeEnum('default_tax_mode').notNull().default('none'),
    defaultTaxRate: numeric('default_tax_rate', { precision: 5, scale: 2, mode: 'string' })
      .notNull()
      .default('0'),
    defaultTaxLabel: varchar('default_tax_label', { length: 40 }).notNull().default('GST'),
    invoicePrefix: varchar('invoice_prefix', { length: 20 }).notNull().default('INV'),
    nextInvoiceSeq: integer('next_invoice_seq').notNull().default(1),
    defaultDueDays: integer('default_due_days').notNull().default(15),
    // Payment details printed on invoices
    bankAccountName: varchar('bank_account_name', { length: 160 }),
    bankName: varchar('bank_name', { length: 160 }),
    bankAccountNumber: varchar('bank_account_number', { length: 40 }),
    bankIfsc: varchar('bank_ifsc', { length: 20 }),
    bankBranch: varchar('bank_branch', { length: 160 }),
    upiId: varchar('upi_id', { length: 100 }),
    defaultTerms: text('default_terms'),
    defaultNotes: text('default_notes'),
    signatoryName: varchar('signatory_name', { length: 160 }),
    signatoryTitle: varchar('signatory_title', { length: 160 }),
    /** PNG/JPEG data URL of the signature image (optional). */
    signatureImage: text('signature_image'),
    ...timestamps,
  },
  (t) => [check('business_settings_singleton', sql`${t.id} = 1`)],
);

export const clients = pgTable(
  'clients',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 200 }).notNull(),
    shortName: varchar('short_name', { length: 40 }),
    contactPerson: varchar('contact_person', { length: 160 }),
    email: varchar('email', { length: 200 }),
    phone: varchar('phone', { length: 40 }),
    address: text('address'),
    state: varchar('state', { length: 80 }),
    gstin: varchar('gstin', { length: 20 }),
    pan: varchar('pan', { length: 20 }),
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (t) => [index('clients_name_idx').on(t.name)],
);

export const services = pgTable('services', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 200 }).notNull(),
  description: text('description'),
  sacCode: varchar('sac_code', { length: 20 }),
  defaultUnitPrice: money('default_unit_price').notNull().default('0'),
  unitLabel: varchar('unit_label', { length: 40 }),
  isActive: boolean('is_active').notNull().default(true),
  ...timestamps,
});

export const invoices = pgTable(
  'invoices',
  {
    id: serial('id').primaryKey(),
    invoiceNumber: varchar('invoice_number', { length: 60 }).notNull().unique(),
    clientId: integer('client_id')
      .notNull()
      .references(() => clients.id, { onDelete: 'restrict' }),
    issueDate: date('issue_date', { mode: 'string' }).notNull(),
    dueDate: date('due_date', { mode: 'string' }),
    status: invoiceStatusEnum('status').notNull().default('draft'),
    taxMode: taxModeEnum('tax_mode').notNull().default('none'),
    taxLabel: varchar('tax_label', { length: 40 }).notNull().default('GST'),
    taxRate: numeric('tax_rate', { precision: 5, scale: 2, mode: 'string' }).notNull().default('0'),
    // Totals are always computed by the server from the line items.
    subtotal: money('subtotal').notNull().default('0'),
    cgstAmount: money('cgst_amount').notNull().default('0'),
    sgstAmount: money('sgst_amount').notNull().default('0'),
    igstAmount: money('igst_amount').notNull().default('0'),
    taxTotal: money('tax_total').notNull().default('0'),
    total: money('total').notNull().default('0'),
    amountPaid: money('amount_paid').notNull().default('0'),
    notes: text('notes'),
    terms: text('terms'),
    ...timestamps,
  },
  (t) => [
    index('invoices_client_idx').on(t.clientId),
    index('invoices_issue_date_idx').on(t.issueDate),
    index('invoices_status_idx').on(t.status),
  ],
);

export const invoiceItems = pgTable(
  'invoice_items',
  {
    id: serial('id').primaryKey(),
    invoiceId: integer('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    serviceId: integer('service_id').references(() => services.id, { onDelete: 'set null' }),
    title: varchar('title', { length: 200 }).notNull(),
    description: text('description'),
    sacCode: varchar('sac_code', { length: 20 }),
    // Legacy, no longer used: items are now description + amount only.
    quantity: numeric('quantity', { precision: 12, scale: 2, mode: 'string' }),
    unitPrice: money('unit_price'),
    /** Line total entered by the user; the invoice subtotal is the sum of these. */
    amount: money('amount').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('invoice_items_invoice_idx').on(t.invoiceId)],
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    invoiceId: integer('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    paymentDate: date('payment_date', { mode: 'string' }).notNull(),
    amount: money('amount').notNull(),
    method: paymentMethodEnum('method').notNull().default('bank_transfer'),
    reference: varchar('reference', { length: 120 }),
    notes: text('notes'),
    ...timestamps,
  },
  (t) => [
    index('payments_invoice_idx').on(t.invoiceId),
    index('payments_date_idx').on(t.paymentDate),
    check('payments_amount_positive', sql`${t.amount} > 0`),
  ],
);

export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    expenseDate: date('expense_date', { mode: 'string' }).notNull(),
    category: varchar('category', { length: 80 }).notNull(),
    description: varchar('description', { length: 300 }).notNull(),
    vendor: varchar('vendor', { length: 160 }),
    amount: money('amount').notNull(),
    paymentMethod: paymentMethodEnum('payment_method').notNull().default('bank_transfer'),
    reference: varchar('reference', { length: 120 }),
    notes: text('notes'),
    ...timestamps,
  },
  (t) => [
    index('expenses_date_idx').on(t.expenseDate),
    check('expenses_amount_positive', sql`${t.amount} > 0`),
  ],
);

export const clientsRelations = relations(clients, ({ many }) => ({ invoices: many(invoices) }));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  client: one(clients, { fields: [invoices.clientId], references: [clients.id] }),
  items: many(invoiceItems),
  payments: many(payments),
}));

export const invoiceItemsRelations = relations(invoiceItems, ({ one }) => ({
  invoice: one(invoices, { fields: [invoiceItems.invoiceId], references: [invoices.id] }),
  service: one(services, { fields: [invoiceItems.serviceId], references: [services.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  invoice: one(invoices, { fields: [payments.invoiceId], references: [invoices.id] }),
}));

export type BusinessSettings = typeof businessSettings.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Service = typeof services.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type InvoiceItem = typeof invoiceItems.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type TaxMode = (typeof taxModeEnum.enumValues)[number];
export type InvoiceStatus = (typeof invoiceStatusEnum.enumValues)[number];
