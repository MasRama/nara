import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cliRoot = path.join(projectRoot, 'src', 'cli');

const sharedAliases = [
  { find: /^@app\/(.+)$/, replacement: path.join(projectRoot, 'src', 'app', '$1') },
  { find: /^@features\/(.+)$/, replacement: path.join(projectRoot, 'src', 'features', '$1') },
  { find: /^@shared\/(.+)$/, replacement: path.join(projectRoot, 'src', 'shared', '$1') },
  { find: /^@\/(.+)$/, replacement: path.join(projectRoot, 'src', '$1') },
];

function isExternalSpecifier(id) {
  if (id.endsWith('.vue')) return true;
  if (id.startsWith('.') || path.isAbsolute(id)) return false;
  if (/^@(?:app|features|shared)?\//.test(id)) return false;
  return true;
}

function collectEntries(rootDirectory, options = {}) {
  const entries = [...(options.initial ?? [])];
  const skipDirs = new Set(options.skipDirs ?? []);

  function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name)) continue;
        walk(fullPath);
        continue;
      }
      if (!entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts') || entry.name.endsWith('.d.ts')) continue;
      if (options.skipFile?.(fullPath, entry.name)) continue;
      entries.push(fullPath);
    }
  }

  walk(rootDirectory);
  return entries.sort();
}

async function buildServer() {
  const entries = collectEntries(path.join(projectRoot, 'src'), {
    initial: [path.join(projectRoot, 'server.ts')],
    skipDirs: ['cli', 'tests', '.nara', 'web'],
    skipFile: (fullPath, name) =>
      name.endsWith('.web.ts') || fullPath === path.join(projectRoot, 'src', 'app', 'router.ts'),
  });

  await build({
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    resolve: { alias: sharedAliases },
    build: {
      outDir: path.join(projectRoot, 'build'),
      emptyOutDir: false,
      ssr: true,
      sourcemap: true,
      target: 'es2022',
      rollupOptions: {
        input: entries,
        external: isExternalSpecifier,
        output: {
          format: 'cjs',
          preserveModules: true,
          preserveModulesRoot: projectRoot,
          entryFileNames: '[name].js',
          virtualDirname: 'src/_runtime',
          exports: 'named',
        },
      },
    },
  });
}

async function buildCli() {
  const entries = collectEntries(cliRoot, { skipDirs: ['tests'] });

  await build({
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    resolve: { alias: sharedAliases },
    build: {
      outDir: path.join(projectRoot, 'build', 'src', 'cli'),
      emptyOutDir: false,
      ssr: true,
      sourcemap: true,
      target: 'es2022',
      rollupOptions: {
        input: entries,
        external: isExternalSpecifier,
        output: {
          format: 'cjs',
          preserveModules: true,
          preserveModulesRoot: cliRoot,
          entryFileNames: '[name].js',
          virtualDirname: '_runtime',
          exports: 'named',
        },
      },
    },
  });

  // Preserve the CLI executable shebang so packaged `nara` binaries run directly.
  const cliEntry = path.join(projectRoot, 'build', 'src', 'cli', 'index.js');
  if (existsSync(cliEntry)) {
    const content = readFileSync(cliEntry, 'utf8');
    if (!content.startsWith('#!')) {
      writeFileSync(cliEntry, `#!/usr/bin/env node\n${content}`);
    }
  }
}

function copyDatabaseAssets() {
  const sourceRoot = path.join(projectRoot, 'src', 'features');
  const buildRoot = path.join(projectRoot, 'build', 'src', 'features');
  if (!existsSync(sourceRoot)) return;

  for (const feature of readdirSync(sourceRoot, { withFileTypes: true })) {
    if (!feature.isDirectory()) continue;
    const source = path.join(sourceRoot, feature.name, 'server', 'migrations');
    if (!existsSync(source)) continue;
    const destination = path.join(buildRoot, feature.name, 'server', 'migrations');
    mkdirSync(path.dirname(destination), { recursive: true });
    cpSync(source, destination, { recursive: true });
  }
}

await Promise.all([
  build({
    configFile: path.join(projectRoot, 'vite.config.mjs'),
    mode: 'production',
  }),
  buildServer(),
  buildCli(),
]);

copyDatabaseAssets();
