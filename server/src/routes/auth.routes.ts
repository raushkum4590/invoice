import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import {
  checkCredentials,
  clearLoginFailures,
  clearSession,
  isLoginLimited,
  issueSession,
  recordLoginFailure,
  sessionUser,
} from '../lib/auth.js';
import { HttpError, parseBody } from '../lib/http.js';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').max(254),
  password: z.string().min(1, 'Password is required').max(256),
});

authRouter.post('/login', (req, res) => {
  const key = req.ip ?? 'unknown';
  if (isLoginLimited(key)) throw new HttpError(429, 'Too many sign-in attempts. Try again in a few minutes.');
  const { email, password } = parseBody(loginSchema, req);
  if (!checkCredentials(email, password)) {
    recordLoginFailure(key);
    throw new HttpError(401, 'Incorrect email or password');
  }
  clearLoginFailures(key);
  issueSession(res);
  res.json({ email: env.AUTH_EMAIL });
});

authRouter.post('/logout', (_req, res) => {
  clearSession(res);
  res.status(204).end();
});

authRouter.get('/me', (req, res) => {
  const email = sessionUser(req);
  if (!email) {
    res.status(401).json({ error: 'Not signed in' });
    return;
  }
  res.json({ email });
});
