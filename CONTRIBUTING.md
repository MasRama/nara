# Contributing to Nara

Thanks for helping improve Nara.

Nara is an architecture-aware TypeScript application kit built around composable,
evolvable open code. Contributions should preserve that model: features own their
implementation, application composition stays explicit, and architecture rules
remain enforceable by tooling rather than convention alone.

## Before you start

For substantial changes, open an issue first. This is especially useful for:

- new CLI behavior or public commands;
- new official Features;
- changes to generated-project structure;
- architecture rules or dependency boundaries;
- breaking changes;
- behavior that changes how existing projects evolve.

Small documentation corrections and narrowly scoped fixes can go directly to a
pull request.

Security vulnerabilities must not be reported in public issues. Follow
[`SECURITY.md`](./SECURITY.md) instead.

## Local setup

Nara requires:

- Node.js 22 or newer;
- npm 10.9.8, the one Node.js 22 ships with.

`npm ci` works with that npm. Changing a dependency does not: npm 10.9.8 stops
with `Cannot read properties of null (reading 'edgesOut')` while resolving
this dependency tree. Run that one step with npm 11, for example
`npx npm@11 install <package>`, and check that the lockfile still lists the
native builds for every platform (`@rolldown/binding-darwin-arm64`,
`@img/sharp-win32-x64`); CI installs and builds on macOS and Windows to catch
a lockfile that lost them.

Install dependencies from the repository root:

```bash
npm ci
```

For application development, copy the example environment when needed:

```bash
cp .env.example .env
```

Run the development server with:

```bash
npm run dev
```

## Architecture expectations

`npm run check` enforces the architecture: `nara doctor` checks Feature
boundaries, browser/server separation, and cycles, and the test suite checks
route guards, refusal codes, SQL ownership, and the locked stack.
[`AGENTS.md`](./AGENTS.md) lists the judgment calls the checks cannot make.

The important defaults are:

- build by Feature, not by technical layer;
- keep application-wide composition under `src/app/`;
- do not import another Feature's internals;
- keep server-only code out of browser code;
- make server authorization authoritative;
- keep official Features inspectable and application-owned after installation;
- prefer explicit TypeScript and ordinary platform primitives over hidden runtime
  frameworks, DI containers, or generated RPC layers.

Official Features (Auth, Health, Users, Activity) have one copy: their
`src/features/<name>/`, marked official by its `.nara/` folder and shipped from
there by `npm run stage:package`. Change them in place, then run
`npm run nara -- evolve <name>` to record the change as the committed lineage
base (`.nara/lineage/`) that applications started from this repository evolve
from. Tests that need the whole reference app (personas, the composed server,
other Features) go in the Feature's `tests/app/`, which is not shipped.
`tests/v3/official-features.test.ts` fails when the evolve step was skipped.

If a change intentionally alters one of these rules, explain why in the issue and
pull request instead of working around the architecture checks.

## Branches and commits

Create a focused branch from the latest `main`. Examples:

```text
feat/official-auth
fix/database-backup-timeout
docs/contribution-workflow
chore/release-prep
```

Keep commits understandable and scoped, and start each message with a
[Conventional Commits](https://www.conventionalcommits.org/) prefix: `feat:`,
`fix:`, `docs:`, `refactor:`, `test:`, or `chore:`. The prefix decides the
next version and what the changelog says: `feat:` and `fix:` commits are
listed in `CHANGELOG.md` word for word, so write the subject for someone who
uses Nara. Mark a breaking change with `!` (`feat!:`) or a
`BREAKING CHANGE:` footer.

Do not mix unrelated cleanup into a feature or bug-fix pull request.

## Validation

Run the fast pull-request gate while iterating:

```bash
npm run check:fast
```

This covers TypeScript, Vue typechecking, the broad fast Vitest suite, and
architecture validation. The fast gate also produces the production build, so
the server TypeScript compilation is not repeated separately in pull-request CI.
CI uses this path for pull requests so small changes receive feedback quickly.

The canonical local gate is:

```bash
npm run check
```

It runs the fast and integration Vitest projects on a third of your CPU cores,
so it does not pin the machine. The process-heavy suites (database lifecycle,
bootstrap-admin, executable transition) spawn real processes and builds, so they
run on their own:

```bash
npm run test:heavy
```

Run them when changing those areas or before release work. `main` CI and
`npm run validate:release` always run them. Pass `--maxWorkers=<n>` to Vitest
to choose a different worker count.

Integration-heavy tests that exercise real Git repositories, Vite topology,
frontend build smoke, transition history, and the extended browser workflow are
grouped separately:

```bash
npm run test:integration
```

When running focused commands instead of `npm run check:fast`, also run a
production build when the change can affect runtime code, frontend assets,
package composition, or build configuration:

```bash
npm run build
```

Changes to packaging, generated projects, official Features, production serving,
or release mechanics may require the more focused integration commands listed in
`package.json`. Release work should pass:

```bash
npm run validate:release
```

Machine-sensitive performance sanity checks are intentionally separate:

```bash
npm run perf:sanity
```

## Tests

Add or update tests when behavior changes.

Prefer tests at the boundary that owns the behavior:

- Feature behavior belongs with that Feature;
- architecture rules belong in architecture/CLI tests;
- generated-project and packaging behavior belongs in integration tests;
- browser-facing Vue behavior should use the existing Vue/Vitest test setup.

Avoid weakening an existing assertion only to make a change pass. If an expected
contract is changing, update the contract and explain the reason.

## Pull requests

A pull request should:

- solve one coherent problem;
- link its issue when one exists (for example, `Closes #123`);
- explain user-visible and architecture-visible effects;
- include the validation that was run;
- update documentation for public behavior changes;
- avoid drive-by dependency or formatting churn.

Maintainers may merge their own pull requests. CI is still expected to be green
before merge; self-maintained does not mean bypassing the repository gates.

## Releases

Releases are prepared by [release-please](https://github.com/googleapis/release-please).
Every push to `main` updates a release pull request that bumps the version in
`package.json`, `package-lock.json` and `packages/nara/package.json`, and
writes the new section of `CHANGELOG.md` from the commits since the last
release. Merging that pull request tags the release, publishes it on GitHub,
and runs `npm run validate:release` against the tag. Do not edit the version
or the changelog by hand.

## Reviews and compatibility

Review focuses on correctness, architecture boundaries, maintainability, and the
experience of generated Nara applications.

Backward compatibility matters most for:

- CLI command semantics;
- generated-project contracts;
- official Feature composition;
- lineage/evolution behavior;
- machine-readable JSON output.

If a breaking change is necessary, call it out clearly so it can be versioned
and documented deliberately.

## License

By contributing, you agree that your contribution is licensed under the
repository's [MIT License](./LICENSE).
