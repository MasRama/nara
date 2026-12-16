import { spawn } from 'node:child_process';

const scripts = process.argv.slice(2);
if (scripts.length === 0) {
  process.stderr.write('Usage: node scripts/run-parallel.mjs <script> [...scripts]\n');
  process.exit(1);
}

function runNpmScript(script) {
  return new Promise((resolve) => {
    const npmExecPath = process.env.npm_execpath;
    const isJsNpm = Boolean(npmExecPath && /\.[cm]?js$/i.test(npmExecPath));
    const command = isJsNpm
      ? process.execPath
      : process.platform === 'win32'
        ? 'npm.cmd'
        : 'npm';
    const args = isJsNpm ? [npmExecPath, 'run', script] : ['run', script];

    const child = spawn(command, args, {
      cwd: process.cwd(),
      env: process.env,
      shell: !isJsNpm && process.platform === 'win32',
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
      resolve({ script, code: 1, stdout, stderr: `${stderr}\n${error.message}`.trim() });
    });
    child.on('close', (code) => {
      resolve({ script, code: code ?? 1, stdout, stderr });
    });
  });
}

const results = await Promise.all(scripts.map(runNpmScript));

let failed = false;
for (const result of results) {
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.code !== 0) {
    failed = true;
    process.stderr.write(`\n[run-parallel] "${result.script}" failed with exit code ${result.code}\n`);
  }
}

if (failed) process.exit(1);
