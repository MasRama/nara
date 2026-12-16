import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vitestEntry = path.join(projectRoot, 'node_modules', 'vitest', 'vitest.mjs');

const rawArgs = process.argv.slice(2);
const fastOnly = rawArgs[0] === '--fast';
const extraArgs = fastOnly ? rawArgs.slice(1) : rawArgs;

function spawnVitest(args, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [vitestEntry, 'run', ...args], {
      cwd: projectRoot,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => {
      resolve({ code: 1, stdout, stderr: `${stderr}\n${error.message}`.trim() });
    });
    child.on('close', (code) => {
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

const env = fastOnly ? { ...process.env, NARA_TEST_FAST: '1' } : process.env;

// Targeted CLI invocations (e.g. `npm test -- accounts.test.ts`) go straight to one Vitest run.
if (extraArgs.length > 0) {
  const child = spawn(process.execPath, [vitestEntry, 'run', '--project', '!heavy', ...extraArgs], {
    cwd: projectRoot,
    env,
    stdio: 'inherit',
  });
  child.on('close', (code) => process.exit(code ?? 1));
} else {
  // Run Node and JSDOM suites concurrently with bounded, CPU-friendly worker budgets:
  // browser uses at most 2 JSDOM workers instead of booting JSDOM across every worker.
  const cores = os.availableParallelism();
  const browserWorkers = cores >= 8 ? 2 : 1;
  const nodeWorkers = process.env.CI
    ? Math.max(2, cores - browserWorkers)
    : Math.max(2, Math.min(6, Math.floor(cores * 0.5)));

  const [nodeResult, browserResult] = await Promise.all([
    spawnVitest(['--project', 'node', `--maxWorkers=${nodeWorkers}`], env),
    spawnVitest(['--project', 'browser', `--maxWorkers=${browserWorkers}`], env),
  ]);

  for (const result of [nodeResult, browserResult]) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
  }

  if (nodeResult.code !== 0 || browserResult.code !== 0) {
    process.exit(1);
  }
}
