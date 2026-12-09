import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const rootDir = process.cwd();
const testsDir = path.join(rootDir, 'tests');
const outDir = path.join(testsDir, '.compiled');

if (!fs.existsSync(testsDir)) {
  console.error('Không tìm thấy thư mục tests/.');
  process.exit(1);
}

const testFiles = fs
  .readdirSync(testsDir)
  .filter((name) => name.endsWith('.test.ts') || name.endsWith('.test.mts') || name.endsWith('.test.mjs'))
  .map((name) => path.join(testsDir, name));

if (testFiles.length === 0) {
  console.log('Chưa có file test nào trong tests/.');
  process.exit(0);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

try {
  await build({
    entryPoints: testFiles,
    outdir: outDir,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node24',
    outExtension: { '.js': '.mjs' },
    sourcemap: 'inline',
  });

  const compiledFiles = fs
    .readdirSync(outDir)
    .filter((f) => f.endsWith('.mjs'))
    .map((f) => path.join(outDir, f));

  const res = spawnSync(process.execPath, ['--test', ...compiledFiles], {
    stdio: 'inherit',
  });

  fs.rmSync(outDir, { recursive: true, force: true });
  process.exit(res.status ?? 1);
} catch (err) {
  fs.rmSync(outDir, { recursive: true, force: true });
  console.error('Lỗi chạy test:', err);
  process.exit(1);
}
