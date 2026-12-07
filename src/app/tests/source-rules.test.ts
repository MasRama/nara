import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * Source rules that used to live only in AGENTS.md. Each one is checked here so
 * a change that breaks it fails the suite instead of relying on the reader.
 */
const ROOT = resolve(__dirname, '../../..');
const SRC = join(ROOT, 'src');
const FEATURES = join(SRC, 'features');

function files(directory: string, include: (path: string) => boolean): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name.startsWith('.') ? [] : files(path, include);
    return include(path) ? [path] : [];
  });
}

const isTest = (path: string) => /\.test\.ts$/.test(path) || path.split('/').includes('tests');
const shown = (path: string) => relative(ROOT, path);
const features = () => readdirSync(FEATURES, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);

/** Tables each Feature's migrations create; a Feature is the only owner of its tables. */
function tableOwners(): Map<string, string> {
  const owners = new Map<string, string>();
  for (const feature of features()) {
    for (const file of files(join(FEATURES, feature, 'server/migrations'), (path) => path.endsWith('.sql'))) {
      for (const match of readFileSync(file, 'utf8').matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?["`]?(\w+)/gi)) {
        owners.set(match[1].toLowerCase(), feature);
      }
    }
  }
  return owners;
}

interface SqlCall {
  file: string;
  line: number;
  text: string;
  interpolations: string[];
}

/** SQL handed to better-sqlite3: the first argument of `.prepare(...)` or `.exec(...)` on a database. */
function sqlCalls(file: string): SqlCall[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const calls: SqlCall[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ['prepare', 'exec'].includes(node.expression.name.text) &&
      node.arguments.length === 1
    ) {
      const argument = node.arguments[0];
      const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      if (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) {
        calls.push({ file, line, text: argument.text, interpolations: [] });
      } else if (ts.isTemplateExpression(argument)) {
        calls.push({
          file,
          line,
          text: [argument.head.text, ...argument.templateSpans.map((span) => span.literal.text)].join(' '),
          interpolations: argument.templateSpans.map((span) => span.expression.getText(source)),
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  // RegExp.prototype.exec takes a string too; only SQL-looking text counts.
  return calls.filter((call) => /\b(SELECT|INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|PRAGMA|WITH)\b/i.test(call.text));
}

const applicationSources = () =>
  files(SRC, (path) => /\.(ts|vue)$/.test(path) && !path.startsWith(join(SRC, 'cli') + '/') && !isTest(path));

describe('source rules', () => {
  it('keeps code by Feature: no application-wide technical layer directories', () => {
    const layers = new Set(['controllers', 'services', 'repositories', 'models', 'validators', 'handlers']);
    const roots = [SRC, join(SRC, 'app'), join(SRC, 'shared')];
    const found = roots.flatMap((root) =>
      existsSync(root)
        ? readdirSync(root, { withFileTypes: true })
            .filter((entry) => entry.isDirectory() && layers.has(entry.name))
            .map((entry) => shown(join(root, entry.name)))
        : [],
    );
    expect(found, 'move this code into the Feature that owns it (src/features/<feature>/server/)').toEqual([]);
  });

  it('runs SQL only from Feature server code and the shared database engine', () => {
    const allowed = (path: string) =>
      /\/src\/features\/[^/]+\/server\//.test(path) || path.startsWith(join(SRC, 'shared/database') + '/');
    const outside = applicationSources()
      .filter((path) => path.endsWith('.ts') && !allowed(path))
      .flatMap((path) => sqlCalls(path).map((call) => `${shown(call.file)}:${call.line}`));
    expect(outside, 'SQL belongs in the owning Feature under server/').toEqual([]);
  });

  it("touches only the Feature's own tables from its server code", () => {
    const owners = tableOwners();
    const crossings: string[] = [];
    for (const feature of features()) {
      for (const file of files(join(FEATURES, feature, 'server'), (path) => path.endsWith('.ts') && !isTest(path))) {
        for (const call of sqlCalls(file)) {
          for (const match of call.text.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE|TABLE)\s+["`]?(\w+)/gi)) {
            const owner = owners.get(match[1].toLowerCase());
            if (owner && owner !== feature) crossings.push(`${shown(file)}:${call.line} uses ${owner}'s table ${match[1]}`);
          }
        }
      }
    }
    expect(crossings, "reach another Feature's rows through a typed host requirement, never SQL").toEqual([]);
  });

  it('interpolates only placeholders, column lists, and constants into Feature SQL; values are bound', () => {
    // A value goes through `?` or `@name`. Interpolation is only for SQL the
    // code builds itself: placeholder lists, chosen columns, fixed clauses.
    const structural = /^(?:[A-Z][A-Z0-9_]*|placeholders|clause|current|fields\.join\(', '\))$/;
    const interpolated = files(FEATURES, (path) => path.endsWith('.ts') && !isTest(path))
      .flatMap(sqlCalls)
      .flatMap((call) =>
        call.interpolations.filter((expression) => !structural.test(expression)).map((expression) => `${shown(call.file)}:${call.line} \${${expression}}`),
      );
    expect(interpolated, 'bind values with ? or @name; build placeholders/columns in a named variable').toEqual([]);
  });

  it('never branches on refusal message text in the browser; pages branch on code', () => {
    const browser = applicationSources().filter(
      (path) => path.endsWith('.vue') || /\/web\//.test(path) || path.startsWith(join(SRC, 'app/pages')) || path.startsWith(join(SRC, 'app/layouts')),
    );
    const branching = [
      /\.message\s*(?:===|!==|==|!=)/,
      /(?:===|!==|==|!=)\s*[\w.?]*\.message\b/,
      /\.message\??\.(?:includes|startsWith|endsWith|match|search|indexOf)\(/,
      /\.test\(\s*[\w.?]*\.message\s*\)/,
      /switch\s*\(\s*[\w.?]*\.message\s*\)/,
    ];
    const hits = browser.flatMap((path) =>
      readFileSync(path, 'utf8')
        .split('\n')
        .flatMap((line, index) => (branching.some((pattern) => pattern.test(line)) ? [`${shown(path)}:${index + 1}`] : [])),
    );
    expect(hits, 'show `message`, branch on `code`').toEqual([]);
  });
});
