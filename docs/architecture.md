# Architecture

Meu Terminal is an Electron app built with
[electron-vite](https://electron-vite.org/). The code is split by the process
it runs in.

```text
src/
├── main/       Electron main process: windows, settings, (later) shells and files
├── preload/    The bridge: exposes window.meuTerminal to the page
├── renderer/   The React app shown in the window
│   ├── index.html
│   └── src/
│       ├── components/   UI pieces, each with a CSS module
│       ├── i18n/         UI strings in English and Portuguese
│       ├── state/        Zustand stores
│       ├── styles/       Global CSS (reset, focus, reduced motion)
│       └── theme/        Turns design tokens into CSS variables
└── shared/     Pure TypeScript used by more than one process
    ├── ipc.ts        IPC channel names and the bridge's type
    ├── settings.ts   Settings shape, defaults and validation
    └── theme/        Design tokens and contrast helpers
e2e/            Playwright tests that launch the built app
```

## Processes and the bridge

- The **renderer** is a sandboxed web page: no Node.js, `contextIsolation` on,
  and a strict Content Security Policy.
- The **preload** script exposes one object, `window.meuTerminal`, typed by
  `MeuTerminalApi` in `src/shared/ipc.ts`. It never exposes `ipcRenderer`.
- The **main** process answers on the channels in `IpcChannel`. Every handler
  checks that the call came from the app's own page and validates its input
  with the parsers in `src/shared`.

Adding a capability means: a channel and a method in `src/shared/ipc.ts`, a
handler in `src/main`, the method in `src/preload/index.ts`, and a parser for
its input in `src/shared` with tests.

## Security

`src/main/security.ts` follows Electron's security checklist: new windows are
denied (web links open in the browser), navigation away from the app is
blocked, `<webview>` is refused, and permission requests are denied.

## Settings

Settings live in `settings.json` in Electron's `userData` folder. The main
process owns the file (`SettingsStore`): reads never throw, and writes go to a
temporary file that is renamed into place, so a crash can't corrupt it.

## Theme and design tokens

`src/shared/theme/tokens.ts` is the single source of truth for colors, type,
spacing, radii and motion. The renderer turns the tokens into CSS variables
(`--color-text-muted`, `--space-4`, ...) on `<html>`, and CSS only reads those
variables. The main process uses the same tokens to paint the window
background before the page loads, so there is no flash of the wrong theme.

The token tests enforce the accessibility rules: opaque colors only, no pure
black or white, and WCAG AA contrast for every text color on every surface.

## Testing

- **Unit tests** (Vitest) live next to the code as `*.test.ts(x)`. Main and
  shared code run in Node; renderer code runs in jsdom with Testing Library.
- **End-to-end tests** (Playwright) launch the built app with a temporary
  user data folder.
