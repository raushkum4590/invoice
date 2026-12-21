import express, { type Express } from 'express';

/**
 * Entry point (local `npm run dev`/`npm start`, and Vercel's `server` service).
 * The real app is loaded dynamically so that on Vercel a startup failure (e.g. a missing
 * environment variable) is reported as a JSON error instead of a blank FUNCTION_INVOCATION_FAILED.
 */
let app: Express;
try {
  // Not named app.ts on purpose: Vercel's Express preset auto-picks src/app.ts as the entry.
  ({ app } = await import('./create-app.js'));
} catch (err) {
  if (!process.env.VERCEL) throw err;
  console.error('[startup] API failed to start:', err);
  const reason = err instanceof Error ? err.message : String(err);
  app = express();
  app.use((_req, res) => {
    res.status(500).json({ error: `API failed to start: ${reason}` });
  });
}

// On Vercel the platform invokes the exported app per request; only listen when run directly.
if (!process.env.VERCEL) {
  const { env } = await import('./config/env.js');
  const { pool } = await import('./db/index.js');
  const { hasClient } = await import('./create-app.js');

  const server = app.listen(env.PORT, () => {
    console.log(`API:  http://localhost:${env.PORT}/api`);
    if (hasClient) console.log(`App:  http://localhost:${env.PORT}`);
  });

  const shutdown = () => {
    server.close(() => void pool.end().then(() => process.exit(0)));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

export default app;
