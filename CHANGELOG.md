# Changelog

## [3.5.2](https://github.com/MasRama/nara/compare/v3.5.1...v3.5.2) (2026-12-16)


### Bug Fixes

* **test:** keep git fixtures away from the repository running a hook ([#35](https://github.com/MasRama/nara/issues/35)) ([212b8d0](https://github.com/MasRama/nara/commit/212b8d0482b332c4cf3a194b155692d28f9e615b))

## [3.5.1](https://github.com/MasRama/nara/compare/v3.5.0...v3.5.1) (2026-12-16)


### Bug Fixes

* batch git ref materialization and share architecture discovery passes ([#31](https://github.com/MasRama/nara/issues/31)) ([4ee6520](https://github.com/MasRama/nara/commit/4ee6520e32f22edd9e3160b0733b7edaa070f23e))
* index role, email, and asset lookups and batch list queries ([#32](https://github.com/MasRama/nara/issues/32)) ([c815afc](https://github.com/MasRama/nara/commit/c815afcb163ed0262e63fba299ac307006fc236e))
* list accounts from a created_at index instead of sorting every row ([#29](https://github.com/MasRama/nara/issues/29)) ([0ff892b](https://github.com/MasRama/nara/commit/0ff892bc76717f80eb640f4f200fbb89ed475556))


### Performance Improvements

* build server and CLI in parallel with Vite/Rolldown and parallelize checks ([#33](https://github.com/MasRama/nara/issues/33)) ([623de49](https://github.com/MasRama/nara/commit/623de4970447d322d90ff54af70c5abb28b801e3))
* parallelize transition evidence, tune Vitest isolation, and remove test sleeps ([#34](https://github.com/MasRama/nara/issues/34)) ([622037a](https://github.com/MasRama/nara/commit/622037aa0eeccb2e17c019c9af530a47dfda04c5))

## [3.5.0](https://github.com/MasRama/nara/compare/v3.4.0...v3.5.0) (2026-11-13)


### Features

* back the database up on a schedule ([c7d6389](https://github.com/MasRama/nara/commit/c7d6389d4eb715a1758fd5a4278f4eefe8f2fa96))
* make a deployment behind a reverse proxy explicit ([6da73dc](https://github.com/MasRama/nara/commit/6da73dcce22e9d71b91d076ec9c4fb0c19ed72b0))


### Bug Fixes

* give each client 600 API requests per 15 minutes, not 100 ([cf89a38](https://github.com/MasRama/nara/commit/cf89a38f7756ddc6e148ce9079efa8b5f49f642a))
* keep the application menu inside a phone-wide screen ([51c242f](https://github.com/MasRama/nara/commit/51c242f6bc2ba814ba684ba924ed1283e416e2c3))
* keep the CLI working in an application that renames its package ([57066fc](https://github.com/MasRama/nara/commit/57066fcbd1c61f485692b24ab3dfa7115d3bf463))
* lock dependencies for macOS and Windows and take their security fixes ([d476f4f](https://github.com/MasRama/nara/commit/d476f4fea8b27927e0c4a68153b8135d73d53b3f))
* start the dev server on pino 10.4 ([703c06e](https://github.com/MasRama/nara/commit/703c06ea6ae4cc27d6522b906e81ddb50badfaca))

## 3.4.0 and earlier

Described on the [GitHub releases page](https://github.com/MasRama/nara/releases).
