import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { pool } from './db/index.js';
import { errorHandler } from './lib/http.js';
import { api } from './routes/index.js';

const app = express();

app.disable('x-powered-by');
// Behind Vercel's proxy, so req.ip (used to rate-limit sign-ins) is the real client IP.
if (process.env.VERCEL) app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        // Allow the Google Fonts stylesheet/fonts and data: URLs used for signature images.
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com'],
        'img-src': ["'self'", 'data:', 'blob:'],
      },
    },
  }),
);
app.use(cors({ origin: env.corsOrigins, exposedHeaders: ['Content-Disposition'] }));
// Signature images are sent as data URLs, so allow a modest JSON body.
app.use(express.json({ limit: '1mb' }));

app.use('/api', api);
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Serve the built Angular app (client/dist/client/browser) from the same server when it exists.
const here = path.dirname(fileURLToPath(import.meta.url));
const clientDir = path.resolve(here, '../../client/dist/client/browser');
const hasClient = fs.existsSync(path.join(clientDir, 'index.html'));
if (hasClient) {
  app.use(express.static(clientDir, { index: false, maxAge: '1h' }));
  // SPA fallback: any non-API GET returns index.html so Angular routing works on refresh.
  app.get('/{*path}', (_req, res) => {
    res.sendFile(path.join(clientDir, 'index.html'));
  });
}

app.use(errorHandler);

// On Vercel the platform invokes the exported app per request; only listen when run directly.
if (!process.env.VERCEL) {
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
