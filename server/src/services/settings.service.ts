import { eq } from 'drizzle-orm';
import { db, type Executor } from '../db/index.js';
import { businessSettings, type BusinessSettings } from '../db/schema.js';

/** Returns the singleton settings row, creating it with neutral defaults on first use. */
export async function getSettings(ex: Executor = db): Promise<BusinessSettings> {
  const existing = await ex.query.businessSettings.findFirst({ where: eq(businessSettings.id, 1) });
  if (existing) return existing;
  await ex
    .insert(businessSettings)
    .values({ id: 1, freelancerName: 'Raushan Kumar', signatoryName: 'Raushan Kumar' })
    .onConflictDoNothing();
  const created = await ex.query.businessSettings.findFirst({ where: eq(businessSettings.id, 1) });
  if (!created) throw new Error('Failed to initialise business settings');
  return created;
}
