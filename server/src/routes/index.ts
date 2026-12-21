import { Router } from 'express';
import { requireAuth } from '../lib/auth.js';
import { authRouter } from './auth.routes.js';
import { clientsRouter } from './clients.routes.js';
import { expensesRouter } from './expenses.routes.js';
import { invoicesRouter, paymentsRouter } from './invoices.routes.js';
import { reportsRouter } from './reports.routes.js';
import { servicesRouter } from './services.routes.js';
import { settingsRouter } from './settings.routes.js';

export const api = Router();

api.get('/health', (_req, res) => {
  res.json({ ok: true });
});
api.use('/auth', authRouter);

// Everything below requires a signed-in session.
api.use(requireAuth);
api.use('/settings', settingsRouter);
api.use('/clients', clientsRouter);
api.use('/services', servicesRouter);
api.use('/invoices', invoicesRouter);
api.use('/payments', paymentsRouter);
api.use('/expenses', expensesRouter);
api.use('/reports', reportsRouter);
