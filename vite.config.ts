import { defineConfig } from 'vite';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const publicRoot = fileURLToPath(new URL('./public', import.meta.url));
export default defineConfig({
  build: { copyPublicDir: false, rollupOptions:{input:{game:resolve('index.html'),leaderboard:resolve('leaderboard.html'),live:resolve('live.html')}} },
  plugins: [{
    name: 'runtime-assets-only',
    generateBundle() {
      const visit = (directory: string) => {
        for (const item of readdirSync(directory, { withFileTypes: true })) {
          const path = resolve(directory, item.name);
          if (item.isDirectory()) visit(path);
          else if (!/\.(fbx|md)$/i.test(item.name)) {
            this.emitFile({ type: 'asset', fileName: relative(publicRoot, path).replaceAll('\\', '/'), source: readFileSync(path) });
          }
        }
      };
      visit(publicRoot);
    }
  }]
});
