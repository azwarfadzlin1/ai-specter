import ts from 'typescript';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Vercel renames traced .ts files without rewriting imports in .mjs.
// Use explicit ESM files for both local Node and deployed functions.
const output = new URL('../server/generated/', import.meta.url);
mkdirSync(output, { recursive: true });
for (const name of ['rules', 'player-name', 'character-catalog']) {
  const source = new URL(`../src/${name}.ts`, import.meta.url);
  const result = ts.transpileModule(readFileSync(source, 'utf8'), {
    fileName: fileURLToPath(source),
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
  });
  const target = new URL(`${name}.mjs`, output);
  const content = '// Generated from src/' + name + '.ts by npm scripts. Do not edit.\n' + result.outputText;
  if (!existsSync(target) || readFileSync(target, 'utf8') !== content) writeFileSync(target, content);
}
