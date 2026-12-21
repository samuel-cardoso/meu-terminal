<div align="center">

<img src="docs/assets/logo.svg" width="88" height="88" alt="" />

# Meu Terminal

**A calm, readable terminal for macOS, built around your projects.**

[![CI](https://github.com/samuel-cardoso/meu-terminal/actions/workflows/ci.yml/badge.svg)](https://github.com/samuel-cardoso/meu-terminal/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-8FB8FF)](LICENSE)
![Platform: macOS](https://img.shields.io/badge/platform-macOS-ECEFF4?logo=apple&logoColor=ECEFF4&labelColor=161A21)
![Status: early development](https://img.shields.io/badge/status-early%20development-FFB15C?labelColor=161A21)
[![Latest release](https://img.shields.io/github/v/release/samuel-cardoso/meu-terminal?label=release&color=FFB15C&labelColor=161A21)](https://github.com/samuel-cardoso/meu-terminal/releases/latest)
<br />
![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![xterm.js](https://img.shields.io/badge/xterm.js-6-1B2028)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-FE5196?logo=conventionalcommits&logoColor=white)](https://www.conventionalcommits.org/)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-7BD88F)](CONTRIBUTING.md)

<br />

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/screenshot-light.png" />
  <img src="docs/assets/screenshot-dark.png" width="880" alt="Meu Terminal on macOS: terminal and code tabs, git status and passing tests in a fictional project, with the view icons at the top" />
</picture>

<sub>The screenshot follows your GitHub theme. The project in it is made up.</sub>

</div>

## Why

Most terminals are tuned for density. Meu Terminal is tuned for **reading
comfortably for hours**: a medium-weight font, roomy lines, strong contrast
that never goes to pure black or white, no transparency or blur, and a thick
cursor you can always find. Over the next phases it grows into a home for your
projects: each one with its own terminals, dev server, file tree, quick-fix
editor and a view of the AI coding agents working in it.

## Features

**Today**

- 🖥️ **A real terminal.** Your own shell (zsh by default on macOS) as a login
  shell, with true color, Unicode and clickable links (⌘-click).
- 💡 **Suggestions from your history.** In zsh, the rest of a command you've
  run before shows in grey as you type; <kbd>→</kbd> takes it. Turn it off in
  Settings. If you already use zsh-autosuggestions, yours stays in charge.
- ✏️ **Edit a long command like text.** Click in the line to put the cursor
  there, select part of it with the mouse and press <kbd>⌫</kbd> or type over
  it. It works at the shell prompt and in Claude Code's prompt, also in the
  middle of a long text pasted there that runs over several lines. In zsh,
  <kbd>⇧</kbd> with the arrows selects too, and on a Mac <kbd>⌘</kbd>
  <kbd>←</kbd> / <kbd>→</kbd>, <kbd>⌥</kbd> <kbd>←</kbd> / <kbd>→</kbd>,
  <kbd>⌘</kbd> <kbd>⌫</kbd> and <kbd>⌥</kbd> <kbd>⌫</kbd> do what they do in
  other apps. <kbd>⇧</kbd> <kbd>↩</kbd> starts a new line instead of sending.
- 🖼️ **See a pasted picture.** Paste a screenshot into Claude Code and rest
  the pointer on its **[Image #1]** tag to see the picture again. It stays in
  memory only and goes away with the tab.
- 📁 **Projects.** Add a folder, give it a name and a color, and file it in a
  group. Each project keeps its own tabs, and its terminals start in its
  folder. Drag the list's edge to make it wider. The home folder can leave the
  list too, and comes back when you open it from <kbd>⌘</kbd> <kbd>K</kbd>.
- ▶️ **A dev server per project.** The command comes from `package.json`
  (npm, pnpm, yarn or bun, by lockfile). Start, stop and restart it with a
  click or <kbd>⌘</kbd> <kbd>R</kbd>; stopping ends every process it started,
  so the port is free again. The address it prints shows up with an **Open**
  button, a green dot marks running servers in the list, and the **Server,
  Terminal and Split** icons in the middle of the top bar show either one or
  both. In Split, drag the line between them to share the height your way.
- 🌳 **Files and git.** The project's files on the right, as git sees them
  (ignored files stay out), with guide lines and an icon per file type. Changed
  files get git's letter (**M**, **A**, **D**) and their **+added −removed**
  lines, folders count the changes inside, and the list updates on its own as
  files change, whoever changes them. Search by name, drag the panel's edge to
  read long names, and hide it with <kbd>⌘</kbd> <kbd>E</kbd>. The branch
  shows in the status bar. In the home folder the panel follows the terminal:
  `cd` into a folder and its files show up, the whole repository when it's
  in git. **Open as project** at the top then opens that folder's project,
  adding it to the list if it's new, and takes the terminal along.
- 📝 **Code tabs.** Click a file to open it in a tab with
  [Monaco](https://microsoft.github.io/monaco-editor/), VS Code's editor, in
  the app's own colors. Long lines wrap at the edge of the tab, as in an IDE.
  Edits save on their own half a second after you stop typing. What differs
  from the **last commit** is marked right in the code as you type, or shown
  side by side (<kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>D</kbd>). Markdown files open as
  a formatted preview, one click from their text. If another program (git,
  an agent) changes the file, the tab follows; if you were typing, it asks
  which version to keep. Unsaved text is written before the app quits.
- 🤖 **Agents view.** See the AI coding agents (Claude Code and Codex) running
  in your tabs: what each is doing, which files it changed and when it last
  moved, as a table or a 10-minute timeline. An agent that asks for a yes turns
  orange, with a count on the **Agents** icon and in the project list, and
  you answer it right there (<kbd>s</kbd> yes, <kbd>n</kbd> no). Its files open
  with their diff and a **by Claude Code** label, and **← Agents** takes you
  back. Click a group's **Team** to see every agent across its projects. Drag
  the line above an agent's details to give its steps more room.
- 🔎 **One palette for everything.** <kbd>⌘</kbd> <kbd>K</kbd> finds a
  project, a file of the project on screen or any command, each with its
  shortcut beside it. Start with `>` to see only commands.
- 💾 **Opens as you left it.** The app saves each project's tabs, view and
  open folders, the panels and the project on screen by itself as they change,
  and opens just like that next time, each shell in the folder it was in.
  Nothing to save by hand. Dev servers wait for you to start them.
- 📊 **Plan limits in the status bar.** The model in use and how much of the
  5-hour session and the week Claude Code and Codex have used, green, orange
  or red as you get close. Click it to see when each limit resets. Codex works
  on its own; Claude Code needs a one-time setup in that panel, which you can
  undo there. The chip shows the logo of the agent in use (Claude and Codex
  are trademarks of Anthropic and OpenAI).
- 🍎 **At home on the Mac.** The **m\_** icon in the Dock, and File, Edit,
  View and Window menus in your system language.
- 🗂️ **Tabs** that keep their output when hidden and close when you type
  `exit`. Full keyboard support, following the WAI-ARIA tabs pattern.
- ⚙️ **Settings** (<kbd>⌘</kbd> <kbd>,</kbd>) for the theme, the font, the text
  size, the space between lines and the cursor (a thin bar by default, or a
  block or underline), and history suggestions on or off, with a preview as
  you choose.
- 🔠 **Text size** from 13 to 22 px with <kbd>⌘</kbd> <kbd>=</kbd> /
  <kbd>⌘</kbd> <kbd>−</kbd>, remembered between launches.
- 🌗 **Dark and light themes**, switched with <kbd>⌘</kbd> <kbd>⇧</kbd>
  <kbd>L</kbd> and remembered, or following the Mac's own setting.
- 🌍 **Portuguese or English**, following your system language.
- 🔒 **Secure by default.** A sandboxed page that reaches the rest of the app
  only through a small, typed, validated bridge.

<div align="center">
<img src="docs/assets/screenshot-server.png" width="880" alt="Split view: a fictional project's dev server running on top, with its address and Stop, Restart and Open buttons, and its terminal below" />
<br /><br />
<img src="docs/assets/screenshot-code.png" width="880" alt="A code tab showing a fictional file side by side with the last commit, added and removed lines marked" />
<br /><br />
<img src="docs/assets/screenshot-agents.png" width="880" alt="The Agents view of a fictional project: Claude Code waits for a yes to run a lint fix, with Yes and Not now buttons, and Codex runs tests" />
<br /><br />
<img src="docs/assets/screenshot-palette.png" width="880" alt="The ⌘K palette over a fictional project: projects with their folder or group, then commands with their shortcuts" />
<br /><br />
<img src="docs/assets/screenshot-limits.png" width="880" alt="The plan limits panel over a fictional project: Claude Code and Codex, each with its 5-hour session and week, how much is used and when each resets" />
</div>

**Install it** — download the `.dmg` for
[Apple silicon](https://github.com/samuel-cardoso/meu-terminal/releases/latest/download/Meu-Terminal-arm64.dmg)
or [Intel](https://github.com/samuel-cardoso/meu-terminal/releases/latest/download/Meu-Terminal-x64.dmg)
from the [latest release](https://github.com/samuel-cardoso/meu-terminal/releases/latest),
or see the [landing page](https://samuel-cardoso.github.io/meu-terminal/).
The app isn't signed yet, so the first launch needs **Open Anyway** in System
Settings › Privacy & Security; [docs/packaging.md](docs/packaging.md) explains.
After that it updates itself: when a new version is out, a button at the bottom
of the window downloads it, and it goes in place when you restart. The app
looks for a new version when it opens and every few hours; **Meu Terminal ›
Check for Updates…** looks right away.

Or install it from Terminal in one go. This picks the build for your Mac,
copies the app to **Applications** and opens it, with no **Open Anyway** step:

```sh
arch=$(uname -m | sed 's/x86_64/x64/') && \
curl -fL -o /tmp/Meu-Terminal.dmg "https://github.com/samuel-cardoso/meu-terminal/releases/latest/download/Meu-Terminal-$arch.dmg" && \
hdiutil attach -nobrowse -quiet -mountpoint /tmp/meu-terminal-dmg /tmp/Meu-Terminal.dmg && \
ditto "/tmp/meu-terminal-dmg/Meu Terminal.app" "/Applications/Meu Terminal.app" && \
hdiutil detach -quiet /tmp/meu-terminal-dmg && \
xattr -dr com.apple.quarantine "/Applications/Meu Terminal.app" && \
open "/Applications/Meu Terminal.app"
```

That's only for the first install; later versions come through the app's own
button.

**On Linux** (64-bit Intel or AMD), the release has an AppImage. This saves it
as `meu-terminal` in `~/.local/bin` and opens it:

```sh
mkdir -p ~/.local/bin && \
curl -fL -o ~/.local/bin/meu-terminal "https://github.com/samuel-cardoso/meu-terminal/releases/latest/download/Meu-Terminal-x86_64.AppImage" && \
chmod +x ~/.local/bin/meu-terminal && \
~/.local/bin/meu-terminal
```

If it says FUSE is missing, install it first (`sudo apt install libfuse2`, or
`libfuse2t64` on Ubuntu 24.04). Linux has no update button yet: run the same
command again to get a new version.

## Keyboard shortcuts

| Shortcut                                                                        | Action                        |
| ------------------------------------------------------------------------------- | ----------------------------- |
| <kbd>⌘</kbd> <kbd>T</kbd>                                                       | New tab in this project       |
| <kbd>⌘</kbd> <kbd>W</kbd>                                                       | Close tab                     |
| <kbd>⌘</kbd> <kbd>1</kbd> … <kbd>9</kbd>                                        | Go to tab 1 to 8, or the last |
| <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>]</kbd> / <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>[</kbd> | Next / previous tab           |
| <kbd>⌘</kbd> <kbd>O</kbd>                                                       | Add a project                 |
| <kbd>⌘</kbd> <kbd>K</kbd>                                                       | Projects, files and commands  |
| <kbd>⌘</kbd> <kbd>,</kbd>                                                       | Settings                      |
| <kbd>⌘</kbd> <kbd>B</kbd>                                                       | Show / hide the project list  |
| <kbd>⌘</kbd> <kbd>E</kbd>                                                       | Show / hide the file panel    |
| <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>D</kbd>                                          | Changes side by side          |
| <kbd>⌘</kbd> <kbd>S</kbd>                                                       | Save now (it saves anyway)    |
| <kbd>⌘</kbd> <kbd>=</kbd> / <kbd>⌘</kbd> <kbd>−</kbd>                           | Bigger / smaller text         |
| <kbd>⌘</kbd> <kbd>0</kbd>                                                       | Default text size             |
| <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>L</kbd>                                          | Switch light/dark theme       |
| <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>R</kbd>                                          | Start / stop the dev server   |
| <kbd>⌘</kbd> <kbd>R</kbd>                                                       | Restart the dev server        |
| <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>O</kbd>                                          | Open the server's address     |
| <kbd>⌥</kbd> <kbd>⌘</kbd> <kbd>1</kbd> / <kbd>⌥</kbd> <kbd>⌘</kbd> <kbd>2</kbd> | Show the server / terminal    |
| <kbd>⌘</kbd> <kbd>D</kbd>                                                       | Split server and terminal     |
| <kbd>⌥</kbd> <kbd>⌘</kbd> <kbd>3</kbd>                                          | Show the agents               |

On Linux and Windows, use <kbd>Ctrl</kbd> in place of <kbd>⌘</kbd>. Shortcuts
with a letter add <kbd>Shift</kbd> there (<kbd>Ctrl</kbd> <kbd>⇧</kbd> <kbd>T</kbd>),
so <kbd>Ctrl</kbd> <kbd>R</kbd>, <kbd>Ctrl</kbd> <kbd>D</kbd> and friends stay with the shell.

In the agents view, <kbd>↑</kbd> <kbd>↓</kbd> choose an agent, <kbd>s</kbd> and
<kbd>n</kbd> answer its question, <kbd>r</kbd> jumps to the next one waiting,
<kbd>t</kbd> switches to the timeline and <kbd>Space</kbd> pauses the view.

## Getting started

You need **Node.js 24** (see `.nvmrc`) and macOS. Linux and Windows run the
app too, but they are not a target yet.

```sh
git clone https://github.com/samuel-cardoso/meu-terminal.git
cd meu-terminal
npm install
npm run dev
```

To install it as an app instead, run `npm run dist:mac` and drag
**Meu Terminal** from the `.dmg` in `dist/` to **Applications**. The build is
not signed, so the first launch needs **Open Anyway** in System Settings ›
Privacy & Security. [docs/packaging.md](docs/packaging.md) has the details,
including how to sign it.

## Scripts

| Script                | What it does                                         |
| --------------------- | ---------------------------------------------------- |
| `npm run dev`         | Starts the app with hot reload                       |
| `npm run build`       | Builds the app into `out/`                           |
| `npm run preview`     | Runs the built app                                   |
| `npm test`            | Unit and component tests (Vitest)                    |
| `npm run test:e2e`    | Launches the built app and tests it (Playwright)     |
| `npm run lint`        | ESLint                                               |
| `npm run format`      | Prettier                                             |
| `npm run check`       | Format check, lint, typecheck and unit tests, in one |
| `npm run screenshots` | Retakes the README screenshots                       |
| `npm run dist:mac`    | Builds the `.dmg` installers into `dist/`            |
| `npm run dist:linux`  | Builds the Linux AppImage into `dist/`               |
| `npm run measure`     | Startup time and memory with 10 projects open        |
| `npm run icon`        | Redraws `build/icon.png` from `build/icon.svg`       |

## How it's built

| Piece     | Choice                                                                                                      |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| App shell | [Electron](https://www.electronjs.org/) + [electron-vite](https://electron-vite.org/)                       |
| Terminal  | [xterm.js](https://xtermjs.org/) (WebGL) + [node-pty](https://github.com/microsoft/node-pty), as in VS Code |
| UI        | [React](https://react.dev/) + [Zustand](https://zustand.docs.pmnd.rs/)                                      |
| Language  | TypeScript, strict                                                                                          |
| Editor    | [Monaco](https://microsoft.github.io/monaco-editor/), loaded when the first code tab opens                  |
| Quality   | Vitest, Testing Library, Playwright, ESLint, Prettier, commitlint                                           |

Read [docs/architecture.md](docs/architecture.md) for how the code is
organized and how the processes talk to each other.

## Design principles

- **Readable first.** JetBrains Mono at medium weight, generous line height and
  letter spacing. Every color pair, including the 16 terminal colors, is
  checked against WCAG AA in the test suite, and every main screen passes
  axe-core's WCAG 2.1 AA rules in both themes at the smallest and largest text.
- **Calm.** No transparency, no blur, a thin steady cursor, and only short,
  subtle motion, which turns off when macOS _Reduce motion_ is on.
- **Secure by default.** Context isolation, a sandboxed renderer, a strict
  Content Security Policy and validated IPC.

## Roadmap

| Phase | What lands                                                           | Status |
| ----- | -------------------------------------------------------------------- | :----: |
| 0     | Project base, design tokens, themed window                           |   ✅   |
| 1     | A real terminal: xterm.js + node-pty, tabs, font size A−/A+          |   ✅   |
| 2     | Projects: add folders, groups, a project list with its own terminals |   ✅   |
| 3     | Dev server tab: start, stop, restart, port detection                 |   ✅   |
| 4     | File tree with git status                                            |   ✅   |
| 5     | Code tabs with autosave and diffs                                    |   ✅   |
| 6     | Agents view: see and answer the AI agents working in each project    |   ✅   |
| 7     | Command palette (⌘K) and saved sessions                              |   ✅   |
| 8     | Model usage in the status bar                                        |   ✅   |
| 9     | Mac menus and icon, accessibility review and a `.dmg` installer      |   ✅   |

## Contributing

Contributions are welcome! Read [CONTRIBUTING.md](CONTRIBUTING.md) first, and
please follow the [Code of Conduct](CODE_OF_CONDUCT.md). Commits follow
[Conventional Commits](https://www.conventionalcommits.org/) in English.

Found a security issue? Please report it privately, as described in
[SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
