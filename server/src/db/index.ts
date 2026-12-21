import { lookup, Resolver } from 'node:dns/promises';
import { isIP } from 'node:net';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { env } from '../config/env.js';
import * as schema from './schema.js';

const dbHost = new URL(env.DATABASE_URL).hostname;
const useSsl = !env.DATABASE_URL.includes('sslmode=disable');

/**
 * Some networks' DNS servers refuse to resolve *.neon.tech. If the OS lookup fails,
 * resolve the host through public DNS and connect to the IP directly. TLS still
 * verifies the certificate against the real hostname (servername), and Neon uses
 * that SNI name to route to the right endpoint.
 */
async function resolveHostOverride(): Promise<string | undefined> {
  if (!dbHost || isIP(dbHost) || dbHost === 'localhost') return undefined;
  try {
    await lookup(dbHost);
    return undefined;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOTFOUND') return undefined;
    const resolver = new Resolver();
    resolver.setServers(['1.1.1.1', '8.8.8.8']);
    try {
      const [ip] = await resolver.resolve4(dbHost);
      if (ip) {
        console.warn(`[db] System DNS could not resolve ${dbHost}; using ${ip} from public DNS.`);
        return ip;
      }
    } catch (e) {
      console.error(`[db] Public DNS also failed to resolve ${dbHost}:`, (e as Error).message);
    }
    return undefined;
  }
}

const hostOverride = await resolveHostOverride();

// pg lets values parsed from connectionString override explicit options, so the host
// swap happens in the URL itself. sslmode is dropped because TLS is configured below
// (verify-full against the real hostname); keeping it would replace that config.
const connUrl = new URL(env.DATABASE_URL);
if (hostOverride) connUrl.hostname = hostOverride;
connUrl.searchParams.delete('sslmode');

export const pool = new pg.Pool({
  connectionString: connUrl.toString(),
  max: 10,
  ssl: useSsl ? { rejectUnauthorized: true, servername: dbHost } : false,
});

export const db = drizzle(pool, { schema });
export type DB = typeof db;
/** A transaction handle or the root db — both expose the same query API. */
export type Executor = Parameters<Parameters<DB['transaction']>[0]>[0] | DB;
