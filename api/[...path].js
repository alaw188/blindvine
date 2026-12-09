import { handleApiRequest } from '../lib/api.js';

export default function handler(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/api/probe') {
    const keep = [
      'host',
      'content-type',
      'x-original-path',
      'x-invoke-path',
      'x-now-route-matches',
      'x-forwarded-host',
      'x-forwarded-uri',
      'x-vercel-id',
    ];
    const headers = {};
    for (const name of keep) if (req.headers[name]) headers[name] = req.headers[name];
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ url: req.url, method: req.method, headers }, null, 2));
    return;
  }
  return handleApiRequest(req, res);
}
