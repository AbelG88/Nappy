// Corre las pruebas de tests/*.test.ts sin dependencias extra: esbuild (viene con Vite) las empaqueta y node:test las ejecuta.
import { build } from 'esbuild';
import { readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const testsDir = join(root, 'tests');
const files = readdirSync(testsDir).filter(f => /\.test\.tsx?$/.test(f));
const out = mkdtempSync(join(tmpdir(), 'nappy-tests-'));
try {
  await build({
    entryPoints: files.map(f => join(testsDir, f)),
    outdir: out,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outExtension: { '.js': '.cjs' },
    loader: { '.md': 'text' },
    jsx: 'automatic',
    logLevel: 'warning',
  });
  const built = files.map(f => join(out, f.replace(/\.tsx?$/, '.cjs')));
  const r = spawnSync(process.execPath, ['--test', ...built], { stdio: 'inherit' });
  process.exitCode = r.status ?? 1;
} finally {
  rmSync(out, { recursive: true, force: true });
}
