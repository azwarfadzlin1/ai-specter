import { createApp } from './index.mjs';

let application;
export default async function handler(req, res) {
  try {
    application ??= createApp({ production: true, serverless: true });
    const app = await application;
    await app.handle(req, res);
  } catch {
    application = undefined;
    if (!res.headersSent) {
      res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ error: 'Scoreboard is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY in Vercel, then redeploy.' }));
    } else res.end();
  }
}
