import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { db, type Executor } from '../db/index.js';
import {
  businessSettings,
  clients,
  invoiceItems,
  invoices,
  payments,
  services,
  type InvoiceStatus,
} from '../db/schema.js';
import { todayIso } from '../lib/dates.js';
import { badRequest, conflict, notFound } from '../lib/http.js';
import { amountInWords, calculateInvoice, compareMoney, subtractMoney, toCents } from '../lib/money.js';
import type { invoiceSchema, paymentSchema } from '../lib/validation.js';
import { getSettings } from './settings.service.js';

type InvoiceInput = z.infer<typeof invoiceSchema>;
type PaymentInput = z.infer<typeof paymentSchema>;

export function formatInvoiceNumber(prefix: string, issueDate: string, seq: number): string {
  return `${prefix}-${issueDate.slice(0, 4)}-${String(seq).padStart(4, '0')}`;
}

/** Shows what number the next invoice will get, without reserving it. */
export async function previewNextInvoiceNumber(issueDate = todayIso()): Promise<string> {
  const s = await getSettings();
  return formatInvoiceNumber(s.invoicePrefix, issueDate, s.nextInvoiceSeq);
}

/**
 * Atomically reserves the next sequence number inside the caller's transaction.
 * Skips numbers that already exist (e.g. if the counter was manually lowered).
 */
async function claimInvoiceNumber(tx: Executor, issueDate: string): Promise<string> {
  await getSettings(tx);
  for (let attempt = 0; attempt < 1000; attempt++) {
    const [row] = await tx
      .update(businessSettings)
      .set({ nextInvoiceSeq: sql`${businessSettings.nextInvoiceSeq} + 1` })
      .where(eq(businessSettings.id, 1))
      .returning({ seq: businessSettings.nextInvoiceSeq, prefix: businessSettings.invoicePrefix });
    if (!row) throw new Error('Settings row missing');
    const candidate = formatInvoiceNumber(row.prefix, issueDate, row.seq - 1);
    const taken = await tx.query.invoices.findFirst({
      where: eq(invoices.invoiceNumber, candidate),
      columns: { id: true },
    });
    if (!taken) return candidate;
  }
  throw conflict('Could not allocate a unique invoice number');
}

/** Rejects an invoice number already used by a different invoice. */
async function assertInvoiceNumberFree(tx: Executor, invoiceNumber: string, exceptId?: number) {
  const taken = await tx.query.invoices.findFirst({
    where: exceptId ? and(eq(invoices.invoiceNumber, invoiceNumber), ne(invoices.id, exceptId)) : eq(invoices.invoiceNumber, invoiceNumber),
    columns: { id: true },
  });
  if (taken) throw conflict(`Invoice number ${invoiceNumber} is already used by another invoice`);
}

type InvoiceItemInput = InvoiceInput['items'][number];

/** Checks that the client and any linked services exist. */
async function resolveItems(tx: Executor, input: InvoiceInput): Promise<InvoiceItemInput[]> {
  const client = await tx.query.clients.findFirst({ where: eq(clients.id, input.clientId), columns: { id: true } });
  if (!client) throw badRequest('Selected client does not exist');

  const serviceIds = [...new Set(input.items.map((i) => i.serviceId).filter((v): v is number => !!v))];
  if (serviceIds.length) {
    const found = await tx.select({ id: services.id }).from(services).where(inArray(services.id, serviceIds));
    if (found.length !== serviceIds.length) throw badRequest('One or more selected services do not exist');
  }
  return input.items;
}

/** lineAmounts are the server-normalised amounts from calculateInvoice (always 2 decimals). */
function buildItemRows(invoiceId: number, items: InvoiceItemInput[], lineAmounts: { amount: string }[]) {
  return items.map((item, i) => ({
    invoiceId,
    serviceId: item.serviceId ?? null,
    title: item.title,
    description: item.description ?? null,
    sacCode: item.sacCode ?? null,
    quantity: null,
    unitPrice: null,
    amount: lineAmounts[i]!.amount,
    sortOrder: i,
  }));
}

/** Payment-driven status. Manual states (draft/sent/cancelled) are preserved when no payment rule applies. */
export function deriveStatus(current: InvoiceStatus, total: string, amountPaid: string): InvoiceStatus {
  if (current === 'cancelled') return 'cancelled';
  const paid = toCents(amountPaid);
  if (paid > 0 && paid >= toCents(total)) return 'paid';
  if (paid > 0) return 'partially_paid';
  if (current === 'paid' || current === 'partially_paid') return 'sent';
  return current;
}

export async function createInvoice(input: InvoiceInput) {
  return db.transaction(async (tx) => {
    const items = await resolveItems(tx, input);
    const totals = calculateInvoice(items, input.taxMode, input.taxRate);
    let invoiceNumber: string;
    if (input.invoiceNumber) {
      await assertInvoiceNumberFree(tx, input.invoiceNumber);
      invoiceNumber = input.invoiceNumber;
    } else {
      invoiceNumber = await claimInvoiceNumber(tx, input.issueDate);
    }
    const [created] = await tx
      .insert(invoices)
      .values({
        invoiceNumber,
        clientId: input.clientId,
        issueDate: input.issueDate,
        dueDate: input.dueDate ?? null,
        status: 'draft',
        taxMode: input.taxMode,
        taxLabel: input.taxLabel,
        taxRate: input.taxMode === 'none' ? '0' : input.taxRate,
        subtotal: totals.subtotal,
        cgstAmount: totals.cgstAmount,
        sgstAmount: totals.sgstAmount,
        igstAmount: totals.igstAmount,
        taxTotal: totals.taxTotal,
        total: totals.total,
        notes: input.notes ?? null,
        terms: input.terms ?? null,
      })
      .returning({ id: invoices.id });
    await tx.insert(invoiceItems).values(buildItemRows(created!.id, items, totals.lines));
    return created!.id;
  });
}

export async function updateInvoice(id: number, input: InvoiceInput) {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(invoices).where(eq(invoices.id, id)).for('update');
    if (!existing) throw notFound('Invoice');
    if (existing.status === 'cancelled') throw badRequest('Cancelled invoices cannot be edited');
    const items = await resolveItems(tx, input);

    const totals = calculateInvoice(items, input.taxMode, input.taxRate);
    if (compareMoney(totals.total, existing.amountPaid) < 0) {
      throw badRequest(
        `New total ₹${totals.total} is less than the ₹${existing.amountPaid} already received. Remove payments first.`,
      );
    }
    const invoiceNumber = input.invoiceNumber || existing.invoiceNumber;
    if (invoiceNumber !== existing.invoiceNumber) await assertInvoiceNumberFree(tx, invoiceNumber, id);
    await tx
      .update(invoices)
      .set({
        invoiceNumber,
        clientId: input.clientId,
        issueDate: input.issueDate,
        dueDate: input.dueDate ?? null,
        taxMode: input.taxMode,
        taxLabel: input.taxLabel,
        taxRate: input.taxMode === 'none' ? '0' : input.taxRate,
        subtotal: totals.subtotal,
        cgstAmount: totals.cgstAmount,
        sgstAmount: totals.sgstAmount,
        igstAmount: totals.igstAmount,
        taxTotal: totals.taxTotal,
        total: totals.total,
        status: deriveStatus(existing.status, totals.total, existing.amountPaid),
        notes: input.notes ?? null,
        terms: input.terms ?? null,
      })
      .where(eq(invoices.id, id));
    await tx.delete(invoiceItems).where(eq(invoiceItems.invoiceId, id));
    await tx.insert(invoiceItems).values(buildItemRows(id, items, totals.lines));
    return id;
  });
}

export async function setInvoiceStatus(id: number, status: 'draft' | 'sent' | 'cancelled') {
  return db.transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where(eq(invoices.id, id)).for('update');
    if (!inv) throw notFound('Invoice');
    if (status === 'cancelled' && toCents(inv.amountPaid) > 0) {
      throw badRequest('Invoices with recorded payments cannot be cancelled. Delete the payments first.');
    }
    const next = status === 'cancelled' ? 'cancelled' : deriveStatus(status, inv.total, inv.amountPaid);
    await tx.update(invoices).set({ status: next }).where(eq(invoices.id, id));
  });
}

export async function deleteInvoice(id: number) {
  const inv = await db.query.invoices.findFirst({ where: eq(invoices.id, id) });
  if (!inv) throw notFound('Invoice');
  if (toCents(inv.amountPaid) > 0) {
    throw badRequest('This invoice has recorded payments. Cancel it or delete the payments first.');
  }
  await db.delete(invoices).where(eq(invoices.id, id));
}

/** Recomputes amount_paid and status from the payments table. Call inside a transaction. */
async function syncPaid(tx: Executor, invoiceId: number) {
  const [inv] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId));
  if (!inv) return;
  const [{ sum } = { sum: '0' }] = await tx
    .select({ sum: sql<string>`coalesce(sum(${payments.amount}), 0)::numeric(14,2)::text` })
    .from(payments)
    .where(eq(payments.invoiceId, invoiceId));
  await tx
    .update(invoices)
    .set({ amountPaid: sum, status: deriveStatus(inv.status, inv.total, sum) })
    .where(eq(invoices.id, invoiceId));
}

export async function addPayment(invoiceId: number, input: PaymentInput) {
  return db.transaction(async (tx) => {
    // Row lock prevents two concurrent payments from overpaying.
    const [inv] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId)).for('update');
    if (!inv) throw notFound('Invoice');
    if (inv.status === 'cancelled') throw badRequest('Cannot record payment on a cancelled invoice');
    const balance = subtractMoney(inv.total, inv.amountPaid);
    if (compareMoney(input.amount, balance) > 0) {
      throw badRequest(`Payment ₹${input.amount} exceeds the balance due of ₹${balance}`);
    }
    if (input.paymentDate < inv.issueDate) throw badRequest('Payment date cannot be before the invoice date');
    const [p] = await tx
      .insert(payments)
      .values({ invoiceId, ...input, reference: input.reference ?? null, notes: input.notes ?? null })
      .returning();
    await syncPaid(tx, invoiceId);
    return p!;
  });
}

export async function deletePayment(paymentId: number) {
  return db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId));
    if (!p) throw notFound('Payment');
    await tx.select({ id: invoices.id }).from(invoices).where(eq(invoices.id, p.invoiceId)).for('update');
    await tx.delete(payments).where(eq(payments.id, paymentId));
    await syncPaid(tx, p.invoiceId);
  });
}

/** Invoices no longer carry a due date, so nothing is ever overdue. Kept so the API shape stays stable. */
export function isOverdue(_inv: { status: InvoiceStatus; dueDate: string | null; total: string; amountPaid: string }) {
  return false;
}

export async function getInvoiceDetail(id: number) {
  const inv = await db.query.invoices.findFirst({
    where: eq(invoices.id, id),
    with: {
      client: true,
      items: { orderBy: (t, { asc }) => [asc(t.sortOrder)] },
      payments: { orderBy: (t, { asc }) => [asc(t.paymentDate), asc(t.id)] },
    },
  });
  if (!inv) throw notFound('Invoice');
  return {
    ...inv,
    balanceDue: subtractMoney(inv.total, inv.amountPaid),
    amountInWords: amountInWords(inv.total),
    isOverdue: isOverdue(inv),
  };
}

export type InvoiceDetail = Awaited<ReturnType<typeof getInvoiceDetail>>;
