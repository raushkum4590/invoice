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
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(`  ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean),
};
