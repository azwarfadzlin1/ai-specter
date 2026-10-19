import {CHARACTERS} from './generated/character-catalog.mjs';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { playerNameKey } from './generated/player-name.mjs';

export function createScoreStore({ dataDir, url, secret, fetcher = fetch }) {
  if (Boolean(url) !== Boolean(secret)) throw new Error('Set both SUPABASE_URL and SUPABASE_SECRET_KEY, or leave both empty for local scores.');
  if (url && secret) {
    const base = new URL(url);
    if (base.protocol !== 'https:') throw new Error('SUPABASE_URL must use HTTPS.');
    async function request(path, input) {
      const response = await fetcher(new URL(`/rest/v1/${path}`, base), {
        method: input === undefined ? 'GET' : 'POST',
        headers: { apikey: secret, ...(secret.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${secret}` }), 'Content-Type': 'application/json' },
        body: input === undefined ? undefined : JSON.stringify(input), signal: AbortSignal.timeout(9000)
      });
      if (!response.ok) {
        // Do not include provider responses or credentials in browser errors.
        throw Object.assign(new Error('Could not reach the shared scoreboard. Check Supabase setup and try again.'), { status: 503 });
      }
      return response.status === 204 ? null : response.json();
    }
    return {
      kind: 'supabase', db: null,
      board: () => request('rpc/fraud_leaderboard', {}),
      best: player => request('rpc/fraud_personal_best', { p_player: player }),
      async start(token, player, name) {
        await request('rpc/fraud_start_run', { p_token: token, p_player: player, p_name: name });
      },
      async session(token) { return (await request(`fraud_sessions?token=eq.${encodeURIComponent(token)}&select=*`))[0]; },
      async result(token) { return (await request(`fraud_runs?id=eq.${encodeURIComponent(token)}&select=score`))[0]; },
      save: (token, score, distance, coins, duration) => request('rpc/fraud_finish_run', {
        p_token: token, p_score: score, p_distance: distance, p_coins: coins, p_duration: duration
      }),
      async shop(player,action='profile',character=null){
        const result=await request('rpc/fraud_store',{p_player:player,p_action:action,p_character:character});
        if(result.error)throw Object.assign(new Error(result.error),{status:400});
        return result;
      },
      close() {}
    };
  }

  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(resolve(dataDir, 'fraud-run.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, player TEXT NOT NULL, name TEXT NOT NULL,
      score INTEGER NOT NULL, distance INTEGER NOT NULL, coins INTEGER NOT NULL, duration REAL NOT NULL, created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS runs_score ON runs(score DESC);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, player TEXT NOT NULL, name TEXT NOT NULL, started INTEGER NOT NULL, consumed INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS avatar_quota (ip TEXT PRIMARY KEY, day TEXT NOT NULL, count INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS profiles (player TEXT PRIMARY KEY, equipped TEXT NOT NULL DEFAULT 'leonard');
    CREATE TABLE IF NOT EXISTS purchases (player TEXT NOT NULL, character TEXT NOT NULL, price INTEGER NOT NULL, PRIMARY KEY(player,character));
    CREATE TABLE IF NOT EXISTS score_migrations (id TEXT PRIMARY KEY);`);
  // Keep existing runs, but group them by name rather than a browser UUID.
  if (!db.prepare('SELECT id FROM score_migrations WHERE id=?').get('name-identity-v1')) {
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const table of ['runs', 'sessions']) {
        for (const row of db.prepare(`SELECT rowid, name FROM ${table}`).all()) {
          db.prepare(`UPDATE ${table} SET player=? WHERE rowid=?`).run(playerNameKey(row.name), row.rowid);
        }
      }
      db.prepare('INSERT INTO score_migrations VALUES(?)').run('name-identity-v1');
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); db.close(); throw error; }
  }
  return {
    kind: 'sqlite', db,
    board() {
      return { entries: db.prepare(`SELECT name, score, distance, coins, created FROM (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY player ORDER BY score DESC, created ASC, id ASC) AS best FROM runs
      ) WHERE best=1 ORDER BY score DESC, created ASC, name ASC LIMIT 30`).all(),
      players: db.prepare('SELECT COUNT(DISTINCT player) AS count FROM runs').get().count };
    },
    best(player) {
      const best = db.prepare('SELECT COALESCE(MAX(score),0) AS score FROM runs WHERE player=?').get(player).score;
      const rank = db.prepare('SELECT COUNT(*)+1 AS rank FROM (SELECT MAX(score) AS best FROM runs GROUP BY player) WHERE best > ?').get(best).rank;
      return { best, rank };
    },
    start(token, player, name) {
      db.prepare('DELETE FROM sessions WHERE started < ?').run(Date.now() - 86400000);
      db.prepare('INSERT INTO sessions(token, player, name, started) VALUES(?,?,?,?)').run(token, player, name, Date.now());
    },
    session: token => db.prepare('SELECT * FROM sessions WHERE token=?').get(token),
    result: token => db.prepare('SELECT score FROM runs WHERE id=?').get(token),
    save(token, score, distance, coins, duration) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const session = db.prepare('SELECT * FROM sessions WHERE token=?').get(token);
        if (!session.consumed) {
          db.prepare('UPDATE sessions SET consumed=1 WHERE token=?').run(token);
          db.prepare('INSERT INTO runs VALUES(?,?,?,?,?,?,?,?)').run(token, session.player, session.name, score, distance, coins, duration, Date.now());
        }
        const saved = db.prepare('SELECT score FROM runs WHERE id=?').get(token);
        db.exec('COMMIT');
        return saved;
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
    shop(player,action='profile',character=null){
      db.exec('BEGIN IMMEDIATE');
      try{
        db.prepare('INSERT OR IGNORE INTO profiles(player) VALUES(?)').run(player);
        const earned=db.prepare('SELECT COALESCE(SUM(coins),0) AS coins FROM runs WHERE player=?').get(player).coins;
        let spent=db.prepare('SELECT COALESCE(SUM(price),0) AS coins FROM purchases WHERE player=?').get(player).coins;
        const owned=['leonard',...db.prepare('SELECT character FROM purchases WHERE player=? ORDER BY rowid').all(player).map(p=>p.character)];
        if(action!=='profile'){
          const item=CHARACTERS.find(c=>c.id===character);
          if(!item)throw Object.assign(new Error('Unknown character.'),{status:400});
          if(!owned.includes(character)){
            if(action!=='buy')throw Object.assign(new Error('Unlock this character first.'),{status:400});
            if(earned-spent<item.price)throw Object.assign(new Error('Not enough coins yet. Keep running!'),{status:400});
            db.prepare('INSERT INTO purchases VALUES(?,?,?)').run(player,character,item.price);spent+=item.price;owned.push(character);
          }
          db.prepare('UPDATE profiles SET equipped=? WHERE player=?').run(character,player);
        }
        const equipped=db.prepare('SELECT equipped FROM profiles WHERE player=?').get(player).equipped;
        db.exec('COMMIT');return {balance:Math.max(0,earned-spent),earned,owned,equipped};
      }catch(error){db.exec('ROLLBACK');throw error;}
    },
    close() { db.close(); }
  };
}
