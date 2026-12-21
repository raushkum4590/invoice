import { and, desc, eq, gte, inArray, lte, ne, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { db } from '../db/index.js';
import { clients, expenses, invoiceItems, invoices, payments } from '../db/schema.js';
import { addDays, todayIso } from '../lib/dates.js';
import { addMoney, subtractMoney } from '../lib/money.js';
import { isOverdue } from './invoice.service.js';

const sumText = (col: SQL | AnyColumn) => sql<string>`coalesce(sum(${col}), 0)::numeric(14,2)::text`;
const BILLED = ['sent', 'partially_paid', 'paid'] as const;

function monthKeys(from: string, to: string): string[] {
  const keys: string[] = [];
  let [y, m] = from.split('-').map(Number) as [number, number];
  const [ty, tm] = to.split('-').map(Number) as [number, number];
  while (y < ty || (y === ty && m <= tm)) {
    keys.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return keys;
}

function range(from?: string, to?: string) {
  const end = to ?? todayIso();
  const start = from ?? `${addDays(end, -365).slice(0, 7)}-01`;
  return { start, end };
}

async function monthly(start: string, end: string) {
  const [billed, received, spent] = await Promise.all([
    db
      .select({ month: sql<string>`to_char(${invoices.issueDate}, 'YYYY-MM')`, amount: sumText(invoices.total) })
      .from(invoices)
      .where(and(inArray(invoices.status, [...BILLED]), gte(invoices.issueDate, start), lte(invoices.issueDate, end)))
      .groupBy(sql`1`),
    db
      .select({ month: sql<string>`to_char(${payments.paymentDate}, 'YYYY-MM')`, amount: sumText(payments.amount) })
      .from(payments)
      .where(and(gte(payments.paymentDate, start), lte(payments.paymentDate, end)))
      .groupBy(sql`1`),
    db
      .select({ month: sql<string>`to_char(${expenses.expenseDate}, 'YYYY-MM')`, amount: sumText(expenses.amount) })
      .from(expenses)
      .where(and(gte(expenses.expenseDate, start), lte(expenses.expenseDate, end)))
      .groupBy(sql`1`),
  ]);
  const toMap = (rows: { month: string; amount: string }[]) => new Map(rows.map((r) => [r.month, r.amount]));
  const b = toMap(billed);
  const r = toMap(received);
  const e = toMap(spent);
  return monthKeys(start, end).map((month) => {
    const invoiced = b.get(month) ?? '0.00';
    const rec = r.get(month) ?? '0.00';
    const exp = e.get(month) ?? '0.00';
    return { month, invoiced, received: rec, expenses: exp, net: subtractMoney(rec, exp) };
  });
}

export async function dashboard() {
  const today = todayIso();
  const { start } = range(undefined, today);

  const [[totals], [received], [spent], statusCounts, openInvoices, recent, series] = await Promise.all([
    db
      .select({ invoiced: sumText(invoices.total), count: sql<number>`count(*)::int` })
      .from(invoices)
      .where(inArray(invoices.status, [...BILLED])),
    db.select({ amount: sumText(payments.amount) }).from(payments),
    db.select({ amount: sumText(expenses.amount) }).from(expenses),
    db
      .select({ status: invoices.status, count: sql<number>`count(*)::int` })
      .from(invoices)
      .groupBy(invoices.status),
    db
      .select({
        id: invoices.id,
        status: invoices.status,
        dueDate: invoices.dueDate,
        total: invoices.total,
        amountPaid: invoices.amountPaid,
      })
      .from(invoices)
      .where(inArray(invoices.status, ['sent', 'partially_paid'])),
    db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        issueDate: invoices.issueDate,
        dueDate: invoices.dueDate,
        status: invoices.status,
        total: invoices.total,
        amountPaid: invoices.amountPaid,
        clientName: clients.name,
      })
      .from(invoices)
      .innerJoin(clients, eq(clients.id, invoices.clientId))
      .orderBy(desc(invoices.issueDate), desc(invoices.id))
      .limit(6),
    monthly(start, today),
  ]);

  let outstanding = '0.00';
  let overdue = '0.00';
  let overdueCount = 0;
  for (const inv of openInvoices) {
    const bal = subtractMoney(inv.total, inv.amountPaid);
    outstanding = addMoney(outstanding, bal);
    if (isOverdue(inv)) {
      overdue = addMoney(overdue, bal);
      overdueCount++;
    }
  }

  return {
    totals: {
      invoiced: totals?.invoiced ?? '0.00',
      invoiceCount: totals?.count ?? 0,
      received: received?.amount ?? '0.00',
      outstanding,
      overdue,
      overdueCount,
      expenses: spent?.amount ?? '0.00',
      net: subtractMoney(received?.amount ?? '0', spent?.amount ?? '0'),
    },
    statusCounts: Object.fromEntries(statusCounts.map((s) => [s.status, s.count])),
    recentInvoices: recent.map((r) => ({ ...r, balanceDue: subtractMoney(r.total, r.amountPaid), isOverdue: isOverdue(r) })),
    monthly: series,
  };
}

export async function revenueReport(from?: string, to?: string) {
  const { start, end } = range(from, to);
  const inRange = and(gte(invoices.issueDate, start), lte(invoices.issueDate, end), ne(invoices.status, 'cancelled'), ne(invoices.status, 'draft'));

  const [series, byClient, byService, byCategory, taxRows] = await Promise.all([
    monthly(start, end),
    db
      .select({
        clientId: clients.id,
        clientName: clients.name,
        invoiceCount: sql<number>`count(*)::int`,
        invoiced: sumText(invoices.total),
        received: sumText(invoices.amountPaid),
      })
      .from(invoices)
      .innerJoin(clients, eq(clients.id, invoices.clientId))
      .where(inRange)
      .groupBy(clients.id, clients.name)
      .orderBy(desc(sql`sum(${invoices.total})`)),
    db
      .select({
        title: invoiceItems.title,
        lineCount: sql<number>`count(*)::int`,
        amount: sumText(invoiceItems.amount),
      })
      .from(invoiceItems)
      .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
      .where(inRange)
      .groupBy(invoiceItems.title)
      .orderBy(desc(sql`sum(${invoiceItems.amount})`)),
    db
      .select({ category: expenses.category, amount: sumText(expenses.amount), count: sql<number>`count(*)::int` })
      .from(expenses)
      .where(and(gte(expenses.expenseDate, start), lte(expenses.expenseDate, end)))
      .groupBy(expenses.category)
      .orderBy(desc(sql`sum(${expenses.amount})`)),
    db
      .select({
        subtotal: sumText(invoices.subtotal),
        cgst: sumText(invoices.cgstAmount),
        sgst: sumText(invoices.sgstAmount),
        igst: sumText(invoices.igstAmount),
        taxTotal: sumText(invoices.taxTotal),
        total: sumText(invoices.total),
      })
      .from(invoices)
      .where(inRange),
  ]);

  const sum = (key: 'invoiced' | 'received' | 'expenses') =>
    addMoney('0', ...series.map((m) => m[key]));
  const received = sum('received');
  const exp = sum('expenses');

  return {
    from: start,
    to: end,
    summary: { invoiced: sum('invoiced'), received, expenses: exp, net: subtractMoney(received, exp) },
    tax: taxRows[0],
    monthly: series,
    byClient,
    byService,
    expensesByCategory: byCategory,
  };
}
