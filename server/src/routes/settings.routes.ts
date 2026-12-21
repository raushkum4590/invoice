import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { db } from '../db/index.js';
import { businessSettings } from '../db/schema.js';
import { parseBody } from '../lib/http.js';
import { settingsSchema } from '../lib/validation.js';
import { getSettings } from '../services/settings.service.js';

export const settingsRouter = Router();

settingsRouter.get('/', async (_req, res) => {
  res.json(await getSettings());
});

settingsRouter.put('/', async (req, res) => {
  const input = parseBody(settingsSchema, req);
  await getSettings();
  const [updated] = await db
    .update(businessSettings)
    .set(input)
    .where(eq(businessSettings.id, 1))
    .returning();
  res.json(updated);
});
