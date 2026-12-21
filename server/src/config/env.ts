import { config } from 'dotenv';
import { z } from 'zod';

// .env.local takes precedence over .env; neither overrides real environment variables.
config({ path: ['.env.local', '.env'], quiet: true });

const schema = z.object({
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required (see server/.env.example)')
    .refine((v) => !v.includes('USER:PASSWORD@HOST'), 'DATABASE_URL is still the placeholder — paste your Neon connection string'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:4200'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  // Single-owner login. The API refuses to start without these, so it is never left open.
  AUTH_EMAIL: z.string().trim().toLowerCase().email('AUTH_EMAIL must be the email you sign in with'),
  AUTH_PASSWORD: z.string().min(10, 'AUTH_PASSWORD must be at least 10 characters'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 random characters'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Names and rules only, never values. Thrown (not process.exit) so Vercel can report it.
  const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid environment configuration — ${problems.join('; ')}`);
}

export const env = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean),
};
