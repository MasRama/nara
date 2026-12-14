import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const projectRoot = process.cwd();

function walkFiles(directory: string, extension: (file: string) => boolean, found: string[] = []): string[] {
  for (const entry of readdirSync(directory)) {
    const absolute = path.join(directory, entry);
    if (statSync(absolute).isDirectory()) {
      if (entry === 'node_modules' || entry === 'build' || entry === '.git') continue;
      walkFiles(absolute, extension, found);
    } else if (extension(absolute)) {
      found.push(absolute);
    }
  }
  return found;
}

/**
 * The locked stack: removed v2 runtime elements must not creep back in, and no
 * second HTTP engine, frontend framework, ORM, DI container, RPC layer, or
 * translation layer joins Hono, Vue, raw SQL, and English template text.
 */
const BANNED = [
  // HTTP engines and frameworks beside Hono
  'ultimate-express',
  'uWebSockets.js',
  'express',
  'fastify',
  'koa',
  'compression',
  // Frontend frameworks and SSR beside Vue + Vite
  'svelte',
  '@sveltejs/kit',
  '@inertiajs/svelte',
  '@inertiajs/vue3',
  'nuxt',
  'next',
  'react',
  'react-dom',
  'preact',
  'solid-js',
  '@angular/core',
  // ORMs and query builders beside raw SQL
  'prisma',
  '@prisma/client',
  'typeorm',
  'sequelize',
  'drizzle-orm',
  'knex',
  'kysely',
  '@mikro-orm/core',
  'mongoose',
  // DI containers and RPC layers beside plain factories and Hono's hc
  'inversify',
  'tsyringe',
  'typedi',
  '@trpc/server',
  '@trpc/client',
  // Interface text is English, in the template
  'vue-i18n',
  'i18next',
  // Single-process infrastructure
  'redis',
];
const escaped = (name: string) => name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

describe('locked stack', () => {
  it('declares no dependency outside the locked stack', () => {
    const manifest = JSON.parse(readFileSync(path.join(projectRoot, 'package.json'), 'utf-8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const declared = [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.devDependencies ?? {})];
    for (const banned of BANNED) {
      expect(declared, banned).not.toContain(banned);
    }
    // Hono is the only supported HTTP layer.
    expect(declared).toContain('hono');
    expect(declared).toContain('@hono/node-server');
  });

  it('ships no Svelte sources', () => {
    const svelteFiles = walkFiles(projectRoot, (file) => file.endsWith('.svelte'));
    expect(svelteFiles).toEqual([]);
  });

  it('references no removed runtime imports in v3 sources', () => {
    const sources = walkFiles(
      projectRoot,
      (file) => /\.(ts|vue)$/.test(file) && /[\\/]src[\\/]|[\\/]resources[\\/]/.test(file),
    );
    // Import-shaped references only: tests may name the removed stack inside
    // absence assertions without depending on it.
    const bannedImport = new RegExp(
      `(?:from|import|require)\\s*\\(?\\s*['"](?:${[...BANNED.map(escaped), '@inertiajs/[^\'"]+'].join('|')})(?:/[^'"]*)?['"]`,
      'i',
    );
    const hits = sources.filter((file) => bannedImport.test(readFileSync(file, 'utf-8')));
    expect(hits).toEqual([]);
  });
});
