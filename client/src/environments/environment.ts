/**
 * API base URL. In development `/api` is proxied to the Express server (proxy.conf.json).
 * On Vercel, `/api/*` is rewritten to the `server` service on the same domain (vercel.json).
 * Never put database credentials here — this file ships to the browser.
 */
export const environment = {
  apiBase: '/api',
};
