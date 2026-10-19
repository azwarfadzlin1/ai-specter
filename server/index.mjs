import { createServer } from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, statSync, createReadStream } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { distanceAt, scoreFor, MAX_RUN_SECONDS } from './generated/rules.mjs';
import { cleanPlayerName, playerNameKey } from './generated/player-name.mjs';
import {CHARACTERS} from './generated/character-catalog.mjs';
import { createScoreStore } from './score-store.mjs';

export async function createApp(options = {}) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  if (options.serverless && !(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY)) {
    throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in Vercel environment variables.');
  }
  const dataDir = resolve(options.dataDir ?? process.env.DATA_DIR ?? resolve(root, 'data'));
  const store = createScoreStore({ dataDir,
    url: options.supabaseUrl ?? process.env.SUPABASE_URL,
    secret: options.supabaseSecret ?? process.env.SUPABASE_SECRET_KEY });
  const db = store.db;
  const avatarQuotas = new Map();
  const rates = new Map();
  let avatarBusy = false;
  function limit(ip, route, count, milliseconds) {
    const key = `${ip}:${route}`, now = Date.now();
    let entry = rates.get(key);
    if (!entry || now > entry.until) { entry = { count: 0, until: now + milliseconds }; rates.set(key, entry); }
    if (++entry.count > count) throw Object.assign(new Error('Too many requests. Try again shortly.'), { status: 429 });
    if (rates.size > 10000) for (const [key, value] of rates) if (value.until < now) rates.delete(key);
  }
  function json(res, status, payload) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(JSON.stringify(payload));
  }
  async function body(req, max = 2_000_000) {
    if (!req.headers['content-type']?.startsWith('application/json')) throw Object.assign(new Error('Expected JSON.'), { status: 415 });
    // Vercel may supply a parsed body after reading the request stream.
    if ('body' in req) {
      let parsed;
      try { parsed = req.body; } catch { throw Object.assign(new Error('Invalid JSON.'), { status: 400 }); }
      if (parsed !== undefined) {
        if (Buffer.byteLength(JSON.stringify(parsed)) > max) throw Object.assign(new Error('Image or request is too large.'), { status: 413 });
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Buffer.isBuffer(parsed)) throw Object.assign(new Error('Invalid JSON.'), { status: 400 });
        return parsed;
      }
    }
    let size = 0; const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > max) throw Object.assign(new Error('Image or request is too large.'), { status: 413 });
      chunks.push(chunk);
    }
    try { const parsed = JSON.parse(Buffer.concat(chunks).toString()); if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Expected an object'); return parsed; }
    catch { throw Object.assign(new Error('Invalid JSON.'), { status: 400 }); }
  }
  function bad(message) { throw Object.assign(new Error(message), { status: 400 }); }
  const validId = id => typeof id === 'string' && /^[a-f\d-]{36}$/i.test(id);
  async function api(req, res, path) {
    const ip = (options.serverless ? req.headers['x-forwarded-for']?.split(',')[0]?.trim() : undefined) || req.socket.remoteAddress || 'unknown';
    const publicHost = options.serverless ? (req.headers['x-forwarded-host'] || req.headers.host) : req.headers.host;
    limit(ip, 'all', 180, 60000);
    if (req.method === 'POST' && req.headers.origin && new URL(req.headers.origin).host !== publicHost) {
      return json(res, 403, { error: 'Requests must come from the game.' });
    }
    if (path === '/api/config' && req.method === 'GET') {
      const address = Object.values(networkInterfaces()).flat().find(a => a && a.family === 'IPv4' && !a.internal)?.address;
      const port = server.address()?.port ?? 5173;
      const publicUrl = process.env.PUBLIC_URL || (options.serverless ? `https://${publicHost}` : '');
      return json(res, 200, { aiEnabled: Boolean(process.env.OPENAI_API_KEY && process.env.AVATAR_ACCESS_CODE),
        joinUrl: publicUrl || (address ? `http://${address}:${port}` : `http://localhost:${port}`),
        public: Boolean(publicUrl) });
    }
    if (path === '/api/leaderboard' && req.method === 'GET') return json(res, 200, await store.board());
    if (path === '/api/player' && req.method === 'GET') {
      const name = cleanPlayerName(new URL(req.url, 'http://localhost').searchParams.get('name'));
      if (name.length < 2 || name.length > 18) bad('Use a nickname between 2 and 18 characters.');
      return json(res, 200, await store.best(playerNameKey(name)));
    }
    if(path==='/api/store' && ['GET','POST'].includes(req.method)){
      limit(ip,'store',60,60000);
      const input=req.method==='POST'?await body(req,4096):{name:new URL(req.url,'http://localhost').searchParams.get('name'),action:'profile'};
      const name=cleanPlayerName(input.name),player=playerNameKey(name);
      if(name.length<2||name.length>18)bad('Use a nickname between 2 and 18 characters.');
      if(!['profile','buy','equip'].includes(input.action))bad('Invalid store action.');
      if(input.action!=='profile'&&!CHARACTERS.some(c=>c.id===input.character))bad('Unknown character.');
      return json(res,200,await store.shop(player,input.action,input.character));
    }
    if (path === '/api/runs/start' && req.method === 'POST') {
      limit(ip, 'start', 20, 60000);
      const input = await body(req, 4096);
      const name = cleanPlayerName(input.name);
      if (name.length < 2 || name.length > 18) bad('Use a nickname between 2 and 18 characters.');
      const token = randomUUID();
      const player = playerNameKey(name);
      await store.start(token, player, name);
      return json(res, 201, { token, name, ...await store.best(player) });
    }
    if (path === '/api/runs/finish' && req.method === 'POST') {
      limit(ip, 'finish', 30, 60000);
      const input = await body(req, 4096);
      if (!validId(input.token)) bad('Invalid run.');
      const session = await store.session(input.token);
      if (!session) bad('This run has expired.');
      if (session.consumed) {
        const saved = await store.result(input.token);
        if (!saved) bad('This run has already been submitted.');
        return json(res, 200, { score: saved.score, ...await store.best(session.player), ...await store.board() });
      }
      const { duration, distance, coins } = input;
      if (![duration, distance, coins].every(v => typeof v === 'number' && Number.isFinite(v))) bad('Invalid score.');
      const wallTime = (Date.now() - session.started) / 1000;
      if (wallTime > 86400 || duration < 0 || duration > MAX_RUN_SECONDS + 0.1 || duration > wallTime + 1.5 ||
        distance < 0 || Math.abs(distance - distanceAt(duration)) > 3 ||
        !Number.isInteger(coins) || coins < 0 || coins > Math.floor(distance / 3) + 3) bad('Run could not be verified.');
      const saved = await store.save(input.token, scoreFor(distance, coins), Math.floor(distance), coins, duration);
      return json(res, 201, { score: saved.score, ...await store.best(session.player), ...await store.board() });
    }
    if (path === '/api/avatar' && req.method === 'POST') {
      if (!process.env.OPENAI_API_KEY || !process.env.AVATAR_ACCESS_CODE) return json(res, 503, { error: 'AI avatars need an API key and event passcode on the server. You can use your selfie directly.' });
      limit(ip, 'avatar', 5, 3600000);
      const input = await body(req);
      const expected = Buffer.from(process.env.AVATAR_ACCESS_CODE);
      const supplied = Buffer.from(typeof input.code === 'string' ? input.code : '');
      if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return json(res, 403, { error: 'Incorrect event passcode.' });
      if (input.consent !== true) bad('Please agree to send your selfie for AI generation.');
      if (typeof input.image !== 'string' || !/^data:image\/(png|jpeg);base64,/.test(input.image)) bad('Upload a JPG or PNG selfie.');
      const bytes = Buffer.from(input.image.split(',')[1], 'base64');
      const png = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
      const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
      if ((!png && !jpg) || bytes.length > 1_400_000) bad('Invalid image or image too large.');
      const day = new Date().toISOString().slice(0, 10);
      const quota = db ? db.prepare('SELECT * FROM avatar_quota WHERE ip=?').get(ip) : avatarQuotas.get(ip);
      if (quota?.day === day && quota.count >= 10) return json(res, 429, { error: 'Daily AI avatar limit reached for this connection. Use a selfie instead.' });
      if (avatarBusy) return json(res, 429, { error: 'Another avatar is generating. Try again in a moment.' });
      avatarBusy = true;
      try {
        if (db) db.prepare('INSERT INTO avatar_quota VALUES(?,?,1) ON CONFLICT(ip) DO UPDATE SET day=excluded.day, count=CASE WHEN avatar_quota.day=excluded.day THEN avatar_quota.count+1 ELSE 1 END').run(ip, day);
        else avatarQuotas.set(ip, { day, count: quota?.day === day ? quota.count + 1 : 1 });
        const form = new FormData();
        form.append('model', process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1.5');
        form.append('image', new Blob([bytes], { type: png ? 'image/png' : 'image/jpeg' }), png ? 'selfie.png' : 'selfie.jpg');
        form.append('prompt', 'Turn the person in this selfie into a friendly stylized 3D arcade game avatar portrait. Preserve their recognizable facial features, skin tone, hairstyle and glasses. Front facing head and shoulders, centered face taking up 70 percent of the frame, lime-green futuristic runner hoodie, soft violet rim lighting, solid dark navy background. Clean polished game art, no text, no extra people.');
        form.append('size', '1024x1024'); form.append('quality', 'low'); form.append('output_format', 'png');
        const result = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: form, signal: AbortSignal.timeout(180000) });
        if (!result.ok) { await result.text(); return json(res, 502, { error: 'The AI provider could not generate an avatar. Check server account access and billing, or use your selfie.' }); }
        const output = await result.json();
        if (!output.data?.[0]?.b64_json) throw new Error('No avatar image returned');
        return json(res, 200, { image: `data:image/png;base64,${output.data[0].b64_json}` });
      } finally { avatarBusy = false; }
    }
    json(res, 404, { error: 'Endpoint not found.' });
  }
  let vite;
  const production = options.production ?? process.argv.includes('--production');
  const handle = async (req, res) => {
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      res.setHeader('Referrer-Policy', 'same-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (path.startsWith('/api/')) return await api(req, res, path);
      if (vite) return vite.middlewares(req, res, () => { res.writeHead(404); res.end('Not found'); });
      if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
      const dist = resolve(root, 'dist');
      let file = resolve(dist, '.' + decodeURIComponent(path));
      if (file !== dist && !file.startsWith(dist + sep)) { res.writeHead(403); return res.end(); }
      if (!existsSync(file) || !statSync(file).isFile()) file = resolve(dist, 'index.html');
      if (!existsSync(file)) { res.writeHead(503); return res.end('Build the game with npm run build first.'); }
      const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream' };
      res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': file.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache' });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).pipe(res);
    } catch (error) {
      if (!res.headersSent) json(res, error.status ?? 500, { error: error.status ? error.message : 'Something went wrong. Please try again.' });
      else res.end();
      if (!error.status) console.error(error.message);
    }
  };
  const server = createServer(handle);
  if (!production) {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({ root, server: {
      middlewareMode: true, hmr: { server },
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/references/**', '**/assets/source/**'] }
    }, appType: 'spa' });
  }
  return { server, handle, db, storage: store.kind, close: async () => { await vite?.close(); if (server.listening) await new Promise(r => server.close(r)); store.close(); } };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = await createApp();
  const port = Number(process.env.PORT || 5173);
  app.server.listen(port, '0.0.0.0', () => {
    console.log(`\n  FRAUD RUN / AI SPECTRE\n  Local: http://localhost:${port}`);
    for (const address of Object.values(networkInterfaces()).flat()) if (address?.family === 'IPv4' && !address.internal) console.log(`  Phone (same Wi-Fi): http://${address.address}:${port}`);
    console.log(`  Shared leaderboard: ${app.storage === 'supabase' ? 'Supabase' : 'SQLite / data/fraud-run.sqlite'}\n`);
  });
  app.server.on('error', error => { console.error(error.message); process.exit(1); });
}
