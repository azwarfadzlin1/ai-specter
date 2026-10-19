import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:http';

test('packaged API starts without TypeScript sources or frontend dependencies', async () => {
  const dir=mkdtempSync(join(tmpdir(),'fiuu-package-'));
  let server, app;
  try {
    mkdirSync(join(dir,'server','generated'),{recursive:true});
    writeFileSync(join(dir,'package.json'),'{"type":"module"}');
    for(const name of ['index.mjs','score-store.mjs','vercel-handler.mjs','generated/rules.mjs','generated/player-name.mjs','generated/character-catalog.mjs']) {
      copyFileSync(new URL('../server/'+name,import.meta.url),join(dir,'server',name));
    }
    // No src/rules.ts or node_modules in this simulated deployment.
    const {createApp}=await import(pathToFileURL(join(dir,'server','index.mjs')).href);
    app=await createApp({production:true,supabaseUrl:'https://example.supabase.co',supabaseSecret:'sb_secret_fixture'});
    server=createServer(app.handle);
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const response=await fetch(`http://127.0.0.1:${server.address().port}/api/config`);
    assert.equal(response.status,200);
    assert.equal(typeof (await response.json()).aiEnabled,'boolean');
  } finally {
    if(server?.listening)await new Promise(r=>server.close(r));
    await app?.close();
    rmSync(dir,{recursive:true,force:true});
  }
});
