# Architecture

Meu Terminal is an Electron app built with
[electron-vite](https://electron-vite.org/). The code is split by the process
it runs in.

```text
src/
├── main/       Electron main process: windows, menu, settings, projects, shells
│   └── agents/ Finding coding agents in the shells and reading their transcripts
├── preload/    The bridge: exposes window.meuTerminal to the page
├── renderer/   The React app shown in the window
│   ├── index.html
│   └── src/
│       ├── agents/       The agents view and how its rows are built
│       ├── components/   UI pieces, each with a CSS module
│       ├── files/        File tree building and the hook that keeps it current
│       ├── i18n/         UI strings in English and Portuguese
│       ├── state/        Zustand stores
│       ├── styles/       Global CSS (reset, focus, reduced motion)
│       ├── terminal/     xterm.js view and menu command handling
│       └── theme/        Turns design tokens into CSS variables
└── shared/     Pure TypeScript used by more than one process
    ├── agents.ts     Agent shape, names and answer validation
    ├── commands.ts   Commands, their shortcuts and how they're written
    ├── files.ts      File panel snapshot shape and name helpers
    ├── ipc.ts        IPC channel names and the bridge's type
    ├── projects.ts   Project list shape and validation
    ├── pty.ts        Terminal message shapes and validation
    ├── session.ts    Saved session shape and validation
    ├── settings.ts   Settings shape, defaults and validation
    ├── usage.ts      Plan limit shapes, levels and validation
    └── theme/        Design tokens and contrast helpers
e2e/            Playwright tests that launch the built app
build/          App icon and macOS entitlements, read by electron-builder
scripts/        Screenshots, icon drawing, measuring and the node-pty fix-up
site/           The landing page, published with GitHub Pages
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

## Terminals

Each tab is an [xterm.js](https://xtermjs.org/) screen in the page tied to a
shell process in the main process, started with
[node-pty](https://github.com/microsoft/node-pty).

- `PtyManager` (`src/main/pty-manager.ts`) owns every shell. Each one belongs
  to the window that created it; calls from another window are ignored. Shells
  end when their window reloads or closes, and when the app quits.
- Output is gathered for a few milliseconds and sent as one message, which
  keeps IPC light when a command prints a lot. Keystrokes and resizes are
  one-way messages, so typing never waits for a round trip.
- The shell is the user's `$SHELL` started as a login shell, so `PATH` matches
  Terminal.app even when the app is opened from the Finder. Its environment
  drops Electron's own variables and sets `TERM=xterm-256color`,
  `COLORTERM=truecolor` and `TERM_PROGRAM=MeuTerminal` (`src/main/shell-env.ts`).
- In the page, `TerminalView` keeps every tab mounted so switching never loses
  output. It uses the WebGL renderer when available and xterm's DOM renderer
  otherwise.

The app menu (`src/main/menu.ts`) owns the keyboard shortcuts and sends
commands from `src/shared/commands.ts` to the focused window.

### zsh integration

When the shell is zsh, the main process writes a small set of startup files to
`userData/shell-integration/zsh` (`src/main/shell-integration/`) and starts zsh
with `ZDOTDIR` pointing there, the way VS Code does. Each file sources the
user's own one first (from their `ZDOTDIR`, or `$HOME`), so their setup runs
unchanged; then `ZDOTDIR` goes back to what it was and the helper variables
are removed, so child shells and programs see the usual environment. A
history file that would have landed in our folder is pointed back at the
user's.

`meu-terminal.zsh` adds two ZLE features:

- History suggestions: the newest history entry that starts with the typed
  text shows in grey after the cursor (`POSTDISPLAY`); <kbd>→</kbd>,
  <kbd>End</kbd>, <kbd>⌃F</kbd> or <kbd>⌃E</kbd> take it. It stays off when
  zsh-autosuggestions is loaded or when Settings turns it off
  (`MEU_TERMINAL_SUGGEST=0`, read by new terminals).
- Selection with <kbd>⇧</kbd> and the arrows (<kbd>⇧⌥</kbd> for a word);
  <kbd>⌫</kbd>, <kbd>Delete</kbd> or typing replaces the selected text.

Other shells get no integration: fish suggests from history on its own, and
bash is left as it is.

### Editing the line with the mouse

A shell only understands keys, so `attach-line-editing.ts` turns mouse edits
into keys. A plain click on the line the cursor is on sends arrow keys to get
there; with text selected, <kbd>⌫</kbd> or a typed letter sends arrows to the
end of the selection and one backspace per character. The arithmetic is in
`line-editing.ts`: it follows wrapped rows, counts a wide character once and
stops at the end of the command (before the gap of a right-side prompt). It
waits for the shell to echo what was just typed before counting, and holds
back typing until the arrows have gone.

Claude Code's prompt wraps long text itself, inside a box drawn between two
lines of ─, so its rows aren't marked as wrapped. When the cursor is in that
box (found by those lines and the "❯ " on its first row), a click on another
row of the box first sends ↑ or ↓, which Claude Code moves between its rows
with, waits for it to redraw, and then counts along the row from where its
cursor really landed. Deleting a selection across rows counts one character
where a row ended at a space or a line break and none where a word too long
for a row was cut in two, and a tag like "[Image #1]" or "[Pasted text #1]"
counts as one character, as Claude Code's arrows skip it whole. ↑ and ↓ are
never sent past the first or last row (they would bring back an earlier
prompt) or after a "/" (they would pick a command).

It only acts when a line editor is reading: the normal screen, no program
asking for the mouse, and bracketed paste on, which zsh, recent bash and Claude Code
turn on while they read a line. Full-screen programs keep every click. On a
Mac, ⌘ and ⌥ with the arrows and ⌫ become the readline keys for the start
and end of the line, a word, and deleting back to either. Shift+Enter sends ESC CR,
which zsh (bound in both emacs and vi mode) and Claude Code read as a line
break, so a long prompt can span lines instead of being sent.

### Previews of pasted pictures

Claude Code reads a pasted picture from the clipboard itself (on ⌘V's empty
paste or on Ctrl+V) and shows it as "[Image #N]". When either key reaches a
terminal, `attach-image-preview.ts` notes the image tags already on screen
and asks the main process for the clipboard's picture, scaled down to at
most 720 × 480 (`clipboard-image.ts`). The first new tag that shows up within
ten seconds gets the picture (`pasted-images.ts`), and a link provider
underlines that tag and shows the picture beside the pointer while it rests
there. A click on the tag still edits the prompt. Each terminal keeps its
last 20 pictures in memory; nothing is written to disk.

## Projects

A project is a folder with a name, a color and an optional group. The home
folder is first in the list and is not a saved project. It can leave the list
(`homeHidden` in `projects.json`) while there is a project to show instead:
removing the last project, or opening the home folder from ⌘K, brings it back,
so the list is never empty.

- The list lives in `projects.json` in `userData`, owned by `ProjectsStore`
  (`src/main/projects-store.ts`). Everything coming from the page is checked
  by `parseProjectsState` in `src/shared/projects.ts`; anything invalid is
  dropped, never saved.
- In the page, the `projects` store (`src/renderer/src/state/projects.ts`)
  holds the list and the project on screen. It saves the whole list right
  after each change, so quitting just after a change can't lose it.
- The `terminals` store tags every tab with its project and remembers the
  selected tab per project. All tabs stay mounted; only the ones of the
  project on screen are shown.
- New shells start in the project's folder. The main process only uses a
  folder that exists and is absolute; otherwise the shell starts at home.
- Folders are picked with the system dialog in the main process
  (`dialog:pick-folder`); the page never sees the file system.
- Each project's color drives the tab marker and the cursor, through the
  `--project-color` CSS variable and the xterm theme.

## Dev servers

Each project can have one dev server: a single-line command saved with the
project (`serverCommand`), run in the project's folder.

- The main process only runs the **saved** command of a known project
  (`server:start` takes a project id, not a command), so the page can't run
  arbitrary commands through it. The command is checked by
  `parseServerCommand` in `src/shared/server.ts`: one line, up to 500
  characters.
- `server:suggest` reads `package.json` and the lockfiles to suggest
  `npm run dev`, `pnpm dev`, `yarn dev` or `bun run dev` (or `start`, `serve`,
  `develop`).
- The server runs as `<your shell> -l -c "<command>"` in its own pseudo
  terminal, so it gets the same environment as your tabs and its colors.
- **Stopping kills the whole tree.** Dev servers start children (npm starts a
  shell that starts node, which may start more). `stopProcessTree` in
  `src/main/process-tree.ts` sends SIGINT, then SIGTERM, then SIGKILL to the
  process group and to every descendant found with `ps`, waiting between
  steps. Quitting the app ends running servers the same way. The end-to-end
  test checks that both ports are free and every process is gone.
- In the page, the `servers` store (`src/renderer/src/state/servers.ts`)
  tracks each project's run (starting, running, stopping, stopped) and reads
  the output until it finds the address, preferring the line that says
  `Local`. Every start gets a new run number, so a late event from an old run
  is ignored, and Restart waits for the stop before starting again.
- The view per project is Terminal (default), Server or Split. Both areas
  stay mounted and are hidden with CSS, so switching never restarts a
  terminal or loses output.

## Files and git

The file panel shows the selected project's files and how they differ from
the last commit.

- `files:open` takes a project id; the folder comes from the saved list, as
  with servers. The main process answers with a snapshot (`FilesSnapshot` in
  `src/shared/files.ts`): the files, the changes with line counts, and the
  branch.
- The home folder has no saved folder, so its panel follows its terminal.
  The page asks `files:shell-folder` with the shell's id every 1.5 s
  (`useShellFolder`); the main process reads the shell's working folder
  itself, takes the git repository's top folder (or the folder, when it
  isn't in git), and answers with an id such as `shell-1` that stands in for
  a project id in the other `files:*` calls (`src/main/shell-folders.ts`).
  Home itself, the folders above it and the disk's root give no folder.
  Code tabs opened from it keep that id, and aren't saved with the session.
  The title bar then offers **Open as project**: it selects the saved project
  with that folder, or opens the new-project dialog for it, and moves the
  terminal tab there (`moveTab`), so the shell keeps running as it was.
- `readProjectFiles` in `src/main/git.ts` runs a few read-only git commands
  side by side: `ls-files --cached --others --exclude-standard` (so
  `.gitignore` is respected), `status --porcelain=v1 -z`, `diff --numstat -z`
  against `HEAD` (or the empty tree before the first commit) and the branch.
  Git runs with `GIT_OPTIONAL_LOCKS=0`, so it never takes the index lock away
  from your own git commands. Paths are made relative to the project folder,
  so a project inside a bigger repository works too. Folders that aren't git
  repositories are listed directly, skipping `node_modules` and build
  folders. Lists stop at 50,000 files.
- `FilesWatcher` (`src/main/files-watcher.ts`) keeps the open project current
  with the system's own file watching, no extra dependency: one recursive
  watcher on macOS and Windows, and one per folder that holds files on Linux,
  so `node_modules` is never watched there. Changes inside `node_modules` and
  git's internals (except `index` and `HEAD`) are ignored, bursts are folded
  into one read 250 ms after the last change, and the page only hears about a
  snapshot that differs from the last one. Watching stops when the project
  is no longer shown or the window closes.
- In the page, `buildTree` and `visibleRows` (`src/renderer/src/files/tree.ts`)
  turn the flat list into rows: folders first, natural order, change counts
  per folder. With a search or the changed-only filter, the folders around
  matches open by themselves. The tree draws only the rows on screen, so a
  repository with 30,000 files stays smooth, and it follows the WAI-ARIA tree
  pattern with one tab stop and arrow keys.

## Code tabs

A file opens in a tab next to the project's terminals (`kind: 'file'` in the
tabs store). The tab reads and writes through three IPC calls, `files:read`,
`files:write` and `files:original`, each taking a project id and a relative
path.

- `src/main/file-access.ts` resolves the path inside the saved project folder
  and checks it again after following symlinks, so a link can't reach outside
  the project. It only edits files that exist; it never creates one. Text
  must be UTF-8 without NUL bytes and at most 5 MB; anything else opens as a
  note instead of the editor. A write carries the modification time the
  editor last saw, and the main process refuses it if the file changed since,
  so another program's edit is never overwritten by accident.
  `files:original` is `git show HEAD:./path`, the text of the last commit.
- `FileSession` (`src/renderer/src/code/file-session.ts`) holds one open file:
  it saves 500 ms after the last keystroke and reports saved, saving, failed
  or gone. When the watcher says the file changed (`files:touched`, which
  names the paths, unlike the snapshot), the session reloads it if you
  haven't typed for two seconds; otherwise it shows a choice between the
  disk's version and yours.
- Before the window closes, the main process asks the page to flush
  (`app:flush` / `app:flushed`) and waits up to three seconds, so text typed
  just before quitting still reaches the disk.
- `EditorPane` loads Monaco lazily, with its core editor, syntax colors for
  its languages and the diff editor, but without the language services
  (no TypeScript worker), so the app stays light. The editor's theme is built
  from the same tokens as the rest of the app, and its contrast, including on
  diff backgrounds, is checked in the tests.
- The editor is always Monaco's diff editor, inline by default, so what
  differs from `files:original` is marked as you type. A new file compares
  with an empty text; a file git doesn't track compares with the text it had
  when the tab opened. ⌘⇧D shows both sides next to each other
  (`settings.diffLayout`).
- Markdown files open in `MarkdownPreview` (react-markdown with GitHub's
  extensions). Raw HTML is dropped, links open in the browser through the
  bridge, and pictures show their alt text, since the page's content policy
  blocks remote images.

## Agents

The agents view shows Claude Code and Codex sessions running in the app's own
terminal tabs. It changes nothing outside the app: no hooks are added to
`~/.claude` or `~/.codex`, so it works with whatever setup you already have.

- **Finding them.** Every 1.5 s, `AgentMonitor` (`src/main/agents/monitor.ts`)
  runs `ps` once and walks each shell's descendants. A process counts as an
  agent when its program is `claude` or `codex`, or Node, Bun or Deno running
  their packages (`detect.ts`). Arguments don't count, so `grep claude` is no
  agent.
- **What it's doing.** The agent's transcript gives the task and the files.
  Claude Code writes `~/.claude/projects/<folder>/*.jsonl`, where the folder
  is the working directory with every other character turned into `-`; Codex
  writes `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`, matched by the
  working directory in its first line. `transcripts.ts` follows the newest
  one, reading only what was added since the last look, and keeps the first
  user message, the files touched by edit and write tools, and the last steps.
- **Status.** _Waiting_ when the terminal printed an approval question ("Do
  you want to…?", "Allow…?") and no key was typed since; _working_ when it
  printed something in the last 4 s; _idle_ otherwise. Mouse and focus reports
  the terminal sends on its own don't count as a typed key.
- **Answering.** `agents:answer` takes a tab's pty id and yes or no, and writes
  the key that agent expects into its terminal: Enter or Esc for Claude Code,
  `y` or Esc for Codex. It only writes when a question is showing. These keys
  follow each tool's current prompts and may need updating when they change.
- **Pausing** (Space) freezes what the view shows so you can read it; the
  agents keep running.

In the page, `agentRows` joins agents to tabs by pty id and numbers twins
("Claude Code 2"). A file opened from the view gets an `origin` on its code
tab, which shows **by …** and **← Agents**.

## Command palette

Every command lives in `APP_COMMANDS` and its shortcut in `COMMAND_KEYS`
(`src/shared/commands.ts`). The main process builds the menu from that table,
and ⌘K (`CommandPalette`, with its list built by `palette-items.ts`) shows the
same shortcuts with `shortcutLabel`, so the two can't disagree. Picking a
command runs it through `runAppCommand`, the same path as the menu. The palette
lists projects, then the files of the project on screen (from the file panel's
snapshot, names before folders, 20 at most), then the commands that make sense
there: server and view commands need a project, and Code/Changes needs a code
tab.

## Sessions

A session is what's on screen, project by project: tabs (shells with the folder
they're in, code tabs with Code or Changes), the selected tab, the view, the
file panel's filter and open folders, plus the panels and the project shown.

- **Saving.** There is no save button: `autoSaveSession`
  (`src/renderer/src/state/use-session.ts`) watches the stores and saves a
  second after something changes, and once more when the window closes
  (through `app:flush`, along with unsaved editor text). `captureSession`
  (`src/renderer/src/state/session.ts`) reads the stores, `withShellFolders`
  asks the main process where each shell is (`pty:cwd`: `/proc/<pid>/cwd` on
  Linux, `lsof` on macOS), and `SessionStore` (`src/main/session-store.ts`)
  writes `session.json` in `userData` after validating it again.
- **What counts as a change.** A fingerprint of what's on screen
  (`sessionShape`) is compared with the last one saved. The shells' folders
  are left out, since every `cd` would count; they're written with every save
  and with the one on closing.
- **Opening.** The app always opens with the saved session: `main.tsx` reads
  it before the first paint, sets the panels and project, and `applySession`
  fills the stores. Projects removed since are skipped, and so are the home
  folder's tabs while it's off the list. Dev servers aren't started: their
  view waits for Start. A shell whose folder is gone starts at home. Files
  from 0.1 may hold a `restore` flag from the old "Open like this" box; it's
  ignored.

## Plan limits

The status bar chip shows the model and the 5-hour and weekly limits of Claude
Code and Codex, read without running `/usage`. Everything lives in
`src/main/usage/`.

- **Codex** writes `token_count` events with its `rate_limits` into its session
  logs (`~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`, or `$CODEX_HOME`).
  `readCodexUsage` reads the end of the newest few logs (`tail.ts`) and takes
  the model from the newest `turn_context`. Nothing to set up.
- **Claude Code** keeps its limits to itself and only hands them, as JSON on
  stdin, to the command in `statusLine` in `~/.claude/settings.json` (or
  `$CLAUDE_CONFIG_DIR`). `ClaudeBridge` installs a small `sh` script there, only
  after the user clicks **Set up** and confirms a native dialog. The script
  writes the JSON to `MEU_TERMINAL_STATUS_DIR`, which only shells opened by
  Meu Terminal have (`shell-env.ts`), then runs the user's previous status line
  so it keeps working. **Undo setup** puts the previous `statusLine` back, and
  never touches one that isn't ours. Without the bridge the chip shows the
  model of the newest transcript only. Limits only come on Pro and Max plans.
- `UsageMonitor` polls both every 5 seconds and pushes a `UsageSnapshot`
  (`src/shared/usage.ts`) over `usage:changed` only when it changed. The chip
  (`UsageChip`) prefers the agent of the tab on screen, and turns orange at
  70% and red at 90%.

## Menus

`src/main/menu.ts` builds the menu bar from the command list in
`src/shared/commands.ts`, so a shortcut is written once. On the Mac it has the
app menu, then **File**, **Edit**, **View** and **Window**, named in the
system language (English or Portuguese); every item that uses one of
Electron's roles gets its own label, so nothing falls back to English. The
Dock shows the **m\_** icon even in development.

## Packaging

[electron-builder](https://www.electron.build/) turns `out/` into an Apple
silicon and an Intel `.dmg` (`electron-builder.yml`). node-pty is a native
module, so it stays outside the `asar` archive, and its `spawn-helper` must
keep its run permission. The **Package (macOS)** CI job checks that, then
opens the packaged app and measures it. The build is unsigned unless signing
variables are set; see [packaging.md](packaging.md).

## Updates

A packaged app looks at the project's latest GitHub release 15 seconds after
it opens and every six hours after, or when **Check for Updates…** in the app
menu asks. `src/main/updater.ts` compares the release's version with its own,
and the **Update** chip in the status bar shows a newer one.

GitHub publishes a release some minutes before the **Release** workflow's Mac
job attaches its files, and `SHA256SUMS.txt` goes up last. Until it's there,
the app offers nothing, looks again every ten minutes, and the menu says the
version is almost ready.

Electron's own updater needs a signed app on the Mac, so Meu Terminal replaces
itself:

1. It downloads the zipped app for its processor (`Meu-Terminal-arm64.zip`
   or `-x64.zip`) and `SHA256SUMS.txt` from the release, and only from the
   project's own release download address.
2. The zip's SHA-256 must match the listing, and the unzipped app must carry
   Meu Terminal's bundle id and the version the release announced.
   Otherwise nothing is kept.
3. The app is copied with `ditto` to a hidden `.Meu Terminal.app.update` next
   to the installed one, so the swap stays on the same disk.
4. When the app quits (or **Restart to update** quits it), after the page has
   saved the session, the installed app is renamed to `.Meu Terminal.app.old`
   and the new one takes its place. **Restart to update** then opens it. The
   next start removes the old copy.

A file the app downloads itself carries no quarantine mark, so updates don't
need **Open Anyway** again. An app that runs from the disk image or from a
folder it can't write to only offers the release page.

## Settings

Settings live in `settings.json` in Electron's `userData` folder. The main
process owns the file (`SettingsStore`): reads never throw, and writes go to a
temporary file that is renamed into place, so a crash can't corrupt it. On
quit, the app waits for pending settings and project writes to finish.

The page changes them from the **Settings** window (<kbd>⌘</kbd> <kbd>,</kbd>,
`src/renderer/src/settings/`): theme (or the Mac's own light or dark), font,
text size, line spacing, the cursor's shape and zsh history suggestions. The `settings` store applies a
change at once and saves it over IPC; `parseSettingsPatch` in
`src/shared/settings.ts` checks every field before the main process merges it,
and a refused change is rolled back on screen. The terminal and the code
editor read the text look through `useTextLook`.

The terminal tells the program inside it about a new size only after the
layout has stopped moving for a moment (`settled-resize.ts`), so programs that
redraw their whole screen, like Claude Code, don't leave half-drawn copies
behind while views switch.

A program that redraws its whole screen after a resize, like Claude Code in
its classic mode, clears only the visible rows and prints its content again.
Rows that had already scrolled into the scrollback stay there, so the text
would show twice. `redraw-copies.ts` watches the output after a resize for
that full redraw, marks where it starts and, once the output goes quiet,
compares the scrollback just above with the redrawn text (ignoring spaces and
drawing characters, which change with the width). When the redraw repeats the
end of the scrollback, that copy is taken out. Text the redraw does not
repeat is never touched.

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
  user data folder and a plain `sh` in a temporary home folder, then type real
  commands into it.
- **Accessibility tests** (`e2e/a11y.spec.ts`) open every main screen in
  both themes at 13 and 22 px and run axe-core's WCAG 2.1 A and AA rules on
  them, look for text cut off sideways and check that nothing moves when
  reduced motion is on. The terminal and the editor are left out, since their
  text is drawn by xterm.js and Monaco, whose colors the token tests cover.
- `npm run screenshots` retakes the README images from the built app, using
  the made-up session in `scripts/demo-session.sh`.
