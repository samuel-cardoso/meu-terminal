# Meu Terminal

**A terminal for macOS built around your projects.** Each project gets its own
terminals, its dev server, a file tree with git status, an editor for quick
fixes, and a view of the AI coding agents working in it, all in one window.

> **Status: early development.** The app opens a themed window; the real
> terminal arrives in the next phase. See the [roadmap](#roadmap).

The interface follows your system language (Portuguese or English).

## Design principles

- **Readable first.** JetBrains Mono at medium weight, generous line height and
  letter spacing, and strong contrast without pure black or pure white. Every
  color pair is checked against WCAG AA in the test suite.
- **Calm.** No transparency, no blur, a steady block cursor, and only short,
  subtle motion, which turns off when macOS _Reduce motion_ is on.
- **Secure by default.** The window's web page is sandboxed and talks to the
  rest of the app only through a small, typed bridge.

## Getting started

You need Node.js 24 (see `.nvmrc`) and macOS. Linux and Windows run the app
too, but they are not a target yet.

```sh
npm install
npm run dev
```

## Scripts

| Script             | What it does                                         |
| ------------------ | ---------------------------------------------------- |
| `npm run dev`      | Starts the app with hot reload                       |
| `npm run build`    | Builds the app into `out/`                           |
| `npm run preview`  | Runs the built app                                   |
| `npm test`         | Unit and component tests (Vitest)                    |
| `npm run test:e2e` | Launches the built app and tests it (Playwright)     |
| `npm run lint`     | ESLint                                               |
| `npm run format`   | Prettier                                             |
| `npm run check`    | Format check, lint, typecheck and unit tests, in one |

## Tech stack

Electron, electron-vite, React, TypeScript and Zustand. The terminal will use
xterm.js with node-pty, the same pieces VS Code uses, and the editor will use
Monaco. Read [docs/architecture.md](docs/architecture.md) for how the code is
organized.

## Roadmap

| Phase | What lands                                                           |
| ----- | -------------------------------------------------------------------- |
| 0     | Project base, design tokens, themed window ✅                        |
| 1     | A real terminal: xterm.js + node-pty, tabs, font size A−/A+          |
| 2     | Projects: add folders, groups, a project list with its own terminals |
| 3     | Dev server tab: start, stop, restart, port detection                 |
| 4     | File tree with git status                                            |
| 5     | Code tabs with autosave and diffs                                    |
| 6     | Agents view: see and answer the AI agents working in each project    |
| 7     | Command palette (⌘K) and saved sessions                              |
| 8     | Model usage in the status bar                                        |
| 9     | Polish, accessibility review and a signed `.dmg`                     |

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, and
please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE)
