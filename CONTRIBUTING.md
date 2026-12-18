# Contributing to Meu Terminal

Thanks for helping. This guide covers how to set up the project and what a
pull request needs.

## Setup

1. Install Node.js 24 (`nvm use` reads `.nvmrc`).
2. `npm install`. This also installs the git hooks.
3. `npm run dev` to start the app with hot reload.

## Before you open a pull request

- `npm run check` passes (format, lint, typecheck, unit tests).
- If you changed what the app does, `npm run build && npm run test:e2e` passes.
- New UI works in both themes, at every font size, and with _Reduce motion_ on.
  A new screen or dialog gets a step in `e2e/a11y.spec.ts`, which checks it
  with axe-core.
- New colors go in `src/shared/theme/tokens.ts`; the token tests check
  contrast, so don't silence them, pick a color that passes.

## Commit messages

We use [Conventional Commits](https://www.conventionalcommits.org/), in
English. A git hook checks each message, and CI checks them again.

```text
feat(terminal): add a tab per shell process
fix(settings): keep the theme when the file is unreadable
docs: explain how to run the end-to-end tests
```

Common types: `feat`, `fix`, `docs`, `refactor`, `test`, `build`, `ci`,
`chore`, `perf`, `style`.

The messages also make the releases: `feat` and `fix` commits go into
`CHANGELOG.md` and decide the next version number. See
[docs/packaging.md](docs/packaging.md#releases).

## Code layout

See [docs/architecture.md](docs/architecture.md). In short:

- `src/main`: Electron main process (windows, files, processes).
- `src/preload`: the bridge that exposes a small typed API to the page.
- `src/renderer`: the React app.
- `src/shared`: types and pure code used by more than one of the above.

## Reporting bugs and security issues

Open an issue for bugs. For security problems, follow [SECURITY.md](SECURITY.md)
instead of opening a public issue.
