import { asc, eq } from 'drizzle-orm';
import { Router } from 'express';
import { db } from '../db/index.js';
import { services } from '../db/schema.js';
import { idParam, notFound, parseBody } from '../lib/http.js';
import { serviceSchema } from '../lib/validation.js';

export const servicesRouter = Router();

servicesRouter.get('/', async (_req, res) => {
  res.json(await db.select().from(services).orderBy(asc(services.name)));
});

servicesRouter.get('/:id', async (req, res) => {
  const row = await db.query.services.findFirst({ where: eq(services.id, idParam(req)) });
  if (!row) throw notFound('Service');
  res.json(row);
});

servicesRouter.post('/', async (req, res) => {
  const [row] = await db.insert(services).values(parseBody(serviceSchema, req)).returning();
  res.status(201).json(row);
});

servicesRouter.put('/:id', async (req, res) => {
  const [row] = await db
    .update(services)
    .set(parseBody(serviceSchema, req))
    .where(eq(services.id, idParam(req)))
    .returning();
  if (!row) throw notFound('Service');
  res.json(row);
});

// Invoice lines keep their own copy of title/price, so deleting a service never alters past invoices.
servicesRouter.delete('/:id', async (req, res) => {
  const [row] = await db.delete(services).where(eq(services.id, idParam(req))).returning({ id: services.id });
  if (!row) throw notFound('Service');
  res.status(204).end();
});
