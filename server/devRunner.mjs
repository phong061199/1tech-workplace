import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const extraArgs = process.argv.slice(2);

const dbProc = spawn(process.execPath, ['server/index.mjs'], {
  stdio: 'inherit',
});

const viteBin = isWin ? 'npx.cmd' : 'npx';
const viteProc = spawn(viteBin, ['vite', ...extraArgs], {
  stdio: 'inherit',
  shell: isWin,
});

function shutdown(code = 0) {
  try {
    dbProc.kill();
  } catch {
    // Ignore
  }
  try {
    viteProc.kill();
  } catch {
    // Ignore
  }
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
viteProc.on('exit', (code) => shutdown(code ?? 0));
