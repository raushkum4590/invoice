import { asc, eq, ilike, or, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { clients, invoices } from '../db/schema.js';
import { badRequest, idParam, notFound, parseBody, parseQuery } from '../lib/http.js';
import { clientSchema } from '../lib/validation.js';

export const clientsRouter = Router();

clientsRouter.get('/', async (req, res) => {
  const { q } = parseQuery(z.object({ q: z.string().trim().max(100).optional() }), req);
  const where = q ? or(ilike(clients.name, `%${q}%`), ilike(clients.email, `%${q}%`), ilike(clients.shortName, `%${q}%`)) : undefined;
  const rows = await db
    .select({
      client: clients,
      invoiceCount: sql<number>`count(${invoices.id})::int`,
      totalBilled: sql<string>`coalesce(sum(${invoices.total}) filter (where ${invoices.status} not in ('draft','cancelled')), 0)::numeric(14,2)::text`,
      outstanding: sql<string>`coalesce(sum(${invoices.total} - ${invoices.amountPaid}) filter (where ${invoices.status} in ('sent','partially_paid')), 0)::numeric(14,2)::text`,
    })
    .from(clients)
    .leftJoin(invoices, eq(invoices.clientId, clients.id))
    .where(where)
    .groupBy(clients.id)
    .orderBy(asc(clients.name));
  res.json(rows.map((r) => ({ ...r.client, invoiceCount: r.invoiceCount, totalBilled: r.totalBilled, outstanding: r.outstanding })));
});

clientsRouter.get('/:id', async (req, res) => {
  const row = await db.query.clients.findFirst({ where: eq(clients.id, idParam(req)) });
  if (!row) throw notFound('Client');
  res.json(row);
});

clientsRouter.post('/', async (req, res) => {
  const input = parseBody(clientSchema, req);
  const [row] = await db.insert(clients).values(input).returning();
  res.status(201).json(row);
});

clientsRouter.put('/:id', async (req, res) => {
  const input = parseBody(clientSchema, req);
  const [row] = await db.update(clients).set(input).where(eq(clients.id, idParam(req))).returning();
  if (!row) throw notFound('Client');
  res.json(row);
});

clientsRouter.delete('/:id', async (req, res) => {
  const id = idParam(req);
  const used = await db.query.invoices.findFirst({ where: eq(invoices.clientId, id), columns: { id: true } });
  if (used) throw badRequest('This client has invoices. Mark the client inactive instead of deleting.');
  const [row] = await db.delete(clients).where(eq(clients.id, id)).returning({ id: clients.id });
  if (!row) throw notFound('Client');
  res.status(204).end();
});
