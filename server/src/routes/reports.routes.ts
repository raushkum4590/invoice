import { Router } from 'express';
import { parseQuery } from '../lib/http.js';
import { dateRangeQuery } from '../lib/validation.js';
import { dashboard, revenueReport } from '../services/report.service.js';

export const reportsRouter = Router();

reportsRouter.get('/dashboard', async (_req, res) => {
  res.json(await dashboard());
});

reportsRouter.get('/revenue', async (req, res) => {
  const { from, to } = parseQuery(dateRangeQuery, req);
  res.json(await revenueReport(from, to));
});
