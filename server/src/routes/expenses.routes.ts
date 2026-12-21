import { and, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { expenses } from '../db/schema.js';
import { idParam, notFound, parseBody, parseQuery } from '../lib/http.js';
import { expenseSchema, isoDate } from '../lib/validation.js';

export const expensesRouter = Router();

expensesRouter.get('/', async (req, res) => {
  const f = parseQuery(
    z.object({
      q: z.string().trim().max(100).optional(),
      category: z.string().trim().max(80).optional(),
      from: isoDate.optional(),
      to: isoDate.optional(),
    }),
    req,
  );
  const rows = await db
    .select()
    .from(expenses)
    .where(
      and(
        f.q ? or(ilike(expenses.description, `%${f.q}%`), ilike(expenses.vendor, `%${f.q}%`)) : undefined,
        f.category ? eq(expenses.category, f.category) : undefined,
        f.from ? gte(expenses.expenseDate, f.from) : undefined,
        f.to ? lte(expenses.expenseDate, f.to) : undefined,
      ),
    )
    .orderBy(desc(expenses.expenseDate), desc(expenses.id));
  res.json(rows);
});

expensesRouter.get('/categories', async (_req, res) => {
  const rows = await db
    .selectDistinct({ category: expenses.category })
    .from(expenses)
    .orderBy(sql`1`);
  res.json(rows.map((r) => r.category));
});

expensesRouter.post('/', async (req, res) => {
  const [row] = await db.insert(expenses).values(parseBody(expenseSchema, req)).returning();
  res.status(201).json(row);
});

expensesRouter.put('/:id', async (req, res) => {
  const [row] = await db
    .update(expenses)
    .set(parseBody(expenseSchema, req))
    .where(eq(expenses.id, idParam(req)))
    .returning();
  if (!row) throw notFound('Expense');
  res.json(row);
});

expensesRouter.delete('/:id', async (req, res) => {
  const [row] = await db.delete(expenses).where(eq(expenses.id, idParam(req))).returning({ id: expenses.id });
  if (!row) throw notFound('Expense');
  res.status(204).end();
});
