# Packaging

Meu Terminal is packaged with [electron-builder](https://www.electron.build).
The settings are in `electron-builder.yml`.

```sh
npm run dist:mac   # dist/Meu-Terminal-{arm64,x64}.dmg and .zip
npm run dist:dir   # an unpacked app for this computer, quick to try
```

The macOS `.dmg` files can only be made on a Mac. Every pull request also
builds them on GitHub's macOS runners, in the **Package (macOS)** job, and keeps
them for 14 days as the `meu-terminal-dmg` artifact.

The file names carry no version, so the latest release always has the same
download links (`releases/latest/download/Meu-Terminal-arm64.dmg`). The version
is in the disk image's title and in the app's About window.

## Releases

Releases come from the commit messages, with
[release-please](https://github.com/googleapis/release-please)
(`.github/workflows/release.yml`):

1. Every push to `main` updates a pull request named
   `chore(main): release x.y.z`. It raises the version in `package.json` from
   the commits since the last release (`feat` raises the minor number, `fix` the
   patch, and a `!` or `BREAKING CHANGE` the major one, once past 1.0) and
   writes the new section of `CHANGELOG.md`.
2. Merging that pull request tags the version and publishes a GitHub Release
   with the same notes.
3. The workflow then builds both `.dmg` files on a Mac and attaches them to
   the release, with both zipped apps and the `SHA256SUMS.txt` that lists
   their SHA-256. The app's updater downloads the zip for its processor and
   checks it against that listing (see the Updates section of
   [architecture.md](architecture.md)).

To rebuild the files of an existing release, run the **Release** workflow by
hand with its tag. The workflow needs **Allow GitHub Actions to create and
approve pull requests** turned on in the repository's Settings › Actions ›
General.

## The landing page

`site/` is the project's landing page, a single static HTML file. The **Site**
workflow publishes it to GitHub Pages whenever it changes on `main`. Its
download buttons point at the latest release's `.dmg` files.

## Linux

`npm run dist:linux` builds `dist/Meu-Terminal-x86_64.AppImage`, and the
release workflow attaches it to every release next to the macOS files. It's a
single file that runs on most 64-bit Intel and AMD distributions; Ubuntu 22.04
and later need `libfuse2` (`libfuse2t64` on 24.04) to run AppImages. The in-app
updater is macOS-only for now, so on Linux a new version means downloading the
AppImage again.

## Installing an unsigned build

Out of the box the `.dmg` is **not signed**, so macOS doesn't know who made it.

1. Open the `.dmg` and drag **Meu Terminal** to **Applications**.
2. The first time, macOS refuses to open it. Open **System Settings ›
   Privacy & Security**, scroll down to the note about Meu Terminal and click
   **Open Anyway**.

You only need to do this once. Later versions arrive through the app's own
updater, which needs no **Open Anyway**, as long as the app sits in a folder
it can write to, like **Applications**.

## Signing and notarization (optional)

Signing needs an Apple Developer account (about US$ 99 a year). Nothing in the
repository holds a certificate or a password: electron-builder reads them from
the environment, so they stay on your Mac or in your CI's secrets.

**Signing.** With a _Developer ID Application_ certificate in your keychain,
`npm run dist:mac` finds it and signs on its own. On CI, export the certificate
as a `.p12` and set:

| Variable           | What it holds                                   |
| ------------------ | ----------------------------------------------- |
| `CSC_LINK`         | The `.p12` file, base64-encoded, or its path    |
| `CSC_KEY_PASSWORD` | The password you gave the `.p12` when exporting |

The app is built with the hardened runtime, using the entitlements in
`build/entitlements.mac.plist` (JIT for V8 and loading node-pty's native
module).

**Notarization.** After signing, electron-builder sends the app to Apple when
one of these sets of variables is present, and skips it otherwise:

| Variables                                                  | Kind of credential            |
| ---------------------------------------------------------- | ----------------------------- |
| `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`    | App Store Connect API key     |
| `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` | Apple ID with an app password |

A signed and notarized `.dmg` opens with a double-click, without the steps
above.

## The icon

`build/icon.svg` is the tilde mark (`~`, your home folder, and a block cursor) on macOS's icon grid. `npm run icon` draws
`build/icon.png` (1024 × 1024) from it with Electron, and electron-builder turns
that into the `.icns`. Run from source, the app shows the same icon in the Dock.

## Measuring

```sh
npm run measure
npm run measure -- --app "dist/mac-arm64/Meu Terminal.app/Contents/MacOS/Meu Terminal"
```

`scripts/measure.mjs` opens the app three times with ten made-up projects, each
with its own terminal, and prints the median time to a working shell and the
memory of the app's processes. The shells themselves are counted apart, since
they are your programs, not the app. The **Package (macOS)** job runs it on the
packaged app for every pull request.

Memory is the sum of each process's resident memory, so pages shared between
processes count more than once: it's an upper bound, a little higher than
Activity Monitor's figure.

On the CI's Apple silicon Mac (a shared virtual machine, so slower than a
laptop), the packaged app measured, as a median of three launches:

| What                             | Result  |
| -------------------------------- | ------- |
| Startup to a working shell       | ~2.1 s  |
| Memory with 10 projects open     | ~506 MB |
| The 10 shells themselves, on top | ~23 MB  |
