/**
 * API base URL. In development `/api` is proxied to the Express server (proxy.conf.json).
 * For production, point this at the deployed API, e.g. 'https://api.example.com/api'.
 * Never put database credentials here — this file ships to the browser.
 */
export const environment = {
  apiBase: '/api',
};
