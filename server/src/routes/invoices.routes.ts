import { and, asc, desc, eq, gte, ilike, lte, or, type SQL } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { clients, invoices, payments } from '../db/schema.js';
import { todayIso } from '../lib/dates.js';
import { idParam, parseBody, parseQuery } from '../lib/http.js';
import { amountInWords, calculateInvoice, subtractMoney } from '../lib/money.js';
import {
  calculateSchema,
  invoiceSchema,
  invoiceStatusUpdateSchema,
  isoDate,
  paymentSchema,
} from '../lib/validation.js';
import {
  addPayment,
  createInvoice,
  deleteInvoice,
  deletePayment,
  getInvoiceDetail,
  isOverdue,
  previewNextInvoiceNumber,
  setInvoiceStatus,
  updateInvoice,
} from '../services/invoice.service.js';
import { renderInvoicePdf } from '../services/pdf.service.js';
import { getSettings } from '../services/settings.service.js';

export const invoicesRouter = Router();

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['draft', 'sent', 'partially_paid', 'paid', 'cancelled', 'overdue']).optional(),
  clientId: z.coerce.number().int().positive().optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

invoicesRouter.get('/', async (req, res) => {
  const f = parseQuery(listQuery, req);
  const conds: (SQL | undefined)[] = [];
  if (f.q) conds.push(or(ilike(invoices.invoiceNumber, `%${f.q}%`), ilike(clients.name, `%${f.q}%`)));
  if (f.status && f.status !== 'overdue') conds.push(eq(invoices.status, f.status));
  if (f.clientId) conds.push(eq(invoices.clientId, f.clientId));
  if (f.from) conds.push(gte(invoices.issueDate, f.from));
  if (f.to) conds.push(lte(invoices.issueDate, f.to));

  const rows = await db
    .select({
      id: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      clientId: invoices.clientId,
      clientName: clients.name,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      status: invoices.status,
      total: invoices.total,
      amountPaid: invoices.amountPaid,
    })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .where(and(...conds))
    .orderBy(desc(invoices.issueDate), desc(invoices.id));

  const mapped = rows.map((r) => ({ ...r, balanceDue: subtractMoney(r.total, r.amountPaid), isOverdue: isOverdue(r) }));
  res.json(f.status === 'overdue' ? mapped.filter((r) => r.isOverdue) : mapped);
});

invoicesRouter.get('/next-number', async (req, res) => {
  const { date } = parseQuery(z.object({ date: isoDate.optional() }), req);
  res.json({ invoiceNumber: await previewNextInvoiceNumber(date ?? todayIso()) });
});

/** Server-side totals preview so the form always shows the same numbers that will be saved. */
invoicesRouter.post('/calculate', (req, res) => {
  const input = parseBody(calculateSchema, req);
  const totals = calculateInvoice(input.items, input.taxMode, input.taxRate);
  res.json({ ...totals, amountInWords: amountInWords(totals.total) });
});

invoicesRouter.get('/:id', async (req, res) => {
  res.json(await getInvoiceDetail(idParam(req)));
});

invoicesRouter.get('/:id/pdf', async (req, res) => {
  const [inv, settings] = await Promise.all([getInvoiceDetail(idParam(req)), getSettings()]);
  const filename = `${inv.invoiceNumber.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`;
  const disposition = req.query['inline'] === '1' ? 'inline' : 'attachment';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${disposition}; filename="${filename}"`);
  renderInvoicePdf(inv, settings).pipe(res);
});

invoicesRouter.post('/', async (req, res) => {
  const id = await createInvoice(parseBody(invoiceSchema, req));
  res.status(201).json(await getInvoiceDetail(id));
});

invoicesRouter.put('/:id', async (req, res) => {
  const id = await updateInvoice(idParam(req), parseBody(invoiceSchema, req));
  res.json(await getInvoiceDetail(id));
});

invoicesRouter.patch('/:id/status', async (req, res) => {
  const id = idParam(req);
  await setInvoiceStatus(id, parseBody(invoiceStatusUpdateSchema, req).status);
  res.json(await getInvoiceDetail(id));
});

invoicesRouter.delete('/:id', async (req, res) => {
  await deleteInvoice(idParam(req));
  res.status(204).end();
});

invoicesRouter.post('/:id/payments', async (req, res) => {
  const id = idParam(req);
  await addPayment(id, parseBody(paymentSchema, req));
  res.status(201).json(await getInvoiceDetail(id));
});

export const paymentsRouter = Router();

paymentsRouter.get('/', async (req, res) => {
  const { from, to } = parseQuery(z.object({ from: isoDate.optional(), to: isoDate.optional() }), req);
  const rows = await db
    .select({
      id: payments.id,
      invoiceId: payments.invoiceId,
      invoiceNumber: invoices.invoiceNumber,
      clientName: clients.name,
      paymentDate: payments.paymentDate,
      amount: payments.amount,
      method: payments.method,
      reference: payments.reference,
      notes: payments.notes,
    })
    .from(payments)
    .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .where(and(from ? gte(payments.paymentDate, from) : undefined, to ? lte(payments.paymentDate, to) : undefined))
    .orderBy(desc(payments.paymentDate), asc(payments.id));
  res.json(rows);
});

paymentsRouter.delete('/:id', async (req, res) => {
  await deletePayment(idParam(req));
  res.status(204).end();
});
