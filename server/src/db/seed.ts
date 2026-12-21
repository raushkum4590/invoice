/**
 * Seeds the known business entities only. Prices, addresses, GST, PAN and bank
 * details are intentionally left blank — enter real values in the app.
 */
import { eq } from 'drizzle-orm';
import { db, pool } from './index.js';
import { clients, services } from './schema.js';
import { getSettings } from '../services/settings.service.js';

const SERVICES = [
  { name: 'Donor Track Development', description: 'Design and development of the Donor Track application.' },
  { name: 'Scholar Track Development', description: 'Design and development of the Scholar Track application.' },
  { name: 'NAF Website Development & Maintenance', description: 'Development and ongoing maintenance of the NAF website.' },
  { name: 'IT Support', description: 'IT support services.' },
];

async function main() {
  await getSettings(); // creates the settings row for Raushan Kumar if missing

  const existingClient = await db.query.clients.findFirst({ where: eq(clients.name, 'Nueva Asha Foundation') });
  if (!existingClient) {
    await db.insert(clients).values({ name: 'Nueva Asha Foundation', shortName: 'NAF' });
    console.log('Added client: Nueva Asha Foundation (NAF)');
  }

  for (const s of SERVICES) {
    const exists = await db.query.services.findFirst({ where: eq(services.name, s.name) });
    if (!exists) {
      await db.insert(services).values({ ...s, defaultUnitPrice: '0' });
      console.log(`Added service: ${s.name}`);
    }
  }
  console.log('Seed complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
